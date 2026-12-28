import * as net from '../net.js';

// Chat vocal de proximité en WebRTC (maillage entre joueurs).
// - Micro activable/désactivable.
// - On reçoit toujours la voix des autres ; le volume baisse avec la distance.
// - Signalisation relayée par le serveur (messages 't:rtc').

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const VOICE_RANGE = 28; // portée d'audibilité (mètres)

export function createVoice({ getMyId, getMyPos, getRemotePos, onToast, onState }) {
  const peers = new Map(); // remoteId -> { pc, transceiver, audio, makingOffer, ignoreOffer, polite }
  let localStream = null;
  let micOn = false; // chat de proximité
  const appel = new Set(); let muet = false; // au téléphone (ui/telephone.js) : entendus partout, et eux seuls nous entendent si le micro de proximité est coupé

  function emitState() { onState?.(micOn); }

  function signal(to, data) {
    net.send({ t: 'rtc', to, data });
  }

  function ensurePeer(remoteId) {
    if (peers.has(remoteId)) return peers.get(remoteId);
    const myId = getMyId();
    if (!myId || remoteId === myId) return null;

    const pc = new RTCPeerConnection(ICE);
    const entry = { pc, transceiver: null, audio: null, makingOffer: false, ignoreOffer: false, polite: myId < remoteId };

    // On veut recevoir la voix dès maintenant ; on émettra quand le micro s'allume
    entry.transceiver = pc.addTransceiver('audio', { direction: 'recvonly' });

    pc.onnegotiationneeded = async () => {
      try {
        entry.makingOffer = true;
        await pc.setLocalDescription();
        signal(remoteId, { description: pc.localDescription });
      } catch (err) {
        console.warn('voice negotiation', err);
      } finally {
        entry.makingOffer = false;
      }
    };
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) signal(remoteId, { candidate });
    };
    pc.ontrack = (e) => {
      let audio = entry.audio;
      if (!audio) {
        audio = new Audio();
        audio.autoplay = true;
        audio.playsInline = true;
        audio.volume = 0;
        entry.audio = audio;
      }
      audio.srcObject = e.streams[0];
      audio.play?.().catch(() => {});
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') { pc.restartIce?.(); }
    };

    peers.set(remoteId, entry);
    if (localStream) emettre(remoteId, entry);
    return entry;
  }

  async function onSignal(from, data) {
    const entry = ensurePeer(from);
    if (!entry) return;
    const { pc } = entry;
    try {
      if (data.description) {
        const offerCollision =
          data.description.type === 'offer' &&
          (entry.makingOffer || pc.signalingState !== 'stable');
        entry.ignoreOffer = !entry.polite && offerCollision;
        if (entry.ignoreOffer) return;
        await pc.setRemoteDescription(data.description);
        if (data.description.type === 'offer') {
          await pc.setLocalDescription();
          signal(from, { description: pc.localDescription });
        }
      } else if (data.candidate) {
        try { await pc.addIceCandidate(data.candidate); }
        catch (err) { if (!entry.ignoreOffer) throw err; }
      }
    } catch (err) {
      console.warn('voice signal', err);
    }
  }

  function removePeer(id) {
    const entry = peers.get(id);
    if (!entry) return;
    try { entry.pc.close(); } catch { /* déjà fermé */ }
    if (entry.audio) { entry.audio.srcObject = null; entry.audio = null; }
    peers.delete(id);
  }

  const parle = (id) => micOn || (appel.has(id) && !muet);
  /** envoie (ou coupe) sa voix vers ce joueur, selon le micro de proximité et l'appel en cours */
  function emettre(id, entry) {
    const oui = parle(id), piste = (oui && localStream?.getAudioTracks()[0]) || null, sens = piste ? 'sendrecv' : 'recvonly';
    if (entry.transceiver.direction !== sens) entry.transceiver.direction = sens;
    if (entry.transceiver.sender.track !== piste) entry.transceiver.sender.replaceTrack(piste)?.catch?.(() => {});
  }
  /** le micro n'est ouvert que s'il sert : proximité, ou un appel où l'on n'est pas muet */
  async function accorder() {
    const besoin = micOn || (appel.size > 0 && !muet);
    if (besoin && !localStream) {
      if (!navigator.mediaDevices?.getUserMedia) { onToast?.('Micro indisponible : le site doit être servi en HTTPS (le navigateur bloque le micro en HTTP simple).'); return false; }
      try { localStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
      catch (err) { onToast?.('Micro refusé : ' + (err?.message ?? 'accès bloqué')); return false; }
      if (!(micOn || (appel.size > 0 && !muet))) return accorder(); // (raccroché pendant la demande)
    } else if (!besoin && localStream) { for (const t of localStream.getTracks()) t.stop(); localStream = null; }
    for (const [id, entry] of peers) emettre(id, entry);
    return true;
  }

  async function enableMic() {
    if (micOn) return;
    micOn = true;
    if (!await accorder()) { micOn = false; accorder(); return; }
    onToast?.('🎤 Micro activé — les joueurs proches t’entendent.');
    emitState();
  }

  function disableMic() {
    if (!micOn) return;
    micOn = false;
    accorder();
    onToast?.('🔇 Micro coupé.');
    emitState();
  }
  /** les correspondants de l'appel en cours ([] : raccroché) ; false si le micro est refusé */
  function enAppel(ids, coupe = false) {
    appel.clear(); for (const i of ids) { appel.add(i); ensurePeer(i); } muet = coupe;
    return accorder();
  }

  function toggleMic() { micOn ? disableMic() : enableMic(); }

  // Atténuation du volume selon la distance (appelé chaque frame)
  function update() {
    const me = getMyPos();
    for (const [id, entry] of peers) {
      if (!entry.audio) continue;
      const p = getRemotePos(id);
      if (appel.has(id)) { entry.audio.volume = 1; continue; } // au téléphone : la distance ne compte pas
      if (!p) { entry.audio.volume = 0; continue; }
      const dx = p.x - me.x, dz = p.z - me.z;
      const dist = Math.hypot(dx, dz);
      const v = dist >= VOICE_RANGE ? 0 : Math.pow(1 - dist / VOICE_RANGE, 1.6);
      entry.audio.volume = Math.max(0, Math.min(1, v));
    }
  }

  // Câblage réseau
  net.on('rtc', (msg) => onSignal(msg.from, msg.data));
  net.on('hello', (msg) => { for (const pl of msg.players) ensurePeer(pl.id); });
  net.on('pjoin', (msg) => ensurePeer(msg.id));
  net.on('pleave', (msg) => removePeer(msg.id));

  /** bancs : ce que chaque liaison envoie et reçoit */
  const etat = () => [...peers].map(([id, e]) => ({ id, lien: e.pc.connectionState, envoie: !!e.transceiver.sender.track, volume: e.audio?.volume ?? null }));
  return { etat, toggleMic, enableMic, disableMic, enAppel, update, isOn: () => micOn };
}
