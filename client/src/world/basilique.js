import * as THREE from 'three';
import { Kit, monumentMaterials, roundShape, roundLancet, gableGeo, roofGeo, museGeometry } from './monuments.js';
import { sculpt } from '../render/sculpt.js';
import { detail } from '../render/detail.js';
import { makeGlowSprite } from './utils.js';
import { state } from '../state.js';
import { crypteDehors, crypteDedans } from './crypte.js';

// BASILIQUE NOTRE-DAME DE FOURVIÈRE (Pierre Bossan, 1872-1896), à l'échelle
// RÉELLE (11/12/2026) : 86 m de long, 35 m de large, quatre tours
// octogonales de 48 m à terrasse crénelée — « l'éléphant renversé ».
//   - façade OUEST sur la place de Fourvière : portique de quatre colonnes
//     de granit rose sous un fronton sculpté, loggia des anges cariatides,
//     grand pignon à oculus ;
//   - flancs : contreforts, grandes verrières en plein cintre, arcatures
//     aveugles, corniche et parapet ; toit de plomb à deux pans ;
//   - chevet EST tourné vers la ville : abside en hémicycle couronnée de
//     l'archange saint Michel ;
//   - au sud, l'ancienne chapelle et son clocher portant la Vierge dorée.
// Visitable comme avant : grande porte ouverte, nef à colonnes de marbre,
// abside dorée, vitraux, sanctuaire (ni tag ni tir), visite 360°.
// Repère local (Kit) : u vers l'est, v vers le sud, y vers le haut, en
// mètres ; tout est fusionné par matériau (~7 draw calls).

const ST = 0xf3efe5;   // pierre blanche (Villebois)
const ST2 = 0xe2dac8;  // moulures, socles, un ton dessous
const LEAD = 0x5d6772; // plomb / ardoise
const GRAN = 0xc4918a; // granit rose du portique
const DARK = 0x2b2c34; // baies profondes
const MARBLE = 0xe8e2d5;
const MOSAIC = 0x2c3a68; // voûtes à fond bleu
const COL_MARBLE = 0xcdb6ae;

const NV = 11.8, NO = 13;   // demi-largeur intérieure / extérieure de la nef
const UW = -36, UWI = -34.8; // nu extérieur / intérieur de la façade
const UA = 26;               // centre de l'abside
const H = 24;                // corniche des flancs
const TR = 5.4;              // rayon (aux angles) des tours
const TH = 42;               // fût des tours (terrasse à ~46 m, merlons à 48)

// prisme octogonal, faces tournées vers ±u / ±v (et les diagonales)
function oct(rTop, rBot, h) {
  return new THREE.CylinderGeometry(rTop, rBot, h, 8).rotateY(Math.PI / 8);
}

// encadrement d'arc en plein cintre (épaisseur t), base à y = 0, face +z
function archFrame(w, h, t) {
  const r = w / 2, hs = Math.max(0, h - r), N = 12;
  const s = new THREE.Shape();
  s.moveTo(-r - t, 0);
  s.lineTo(-r - t, hs);
  for (let i = 1; i <= N; i++) { const a = Math.PI - (Math.PI * i) / N; s.lineTo(Math.cos(a) * (r + t), hs + Math.sin(a) * (r + t)); }
  s.lineTo(r + t, 0);
  s.lineTo(r, 0);
  s.lineTo(r, hs);
  for (let i = 1; i <= N; i++) { const a = (Math.PI * i) / N; s.lineTo(Math.cos(a) * r, hs + Math.sin(a) * r); }
  s.lineTo(-r, 0);
  s.closePath();
  return s;
}
const frameGeo = (w, h, t, d) => new THREE.ExtrudeGeometry(archFrame(w, h, t), { depth: d, bevelEnabled: false, curveSegments: 6 });

// Demi-coque de l'abside vue de l'INTÉRIEUR (faces et normales vers l'axe),
// côté +x, de y0 à y1
function shellInward(r, y0, y1, n) {
  const pos = [], nor = [];
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI / 2 + (Math.PI * i) / n, a1 = -Math.PI / 2 + (Math.PI * (i + 1)) / n;
    const P = (a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
    const q = [P(a0, y0), P(a1, y0), P(a1, y1), P(a0, y0), P(a1, y1), P(a0, y1)];
    // ordre des sommets : la face doit regarder l'axe
    const [A, B, C] = q;
    const ux = B[0] - A[0], uz = B[2] - A[2], vy = C[1] - A[1], vx = C[0] - A[0], vz = C[2] - A[2], uy = B[1] - A[1];
    const nx = uy * vz - uz * vy, nz = ux * vy - uy * vx;
    const am = (a0 + a1) / 2;
    const flip = nx * -Math.cos(am) + nz * -Math.sin(am) < 0;
    const tris = flip ? [q[0], q[2], q[1], q[3], q[5], q[4]] : q;
    for (const t of tris) {
      pos.push(...t);
      const a = Math.atan2(t[2], t[0]);
      nor.push(-Math.cos(a), 0, -Math.sin(a));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

// L'archange saint Michel (bronze doré) qui couronne le chœur
let michelGeo = null;
function saintMichel() {
  if (michelGeo) return michelGeo;
  michelGeo = sculpt([
    { t: 'cone', a: [0, 0, 0], b: [0, 1.1, 0], r1: 0.34, r2: 0.2, k: 0.08 },        // robe
    { t: 'ell', c: [0, 1.3, 0], r: [0.22, 0.28, 0.15], k: 0.08 },                 // buste
    { t: 'sphere', c: [0, 1.68, 0.01], r: 0.11, k: 0.04 },                         // tête
    { t: 'cone', a: [0.18, 1.45, 0], b: [0.3, 1.88, 0.03], r1: 0.06, r2: 0.05, k: 0.04 }, // bras levé
    { t: 'cone', a: [0.3, 1.9, 0.03], b: [0.33, 2.75, 0.06], r1: 0.035, r2: 0.012, k: 0.01 }, // épée
    { t: 'box', c: [0.3, 1.92, 0.03], h: [0.12, 0.02, 0.02], round: 0.01, k: 0.01 },  // garde
    { t: 'cone', a: [-0.18, 1.45, 0], b: [-0.3, 1.08, 0.08], r1: 0.055, r2: 0.045, k: 0.04 },
    { t: 'ell', c: [-0.32, 1.0, 0.1], r: [0.14, 0.2, 0.04], k: 0.03 },            // bouclier
    { t: 'ell', c: [0.36, 1.82, -0.17], r: [0.3, 0.62, 0.05], k: 0.06 },          // ailes
    { t: 'ell', c: [-0.36, 1.82, -0.17], r: [0.3, 0.62, 0.05], k: 0.06 },
    { t: 'ell', c: [0, 0.06, 0.05], r: [0.45, 0.08, 0.32], k: 0.05 },             // dragon terrassé
  ], { cell: detail.high ? 0.03 : 0.045 });
  return michelGeo;
}

// ax, az : axe de la nef vers le chevet ; `pied` : sol au pied du chevet (null =
// ancienne carte sans la vraie colline : socle plat, pas de crypte)
export function buildBasilique(ctx, bx, bz, by, ax = 1, az = 0, pied = null) {
  ctx.pois?.push({ id: 'basilique', nom: 'Basilique de Fourvière', emoji: '⛪', x: bx, z: bz });
  const base = monumentMaterials(ctx);
  const mats = {
    ...base,
    // mosaïques dorées de l'abside : elles luisent doucement
    mosaic: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x6b5214, emissiveIntensity: 0.55 }),
  };
  const k = new Kit(ctx, bx, bz, by, ax, az);
  const wall = (u0, u1, y0, y1, v0, v1, c = ST) => k.box('stone', u0, u1, y0, y1, v0, v1, c, { collide: true });

  // ---- socle : la terrasse rattrape la pente de la colline
  // (21/12/2026) à sa vraie place, elle est À CHEVAL sur le bord de la colline :
  // plus de grande dalle autour, chaque volume descend jusqu'à son sol
  if (pied == null) k.box('paving', -53, 43, -8, 0.02, -27, 27, 0xcfc7b2, { collide: true });
  else {
    k.box('paving', -47.5, UW, -3, 0.02, -11.6, 11.6, 0xcfc7b2, { collide: true }); // devant le portique
    k.box('stone', UW, UA, -13, 0.02, -NO - 0.35, NO + 0.35, ST2, { collide: true });
    k.box('stone', -31.3, -7.2, -9, 0.02, 13.3, 24.8, ST2, { collide: true }); // chapelle
    for (const [u, d] of [[-35.4, 5], [24.6, 15]]) for (const v of [-15, 15]) {
      k.add('stone', oct(TR + 0.65, TR + 0.8, d), { u, y: -d / 2, v, color: ST2 });
      k.solid(u - 5, u + 5, -d, 0, v - 5, v + 5);
    }
    crypteDehors(k, { UA, RA: 12.4, pied, frame: frameGeo });
  }

  // ---- nef : murs gouttereaux, façade percée de la grande porte
  for (const s of [-1, 1]) wall(UW, UA, 0, H, s * NV, s * NO);
  wall(UW, UWI, 0, 30, -10.6, -3.2);
  wall(UW, UWI, 0, 30, 3.2, 10.6);
  wall(UW, UWI, 10, 30, -3.2, 3.2);

  // flancs : soubassement, contreforts, cordon, corniche, parapet
  const BAYS = [-25, -17, -9, -1, 7, 15];
  for (const s of [-1, 1]) {
    const face = s > 0 ? 0 : Math.PI; // ry : regarde +v (sud) ou −v (nord)
    k.box('stone', -30.5, 20.5, 0, 1.4, s * NO, s * (NO + 0.4), ST2);
    for (const uu of [-29, -21, -13, -5, 3, 11, 19]) k.box('stone', uu - 0.7, uu + 0.7, 0, H - 0.6, s * NO, s * (NO + 0.75), ST);
    k.box('stone', -30.5, 20.5, 10.2, 10.75, s * NO, s * (NO + 0.45), ST2);
    k.box('stone', -36, UA, H - 0.8, H + 0.1, s * (NO - 0.2), s * (NO + 0.95), ST2);
    k.box('stone', -36, UA, H + 0.1, H + 1.4, s * (NO - 0.6), s * (NO + 0.2), ST);
    for (const um of BAYS) {
      // grande verrière en plein cintre (dehors ET dedans : le mur est plein)
      k.add('glass', roundLancet(3.2, 8.4), { u: um, y: 12.6, v: s * (NO + 0.03), ry: face, keepUV: true });
      k.add('glass', roundLancet(3.2, 8.4), { u: um, y: 12.6, v: s * (NV - 0.03), ry: face + Math.PI, keepUV: true });
      k.add('stone', frameGeo(3.2, 8.4, 0.5, 0.3), { u: um, y: 12.6, v: s * NO, ry: face, color: ST2 });
      // arcatures aveugles du soubassement
      for (const d of [-1.7, 1.7]) {
        k.add('plain', new THREE.ShapeGeometry(roundShape(1.5, 4.2), 8), { u: um + d, y: 3.4, v: s * (NO + 0.02), ry: face, color: 0x8f877a });
        k.add('stone', frameGeo(1.5, 4.2, 0.28, 0.22), { u: um + d, y: 3.4, v: s * NO, ry: face, color: ST2 });
      }
    }
  }

  // toit de plomb de la nef, derrière le parapet
  k.add('slate', roofGeo(UA - UW, 2 * NO - 1.4, 7.5, 0), { u: (UW + UA) / 2, y: H, color: LEAD });

  // ---- portique de la façade ouest
  k.box('stone', -45, UW, 0, 1.2, -10.8, 10.8, ST2, { collide: true });
  for (let i = 0; i < 4; i++) {
    const top = 1.2 - 0.24 * (i + 1);
    if (top > 0.01) k.box('stone', -45 - 0.45 * (i + 1), -45 - 0.45 * i, -0.6, top, -10.8, 10.8, ST2, { collide: true });
  }
  for (const v of [-7.5, -2.5, 2.5, 7.5]) {
    k.add('plain', new THREE.CylinderGeometry(0.7, 0.8, 10.2, 18), { u: -43.2, y: 1.7 + 5.1, v, color: GRAN });
    k.box('stone', -44.2, -42.2, 1.2, 1.7, v - 1, v + 1, ST);
    k.box('stone', -44.3, -42.1, 11.9, 12.6, v - 1.05, v + 1.05, ST);
    k.add('gold', new THREE.TorusGeometry(0.78, 0.09, 6, 18), { u: -43.2, y: 11.85, v, rx: Math.PI / 2 });
    k.solid(-44, -42.4, 1.2, 12.6, v - 0.8, v + 0.8);
  }
  // entablement, fronton à tympan sculpté, acrotères
  k.box('stone', -44.6, UW, 12.6, 14.2, -10.6, 10.6, ST);
  k.box('stone', -44.95, UW, 14.2, 14.65, -10.95, 10.95, ST2);
  k.add('stone', gableGeo(21.9, 4.6, 1.3), { u: -44.3, y: 14.65, ry: -Math.PI / 2, color: ST });
  k.add('stone', gableGeo(18.4, 3.5, 0.3), { u: -45.0, y: 15.0, ry: -Math.PI / 2, color: 0xd3c8b4 });
  k.add('slate', new THREE.BoxGeometry(8, 0.4, 21.4), { u: -40.3, y: 14.85, color: LEAD });
  // statues allégées (vues de loin) : ~1 000 à 1 700 triangles chacune
  const muse = museGeometry(0.1), museMid = museGeometry(0.075);
  // le vœu des échevins : figures du tympan
  for (const v of [-5.6, -2.8, 0, 2.8, 5.6]) {
    const sc = v === 0 ? 1.45 : 1.15 - Math.abs(v) * 0.05;
    k.add('stone', muse.clone().scale(sc, sc, sc), { u: -45.1, y: 15.0, v, ry: -Math.PI / 2, color: 0xeee6d6 });
  }
  for (const [v, y] of [[0, 19.2], [-10.6, 14.65], [10.6, 14.65]]) {
    k.add('stone', muse.clone().scale(1.7, 1.7, 1.7), { u: -44.3, y, v, ry: -Math.PI / 2, color: 0xf1eadc });
  }

  // ---- loggia des anges cariatides, au-dessus du portique
  k.add('plain', new THREE.PlaneGeometry(19, 6.4), { u: UW - 0.04, y: 19.6, ry: -Math.PI / 2, color: 0x7d7468 });
  k.box('stone', UW - 1.3, UW, 16.0, 16.5, -9.8, 9.8, ST2);
  k.box('stone', UW - 1.3, UW, 22.8, 23.9, -10.2, 10.2, ST2);
  for (let i = 0; i < 8; i++) {
    const v = -8.4 + i * 2.4;
    k.add('stone', museMid.clone().scale(3.2, 3.2, 3.2), { u: UW - 0.65, y: 16.5, v, ry: -Math.PI / 2, color: 0xf6f1e6 });
  }
  // grand pignon à oculus, croix dorée
  k.box('stone', UW - 0.6, UW, 23.9, 30, -10.6, 10.6, ST);
  k.add('stone', gableGeo(21.6, 7.6, 1.6), { u: UW - 0.2, y: 30, ry: -Math.PI / 2, color: ST });
  k.box('stone', UW - 1.0, UW, 29.6, 30.2, -11, 11, ST2);
  const oc = new THREE.CircleGeometry(2.1, 28);
  { const uv = oc.attributes.uv.array; for (let i = 0; i < uv.length; i += 2) uv[i] *= 0.5; }
  k.add('glass', oc, { u: UW - 1.05, y: 33.2, ry: -Math.PI / 2, keepUV: true });
  k.add('stone', new THREE.TorusGeometry(2.3, 0.32, 8, 28), { u: UW - 1.0, y: 33.2, ry: -Math.PI / 2, color: ST2 });
  k.add('gold', new THREE.BoxGeometry(0.3, 3.2, 0.3), { u: UW - 0.2, y: 39.2 });
  k.add('gold', new THREE.BoxGeometry(0.3, 0.3, 1.8), { u: UW - 0.2, y: 39.9 });

  // grande porte : voussures, vantaux de bronze entrouverts
  for (let r = 0; r < 3; r++) {
    k.add('stone', frameGeo(6.4 + r * 0.9, 9.6 + r * 0.45, 0.45, 0.35), { u: UW - 0.05 - r * 0.3, y: 0, ry: -Math.PI / 2, color: r % 2 ? ST2 : ST });
  }
  for (const s of [-1, 1]) {
    k.add('plain', new THREE.BoxGeometry(0.22, 8.4, 3.0), { u: UWI + 1.0, y: 4.2, v: s * 2.2, ry: s * 0.6, color: 0x4a3a26 });
  }

  // ---- les quatre tours
  const tower = (tu, tv) => {
    const ap = TR * Math.cos(Math.PI / 8);
    k.add('stone', oct(TR * 0.97, TR, TH), { u: tu, y: TH / 2, v: tv, color: ST });
    k.solid(tu - ap, tu + ap, 0, TH, tv - ap, tv + ap);
    k.add('stone', oct(TR + 0.5, TR + 0.65, 3), { u: tu, y: 1.5, v: tv, color: ST2 });
    for (const y of [12, 24.5, 34]) k.add('stone', oct(TR + 0.3, TR + 0.3, 0.6), { u: tu, y, v: tv, color: ST2 });
    // couronnement : encorbellement, parapet, merlons, terrasse
    k.add('stone', oct(TR + 0.85, TR + 0.05, 1.6), { u: tu, y: TH + 0.8, v: tv, color: ST2 });
    k.add('stone', oct(TR + 0.85, TR + 0.85, 2.2), { u: tu, y: TH + 2.7, v: tv, color: ST });
    k.add('slate', oct(TR + 0.3, TR + 0.3, 0.2), { u: tu, y: TH + 3.85, v: tv, color: LEAD });
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * Math.PI * 2;
      const mu = tu + Math.sin(a) * (TR + 0.5), mv = tv + Math.cos(a) * (TR + 0.5);
      k.add('stone', new THREE.BoxGeometry(1.15, 1.6, 0.6), { u: mu, y: TH + 4.6, v: mv, ry: a, color: ST });
      k.solid(mu - 0.5, mu + 0.5, TH + 3.95, TH + 5.4, mv - 0.5, mv + 0.5); // merlon : on ne glisse pas dans le vide
    }
    // TERRASSE praticable (13/12/2026, Polo : « se poser en haut de la tour ») :
    // le fût ne portait qu'à 42 m, on atterrissait DANS le couronnement, sous
    // la dalle. Octogone exact (poly : il sert à se poser, jamais de mur).
    {
      const R8 = TR + 0.75, pts = [];
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + (i * Math.PI) / 4;
        const [x, z] = k.world(tu + Math.sin(a) * R8, tv + Math.cos(a) * R8);
        pts.push([x, z]);
        minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      }
      ctx.colliders.push({ minX, maxX, minZ, maxZ, minY: k.o[1] + TH * k.kh, maxY: k.o[1] + (TH + 3.95) * k.kh, poly: pts });
    }
    // arêtes en pilastres
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i * Math.PI) / 4;
      k.add('stone', new THREE.BoxGeometry(0.75, TH - 3, 0.75), {
        u: tu + Math.sin(a) * (TR - 0.05), y: 1.5 + (TH - 3) / 2, v: tv + Math.cos(a) * (TR - 0.05), ry: a, color: ST2,
      });
    }
    // baies : une haute fenêtre par face, puis des baies géminées
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const sx = Math.sin(a), sz = Math.cos(a), tx = Math.cos(a), tz = -Math.sin(a);
      const fu = tu + sx * (ap + 0.04), fv = tv + sz * (ap + 0.04);
      k.add('plain', new THREE.ShapeGeometry(roundShape(1.3, 6.2), 8), { u: fu, y: 26.2, v: fv, ry: a, color: DARK });
      k.add('stone', frameGeo(1.3, 6.2, 0.3, 0.25), { u: fu - sx * 0.04, y: 26.2, v: fv - sz * 0.04, ry: a, color: ST2 });
      for (const d of [-0.62, 0.62]) {
        k.add('plain', new THREE.ShapeGeometry(roundShape(0.85, 3.4), 8), { u: fu + tx * d, y: 36.2, v: fv + tz * d, ry: a, color: DARK });
      }
      k.add('plain', new THREE.ShapeGeometry(roundShape(0.9, 2.2), 8), { u: fu, y: 14.5, v: fv, ry: a, color: 0x8f877a });
    }
  };
  tower(-35.4, -15); tower(-35.4, 15); tower(24.6, -15); tower(24.6, 15);

  // ---- chevet : abside en hémicycle, tournée vers la ville
  const RA = 12.4;
  k.add('stone', new THREE.CylinderGeometry(RA, RA, H, 24, 1, true, 0, Math.PI), { u: UA, y: H / 2, color: ST });
  k.add('stone', new THREE.CylinderGeometry(RA + 0.4, RA + 0.4, 1.4, 24, 1, true, 0, Math.PI), { u: UA, y: 0.7, color: ST2 });
  k.add('stone', new THREE.CylinderGeometry(RA + 0.9, RA + 0.2, 1.0, 24, 1, true, 0, Math.PI), { u: UA, y: H - 0.4, color: ST2 });
  k.add('slate', new THREE.ConeGeometry(RA + 0.9, 6.5, 24, 1, false, 0, Math.PI), { u: UA, y: H + 0.1 + 3.25, color: LEAD });
  k.add('mosaic', shellInward(RA - 0.8, 0, H, 24), { u: UA, color: 0xc9a227 });
  {
    const cap = new THREE.CircleGeometry(RA - 0.8, 24, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2);
    k.add('mosaic', cap, { u: UA, y: H - 0.3, color: 0xb88f24 });
  }
  for (let d = -90; d <= 90; d += 10) {
    const a = (d * Math.PI) / 180;
    const cu = UA + Math.cos(a) * (RA - 0.4), cv = Math.sin(a) * (RA - 0.4);
    k.solid(cu - 1.1, cu + 1.1, 0, H, cv - 1.1, cv + 1.1);
  }
  for (const d of [-60, -30, 0, 30, 60]) {
    const a = (d * Math.PI) / 180, ry = Math.PI / 2 - a;
    const cu = Math.cos(a), cv = Math.sin(a);
    k.add('glass', roundLancet(2.6, 7.6), { u: UA + cu * (RA + 0.03), y: 12.4, v: cv * (RA + 0.03), ry, keepUV: true });
    k.add('glass', roundLancet(2.6, 7.6), { u: UA + cu * (RA - 0.85), y: 12.4, v: cv * (RA - 0.85), ry: ry + Math.PI, keepUV: true });
    k.add('stone', frameGeo(2.6, 7.6, 0.42, 0.3), { u: UA + cu * RA, y: 12.4, v: cv * RA, ry, color: ST2 });
  }
  // saint Michel terrassant le dragon, au sommet du chœur
  k.box('stone', UA + 2, UA + 5.2, H + 4.2, H + 6.6, -1.6, 1.6, ST);
  k.add('gold', saintMichel().clone().scale(2.6, 2.6, 2.6), { u: UA + 3.6, y: H + 6.6, ry: Math.PI / 2 });

  // ---- intérieur : marbre, colonnes, voûte bleue à médaillons d'or, autel
  k.box('plain', UWI, UA, 0.02, 0.1, -NV, NV, MARBLE);
  k.box('plain', UWI, UA, H - 0.5, H, -NV, NV, MOSAIC);
  for (const um of [-22, -4, 14]) {
    k.add('mosaic', new THREE.CircleGeometry(4.2, 28).rotateX(Math.PI / 2), { u: um, y: H - 0.55, color: 0xc9a227 });
  }
  for (const um of [-26, -17, -8, 1, 10]) {
    for (const s of [-1, 1]) {
      k.add('plain', new THREE.CylinderGeometry(0.72, 0.85, 18, 14), { u: um, y: 9.1, v: s * 8.6, color: COL_MARBLE });
      k.add('mosaic', new THREE.BoxGeometry(2, 1, 2), { u: um, y: 18.6, v: s * 8.6, color: 0xc9a227 });
      k.solid(um - 0.85, um + 0.85, 0, 19, s * 8.6 - 0.85, s * 8.6 + 0.85);
    }
  }
  k.box('plain', 30.5, 33.5, 0.1, 1.3, -2.2, 2.2, 0xf6f1e6);
  k.add('mosaic', new THREE.BoxGeometry(0.18, 2.2, 0.18), { u: 32, y: 2.4, color: 0xd9b24a });
  k.add('mosaic', new THREE.BoxGeometry(0.18, 0.18, 1.2), { u: 32, y: 2.9, color: 0xd9b24a });

  // ---- chapelle de la Vierge et son clocher (au sud)
  wall(-31, -14, 0, 11, 13.6, 23, ST2);
  k.add('slate', roofGeo(17, 10.4, 3.6, 0), { u: -22.5, y: 11, v: 18.3, color: LEAD });
  wall(-14.5, -7.5, 0, 33, 17.5, 24.5, ST);
  k.box('stone', -15, -7, 32.6, 33.4, 17, 25, ST2);
  k.add('stone', oct(3.1, 3.4, 9), { u: -11, y: 37.9, v: 21, color: ST });
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, ap = 3.25 * Math.cos(Math.PI / 8);
    k.add('plain', new THREE.ShapeGeometry(roundShape(1.1, 3.8), 8), { u: -11 + Math.sin(a) * (ap + 0.05), y: 35.6, v: 21 + Math.cos(a) * (ap + 0.05), ry: a, color: DARK });
  }
  k.add('stone', oct(3.6, 3.6, 0.6), { u: -11, y: 42.7, v: 21, color: ST2 });
  k.add('slate', new THREE.SphereGeometry(3.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), { u: -11, y: 43, v: 21, color: LEAD });
  k.add('stone', new THREE.CylinderGeometry(0.8, 1.0, 2.6, 12), { u: -11, y: 47.3, v: 21, color: ST });
  // la Vierge dorée (5,5 m) tend les mains vers Lyon : elle regarde l'est
  k.add('gold', museMid.clone().scale(2.7, 2.7, 2.7), { u: -11, y: 48.6, v: 21, ry: Math.PI / 2 });

  k.build(mats, 'Basilique de Fourvière', 0.4);

  // ---- vie de la basilique (inchangée) : lumière intérieure, visite 360°,
  // sanctuaire, grande porte
  const holy = makeGlowSprite(0xffe2b0, 24, 0.4);
  holy.position.set(bx, by + H - 6, bz);
  ctx.scene.add(holy);

  let pano = null, panoOn = false, panoLoading = false;
  const LABEL_ON = 'E — Visite immersive 360° (photo réelle)', LABEL_OFF = 'E — Quitter la visite 360°';
  const panoGate = {
    x: bx, z: bz, r: 7,
    label: LABEL_ON,
    action: () => {
      if (panoOn) { pano.visible = false; panoOn = false; panoGate.label = LABEL_ON; return; }
      if (pano) { pano.visible = true; panoOn = true; panoGate.label = LABEL_OFF; return; }
      if (panoLoading) return;
      panoLoading = true;
      ctx.notify?.('📷 Chargement du panorama…');
      new THREE.TextureLoader().load('/pano/fourviere.jpg', (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        const sphere = new THREE.Mesh(
          new THREE.SphereGeometry(20, 48, 32),
          new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthTest: false, depthWrite: false })
        );
        sphere.renderOrder = 9990;
        sphere.rotation.y = Math.PI;
        sphere.position.set(bx, by + 1.7, bz);
        ctx.scene.add(sphere);
        pano = sphere; panoOn = true; panoLoading = false;
        panoGate.label = LABEL_OFF;
        ctx.notify?.('🌐 Bienvenue dans la vraie basilique — regarde autour de toi ! (E pour sortir)');
      }, undefined, () => {
        panoLoading = false;
        ctx.notify?.('📷 Panorama pas encore installé (client/public/pano/fourviere.jpg sur le serveur).');
      });
    },
  };
  ctx.interactables.push(panoGate);

  const dedans = (p) => {
    const u = (p.x - bx) * ax + (p.z - bz) * az, v = (p.z - bz) * ax - (p.x - bx) * az;
    return u > UWI && u < UA + RA && Math.abs(v) < NV && p.y > by - 1 && p.y < by + H;
  };
  let wasIn = false;
  ctx.updatables.push(() => {
    const p = ctx.playerPos?.();
    if (!p) return;
    const inside = dedans(p);
    if (inside !== wasIn) {
      wasIn = inside;
      state.sanctuary = inside;
      if (inside) ctx.notify?.('⛪ Basilique de Fourvière — ici on ne tague pas et on ne tire pas, gone.');
      else if (panoOn) { pano.visible = false; panoOn = false; panoGate.label = LABEL_ON; }
    }
  });
  ctx.interactables.push({
    x: k.world(-46, 0)[0], z: k.world(-46, 0)[1], r: 6,
    label: 'E — Pousser la grande porte',
    action: () => ctx.notify?.('🙏 La basilique veille sur Lyon depuis 1872. Admire les mosaïques, gone.'),
  });
  if (pied != null) {
    const [x, z] = k.world(UA + RA + 3.4, 0);
    crypteDedans(ctx, { x, z, y: by + pied, nx: ax, nz: az });
  }
}
