// LES BÊTES (28/12/2026, demande de Polo : vaches, cochons, moutons, chats, chiens, sangliers, chamois, biches…) :
// corps SCULPTÉS (render/sculpt.js), un patron de quadrupède réglé par espèce (`PATRONS`, en mètres, avant en −z),
// aucun fichier. Chaque sommet porte ses poids d'animation (haut et bas de patte, cou, tête, queue) : la marche, le
// galop, brouter, se coucher et s'asseoir se jouent dans le vertex shader (rendu.js). Module sans DOM : il tourne
// dans animaux.worker.js. Une espèce de plus = une entrée ici et une dans regles.js.
import * as THREE from 'three';
import { sculpt, withDetails } from '../../render/sculpt.js';

// teintes (rang = `slot` du volume le plus proche) : robe, dessous, extrémités, truffe / sabot, corne, tache
const ROBE = 0, CLAIR = 1, SOMBRE = 2, NOIR = 3, CORNE = 4, TACHE = 5, OEIL = 6;

// h : garrot ; l : poitrail → croupe ; e, p : demi-épaisseur et demi-profondeur du tronc ; cou : [longueur, élévation en rad] ;
// tete : [longueur, demi-hauteur] ; mus : [longueur, rayon] du museau ; pat : rayon du canon ; q : [longueur, rayon, chute]
export const PATRONS = {
  vache: { h: 1.42, l: 1.78, e: 0.38, p: 0.42, cou: [0.58, 0.24], coue: 0.22, tete: [0.34, 0.165], mus: [0.26, 0.105], pat: 0.052, cuisse: 0.18, q: [0.85, 0.028, 1.5], or: [0.17, 0.05, 0.1], cornes: 'vache', pis: true, hanche: 0.05, cell: [0.034, 0.066],
    c: { [ROBE]: 0x9a6a46, [CLAIR]: 0xb8977a, [SOMBRE]: 0x5a3a26, [NOIR]: 0x1f1916, [CORNE]: 0xd8ccb0, [TACHE]: 0xe9ded0 } },
  charolaise: { base: 'vache', e: 0.4, cuisse: 0.2, c: { [ROBE]: 0xe6dac2, [CLAIR]: 0xefe6d4, [SOMBRE]: 0xd6c6a8, [NOIR]: 0xa98a76, [CORNE]: 0xe4dac2, [TACHE]: 0xefe6d4 } },
  mouton: { h: 0.72, l: 1.0, e: 0.27, p: 0.27, cou: [0.26, 0.45], coue: 0.13, tete: [0.17, 0.085], mus: [0.13, 0.05], pat: 0.028, cuisse: 0.1, q: [0.16, 0.04, 1.4], or: [0.12, 0.03, -0.25], laine: true, cell: [0.022, 0.044],
    c: { [ROBE]: 0xe2d8c4, [CLAIR]: 0xd8ccb4, [SOMBRE]: 0x3a3029, [NOIR]: 0x211b18, [CORNE]: 0xc9b896, [TACHE]: 0xe2d8c4 } },
  cochon: { h: 0.74, l: 1.24, e: 0.27, p: 0.29, cou: [0.2, 0.02], coue: 0.2, tete: [0.26, 0.15], mus: [0.17, 0.068], pat: 0.045, cuisse: 0.13, q: [0.16, 0.012, 0.2], or: [0.14, 0.075, 0.25], groin: true, cell: [0.025, 0.05],
    c: { [ROBE]: 0xd8ac9c, [CLAIR]: 0xe8b8a6, [SOMBRE]: 0xcf9484, [NOIR]: 0xb8756a, [CORNE]: 0xefe6d4, [TACHE]: 0x4a3c38 } },
  sanglier: { h: 0.82, l: 1.16, e: 0.23, p: 0.28, cou: [0.24, -0.12], coue: 0.21, tete: [0.32, 0.15], mus: [0.24, 0.055], pat: 0.034, cuisse: 0.12, q: [0.22, 0.013, 1.2], or: [0.11, 0.045, 0.75], groin: true, garrot: 0.09, criniere: 0.05, defenses: true, cell: [0.025, 0.05],
    c: { [ROBE]: 0x4a3c30, [CLAIR]: 0x5f5142, [SOMBRE]: 0x241d18, [NOIR]: 0x2e2623, [CORNE]: 0xe8dfca, [TACHE]: 0x2a221c } },
  biche: { h: 1.12, l: 1.24, e: 0.2, p: 0.23, cou: [0.56, 0.95], coue: 0.105, tete: [0.2, 0.082], mus: [0.18, 0.045], pat: 0.026, cuisse: 0.13, q: [0.13, 0.028, 1.3], or: [0.19, 0.055, 0.35], cell: [0.021, 0.043],
    c: { [ROBE]: 0x836049, [CLAIR]: 0xae9074, [SOMBRE]: 0x5e4130, [NOIR]: 0x1c1613, [CORNE]: 0x7a6248, [TACHE]: 0xd9bd96 } },
  cerf: { base: 'biche', h: 1.24, l: 1.36, e: 0.23, p: 0.26, cou: [0.58, 0.9], coue: 0.15, cornes: 'bois', c: { [ROBE]: 0x6a4c39, [CLAIR]: 0x8c6c54, [SOMBRE]: 0x432c1f, [NOIR]: 0x1c1613, [CORNE]: 0x8a7052, [TACHE]: 0xcfae84 } },
  chevreuil: { h: 0.72, l: 0.82, e: 0.135, p: 0.155, cou: [0.36, 1.0], coue: 0.068, tete: [0.14, 0.058], mus: [0.12, 0.032], pat: 0.017, cuisse: 0.085, q: [0.04, 0.02, 1.2], or: [0.14, 0.04, 0.6], cell: [0.0145, 0.03],
    c: { [ROBE]: 0x7d6650, [CLAIR]: 0xa08a70, [SOMBRE]: 0x5a4a3c, [NOIR]: 0x181412, [CORNE]: 0x6e5a44, [TACHE]: 0xf0ebe0 } },
  chamois: { h: 0.8, l: 0.98, e: 0.18, p: 0.2, cou: [0.36, 0.95], coue: 0.1, tete: [0.16, 0.07], mus: [0.13, 0.04], pat: 0.027, cuisse: 0.11, q: [0.08, 0.02, 1.3], or: [0.12, 0.03, 0.7], cornes: 'chamois', masque: true, cell: [0.018, 0.036],
    c: { [ROBE]: 0x4a3a2f, [CLAIR]: 0x8c7458, [SOMBRE]: 0x1d1613, [NOIR]: 0x14100e, [CORNE]: 0x17130f, [TACHE]: 0xe2d4ba } },
  bouquetin: { h: 0.9, l: 1.2, e: 0.24, p: 0.25, cou: [0.32, 0.75], coue: 0.14, tete: [0.18, 0.085], mus: [0.14, 0.05], pat: 0.036, cuisse: 0.13, q: [0.12, 0.022, 0.9], or: [0.11, 0.032, 0.3], cornes: 'bouquetin', barbiche: true, cell: [0.022, 0.044],
    c: { [ROBE]: 0x6f5b48, [CLAIR]: 0x9a866c, [SOMBRE]: 0x33291f, [NOIR]: 0x1a1512, [CORNE]: 0x4a4034, [TACHE]: 0xa8957a } },
  chevre: { h: 0.74, l: 0.98, e: 0.19, p: 0.21, cou: [0.32, 0.85], coue: 0.095, tete: [0.16, 0.068], mus: [0.13, 0.042], pat: 0.026, cuisse: 0.1, q: [0.12, 0.02, -0.7], or: [0.15, 0.036, -0.1], cornes: 'chevre', barbiche: true, cell: [0.018, 0.036],
    c: { [ROBE]: 0x8a5e3c, [CLAIR]: 0xb39070, [SOMBRE]: 0x3a2a20, [NOIR]: 0x1c1613, [CORNE]: 0x8a7a64, [TACHE]: 0xe9e2d4 } },
  renard: { h: 0.38, l: 0.56, e: 0.085, p: 0.095, cou: [0.13, 0.55], coue: 0.055, tete: [0.1, 0.052], mus: [0.09, 0.02], pat: 0.013, cuisse: 0.05, q: [0.4, 0.05, 0.75], or: [0.08, 0.032, 1.25], pointu: true, bout: true, cell: [0.0105, 0.021],
    c: { [ROBE]: 0xa8683c, [CLAIR]: 0xece2d2, [SOMBRE]: 0x241b17, [NOIR]: 0x15110f, [CORNE]: 0, [TACHE]: 0xf0e9dd } },
  marmotte: { h: 0.2, l: 0.42, e: 0.1, p: 0.1, cou: [0.07, 0.35], coue: 0.07, tete: [0.08, 0.052], mus: [0.045, 0.026], pat: 0.018, cuisse: 0.05, q: [0.16, 0.026, 0.4], or: [0.028, 0.02, 0.9], cell: [0.0095, 0.019],
    c: { [ROBE]: 0x8a6a48, [CLAIR]: 0xb08a5c, [SOMBRE]: 0x3a2e24, [NOIR]: 0x15110f, [CORNE]: 0, [TACHE]: 0xc9b08a } },
  chat: { h: 0.25, l: 0.36, e: 0.058, p: 0.064, cou: [0.075, 0.6], coue: 0.043, tete: [0.06, 0.05], mus: [0.012, 0.02], pat: 0.0125, cuisse: 0.036, q: [0.27, 0.014, -0.5], or: [0.044, 0.021, 1.22], pointu: true, cell: [0.0078, 0.0156],
    c: { [ROBE]: 0xb8b0a6, [CLAIR]: 0xe6e0d8, [SOMBRE]: 0x9a9288, [NOIR]: 0x5a4442, [CORNE]: 0, [TACHE]: 0xf2eee8 } },
  chien: { h: 0.56, l: 0.7, e: 0.115, p: 0.135, cou: [0.2, 0.75], coue: 0.078, tete: [0.13, 0.068], mus: [0.12, 0.038], pat: 0.022, cuisse: 0.075, q: [0.34, 0.024, -0.35], or: [0.1, 0.042, -0.7], cell: [0.0145, 0.029],
    c: { [ROBE]: 0xb9b2a8, [CLAIR]: 0xd6cfc4, [SOMBRE]: 0x9d958a, [NOIR]: 0x1a1512, [CORNE]: 0, [TACHE]: 0xf0ece4 } },
  teckel: { base: 'chien', h: 0.27, l: 0.6, e: 0.085, p: 0.09, cou: [0.13, 0.7], coue: 0.056, tete: [0.1, 0.048], mus: [0.1, 0.026], pat: 0.019, cuisse: 0.046, q: [0.24, 0.015, -0.2], or: [0.095, 0.036, -1.0], cell: [0.011, 0.022] },
  bouledogue: { base: 'chien', h: 0.32, l: 0.4, e: 0.105, p: 0.105, cou: [0.1, 0.65], coue: 0.076, tete: [0.09, 0.074], mus: [0.035, 0.05], pat: 0.024, cuisse: 0.055, q: [0.03, 0.02, 0.4], or: [0.06, 0.028, 1.2], pointu: true, cell: [0.011, 0.022] },
};
export const patronDe = (nom) => { const p = PATRONS[nom]; return p.base ? { ...patronDe(p.base), ...p, c: { ...patronDe(p.base).c, ...p.c } } : p; };

/** repères de l'animation, en mètres : hanche, genou, z des pattes avant / arrière, base du cou, nuque, base de la queue */
export function reperes(nom) {
  const P = patronDe(nom), yT = P.h - P.p * 1.02, zA = -P.l * 0.33, zR = P.l * 0.35, hanche = yT - P.p * 0.1;
  const cy = yT + P.p * 0.32, cz = -P.l * 0.42, ny = cy + Math.sin(P.cou[1]) * P.cou[0], nz = cz - Math.cos(P.cou[1]) * P.cou[0];
  return { h: P.h, l: P.l, e: P.e, p: P.p, yT, zA, zR, hanche, genou: hanche * 0.5, cou: [cy, cz], nuque: [ny, nz], queue: [yT + P.p * 0.55, P.l * 0.5], mus: P.tete[0] + P.mus[0] };
}

function volumes(P, R) {
  const V = [], { yT, zA, zR, hanche: H } = R, [cy, cz] = R.cou, [ny, nz] = R.nuque, k = P.p * 0.55, x = P.e * 0.56;
  const dos = P.laine ? 0.03 : 0;
  // tronc : poitrine, ventre, croupe, garrot
  V.push({ t: 'ell', c: [0, yT + dos, -P.l * 0.24], r: [P.e * 0.92, P.p * 1.02, P.l * 0.3], slot: ROBE, k }, { t: 'ell', c: [0, yT - P.p * 0.04 + dos, P.l * 0.04], r: [P.e, P.p * 0.98, P.l * 0.36], slot: ROBE, k },
    { t: 'ell', c: [0, yT + P.p * 0.08 + dos, P.l * 0.32], r: [P.e * 0.9, P.p * 0.9, P.l * 0.2], slot: ROBE, k }, { t: 'ell', c: [0, yT - P.p * 0.42, 0.02], r: [P.e * 0.7, P.p * 0.6, P.l * 0.32], slot: P.laine ? ROBE : CLAIR, k });
  if (P.garrot) V.push({ t: 'ell', c: [0, yT + P.p * 0.62, -P.l * 0.24], r: [P.e * 0.55, P.garrot + P.p * 0.45, P.l * 0.22], slot: ROBE, k });
  if (P.criniere) V.push({ t: 'cone', a: [0, yT + P.p + P.garrot, -P.l * 0.32], b: [0, yT + P.p * 0.9, P.l * 0.1], r1: P.criniere, r2: P.criniere * 0.5, slot: TACHE, k: k * 0.4 });
  if (P.hanche) for (const s of [-1, 1]) V.push({ t: 'sphere', c: [s * P.e * 0.62, yT + P.p * 0.62, P.l * 0.3], r: P.p * 0.24, slot: ROBE, k: k * 0.8 });
  // cou (il s'élargit vers le poitrail), tête, museau
  V.push({ t: 'cone', a: [0, cy - P.p * 0.12, cz + P.l * 0.1], b: [0, ny, nz], r1: P.coue * 1.35, r2: P.coue * 0.72, slot: ROBE, k: k * 0.8 });
  const [tl, th] = P.tete, [ml, mr] = P.mus, i = 0.52, ux = -Math.cos(i), uy = -Math.sin(i), tz = nz + ux * tl * 0.42, ty = ny + uy * tl * 0.42 + th * 0.12;
  V.push({ t: 'ell', c: [0, ty, tz], r: [th * 0.82, th, tl * 0.62], rot: [-i, 0, 0], slot: P.laine ? SOMBRE : P.masque ? TACHE : ROBE, k: th * 0.5 });
  const mz = tz + ux * tl * 0.35, my = ty + uy * tl * 0.35, ez = mz + ux * ml, ey = my + uy * ml;
  V.push({ t: 'cone', a: [0, my, mz], b: [0, ey, ez], r1: th * 0.66, r2: mr, slot: P.laine ? SOMBRE : P.masque ? TACHE : P.groin ? ROBE : CLAIR, k: th * 0.35 });
  if (P.masque) for (const s of [-1, 1]) V.push({ t: 'cone', a: [s * th * 0.62, ty + th * 0.3, tz + tl * 0.25], b: [s * mr * 0.75, ey + mr * 0.4, ez + ml * 0.25], r1: th * 0.24, r2: mr * 0.45, slot: SOMBRE, k: th * 0.12 });
  V.push(P.groin ? { t: 'cone', a: [0, ey, ez], b: [0, ey + uy * mr * 0.3, ez - mr * 0.45], r1: mr * 1.02, r2: mr * 0.98, slot: NOIR, k: mr * 0.2 } : { t: 'sphere', c: [0, ey + mr * 0.32, ez - mr * 0.52], r: mr * 0.62, slot: NOIR, k: mr * 0.5 });
  if (P.barbiche) V.push({ t: 'cone', a: [0, ey - mr * 0.6, ez + ml * 0.4], b: [0, ey - mr * 2.6, ez + ml * 0.55], r1: mr * 0.5, r2: mr * 0.15, slot: SOMBRE, k: 0.01 });
  // pattes : épaule ou cuisse, canon, sabot
  for (const s of [-1, 1]) for (const a of [1, 0]) {
    const z = a ? zA : zR, g = R.genou, r = P.pat, haut = P.laine ? ROBE : ROBE, bas = P.laine || P.pat < 0.02 || P.masque || P.garrot || P.bout ? SOMBRE : ROBE, zg = z + (a ? 0 : P.l * 0.035);
    if (a) V.push({ t: 'cone', a: [s * x * 0.95, yT, z], b: [s * x, g, z], r1: P.cuisse * 0.86, r2: r * 1.35, slot: haut, k: k * 0.5 });
    else V.push({ t: 'cone', a: [s * x * 0.9, yT + P.p * 0.05, z - P.l * 0.03], b: [s * x, g + H * 0.03, zg + P.l * 0.02], r1: P.cuisse * 1.15, r2: r * 1.4, slot: haut, k: k * 0.5 });
    V.push({ t: 'cone', a: [s * x, g + H * 0.02, a ? z : zg + P.l * 0.02], b: [s * x, r * 1.1, z], r1: r * 1.32, r2: r * 0.92, slot: bas, k: r * 0.6 }, { t: 'ell', c: [s * x, r * 0.72, z - r * 0.35], r: [r * 1.12, r * 0.8, r * 1.45], slot: P.bout || P.pat < 0.0125 ? SOMBRE : NOIR, k: r * 0.4 });
  }
  // queue
  const [qy, qz] = R.queue, [ql, qr, qc] = P.q, bz = qz + Math.cos(qc) * ql + 0.01, by = qy - Math.sin(qc) * ql;
  if (P.bout) V.push({ t: 'ell', c: [0, (qy + by) / 2, (qz + bz) / 2], r: [qr, qr, ql * 0.55], rot: [qc, 0, 0], slot: ROBE, k: 0.02 }, { t: 'sphere', c: [0, by, bz], r: qr * 0.72, slot: TACHE, k: 0.03 });
  else { V.push({ t: 'cone', a: [0, qy, qz - qr], b: [0, by, bz], r1: qr * 1.15, r2: qr * 0.75, slot: ROBE, k: qr * 1.5 }); if (P.pis) V.push({ t: 'ell', c: [0, by - 0.05, bz], r: [0.045, 0.12, 0.045], slot: SOMBRE, k: 0.03 }); }
  if (P.pis) V.push({ t: 'ell', c: [0, yT - P.p * 0.98, P.l * 0.22], r: [0.15, 0.12, 0.19], slot: P.c[NOIR] === 0x1f1916 ? TACHE : CLAIR, k: 0.08 });
  return V;
}

// oreilles, yeux, cornes : petites pièces ajoutées au même maillage
function details(P, R) {
  const D = [], [ny, nz] = R.nuque, [tl, th] = P.tete, i = 0.52, tz = nz - Math.cos(i) * tl * 0.42, ty = ny - Math.sin(i) * tl * 0.42 + th * 0.12, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const poser = (g, slot, p, r, s = [1, 1, 1]) => D.push({ geometry: g, slot, matrix: m.clone().compose(new THREE.Vector3(...p), q.setFromEuler(e.set(...r)).clone(), new THREE.Vector3(...s)) });
  const [ol, oe, oa] = P.or, or = new THREE.SphereGeometry(1, 7, 5), oeil = new THREE.SphereGeometry(1, 7, 5);
  for (const s of [-1, 1]) {
    const cx = s * (th * 0.62 + Math.cos(oa) * ol * 0.42), cy = ty + th * 0.55 + Math.sin(oa) * ol * 0.42;
    if (P.pointu) { // oreille dressée : cône aplati, creux clair devant
      const c = new THREE.ConeGeometry(1, 2, 8, 2), by = ty + th * 0.72, bx = s * th * 0.56;
      poser(c, P.bout ? SOMBRE : ROBE, [bx + s * ol * 0.1, by + ol * 0.42, tz + tl * 0.2], [0.12, 0, -s * 0.24], [oe, ol * 0.5, oe * 0.42]); poser(c, CLAIR, [bx + s * ol * 0.09, by + ol * 0.36, tz + tl * 0.2 - oe * 0.17], [0.12, 0, -s * 0.24], [oe * 0.66, ol * 0.38, oe * 0.34]);
      const r = th * 0.17; poser(oeil, OEIL, [s * th * 0.5, ty + th * 0.2, tz - tl * 0.36], [0, 0, 0], [r, r, r * 0.8]); continue;
    }
    poser(or, P.bout ? SOMBRE : P.laine ? SOMBRE : ROBE, [cx, cy, tz + tl * 0.34], [0, s * 0.35, s * oa], [ol * 0.52, oe * 0.85, oe * 0.34]);
    poser(or, P.laine ? SOMBRE : CLAIR, [cx - s * 0.002, cy + Math.cos(oa) * 0.001, tz + tl * 0.34 - oe * 0.14], [0, s * 0.35, s * oa], [ol * 0.42, oe * 0.6, oe * 0.3]);
    const r = th * (P.groin ? 0.11 : 0.16); poser(oeil, OEIL, [s * th * (P.groin ? 0.66 : 0.7), ty + th * 0.26, tz - tl * 0.2], [0, 0, 0], [r * 0.7, r, r]);
  }
  const tube = (pts, r1, r2, n = 10, cotes = 6, slot = CORNE, ann = 0) => { // corne : tube effilé (anneaux du bouquetin)
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, n, 1, cotes, false), P0 = g.attributes.position, v = new THREE.Vector3();
    for (let a = 0; a <= n; a++) { const o = c.getPointAt(a / n), r = (r1 + (r2 - r1) * (a / n)) * (1 + (ann && a % 2 ? ann : 0)); for (let b = 0; b <= cotes; b++) { const k = a * (cotes + 1) + b; v.fromBufferAttribute(P0, k).sub(o).multiplyScalar(r).add(o); P0.setXYZ(k, v.x, v.y, v.z); } }
    g.computeVertexNormals(); D.push({ geometry: g, slot });
  };
  const hy = ty + th * 0.8, hz = tz + tl * 0.18;
  for (const s of [-1, 1]) {
    const x = s * th * 0.42;
    if (P.cornes === 'vache') tube([[x, hy, hz], [s * 0.2, hy + 0.06, hz - 0.03], [s * 0.27, hy + 0.2, hz - 0.07]], 0.03, 0.007, 7);
    if (P.cornes === 'chevre') tube([[x * 0.8, hy - 0.01, hz - 0.02], [x * 1.2, hy + 0.12, hz + 0.03], [x * 1.9, hy + 0.2, hz + 0.14]], 0.02, 0.005, 9, 5, CORNE, 0.08);
    if (P.cornes === 'chamois') tube([[x * 0.8, hy - 0.01, hz - 0.02], [x, hy + 0.12, hz - 0.03], [x * 1.25, hy + 0.2, hz + 0.0], [x * 1.3, hy + 0.2, hz + 0.055], [x * 1.3, hy + 0.165, hz + 0.075]], 0.013, 0.004, 12, 5);
    if (P.cornes === 'bouquetin') tube([[x * 0.8, hy - 0.01, hz - 0.03], [x * 1.6, hy + 0.24, hz + 0.02], [x * 2.9, hy + 0.4, hz + 0.22], [x * 4, hy + 0.4, hz + 0.45], [x * 4.4, hy + 0.3, hz + 0.6]], 0.042, 0.012, 22, 6, CORNE, 0.16);
    if (P.cornes === 'bois') { // dix cors
      const B = [[x, hy, hz], [s * 0.18, hy + 0.2, hz + 0.1], [s * 0.36, hy + 0.48, hz + 0.12], [s * 0.36, hy + 0.78, hz - 0.02]]; tube(B, 0.024, 0.012, 12, 6);
      tube([[s * 0.08, hy + 0.05, hz + 0.03], [s * 0.13, hy + 0.08, hz - 0.12], [s * 0.15, hy + 0.2, hz - 0.22]], 0.016, 0.004, 6, 5); tube([[s * 0.17, hy + 0.2, hz + 0.09], [s * 0.24, hy + 0.24, hz - 0.05], [s * 0.26, hy + 0.36, hz - 0.13]], 0.015, 0.004, 6, 5);
      tube([[s * 0.36, hy + 0.5, hz + 0.12], [s * 0.42, hy + 0.56, hz - 0.02], [s * 0.43, hy + 0.68, hz - 0.08]], 0.014, 0.004, 6, 5); tube([[s * 0.37, hy + 0.62, hz + 0.08], [s * 0.46, hy + 0.76, hz + 0.12]], 0.013, 0.004, 4, 5);
    }
    if (P.defenses) { const mz = tz - Math.cos(i) * (tl * 0.35 + P.mus[0] * 0.72), my = ty - Math.sin(i) * (tl * 0.35 + P.mus[0] * 0.72); tube([[s * 0.045, my - 0.02, mz], [s * 0.075, my + 0.0, mz - 0.01], [s * 0.08, my + 0.055, mz + 0.005]], 0.01, 0.003, 5, 5); }
  }
  return D;
}

const lisse = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** tableaux d'une espèce à une finesse : position, normale, couleur (linéaire), poids aP (patte haut, patte bas, déphasage, avant) et aT (cou, tête, queue) */
export function tailler(nom, finesse = 0) {
  const P = patronDe(nom), R = reperes(nom), g = withDetails(sculpt(volumes(P, R), { cell: P.cell[finesse] ?? P.cell[1] * 1.65 }), details(P, R));
  const pos = g.attributes.position.array, nor = g.attributes.normal.array, sl = g.attributes.slot.array, n = pos.length / 3;
  const col = new Uint8Array(n * 3), aP = new Float32Array(n * 4), aT = new Float32Array(n * 3), pal = [];
  for (let s = 0; s < 7; s++) { const h = s === OEIL ? 0x0c0908 : P.c[s] ?? P.c[0]; pal.push([(h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255].map(lin)); }
  const [cy, cz] = R.cou, [ny, nz] = R.nuque, L = Math.hypot(ny - cy, nz - cz) || 1, ux = (nz - cz) / L, uy = (ny - cy) / L;
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], a = pal[sl[v * 3]], b = pal[sl[v * 3 + 1]] ?? a, t = sl[v * 3 + 2];
    for (let c = 0; c < 3; c++) col[v * 3 + c] = Math.round(Math.sqrt(a[c] + (b[c] - a[c]) * t) * 255); // (racine : le shader remet au carré, plus fin dans les sombres)
    const s = (y - cy) * uy + (z - cz) * ux, cou = lisse(-0.05 * L, 0.75 * L, s) * lisse(cz + P.l * 0.16, cz - P.l * 0.04, z), tete = cou * lisse(0.72 * L, 1.08 * L, s), avant = z < 0 ? 1 : 0;
    const patte = (1 - cou) * lisse(R.hanche + P.p * 0.2, R.hanche - P.p * 0.75, y) * lisse(P.l * 0.24, P.l * 0.17, Math.abs(z - (avant ? R.zA : R.zR))), queue = lisse(R.queue[1] - P.q[1] * 0.4, R.queue[1] + P.q[1] * 1.4, z) * (Math.abs(x) < P.e * 0.5 && y > R.genou * 0.5 ? 1 : 0);
    aP[v * 4] = patte * (1 - queue); aP[v * 4 + 1] = patte * (1 - queue) * lisse(R.genou + R.hanche * 0.06, R.genou - R.hanche * 0.06, y); aP[v * 4 + 2] = x < 0 ? 0 : 1; aP[v * 4 + 3] = avant;
    aT[v * 3] = cou; aT[v * 3 + 1] = tete; aT[v * 3 + 2] = queue;
  }
  const nq = new Int8Array(n * 3); for (let k = 0; k < n * 3; k++) nq[k] = Math.round(nor[k] * 127);
  return { nom, finesse, pos: Float32Array.from(pos), nor: nq, col, aP, aT, idx: Uint16Array.from(g.index.array), n };
}
