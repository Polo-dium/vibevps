// Conversation libre avec un PNJ : panneau de dialogue, réponses de Claude
// (serveur /api/npc/talk), voix Piper si le serveur l'a, sinon synthèse du
// navigateur. Sans clé API côté serveur, ctx.talkTo renvoie false et les PNJ
// gardent leurs répliques fixes.
import { state, apiFetch } from '../state.js';
import { EN } from '../i18n.js';
import { audio, getAudioGraph } from '../audio.js';
import { rainAmount } from '../world/weather.js';

// Repli speechSynthesis : une hauteur de voix par PNJ
const PITCH = { patron: 0.6, patronne: 1.25, marchand: 0.9, bouquiniste: 0.7, guide: 1.2, guignol: 1.1, conducteur: 0.75, supporter: 1.0 };

// Reconnaissance vocale NATIVE (Chrome Android/PC, Safari) : texte en direct,
// rien à envoyer au serveur. Sinon repli whisper.cpp (/api/stt).
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

export function createTalk(ctx) {
  let available = false, sttOn = false;
  const canRecord = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  // Mode conversation (micro natif) : on parle, le PNJ répond à voix haute,
  // puis le micro se rouvre tout seul. Mémorisé d'une conversation à l'autre.
  let handsFree = false;
  try { handsFree = !!SR && localStorage.getItem('lyon_talk_voice') === '1'; } catch { /* stockage indisponible */ }
  apiFetch('/npc/status').then((s) => {
    available = !!s.ai;
    sttOn = !!s.stt && canRecord;
    mic.classList.toggle('hidden', !(SR || sttOn));
    if (SR || sttOn) input.placeholder = idleHint();
  }).catch(() => {});
  const idleHint = () => (SR
    ? (handsFree ? 'Parle, je t’écoute… (🎤 pour couper la voix)' : 'Dis-lui quelque chose… (Entrée, ou 🎤 / Tab pour parler)')
    : 'Dis-lui quelque chose… (Entrée, ou 🎤 / Tab pour parler)');

  const el = document.createElement('div');
  el.id = 'talk';
  el.className = 'hidden';
  el.innerHTML = `
    <div class="talk-head"><span class="talk-who"></span><span class="talk-ai" title="Les réponses de ce personnage sont générées par une IA (Claude, d’Anthropic). ⚑ sous une réplique pour la signaler.">🤖 IA</span><button class="talk-quest hidden" title="Demander une mission">📜 Mission</button><button class="talk-close" title="Partir (Échap)">✕</button></div>
    <div class="talk-log"></div>
    <div class="talk-acts hidden"></div>
    <div class="talk-gate hidden">
      <p>🤖 Ce personnage te répond grâce à une <b>intelligence artificielle</b> (Claude, d’Anthropic) : ce n’est pas un humain, et il peut se tromper.</p>
      <p>Les dialogues IA sont réservés aux <b>16 ans et plus</b>. Sinon, il te répondra avec ses phrases toutes faites.</p>
      <div class="talk-gate-btns"><button class="talk-gate-yes">J’ai 16 ans ou plus</button><button class="ghost talk-gate-no">Non</button></div>
    </div>
    <form class="talk-form">
      <input type="text" maxlength="240" autocomplete="off" placeholder="Dis-lui quelque chose… (Entrée)">
      <button type="button" class="talk-mic hidden" title="Parler au micro (Tab)">🎤</button>
      <button type="submit">➤</button>
    </form>`;
  document.body.appendChild(el);
  const who = el.querySelector('.talk-who');
  const log = el.querySelector('.talk-log');
  const form = el.querySelector('.talk-form');
  const input = form.querySelector('input');
  const mic = form.querySelector('.talk-mic');
  const questBtn = el.querySelector('.talk-quest');
  const acts = el.querySelector('.talk-acts');

  let npc = null, busy = false, source = null;
  const gate = el.querySelector('.talk-gate');
  let ageNo = false;
  try { ageNo = localStorage.getItem('lyon_age16') === '0'; } catch { /* */ }
  function showGate(on) {
    gate.classList.toggle('hidden', !on);
    form.classList.toggle('hidden', on);
  }
  el.querySelector('.talk-gate-yes').onclick = async () => {
    try {
      await apiFetch('/me/age16', { method: 'POST', body: '{}' });
      state.age16 = true;
      try { localStorage.setItem('lyon_age16', '1'); } catch { /* */ }
      showGate(false);
      setTimeout(() => input.focus(), 30);
    } catch (err) { line('sys', err.message); }
  };
  el.querySelector('.talk-gate-no').onclick = () => {
    ageNo = true;
    try { localStorage.setItem('lyon_age16', '0'); } catch { /* */ }
    close(); // il répondra avec ses répliques fixes au prochain E
  };

  // ⚑ sous chaque réplique générée : signalement de la réplique (journal serveur)
  function flagLine(d, cur, text) {
    const b = document.createElement('button');
    b.className = 'talk-flag';
    b.title = 'Signaler cette réplique';
    b.textContent = '⚑';
    b.onclick = async () => {
      b.disabled = true;
      try {
        const out = await apiFetch('/report', { method: 'POST', body: JSON.stringify({ kind: 'pnj', target: cur.id, reply: text, reason: 'autre' }) });
        b.textContent = '✓';
        line('sys', out.message);
      } catch (err) { b.disabled = false; line('sys', err.message); }
    };
    d.appendChild(b);
  }

  function line(cls, text) {
    const d = document.createElement('div');
    d.className = 'talk-line ' + cls;
    d.textContent = text;
    if (cls.startsWith('npc') || cls === 'me') d.dataset.noi18n = ''; // déjà dans la langue du joueur
    log.appendChild(d);
    while (log.children.length > 30) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    return d;
  }

  function stopVoice() {
    try { source?.stop(); } catch { /* déjà fini */ }
    source = null;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }

  // Résolue quand le PNJ a fini de parler (le micro peut alors se rouvrir)
  async function sayAloud(text, ttsId) {
    stopVoice();
    if (ttsId && !EN) { // voix Piper : françaises seulement
      try {
        const res = await fetch(`/api/tts/${ttsId}`);
        if (res.ok) {
          const { ctx: ac, master } = getAudioGraph();
          const buf = await ac.decodeAudioData(await res.arrayBuffer());
          if (!npc) return; // parti entre-temps
          const g = ac.createGain();
          g.gain.value = 1.6; // Piper sort assez bas face aux effets du jeu
          const src = ac.createBufferSource();
          source = src;
          src.buffer = buf;
          src.connect(g).connect(master);
          const done = new Promise((r) => { src.onended = r; });
          src.start();
          await done;
          if (source === src) source = null;
          return;
        }
      } catch { /* repli navigateur */ }
    }
    audio.speak(text, { pitch: PITCH[npc?.id] ?? 1, rate: 1.02, volume: 1, lang: EN ? 'en' : 'fr' });
    // synthèse du navigateur : on attend qu'elle se taise
    await new Promise((r) => setTimeout(r, 300));
    while ('speechSynthesis' in window && speechSynthesis.speaking) await new Promise((r) => setTimeout(r, 200));
  }

  // --- Micro NATIF : résultats intermédiaires écrits en direct dans le
  // champ, envoi automatique à la fin de la phrase
  let recog = null;
  function listenNative() {
    if (!SR || recog || busy || !npc) return;
    stopVoice();
    const r = new SR();
    recog = r;
    r.lang = EN ? 'en-US' : 'fr-FR';
    r.interimResults = true;
    r.continuous = false;
    let finalText = '';
    r.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
        else interim += e.results[i][0].transcript;
      }
      input.value = (finalText + interim).trim();
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        line('sys', 'Micro refusé par le navigateur.');
        setHandsFree(false);
      }
    };
    r.onend = () => {
      if (recog === r) recog = null;
      micState();
      if (npc && !busy && input.value.trim()) form.requestSubmit();
    };
    try { r.start(); } catch { recog = null; }
    micState();
  }
  function setHandsFree(on) {
    handsFree = on;
    try { localStorage.setItem('lyon_talk_voice', on ? '1' : '0'); } catch { /* stockage indisponible */ }
    if (!on && recog) { recog.onend = null; recog.abort(); recog = null; }
    micState();
  }
  function micState() {
    mic.classList.toggle('rec', !!recog || !!rec);
    mic.classList.toggle('on', handsFree);
    input.placeholder = recog ? '🔴 Je t’écoute…' : idleHint();
  }

  // --- Micro : MediaRecorder → PCM 16 kHz mono (OfflineAudioContext) → WAV
  // → /api/stt (whisper.cpp) → texte envoyé comme une réplique tapée.
  let rec = null;
  async function startRec() {
    if (rec || busy) return;
    stopVoice();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      line('sys', 'Micro refusé par le navigateur.');
      return;
    }
    if (!npc) { stream.getTracks().forEach((t) => t.stop()); return; }
    const mr = new MediaRecorder(stream);
    const chunks = [];
    mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise((r) => { mr.onstop = r; });
    mr.start();
    rec = { mr, stream, chunks, done, timer: setTimeout(() => stopRec(), 12000) };
    mic.classList.add('rec');
    mic.textContent = '⏹';
    input.placeholder = '🔴 Je t’écoute… (Tab ou ⏹ pour envoyer)';
  }

  async function stopRec(cancel = false) {
    if (!rec) return;
    const { mr, stream, chunks, done, timer } = rec;
    rec = null;
    clearTimeout(timer);
    mr.stop();
    await done;
    stream.getTracks().forEach((t) => t.stop());
    mic.classList.remove('rec');
    mic.textContent = '🎤';
    input.placeholder = 'Dis-lui quelque chose… (Entrée, ou 🎤 / Tab pour parler)';
    if (cancel || !npc || !chunks.length) return;
    const wait = line('me wait', '🎤 …');
    try {
      const wav = await toWav16k(new Blob(chunks, { type: mr.mimeType }));
      if (!wav) { wait.remove(); line('sys', 'Je t’ai pas entendu, parle plus fort !'); return; }
      const res = await fetch('/api/stt', {
        method: 'POST',
        headers: { 'Content-Type': 'audio/wav', Authorization: `Bearer ${state.auth?.token}` },
        body: wav,
      });
      const out = await res.json().catch(() => ({}));
      wait.remove();
      if (!res.ok) { line('sys', out.error ?? 'Micro indisponible.'); return; }
      if (!out.text) { line('sys', 'Je t’ai pas compris, réessaie.'); return; }
      input.value = out.text;
      form.requestSubmit();
    } catch {
      wait.remove();
      line('sys', 'Je t’ai pas compris, réessaie.');
    }
  }

  async function toWav16k(blob) {
    const { ctx: ac } = getAudioGraph();
    const src = await ac.decodeAudioData(await blob.arrayBuffer());
    const n = Math.min(Math.ceil(src.duration * 16000), 16000 * 14);
    if (n < 4000) return null; // moins d'un quart de seconde
    const off = new OfflineAudioContext(1, n, 16000);
    const s = off.createBufferSource();
    s.buffer = src;
    s.connect(off.destination);
    s.start();
    const pcm = (await off.startRendering()).getChannelData(0);
    let sum = 0, peak = 0;
    for (let i = 0; i < n; i++) { sum += pcm[i] * pcm[i]; peak = Math.max(peak, Math.abs(pcm[i])); }
    if (Math.sqrt(sum / n) < 0.004) return null; // silence
    const gain = peak > 0 ? Math.min(4, 0.9 / peak) : 1; // normalisation douce
    const buf = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buf);
    const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      const x = Math.max(-1, Math.min(1, pcm[i] * gain));
      v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
    }
    return buf;
  }

  // Natif : 🎤 allume/éteint le mode conversation. Repli : enregistrement
  // manuel envoyé à whisper (/api/stt).
  function micToggle() {
    if (SR) {
      if (handsFree) setHandsFree(false);
      else { setHandsFree(true); listenNative(); }
    } else if (rec) stopRec();
    else startRec();
  }
  mic.addEventListener('click', micToggle);

  // Missions (world/missions.js) : bouton 📜 = demander une course ; en
  // revenant avec l'objet, la remise se fait dès l'ouverture du dialogue.
  function questState() {
    const m = ctx.missions?.current();
    const mine = m && m.mission.npc === npc?.id;
    questBtn.classList.toggle('hidden', !ctx.missions || !state.auth || (m && !mine) || ctx.ville === 'chamonix');
    questBtn.textContent = mine ? '📜 Ma mission' : '📜 Mission';
  }
  questBtn.addEventListener('click', async () => {
    if (!npc || busy) return;
    const cur = npc;
    const m = ctx.missions.current();
    if (m && m.mission.npc === cur.id) {
      line('npc', m.stage === 'back' ? m.mission.demande : `Alors, ${m.mission.objet} ? C’est à ${m.mission.placeNom}, suis la balise !`);
      return;
    }
    busy = true;
    const wait = line('npc wait', '…');
    try {
      const out = await ctx.missions.ask(cur.id);
      wait.remove();
      if (npc !== cur) return;
      line('npc', out.demande);
      line('sys', `📜 Mission : ${out.emoji} ${out.objet} — ${out.placeNom}`);
      sayAloud(out.demande, out.tts);
    } catch (err) {
      wait.remove();
      if (npc === cur) line('sys', err.message);
    } finally {
      busy = false;
      questState();
    }
  });
  async function giveBack(cur, p) {
    busy = true;
    const wait = line('npc wait', '…');
    try {
      const res = await p;
      wait.remove();
      if (npc !== cur) return;
      line('npc', res.merci);
      line('sys', `⭐ +${res.xpGain} XP`);
      sayAloud(res.merci, res.tts);
    } catch (err) {
      wait.remove();
      if (npc === cur) line('sys', err.message);
    } finally {
      busy = false;
      questState();
    }
  }

  // Étapes de quête à répliques fixes (world/goneQuest.js) : répliques du PNJ
  // + boutons de choix, jouables sans IA
  function showBeat(cur, b) {
    acts.innerHTML = '';
    for (const l of b.lines ?? []) line('npc', l);
    acts.classList.toggle('hidden', !b.acts?.length);
    for (const a of b.acts ?? []) {
      const btn = document.createElement('button');
      btn.textContent = a.label;
      btn.onclick = async () => {
        if (busy || npc !== cur) return;
        busy = true;
        acts.querySelectorAll('button').forEach((x) => { x.disabled = true; });
        try {
          const out = await a.run();
          if (npc !== cur) return;
          acts.innerHTML = '';
          acts.classList.add('hidden');
          for (const l of out ?? []) {
            if (typeof l === 'string') { line('npc', l); sayAloud(l); } else line('sys', l.sys);
          }
        } catch (err) {
          if (npc === cur) { line('sys', err.message); acts.querySelectorAll('button').forEach((x) => { x.disabled = false; }); }
        } finally {
          busy = false;
        }
      };
      acts.appendChild(btn);
    }
  }

  function open(id, opts) {
    npc = { id, ...opts };
    who.textContent = `${opts.emoji ?? '💬'} ${opts.title}`;
    log.innerHTML = '';
    ctx.missions?.noteNpc(id);
    const back = ctx.missions?.handIn(id);
    const beat = !back && (ctx.goneQuest?.beat(id) || ctx.dahu?.beat(id));
    acts.innerHTML = '';
    acts.classList.add('hidden');
    if (back) giveBack(npc, back);
    else if (beat) {
      if ((id === 'guide' || id === 'patron') && opts.fallback) line('npc', opts.fallback());
      showBeat(npc, beat);
    }
    else if (opts.greet) line('npc', opts.greet);
    questState();
    showGate(available && !state.age16);
    // sans IA (ou moins de 16 ans), le panneau ne sert qu'à la quête : pas de saisie
    if (!available || (ageNo && !state.age16)) { form.classList.add('hidden'); gate.classList.add('hidden'); }
    el.classList.remove('hidden');
    state.overlayOpen = true;
    document.exitPointerLock?.();
    micState();
    // mode conversation : on écoute tout de suite (pas de clavier sur mobile)
    if (!state.age16 && available) return; // la case d'âge d'abord
    if (handsFree) setTimeout(listenNative, 250);
    else setTimeout(() => input.focus(), 30);
  }

  function close() {
    if (!npc) return;
    if (recog) { recog.onend = null; recog.abort(); recog = null; }
    stopRec(true);
    stopVoice();
    el.classList.add('hidden');
    input.value = '';
    input.blur();
    npc = null;
    state.overlayOpen = false;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || busy || !npc) return;
    input.value = '';
    line('me', text);
    const wait = line('npc wait', '…');
    busy = true;
    const cur = npc;
    try {
      const out = await apiFetch('/npc/talk', {
        method: 'POST',
        body: JSON.stringify({
          npc: cur.id, message: text, lang: EN ? 'en' : 'fr',
          scene: { dahu: ctx.dahu?.flags(), nuit: (ctx.env?.daylight ?? 1) < 0.35, pluie: rainAmount() > 0.3 },
        }),
      });
      wait.remove();
      if (npc !== cur) return;
      flagLine(line('npc', out.reply), cur, out.reply);
      sayAloud(out.reply, out.tts).then(() => {
        if (handsFree && npc === cur) listenNative(); // à toi de répondre
      });
    } catch (err) {
      wait.remove();
      if (npc !== cur) return;
      // IA coupée côté serveur : on retombe sur les répliques fixes
      if (/désactivés/.test(err.message)) available = false;
      if (/16 ans/.test(err.message)) { state.age16 = false; showGate(true); }
      line('sys', err.message);
      if (cur.fallback) line('npc', cur.fallback());
    } finally {
      busy = false;
    }
  });
  input.addEventListener('keydown', (e) => {
    e.stopPropagation(); // ZQSD, E, F… ne pilotent pas le jeu pendant la saisie
    if (e.key === 'Escape') close();
    else if (recog && e.key.length === 1) { // on tape : le micro se tait
      recog.onend = null; recog.abort(); recog = null; micState();
    }
    else if (e.key === 'Tab' && (SR || sttOn)) { e.preventDefault(); micToggle(); }
  });
  el.querySelector('.talk-close').addEventListener('click', close);

  // ctx.talkTo('patron', { title, emoji, greet, fallback }) → true si ouvert
  ctx.talkTo = (id, opts) => {
    if (!state.auth || state.overlayOpen) return false;
    // sans IA, le panneau ne s'ouvre que pour rendre une mission ou jouer
    // une étape de quête à répliques fixes
    const m = ctx.missions?.current();
    const fixed = (m && m.stage === 'back' && m.mission.npc === id) || !!ctx.goneQuest?.has(id) || !!ctx.dahu?.beat(id);
    if (!available && !fixed) return false;
    // a répondu « moins de 16 ans » : répliques fixes (sauf mission / quête)
    if (ageNo && !state.age16 && !fixed) return false;
    open(id, opts);
    return true;
  };
  return { close, isOpen: () => !!npc };
}
