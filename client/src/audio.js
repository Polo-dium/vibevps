import { enveloppe, retardAudio } from './voixSignal.js';
import { boiteHyper } from './player/boite.js';
// Audio 100 % procédural : WebAudio pour les bruitages, synthèse vocale pour
// les annonces et les PNJ. Aucun fichier audio à charger.

let ctx = null;
let master = null;
let muet = false; // monde chargé caché (cadre.js) : aucun son avant d'être affiché
// boucles enregistrées de la motoneige (chargées au premier démarrage, gardées)
let motoBufs = null;
function chargerMoto() {
  if (!motoBufs) {
    motoBufs = Promise.all(['ralenti', 'regime'].map((n) => fetch(`/sons/motoneige-${n}.mp3`)
      .then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })
      .then((b) => ctx.decodeAudioData(b)))).catch(() => { motoBufs = null; return null; });
  }
  return motoBufs;
}
// boucles enregistrées du moteur des voitures (CC0, voir public/sons/SOURCES.md)
let autoBufs = null;
function chargerAuto() {
  if (!autoBufs) {
    autoBufs = Promise.all([0, 1, 2].map((n) => fetch(`/sons/voiture-${n}.wav`)
      .then((r) => { if (!r.ok) throw new Error(String(n)); return r.arrayBuffer(); })
      .then((b) => ctx.decodeAudioData(b)))).catch(() => { autoBufs = null; return null; });
  }
  return autoBufs;
}
// fondamentale mesurée de chaque boucle (Hz) : sert à les accorder entre elles
const AUTO_F = [43.6, 65.7, 76.4];
// moteur de l'hypersportive : ralenti, vrai V12, plein gaz + coup de gaz au
// démarrage (CC0, tools/sons/hyper.py) ; [fichier, durée de la boucle, hauteur en Hz]
const HYPER = [['hyper-ralenti', 5.9992, 54], ['hyper-mi', 5.9954, 110], ['hyper-gaz', 5.9839, 250]];
// FORMULE 1 (tools/sons/f1.py, CC0) : le V10 de 2003 enregistré à Suzuka en haut, un V8 de 2012 plus bas
const F1_SON = [['f1-ralenti', 5.9791, 285], ['f1-mi', 5.9989, 500], ['f1-gaz', 5.9962, 700]];
// … et la rouge, tout en V8 de 2012 : ralenti, montée, pied au plancher
const F1_V8 = [['f1-ralenti', 5.9791, 285], ['f1-mi', 5.9989, 500], ['f1-v8-gaz', 5.9757, 570]];
const BOUCLES = { hyper: HYPER, f1: F1_SON, f1v8: F1_V8 };
const hyperBufs = {};
function chargerHyperSon(quoi) {
  return (hyperBufs[quoi] ??= Promise.all([...BOUCLES[quoi].map((h) => h[0]), ...(quoi === 'hyper' ? ['hyper-demarrage'] : [])].map((n) => fetch(`/sons/${n}.mp3`)
    .then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })
    .then((b) => ctx.decodeAudioData(b)))).catch(() => { hyperBufs[quoi] = null; return null; }));
}
// Rafale : quatre boucles enregistrées [fichier, durée] (tools/sons/rafale.py, CC0)
const JET = { bord: ['rafale-bord', 8], ralenti: ['rafale-ralenti', 6], plein: ['rafale-plein', 7], pc: ['rafale-pc-tenu', 12.6] };
const MASQUE = { inspire: ['masque-inspire-0', 'masque-inspire-1', 'masque-inspire-2'], expire: ['masque-expire-0', 'masque-expire-1', 'masque-expire-2'] };
let noiseBuffer = null;
let frVoice = null, enVoice = null;

function ensure() {
  if (ctx) return ctx;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain();
  master.gain.value = muet ? 0 : 0.5;
  master.connect(ctx.destination);

  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

// Le navigateur exige un geste utilisateur pour démarrer l'audio
function unlock() {
  ensure();
  if (ctx.state === 'suspended') ctx.resume();
  precharger();
  if ('speechSynthesis' in window) pickVoice();
}
window.addEventListener('pointerdown', unlock, { once: false });
window.addEventListener('keydown', unlock, { once: false });

function pickVoice() {
  const voices = speechSynthesis.getVoices();
  frVoice = voices.find((v) => v.lang?.toLowerCase().startsWith('fr')) ?? null;
  enVoice = voices.find((v) => v.lang?.toLowerCase().startsWith('en-gb')) ?? voices.find((v) => v.lang?.toLowerCase().startsWith('en')) ?? null;
}
if ('speechSynthesis' in window) {
  speechSynthesis.onvoiceschanged = pickVoice;
}

function noise(duration, { type = 'lowpass', freq = 1000, q = 1, gain = 0.2, at = 0 } = {}) {
  ensure();
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.playbackRate.value = 0.7 + Math.random() * 0.6;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + duration);
  src.connect(filter).connect(g).connect(master);
  src.start(t);
  src.stop(t + duration + 0.05);
}

function tone(freq, duration, { type = 'sine', gain = 0.15, at = 0, slideTo = null } = {}) {
  ensure();
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

// Bruit « brun » de 4 s (grave, sans motif d'une seconde) : tonnerre, rumeur de
// la ville, vent (ambiance.js)
let _bruitLong = null;
function bruitLong() {
  ensure();
  if (_bruitLong) return _bruitLong;
  const n = ctx.sampleRate * 4;
  _bruitLong = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = _bruitLong.getChannelData(0);
  // raccord de boucle : le début est fondu depuis la SUITE de la fin (50 ms)
  const f = Math.floor(ctx.sampleRate * 0.05), suite = new Float32Array(f);
  let v = 0;
  for (let i = 0; i < n + f; i++) {
    v = (v + (Math.random() * 2 - 1) * 0.06) / 1.006;
    if (i < n) d[i] = v * 3.2; else suite[i - n] = v * 3.2;
  }
  for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + suite[i] * (1 - k); }
  return _bruitLong;
}

// ÉCHANTILLONS ENREGISTRÉS (21/12/2026, Polo : « ça fait placeholder ») :
// sons CC0 de public/sons (tools/sons/recuperer.py, SOURCES-ECHANTILLONS.md),
// chargés à la demande et gardés décodés. `jouer` rend false tant que le
// fichier n'est pas là (ou a échoué) : l'appelant joue alors l'ancienne synthèse.
// à augmenter quand une voix est refaite sous le même nom (gardée un an sinon)
const VERSION_VOIX = '?v=3';
const ECH = new Map(); // nom -> AudioBuffer | Promise | null (échec)
const SANS_ECH = typeof location !== 'undefined' && /[?&]sonssynth/.test(location.search);
export function echantillon(nom) {
  ensure();
  if (SANS_ECH) return Promise.resolve(null);
  const v = ECH.get(nom);
  if (v !== undefined) return Promise.resolve(v);
  const p = fetch(`/sons/${nom}.mp3${nom.startsWith('../voix/') ? VERSION_VOIX : ''}`)
    .then((r) => { if (!r.ok) throw new Error(nom); return r.arrayBuffer(); })
    .then((b) => ctx.decodeAudioData(b))
    .then((buf) => { ECH.set(nom, buf); return buf; })
    .catch(() => { ECH.set(nom, null); return null; });
  ECH.set(nom, p);
  return p;
}
function jouer(nom, { vol = 1, rate = 1, pan = 0, at = 0, flou = 0.04, panFin = null } = {}) {
  if (!ctx || SANS_ECH) return false;
  const buf = ECH.get(nom);
  if (buf === undefined) { echantillon(nom); return false; }
  if (!buf || typeof buf.then === 'function') return false;
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * flou); // jamais deux fois le même son
  const g = ctx.createGain(); g.gain.value = vol;
  if ((pan || panFin != null) && ctx.createStereoPanner) {
    const pn = ctx.createStereoPanner();
    pn.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), t);
    if (panFin != null) pn.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, panFin)), t + buf.duration / rate);
    src.connect(g).connect(pn).connect(master);
  } else src.connect(g).connect(master);
  src.start(t);
  return true;
}
const hasard = (n) => Math.floor(Math.random() * n);
// tir de chaque arme : [échantillon, hauteur, volume]
const TIRS = {
  ak: ['tir-ak', 1, 0.8], m16: ['tir-fusil', 0.94, 0.8], m4: ['tir-fusil', 1, 0.8], famas: ['tir-fusil', 1.09, 0.75],
  mp5: ['tir-smg', 1, 0.7], akimbo: ['tir-pistolet', 1, 0.75], pistolet: ['tir-pistolet', 0.94, 0.85], pistil: ['foret-visqueux', 1.45, 0.5], pompe: ['tir-pompe', 1, 0.9], sniper: ['tir-sniper', 0.92, 0.95],
  kar98k: ['tir-kar', 1, 0.95], kar98ks: ['tir-kar', 1, 0.95], minigun: ['tir-ak', 1.18, 0.6], bazooka: ['roquette', 1, 0.9],
};
// à charger dès que le son est débloqué : ce qui doit répondre au premier coup
// [échantillon, volume] : niveaux moyens égalisés à l'oreille des mesures
const CHOCS = {
  mur: [['choc-fort-0', 0.75], ['choc-fort-1', 0.6], ['choc-fort-2', 0.95], ['choc', 0.8]],
  tole: [['choc-tole-0', 0.95], ['choc-tole-1', 0.4], ['choc-tole-2', 0.7], ['choc-fort-1', 0.5]],
  petit: [['choc-petit-0', 0.55], ['choc-petit-1', 0.6], ['choc-tole-0', 0.55]],
  frotte: [['choc-frotte', 0.45], ['choc-petit-1', 0.45]],
};
// décor qui casse (world/casse.js) : [échantillon, volume]
const CASSES = {
  bois: [['casse-bois-0', 0.7], ['casse-bois-1', 0.65], ['casse-bois-2', 0.7]],
  metal: [['casse-metal-0', 0.6], ['casse-metal-1', 0.55], ['casse-metal-2', 0.6]],
  arbre: [['arbre-craque', 0.95]], chute: [['arbre-chute', 0.85]], tronc: [['choc-petit-0', 0.7], ['choc-petit-1', 0.7]],
};
let dernierChoc = '', dernierCasse = '', finCasse = 0;
const TOT = ['tir-ak', 'tir-fusil', 'tir-smg', 'tir-pistolet', 'tir-pompe', 'tir-sniper', 'tir-kar', 'recharge', 'pompe-arme', 'roquette-enfile', 'roquette-calee', 'pas-0', 'pas-1', 'pas-2', 'pas-3', 'explosion-0', 'explosion-1', 'lame', 'lame-touche', 'chargeur-ak-sort', 'chargeur-ak-entre', 'culasse-ak', 'chargeur-sort', 'chargeur-entre', 'culasse-claque', 'culasse-ar', 'cartouche-tube', 'pompe-recule', 'pompe-avance'];
// bruits de rechargement : [échantillon, volume, hauteur du repli, claquements]
const GESTES = {
  'ak-sort': ['chargeur-ak-sort', 0.75, 900, 1], 'ak-entre': ['chargeur-ak-entre', 0.9, 700, 2], 'ak-culasse': ['culasse-ak', 0.95, 1300, 2],
  sort: ['chargeur-sort', 0.7, 1100, 1], entre: ['chargeur-entre', 0.8, 800, 2], culasse: ['culasse-claque', 0.8, 1500, 1], 'culasse-ar': ['culasse-ar', 0.8, 1400, 2],
  cartouche: ['cartouche-tube', 0.7, 1600, 1], 'pompe-recule': ['pompe-recule', 0.6, 1500, 1], 'pompe-avance': ['pompe-avance', 0.65, 2100, 1],
};
// pas dans la neige (enregistrés) : jamais deux fois le même de suite
let pasAvant = -1;
function pasNeige(genre, vol, pan, rate) {
  const n = genre > 1 ? 8 : 5; let i = hasard(n); if (i === pasAvant) i = (i + 1) % n;
  if (!jouer(genre > 1 ? `pas-neige-${i}` : `pas-neige-fine-${i}`, { vol, pan, rate, flou: 0.07 })) return false;
  pasAvant = i; return true;
}
let totFait = false;
function precharger() { if (totFait || !ctx) return; totFait = true; setTimeout(() => TOT.forEach((n) => echantillon(n)), 1500); }

// Accès bas niveau pour le séquenceur musical (music.js) : même contexte,
// même master — la musique suit le volume général du jeu.
export function getAudioGraph() {
  ensure();
  return { ctx, master, bruit: noiseBuffer, bruitLong: bruitLong(), echantillon };
}

// Pluie : boucle de bruit filtré persistante, dont seul le gain bouge —
// zéro allocation par frame, montée/retombée douces avec l'averse.
let rainNodes = null;
function ensureRain() {
  if (rainNodes) return rainNodes;
  ensure();
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  src.playbackRate.value = 0.55;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 850;
  const g = ctx.createGain();
  g.gain.value = 0;
  src.connect(filter).connect(g).connect(master);
  src.start();
  rainNodes = { g };
  return rainNodes;
}

export const audio = {
  /** page quittée : un contexte audio ouvert garderait toute la page en mémoire */
  fermer() { ctx?.close?.(); },
  silence(on) { muet = !!on; if (master && ctx) master.gain.setTargetAtTime(muet ? 0 : 0.5, ctx.currentTime, 0.08); },
  // on parle au micro : le jeu se fait discret, sinon le haut-parleur couvre la voix (ui/talk.js)
  discret(on) { if (master && ctx && !muet) master.gain.setTargetAtTime(on ? 0.11 : 0.5, ctx.currentTime, on ? 0.05 : 0.2); },
  // Niveau de pluie 0..1 (voir world/weather.js)
  // (bruit de pluie RETIRÉ à la demande de Polo, 13/11/2026 : la pluie reste
  // visible, elle ne s'entend plus — l'appel est gardé pour weather.js)
  rain() {
    if (rainNodes && ctx) rainNodes.g.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
  },
  // Pas : intensité 0..1 selon la vitesse
  // `neige` : 0 = sol dur, 1 = neige fine (ville), 2 = croûte qui craque (montagne)
  footstep(intensity = 1, neige = 0) {
    if (!ctx) return;
    if (neige && pasNeige(neige, 0.42 + 0.3 * intensity, 0, 0.98 + 0.1 * intensity)) return;
    if (jouer(`pas-${hasard(4)}`, { vol: 0.22 + 0.3 * intensity, flou: 0.08 })) return;
    noise(0.07, { freq: 320 + Math.random() * 180, gain: 0.07 + 0.09 * intensity });
  },
  // PAS D'UN AUTRE COMBATTANT, spatialisés (07/12/2026) : `vol` 0..1 (déjà
  // atténué par la distance), `pan` −1 (gauche) … 1 (droite), `behind` 0..1
  // (derrière soi : plus sourd — on sait d'où ça vient, devant ou derrière).
  // Deux couches : talon (bruit grave) + frottement de semelle (aigu bref).
  stepAt(vol, pan = 0, behind = 0, metal = false, neige = 0) {
    if (!ctx || vol < 0.01) return;
    if (neige && pasNeige(neige, vol * (0.9 - 0.35 * behind), pan, 1 - 0.1 * behind)) return;
    if (!metal && jouer(`pas-${hasard(4)}`, { vol: vol * (0.6 - 0.25 * behind), pan, flou: 0.08, rate: 1 - 0.1 * behind })) return;
    const t = ctx.currentTime;
    const out = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    if (out.pan) out.pan.value = Math.max(-1, Math.min(1, pan));
    out.connect(master);
    const layer = (dur, type, freq, gain, at = 0) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq * (1 - 0.55 * behind); f.Q.value = 0.9;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain * vol, t + at);
      g.gain.exponentialRampToValueAtTime(0.0008, t + at + dur);
      src.connect(f).connect(g).connect(out);
      src.start(t + at, Math.random() * 0.5);
      src.stop(t + at + dur + 0.03);
    };
    layer(0.09, 'lowpass', 260 + Math.random() * 80, 0.55);
    layer(0.05, 'bandpass', metal ? 3200 : 1700 + Math.random() * 500, metal ? 0.3 : 0.22, 0.012);
  },
  // ZOMBIES : râle guttural (dents de scie grave + formants qui bougent,
  // souffle), spatialisé en panoramique ; variante 4 = cri d'attaque
  zombieGroan(vol = 1, pan = 0, variant = 0) {
    if (!ctx || vol < 0.02) return;
    const t = ctx.currentTime;
    const attack = variant === 4;
    const d = attack ? 0.55 : 0.9 + (variant % 3) * 0.35;
    const f0 = attack ? 120 : [68, 82, 58, 95][variant % 4];
    const out = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    if (out.pan) out.pan.value = Math.max(-1, Math.min(1, pan));
    out.connect(master);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.linearRampToValueAtTime(f0 * (attack ? 1.6 : 1.25), t + d * 0.3);
    osc.frequency.linearRampToValueAtTime(f0 * 0.8, t + d);
    // gorge qui accroche : modulation lente et irrégulière
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.type = 'square';
    lfo.frequency.value = 13 + variant * 3;
    lg.gain.value = f0 * 0.18;
    lfo.connect(lg).connect(osc.frequency);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime((attack ? 0.5 : 0.32) * vol, t + 0.08);
    env.gain.exponentialRampToValueAtTime(0.0001, t + d);
    [[420, 6, 1], [950, 5, 0.6], [2200, 4, 0.25]].forEach(([fq, q, gn]) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(fq * 0.8, t);
      bp.frequency.linearRampToValueAtTime(fq * 1.15, t + d * 0.5);
      bp.frequency.linearRampToValueAtTime(fq * 0.7, t + d);
      bp.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = gn;
      osc.connect(bp).connect(g).connect(env);
    });
    env.connect(out);
    osc.start(t); lfo.start(t);
    osc.stop(t + d + 0.05); lfo.stop(t + d + 0.05);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.7;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.12 * vol, t);
    ng.gain.exponentialRampToValueAtTime(0.0008, t + d);
    src.connect(f).connect(ng).connect(out);
    src.start(t, Math.random() * 0.5); src.stop(t + d);
  },
  // Cymbales du singe (claquement métallique bref)
  cymbal(vol = 1) {
    ensure();
    noise(0.16, { type: 'highpass', freq: 5200, gain: 0.22 * vol });
    noise(0.07, { type: 'bandpass', freq: 3100, q: 3, gain: 0.25 * vol });
    tone(1870, 0.09, { type: 'square', gain: 0.025 * vol });
  },
  // MORTIER : coup sourd au départ (le « bloump » de l'obus dans le tube)
  mortarThump(vol = 1) {
    ensure();
    tone(70, 0.35, { type: 'sine', gain: 0.5 * vol, slideTo: 38 });
    noise(0.12, { type: 'lowpass', freq: 500, gain: 0.45 * vol });
    noise(0.9, { type: 'lowpass', freq: 220, gain: 0.25 * vol, at: 0.05 });
  },
  // SIRÈNE « deux-tons » de la police française (la 435 Hz / si 488 Hz,
  // une note toutes les 0,45 s) — descente de police, world/police.js
  siren(vol = 1, dur = 4) {
    ensure();
    const n = Math.floor(dur / 0.45);
    for (let i = 0; i < n; i++) {
      const f = i % 2 ? 488 : 435;
      const fade = 1 - (i / n) * 0.5;
      tone(f, 0.43, { type: 'sawtooth', gain: 0.045 * vol * fade, at: i * 0.45 });
      tone(f * 2, 0.43, { type: 'square', gain: 0.012 * vol * fade, at: i * 0.45 });
    }
  },
  // mission du fort : un marcheur s'endort (deux ronflements), tir refusé
  ronfle(vol = 1) {
    if (!ctx || vol < 0.03) return;
    for (let i = 0; i < 2; i++) { noise(0.62, { type: 'bandpass', freq: 210, q: 5, gain: 0.55 * vol, at: 0.25 + i * 1.35 }); tone(74, 0.6, { type: 'sawtooth', gain: 0.05 * vol, slideTo: 58, at: 0.25 + i * 1.35 }); tone(520, 0.5, { type: 'sine', gain: 0.025 * vol, slideTo: 330, at: 0.98 + i * 1.35 }); }
  },
  dud() { ensure(); tone(190, 0.09, { type: 'square', gain: 0.06 }); tone(140, 0.12, { type: 'square', gain: 0.06, at: 0.09 }); },
  // FRAPPE DES MONTS D'OR (world/frappe.js) : corne d'alerte qui monte et redescend, bip du compte à rebours, cataclysme
  corne(vol = 1) {
    ensure();
    for (let i = 0; i < 2; i++) { const at = i * 3.4; tone(196, 1.7, { type: 'sawtooth', gain: 0.05 * vol, slideTo: 523, at }); tone(198, 1.7, { type: 'square', gain: 0.02 * vol, slideTo: 527, at }); tone(523, 1.7, { type: 'sawtooth', gain: 0.05 * vol, slideTo: 196, at: at + 1.68 }); tone(527, 1.7, { type: 'square', gain: 0.02 * vol, slideTo: 198, at: at + 1.68 }); }
  },
  bip(s = 1) { ensure(); tone(s === 1 ? 1320 : 880, s === 1 ? 0.45 : 0.12, { type: 'square', gain: 0.07 }); },
  cataclysme() {
    ensure(); this.explosion(); this.thunder(1);
    setTimeout(() => { this.explosion(); this.rubble(1, 0); }, 260); setTimeout(() => this.thunder(0.6), 900);
    tone(58, 3.2, { type: 'sine', gain: 0.5, slideTo: 22 }); noise(4.5, { type: 'lowpass', freq: 130, gain: 0.55, at: 0.05 });
  },
  // Guidage laser : 0 = posé (télémètre), 1 = un allié en pose un, 2 = fenêtre de largage
  bipLaser(k = 0) {
    ensure();
    if (k === 2) return tone(1560, 0.09, { type: 'square', gain: 0.035 });
    (k ? [880, 1175] : [2100, 2100, 2800]).forEach((f, i) => tone(f, k ? 0.13 : 0.05, { type: k ? 'triangle' : 'sine', gain: 0.08, at: i * (k ? 0.14 : 0.07) }));
  },
  // MISSILES GUIDÉS (world/missiles.js). k : 0 acquisition, 1 verrouillé, 3 refusé
  bipVerrou(k = 0) {
    ensure();
    if (k === 3) return tone(190, 0.16, { type: 'square', gain: 0.05 });
    tone(k ? 1180 : 740, k ? 0.13 : 0.06, { type: 'square', gain: k ? 0.022 : 0.026 });
  },
  // appareil en feu : deux notes qui descendent (world/degats.js)
  alarmeFeu() { ensure(); tone(860, 0.16, { type: 'square', gain: 0.045 }); tone(640, 0.22, { type: 'square', gain: 0.045, at: 0.17 }); },
  // l'avertisseur de la cible : 1 on te vise, 2 verrouillé, 3 missile (d'autant plus aigu et fort qu'il est près, s secondes)
  alerteMissile(k = 1, s = 9) {
    ensure();
    if (k === 1) return tone(620, 0.12, { type: 'triangle', gain: 0.09 });
    if (k === 2) { tone(980, 0.09, { type: 'square', gain: 0.05 }); return tone(1240, 0.09, { type: 'square', gain: 0.05, at: 0.1 }); }
    const u = Math.max(0, Math.min(1, 1 - s / 5));
    tone(1500 + 900 * u, 0.055, { type: 'square', gain: 0.06 + 0.055 * u }); tone(750 + 450 * u, 0.055, { type: 'sawtooth', gain: 0.03 + 0.04 * u });
  },
  // départ d'un missile : claquement du rail, moteur-fusée qui s'éloigne
  /** un échantillon de public/sons, tel quel (forêt, nage) : false s'il n'est pas encore là */
  joue(nom, o) { ensure(); return jouer(nom, o); },
  missile(vol = 1) { ensure(); jouer('roquette', { vol, rate: 0.82 }); noise(1.5, { type: 'lowpass', freq: 700, gain: 0.3 * vol, at: 0.04 }); tone(130, 1.1, { type: 'sawtooth', gain: 0.07 * vol, slideTo: 48 }); },
  // salve de leurres : cinq coups sourds et leur feu qui crépite
  leurres(vol = 1) { ensure(); for (let i = 0; i < 5; i++) { tone(150, 0.09, { type: 'square', gain: 0.09 * vol, slideTo: 60, at: i * 0.11 }); noise(0.34, { type: 'bandpass', freq: 2600, q: 0.6, gain: 0.13 * vol, at: i * 0.11 }); } },
  explosionLoin(vol = 1) { ensure(); if (!jouer(`explosion-${hasard(2)}`, { vol, rate: 0.75 + 0.25 * vol })) noise(1, { type: 'lowpass', freq: 200, gain: 0.5 * vol }); },
  // Sifflement d'un obus qui tombe (≈ 0,9 s)
  whistle(vol = 1) {
    ensure();
    tone(1900, 0.9, { type: 'sine', gain: 0.07 * vol, slideTo: 620 });
    tone(1940, 0.9, { type: 'sine', gain: 0.04 * vol, slideTo: 650 });
  },
  // Planche arrachée (craquement de bois) ou reclouée (coup de marteau)
  plank(nail = false, vol = 1) {
    ensure();
    if (nail) {
      tone(1200, 0.05, { type: 'square', gain: 0.12 * vol, slideTo: 700 });
      noise(0.06, { type: 'bandpass', freq: 2600, q: 2, gain: 0.25 * vol });
      noise(0.12, { type: 'lowpass', freq: 400, gain: 0.25 * vol, at: 0.01 });
    } else {
      noise(0.18, { type: 'bandpass', freq: 900, q: 1.5, gain: 0.4 * vol });
      noise(0.1, { type: 'highpass', freq: 2500, gain: 0.18 * vol, at: 0.05 });
      tone(160, 0.2, { type: 'sawtooth', gain: 0.08 * vol, slideTo: 90 });
    }
  },
  // BONUS ramassé (zombies) : arpège cuivré
  powerUp() {
    ensure();
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, { type: 'square', gain: 0.07, at: i * 0.07 }));
  },
  // NOUVELLE VAGUE : glas grave et accord mineur qui s'étire
  zWave() {
    ensure();
    tone(55, 2.4, { type: 'sawtooth', gain: 0.12, slideTo: 52 });
    [220, 261.6, 329.6].forEach((f, i) => tone(f, 2, { type: 'triangle', gain: 0.06, at: 0.15 + i * 0.05, slideTo: f * 0.98 }));
    noise(1.8, { type: 'lowpass', freq: 180, gain: 0.2 });
  },
  // ÉTOURDISSANTE : sifflement d'oreille qui s'éteint (force 0..1)
  tinnitus(s = 1) {
    if (!ctx) return;
    tone(3900, 2.4 * s + 0.4, { type: 'sine', gain: 0.06 * s });
    noise(0.25, { type: 'lowpass', freq: 500, gain: 0.35 * s });
  },
  // Marquage d'équipe : petit « bip » à deux notes
  ping(enemy = false) {
    if (!ctx) return;
    tone(enemy ? 1480 : 1180, 0.07, { type: 'triangle', gain: 0.09 });
    tone(enemy ? 1975 : 1570, 0.09, { type: 'triangle', gain: 0.08, at: 0.075 });
  },

  // VOIX DES ARMES de l'arène : chaque arme a son claquement (aigu sec),
  // son corps (grave) et sa queue (résonance). true = son joué.
  //  mp5 : 9 mm sec et court · m4 : claquant · m16 : plus plein, plus long
  //  famas : nerveux, métallique · kar98k : détonation lourde + verrou
  // `vol` < 1 : tir d'un AUTRE combattant, atténué par la distance
  // ('generic' = toute arme sans voix propre, entendue de loin)
  shotOf(id, vol = 1) {
    if (!ctx) return false;
    { const T = TIRS[id]; if (T && jouer(T[0], { rate: T[1], vol: T[2] * vol, flou: 0.03 })) return true; }
    const S = {
      mp5: { crack: [2100, 0.05, 0.26], body: [240, 95, 0.06, 0.16], tail: [900, 0.09, 0.1], click: 3200 },
      m4: { crack: [2600, 0.06, 0.36], body: [170, 60, 0.09, 0.22], tail: [600, 0.16, 0.2], click: 2800 },
      m16: { crack: [2200, 0.07, 0.36], body: [150, 52, 0.11, 0.24], tail: [480, 0.22, 0.24], click: 2500 },
      famas: { crack: [3000, 0.05, 0.34], body: [190, 70, 0.07, 0.2], tail: [750, 0.12, 0.16], click: 3600 },
      kar98k: { crack: [1500, 0.12, 0.5], body: [110, 36, 0.3, 0.34], tail: [320, 0.5, 0.42], click: 1900 },
      generic: { crack: [1900, 0.07, 0.32], body: [140, 55, 0.09, 0.22], tail: [520, 0.18, 0.2], click: 2400 },
    }[id === 'kar98ks' ? 'kar98k' : id];
    if (!S) return false;
    // de loin, l'aigu se perd avant le grave
    noise(S.crack[1], { type: 'highpass', freq: S.crack[0], gain: S.crack[2] * vol * vol });
    tone(S.body[0], S.body[2], { type: 'square', gain: S.body[3] * vol, slideTo: S.body[1] });
    noise(S.tail[1], { type: 'lowpass', freq: S.tail[0], gain: S.tail[2] * vol, at: 0.012 });
    if (vol < 1) return true;
    tone(S.click, 0.018, { type: 'sine', gain: 0.08 });
    if (id === 'kar98k' || id === 'kar98ks') {
      // verrou : levée, recul, poussée, verrouillage
      for (const [at, f] of [[0.42, 1500], [0.56, 900], [0.78, 1100], [0.92, 1900]]) {
        tone(f, 0.035, { type: 'square', gain: 0.09, at });
        noise(0.04, { type: 'highpass', freq: 2200, gain: 0.07, at: at + 0.01 });
      }
    }
    return true;
  },
  // Une cartouche poussée dans le magasin (rechargement balle par balle)
  roundIn() {
    if (!ctx) return;
    tone(1250, 0.03, { type: 'square', gain: 0.09 });
    noise(0.05, { type: 'highpass', freq: 1800, gain: 0.08, at: 0.02 });
  },
  // Coups de mêlée : sifflement de la lame (bruit filtré qui glisse) + tintement
  swingOf(id) {
    if (!ctx) return false;
    { const R = { epee: 0.9, dagues: 1.35, lance: 0.75, couteau: 1.5, papillon: 1.6, karambit: 1.65, marteau: 0.65, baton: 0.8 }[id]; if (R && jouer('lame', { rate: R, vol: 0.6 })) return true; }
    const S = { epee: [0.26, 700, 0.2, 1900], dagues: [0.12, 1500, 0.12, 2900], lance: [0.3, 450, 0.2, 1300] }[id];
    if (!S) return false;
    noise(S[0], { type: 'bandpass', freq: S[1], q: 2.5, gain: S[2] });
    noise(S[0] * 0.6, { type: 'bandpass', freq: S[1] * 2.2, q: 3, gain: S[2] * 0.6, at: S[0] * 0.35 });
    tone(S[3], 0.12, { type: 'triangle', gain: 0.035, at: S[0] * 0.5, slideTo: S[3] * 0.92 });
    return true;
  },
  /** un tour de couteau (player/jeuCouteau.js) : souffle léger de la lame, cliquetis des manches du papillon */
  lameJouee(id) {
    if (!ctx) return;
    if (id === 'papillon') { noise(0.03, { type: 'bandpass', freq: 3600 + Math.random() * 900, q: 6, gain: 0.11 }); tone(2500 + Math.random() * 500, 0.05, { type: 'triangle', gain: 0.02 }); }
    else jouer('lame', { rate: 1.9 + Math.random() * 0.3, vol: 0.09 });
  },
  // Balle qui ricoche sur le bouclier : impact sec + tôle qui vibre
  shieldBlock(vol = 1) {
    if (!ctx) return;
    noise(0.05, { type: 'highpass', freq: 1800, gain: 0.32 * vol });
    tone(1250, 0.32, { type: 'square', gain: 0.03 * vol, slideTo: 1180 });
    tone(1870, 0.26, { type: 'triangle', gain: 0.06 * vol, slideTo: 1820 });
    tone(3150, 0.12, { type: 'sine', gain: 0.04 * vol, at: 0.01, slideTo: 2600 });
  },
  // Lame qui touche : choc mat + acier qui sonne
  // une bouchée croustillante (world/wagdoRepas.js) : trois craquements brefs
  croquer() {
    if (!ctx) return;
    for (let i = 0; i < 4; i++) setTimeout(() => noise(0.035 + Math.random() * 0.03, { type: 'bandpass', freq: 900 + Math.random() * 2200, gain: 0.16 - i * 0.025 }), i * (38 + Math.random() * 30));
  },
  bladeHit() {
    if (!ctx) return;
    if (jouer('lame-touche', { vol: 0.7 })) return;
    noise(0.07, { type: 'lowpass', freq: 500, gain: 0.3 });
    tone(2300, 0.22, { type: 'triangle', gain: 0.07, slideTo: 2150 });
    tone(3400, 0.14, { type: 'sine', gain: 0.04 });
  },
  gunshot() {
    if (!ctx) return;
    if (jouer('tir-ak', { vol: 0.8 })) return;
    noise(0.1, { type: 'highpass', freq: 700, gain: 0.3 });
    tone(140, 0.09, { type: 'square', gain: 0.22, slideTo: 55 });
    tone(2400, 0.02, { type: 'sine', gain: 0.1 });
  },


  // BRUITS DE RECHARGEMENT, un par geste (recharges.js dit quand) : chargeur
  // qui sort, qui entre, culasse, cartouche, pompe en deux temps
  geste(nom, vol = 1, rate = 1) {
    if (!ctx) return;
    const e = GESTES[nom];
    if (!e || jouer(e[0], { vol: vol * e[1], rate, flou: 0.02 })) return;
    const [, , f, n] = e; // repli synthétisé : claquement(s) sec(s) à l'instant du choc
    for (let i = 0; i < n; i++) {
      noise(0.045, { type: 'bandpass', freq: f, gain: 0.12 * vol, at: (0.06 + 0.16 * i) / rate });
      tone(f * 0.55, 0.035, { type: 'square', gain: 0.07 * vol, at: (0.06 + 0.16 * i) / rate });
    }
  },
  // `d` = durée du rechargement (armes sans partition : minigun)
  reload(d = 1.45) {
    if (!ctx) return;
    { const b = ECH.get('recharge'); if (b && b.duration && jouer('recharge', { vol: 0.7, rate: Math.max(0.8, Math.min(1.6, b.duration / (d * 1.05))), flou: 0 })) return; }
    tone(900, 0.04, { type: 'square', gain: 0.1, at: d * 0.13 });
    noise(0.08, { freq: 500, gain: 0.1, at: d * 0.18 });
    noise(0.05, { type: 'bandpass', freq: 900, gain: 0.08, at: d * 0.6 });
    tone(700, 0.05, { type: 'square', gain: 0.12, at: d * 0.71 });
    noise(0.04, { type: 'highpass', freq: 1200, gain: 0.1, at: d * 0.76 });
    tone(1100, 0.04, { type: 'square', gain: 0.12, at: d * 0.88 });
    noise(0.06, { type: 'highpass', freq: 1500, gain: 0.12, at: d * 0.9 });
  },
  // Fusil à pompe : la pompe ramenée, repoussée
  pompe(vol = 1) {
    if (!ctx || jouer('pompe-arme', { vol: 0.6 * vol })) return;
    noise(0.07, { type: 'bandpass', freq: 1500, gain: 0.2 * vol });
    noise(0.08, { type: 'bandpass', freq: 2100, gain: 0.24 * vol, at: 0.22 });
  },
  // Lance-roquettes : la roquette glisse dans le tube, puis se verrouille
  rechargeRoquette(d = 2.6) {
    if (!ctx) return;
    const a = d * 0.42, b = d * 0.67;
    if (jouer('roquette-enfile', { vol: 0.75, at: a, flou: 0 }) && jouer('roquette-calee', { vol: 0.8, at: b, flou: 0 })) return;
    noise(0.4, { type: 'bandpass', freq: 700, gain: 0.12, at: a });
    tone(300, 0.08, { type: 'square', gain: 0.12, at: b });
  },
  // Bouteille brisée (nuit de survie) : claquement, puis les éclats qui tintent
  verre(vol = 1) {
    if (!ctx) return;
    noise(0.07, { type: 'highpass', freq: 2600, gain: 0.42 * vol });
    noise(0.03, { type: 'lowpass', freq: 700, gain: 0.3 * vol });
    for (let i = 0; i < 7; i++) tone(2300 + Math.random() * 3600, 0.05 + Math.random() * 0.12, { gain: 0.05 * vol, at: 0.03 + i * 0.035 + Math.random() * 0.03 });
  },
  // Alarme de voiture : un « ouin-ouin » par appel
  alarme(vol = 1) {
    if (!ctx || vol < 0.02) return;
    tone(820, 0.36, { type: 'square', gain: 0.09 * vol, slideTo: 1240 });
    tone(1240, 0.36, { type: 'square', gain: 0.09 * vol, at: 0.38, slideTo: 820 });
  },
  // Néon cassé : claquement de verre, grésillement électrique qui meurt
  neonPop(vol = 1) {
    if (!ctx) return;
    noise(0.05, { type: 'highpass', freq: 3500, gain: 0.22 * vol });
    noise(0.12, { type: 'bandpass', freq: 2400, q: 4, gain: 0.1 * vol, at: 0.03 });
    tone(118, 0.35, { type: 'square', gain: 0.045 * vol, at: 0.02, slideTo: 60 });
    tone(240, 0.12, { type: 'sawtooth', gain: 0.03 * vol, at: 0.12 });
  },
  // Chargeur vide qui tombe au sol : choc sourd de tôle + petit rebond
  magDrop() {
    if (!ctx) return;
    noise(0.05, { type: 'bandpass', freq: 1800, q: 3, gain: 0.07 });
    tone(420, 0.06, { type: 'triangle', gain: 0.05, slideTo: 300 });
  },

  // Touche au corps : « tk » mat et sec. À la tête : le casque sonne
  // (deux partiels métalliques, bien distincts du corps).
  hitmarker(headshot = false) {
    if (!ctx) return;
    if (headshot) {
      tone(2640, 0.16, { type: 'triangle', gain: 0.13 });
      tone(3960, 0.11, { type: 'sine', gain: 0.07, at: 0.005 });
      noise(0.025, { type: 'highpass', freq: 3000, gain: 0.08 });
    } else {
      tone(880, 0.035, { type: 'triangle', gain: 0.12, slideTo: 520 });
      noise(0.02, { type: 'bandpass', freq: 1400, q: 2, gain: 0.07 });
    }
  },
  // Élimination confirmée : coup sourd + deux notes qui montent. D'une balle
  // dans la tête : claquement, cloche aiguë qui tient, petite octave au-dessus.
  kill(headshot = false) {
    if (!ctx) return;
    if (headshot) {
      noise(0.05, { type: 'highpass', freq: 2200, gain: 0.22 });
      tone(170, 0.14, { type: 'sine', gain: 0.26, slideTo: 60 });
      tone(3136, 0.45, { type: 'triangle', gain: 0.15, at: 0.03 });
      tone(4186, 0.3, { type: 'sine', gain: 0.08, at: 0.11 });
    } else {
      tone(190, 0.16, { type: 'sine', gain: 0.3, slideTo: 62 });
      noise(0.07, { type: 'lowpass', freq: 600, gain: 0.2 });
      tone(660, 0.08, { type: 'triangle', gain: 0.12, at: 0.07 });
      tone(990, 0.14, { type: 'triangle', gain: 0.12, at: 0.15 });
    }
  },

  // TONNERRE (21/12/2026, passe sur les sons) : `prox` 0..1 = proximité de l'éclair
  // (1 = tout près). Près : déchirure sèche puis coup sourd ; loin : pas de
  // craquement, le grondement monte lentement. Dans tous les cas un ROULEMENT
  // long dont le filtre descend, repris 3 à 5 fois (échos sur les collines).
  /** le mur du son : dehors un double claquement sec, à bord un coup sourd dans la cellule */
  mur(bord) {
    ensure();
    if (!bord) { this.bang(0.9); return; }
    // (à bord on n'entend PAS le bang : on vole plus vite que lui. Juste la cellule qui tressaille)
    noise(0.35, { type: 'lowpass', freq: 220, gain: 0.7 }); tone(62, 0.4, { type: 'sine', gain: 0.35, slideTo: 34 }); jouer('casse-metal-1', { vol: 0.12, rate: 0.55 });
  },
  /** bang supersonique : deux détonations sèches à un dixième de seconde (nez, queue), puis l'écho sur les collines */
  bang(k = 1) {
    ensure();
    for (const [at, vol] of [[0, 1.25], [0.11, 1.05]]) { jouer('explosion-0', { vol: vol * k, rate: 1.5, at, flou: 0.02 }); jouer('tonnerre-proche-0', { vol: 0.8 * vol * k, rate: 1.7, at, flou: 0.02 }); }
    jouer('tonnerre-loin-0', { vol: 0.55 * k, rate: 1.1, at: 0.5 });
    noise(0.09, { type: 'lowpass', freq: 900, gain: 0.6 * k }); tone(70, 0.3, { type: 'sine', gain: 0.45 * k, slideTo: 30 });
  },
  /** avions qui passent au loin (world/patrouille.js) : souffle des réacteurs, postcombustion ; volume, côté, Doppler, loin 0..1 */
  survol() {
    const o = { maj() {}, fin() { o.fini = true; } }; if (!ctx || SANS_ECH) return o;
    Promise.all(['plein', 'pc'].map((n) => echantillon(JET[n][0]))).then((B) => {
      if (o.fini || !B.every((q) => q?.duration)) return;
      const lp = ctx.createBiquadFilter(), g = ctx.createGain(), pn = ctx.createStereoPanner(); lp.type = 'lowpass'; lp.frequency.value = 400; g.gain.value = 0; lp.connect(g).connect(pn).connect(master);
      const V = B.map((q, i) => { const s = ctx.createBufferSource(), v = ctx.createGain(); s.buffer = q; s.loop = true; s.loopStart = 0.3; s.loopEnd = 0.3 + JET[i ? 'pc' : 'plein'][1]; v.gain.value = i ? 0 : 1; s.connect(v).connect(lp); s.start(0, 0.3); return { s, v }; });
      o.maj = (vol, pan, ton, loin, dt, pc = 0) => { const t = ctx.currentTime; g.gain.setTargetAtTime(vol * 0.9, t, 0.05); pn.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, 0.08); lp.frequency.setTargetAtTime(350 + 7000 * (1 - loin) ** 3, t, 0.08); for (const { s } of V) s.playbackRate.setTargetAtTime(ton, t, 0.05); V[1].v.gain.setTargetAtTime(pc, t, 0.1); };
      o.fin = () => { if (o.fini) return; o.fini = true; g.gain.setTargetAtTime(0, ctx.currentTime, 0.3); setTimeout(() => { for (const { s } of V) s.stop(); pn.disconnect(); }, 1500); };
    });
    return o;
  },
  /** un hélicoptère au loin (world/rondePolice.js) : boucle du rotor ; volume, côté, régime, loin 0..1 */
  rotorLoin() {
    const o = { maj() {}, fin() { o.fini = true; } }; if (!ctx || SANS_ECH) return o;
    Promise.resolve(echantillon('helico-dehors')).then((B) => {
      if (o.fini || !B?.duration) return; const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), pn = ctx.createStereoPanner(); s.buffer = B; s.loop = true; s.loopStart = 0.3; s.loopEnd = 2.2; lp.type = 'lowpass'; lp.frequency.value = 500; g.gain.value = 0; s.connect(lp).connect(g).connect(pn).connect(master); s.start(0, 0.3);
      o.maj = (vol, pan, ton, loin) => { const t = ctx.currentTime; g.gain.setTargetAtTime(vol * 0.8, t, 0.12); pn.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, 0.1); s.playbackRate.setTargetAtTime(1.04 * ton, t, 0.1); lp.frequency.setTargetAtTime(260 + 7500 * (1 - Math.min(1, loin)) ** 4, t, 0.12); };
      o.fin = () => { if (o.fini) return; o.fini = true; g.gain.setTargetAtTime(0, ctx.currentTime, 0.4); setTimeout(() => { s.stop(); pn.disconnect(); }, 2000); };
    });
    return o;
  },
  thunder(prox = 0.7) {
    ensure();
    prox = Math.max(0, Math.min(1, Number(prox) || 0));
    if (jouer(`tonnerre-${prox > 0.45 ? 'proche' : 'loin'}-${hasard(2)}`, { vol: prox > 0.45 ? 0.55 + 0.45 * prox : 0.45 + 0.6 * prox, pan: Math.random() * 0.8 - 0.4, flou: 0.06 })) return;
    const t0 = ctx.currentTime, buf = bruitLong();
    const roul = (at, dur, f0, f1, gain, att) => {
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      src.playbackRate.value = 0.5 + Math.random() * 0.4;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 0.7;
      lp.frequency.setValueAtTime(f0, t0 + at);
      lp.frequency.exponentialRampToValueAtTime(f1, t0 + at + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), t0 + at + att);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + at + dur);
      src.connect(lp).connect(g).connect(master);
      src.start(t0 + at, Math.random() * 3);
      src.stop(t0 + at + dur + 0.1);
    };
    const pres = prox > 0.45 ? (prox - 0.45) / 0.55 : 0;
    if (pres > 0) {
      for (let i = 0; i < 3; i++) {
        noise(0.05 + Math.random() * 0.06, { type: 'highpass', freq: 1500 + Math.random() * 1500, gain: 0.5 * pres, at: i * 0.045 + Math.random() * 0.03 });
      }
      noise(0.35, { type: 'bandpass', freq: 700, q: 0.6, gain: 0.45 * pres, at: 0.05 });
      tone(48, 1.4, { type: 'sine', gain: 0.22 * pres, at: 0.1, slideTo: 30 });
    }
    const d0 = pres > 0 ? 0.1 : 0;
    const vol = 0.3 + 0.4 * prox, dur = 3.2 + (1 - prox) * 2.5;
    roul(d0, dur, 320 + prox * 500, 70, vol, 0.04 + (1 - prox) * 0.5);
    let at = d0 + 0.5;
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      at += 0.35 + Math.random() * 0.7;
      roul(at, 1.2 + Math.random() * 1.6, 160 + Math.random() * 140, 60, vol * (0.55 - i * 0.08) * (0.7 + Math.random() * 0.5), 0.12 + Math.random() * 0.2);
    }
  },

  // Explosion (bazooka) : souffle grave + débris
  // CRI de douleur (mort d'un combattant) : voix synthétisée — une source en
  // dents de scie (cordes vocales) dont la hauteur monte puis retombe, avec
  // du tremblement, filtrée par trois formants de voyelle (« a » / « o »),
  // plus un souffle rauque. 5 variantes (hauteur, durée, voyelle) ; `vol`
  // 0..1 selon la distance.
  scream(vol = 1, variant = 0) {
    ensure();
    const V = [
      { f: 185, peak: 1.5, end: 0.6, dur: 0.55, fm: [760, 1180, 2600] },
      { f: 150, peak: 1.35, end: 0.55, dur: 0.75, fm: [640, 1050, 2450] },
      { f: 230, peak: 1.6, end: 0.7, dur: 0.42, fm: [820, 1300, 2800] },
      { f: 165, peak: 1.25, end: 0.5, dur: 0.9, fm: [560, 900, 2400] },
      { f: 205, peak: 1.7, end: 0.65, dur: 0.5, fm: [700, 1500, 2700] },
    ][Math.abs(variant) % 5];
    const t = ctx.currentTime, d = V.dur;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(V.f, t);
    osc.frequency.linearRampToValueAtTime(V.f * V.peak, t + d * 0.18);
    osc.frequency.exponentialRampToValueAtTime(V.f * V.end, t + d);
    // tremblement de la voix (de plus en plus marqué)
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
    lfo.frequency.value = 9 + (variant % 3) * 2;
    lfoG.gain.setValueAtTime(3, t);
    lfoG.gain.linearRampToValueAtTime(16, t + d);
    lfo.connect(lfoG).connect(osc.frequency);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.5 * vol, t + 0.04);
    env.gain.setValueAtTime(0.5 * vol, t + d * 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, t + d);
    V.fm.forEach((fq, i) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(fq, t);
      bp.frequency.linearRampToValueAtTime(fq * 0.82, t + d); // la bouche se referme
      bp.Q.value = 7 - i;
      const g = ctx.createGain();
      g.gain.value = [1, 0.7, 0.3][i];
      osc.connect(bp).connect(g).connect(env);
    });
    env.connect(master);
    osc.start(t); lfo.start(t);
    osc.stop(t + d + 0.05); lfo.stop(t + d + 0.05);
    noise(d * 0.8, { type: 'bandpass', freq: 1400, q: 0.8, gain: 0.07 * vol });
  },
  explosion() {
    ensure();
    if (jouer(`explosion-${hasard(2)}`, { vol: 1 })) return;
    noise(0.15, { type: 'lowpass', freq: 900, gain: 0.5 });
    noise(0.8, { type: 'lowpass', freq: 160, gain: 0.55, at: 0.03 });
    noise(0.25, { type: 'highpass', freq: 1200, gain: 0.2, at: 0.1 });
  },

  // Coup de marteau : choc mat
  thud() {
    ensure();
    tone(120, 0.09, { type: 'square', gain: 0.25 });
    noise(0.08, { type: 'lowpass', freq: 500, gain: 0.3 });
  },

  // Fusil à pompe : détonation large + réarmement clac-clac
  shotgun() {
    ensure();
    if (jouer('tir-pompe', { vol: 0.9 })) return;
    noise(0.14, { type: 'lowpass', freq: 1400, gain: 0.45 });
    tone(90, 0.12, { type: 'square', gain: 0.28, slideTo: 40 });
    tone(750, 0.04, { type: 'square', gain: 0.1, at: 0.42 });
    tone(950, 0.04, { type: 'square', gain: 0.1, at: 0.55 });
  },

  // Départ de roquette : whoosh soufflé (vol : roquette d'un autre, au loin)
  /** canon de char (enregistré) ; de loin, sourd */
  tirChar(vol = 1) { ensure(); if (!jouer('char-tir', { vol: 0.95 * vol, rate: 0.8 + 0.2 * vol, flou: 0.05 })) this.explosion(); },
  rocket(vol = 1) {
    ensure();
    if (jouer('roquette', { vol: 0.9 * vol })) return;
    noise(0.5, { type: 'bandpass', freq: 900, q: 0.7, gain: 0.35 * vol });
    tone(220, 0.4, { type: 'sawtooth', gain: 0.12 * vol, slideTo: 60 });
  },
  // BÉTON QUI S'EFFONDRE (démolition) : grondement, craquements, gravats
  // qui pleuvent (n : 0..1 selon la quantité, d : distance en m)
  rubble(n = 0.5, d = 0) {
    ensure();
    const v = Math.max(0.12, 1 - d / 70);
    noise(0.9 + n * 0.8, { type: 'lowpass', freq: 220, gain: 0.45 * v * (0.5 + n * 0.5), at: 0.05 });
    noise(0.12, { type: 'bandpass', freq: 1800, q: 1.2, gain: 0.25 * v, at: 0.02 });
    for (let k = 0; k < 3 + Math.round(n * 7); k++) {
      noise(0.05 + Math.random() * 0.06, { type: 'bandpass', freq: 600 + Math.random() * 2200, q: 2, gain: (0.12 + Math.random() * 0.12) * v, at: 0.15 + Math.random() * (0.6 + n) });
    }
  },

  // Spray de peinture : chuintement en boucle
  _hiss: null,
  hissStart() {
    ensure();
    if (this._hiss) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3200;
    filter.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.06);
    src.connect(filter).connect(g).connect(master);
    src.start();
    this._hiss = { src, g };
  },
  hissStop() {
    if (!this._hiss || !ctx) return;
    const { src, g } = this._hiss;
    this._hiss = null;
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08);
    src.stop(ctx.currentTime + 0.15);
  },

  // Annonceur (KO, DOUBLE KILL…) : voix grave et lente
  announce(text) {
    this.speak(text, { pitch: 0.4, rate: 0.85, volume: 1 });
  },

  // Voix de PNJ
  npcSay(text, { hurt = false } = {}) {
    this.speak(text, {
      pitch: hurt ? 1.5 : 0.9 + Math.random() * 0.4,
      rate: hurt ? 1.3 : 1.0,
      volume: 0.8,
    });
  },

  // Moteurs persistants. Le Rafale mélange souffle large, corps grave,
  // sifflement discret et petits craquements de postcombustion.
  _engine: null,
  /** `repris` : gaz 0..1 d'un moteur qui tournait déjà dans le monde d'avant (pas de mise en route : on aurait cru repartir du parking) */
  engineStart(kind = 'car', repris = null) {
    if (ctx) for (const l of [CHOCS, CASSES]) Object.values(l).flat().forEach(([n]) => echantillon(n)); // les chocs prêts avant le premier mur
    ensure();
    const f1 = kind === 'f1' || kind === 'f1v8' ? kind : ''; if (f1) kind = 'hyper'; // même boîte à sept rapports, autres enregistrements
    if (this._engine?.kind === kind && (this._engine.f1 ?? '') === f1) return;
    if (this._engine) this.engineStop();
    if (kind === 'jet') {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 720;
      filter.Q.value = 0.28;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.038, ctx.currentTime + 0.35);
      src.connect(filter).connect(g).connect(master);

      const bodySrc = ctx.createBufferSource();
      bodySrc.buffer = noiseBuffer;
      bodySrc.loop = true;
      bodySrc.playbackRate.value = 0.52;
      const bodyFilter = ctx.createBiquadFilter();
      bodyFilter.type = 'lowpass';
      bodyFilter.frequency.value = 180;
      bodyFilter.Q.value = 0.65;
      const bodyGain = ctx.createGain();
      bodyGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      bodyGain.gain.exponentialRampToValueAtTime(0.024, ctx.currentTime + 0.4);
      bodySrc.connect(bodyFilter).connect(bodyGain).connect(master);

      const whine = ctx.createOscillator();
      whine.type = 'triangle';
      whine.frequency.value = 170;
      const whineGain = ctx.createGain();
      whineGain.gain.value = 0.004;
      whine.connect(whineGain).connect(master);

      const rumble = ctx.createOscillator();
      rumble.type = 'triangle';
      rumble.frequency.value = 36;
      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.032;
      rumble.connect(rumbleGain).connect(master);
      src.start();
      bodySrc.start();
      whine.start();
      rumble.start();
      this._engine = {
        kind, src, filter, g, bodySrc, bodyFilter, bodyGain,
        osc: whine, osc2: rumble, whineGain, rumbleGain,
        nextCrackle: ctx.currentTime + 0.25, n: 0.1, bord: 1, conscience: 1,
      };
      // VRAI MOTEUR (24/12/2026, demande de Polo) : ralenti d'un F-16, plein régime
      // d'un F-22, postcombustion d'un Eurofighter, bruit de cabine d'un F/A-18 ; la
      // synthèse ci-dessus ne sert plus que si les fichiers manquent.
      const E = this._engine;
      [...MASQUE.inspire, ...MASQUE.expire, 'rafale-allume'].forEach((n) => echantillon(n));
      Promise.all([...Object.values(JET).map(([n]) => echantillon(n)), echantillon('rafale-demarre')]).then((bufs) => {
        if (this._engine !== E || bufs.some((b) => !b)) return;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.3;
        const out = ctx.createGain(); out.gain.value = 0.0001; E.pan = ctx.createStereoPanner(); lp.connect(out).connect(E.pan).connect(master);
        const lpB = ctx.createBiquadFilter(); lpB.type = 'lowpass'; lpB.frequency.value = 5000; lpB.Q.value = 0.3; lpB.connect(master);
        E.jet = {};
        E.auto = Object.entries(JET).map(([nom, [, duree]], i) => {
          const s = ctx.createBufferSource(); s.buffer = bufs[i]; s.loop = true; s.loopStart = 0.3; s.loopEnd = 0.3 + duree;
          const g = ctx.createGain(); g.gain.value = 0; s.connect(g).connect(nom === 'bord' ? lpB : lp); s.start(0, 0.3 + Math.random() * duree * 0.8);
          return (E.jet[nom] = { s, g });
        });
        E.autoLp = lp; E.autoOut = out; E.lpB = lpB;
        // mise en route, puis le ralenti prend le relais
        if (repris !== null) { E.n = 0.2 + 0.8 * repris; E.allume = repris > 0.9; return; }
        const d = ctx.createBufferSource(), dg = ctx.createGain(); d.buffer = bufs[4]; dg.gain.value = 0.8;
        d.connect(dg).connect(lp); d.start(); E.extra = [d]; E.eveil = ctx.currentTime + 4;
      });
      return;
    }
    if (kind === 'helico') { // rotor : boucles enregistrées (dehors, cabine), et par-dessous un claquement de pales réglé sur le régime
      const src = ctx.createBufferSource(); src.buffer = noiseBuffer; src.loop = true; const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 260; filter.Q.value = 1.2;
      const bat = ctx.createGain(); bat.gain.value = 0.5; const osc = ctx.createOscillator(), prof = ctx.createGain(); osc.type = 'sawtooth'; osc.frequency.value = 4; prof.gain.value = -0.5; osc.connect(prof).connect(bat.gain);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, ctx.currentTime); src.connect(filter).connect(bat).connect(g).connect(master);
      const osc2 = ctx.createOscillator(), whineGain = ctx.createGain(); osc2.type = 'triangle'; osc2.frequency.value = 220; whineGain.gain.value = 0.0001; osc2.connect(whineGain).connect(master); src.start(); osc.start(); osc2.start();
      const E = this._engine = { kind, src, filter, g, osc, osc2, whineGain, bord: 0, conscience: 1, n: repris === null ? 0 : 1, tH: ctx.currentTime };
      if (repris === null) jouer('helico-demarre', { vol: 0.35 });
      Promise.all(['helico-dehors', 'helico-bord'].map((n) => echantillon(n))).then((bufs) => {
        if (this._engine !== E || bufs.some((b) => !b)) return; const out = ctx.createGain(); out.gain.value = 1; out.connect(master); E.autoOut = out; E.hel = {};
        E.auto = [['dehors', 1.9], ['bord', 9]].map(([nom, duree], i) => { const s = ctx.createBufferSource(); s.buffer = bufs[i]; s.loop = true; s.loopStart = 0.3; s.loopEnd = 0.3 + duree; const v = ctx.createGain(); v.gain.value = 0; s.connect(v).connect(out); s.start(0, 0.3); return (E.hel[nom] = { s, g: v }); });
      });
      return;
    }
    if (kind === 'char') { // diesel au ralenti et chenilles qui roulent (deux boucles enregistrées), un grondement dessous
      const osc = ctx.createOscillator(), osc2 = ctx.createOscillator(), filter = ctx.createBiquadFilter(), g = ctx.createGain(); osc.type = 'sawtooth'; osc2.type = 'triangle'; osc.frequency.value = 34; osc2.frequency.value = 17; filter.type = 'lowpass'; filter.frequency.value = 160; g.gain.setValueAtTime(0.0001, ctx.currentTime); osc.connect(filter); osc2.connect(filter); filter.connect(g).connect(master); osc.start(); osc2.start();
      const E = this._engine = { kind, osc, osc2, filter, g, n: 0 };
      Promise.all(['char-ralenti', 'char-roule', 'char-tir'].map((n) => echantillon(n))).then((bufs) => { if (this._engine !== E || !bufs[0] || !bufs[1]) return; const out = ctx.createGain(); out.gain.value = 1; out.connect(master); E.autoOut = out; E.auto = [6, 8].map((d, i) => { const s = ctx.createBufferSource(), v = ctx.createGain(); s.buffer = bufs[i]; s.loop = true; s.loopStart = 0.3; s.loopEnd = 0.3 + d; v.gain.value = 0; s.connect(v).connect(out); s.start(0, 0.3); return { s, g: v }; }); });
      return;
    }
    if (kind === 'deuxtemps') {
      // DEUX-TEMPS de motoneige (Polo : « un variateur, pas de rapports, et
      // que ça hurle ») : deux dents de scie désaccordées + un carré à
      // l'octave grave, écrêtés (le « rang-dang-dang »), résonance de pot
      // d'échappement qui monte avec le régime, souffle de l'échappement, et
      // un battement lent au ralenti (le moteur « quatre-temps » à vide).
      const mk = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; };
      const osc = mk('sawtooth', 62), osc3 = mk('sawtooth', 62.6), osc2 = mk('square', 31);
      const mix = ctx.createGain(); mix.gain.value = 0.9;
      const g2 = ctx.createGain(); g2.gain.value = 0.55;
      osc.connect(mix); osc3.connect(mix); osc2.connect(g2).connect(mix);
      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(257);
      for (let i = 0; i < 257; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 3.2); }
      shaper.curve = curve;
      const pot = ctx.createBiquadFilter(); pot.type = 'peaking'; pot.frequency.value = 700; pot.Q.value = 3.2; pot.gain.value = 13;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 1500; filter.Q.value = 0.7;
      const am = ctx.createGain(); am.gain.value = 1;
      const lfo = mk('sine', 11), lfoG = ctx.createGain(); lfoG.gain.value = 0.3;
      lfo.connect(lfoG).connect(am.gain);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.25);
      mix.connect(shaper).connect(pot).connect(filter).connect(am).connect(g).connect(master);
      // (souffle : son PROPRE bruit de 7,3 s — bouclé sur le tampon commun d'une
      // seconde, on entendait le même motif revenir chaque seconde)
      const nb = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 7.3), ctx.sampleRate), nd = nb.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(); src.buffer = nb; src.loop = true;
      const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1800; nf.Q.value = 0.9;
      const bodyGain = ctx.createGain(); bodyGain.gain.value = 0.006;
      src.connect(nf).connect(bodyGain).connect(master);
      for (const o of [osc, osc3, osc2, lfo, src]) o.start();
      const E = this._engine = { kind, osc, osc2, g, filter, src, bodyGain, pot, nf, lfoG, lfo, extra: [osc3, lfo] };
      // VRAI MOTEUR (18/12/2026, Polo : « répétitif… un vrai fichier audio ») :
      // deux boucles enregistrées (ralenti / plein régime, CC0, voir
      // public/sons/SOURCES.md), fondues selon le régime et accordées par
      // leur vitesse de lecture ; la synthèse ci-dessus reste dessous (corps,
      // et seule tant que les fichiers ne sont pas là).
      chargerMoto().then((bufs) => {
        if (!bufs || this._engine !== E) return;
        const voix = (buf, L) => {
          const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0.3; s.loopEnd = 0.3 + L;
          const gg = ctx.createGain(); gg.gain.value = 0;
          s.connect(gg).connect(master); s.start(0, 0.3 + Math.random() * L * 0.8);
          return { s, g: gg };
        };
        E.ech = [voix(bufs[0], 5.2), voix(bufs[1], 5.0)];
      });
      return;
    }
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = kind === 'prop' ? 42 : 55;
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.value = kind === 'prop' ? 21 : 28;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.07, ctx.currentTime + 0.2);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(g).connect(master);
    osc.start();
    osc2.start();
    const E = this._engine = { kind, osc, osc2, g, filter };
    // VRAI MOTEUR (19/12/2026, Polo : « c'est horrible, ça fait premier jet ») :
    // trois boucles enregistrées (bas, moyen, haut régime), fondues selon le
    // régime et accordées par leur vitesse de lecture ; un passe-bas s'ouvre
    // avec les gaz. La synthèse reste dessous (et seule si les fichiers manquent).
    if (kind === 'car') {
      chargerAuto().then((bufs) => {
        if (!bufs || this._engine !== E) return;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.Q.value = 0.5;
        const out = ctx.createGain(); out.gain.value = 0.0001;
        lp.connect(out).connect(master);
        E.auto = bufs.map((buf) => {
          const sv = ctx.createBufferSource(); sv.buffer = buf; sv.loop = true;
          const gg = ctx.createGain(); gg.gain.value = 0;
          sv.connect(gg).connect(lp); sv.start(0, Math.random() * buf.duration * 0.8);
          return { s: sv, g: gg };
        });
        E.autoLp = lp; E.autoOut = out;
      });
    }
    if (kind === 'hyper') {
      E.f1 = f1;
      chargerHyperSon(f1 || 'hyper').then((bufs) => {
        if (!bufs || this._engine !== E) return;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200; lp.Q.value = 0.4;
        const out = ctx.createGain(); out.gain.value = 0.0001;
        lp.connect(out).connect(master);
        E.auto = BOUCLES[f1 || 'hyper'].map(([, duree], i) => {
          const sv = ctx.createBufferSource(); sv.buffer = bufs[i]; sv.loop = true; sv.loopStart = 0.3; sv.loopEnd = 0.3 + duree;
          const gg = ctx.createGain(); gg.gain.value = 0;
          sv.connect(gg).connect(lp); sv.start(0, 0.3 + Math.random() * duree * 0.8);
          return { s: sv, g: gg };
        });
        E.autoLp = lp; E.autoOut = out;
        // elle s'ébroue : un coup de gaz du V12, puis le ralenti prend le relais
        if (f1) return; // (la Formule 1 tourne déjà, au ralenti : un coup de gaz faisait croire qu'elle partait toute seule)
        const dv = ctx.createBufferSource(), dg = ctx.createGain(); dv.buffer = bufs.at(-1); dg.gain.value = 0.2;
        dv.connect(dg).connect(master); dv.start();
        E.extra = [dv]; E.eveil = ctx.currentTime + 1.6;
      });
    }
  },
  // VÉLO : cliquet de la roue libre quand on ne pédale pas (vitesse en m/s)
  _cliquet: 0,
  roueLibre(v, pedale, dt) {
    if (!ctx || pedale || v < 1) return;
    this._cliquet += dt * Math.min(26, 5 + v * 2.2);
    if (this._cliquet < 1) return;
    this._cliquet %= 1;
    noise(0.012, { type: 'bandpass', freq: 3600 + Math.random() * 500, q: 5, gain: 0.03 });
  },
  // Rafale à bord (verrière fermée : le moteur est derrière, étouffé) ou vu du dehors ;
  // `conscience` 1 → 0 : l'ouïe part avec la vue quand le sang quitte la tête
  engineCabine(bord, conscience = 1) { if (this._engine) { this._engine.bord = bord ? 1 : 0; this._engine.conscience = conscience; } },
  /** entendu de loin, d'une caméra posée (world/cinema.js) : { vol, ton, lp, pan }, null = de près */
  engineLoin(o) { if (this._engine) this._engine.loin = o; },
  _rafale(k, gaz) {
    const E = this._engine, t = ctx.currentTime, J = E.jet, dt = Math.min(0.1, t - (E.tJet ?? t)); E.tJet = t;
    // les turbines mettent du temps à monter
    E.n += (0.2 + 0.8 * gaz - E.n) * (1 - Math.exp(-dt / 0.9));
    const n = E.n, x = Math.max(0, Math.min(1, (n - 0.28) / 0.42)), pc = Math.max(0, Math.min(1, (gaz - 0.9) / 0.06)), ouie = 0.25 + 0.75 * Math.max(0, E.conscience);
    if (pc >= 1 && !E.allume) { E.allume = true; jouer('rafale-allume', { vol: E.bord ? 0.3 : 0.7 }); } else if (gaz < 0.85) E.allume = false;
    const va = (v, g, r) => { v.g.gain.setTargetAtTime(g, t, 0.1); v.s.playbackRate.setTargetAtTime(r, t, 0.1); };
    va(J.ralenti, Math.cos(x * Math.PI / 2) * (t < (E.eveil ?? 0) ? 0.15 : 1), 0.94 + n * 0.5);
    va(J.plein, Math.sin(x * Math.PI / 2), 0.8 + n * 0.28);
    va(J.pc, pc * 0.95, 0.95 + k * 0.1);
    va(J.bord, E.bord * (0.12 + k * 0.42 + n * 0.1) * ouie, 0.8 + k * 0.24 + n * 0.08);
    E.autoLp.frequency.setTargetAtTime((E.bord ? 420 + n * 700 : 2600 + n * 7000) * ouie, t, 0.12);
    E.lpB.frequency.setTargetAtTime(500 + 5500 * Math.max(0, E.conscience) ** 1.5, t, 0.12);
    E.autoOut.gain.setTargetAtTime((E.bord ? 0.16 + n * 0.2 : 0.2 + n * 0.32) * ouie, t, 0.12);
    const L = E.loin; E.pan?.pan.setTargetAtTime(L?.pan ?? 0, t, 0.06); if (L) { E.autoOut.gain.setTargetAtTime((0.35 + n * 0.75) * L.vol, t, 0.035); E.autoLp.frequency.setTargetAtTime(L.lp, t, 0.06); for (const v of Object.values(J)) v.s.playbackRate.setTargetAtTime((0.8 + n * 0.28) * L.ton, t, 0.07); }
    // la synthèse se tait
    for (const g of [E.g, E.bodyGain, E.whineGain, E.rumbleGain]) g.gain.setTargetAtTime(0, t, 0.2);
  },
  // respiration du pilote dans son masque : { quoi: 'inspire' | 'expire', force, place }
  _pris: {},
  masque({ quoi, force, place }) {
    const l = MASQUE[quoi]; let i = Math.floor(Math.random() * l.length); if (i === this._pris[quoi]) i = (i + 1) % l.length; this._pris[quoi] = i;
    const b = ECH.get(l[i]);
    if (!ctx || !b?.duration) { echantillon(l[i]); return; }
    jouer(l[i], { vol: (quoi === 'inspire' ? 1.5 : 1.15) * force, rate: Math.max(0.9, Math.min(1.75, b.duration / place)), flou: 0.05 });
  },
  // hauteur du moteur (moto : plus aigu que la voiture, mêmes enregistrements)
  engineTon(t) { if (this._engine) this._engine.ton = t; },
  engineUpdate(k, throttle = k) { // k = vitesse, throttle = gaz, normalisés 0..1
    if (!this._engine || !ctx) return;
    k = Math.max(0, Math.min(1, k));
    if (this._engine.kind === 'jet') {
      const power = Math.max(0, Math.min(1, Number(throttle) || 0));
      if (this._engine.jet) { this._rafale(k, power); return; }
      this._engine.filter.frequency.setTargetAtTime(650 + k * 650 + power * 900, ctx.currentTime, 0.12);
      this._engine.g.gain.setTargetAtTime(0.032 + k * 0.015 + power * 0.065, ctx.currentTime, 0.12);
      this._engine.bodyFilter.frequency.setTargetAtTime(155 + power * 210, ctx.currentTime, 0.14);
      this._engine.bodyGain.gain.setTargetAtTime(0.024 + power * 0.039, ctx.currentTime, 0.14);
      this._engine.osc.frequency.setTargetAtTime(170 + k * 380 + power * 100, ctx.currentTime, 0.1);
      this._engine.whineGain.gain.setTargetAtTime(0.004 + power * 0.014, ctx.currentTime, 0.12);
      this._engine.osc2.frequency.setTargetAtTime(36 + k * 18 + power * 12, ctx.currentTime, 0.12);
      this._engine.rumbleGain.gain.setTargetAtTime(0.032 + power * 0.025, ctx.currentTime, 0.12);
      if (power > 0.18 && ctx.currentTime >= this._engine.nextCrackle) {
        noise(0.025 + Math.random() * 0.045, {
          type: 'bandpass', freq: 300 + Math.random() * 900, q: 0.8,
          gain: 0.012 + power * 0.026,
        });
        tone(50 + Math.random() * 30, 0.035, {
          type: 'square', gain: 0.005 + power * 0.008, slideTo: 34,
        });
        this._engine.nextCrackle = ctx.currentTime + 0.08 + Math.random() * (0.28 - power * 0.15);
      }
      return;
    }
    if (this._engine.kind === 'helico') { // k = vitesse, throttle = effort du rotor ; il prend ses tours en ~3 s
      const E = this._engine, t = ctx.currentTime, c = Math.max(0, Math.min(1, Number(throttle) || 0)); E.n = Math.min(1, E.n + Math.min(0.1, t - E.tH) / 3.2); E.tH = t; const n = E.n, dehors = E.bord ? 0.3 : 1;
      E.osc.frequency.setTargetAtTime(3 + 18.5 * n, t, 0.1); E.filter.frequency.setTargetAtTime(180 + 160 * c + 120 * k, t, 0.1); E.g.gain.setTargetAtTime(n * (0.05 + 0.075 * c) * (E.bord ? 0.75 : 1), t, 0.1); E.osc2.frequency.setTargetAtTime(180 + 720 * n, t, 0.3); E.whineGain.gain.setTargetAtTime(0.0035 * n, t, 0.2);
      if (E.hel) for (const [nom, v] of [['dehors', dehors * n * n * (0.42 + 0.34 * c)], ['bord', (E.bord ? 1 : 0) * n * (0.42 + 0.2 * c + 0.15 * k)]]) { E.hel[nom].g.gain.setTargetAtTime(v, t, 0.12); E.hel[nom].s.playbackRate.setTargetAtTime(0.55 + 0.42 * n + 0.05 * c, t, 0.15); }
      if (E.autoOut) { const L = E.loin; E.autoOut.gain.setTargetAtTime(L ? L.vol * 1.5 : 1, t, 0.06); if (L) { E.g.gain.setTargetAtTime(0.03 * L.vol, t, 0.06); E.hel.dehors.s.playbackRate.setTargetAtTime((0.55 + 0.42 * n) * L.ton, t, 0.08); } }
      return;
    }
    if (this._engine.kind === 'char') { // k = vitesse, throttle = gaz (ou pivot)
      const E = this._engine, t = ctx.currentTime, thr = Math.max(0, Math.min(1, Number(throttle) || 0)); E.n += (Math.max(k * 0.9, thr * 0.65) - E.n) * 0.06; E.osc.frequency.setTargetAtTime(32 + 34 * E.n, t, 0.1); E.osc2.frequency.setTargetAtTime(16 + 17 * E.n, t, 0.1); E.filter.frequency.setTargetAtTime(130 + 260 * E.n, t, 0.1); E.g.gain.setTargetAtTime(0.03 + 0.05 * E.n, t, 0.1);
      if (E.auto) { const [a, b] = E.auto; a.g.gain.setTargetAtTime(0.75 + 0.35 * E.n, t, 0.1); a.s.playbackRate.setTargetAtTime(0.85 + 0.65 * E.n, t, 0.12); b.g.gain.setTargetAtTime(Math.min(1, k * 3) * (0.55 + 0.6 * k), t, 0.1); b.s.playbackRate.setTargetAtTime(0.72 + 0.5 * k, t, 0.12); } return;
    }
    if (this._engine.kind === 'deuxtemps') {
      // k = RÉGIME (0 ralenti → 1 plein régime), décidé par le variateur (motoneige.js)
      const E = this._engine, t = ctx.currentTime, thr = Math.max(0, Math.min(1, Number(throttle) || 0));
      const f = 58 + k * 215;
      E.osc.frequency.setTargetAtTime(f, t, 0.05);
      E.extra[0].frequency.setTargetAtTime(f * 1.011, t, 0.05);
      E.osc2.frequency.setTargetAtTime(f / 2, t, 0.05);
      E.pot.frequency.setTargetAtTime(520 + k * 1500, t, 0.06);
      E.filter.frequency.setTargetAtTime(900 + k * 2600 + thr * 1400, t, 0.06);
      E.lfo.frequency.setTargetAtTime(9 + k * 26, t, 0.1);
      E.lfoG.gain.setTargetAtTime(0.34 * (1 - k) * (1 - k) + 0.04, t, 0.1);
      E.g.gain.setTargetAtTime((0.05 + k * 0.075 + thr * 0.03) * (E.coupe ?? 1), t, 0.02);
      E.nf.frequency.setTargetAtTime(1200 + k * 2600, t, 0.08);
      E.bodyGain.gain.setTargetAtTime(0.005 + k * 0.022 + thr * 0.012, t, 0.08);
      if (E.ech) {
        // ralenti : pic à ~196 Hz ; plein régime : ~400 Hz — les deux boucles se
        // croisent à hauteur égale vers 40 % du régime
        const m = Math.max(0, Math.min(1, (k - 0.12) / 0.5)), x = m * m * (3 - 2 * m), c = E.coupe ?? 1;
        E.ech[0].s.playbackRate.setTargetAtTime(1 + k * 1.58, t, 0.05);
        E.ech[1].s.playbackRate.setTargetAtTime(0.6 + k * 0.5, t, 0.05);
        E.ech[0].g.gain.setTargetAtTime(Math.cos(x * Math.PI / 2) * (0.5 + k * 0.5) * c, t, 0.03);
        E.ech[1].g.gain.setTargetAtTime(Math.sin(x * Math.PI / 2) * (0.5 + k * 0.3 + thr * 0.25) * c, t, 0.03);
        E.g.gain.setTargetAtTime((0.05 + k * 0.075 + thr * 0.03) * 0.3 * c, t, 0.02); // la synthèse passe dessous
      }
      return;
    }
    let f = this._engine.kind === 'prop' ? 38 + k * 220 : 45 + k * 130;
    if (this._engine.kind === 'hyper') {
      // sept rapports : la première part du ralenti, les autres retombent à
      // mi-régime (jamais au ralenti) ; hauteur géométrique, 54 → ~320 Hz
      const E = this._engine, t = ctx.currentTime, thr = Math.max(0, Math.min(1, Number(throttle) || 0));
      const { rapport: g, regime: rpm } = boiteHyper(k, thr); // (la même au compte-tours)
      E.rpm = E.rpm == null ? rpm : E.rpm + (rpm - E.rpm) * (g !== E.gear ? 0.6 : 0.3);
      const F = (E.f1 ? (E.f1 === 'f1v8' ? 232 : 290) * 2.65 ** E.rpm : 54 * 6 ** E.rpm) * (E.ton ?? 1), // (F1 : 7 000 à 18 500 tr/min)
        tc = g !== E.gear ? 0.03 : 0.06;
      E.osc.frequency.setTargetAtTime(F / 2, t, tc); E.osc2.frequency.setTargetAtTime(F / 4, t, tc);
      E.filter.frequency.setTargetAtTime(240 + E.rpm * 500 + thr * 500, t, 0.06);
      E.g.gain.setTargetAtTime((0.04 + E.rpm * 0.03 + thr * 0.03) * (E.auto ? 0.16 : 1), t, 0.08);
      if (E.auto && E.f1) {
        // le ralenti s'efface dès que ça monte, le V8 tient le milieu ; en haut, le V10 de Suzuka (azur) ou le V8 pied au plancher (rouge)
        const v8 = E.f1 === 'f1v8', a = Math.max(0, Math.min(1, (E.rpm - 0.06 + thr * 0.12) / 0.24)), b = Math.max(0, Math.min(1, (E.rpm - (v8 ? 0.58 : 0.42) + thr * 0.18) / 0.3));
        const w = [Math.cos(a * Math.PI / 2), Math.sin(a * Math.PI / 2) * Math.cos(b * Math.PI / 2), Math.sin(b * Math.PI / 2)], B = BOUCLES[E.f1];
        E.auto.forEach((v, i) => { v.s.playbackRate.setTargetAtTime(F / B[i][2], t, tc); v.g.gain.setTargetAtTime(w[i], t, 0.05); });
        E.autoLp.frequency.setTargetAtTime(1300 + E.rpm * 3800 + thr * 8000, t, 0.05);
        E.autoOut.gain.setTargetAtTime(0.12 + E.rpm * 0.14 + thr * 0.26, t, 0.06);
      } else if (E.auto) {
        // ralenti jusqu'à ~80 Hz, le V12 au milieu, le plein gaz au-dessus de ~190 Hz (plus tôt pied au plancher)
        const l = Math.log2(F), a = Math.max(0, Math.min(1, (l - 6.0) / 0.6)), b = Math.max(0, Math.min(1, (l - 7.45 + thr * 0.35) / 0.65));
        const w = [Math.cos(a * Math.PI / 2), Math.sin(a * Math.PI / 2) * Math.cos(b * Math.PI / 2), Math.sin(b * Math.PI / 2)];
        E.auto.forEach((v, i) => { v.s.playbackRate.setTargetAtTime(F / HYPER[i][2], t, tc); v.g.gain.setTargetAtTime(w[i], t, 0.05); });
        E.autoLp.frequency.setTargetAtTime(900 + E.rpm * 2600 + thr * 6500, t, 0.07);
        E.autoOut.gain.setTargetAtTime((0.2 + E.rpm * 0.1 + thr * 0.24) * (t < (E.eveil ?? 0) ? 0.35 : 1), t, 0.07);
      }
      E.gear = g;
      return;
    }
    if (this._engine.kind === 'car') {
      // BOÎTE DE VITESSES simulée : le régime monte dans chaque rapport puis
      // retombe au passage du suivant (le « vroum… vroum » qui fait plaisir) ;
      // les gaz ouvrent le filtre, le pied levé le referme (borborygmes).
      const GEARS = [0, 0.13, 0.26, 0.42, 0.6, 0.82, 1.3];
      let g = 1;
      while (g < GEARS.length - 1 && k > GEARS[g]) g++;
      const lo = GEARS[g - 1], hi = GEARS[g];
      const rpm = 0.22 + 0.78 * Math.min(1, (k - lo) / (hi - lo));
      const thr = Math.max(0, Math.min(1, Number(throttle) || 0));
      f = (42 + rpm * 118 + g * 4) * (this._engine.ton ?? 1);
      this._engine.filter.frequency.setTargetAtTime(260 + rpm * 700 + thr * 900, ctx.currentTime, 0.06);
      this._engine.osc.frequency.setTargetAtTime(f, ctx.currentTime, g !== this._engine.gear ? 0.03 : 0.07);
      this._engine.osc2.frequency.setTargetAtTime(f / 2, ctx.currentTime, 0.07);
      this._engine.g.gain.setTargetAtTime((0.045 + rpm * 0.035 + thr * 0.03) * (this._engine.auto ? 0.22 : 1), ctx.currentTime, 0.08);
      const E = this._engine;
      if (E.auto) {
        const t = ctx.currentTime, tc = g !== E.gear ? 0.035 : 0.07;
        // hauteur visée : ralenti ×1 → rupteur ×3,1 (un peu plus aigu à chaque rapport)
        const P = (0.86 + rpm * 2.1 + g * 0.03) * (E.ton ?? 1);
        const C = [0.18, 0.55, 0.95]; // régime où chaque boucle domine
        E.auto.forEach((v, i) => {
          v.s.playbackRate.setTargetAtTime((AUTO_F[0] * P) / AUTO_F[i], t, tc);
          const w = i === 0 ? 1 - (rpm - C[0]) / (C[1] - C[0]) : i === 2 ? (rpm - C[1]) / (C[2] - C[1]) : 1 - Math.abs(rpm - C[1]) / (rpm < C[1] ? C[1] - C[0] : C[2] - C[1]);
          v.g.gain.setTargetAtTime(Math.sqrt(Math.max(0, Math.min(1, w))), t, 0.05);
        });
        E.autoLp.frequency.setTargetAtTime(700 + rpm * 1900 + thr * 4200, t, 0.07);
        E.autoOut.gain.setTargetAtTime(0.05 + rpm * 0.035 + thr * 0.075, t, 0.07);
      }
      this._engine.gear = g;
      return;
    }
    this._engine.osc.frequency.setTargetAtTime(f, ctx.currentTime, 0.08);
    this._engine.osc2.frequency.setTargetAtTime(f / 2, ctx.currentTime, 0.08);
    this._engine.g.gain.setTargetAtTime(
      this._engine.kind === 'prop' ? 0.045 + k * 0.085 : 0.05 + k * 0.06,
      ctx.currentTime,
      0.1
    );
  },
  // deux-temps : coupure brève (réception, cahot) — 0 = muet, 1 = plein
  engineCut(k) { if (this._engine) this._engine.coupe = k; },
  engineStop() {
    this.skid(0);
    if (!this._engine || !ctx) return;
    const { src, bodySrc, osc, osc2, g, bodyGain, whineGain, rumbleGain, extra, ech, auto, autoOut } = this._engine;
    this._engine = null;
    autoOut?.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
    auto?.forEach((v) => v.s.stop(ctx.currentTime + 0.3));
    ech?.forEach((v) => { v.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); v.s.stop(ctx.currentTime + 0.3); });
    extra?.forEach((o) => o.stop(ctx.currentTime + 0.3)); // (coup de gaz de l'hypersportive compris)
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
    whineGain?.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
    rumbleGain?.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
    bodyGain?.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
    src?.stop(ctx.currentTime + 0.3);
    bodySrc?.stop(ctx.currentTime + 0.3);
    osc.stop(ctx.currentTime + 0.3);
    osc2.stop(ctx.currentTime + 0.3);
  },

  // Jetpack : souffle de réacteur en boucle, module par la poussée
  _jet: null,
  jetStart() {
    ensure();
    if (this._jet) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    src.connect(filter).connect(g).connect(master);
    src.start();
    this._jet = { src, g, filter };
  },
  jetThrust(on) {
    if (!this._jet || !ctx) return;
    this._jet.g.gain.setTargetAtTime(on ? 0.16 : 0.04, ctx.currentTime, 0.06);
    this._jet.filter.frequency.setTargetAtTime(on ? 1500 : 900, ctx.currentTime, 0.08);
  },
  jetStop() {
    if (!this._jet || !ctx) return;
    const { src, g } = this._jet;
    this._jet = null;
    g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
    src.stop(ctx.currentTime + 0.3);
  },

  // Crissement de pneus (dérapage, freinage appuyé) : bruit filtré en bande
  // étroite qui ondule légèrement ; k = 0 coupe (le nœud reste, gain nul).
  _skid: null,
  skid(k) {
    if (!ctx) return;
    k = Math.max(0, Math.min(1, Number(k) || 0));
    if (!this._skid) {
      if (k <= 0) return;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1500;
      bp.Q.value = 3.2;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      src.connect(bp).connect(g).connect(master);
      src.start();
      this._skid = { src, bp, g };
    }
    const t = ctx.currentTime;
    this._skid.g.gain.setTargetAtTime(k * 0.085, t, 0.05);
    this._skid.bp.frequency.setTargetAtTime(1250 + k * 650 + Math.sin(t * 37) * 90, t, 0.04);
  },

  // Vent de la vitesse (ski, snowboard) : souffle grave filtré qui monte et
  // se creuse avec la vitesse, de rares rafales ; k = 0..1 (0 = silence)
  wind(k) {
    if (!ctx) return;
    k = Math.max(0, Math.min(1, Number(k) || 0));
    if (!this._wind) {
      if (k <= 0) return;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 300;
      lp.Q.value = 0.9;
      const bp = ctx.createBiquadFilter();
      bp.type = 'peaking';
      bp.frequency.value = 700;
      bp.gain.value = 6;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      src.connect(lp).connect(bp).connect(g).connect(master);
      src.start();
      this._wind = { src, lp, bp, g };
    }
    const t = ctx.currentTime, W = this._wind;
    const gust = 0.85 + 0.15 * Math.sin(t * 1.7) * Math.sin(t * 0.63);
    W.g.gain.setTargetAtTime(k * k * 0.2 * gust, t, 0.15);
    W.lp.frequency.setTargetAtTime(260 + k * 1500, t, 0.2);
    W.bp.frequency.setTargetAtTime(500 + k * 900 + Math.sin(t * 2.3) * 120, t, 0.2);
  },

  // Klaxon deux tons, très français
  // voiture qui passe (ambiance.js) : enregistrement complet, la stéréo balaie d'un côté à l'autre
  passage(vol = 1, pan = 0, mouille = false) {
    if (!ctx) return false;
    return jouer(mouille ? 'passe-mouille' : `passe-${hasard(2)}`, { vol, pan, panFin: -pan, flou: 0.08 });
  },
  cloche(vol = 1, pan = 0, rate = 1, at = 0) { return !!ctx && jouer('cloche', { vol, pan, rate, at, flou: 0 }); },
  // LA FLEUR DE COUZON : une voix douce plus qu'une cloche (deux sinus qui vibrent, un souffle) ; et la
  // guitare de Zéphyrin, en cordes pincées (Karplus-Strong, une corde par note gardée en mémoire)
  fleur(hz, vol = 0.5, d = 0.5) {
    if (!ctx || vol < 0.005) return;
    const t = ctx.currentTime, g = ctx.createGain(), f = ctx.createBiquadFilter(), vib = ctx.createOscillator(), vg = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = hz * 5; vib.frequency.value = 5.4; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(hz * 0.007, t + d * 0.7); vib.connect(vg);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 0.42, t + 0.05); g.gain.setTargetAtTime(vol * 0.26, t + 0.06, d * 0.4); g.gain.setTargetAtTime(0.0001, t + d, 0.16);
    for (const [k, a, type] of [[1, 0.75, 'sine'], [2, 0.2, 'sine'], [3, 0.07, 'triangle'], [1.004, 0.3, 'sine']]) { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; o.frequency.value = hz * k; vg.connect(o.frequency); og.gain.value = a; o.connect(og).connect(f); o.start(t); o.stop(t + d + 1); }
    vib.start(t); vib.stop(t + d + 1); f.connect(g).connect(master);
  },
  guitare(notes, vol = 0.5, pas = 0.09) {
    if (!ctx) return; const cordes = (this._cordes ??= new Map()), sr = ctx.sampleRate;
    notes.forEach((hz, i) => {
      let b = cordes.get(hz);
      if (!b) { b = ctx.createBuffer(1, Math.floor(sr * 2.2), sr); const x = b.getChannelData(0), N = Math.max(2, Math.round(sr / hz)); let p = 0; for (let n = 0; n < N; n++) { p = 0.55 * p + 0.45 * (Math.random() * 2 - 1); x[n] = p; } for (let n = N; n < x.length; n++) x[n] = 0.4982 * (x[n - N] + x[Math.max(0, n - N - 1)]); cordes.set(hz, b); }
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = vol * 0.8; s.connect(g).connect(master); s.start(ctx.currentTime + i * pas);
    });
  },
  // métier à tisser : 0 pédale, 1 battant repoussé, 2 navette, 3 battant ramené (bis, tan, claque, pan)
  metier(n, vol = 1, pan = 0) {
    if (!ctx) return;
    const [nom, v, f] = [['metier-bis', 0.75, 170], ['metier-tan', 0.55, 260], ['metier-claque', 0.7, 900], ['metier-pan', 1, 210]][n];
    if (!jouer(nom, { vol: v * vol, pan, flou: 0.05 })) tone(f, 0.07, { type: 'triangle', gain: 0.12 * v * vol });
  },
  // CRISTAUX DE CHAMONIX (ui/cristaux.js) : burin dans le granite (k 0 à 2), le four qui
  // s'ouvre, la pointe que l'on sort, l'éclat repéré au loin
  burin(k = 0, juste = true, vol = 1) {
    if (!ctx) return;
    if (!jouer(`burin-${k % 3}`, { vol: (juste ? 0.85 : 0.5) * vol, rate: juste ? 1 : 0.8, flou: 0.03 })) tone(juste ? 2100 : 700, 0.09, { type: 'triangle', gain: 0.2 * vol });
    if (juste) tone(3400 + k * 260, 0.22, { type: 'sine', gain: 0.03 * vol }); // (l'acier qui chante quand le coup est net)
  },
  /** l'atelier du coutelier, porte fermée : petits coups de marteau (0), lime (1), pierre qui prend sa place (2) */
  sertir(k = 0, vol = 1) {
    if (!ctx) return;
    if (k === 1) { if (!jouer('choc-frotte', { vol: 0.16 * vol, rate: 1.9, flou: 0.08 })) noise(0.3, { type: 'bandpass', freq: 3200, gain: 0.05 * vol }); return; }
    if (!jouer(k === 2 ? 'eclat' : `burin-${Math.floor(Math.random() * 3)}`, { vol: (k === 2 ? 0.4 : 0.26) * vol, rate: k === 2 ? 1.2 : 1.55, flou: 0.05 })) tone(k === 2 ? 1900 : 1200, 0.05, { type: 'triangle', gain: 0.08 * vol });
  },
  fourOuvre(vol = 1) { if (ctx && !jouer('four-ouvre', { vol: 0.9 * vol })) tone(90, 0.6, { type: 'sawtooth', gain: 0.12 * vol }); },
  cristal(vol = 1) { if (ctx && !jouer('cristal', { vol: 0.8 * vol, flou: 0.02 })) [1568, 2093, 2637].forEach((f, i) => tone(f, 0.7, { type: 'sine', gain: 0.05 * vol, at: i * 0.09 })); },
  eclat(vol = 1) { if (ctx && !jouer('eclat', { vol: 0.55 * vol, flou: 0.03 })) tone(2960, 0.5, { type: 'sine', gain: 0.05 * vol }); },
  coq(vol = 1, pan = 0) { // horloge astronomique de Saint-Jean
    if (!ctx || jouer('coq', { vol, pan, flou: 0.02 })) return;
    [[520, 0], [780, 0.16], [1040, 0.34], [700, 0.8]].forEach(([f, at]) => tone(f, 0.22, { type: 'sawtooth', gain: 0.05 * vol, at }));
  },
  horn() {
    if (!ctx) return;
    if (jouer('klaxon', { vol: 0.6, flou: 0.01 })) return;
    tone(440, 0.18, { type: 'square', gain: 0.12 });
    tone(554, 0.18, { type: 'square', gain: 0.12, at: 0.02 });
  },

  // Tôle froissée (petite collision en voiture)
  // Choc : quatre familles, jamais deux fois le même de suite (23/12/2026, Polo :
  // « trop de fois le même bruit »). k = vitesse d'impact (m/s), voiture = tôle
  // contre tôle, frole = on racle l'obstacle plus qu'on ne le tape.
  crash({ k = 10, voiture = false, frole = false } = {}) {
    if (!ctx) return;
    Object.values(CHOCS).flat().forEach(([n]) => echantillon(n));
    const force = Math.min(1, k / 16);
    const liste = CHOCS[frole ? 'frotte' : k < 6 ? 'petit' : voiture ? 'tole' : 'mur'];
    const reste = liste.length > 1 ? liste.filter(([n]) => n !== dernierChoc) : liste;
    const [nom, vol] = reste[Math.floor(Math.random() * reste.length)];
    // le mur répond par un coup sourd, plus grave quand on tape fort
    if (!voiture && !frole && k >= 5) tone(78 - 18 * force, 0.16 + 0.12 * force, { type: 'sine', gain: 0.16 + 0.2 * force, slideTo: 38 });
    if (jouer(nom, { vol: vol * (0.45 + 0.55 * force), rate: 1.08 - 0.16 * force, flou: 0.07 })) { dernierChoc = nom; return; }
    if (jouer('choc', { vol: 0.8 })) return;
    noise(0.22, { freq: 900, gain: 0.25, q: 0.6 });
    tone(90, 0.18, { type: 'square', gain: 0.14, slideTo: 45 });
  },

  // Chaise, panneau, vélo, arbre… percuté. Une terrasse entière lâche dix objets d'un
  // coup : trois sons au plus par quart de seconde.
  casse(sorte, k = 0.6) {
    if (!ctx) return;
    const t = ctx.currentTime;
    if (finCasse > t + 0.17 && sorte !== 'arbre' && sorte !== 'chute') return;
    finCasse = Math.max(finCasse, t) + 0.085;
    const liste = CASSES[sorte] ?? CASSES.bois, reste = liste.length > 1 ? liste.filter(([n]) => n !== dernierCasse) : liste;
    const [nom, vol] = reste[Math.floor(Math.random() * reste.length)];
    dernierCasse = nom;
    if (jouer(nom, { vol: vol * (0.4 + 0.6 * k), rate: 0.94 + Math.random() * 0.16 })) return;
    noise(0.18, { freq: sorte === 'metal' ? 2600 : 900, gain: 0.18, q: 0.8 });
  },

  // Passage de traboule : souffle grave + glissando mystérieux
  traboule() {
    if (!ctx) return;
    noise(0.35, { freq: 500, gain: 0.18 });
    tone(220, 0.4, { type: 'sine', gain: 0.1, slideTo: 660 });
    tone(880, 0.2, { type: 'triangle', gain: 0.05, at: 0.25 });
  },

  // Petite récompense (tag posé, XP gagnée) : carillon bref et satisfaisant
  // TER (terRide.js) : carillon de gare maison (trois notes douces, pas le
  // jingle d'une compagnie), bips de fermeture des portes, roulement sur les
  // joints de rail (ta-tac des deux bogies)
  trainChime() {
    ensure();
    [[659, 0], [784, 0.42], [523, 0.84]].forEach(([f, at]) => {
      tone(f, 1.1, { type: 'sine', gain: 0.07, at });
      tone(f * 2, 0.6, { type: 'sine', gain: 0.018, at });
    });
  },
  trainDoors() {
    ensure();
    for (let i = 0; i < 5; i++) tone(1480, 0.09, { type: 'square', gain: 0.035, at: i * 0.22 });
    noise(0.5, { type: 'bandpass', freq: 600, q: 0.8, gain: 0.08, at: 1.2 });
  },
  railClack(vol = 1) {
    ensure();
    noise(0.05, { type: 'bandpass', freq: 900, q: 1.4, gain: 0.07 * vol });
    tone(95, 0.07, { type: 'triangle', gain: 0.06 * vol });
    noise(0.05, { type: 'bandpass', freq: 800, q: 1.4, gain: 0.055 * vol, at: 0.13 });
    tone(90, 0.07, { type: 'triangle', gain: 0.05 * vol, at: 0.13 });
  },

  // PÊCHE (fishing.js) : fouet du lancer, plouf du bouchon, cliquet du
  // moulinet, ligne qui casse, poisson qui se débat en surface
  castWhoosh() {
    ensure();
    noise(0.32, { type: 'bandpass', freq: 1800, q: 0.7, gain: 0.08 });
    tone(520, 0.25, { type: 'sine', gain: 0.02, slideTo: 260 });
  },
  plouf(vol = 1) {
    ensure();
    noise(0.22, { type: 'lowpass', freq: 700, gain: 0.16 * vol });
    tone(340, 0.14, { type: 'sine', gain: 0.07 * vol, slideTo: 120 });
  },
  reelClick() {
    ensure();
    for (let i = 0; i < 3; i++) tone(2400 + i * 90, 0.018, { type: 'square', gain: 0.025, at: i * 0.035 });
  },
  lineSnap() {
    ensure();
    tone(1900, 0.18, { type: 'triangle', gain: 0.09, slideTo: 380 });
    noise(0.12, { type: 'highpass', freq: 2500, gain: 0.07 });
  },
  fishSplash(vol = 1) {
    ensure();
    noise(0.35, { type: 'bandpass', freq: 1100, q: 0.6, gain: 0.12 * vol });
    noise(0.2, { type: 'lowpass', freq: 400, gain: 0.1 * vol, at: 0.05 });
  },

  reward() {
    if (!ctx) return;
    tone(880, 0.09, { type: 'sine', gain: 0.1 });
    tone(1320, 0.12, { type: 'sine', gain: 0.09, at: 0.07 });
  },

  // Passage de niveau : arpège ascendant triomphant
  levelUp() {
    if (!ctx) return;
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((f, i) => {
      tone(f, 0.16, { type: 'triangle', gain: 0.12, at: i * 0.09 });
      tone(f * 2, 0.1, { type: 'sine', gain: 0.05, at: i * 0.09 });
    });
  },

  // Succès débloqué : fanfare courte
  trophy() {
    if (!ctx) return;
    tone(587, 0.12, { type: 'square', gain: 0.08 });
    tone(784, 0.12, { type: 'square', gain: 0.08, at: 0.12 });
    tone(1175, 0.3, { type: 'triangle', gain: 0.12, at: 0.24 });
  },

  // Manette tactile des bornes d'arcade
  arcadeTick() {
    if (!ctx) return;
    tone(520, 0.035, { type: 'square', gain: 0.05 });
  },
  arcadeClick(kind = 'a') {
    if (!ctx) return;
    if (kind === 'a') tone(880, 0.05, { type: 'square', gain: 0.09, slideTo: 1200 });
    else tone(660, 0.05, { type: 'square', gain: 0.09, slideTo: 420 });
  },

  // Cabine téléphonique (cocoVille.js) : 'cloche' | 'decroche' | 'raccroche'.
  // Volume 0 = charger seulement. Rend false tant que le son n'est pas là.
  tel(quoi, vol = 1, pan = 0) { if (!ctx) return false; if (!vol) { echantillon(`tel-${quoi}`); return false; } return jouer(`tel-${quoi}`, { vol, pan, flou: 0 }); },
  /** À table chez Dédé (world/repas.js) : chaise, assiette, couvert, verre, verse, gorgee. */
  repas(quoi, vol = 1) { if (!ctx) return false; return jouer(`repas-${quoi}${quoi === 'couvert' ? '-' + Math.floor(Math.random() * 3) : ''}`, { vol, flou: 0.04 }); },
  chargerRepas() { for (const n of ['chaise', 'assiette', 'couvert-0', 'couvert-1', 'couvert-2', 'verre', 'verse', 'gorgee']) echantillon('repas-' + n); },
  interphone(vol = 0.5) { if (ctx && !jouer('interphone', { vol })) tone(410, 0.22, { type: 'square', gain: 0.06 * vol }); },

  // VOIX ENREGISTRÉE d'une réplique écrite (public/voix, tools/voix) : une à la
  // fois. `cave` : au fond d'un puits, de loin. Rend false tant que le fichier
  // n'est pas décodé (ou absent) — jamais de repli sur la voix du navigateur.
  _voix: null,
  chargerVoix(nom) { return echantillon(`../voix/${nom}`); },
  voix(nom, { vol = 1, cave = false, tel = false } = {}) {
    if (!ctx) return false;
    this.taire();
    const buf = ECH.get(`../voix/${nom}`);
    if (!buf || typeof buf.then === 'function') { if (buf === undefined) this.chargerVoix(nom); return false; }
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; g.gain.value = vol * (cave ? 0.75 : 1);
    if (cave) { // écho de puits : un retard qui se répète, plus sourd à chaque tour
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2100;
      const d = ctx.createDelay(0.5), r = ctx.createGain(); d.delayTime.value = 0.19; r.gain.value = 0.38;
      src.connect(f); f.connect(g); f.connect(d); d.connect(r); r.connect(d); r.connect(g);
      src.onended = () => setTimeout(() => { r.disconnect(); d.disconnect(); }, 1500);
    } else if (tel) { // combiné ou interphone : bande étroite, un peu écrasée
      const a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(), m = ctx.createBiquadFilter();
      a.type = 'highpass'; a.frequency.value = 420; b.type = 'lowpass'; b.frequency.value = 2900; m.type = 'peaking'; m.frequency.value = 1500; m.gain.value = 5; m.Q.value = 0.8;
      src.connect(a).connect(m).connect(b).connect(g); g.gain.value = vol * 1.25;
    } else src.connect(g);
    g.connect(master); src.start();
    const t0 = ctx.currentTime;
    this._voix = { src, g, signal: enveloppe(buf, () => ctx.currentTime - t0 - retardAudio(ctx)) };
    return buf.duration;
  },
  // artistes de la rue (tools/sons/musiciens.py) : la pièce dans le chapeau, un cran de la statue
  argent() { for (let i = 0; i < 4; i++) jouer(`piece-${i % 3}`, { vol: 0.5, at: i * 0.09, rate: 1 + i * 0.06 }); }, // paie, prime (world/argent.js)
  piece(vol = 0.5) { jouer(`piece-${Math.floor(Math.random() * 3)}`, { vol }); },
  cliquet(vol = 0.3, pan = 0) { jouer('cliquet', { vol, pan, flou: 0.12 }); },
  /** Phrase d'un passant, SITUÉE dans la rue (plusieurs à la fois, ne coupe pas la
   *  réplique d'une salle ou d'une quête). → { situer(vol, pan), signal, finie, couper }, ou null. */
  async parole(nom, vol = 1, pan = 0, { tel = false } = {}) { // (tel : entendue à la radio)
    if (!ctx) return null;
    const buf = await Promise.resolve(this.chargerVoix(nom)).catch(() => null);
    if (!buf?.duration) return null;
    const src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner();
    src.buffer = buf; g.gain.value = vol; p.pan.value = pan;
    if (tel) { const a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(), m = ctx.createBiquadFilter(); a.type = 'highpass'; a.frequency.value = 420; b.type = 'lowpass'; b.frequency.value = 2900; m.type = 'peaking'; m.frequency.value = 1500; m.gain.value = 5; m.Q.value = 0.8; src.connect(a).connect(m).connect(b).connect(g); } else src.connect(g);
    g.connect(p).connect(master);
    const o = { duree: buf.duration, finie: false,
      situer(v, q) { g.gain.setTargetAtTime(v, ctx.currentTime, 0.06); p.pan.setTargetAtTime(q, ctx.currentTime, 0.06); },
      couper() { g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04); try { src.stop(ctx.currentTime + 0.2); } catch { /* déjà finie */ } } };
    src.onended = () => { o.finie = true; g.disconnect(); p.disconnect(); };
    src.start();
    const t0 = ctx.currentTime;
    o.signal = enveloppe(buf, () => ctx.currentTime - t0 - retardAudio(ctx));
    return o;
  },
  /** le déclic et le souffle d'un émetteur radio qu'on ouvre (1) ou qu'on ferme (0,6) */
  radioClic(k = 1) {
    if (!ctx) return;
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuffer; f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.9;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16 * k, t + 0.006); g.gain.exponentialRampToValueAtTime(0.03 * k, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05 + 0.13 * k);
    s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.6, 0.3);
  },
  /** Ouverture de la bouche (0 à 1) de la réplique enregistrée en cours, pour world/visage.js. */
  signalVoix() { return this._voix?.signal ?? null; },
  taire() {
    const v = this._voix; this._voix = null;
    if (v) { v.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03); try { v.src.stop(ctx.currentTime + 0.15); } catch { /* déjà finie */ } }
  },

  speak(text, { pitch = 1, rate = 1, volume = 1, lang = 'fr' } = {}) {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'en' ? 'en-GB' : 'fr-FR';
    const vo = lang === 'en' ? enVoice : frVoice;
    if (vo) u.voice = vo;
    u.pitch = pitch;
    u.rate = rate;
    u.volume = volume;
    speechSynthesis.speak(u);
  },
};
