// LES SONS DU VAL : torrent, chutes, gouttes de la grotte, dessous de l'eau, galop — boucles enregistrées (CC0,
// tools/sons/recuperer.py) dont seuls les gains bougent ; la musique du prototype (« répit ») aux moments calmes.
import { getAudioGraph, audio } from '../../audio.js';

const VOL = { torrent: 0.62, chute: 0.85, gouttes: 0.75, 'sous-eau': 0.95, galop: 0.8, repit: 0.34 };
export function creerSons() {
  const V = {}, but = {}; let lp = null, essai = 0;
  function demarrer(nom) {
    const A = getAudioGraph(); if (!A.ctx || A.ctx.state !== 'running') return;
    const v = V[nom] = { g: A.ctx.createGain(), src: null }; v.g.gain.value = 0;
    if (!lp) { lp = A.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 18000; lp.connect(A.master); }
    v.g.connect(nom === 'sous-eau' || nom === 'repit' ? A.master : lp); // (le monde s'étouffe quand on a la tête sous l'eau)
    A.echantillon(`foret-${nom}`).then((b) => { if (!b?.duration) return; const s = A.ctx.createBufferSource(); s.buffer = b; s.loop = true; if (nom !== 'repit') { s.loopStart = 0.3; s.loopEnd = Math.max(1, b.duration - 0.3); } s.connect(v.g); s.start(0, nom === 'repit' ? 0 : 0.3 + Math.random() * 2); v.src = s; });
  }
  return {
    regler(o) { Object.assign(but, o); },
    maj(dt, sousEau) {
      essai -= dt; const A = getAudioGraph(), t = A.ctx?.currentTime ?? 0;
      for (const n in but) { if (!V[n]) { if (but[n] > 0.02 && essai <= 0) demarrer(n); continue; } V[n].g.gain.setTargetAtTime(but[n] * VOL[n], t, n === 'repit' ? 1.1 : n === 'sous-eau' ? 0.06 : 0.25); }
      if (essai <= 0) essai = 0.5; if (lp) lp.frequency.setTargetAtTime(sousEau ? 340 : 18000, t, 0.05);
    },
    /** un son ponctuel, plus faible et sur le côté selon la distance (d m, pan −1..1) */
    coup(nom, vol = 1, d = 0, pan = 0, rate = 1) { const k = vol * Math.max(0, 1 - d / 60) ** 1.5; if (k > 0.01) audio.joue?.(`foret-${nom}`, { vol: k, pan, rate }); },
    fermer() { for (const n in V) { try { V[n].src?.stop(); } catch { /* déjà */ } V[n].g.disconnect(); } },
  };
}
