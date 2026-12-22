// Ambiance sonore du laboratoire de coco.png (world/cocoPng.js), synthétisée,
// chargée avec la salle et arrêtée en sortant. Trois couches :
//  - la machinerie (ronflement du secteur, ventilation), toujours là ;
//  - une MUSIQUE D'ATTENTE de standard téléphonique (thème original), qui se
//    dérègle à mesure que l'absurdité monte — et rejoue juste, et en grand, à la
//    fin ;
//  - la « voix » de Coco : une nappe qui gonfle avec les noix de coco.
import { getAudioGraph } from './audio.js';

const hz = (m) => 440 * 2 ** ((m - 69) / 12);
// 8 mesures : [basse, accord], et une mélodie en croches (0 = silence)
const GRILLE = [[38, [65, 69, 72, 76]], [43, [65, 71, 74, 76]], [36, [64, 67, 71, 74]], [45, [64, 67, 73, 76]], [38, [65, 69, 72, 77]], [43, [65, 69, 71, 77]], [36, [64, 67, 71, 74]], [36, [64, 69, 71, 74]]];
const AIR = [81, 0, 79, 77, 0, 76, 77, 0, 74, 0, 0, 76, 77, 0, 79, 0, 76, 0, 74, 71, 0, 72, 74, 0, 73, 0, 0, 0, 69, 0, 76, 0,
  81, 0, 79, 77, 0, 76, 77, 79, 81, 0, 0, 79, 77, 0, 74, 0, 72, 0, 71, 72, 0, 76, 0, 79, 0, 0, 0, 0, 0, 0, 0, 0];

export function creerSonCoco() {
  const { ctx: a, master, bruit, bruitLong } = getAudioGraph();
  const sortie = a.createGain(); sortie.gain.value = 0; sortie.connect(master);
  sortie.gain.setTargetAtTime(1, a.currentTime, 0.6);
  const gain = (v, vers = sortie) => { const g = a.createGain(); g.gain.value = v; g.connect(vers); return g; };
  const filtre = (type, f, q, vers) => { const b = a.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(vers); return b; };
  const perm = [];
  const osc = (type, f, vers) => { const o = a.createOscillator(); o.type = type; o.frequency.value = f; o.connect(vers); o.start(); perm.push(o); return o; };

  // machinerie
  const gMach = gain(0.0001);
  const fM = filtre('lowpass', 260, 0.6, gMach);
  osc('sawtooth', 50, gain(0.10, fM)); osc('sine', 100, gain(0.22, fM)); osc('sine', 150.4, gain(0.07, fM));
  const vent = a.createBufferSource(); vent.buffer = bruitLong ?? bruit; vent.loop = true; vent.connect(filtre('bandpass', 420, 0.5, gain(0.5, gMach))); vent.start(); perm.push(vent);
  // nappe de Coco : trois voix désaccordées dans deux formants
  const gCoco = gain(0.0001);
  const f1 = filtre('bandpass', 420, 6, gCoco), f2 = filtre('bandpass', 1100, 8, gCoco);
  const voix = [hz(45), hz(52), hz(57.12)].map((f) => { const g = gain(0.3, f1); g.connect(f2); return osc('sawtooth', f, g); });

  // musique
  const gMus = gain(0.0001);
  const bas = filtre('lowpass', 2300, 0.8, gMus), tel = filtre('highpass', 480, 0.8, bas);
  const note = (m, t, d, v, type = 'triangle', dec = 0) => {
    const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = hz(m); o.detune.value = dec;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(tel); o.start(t); o.stop(t + d + 0.03);
  };
  const e = { mach: 0.5, coco: 0, mus: 0.5, derive: 0, grand: 0 };
  let pas = 0, prochain = a.currentTime + 0.4, graine = 7;
  const hasard = () => ((graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0) / 4294967296);
  function croche(t, dur) {
    const mesure = Math.floor(pas / 8) % 8, c = pas % 8, [b, acc] = GRILLE[mesure], k = e.derive;
    const faux = () => (hasard() - 0.5) * 190 * k * k; // cents : juste au départ
    const saut = k > 0.35 && hasard() < (k - 0.3) * 0.3;
    if (c === 0 || c === 3 || c === 6) note(b + (c === 3 ? 7 : 0) + (e.grand ? 0 : 12), t, dur * 2.2, 0.16, 'triangle', faux());
    if (c === 2 || c === 5) for (const n of acc) note(n - (saut ? 1 : 0), t, dur * 0.9, 0.045, 'square', faux());
    const m = AIR[pas % 64];
    if (m && !(saut && hasard() < 0.5)) { note(m + (saut ? 6 : 0), t, dur * 1.9, 0.13, 'triangle', faux()); if (e.grand) note(m - 12, t, dur * 2.4, 0.08, 'sine'); }
    pas++;
  }

  const bruitCourt = (t, d, f, v, type = 'bandpass', q = 1) => { const s = a.createBufferSource(); s.buffer = bruit; const g = a.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(filtre(type, f, q, g)); g.connect(sortie); s.start(t, hasard() * 0.5, d + 0.05); };
  const ton = (f, t, d, v, type = 'sine', f1b = f) => { const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f1b, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(sortie); o.start(t); o.stop(t + d + 0.03); };
  const M = () => a.currentTime + 0.01;

  return {
    etat: e, // (bancs, labo des sons)
    // mach, coco, mus, derive, grand : cibles 0 → 1
    regler(o) { Object.assign(e, o); },
    maj() {
      const t = a.currentTime;
      if (a.state !== 'running') return;
      gMach.gain.setTargetAtTime(Math.max(0.0001, e.mach * 0.20), t, 0.25);
      gCoco.gain.setTargetAtTime(Math.max(0.0001, e.coco * 0.30), t, 0.4);
      gMus.gain.setTargetAtTime(Math.max(0.0001, e.mus * (e.grand ? 0.62 : 0.42)), t, 0.12);
      bas.frequency.setTargetAtTime(e.grand ? 7000 : 2300 - 900 * e.derive, t, 0.4); tel.frequency.setTargetAtTime(e.grand ? 60 : 480, t, 0.4);
      f1.frequency.setTargetAtTime(420 + 160 * Math.sin(t * 0.7), t, 0.1); f2.frequency.setTargetAtTime(1100 + 420 * Math.sin(t * 0.43 + 1), t, 0.1);
      voix.forEach((o, i) => o.detune.setTargetAtTime(28 * e.coco * Math.sin(t * (0.5 + i * 0.23) + i), t, 0.1));
      if (prochain < t - 0.5) prochain = t + 0.05; // onglet revenu au premier plan
      while (prochain < t + 0.2) {
        const dur = 60 / (104 - 26 * e.derive + 7 * e.derive * Math.sin(prochain * 0.9)) / 2;
        if (e.mus > 0.01) croche(prochain, dur);
        prochain += dur * (pas % 2 ? 1.16 : 0.84);
      }
    },
    reprendre() { pas = 0; },
    lampe() { const t = M(); bruitCourt(t, 0.05, 2600, 0.35); ton(96, t, 0.22, 0.4, 'triangle', 52); ton(100, t + 0.05, 0.6, 0.05, 'sawtooth', 100); },
    coupure() { const t = M(); ton(180, t, 1.5, 0.45, 'sawtooth', 24); bruitCourt(t, 0.09, 900, 0.6); },
    dalle(rang) { ton(330 * 2 ** ([0, 2, 4, 7, 9][rang % 5] / 12), M(), 0.32, 0.16, 'sine'); },
    levier(ok) { const t = M(); bruitCourt(t, 0.08, 700, 0.6); ton(150, t, 0.12, 0.35, 'square', 70); if (ok) [0, 4, 7].forEach((n, i) => ton(hz(72 + n), t + 0.18 + i * 0.09, 0.4, 0.16, 'triangle')); else ton(210, t + 0.16, 0.5, 0.2, 'sawtooth', 120); },
    signe() { ton(880, M(), 0.09, 0.12, 'triangle', 990); },
    battants() { const t = M(); for (let i = 0; i < 16; i++) bruitCourt(t + i * 0.18, 0.16, 120 + (i % 3) * 40, 0.5, 'lowpass'); ton(42, t, 3, 0.45, 'triangle', 36); },
    quartier(i) { ton(hz(60 + [0, 4, 7, 11, 14, 16, 19][i % 7]), M(), 1.6, 0.11, 'sine'); },
    geante() { const t = M(); ton(44, t, 4.5, 0.55, 'sine', 31); ton(66, t, 4.5, 0.2, 'triangle', 46); bruitCourt(t, 3, 90, 0.5, 'lowpass'); },
    // la fosse : l'air qui file (durée), le sol, les serpents, le tigre, la corde
    chute(d) { const t = M(); const s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter(); s.buffer = bruitLong ?? bruit; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.7; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(1900, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.1, t + d); g.gain.setTargetAtTime(0.0001, t + d, 0.03); s.connect(f).connect(g).connect(sortie); s.start(t); s.stop(t + d + 0.3); ton(760, t, d, 0.05, 'sine', 170); },
    impact() { const t = M(); bruitCourt(t, 0.35, 150, 1.4, 'lowpass'); ton(74, t, 0.5, 0.7, 'sine', 32); bruitCourt(t + 0.06, 0.5, 900, 0.18); },
    dalleCede() { const t = M(); for (let i = 0; i < 5; i++) bruitCourt(t + i * 0.045, 0.09, 500 + hasard() * 1400, 0.5); ton(120, t, 0.4, 0.4, 'square', 46); },
    siffle() { const t = M(), d = 0.7 + hasard() * 0.8; bruitCourt(t, d, 5200, 0.16, 'highpass', 0.7); for (let i = 0; i < 9; i++) bruitCourt(t + d * 0.6 + i * 0.045, 0.03, 3400, 0.10); },
    grogne(v = 1) { const t = M(), g = a.createGain(), f = filtre('lowpass', 420, 3, g); g.connect(sortie); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.75 * v, t + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.3); f.frequency.setValueAtTime(240, t); f.frequency.linearRampToValueAtTime(620, t + 0.6); f.frequency.linearRampToValueAtTime(180, t + 2.2);
      const o = a.createOscillator(), m = a.createOscillator(), mg = a.createGain(), am = a.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(62, t); o.frequency.linearRampToValueAtTime(48, t + 2.2); m.frequency.value = 23; mg.gain.value = 0.55; am.gain.value = 0.6; m.connect(mg).connect(am.gain); o.connect(am).connect(f); o.start(t); m.start(t); o.stop(t + 2.4); m.stop(t + 2.4); },
    // les dalles se réveillent ; une morsure (serrée, tout près) ; la corde qui arrive en tas
    arme() { const t = M(); bruitCourt(t, 0.12, 180, 1.1, 'lowpass'); for (let i = 0; i < 5; i++) { bruitCourt(t + 0.1 + i * 0.07, 0.05, 1500 + i * 300, 0.4); ton(110 * 2 ** (i / 5), t + 0.1 + i * 0.07, 0.3, 0.12, 'sawtooth'); } ton(98, t + 0.1, 1.1, 0.3, 'triangle', 196); },
    mord() { const t = M(); this.grogne(1.5); bruitCourt(t + 0.02, 0.06, 1900, 0.8); bruitCourt(t + 0.05, 0.22, 170, 1.5, 'lowpass'); ton(130, t, 0.25, 0.5, 'square', 44); },
    tasDeCorde() { const t = M(); for (let i = 0; i < 6; i++) bruitCourt(t + i * 0.035, 0.14, 260 - i * 20, 0.8, 'lowpass'); },
    mort() { const t = M(); ton(220, t, 1.6, 0.4, 'triangle', 41); ton(233, t, 1.6, 0.25, 'triangle', 43); bruitCourt(t, 0.6, 120, 1.2, 'lowpass'); },
    grince() { const t = M(); for (let i = 0; i < 26; i++) ton(310 + 70 * Math.sin(i * 0.9) + hasard() * 40, t + i * 0.075, 0.07, 0.05, 'sawtooth'); },
    corde() { const t = M(); bruitCourt(t, 0.5, 1500, 0.3); bruitCourt(t + 0.5, 0.16, 300, 0.6, 'lowpass'); },
    // la porte timide, la pièce qui se retourne, l'inversion, l'ordinateur
    timide(on) { const t = M(); if (on) [0, 3, 7].forEach((n, i) => ton(hz(76 + n), t + i * 0.12, 0.35, 0.09, 'sine')); else { ton(hz(83), t, 0.16, 0.16, 'sine', hz(88)); bruitCourt(t + 0.12, 0.14, 220, 0.8, 'lowpass'); } },
    tourne() { const t = M(); ton(48, t, 2, 0.6, 'triangle', 96); ton(97, t, 1.9, 0.12, 'sawtooth', 44); bruitCourt(t, 1.9, 160, 0.7, 'lowpass'); bruitCourt(t + 1.8, 0.3, 240, 1.1, 'lowpass'); },
    negatif(on) { const t = M(); ton(on ? 1400 : 180, t, 0.7, 0.2, 'sawtooth', on ? 120 : 1200); bruitCourt(t, 0.12, 3000, 0.4); },
    avale() { const t = M(); ton(420, t, 0.5, 0.12, 'square', 300); bruitCourt(t + 0.35, 0.12, 500, 0.7); for (let i = 0; i < 14; i++) ton(90 + hasard() * 240, t + 0.7 + i * 0.11, 0.05, 0.10, 'square'); },
    question() { const t = M(); ton(hz(72), t, 0.3, 0.2, 'triangle'); ton(hz(65), t + 0.28, 0.7, 0.2, 'triangle'); },
    plat() { const t = M(); ton(1900, t, 0.05, 0.2, 'square'); bruitCourt(t, 0.05, 4000, 0.3); },
    tombe() { const t = M(); bruitCourt(t, 0.2, 700, 0.9); bruitCourt(t + 0.03, 0.25, 180, 0.8, 'lowpass'); },
    arreter() { sortie.gain.setTargetAtTime(0.0001, a.currentTime, 0.15); setTimeout(() => { for (const o of perm) try { o.stop(); } catch { /* déjà arrêté */ } sortie.disconnect(); }, 900); },
  };
}
