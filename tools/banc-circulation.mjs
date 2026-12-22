#!/usr/bin/env node
// BANC DE LA CIRCULATION (22/12/2026) : le vrai trafic (world/traffic.js) sur la vraie
// carte, sans navigateur ni rendu, en accéléré. Compare deux versions à chiffres égaux :
//   node tools/banc-circulation.mjs [--src=/chemin/du/depot] [--duree=120] [--palier=moyen]
// Relevé : voitures qui se traversent, face-à-face, blocages, vitesse et densité par
// largeur de rue, feux rouges grillés, et un conducteur qui file sur un parcours fixe
// (30 et 70 km/h) sans jamais s'écarter : combien d'accrochages, combien d'apparitions
// devant lui à moins de 3 s.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const ICI = resolve(import.meta.dirname, '..'), SRC = resolve(arg.src ?? ICI), DUREE = +(arg.duree ?? 120);
const imp = (p) => import(pathToFileURL(`${SRC}/${p}`).href);
const muet = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : muet()), set: () => true, apply: () => muet() });
globalThis.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false }), location: { search: '' } };
globalThis.document ??= { createElement: () => ({ getContext: () => muet(), style: {}, width: 1, height: 1 }), addEventListener() {} };
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.location ??= { search: '' };
// horloge du monde simulée : les feux sont calés sur Date.now()
let horloge = 1797900000000; Date.now = () => horloge;
const THREE = await import('three');
const { detail } = await imp('client/src/render/detail.js'); detail.level = arg.palier ?? 'moyen';
const { rescaleOsm } = await imp('shared/osmScale.js');
const { setMapScale } = await imp('client/src/world/mapScale.js');
const { fitRoadsToFacades } = await imp('client/src/world/roadfit.js');
const { laneLayout } = await imp('client/src/world/lanes.js');
const { buildTraffic } = await imp('client/src/world/traffic.js');
const { buildCarrefours } = await imp('client/src/world/carrefours.js');
const { carSpec } = await imp('client/src/world/carModels.js');
const data = JSON.parse(readFileSync(`${ICI}/client/public/lyon-osm.json`));
rescaleOsm(data, 1, 1); setMapScale(1, 1);
data.roads = data.roads.filter((r) => !r.t);
fitRoadsToFacades(data);
const cols = []; cols.nearby = () => []; cols.remove = () => {};
let joueur = { x: 0, y: 0, z: 0 }, auto = null, ecrases = 0, chocs = 0;
const ctx = { scene: new THREE.Scene(), colliders: cols, updatables: [], interactables: [], pois: [], abortRides: [], terrainHeight: () => 0, worldBound: 3400,
  playerPos: () => joueur, isDriving: () => !!auto, drivenCar: () => auto, bumpVehicle: () => { chocs++; }, onRunOver: () => { ecrases++; } };
buildTraffic(ctx, data.water, 3300, data.roads);
if (!ctx.feux) buildCarrefours(ctx, data);
const cars = ctx.trafficMoving, segs = ctx.trafficNet.segs;
const maj = ctx.updatables.find((f) => String(f).includes('runOverCd')), DT = 1 / 30;
const classe = (sg) => { const l = laneLayout(data.roads[sg.ri - 1], sg.ri), f = l.hi - l.lo; return f < (sg.oneway ? 3.8 : 5) ? 'ruelle' : sg.w >= 7 && f >= 6 ? 'axe' : 'moyenne'; };
for (const s of segs) s.__c = classe(s);
const boite = (c) => { const S = carSpec(c.type ?? 'berline'); return [c.x, c.z, -Math.sin(c.ry), -Math.cos(c.ry), S.L / 2 - 0.1, S.W / 2 - 0.08]; };
const touche = (A, B) => { // boîtes tournées (axes séparateurs)
  const dx = B[0] - A[0], dz = B[1] - A[1]; if (dx * dx + dz * dz > 36) return false;
  for (const [ux, uz] of [[A[2], A[3]], [-A[3], A[2]], [B[2], B[3]], [-B[3], B[2]]]) {
    const r = (P) => P[4] * Math.abs(P[2] * ux + P[3] * uz) + P[5] * Math.abs(-P[3] * ux + P[2] * uz);
    if (Math.abs(dx * ux + dz * uz) > r(A) + r(B)) return false;
  }
  return true;
};
const LIEUX = { "presqu'île": [30, -560], 'vieux lyon': [-385, -480], quai: [560, -300], 'croix-rousse': [250, -1750], guillotière: [1100, 350] };
const somme = { paires: new Set(), chev: 0, face: 0, tv: 0, bloque: 0, vit: {}, nb: {}, visibles: 0, images: 0, grilles: 0, passages: 0 };
const etat = new Map(), dbg = {}, motifs = {}; let vivants = 0;
function mesurer(vues) {
  const V = cars.filter((c) => c.seg && Math.hypot(c.x - joueur.x, c.z - joueur.z) < 130), B = V.map(boite);
  somme.tv += V.length * DT; somme.visibles += V.length; somme.images++; vivants += cars.filter((c) => c.seg).length;
  for (let i = 0; i < V.length; i++) {
    const c = V[i], k = c.seg.__c; somme.vit[k] = (somme.vit[k] ?? 0) + c.speed * DT; somme.nb[k] = (somme.nb[k] ?? 0) + DT;
    for (let j = i + 1; j < V.length; j++) if (touche(B[i], B[j])) {
      somme.chev += DT; if (arg.debug) { const q = `${vues}|${c.i}|${V[j].i}`; dbg[q] ??= { n: 0, a: [c.seg.ri, c.seg.__c, +c.t.toFixed(1), +c.seg.len.toFixed(1), +c.speed.toFixed(1), c.motif, c.attente], b: [V[j].seg.ri, V[j].seg.__c, +V[j].t.toFixed(1), +V[j].speed.toFixed(1), V[j].motif, V[j].attente], cos: B[i][2] * B[j][2] + B[i][3] * B[j][3] }; dbg[q].n += DT; } const id = `${vues}|${c.i}|${V[j].i}`; if (!somme.paires.has(id)) { somme.paires.add(id); if (B[i][2] * B[j][2] + B[i][3] * B[j][3] < -0.7) somme.face++; }
    }
    const e = etat.get(c) ?? { arret: 0 }; e.arret = c.speed < 0.3 ? e.arret + DT : 0; if (e.arret > 45) { somme.bloque++; e.arret = -1e9; }
    if (e.seg && e.seg !== c.seg) { const f = ctx.trafficNet.feuDe?.(e.seg, ctx.noeudsFeux); if (f) { somme.passages++; if (f === 'rouge' && ctx.trafficNet.feuDe(e.seg, ctx.noeudsFeux) && (Date.now() / 40000 + e.seg.feu) % 1 > 0.575) somme.grilles++; /* (rouge depuis plus de 4 s) */ } }
    if (c.speed < 0.3) motifs[c.motif] = (motifs[c.motif] ?? 0) + DT;
    e.seg = c.seg; etat.set(c, e);
  }
}
const oublier = () => { for (const c of cars) { c.seg = null; c.wait = 0; } etat.clear(); };
const t0 = performance.now(); let nb = 0;
for (const [nom, [x, z]] of Object.entries(LIEUX)) { oublier(); joueur = { x, y: 0, z }; for (let t = 0; t < DUREE; t += DT) { horloge += DT * 1000; maj(DT); nb++; if (t > 15) mesurer(nom); } }
const msImage = (performance.now() - t0) / nb;
const densite = {}; // voitures pour 1 km de voie dans le rayon, par classe
for (const [x, z] of Object.values(LIEUX)) for (const s of segs) if (Math.hypot((s.a[0] + s.b[0]) / 2 - x, (s.a[1] + s.b[1]) / 2 - z) < 130) densite[s.__c] = (densite[s.__c] ?? 0) + s.len / 1000;
const r = { palier: detail.level, 'voitures visibles (moyenne)': +(somme.visibles / somme.images).toFixed(1),
  'collisions entre voitures / min': +(somme.paires.size / (somme.images * DT / 60)).toFixed(1), 'dont face à face / min': +(somme.face / (somme.images * DT / 60)).toFixed(1),
  '% du temps dans une autre': +(100 * 2 * somme.chev / somme.tv).toFixed(1), 'arrêts de plus de 45 s': somme.bloque, 'feux rouges grillés': `${somme.grilles} / ${somme.passages}`,
  'km/h': Object.fromEntries(Object.entries(somme.vit).map(([k, v]) => [k, +(v / somme.nb[k] * 3.6).toFixed(0)])),
  'voitures / km de voie': Object.fromEntries(Object.entries(somme.nb).map(([k, v]) => [k, +(v / (somme.images * DT) * Object.keys(LIEUX).length / densite[k]).toFixed(1)])), 'ms / image': +msImage.toFixed(3) };
// --- PIÉTON planté au milieu d'une voie : combien d'écrasements en 2 min
{ oublier(); auto = null; ecrases = 0; const s = segs.filter((q) => q.__c === 'axe' && q.len > 40).sort((a, b) => Math.hypot(...a.a) - Math.hypot(...b.a))[3]; const m = s.len / 2; joueur = { x: s.a[0] + s.ux * m - s.uz * s.lane, y: 0, z: s.a[1] + s.uz * m + s.ux * s.lane }; for (let t = 0; t < DUREE; t += DT) { horloge += DT * 1000; maj(DT); } r['piéton immobile écrasé / min'] = +(ecrases / (DUREE / 60)).toFixed(1); }
// --- CONDUCTEUR sur un parcours fixe : de proche en proche tout droit sur les axes
const suiv = new Map(); for (const s of segs) { if (!suiv.has(s.ka)) suiv.set(s.ka, []); suiv.get(s.ka).push(s); }
for (const kmh of [30, 70]) {
  oublier(); const v = kmh / 3.6; let acc = 0, app = 0, temps = 0, dist = 0; const dedans = new Set(), connues = new Set();
  for (const [, [x0, z0]] of Object.entries(LIEUX)) {
    let sg = segs.filter((q) => q.__c !== 'ruelle' && q.len > 20).sort((a, b) => Math.hypot(a.a[0] - x0, a.a[1] - z0) - Math.hypot(b.a[0] - x0, b.a[1] - z0))[0], d = 0; const vus = new Map(); oublier(); connues.clear(); dedans.clear();
    for (let t = 0; t < DUREE / 2; t += DT) {
      horloge += DT * 1000; d += v * DT; dist += v * DT; temps += DT;
      while (d > sg.len) { d -= sg.len; vus.set(sg, (vus.get(sg) ?? 0) + 1); const o = (suiv.get(sg.kb) ?? []).filter((q) => q.kb !== sg.ka); if (!o.length) { sg = segs[(segs.indexOf(sg) + 997) % segs.length]; d = 0; break; } o.sort((a, b) => (vus.get(a) ?? 0) - (vus.get(b) ?? 0) || (b.ux * sg.ux + b.uz * sg.uz) - (a.ux * sg.ux + a.uz * sg.uz)); sg = o[0]; }
      joueur = { x: sg.a[0] + sg.ux * d - sg.uz * sg.lane, y: 0, z: sg.a[1] + sg.uz * d + sg.ux * sg.lane };
      const cap = Math.atan2(sg.ux, sg.uz) + Math.PI; auto = { x: joueur.x, z: joueur.z, heading: cap, vx: sg.ux * v, vz: sg.uz * v, hl: 2.1, hw: 0.9 };
      maj(DT); const M = [joueur.x, joueur.z, sg.ux, sg.uz, 2.1, 0.85];
      for (const c of cars) { if (!c.seg) { connues.delete(c); continue; } const dx = c.x - joueur.x, dz = c.z - joueur.z, dd = Math.hypot(dx, dz);
        if (!connues.has(c) || Math.hypot(c.x - c.__x, c.z - c.__z) > 25) { connues.add(c); if (t > 1 && dd < Math.max(25, 3 * v) && dx * sg.ux + dz * sg.uz > 0.5 * dd) app++; } c.__x = c.x; c.__z = c.z;
        if (touche(M, boite(c))) { if (!dedans.has(c)) { dedans.add(c); acc++; } } else dedans.delete(c); }
    }
  }
  r[`conducteur à ${kmh} km/h`] = { 'accrochages / min': +(acc / (temps / 60)).toFixed(1), 'apparitions à moins de 3 s / min': +(app / (temps / 60)).toFixed(1) };
}
r['à l’arrêt (% du temps, par motif)'] = Object.fromEntries(Object.entries(motifs).map(([k, v]) => [k, +(100 * v / somme.tv).toFixed(1)])); r.vivantes = +(vivants / somme.images).toFixed(1);
console.log(JSON.stringify(r, null, 1)); if (arg.debug) console.log(dbg);
