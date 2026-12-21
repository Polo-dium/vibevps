// AMBIANCE SONORE (21/12/2026, demande de Polo : « une passe sur les sons,
// le bruit des voitures, le bruit des arbres, le tonnerre »). Tout est
// SYNTHÉTISÉ (aucun fichier), local, et ne crée rien par image : des boucles
// de bruit filtré dont seuls les gains et les filtres bougent (12 fois par
// seconde), plus quelques sons ponctuels (oiseaux, cloches).
//
//   · feuilles   : bruissement du vent dans les arbres proches (rafales calées
//                  sur Date.now() : le même vent chez tous) ; l'hiver, souffle
//                  plus grave dans les branches nues, les persistants bruissent
//   · trafic     : 4 voix pour les voitures qui passent le plus près (roulement
//                  des pneus + ronron grave, gauche / droite, léger Doppler,
//                  chuintement sur chaussée mouillée)
//   · roulement  : pneus et vent de sa propre vitesse (voiture, jetpack, avion)
//   · rumeur     : fond grave de la ville, plus calme la nuit et en hauteur
//   · eau        : clapot au bord des fleuves et du lac
//   · oiseaux    : de jour près des arbres (selon la saison ; corneilles
//                  l'hiver), chouette la nuit dans les bois, grillons l'été
//   · cloches    : matin, midi et soir (cycle du jeu) près d'une église
//
// PAS de bruit de pluie (retiré à la demande de Polo le 13/11/2026).
// `?noambiance` ou localStorage lyon_ambiance = '0' coupe tout.
import { getAudioGraph, audio } from './audio.js';
import { roadWetness } from './render/road.js';
import { currentSeason } from './world/seasons.js';

const NIVEAU = 1; // dosage général de l'ambiance
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// vent partagé 0..1 : rafales lentes, les mêmes chez tous
export function ventAt(now = Date.now()) {
  const t = now / 1000;
  const g = 0.5 + 0.28 * Math.sin(t / 17.3) + 0.2 * Math.sin(t / 7.1 + 1.3) + 0.14 * Math.sin(t / 3.3 + 0.6) * Math.sin(t / 23);
  return clamp(g);
}

export function createAmbiance(ctx, { controls, env, state, ville = null }) {
  let off = /[?&]noambiance/.test(location.search);
  try { if (localStorage.getItem('lyon_ambiance') === '0') off = true; } catch { /* stockage refusé */ }
  if (off) return { update() {}, stats: { off: true } };

  const saison = currentSeason();
  const montagne = !!ville;
  let G = null; // graphe créé au premier tour où l'audio tourne
  const stats = { arbres: 0, trafic: 0, eau: 0, rumeur: 0, vitesse: 0 };

  // --- arbres : grille de 16 m [nombre, dont persistants]
  let grille = null;
  const CASE = 16;
  const cle = (i, j) => (i + 4096) * 8192 + (j + 4096);
  function arbresAutour(x, z) {
    if (!grille) {
      const A = ctx.arbresSon;
      if (!A) return [0, 0];
      grille = new Map();
      for (let k = 0; k < A.length; k += 3) {
        const c = cle(Math.floor(A[k] / CASE), Math.floor(A[k + 1] / CASE));
        let e = grille.get(c);
        if (!e) grille.set(c, e = [0, 0]);
        e[0]++; if (A[k + 2]) e[1]++;
      }
    }
    const i0 = Math.floor(x / CASE), j0 = Math.floor(z / CASE);
    let n = 0, ev = 0;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const e = grille.get(cle(i0 + di, j0 + dj));
      if (!e) continue;
      const w = 1 / (1 + (di * di + dj * dj) * 0.9); // les plus proches comptent le plus
      n += e[0] * w; ev += e[1] * w;
    }
    return [n, ev];
  }

  function boucle(ac, buf, bus, { type = 'lowpass', freq = 800, q = 0.7, rate = 1 } = {}) {
    const src = ac.createBufferSource();
    src.buffer = buf; src.loop = true; src.playbackRate.value = rate;
    const f = ac.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); g.gain.value = 0;
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (pan) src.connect(f).connect(g).connect(pan).connect(bus);
    else src.connect(f).connect(g).connect(bus);
    src.start(0, Math.random() * (buf.duration - 0.1));
    return { src, f, g, pan };
  }

  function creer() {
    const { ctx: ac, master, bruit, bruitLong, echantillon } = getAudioGraph();
    if (ac.state !== 'running') return null;
    const bus = ac.createGain();
    bus.gain.value = NIVEAU;
    bus.connect(master);
    // bruit blanc de 3 s (le tampon commun d'une seconde laisse entendre sa boucle)
    const blanc = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    { const d = blanc.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const g = { ac, bus, blanc, bruit, bruitLong };
    g.feuilles = boucle(ac, blanc, bus, { type: 'bandpass', freq: 3200, q: 0.55 });
    g.feuilles2 = boucle(ac, blanc, bus, { type: 'highpass', freq: 5200, q: 0.5, rate: 0.83 }); // froissement aigu
    g.branches = boucle(ac, bruitLong, bus, { type: 'bandpass', freq: 520, q: 0.9, rate: 1.3 }); // souffle dans le bois nu
    g.rumeur = boucle(ac, bruitLong, bus, { type: 'lowpass', freq: 190, q: 0.5, rate: 0.8 });
    g.eau = boucle(ac, blanc, bus, { type: 'bandpass', freq: 620, q: 0.8, rate: 0.6 });
    g.roule = boucle(ac, blanc, bus, { type: 'lowpass', freq: 500, q: 0.6, rate: 0.7 });
    // boucles ENREGISTRÉES (CC0, public/sons) : elles remplacent le bruit filtré dès qu'elles sont chargées
    const enregistre = (couche, nom, k) => echantillon?.(nom).then((buf) => {
      if (!buf) return;
      const src = ac.createBufferSource();
      src.buffer = buf; src.loop = true; src.loopStart = 0.3; src.loopEnd = Math.max(1, buf.duration - 0.3);
      const pre = ac.createGain(); pre.gain.value = k;
      src.connect(pre).connect(couche.g);
      try { couche.src.stop(); } catch { /* déjà arrêtée */ }
      couche.src = src; couche.rec = true;
      src.start(0, 0.3 + Math.random() * 2);
    });
    enregistre(g.feuilles, 'feuilles', 6); enregistre(g.branches, 'branches', 6);
    enregistre(g.rumeur, 'ville', 4); enregistre(g.eau, 'eau', 5); enregistre(g.roule, 'roule', 6);
    g.voix = [];
    for (let i = 0; i < 4; i++) {
      const v = boucle(ac, blanc, bus, { type: 'bandpass', freq: 900, q: 0.7, rate: 0.6 + i * 0.07 });
      const osc = ac.createOscillator();
      osc.type = 'sawtooth'; osc.frequency.value = 70;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
      const og = ac.createGain(); og.gain.value = 0;
      osc.connect(lp).connect(og).connect(v.pan ?? bus);
      osc.start();
      g.voix.push({ ...v, osc, og, car: null, d: 1e9 });
    }
    return g;
  }

  // --- sons ponctuels
  function bip(f0, f1, dur, gain, pan = 0, at = 0, type = 'sine') {
    const { ac, bus } = G, t = ac.currentTime + at;
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (p) { p.pan.value = pan; o.connect(g).connect(p).connect(bus); } else o.connect(g).connect(bus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  // petit oiseau : 2 à 6 notes vives ; trois « espèces » (trille, deux tons, sifflé)
  function oiseau(vol) {
    const pan = Math.random() * 1.6 - 0.8, genre = Math.floor(Math.random() * 3);
    const base = 2400 + Math.random() * 2200;
    if (genre === 0) { // trille
      const n = 4 + Math.floor(Math.random() * 5);
      for (let i = 0; i < n; i++) bip(base * 1.15, base * 0.85, 0.045, vol, pan, i * 0.07);
    } else if (genre === 1) { // deux tons (mésange)
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) { bip(base * 1.25, base * 1.22, 0.11, vol, pan, i * 0.34); bip(base, base * 0.98, 0.13, vol, pan, i * 0.34 + 0.15); }
    } else { // sifflé qui monte puis retombe (merle)
      bip(base * 0.6, base * 0.95, 0.22, vol, pan, 0);
      bip(base * 0.95, base * 0.7, 0.18, vol, pan, 0.26);
      if (Math.random() < 0.6) bip(base * 0.8, base * 1.1, 0.14, vol * 0.8, pan, 0.52);
    }
  }
  function corneille(vol) {
    const pan = Math.random() * 1.6 - 0.8, n = 2 + Math.floor(Math.random() * 2), f = 520 + Math.random() * 90;
    for (let i = 0; i < n; i++) { bip(f, f * 0.78, 0.24, vol, pan, i * 0.42, 'sawtooth'); bip(f * 2.02, f * 1.6, 0.2, vol * 0.5, pan, i * 0.42, 'square'); }
  }
  function chouette(vol) {
    const pan = Math.random() * 1.4 - 0.7, f = 330 + Math.random() * 40;
    bip(f, f * 0.96, 0.5, vol, pan, 0);
    bip(f * 0.98, f * 0.97, 0.16, vol * 0.8, pan, 0.95);
    bip(f, f * 0.9, 0.7, vol, pan, 1.2);
  }
  function grillon(vol) {
    const pan = Math.random() * 1.6 - 0.8, f = 4100 + Math.random() * 500, n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) bip(f, f, 0.022, vol, pan, i * 0.21 + k * 0.034);
  }
  // cloche : partiels inharmoniques d'un bourdon, longue résonance
  function cloche(f0, vol, pan, at) {
    if (audio.cloche(Math.min(1, vol * 5), pan, f0 / 330, at)) return; // cloche enregistrée, accordée à la note de l'église
    const P = [[0.5, 0.6, 5.5], [1, 1, 4.2], [1.19, 0.55, 3.2], [1.5, 0.4, 2.6], [2, 0.5, 2.2], [2.51, 0.28, 1.5], [3.01, 0.18, 1.1], [4.1, 0.1, 0.7]];
    const { ac, bus } = G, t = ac.currentTime + at;
    const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (p) { p.pan.value = pan; p.connect(bus); }
    for (const [k, a, d] of P) {
      const o = ac.createOscillator(); o.frequency.value = f0 * k;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * a), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(p ?? bus);
      o.start(t); o.stop(t + d + 0.05);
    }
  }
  const EGLISES = { 'saint-jean': 196, basilique: 233, 'saint-nizier': 262, 'saint-paul': 294, 'saint-georges': 311, ainay: 277, charite: 349 };
  let clochers = null;
  function sonnerie(x, z, rx, rz) {
    if (!clochers) clochers = (ctx.pois ?? []).filter((p) => EGLISES[p.id]).map((p) => ({ x: p.x, z: p.z, f: EGLISES[p.id] }));
    let n = 0;
    for (const c of clochers) {
      const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz);
      if (d > 750) continue;
      const vol = 0.11 / (1 + (d / 140) ** 2), pan = clamp(((dx * rx + dz * rz) / (d || 1)) * 0.8, -1, 1);
      if (vol < 0.004) continue;
      const coups = 5 + (n % 2);
      for (let i = 0; i < coups; i++) cloche(c.f, vol, pan, n * 0.7 + i * 1.9 + d / 340);
      n++;
    }
  }

  // --- état
  let acc = 1, px = null, pz = 0, py = 0, vit = 0, passOK = false, dernierPassage = -99;
  let tOiseau = 3, tNuit = 12, lastPart = -1;
  const DAY_MS = 600000;

  function update(dt) {
    acc += dt;
    const p = controls.position;
    // vitesse propre, d'après le déplacement (voiture, jetpack, avion, TER…) ; un saut n'en est pas une
    if (px != null && dt > 0) {
      const v = Math.hypot(p.x - px, p.y - py, p.z - pz) / dt;
      if (v < 120) vit += (v - vit) * Math.min(1, dt * 3);
    }
    px = p.x; py = p.y; pz = p.z;
    if (acc < 1 / 12) return;
    const pas = acc; acc = 0;
    if (!G) { G = creer(); if (!G) return; }
    const { ac } = G, t = ac.currentTime;
    const yaw = controls.yaw, rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const arene = !!ctx.inHiFi, poche = !!ctx.inPocket?.(p.x, p.z);
    const dehors = !arene && !poche && !state.tournage ? 1 : 0;
    const sol = ctx.terrainHeight?.(p.x, p.z) ?? 0, haut = Math.max(0, p.y - sol - 2);
    const nuit = clamp(env.night ?? 0), jour = 1 - nuit;
    const vent = ventAt();
    const set = (prm, v, tc = 0.25) => prm.setTargetAtTime(v, t, tc);

    // FEUILLES
    const [na, ne] = dehors && !montagne ? arbresAutour(p.x, p.z) : [0, 0];
    const pres = clamp(1 - haut / 45); // on les quitte en montant
    const feuillus = saison === 'hiver' ? ne : na; // l'hiver seuls les persistants bruissent
    const kF = clamp(feuillus / 9) * pres, kB = saison === 'hiver' ? clamp((na - ne) / 9) * pres : 0;
    const sec = saison === 'automne' ? 1.35 : 1; // feuilles sèches : plus aigu
    const souffle = 0.25 + 0.75 * vent * vent;
    set(G.feuilles.g.gain, kF * souffle * 0.05, 0.6);
    set(G.feuilles.f.frequency, (2600 + vent * 1500) * sec, 0.8);
    set(G.feuilles2.g.gain, G.feuilles.rec ? 0 : kF * vent * vent * 0.022 * sec, 0.5);
    // (en montagne : le vent d'altitude, de plus en plus présent en montant)
    const kAlt = montagne && dehors ? clamp((p.y - 1100) / 2400) : 0;
    set(G.branches.g.gain, (kB * 0.045 + kAlt * 0.06) * souffle, 0.8);
    set(G.branches.f.frequency, 380 + vent * 420 - kAlt * 120, 1);
    const derive = Math.sin(Date.now() / 5300) * 0.45;
    G.feuilles.pan && set(G.feuilles.pan.pan, derive, 1);
    G.feuilles2.pan && set(G.feuilles2.pan.pan, -derive * 0.8, 1);
    G.branches.pan && set(G.branches.pan.pan, -derive, 1);
    stats.arbres = +(kF + kB).toFixed(2);

    // RUMEUR de la ville
    const kR = montagne ? 0 : dehors * (0.4 + 0.6 * jour) * (0.45 + 0.55 * clamp(1 - haut / 260));
    set(G.rumeur.g.gain, kR * 0.05, 1.2);
    set(G.rumeur.f.frequency, 170 + jour * 60 + clamp(haut / 200) * 120, 1.5);
    stats.rumeur = +kR.toFixed(2);

    // EAU : clapot
    let kE = 0;
    if (dehors && ctx.waterDistance) {
      const d = ctx.waterDistance(p.x, p.z);
      kE = clamp(1 - d / 26) * clamp(1 - haut / 30);
    }
    const clap = 0.55 + 0.45 * Math.sin(Date.now() / 730) * Math.sin(Date.now() / 1870);
    set(G.eau.g.gain, kE * clap * 0.035, 0.3);
    set(G.eau.f.frequency, 480 + clap * 380, 0.3);
    stats.eau = +kE.toFixed(2);

    // ROULEMENT et vent de sa propre vitesse
    const mouille = roadWetness?.() ?? 0;
    const auVolant = !!state.driving && !controls.vehicle?.plane && !controls.vehicle?.jet;
    const kV = auVolant ? clamp(vit / 34) : 0;
    set(G.roule.g.gain, kV * (0.05 + mouille * 0.03), 0.15);
    set(G.roule.f.frequency, 260 + kV * 900 + mouille * 1400, 0.2);
    if (!montagne) audio.wind(clamp((vit - 13) / 45) * (auVolant ? 0.55 : 0.85)); // (en montagne : glisse.js)
    stats.vitesse = +vit.toFixed(1);

    // TRAFIC : les 4 voitures qui roulent le plus près
    const cars = dehors ? ctx.trafficMoving : null;
    let nb = 0;
    if (cars) {
      for (const v of G.voix) { // la voiture suivie existe-t-elle encore à portée ?
        const c = v.car;
        if (!c) continue;
        const d = Math.hypot(c.x - p.x, c.z - p.z);
        if (!(d < 85) || c.y < -30) { v.car = null; v.d = 1e9; }
      }
      for (const c of cars) {
        if (c.x == null || c.y < -30) continue;
        const dx = c.x - p.x, dz = c.z - p.z;
        if (Math.abs(dx) > 70 || Math.abs(dz) > 70) continue;
        if (G.voix.some((v) => v.car === c)) continue;
        const d = Math.hypot(dx, dz);
        let pire = null;
        for (const v of G.voix) if (!v.car) { pire = v; break; } else if (!pire || v.d > pire.d) pire = v;
        if (!pire.car || d < pire.d - 8) { pire.car = c; pire.d = d; pire.px = c.x; pire.pz = c.z; pire.sp = 0; }
      }
    }
    for (const v of G.voix) {
      const c = cars ? v.car : null;
      if (!c) { set(v.g.gain, 0, 0.2); set(v.og.gain, 0, 0.2); continue; }
      if (passOK) { set(v.g.gain, 0, 0.2); set(v.og.gain, 0, 0.2); }
      const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz) || 1;
      // vitesse réelle de la voiture et rapprochement (Doppler)
      const cvx = (c.x - v.px) / pas, cvz = (c.z - v.pz) / pas;
      v.px = c.x; v.pz = c.z;
      const sp = Math.min(25, Math.hypot(cvx, cvz));
      v.sp += (sp - v.sp) * 0.3;
      const vr = clamp((v.d - d) / pas / 340, -0.07, 0.07); // > 0 : elle approche
      v.d = d;
      const k = clamp(v.sp / 12), att = 1 / (1 + (d / 11) ** 2) * clamp(1 - haut / 60);
      // PASSAGE ENREGISTRÉ : lancé quand la voiture arrive (une fois par voiture, 1,2 s entre deux)
      if (vr > 0.004 && d < 48 && v.sp > 3.5 && t - (c.__son ?? -99) > 9 && t - dernierPassage > 1.2 && haut < 60) {
        const cote = clamp(((dx * rx + dz * rz) / d) * 1.2, -1, 1);
        if (audio.passage(clamp(0.2 + v.sp / 22) * 0.55 * clamp(1 - haut / 60) / (1 + (Math.abs(dx * -rz + dz * rx) / 30) ** 2), cote, mouille > 0.45)) {
          c.__son = t; dernierPassage = t; passOK = true;
        }
      }
      if (passOK) continue;
      const dop = 1 + vr;
      set(v.g.gain, att * k * (0.11 + mouille * 0.07), 0.12);
      set(v.f.frequency, (650 + k * 700 + mouille * 1500) * dop, 0.12);
      set(v.og.gain, att * (0.25 + 0.75 * k) * 0.06, 0.12);
      set(v.osc.frequency, (52 + v.sp * 3.4) * dop, 0.15);
      v.pan && set(v.pan.pan, clamp(((dx * rx + dz * rz) / d) * 0.9, -1, 1), 0.1);
      nb++;
    }
    stats.trafic = nb;

    // OISEAUX, chouette, grillons
    if (dehors && !montagne) {
      const calme = 1 - clamp((env.storm ?? 0) * 1.5) ;
      const arb = clamp(na / 7) * pres * calme;
      tOiseau -= pas;
      if (tOiseau <= 0) {
        const cad = { printemps: 1.6, ete: 2.6, automne: 4.5, hiver: 8 }[saison] ?? 3;
        tOiseau = cad * (0.5 + Math.random() * 1.4) / Math.max(0.25, arb);
        if (arb > 0.12 && jour > 0.55) {
          if (saison === 'hiver' && Math.random() < 0.45) corneille(0.02 * arb);
          else oiseau((0.012 + Math.random() * 0.012) * (0.5 + 0.5 * arb));
        }
      }
      tNuit -= pas;
      if (tNuit <= 0) {
        tNuit = 9 + Math.random() * 16;
        if (nuit > 0.7 && arb > 0.2) {
          const bois = ctx.foretAt?.(p.x, p.z) ?? 0;
          if (bois > 0.35 && Math.random() < 0.6) chouette(0.03);
          else if (saison === 'ete') { tNuit = 1.5 + Math.random() * 2.5; grillon(0.008 * arb); }
        }
      }
    }

    // CLOCHES : matin, midi et soir du cycle (les mêmes instants chez tous)
    if (!montagne) {
      const raw = (Date.now() % DAY_MS) / DAY_MS;
      const part = raw < 0.03 ? 0 : raw < 0.4 ? 1 : raw < 0.77 ? 2 : 3; // aube | midi (0,4) | soir (0,77)
      if (lastPart >= 0 && part !== lastPart && part !== 1 && dehors && globalThis.__forcePhase == null) sonnerie(p.x, p.z, rx, rz);
      lastPart = part;
    }
  }
  return { update, stats, regrille() { grille = null; }, test: { oiseau: () => G && oiseau(0.03), cloche: () => G && cloche(196, 0.1, 0, 0), corneille: () => G && corneille(0.03), chouette: () => G && chouette(0.03) } };
}
