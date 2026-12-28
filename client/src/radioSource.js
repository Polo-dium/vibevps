import { getAudioGraph } from './audio.js';
import { enOnde, enAntenne } from './radios.js';

// Un POSTE de radio : un <audio> calé sur l'horloge commune de la station
// (radios.js), un passe-bas (musique étouffée derrière une vitre ou un mur),
// un panoramique, un volume. Rien n'est téléchargé tant qu'il est inaudible,
// et le fichier est lu en direct par morceaux (requêtes partielles).
export function creerPoste() {
  let g = null, el = null, filtre = null, pan = null, gain = null;
  let fichier = null, station = 0, dernierEssai = 0, dernierCalage = 0, demande = 0;
  const manquants = new Set();

  function preparer() {
    if (el) return;
    g = getAudioGraph();
    el = new Audio();
    el.preload = 'auto';
    el.addEventListener('error', () => {
      if (!fichier || manquants.has(fichier)) return;
      manquants.add(fichier);
      console.warn(`📻 /radios/${fichier} introuvable.`);
    });
    // un morceau refusé une fois (réseau coupé) est retenté une minute après
    filtre = g.ctx.createBiquadFilter();
    filtre.type = 'lowpass';
    filtre.frequency.value = 18000;
    gain = g.ctx.createGain();
    gain.gain.value = 0;
    pan = g.ctx.createStereoPanner?.() ?? null;
    g.ctx.createMediaElementSource(el).connect(filtre).connect(gain);
    if (pan) gain.connect(pan).connect(g.master); else gain.connect(g.master);
  }
  const vers = (p, v, tau) => p.setTargetAtTime(v, g.ctx.currentTime, tau);

  // Grésillement de recherche de station (bruit commun filtré)
  function gresille(vol) {
    const s = g.ctx.createBufferSource(), f = g.ctx.createBiquadFilter(), v = g.ctx.createGain();
    s.buffer = g.bruit; s.loop = true;
    f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.7;
    const t = g.ctx.currentTime;
    f.frequency.linearRampToValueAtTime(900, t + 0.28);
    v.gain.setValueAtTime(vol, t);
    v.gain.exponentialRampToValueAtTime(0.0005, t + 0.32);
    s.connect(f).connect(v).connect(g.master);
    s.start(t); s.stop(t + 0.34);
  }

  return {
    get station() { return station; },
    get element() { return el; }, // (bancs d'essai)
    // À appeler plusieurs fois par seconde ; n = 0 : éteint
    regler(n, volume, { coupe = 18000, cote = 0, recherche = false } = {}) {
      if (!enAntenne(n)) n = 0;
      const muet = !n || volume < 0.003;
      if (muet && !el) { station = n; return null; }
      preparer();
      const now = performance.now();
      if (recherche && n !== station) gresille(0.05);
      station = n;
      if (muet) {
        vers(gain.gain, 0, 0.12);
        if (!el.paused && now - demande > 700) el.pause(); // le temps du fondu
        return n ? enOnde(n) : null;
      }
      demande = now;
      const o = enOnde(n);
      if (o.file !== fichier) {
        fichier = o.file;
        gain.gain.cancelScheduledValues(g.ctx.currentTime);
        gain.gain.value = 0;
        el.src = `/radios/${o.file}`;
        dernierEssai = 0;
      }
      vers(gain.gain, o.joue ? volume : 0, 0.15);
      vers(filtre.frequency, coupe, 0.12);
      if (pan) vers(pan.pan, Math.max(-1, Math.min(1, cote)), 0.1);
      if (!o.joue) { if (!el.paused) el.pause(); return o; }
      if (el.paused) {
        if (now - dernierEssai < (manquants.has(fichier) ? 60000 : 900)) return o;
        dernierEssai = now;
        if (manquants.delete(fichier)) el.load();
        el.currentTime = o.t;
        el.play().catch(() => {}); // refusé tant qu'aucun geste n'a eu lieu
        dernierCalage = now;
      } else if (now - dernierCalage > 2500 && !el.seeking && el.readyState >= 2) {
        dernierCalage = now;
        // réseau lent ou onglet en veille : on revient sur l'horloge commune
        if (Math.abs(el.currentTime - o.t) > 0.8) el.currentTime = o.t + 0.05;
      }
      return o;
    },
    couper() { this.regler(0, 0); if (el) el.pause(); },
  };
}
