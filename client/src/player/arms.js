import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PBR } from '../render/materials.js';
import { sculpt, paint } from '../render/sculpt.js';
import { mainRoquette } from './gestes.js';
import { viewmodelK } from './fov.js';
import { braceletGeo, montreGeo } from '../world/bijoux.js';
import { matiereCristal } from '../world/cristalModele.js';
import { creerBras, suivreMains } from './mains.js';

// Avant-bras low-poly en vue subjective : purement cosmétique. Les deux bras
// sont de VRAIS miroirs l'un de l'autre (une seule pose canonique « droite »,
// reflétée en X pour la gauche) — évite l'incohérence d'une paire asymétrique
// réglée à la main des deux côtés séparément.
//
// En mode arme, les mains deviennent de VRAIS enfants du porte-arme
// (weapon.js expose `holder`) au lieu de viser une pose fixe : elles
// héritent alors du recul, du balancement de course, du plongeon de
// rechargement et du coup de marteau sans aucun calcul de synchro — plus
// de main qui reste figée pendant que l'arme part en arrière au tir.
const SKIN = 0xe8c39e;
const SLEEVE = 0x3c4a5e; // manche de blouson, assortie au reste du perso

// Poses canoniques côté DROIT uniquement (position de l'origine du groupe +
// rotation). Le côté gauche est dérivé par mirror() ci-dessous.
// - repos : bras COMPLÈTEMENT baissés le long du corps → hors champ (on ne
//   voit pas ses avant-bras en regardant droit devant, comme en vrai)
// - course : bras remontés qui pompent en alternance (voir update)
const RIGHT_POSES = {
  idle: { pos: [0.26, -0.62, -0.18], rot: [1.25, -0.15, 0.1] }, // baissés, hors champ
  run: { pos: [0.2, -0.34, -0.3], rot: [0.62, -0.2, 0.12] }, // remontés pour courir
  // La pose est définie côté droit puis reflétée : seule la main GAUCHE est
  // affichée et tient la radio loin sur le bord gauche de l'écran.
  boombox: { pos: [0.36, -0.25, -0.38], rot: [0.3, -0.12, 0.08] },
  jetpack: { pos: [0.14, -0.16, -0.28], rot: [0.15, -0.35, 0.22] },
};

function mirror(pose) {
  return {
    pos: [-pose.pos[0], pose.pos[1], pose.pos[2]],
    rot: [pose.rot[0], -pose.rot[1], -pose.rot[2]],
  };
}

// Le poing est le bout de l'avant-bras (z le plus négatif, donc le plus
// proche du canon) ; le reste (avant-bras puis manche) remonte vers la
// caméra, donc vers l'épaule — c'est ce décalage qu'il faut compenser
// quand on accroche le poing pile sur un point de préhension de l'arme.
// NE PAS rallonger le bras pour gagner de la portée : à cette distance de
// la caméra, chaque centimètre de plus se voit énorme à l'écran et les
// poses au repos deviennent des planches (régression déjà vécue). C'est la
// compensation dans update() qui amène le poing au milieu de l'arme, pas
// la longueur du bras.
const HAND_LOCAL_Z = -0.35;

// cadran de montre : vert phosphorescent, lisible la nuit
const DIAL = new THREE.MeshBasicMaterial({ color: 0x1f4d3a });


// LUMIÈRE D'APPOINT DES BRAS (07/12/2026) : dans l'arène de nuit, bras et
// mains en vue subjective n'étaient plus que des silhouettes noires. Comme
// dans les vrais FPS, la « vue arme » reçoit son propre éclairage — ici sans
// aucune lampe : un terme émissif ajouté au shader des seuls matériaux des
// bras, plus fort sur les faces tournées vers l'œil (normale de vue z).
// Intensité pilotée par main.js (`arms.setFill`) selon la nuit et l'arène.
const ARM_FILL = { value: 0.06 };
export function withFill(src) {
  const m = src.clone();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uArmFill = ARM_FILL;
    sh.fragmentShader = 'uniform float uArmFill;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uArmFill * (0.3 + 0.7 * max(normal.z, 0.0));');
  };
  m.customProgramCacheKey = () => 'armfill-' + src.type + (src.vertexColors ? '-vc' : '');
  return m;
}

// MAIN SCULPTÉE (render/sculpt.js) : paume, phalanges et pouce fondus les uns
// dans les autres comme de l'argile, au lieu d'un empilement de capsules et
// de sphères — articulations lisses, dos de main bombé, jointures marquées.
// Repère du bras : -z vers le bout des doigts, +y = dos de la main, le pouce
// côté -x pour la main droite (x reflété pour la gauche). Une seule géométrie
// par (côté, pose), en cache. Teintes (slots) : 0 gant, 1 coque, 2 peau,
// 3 ongle.
// POING FERMÉ SUR UN MANCHE ROND (23/12/2026, Polo : « les mains ne se
// referment pas bien sur l'épée ») : pose `manche:rayon:biais` — le manche est
// posé contre la paume sous les jointures, en travers (biais, rad), et CHAQUE
// phalange se plie jusqu'à toucher le cuir. Repère : axe du manche vers le pouce.
const lireManche = (pose) => { const [n, r, b] = pose.split(':'); return n === 'manche' ? { r: +(r ?? 0.018), b: +(b ?? 0) } : null; };
export function centreManche(pose) { const m = lireManche(pose); return [0, -(0.0125 + m.r), HAND_LOCAL_Z - 0.032]; }
function fermer(k, len, rad, m, dz) { // angles absolus des 3 phalanges, dans le plan (y, z)
  const c = centreManche(`manche:${m.r}`), cy = c[1], cz = c[2] + dz, out = [];
  let y = k[0], z = k[1], a = 0.15;
  for (let j = 0; j < 3; j++) {
    const d = m.r + rad * (1 - j * 0.09) - 0.001, max = a + (j ? 1.75 : 1.5);
    // on plie tant que la phalange ne touche pas le manche
    for (; a < max; a += 0.02) {
      const uy = -Math.sin(a + 0.02), uz = -Math.cos(a + 0.02), t = Math.max(0, Math.min(len[j], (cy - y) * uy + (cz - z) * uz));
      if (Math.hypot(y + uy * t - cy, z + uz * t - cz) < d) break;
    }
    out.push(a); y -= Math.sin(a) * len[j]; z -= Math.cos(a) * len[j];
  }
  return out;
}
// le pouce passe de l'autre côté du manche et se couche sur l'index et le majeur
function pouceManche(m) {
  const [, cy, cz] = centreManche(`manche:${m.r}`), autour = (x, d, a) => [x, cy - Math.sin(a) * d, cz + x * Math.tan(m.b) + Math.cos(a) * d];
  return [[-0.026, -0.008, HAND_LOCAL_Z + 0.026], autour(-0.043, m.r + 0.013, 0.35), autour(-0.041, m.r + 0.017, 1.25), autour(-0.024, m.r + 0.026, 2.05)];
}
const HAND_CACHE = new Map();
const HAND_PALETTE = [0x3d4046, 0x24262b, 0xdcab86, 0xf4d3cb].map((c) => new THREE.Color(c));
export function handGeometry(side, pose) {
  const key = side + pose;
  if (HAND_CACHE.has(key)) return HAND_CACHE.get(key);
  const HZ = HAND_LOCAL_Z;
  const bare = pose === 'bird';               // main nue pour le geste (gant retiré)
  const G = bare ? 2 : 0;                     // teinte de la peau de la main
  const X = (x) => x * side;
  const prims = [];
  // paume : bloc arrondi un peu plus large aux jointures, talon de la main
  prims.push({ t: 'box', c: [0, 0.0, HZ + 0.004], h: [0.04, 0.0135, 0.043], round: 0.012, k: 0.012, slot: G });
  prims.push({ t: 'ell', c: [X(0.012), -0.006, HZ + 0.034], r: [0.03, 0.014, 0.022], k: 0.012, slot: G });   // talon (côté auriculaire)
  prims.push({ t: 'ell', c: [X(-0.024), -0.01, HZ + 0.022], r: [0.02, 0.016, 0.028], k: 0.012, slot: G });   // éminence du pouce
  prims.push({ t: 'ell', c: [0, 0.008, HZ + 0.004], r: [0.036, 0.009, 0.04], k: 0.01, slot: G });           // dos bombé
  // poignet
  // (mains qui plient le poignet, voir `tenir` : bout rond centré sur le pli, caché dans la manchette)
  const manche = lireManche(pose), plie = pose === 'poignee' || !!manche;
  prims.push({ t: 'cone', a: [0, 0, HZ + 0.03], b: [0, 0, HZ + (plie ? 0.055 : 0.075)], r1: 0.026, r2: plie ? 0.0245 : 0.028, k: 0.014, slot: G });
  // DOIGTS : index, majeur, annulaire, auriculaire (index côté pouce)
  const xs = [-0.0285, -0.0095, 0.0095, 0.0275];
  const LEN = [[0.041, 0.024, 0.019], [0.046, 0.028, 0.021], [0.043, 0.026, 0.02], [0.034, 0.019, 0.017]];
  const RAD = [0.0091, 0.0095, 0.009, 0.008];
  const kz = [HZ - 0.041, HZ - 0.044, HZ - 0.042, HZ - 0.037]; // ligne des jointures (en arc)
  for (let i = 0; i < 4; i++) {
    const bird = pose === 'bird' && i === 1;
    const trigger = (pose === 'grip' && side > 0 || pose === 'poignee') && i === 0;
    // angles ABSOLUS sous l'horizontale de chaque phalange (0 = droit devant)
    const curl = pose === 'bird' ? (bird ? [-0.06, -0.04, -0.02] : [1.5, 2.75, 3.55])
      : pose === 'fist' ? [1.45, 2.7, 3.5]
        // main au repos : doigts à demi repliés, un peu plus vers l'auriculaire
        : pose === 'repos' ? [0.34 + i * 0.09, 0.95 + i * 0.12, 1.4 + i * 0.13]
        // poignée pistolet : doigts à plat sur le flanc, puis refermés DEVANT la
        // poignée et sur l'autre flanc ; index allongé vers la détente
        : pose === 'poignee' ? (trigger ? [0.16, 0.55, 1.0] : [0.4, 1.72, 2.7])
        : manche ? fermer([0.003, kz[i]], LEN[i], RAD[i], manche, xs[i] * Math.tan(manche.b))
        : trigger ? [0.2, 0.75, 1.25] : [0.55 + i * 0.05, 1.6 + i * 0.04, 2.55];
    const fan = (i - 1.5) * (pose === 'bird' && !bird ? 0.0 : 0.035); // léger éventail
    let x = X(xs[i]), y = 0.003, z = kz[i];
    const slot = bird ? 2 : G;
    // jointure saillante (dos de la main)
    prims.push({ t: 'sphere', c: [x, 0.0075, z + 0.003], r: RAD[i] * 1.2, k: 0.005, slot: G });
    for (let j = 0; j < 3; j++) {
      const a = curl[j], len = LEN[i][j] * (bird ? 1.08 : 1);
      const r0 = RAD[i] * (1 - j * 0.09), r1 = RAD[i] * (1 - (j + 1) * 0.09) * (j === 2 ? 0.92 : 1);
      const dx = Math.sin(fan) * side * Math.cos(a), dy = -Math.sin(a), dz = -Math.cos(a) * Math.cos(fan);
      const nx = x + dx * len, ny = y + dy * len, nz = z + dz * len;
      prims.push({ t: 'cone', a: [x, y, z], b: [nx, ny, nz], r1: r0, r2: r1, k: j === 0 ? 0.004 : 0.0022, slot });
      // ongle sur la dernière phalange (dos du doigt = normale « haut » locale)
      if (j === 2 && (bare || bird)) {
        const ux = -dx * 0 , uy = Math.cos(a), uz = -Math.sin(a); // perpendiculaire, côté dos
        const cx = x + dx * len * 0.6, cy = y + dy * len * 0.6 + uy * r1 * 0.86, cz = z + dz * len * 0.6 + uz * r1 * 0.86;
        prims.push({ t: 'ell', c: [cx, cy, cz], r: [r1 * 0.74, r1 * 0.3, len * 0.42], rot: [-a, 0, 0], k: 0.0015, slot: 3 });
      }
      x = nx; y = ny; z = nz;
    }
  }
  // POUCE : métacarpien + deux phalanges, rabattu le long de l'index (prise)
  // ou replié sur les doigts du poing (geste)
  const th = pose === 'poignee' // par-dessus le dos de la poignée, couché sur l'autre flanc
    ? [[-0.026, -0.008, HZ + 0.026], [-0.04, -0.03, HZ + 0.004], [-0.038, -0.055, HZ - 0.02], [-0.034, -0.058, HZ - 0.048]]
    : manche ? pouceManche(manche)
    : pose === 'grip' || pose === 'repos'
    ? [[-0.026, -0.008, HZ + 0.026], [-0.043, -0.014, HZ - 0.004], [-0.041, -0.022, HZ - 0.034], [-0.026, -0.027, HZ - 0.058]]
    : [[-0.026, -0.01, HZ + 0.026], [-0.044, -0.024, HZ + 0.002], [-0.036, -0.043, HZ - 0.02], [-0.013, -0.05, HZ - 0.03]];
  const thR = [0.015, 0.0128, 0.0116, 0.0102];
  for (let j = 0; j < 3; j++) {
    prims.push({ t: 'cone', a: th[j].map((v, n) => (n === 0 ? X(v) : v)), b: th[j + 1].map((v, n) => (n === 0 ? X(v) : v)), r1: thR[j], r2: thR[j + 1], k: 0.006, slot: G });
  }
  if (bare) {
    // ongle du pouce : tourné vers l'œil quand la paume nous fait face
    const [a3, b3] = [th[2], th[3]];
    const c = [0, 1, 2].map((n) => a3[n] + (b3[n] - a3[n]) * 0.62);
    prims.push({ t: 'ell', c: [X(c[0]), c[1] - thR[3] * 0.86, c[2]], r: [thR[3] * 0.78, thR[3] * 0.3, thR[3] * 0.9], k: 0.0015, slot: 3 });
  }
  if (!bare) {
    // gant : une coque moulée PAR jointure et un renfort sur la première
    // phalange (l'ancienne plaque d'un bloc flottait en barre sur le dos)
    for (let n = 0; n < 4; n++) {
      prims.push({ t: 'ell', c: [X(xs[n]), 0.0135, kz[n] + 0.006], r: [RAD[n] * 0.92, 0.0062, 0.0115], k: 0.0035, slot: 1 });
    }
    // couture du dos : deux nervures basses, du poignet vers les jointures
    for (const s of [-1, 1]) prims.push({ t: 'cone', a: [s * 0.011, 0.0142, HZ + 0.034], b: [s * 0.017, 0.0136, HZ - 0.022], r1: 0.0022, r2: 0.0018, k: 0.004, slot: 0 });
  }
  const geo = paint(sculpt(prims, { cell: 0.0022 }), HAND_PALETTE);
  HAND_CACHE.set(key, geo);
  return geo;
}

// AVANT-BRAS MODELÉ (18/12/2026, Polo : « des bras moins cylindriques, plus
// proches de ce que verront les autres ») : anneaux le long du bras (axe z,
// z0 côté coude → z1 côté poignet), section ovale qui change — coude, ventre
// du muscle au premier quart (déporté vers l'extérieur et le dessus), fuseau
// jusqu'au poignet plat — et plis de la manche (creux au coude, tissu qui
// tire-bouchonne au poignet). UV de cylindre (u autour, v le long) : la
// texture de la tenue du personnage s'y pose comme avant. ~720 triangles.
const FOREARM_CACHE = new Map();
export function forearmGeometry(side, z0 = 0.14, z1 = HAND_LOCAL_Z + 0.09, k = 1) {
  const key = `${side}|${z0}|${z1}|${k}`;
  if (FOREARM_CACHE.has(key)) return FOREARM_CACHE.get(key);
  const NA = 20, NL = 18, pos = [], uv = [], idx = [];
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j <= NL; j++) {
    const t = j / NL, z = z0 + (z1 - z0) * t;
    const ventre = Math.exp(-((t - 0.24) ** 2) / 0.035);          // ventre du muscle
    const fus = sm(0.3, 1, t);                                       // fuseau vers le poignet
    const rx = (0.057 + 0.008 * ventre - 0.017 * fus) * k, ry = (0.05 + 0.007 * ventre - 0.018 * fus) * k;
    const cx = side * 0.006 * ventre * k, cy = 0.004 * ventre * k;
    // plis : deux creux au coude, petites rides serrées près du poignet
    const coude = Math.exp(-((t - 0.1) ** 2) / 0.004) + 0.7 * Math.exp(-((t - 0.36) ** 2) / 0.003);
    const rides = sm(0.72, 0.95, t) * Math.sin(t * 58);
    for (let i = 0; i <= NA; i++) {
      const a = (i / NA) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      // section : dessus plus plat, dessous plus rond (ovale « en œuf »)
      const oeuf = sa > 0 ? 0.93 : 1.04;
      const pli = 1 - 0.07 * coude * Math.max(0, -sa * 0.6 + 0.5 + 0.3 * Math.sin(a * 2 + 1)) + 0.022 * rides * (0.6 + 0.4 * Math.sin(a * 3));
      pos.push(cx + ca * rx * pli, cy + sa * ry * oeuf * pli, z);
      uv.push(i / NA, t);
    }
  }
  const W = NA + 1;
  for (let j = 0; j < NL; j++) for (let i = 0; i < NA; i++) {
    const p0 = j * W + i, p1 = p0 + 1, p2 = p0 + W, p3 = p2 + 1;
    if (z1 < z0) idx.push(p0, p2, p1, p1, p2, p3); else idx.push(p0, p1, p2, p1, p3, p2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal; // couture : mêmes normales des deux côtés
  for (let j = 0; j <= NL; j++) {
    const a = j * W, b = a + NA;
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), zz = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, zz) || 1;
    n.setXYZ(a, x / l, y / l, zz / l); n.setXYZ(b, x / l, y / l, zz / l);
  }
  FOREARM_CACHE.set(key, g);
  return g;
}

// Manchette de gant : anneaux ovales [z, rayon x, rayon y] raccordés en lisse
function manchetteGeometry(z0, prof, NA = 28) {
  const pos = [], uv = [], idx = [], W = NA + 1;
  prof.forEach(([z, rx, ry], j) => { for (let i = 0; i <= NA; i++) { const a = (i / NA) * Math.PI * 2; pos.push(Math.cos(a) * rx, Math.sin(a) * ry, z0 + z); uv.push(i / NA * 2, j / prof.length); } });
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < NA; i++) { const p = j * W + i; idx.push(p, p + 1, p + W, p + 1, p + W + 1, p + W); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let j = 0; j < prof.length; j++) { const a = j * W, b = a + NA, v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  return g;
}

const RIEN = new THREE.BufferGeometry(); RIEN.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
function buildArm(side, { finger = false } = {}) {
  const group = new THREE.Group();
  const sleeveMat = withFill(PBR.fabric(SLEEVE));
  const cuffMat = withFill(PBR.fabric(0x2a3444));
  const gloveMat = withFill(PBR.glove(0x3d4046));
  const padMat = withFill(PBR.polymer(0x24262b));
  const skinMat = withFill(PBR.skin(SKIN));
  // main sculptée : couleurs de sommets (gant / coque / peau / ongle)
  const handMat = withFill(PBR.skin(0xffffff));
  handMat.vertexColors = true;
  // Toutes les pièces du bras sont FUSIONNÉES par matériau à la fin (5 draw
  // calls par bras, quel que soit le nombre de phalanges).
  const parts = new Map(); // matériau → géométries déjà placées
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    _m4.compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    const g = geo.clone().applyMatrix4(_m4);
    if (!parts.has(mat)) parts.set(mat, []);
    parts.get(mat).push(g);
  };
  // Cylindre couché le long du bras (axe z), r0 côté épaule, r1 côté main ;
  // (ex, ey) = section aplatie (un avant-bras n'est pas un tube)
  const limb = (r0, r1, z0, z1, mat, seg = 14, ex = 1, ey = 1) => {
    add(new THREE.CylinderGeometry(r0, r1, Math.abs(z1 - z0), seg), mat, 0, 0, (z0 + z1) / 2, Math.PI / 2, 0, 0, ex, 1, ey);
  };
  const HZ = HAND_LOCAL_Z;
  // Manche de veste jusqu'au poignet (même emprise qu'avant : de l'épaule
  // au poing), plus large que haute, deux plis de tissu, revers au poignet.
  const zShoulder = 0.14, zWrist = HZ + 0.07;
  add(forearmGeometry(side, zShoulder, zWrist + 0.02), sleeveMat);
  if (finger) { // (geste : main nue, revers de la manche)
    limb(0.044, 0.043, zWrist + 0.035, zWrist + 0.005, cuffMat, 24, 1.1, 0.84);
    limb(0.036, 0.034, zWrist + 0.01, zWrist - 0.012, skinMat, 20, 1.15, 0.85);
  } else {
    // GANT : manchette d'un seul tenant, de la main jusque PAR-DESSUS la manche
    // (il y avait un anneau de peau nue entre deux cylindres), patte de serrage
    // qui épouse le poignet
    add(manchetteGeometry(HZ + 0.04, [[0.016, 0.0262, 0.0218], [0.0162, 0.0302, 0.025], [0.022, 0.0315, 0.026], [0.03, 0.0325, 0.0268], [0.042, 0.0375, 0.0308], [0.056, 0.0438, 0.036], [0.072, 0.0462, 0.0382], [0.077, 0.0472, 0.0392], [0.082, 0.0462, 0.0382], [0.084, 0.0425, 0.0342], [0.08, 0.036, 0.028]]), gloveMat);
    add(manchetteGeometry(HZ + 0.058, [[0, 0.031, 0.0258], [0.0015, 0.0338, 0.0282], [0.0135, 0.0345, 0.0288], [0.015, 0.032, 0.0266]]), padMat);
  }
  if (side < 0 && !finger) { // montre tactique au poignet gauche, cadran phosphorescent
    add(new THREE.TorusGeometry(0.0445, 0.0032, 8, 32), padMat, 0, 0, zWrist + 0.082, 0, 0, 0, 1.0, 0.84, 3);
    add(new THREE.CylinderGeometry(0.017, 0.018, 0.011, 16), padMat, 0, 0.0405, zWrist + 0.082);
    add(new THREE.CylinderGeometry(0.0135, 0.0135, 0.002, 16), DIAL, 0, 0.047, zWrist + 0.082);
  }
  // Main : UNE géométrie sculptée (paume, doigts, pouce fondus), 1 draw call
  const hand = new THREE.Mesh(RIEN, handMat);
  group.add(hand);
  const anciens = []; // pièces dessinées à la main : le repli quand le bras du personnage manque (mains.js)
  for (const [mat, geos] of parts) { const m = new THREE.Mesh(mergeGeometries(geos), mat); anciens.push(m); m.visible = false; group.add(m); }

  // Équipement propre au jetpack : une petite manette serrée dans la main
  // et une mitraillette fixée sur le côté EXTÉRIEUR de l'avant-bras. Tout
  // reste enfant du bras, donc la bouche du canon visible est aussi la vraie
  // origine des traceurs utilisée par main.js.
  const jetGear = new THREE.Group();
  jetGear.visible = false;
  const controlMat = new THREE.MeshLambertMaterial({ color: 0x202733 });
  const gunMat = new THREE.MeshLambertMaterial({ color: 0x303945 });
  const barrelMat = new THREE.MeshLambertMaterial({ color: 0x11161d });
  const accentMat = new THREE.MeshLambertMaterial({ color: 0xd23b3b });

  const controlBase = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.045, 0.11), controlMat);
  controlBase.position.set(0, -0.055, HAND_LOCAL_Z + 0.025);
  jetGear.add(controlBase);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.13, 6), controlMat);
  stick.position.set(0, -0.005, HAND_LOCAL_Z - 0.005);
  stick.rotation.z = side * 0.08;
  jetGear.add(stick);
  const redButton = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), accentMat);
  redButton.position.set(side * 0.018, 0.066, HAND_LOCAL_Z - 0.01);
  jetGear.add(redButton);

  const gunX = side * 0.082;
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.065, 0.27), gunMat);
  receiver.position.set(gunX, -0.012, -0.2);
  jetGear.add(receiver);
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.1, 0.11), accentMat);
  brace.position.set(side * 0.057, -0.005, -0.13);
  jetGear.add(brace);
  for (const dy of [-0.018, 0.018]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.25, 6), barrelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(gunX, dy - 0.012, -0.43);
    jetGear.add(barrel);
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.set(gunX, -0.012, -0.565);
  jetGear.add(muzzle);
  const flash = new THREE.Mesh(
    new THREE.PlaneGeometry(0.105, 0.105),
    new THREE.MeshBasicMaterial({
      color: 0xffd27a, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
  );
  flash.position.copy(muzzle.position);
  jetGear.add(flash);
  group.add(jetGear);
  let repli = false;
  const bras = { group, jetGear, muzzle, flash, hand, sleeveMat, cuffMat, rig: null, pose: finger ? 'bird' : 'grip',
    /** referme la main : `poser('grip')`, 'manche:0.018:0.3'… */
    poser(p) { bras.pose = p; if (bras.rig) bras.rig.poser(p); else if (repli) { const q = p.split('>')[+(p.split('@')[1] ?? 0) > 0.5 ? 1 : 0].split('@')[0]; hand.geometry = handGeometry(side, q === 'ouverte' || q === 'index' ? 'repos' : q); } },
    /** fichier absent : les bras dessinés à la main */
    replier() { if (bras.rig) return; repli = true; for (const m of anciens) m.visible = true; bras.poser(bras.pose); },
    /** le bras d'un personnage (scène de mains.js) à la place des pièces dessinées */
    habiller(scene) {
      if (bras.rig) { bras.rig.bras.removeFromParent(); bras.rig.main.removeFromParent(); bras.rig.peau.skeleton.dispose(); }
      bras.rig = creerBras(scene, side > 0, withFill); group.add(bras.rig.bras); hand.add(bras.rig.main);
      hand.geometry = RIEN; for (const m of anciens) m.visible = false;
      bras.rig.poser(bras.pose);
    } };
  return bras;
}

// Poignée pistolet / garde-main de l'AK, repères locaux au porte-arme (voir
// buildAkModel dans weapon.js) : le POING (pas l'origine du groupe bras) doit
// tomber pile sur ces coordonnées — voir la compensation HAND_LOCAL_Z dans
// update(). La main droite/gauche s'accroche en vrai enfant du groupe plutôt
// que de recopier une position à la main chaque frame — elle hérite alors du
// recul/balancement/plongeon de rechargement sans AUCUN calcul de synchro.
// GRIP_R vise le milieu du fusil (boîtier de culasse), pas la poignée
// pistolet toute proche du corps — plus cohérent visuellement pour toutes
// les armes (pas juste l'AK) qui n'ont pas toutes une poignée au même endroit.
// Rotations franches : chaque bras ARRIVE EN BIAIS depuis son épaule (droite
// en bas à droite, gauche en bas à gauche) au lieu de flotter parallèle au
// canon — c'est l'angle qui vend la prise à deux mains.
const GRIP_R = { pos: [0.025, -0.06, -0.06], rot: [0.42, -0.38, 0.1] }; // poignée pistolet
const GRIP_L = { pos: [-0.02, -0.02, -0.38], rot: [0.3, 0.55, -0.12] }; // garde-main
const _fist = new THREE.Vector3();

// Radiocommande de l'avion RC (vue « pilote au sol ») : les poings viennent
// se poser sur les flancs de l'émetteur, pouces vers les manches — même
// compensation du poing que le mode arme, mais dans le repère caméra.
// (Attention : à z≈0.55 devant la caméra, tout ce qui descend sous ~30° de
// l'axe optique sort du champ en FOV 75 — garder l'émetteur vers -0.32.)
// Coudes écartés en bas d'écran, poings convergeant sur les flancs du
// boîtier : les avant-bras arrivent en biais (et pas dressés face à la
// caméra, où ils se liraient comme deux gros panneaux verticaux).
const RC_GRIP_R = { pos: [0.105, -0.33, -0.54], rot: [0.5, 0.47, -0.2] };
const RC_GRIP_L = { pos: [-0.105, -0.33, -0.54], rot: [0.5, -0.47, 0.2] };

// Émetteur : boîtier incliné vers le joueur, deux manches, antenne, diode.
function buildRcTransmitter() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0x2b333f });
  const stickMat = new THREE.MeshLambertMaterial({ color: 0x171c23 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.085, 0.2), bodyMat);
  group.add(box);
  for (const dx of [-0.085, 0.085]) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.085, 6), stickMat);
    stick.position.set(dx, 0.075, 0.02);
    stick.rotation.x = 0.15;
    group.add(stick);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 5), stickMat);
    knob.position.set(dx, 0.117, 0.026);
    group.add(knob);
  }
  // Antenne claire, courte et bien penchée vers l'avant : elle ne doit
  // jamais barrer l'écran quand la caméra suit l'avion dans le ciel.
  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.005, 0.2, 5),
    new THREE.MeshLambertMaterial({ color: 0xb9c2cc })
  );
  antenna.position.set(-0.11, 0.1, -0.14);
  antenna.rotation.x = -0.95;
  group.add(antenna);
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.011, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0x53ff7a })
  );
  led.position.set(0.115, 0.048, 0.06);
  group.add(led);
  // Réduit et posé bas : l'émetteur occupe le bas de l'écran sans jamais
  // cacher le modèle qu'on suit du regard.
  group.scale.setScalar(0.62);
  group.position.set(0, -0.32, -0.55);
  group.rotation.x = 0.72; // plateau des manches tourné vers le regard
  return group;
}

export function createArms(camera) {
  const rightParts = buildArm(1);
  const leftParts = buildArm(-1);
  const right = rightParts.group;
  const left = leftParts.group;
  camera.add(right, left);
  // Cartouche tenue entre les doigts de la main gauche (Kar98k à lunette :
  // poussée par le dessus) ; les autres objets apportés sont posés par weapon.js
  const roundGeo = (() => {
    const etui = new THREE.CylinderGeometry(0.0062, 0.0066, 0.056, 10);
    const balle = new THREE.ConeGeometry(0.0058, 0.024, 10);
    balle.translate(0, 0.04, 0);
    return mergeGeometries([etui, balle]);
  })();
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9a043, metalness: 0.9, roughness: 0.35 });
  const heldRound = new THREE.Mesh(roundGeo, brass);
  // BRAS au-delà du coude : visible seulement quand la main se tend loin devant
  // (roquette enfilée, estoc) — sinon on verrait le bout ouvert de la manche
  const hautBras = {};
  for (const [s, p] of [[1, rightParts], [-1, leftParts]]) {
    const m = hautBras[s] = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.07, 0.34, 20, 1, true).rotateX(-Math.PI / 2).scale(1, 0.88, 1), p.sleeveMat);
    m.position.z = 0.305;
    m.visible = false;
    p.group.add(m);
  }
  for (const m of [heldRound]) {
    m.visible = false;
    m.position.set(0.012, 0.022, HAND_LOCAL_Z - 0.012); // pincée devant le poing
    m.rotation.set(Math.PI / 2, 0, 0.5);
    m.userData.noShadow = true;
    left.add(m);
  }
  let attachedTo = camera; // camera (poses lerpées), holder d'arme ou solRig
  let viewVisible = true;

  // Vue « pilote au sol » de l'avion RC : bras + émetteur vivent dans un
  // sous-groupe dédié, enfant de la caméra.
  const solRig = new THREE.Group();
  camera.add(solRig);
  const rcRadio = buildRcTransmitter();
  rcRadio.visible = false;
  solRig.add(rcRadio);

  // DOIGT D'HONNEUR (arène : deux éliminations d'affilée sur le même
  // adversaire) : un bras gauche à part, majeur dressé, qui monte devant
  // l'écran 1,7 s pendant que la main gauche lâche l'arme.
  const fingerParts = buildArm(-1, { finger: true }), fingerArm = fingerParts.group;
  fingerArm.visible = false;
  camera.add(fingerArm);
  let fingerT = 0;
  // Pose du geste (07/12/2026) : main nue, doigts vers le haut, PAUME VERS
  // SOI (pouce replié sur les doigts, bien visible ; le dos de la main est
  // pour l'adversaire), avant-bras qui arrive en biais du bas à gauche.
  const _fq = new THREE.Quaternion(), _fq2 = new THREE.Quaternion(), _fe = new THREE.Euler();
  const _fv = new THREE.Vector3(), _hand = new THREE.Vector3();
  const _froll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
  function updateFinger(dt) {
    if (fingerT <= 0) return;
    fingerT -= dt;
    const t = 1 - fingerT / 1.7;                                   // 0 → 1
    const up = Math.min(1, t / 0.14) * Math.min(1, (1 - t) / 0.16); // monte, tient, redescend
    const e = up * up * (3 - 2 * up);
    fingerArm.visible = fingerT > 0 && viewVisible;
    left.visible = false;
    // deux coups de poignet secs vers l'adversaire pendant la tenue
    const pump = t > 0.18 && t < 0.78 ? Math.max(0, Math.sin((t - 0.18) * Math.PI * 5)) : 0;
    // Rx ≈ 90° : -z local (doigts) → haut, +y local (dos) → vers l'œil ;
    // Rz : penché, avant-bras vers le bas à gauche
    // + roulis de 180° autour du bras : la PAUME vers soi, pouce visible
    // (le dos de la main est pour l'adversaire — demande de Polo)
    _fq.setFromEuler(_fe.set(1.32 - 0.16 * pump, 0, 0));
    _fq2.setFromEuler(_fe.set(0, 0, -0.42 + 0.05 * pump));
    fingerArm.quaternion.copy(_fq2).multiply(_fq).multiply(_froll);
    // paume posée à gauche du centre, à 40 cm de l'œil ; monte du bas
    _hand.set(-0.075, -0.075 - 0.42 * (1 - e), -0.4 - 0.045 * pump);
    _fv.set(0, 0, HAND_LOCAL_Z).applyQuaternion(fingerArm.quaternion);
    fingerArm.position.copy(_hand).sub(_fv);
    if (fingerT <= 0) { fingerArm.visible = false; left.visible = viewVisible; }
  }

  // Cartouche poussée par le dessus (Kar98k à lunette, balle par balle). Les
  // autres rechargements : `holder.userData.geste` (recharges.js, weapon.js)
  const _rh = [0, 0, 0];
  function parDessus(g, r, t) {
    const key = [[0, g], [0.35, [r[0] - 0.03, r[1] + 0.07, r[2] - 0.1]], [0.6, [r[0] - 0.02, r[1] + 0.02, r[2] - 0.11]], [1, g]];
    let i = 1;
    while (i < key.length - 1 && t > key[i][0]) i++;
    const [t0, a] = key[i - 1], [t1, b] = key[i];
    let k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    k = k * k * (3 - 2 * k);
    for (let j = 0; j < 3; j++) _rh[j] = a[j] + (b[j] - a[j]) * k;
    return _rh;
  }
  // MAIN GAUCHE SUR SA PARTITION : `geste` = { pos, roulis, bras }. Coupé net
  // (tir pendant qu'on glisse des cartouches), la main revient en 0,14 s.
  const suivi = { pos: [0, 0, 0], roulis: 0, bras: 0, k: 0, arme: null };
  const _gg = { pos: [0, 0, 0], rot: [0, 0, 0] };
  function mainGeste(h, grip, dt) {
    const g = h.userData.geste;
    if (suivi.arme !== h.userData.grips) { suivi.arme = h.userData.grips; suivi.k = 0; }
    if (g) {
      for (let j = 0; j < 3; j++) suivi.pos[j] = g.pos[j];
      suivi.roulis = g.roulis; suivi.bras = g.bras; suivi.k = 1;
    } else if (suivi.k > 0) suivi.k = Math.max(0, suivi.k - dt / 0.14);
    if (suivi.k <= 0 || (!g && hold?.l)) return null; // (motoneige : la main retourne droit au guidon)
    const k = suivi.k * suivi.k * (3 - 2 * suivi.k), fut = g ? 0 : h.userData.pompe ?? 0;
    for (let j = 0; j < 3; j++) { const p = grip.pos[j] + (j === 2 ? fut : 0); _gg.pos[j] = p + (suivi.pos[j] - p) * k; _gg.rot[j] = grip.rot[j]; }
    _gg.rot[2] = grip.rot[2] + (suivi.roulis - grip.rot[2]) * k;
    _gg.bras = suivi.bras * k;
    return _gg;
  }

  // IK de l'avant-bras d'une arme blanche (voir update) — repère monde
  const _F = new THREE.Vector3(), _S = new THREE.Vector3(), _D = new THREE.Vector3();
  const _qa = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _qp = new THREE.Quaternion();
  const _Z = new THREE.Vector3(0, 0, -1), _er = new THREE.Euler();
  function ikArm(arm, pv, grip, side, w, point = grip.pos) {
    pv.updateWorldMatrix(true, false);
    _F.fromArray(point);
    if (pv.userData.home) _F.sub(pv.userData.home);
    pv.localToWorld(_F);                                              // poing
    _S.set(side * 0.24, -0.46, 0.12);
    camera.localToWorld(_S);                                          // épaule
    _D.subVectors(_F, _S).normalize();
    pv.getWorldQuaternion(_qp);
    // bras aligné épaule → poing, roulis de la prise conservé
    _qa.setFromUnitVectors(_Z, _D.applyQuaternion(_qr.copy(_qp).invert()));
    _qa.multiply(_qr.setFromEuler(_er.set(0, 0, grip.rot[2])));
    arm.quaternion.slerp(_qa, w);
    // replace l'origine pour garder le poing sur la prise
    _F.fromArray(point);
    if (pv.userData.home) _F.sub(pv.userData.home);
    _D.set(0, 0, HAND_LOCAL_Z).applyQuaternion(arm.quaternion);
    arm.position.copy(_F).sub(_D);
  }

  // MAIN REFERMÉE SUR UNE POIGNÉE (23/12/2026, retour de Polo : la main droite
  // de l'AK et du pompe passait à côté de la poignée, marteau et bâton
  // n'étaient pas serrés). Une prise `tient: { axe, dos, pose }` décrit la main
  // par ce qu'elle tient : `axe` = le long du manche vers le pouce, `dos` =
  // vers où regarde le dos de la main, `pos` = un point de l'axe du manche. La
  // main s'oriente là-dessus et le POIGNET se plie : l'avant-bras garde sa
  // direction (celle de `rot`, ou l'épaule pour une lame au bout d'un pivot).
  const POIGNET = new THREE.Vector3(0, 0, HAND_LOCAL_Z + 0.055);
  const PAUMES = { poignee: new THREE.Vector3(0, -0.036, HAND_LOCAL_Z - 0.056) };
  const paume = (pose) => PAUMES[pose] ??= new THREE.Vector3(...centreManche(pose));
  const PLI_MAX = 1.45; // flexion maximale du poignet (rad)
  const _tX = new THREE.Vector3(), _tY = new THREE.Vector3(), _tZ = new THREE.Vector3(), _tD = new THREE.Vector3(), _tP = new THREE.Vector3(), _tV = new THREE.Vector3();
  const _tM = new THREE.Matrix4(), _tQ = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _Y = new THREE.Vector3(0, 1, 0);
  const _qI = new THREE.Quaternion();
  const poseTenue = { 1: null, [-1]: null };
  const tourMain = { 1: null, [-1]: null }; // angle de la main autour du manche
  function lacherTenue(side) {
    tourMain[side] = null;
    if (!poseTenue[side]) return;
    poseTenue[side] = null;
    const m = (side > 0 ? rightParts : leftParts).hand;
    m.position.set(0, 0, 0); m.quaternion.identity();
    poseHand(poseMain);
  }
  // `versEpaule` 0..1 : direction de l'avant-bras, de `rot` à l'épaule
  function tenir(arm, side, grip, host, pv, versEpaule) {
    const t = grip.tient, parts = side > 0 ? rightParts : leftParts, main = parts.hand, C = paume(t.pose), mb = side * (lireManche(t.pose)?.b ?? 0);
    const doigts = t.doigts ?? t.pose; // (`doigts` : la main s'ouvre sans changer de prise — jeuCouteau.js)
    if (poseTenue[side] !== doigts) { poseTenue[side] = doigts; parts.poser(doigts); }
    _tX.fromArray(t.axe).normalize().multiplyScalar(-side); // (pouce côté −x à droite)
    _tY.fromArray(t.dos); _tY.addScaledVector(_tX, -_tY.dot(_tX)).normalize();
    _tZ.crossVectors(_tX, _tY);
    _tQ.setFromRotationMatrix(_tM.makeBasis(_tX, _tY, _tZ));
    if (mb) _tQ.multiply(_qb.setFromAxisAngle(_Y, mb));
    _tP.fromArray(grip.pos);
    if (pv) _tP.sub(pv.userData.home);
    _tP.sub(_tV.copy(C).sub(POIGNET).applyQuaternion(_tQ)); // poignet, repère de l'hôte
    _tD.set(0, 0, 1).applyEuler(_er.set(...grip.rot));
    if (versEpaule > 0) {
      host.updateWorldMatrix(true, false);
      _tV.set(side * 0.27, -0.5, 0.1);
      host.worldToLocal(camera.localToWorld(_tV)).sub(_tP).normalize();
      _tD.lerp(_tV, versEpaule).normalize();
    }
    // LAME AU BOUT D'UN PIVOT : la main tourne autour du manche jusqu'à ce que le
    // poignet soit dans le prolongement de l'avant-bras (il cassait vers
    // l'intérieur) — tout le temps, y compris en plein coup : un angle borné faisait
    // sauter l'avant-bras au milieu des balayages
    // PRISE DE SABRE (`sabre` : épée, couteau, dagues, lance — la lame part
    // devant, presque dans l'axe du bras) : le manche traverse la paume en
    // biais ; pendant le coup, la main suit l'avant-bras, pas la lame
    if (t.fixe) tourMain[side] = null; // la main garde son orientation, liée au pivot
    else if (t.sabre) {
      const w = Math.min(1, pv.quaternion.angleTo(pv.userData.repos ?? _qI) / 0.7); // (écart à la pose de repos)
      if (w > 0) {
        _tQ.slerp(_qa.setFromUnitVectors(_Z, _tV.copy(_tD).negate()).multiply(_qr.setFromEuler(_er.set(0, 0, grip.rot[2]))), w);
        _tX.set(1, 0, 0).applyQuaternion(_tQ); _tZ.set(0, 0, 1).applyQuaternion(_tQ);
      }
      _tP.fromArray(grip.pos).sub(pv.userData.home).sub(_tV.copy(C).sub(POIGNET).applyQuaternion(_tQ));
    } else if (pv || t.libre) {
      const vise = Math.atan2(_tV.copy(_tZ).cross(_tD).dot(_tX), _tZ.dot(_tD));
      // manche presque dans l'axe du bras : l'angle n'a plus de sens, on l'y amène en douceur
      const net = Math.min(1, Math.max(0.06, _tV.copy(_tD).addScaledVector(_tX, -_tD.dot(_tX)).length() / 0.4));
      const ecart = tourMain[side] == null ? vise : tourMain[side] + Math.atan2(Math.sin(vise - tourMain[side]), Math.cos(vise - tourMain[side])) * net;
      tourMain[side] = ecart;
      _tV.copy(_tX);
      _tY.applyAxisAngle(_tV, ecart); _tZ.applyAxisAngle(_tV, ecart);
      if (globalThis.__mainsLog) console.log('tour', ecart.toFixed(2), 'pli', _tD.angleTo(_tZ).toFixed(2)); //
      _tQ.setFromRotationMatrix(_tM.makeBasis(_tX, _tY, _tZ));
      if (mb) _tQ.multiply(_qb.setFromAxisAngle(_Y, mb));
      _tP.fromArray(grip.pos);
      if (pv) _tP.sub(pv.userData.home);
      _tP.sub(_tV.copy(C).sub(POIGNET).applyQuaternion(_tQ));
    }
    _tX.set(1, 0, 0).applyQuaternion(_tQ); _tZ.set(0, 0, 1).applyQuaternion(_tQ);
    const pli = _tD.angleTo(_tZ); if (globalThis.__mainsLog) globalThis.__pli = [side, +pli.toFixed(2)];
    if (pli > PLI_MAX) _tD.lerpVectors(_tZ, _tD, PLI_MAX / pli).normalize();
    // l'avant-bras suit le roulis de la main par la plus courte rotation (projeter
    // l'axe du pouce le retournait d'un coup quand le manche passait dans l'axe du bras)
    arm.quaternion.setFromUnitVectors(_tZ, _tD).multiply(_tQ);
    arm.position.copy(_tP).sub(_tV.copy(POIGNET).applyQuaternion(arm.quaternion));
    main.quaternion.copy(arm.quaternion).invert().multiply(_tQ);
    main.position.copy(POIGNET).sub(_tV.copy(POIGNET).applyQuaternion(main.quaternion));
  }

  // MAIN QUI PORTE LE GARDE-MAIN (28/12/2026) : posé dans la paume, les doigts passent dessous en travers et
  // remontent sur l'autre flanc, le pouce reste sur le sien. `w` 1 → 0 : la main s'en va vers son geste.
  const SOUS = new THREE.Vector3(0, -0.0135, HAND_LOCAL_Z - 0.03), QG = (() => {
    const f = new THREE.Vector3(0.66, 0.1, -0.75).normalize(), y = new THREE.Vector3(-0.12, -1, 0), z = f.clone().negate(); y.addScaledVector(z, -y.dot(z)).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
  })();
  function porter(grip, w, dz) {
    if (!leftParts.rig || w <= 0) { lacherTenue(-1); return; }
    const pose = w > 0.45 ? 'garde' : 'grip', main = leftParts.hand; if (poseTenue[-1] !== pose) { poseTenue[-1] = pose; leftParts.poser(pose); }
    _tP.set(0, grip.fut, grip.pos[2] + 0.02 + dz).sub(_tV.copy(SOUS).sub(POIGNET).applyQuaternion(QG)); // poignet voulu
    _tV.copy(POIGNET).applyQuaternion(left.quaternion).add(left.position); _tP.lerpVectors(_tV, _tP, w);
    left.position.copy(_tP).sub(_tV.copy(POIGNET).applyQuaternion(left.quaternion));
    main.quaternion.identity().slerp(_qp.copy(left.quaternion).invert().multiply(QG), w);
    main.position.copy(POIGNET).sub(_tV.copy(POIGNET).applyQuaternion(main.quaternion));
  }

  // TENIR UN OBJET DU MONDE (guidon de motoneige…) avec les bras de la vue
  // subjective — les MÊMES que ceux qui tiennent l'arme, plus jamais ceux de
  // l'avatar à côté (Polo : « je vois les mains du personnage ET les mains
  // qui tiennent les armes »). `hold` = { l, r : [x, y, z] monde (ou null),
  // axe : [x, y, z] monde = axe de la poignée }. Le poing se pose paume à
  // plat sur la poignée, l'avant-bras arrive de l'épaule.
  const GUIDON = 'manche:0.017:0';
  let hold = null, poseMain = 'grip';
  const bijouxBras = [];
  const _hT = new THREE.Vector3(), _hS = new THREE.Vector3(), _hX = new THREE.Vector3(), _hY = new THREE.Vector3(), _hZ = new THREE.Vector3();
  const _hM = new THREE.Matrix4(), _hQ = new THREE.Quaternion();
  function poseHand(pose) { // refermée sur une poignée, 'grip' sur une arme, 'repos' les mains vides
    if (!poseTenue[1]) rightParts.poser(pose);
    if (!poseTenue[-1]) leftParts.poser(pose);
  }
  function holdArm(arm, side, p, axe) {
    if (arm.parent !== camera) camera.add(arm);
    const k = viewmodelK() || 1;
    camera.worldToLocal(_hT.fromArray(p));
    _hT.x /= k; _hT.y /= k; // (les objets portés par la caméra sont écrasés de k : fov.js)
    _hS.set(side * 0.25, -0.5, 0.16);
    _hZ.subVectors(_hS, _hT).normalize(); // +z du bras : du poing vers l'épaule
    _hX.fromArray(axe).applyQuaternion(_hQ.copy(camera.quaternion).invert());
    _hX.addScaledVector(_hZ, -_hX.dot(_hZ)).normalize();
    _hY.crossVectors(_hZ, _hX);
    if (_hY.y < 0) { _hX.negate(); _hY.negate(); } // dos de la main vers le haut
    arm.quaternion.setFromRotationMatrix(_hM.makeBasis(_hX, _hY, _hZ));
    _hS.set(...centreManche(GUIDON)).applyQuaternion(arm.quaternion); // (la poignée passe dans le poing)
    arm.position.copy(_hT).sub(_hS);
    arm.visible = viewVisible;
  }

  let bobTime = 0;
  const cur = {
    r: { pos: new THREE.Vector3(...RIGHT_POSES.idle.pos), rot: new THREE.Euler(...RIGHT_POSES.idle.rot) },
    l: { pos: new THREE.Vector3(...mirror(RIGHT_POSES.idle).pos), rot: new THREE.Euler(...mirror(RIGHT_POSES.idle).rot) },
  };

  function lerpTo(cur3, target, k) {
    cur3.pos.x += (target.pos[0] - cur3.pos.x) * k;
    cur3.pos.y += (target.pos[1] - cur3.pos.y) * k;
    cur3.pos.z += (target.pos[2] - cur3.pos.z) * k;
    cur3.rot.x += (target.rot[0] - cur3.rot.x) * k;
    cur3.rot.y += (target.rot[1] - cur3.rot.y) * k;
    cur3.rot.z += (target.rot[2] - cur3.rot.z) * k;
  }

  // mode : 'weapon' | 'boombox' | 'jetpack' | 'radiocommande' | 'idle'
  // weaponHolder : le groupe THREE de l'arme (weapon.js), lu en direct en
  // mode 'weapon' pour un calage parfait avec le recul/balancement/recharge.
  function update(dt, mode, isMoving, weaponHolder) {
    const k = 1 - Math.exp(-9 * dt);
    const jetpackActive = mode === 'jetpack';
    const boomboxActive = mode === 'boombox';
    const rcActive = mode === 'radiocommande';
    rcRadio.visible = rcActive;
    heldRound.visible = hautBras[1].visible = hautBras[-1].visible = false; // (le mode arme les rallume)
    // La radio se porte d'une seule main : le bras droit reste totalement
    // hors champ, le gauche est tendu vers l'extérieur.
    right.visible = viewVisible && !boomboxActive;
    left.visible = viewVisible;
    rightParts.jetGear.visible = jetpackActive;
    leftParts.jetGear.visible = jetpackActive;
    for (const flash of [rightParts.flash, leftParts.flash]) {
      flash.material.opacity = Math.max(0, flash.material.opacity - dt * 18);
      const s = 0.8 + flash.material.opacity * 0.8;
      flash.scale.setScalar(s);
    }

    const tient = !!hold && !rcActive && !(mode === 'weapon' && weaponHolder);
    const pm = tient ? GUIDON : RIGHT_POSES[mode] && mode !== 'idle' && mode !== 'run' || mode === 'weapon' || rcActive ? 'grip' : 'repos';
    if (pm !== poseMain) { poseMain = pm; poseHand(pm); }
    if (mode !== 'weapon' || !weaponHolder) { lacherTenue(1); lacherTenue(-1); }
    if (hold) camera.updateWorldMatrix(true, false);

    if (rcActive) {
      // Mains verrouillées sur les flancs de la radiocommande.
      if (attachedTo !== solRig) {
        solRig.add(right, left);
        attachedTo = solRig;
      }
      // Compense le zoom de la vue « pilote au sol » : écraser x et y par
      // 1/zoom en gardant z (la profondeur) rend la projection écran de
      // CHAQUE point identique au rendu sans zoom (x·f·zoom/z inchangé) —
      // bras et manette gardent taille et place quand la caméra zoome.
      const z = camera.zoom || 1;
      solRig.scale.set(1 / z, 1 / z, 1);
      for (const [arm, grip] of [[right, RC_GRIP_R], [left, RC_GRIP_L]]) {
        arm.rotation.set(...grip.rot);
        _fist.set(0, 0, HAND_LOCAL_Z).applyEuler(arm.rotation);
        arm.position.set(grip.pos[0] - _fist.x, grip.pos[1] - _fist.y, grip.pos[2] - _fist.z);
      }
      return;
    }

    if (mode === 'weapon' && weaponHolder) {
      // Les mains deviennent de VRAIS enfants du porte-arme (repères locaux
      // GRIP_R/GRIP_L, à l'échelle interne de holder — voir buildAkModel dans
      // weapon.js) : elles héritent alors automatiquement de tout ce que fait
      // holder chaque frame (bob, recul au tir, plongeon de rechargement,
      // coup de marteau) sans aucun calcul de synchro à maintenir ici.
      attachedTo = weaponHolder;
      // On positionne l'ORIGINE du groupe bras pour que le POING (bout du
      // bras, à HAND_LOCAL_Z le long de son axe TOURNÉ) tombe pile sur le
      // point de préhension — la rotation du bras est donc libre.
      // Une arme peut imposer SES prises (akimbo : chaque main sur son
      // pistolet) via holder.userData.grips, sinon prises fusil par défaut.
      // Armes blanches : `on` accroche la main au PIVOT de sa lame (melee.js,
      // prise exprimée dans le repère du porte-arme, pivot au repos sans
      // rotation) ; `cam` la laisse en garde sur la caméra.
      const jeu = weaponHolder.userData?.jeu; // le joueur s'amuse avec son couteau (jeuCouteau.js)
      const custom = jeu ? { r: jeu.prise, l: weaponHolder.userData.grips.l } : weaponHolder.userData?.grips;
      const pivots = weaponHolder.userData?.pivots;
      for (const [arm, grip] of [[right, custom?.r ?? GRIP_R], [left, custom?.l ?? GRIP_L]]) {
        const pv = grip.on ? pivots?.[grip.on] : null;
        const host = grip.cam ? camera : pv ?? weaponHolder;
        if (arm.parent !== host) host.add(arm);
        const cote = arm === right ? 1 : -1;
        // main gauche sur la poignée d'un pistolet : elle la quitte pour aller chercher le chargeur, ou pour courir / tenir un guidon
        const quitte = arm === left && !pv && !grip.cam && grip.tient && weaponHolder.userData.reloadKind !== 'roquette' && ((weaponHolder.userData.oneHand ?? 0) > 0.02 || weaponHolder.userData.geste || suivi.k > 0.01);
        if (grip.tient && !quitte) {
          const rl = weaponHolder.userData.reload ?? -1;
          if (arm === left) heldRound.visible = false;
          if (pv) hautBras[cote].visible = pv.position.z < pv.userData.home.z - 0.12;
          else if (grip.long) hautBras[cote].visible = true;
          if (arm === left && rl >= 0 && weaponHolder.userData.reloadKind === 'roquette') { hautBras[-1].visible = true; tenir(arm, cote, mainRoquette(grip, rl), host, null, 1); }
          else tenir(arm, cote, grip, host, pv, pv ? 1 : Math.max(rl >= 0 ? 0.32 * Math.sin(Math.PI * rl) ** 2 : 0, 0.6 * (weaponHolder.userData.bascule ?? 0)));
          if (jeu && arm === right) jeu.apres(pv, rightParts);
          if (grip.cam) { bobTime += dt * (isMoving ? 4.5 : 0.8); arm.position.y += Math.abs(Math.cos(bobTime)) * (isMoving ? 0.012 : 0.003); } // garde : elle respire, suit la course
          continue;
        }
        const porte = arm === left && grip.fut != null && !pv; // (la main gauche porte le garde-main : porter())
        if (!porte) lacherTenue(cote);
        arm.rotation.set(...grip.rot);
        // RECHARGEMENT balle par balle : le pouce au-dessus de la culasse à
        // chaque cartouche
        let gp = grip.pos;
        const rl = weaponHolder.userData.reload ?? -1;
        const rk = weaponHolder.userData.reloadKind;
        if (arm === left && rl >= 0 && !pv && !grip.cam && rk) {
          gp = parDessus(grip.pos, custom?.r?.ref ?? (custom?.r ?? GRIP_R).pos, rl);
        }
        if (arm === left) {
          heldRound.visible = rl >= 0 && rk === 'top' && rl > 0.06 && rl < 0.56;
        }
        const gst = arm === left && !pv && !grip.cam ? mainGeste(weaponHolder, grip, dt) : null;
        if (gst) {
          arm.rotation.set(...gst.rot);
          _fist.set(0, 0, HAND_LOCAL_Z).applyEuler(arm.rotation);
          arm.position.set(gst.pos[0] - _fist.x, gst.pos[1] - _fist.y, gst.pos[2] - _fist.z);
          if (gst.bras > 0.001) ikArm(arm, weaponHolder, gst, -1, gst.bras * 0.8, gst.pos);
          hautBras[-1].visible = true;
          if (porte) porter(grip, 1 - suivi.k, 0);
          continue;
        }
        const fut = arm === left ? weaponHolder.userData.pompe ?? 0 : 0; // la main suit la pompe
        _fist.set(0, 0, HAND_LOCAL_Z).applyEuler(arm.rotation);
        arm.position.set(gp[0] - _fist.x, gp[1] - _fist.y, gp[2] - _fist.z + fut);
        // Les avant-bras suivent le déplacement animé sans déplacer le point de contact.
        if (rl >= 0 && !pv && !grip.cam) {
          const weight = Math.sin(Math.PI * rl) ** 2;
          ikArm(arm, weaponHolder, grip, arm === left ? -1 : 1,
            weight * (arm === left ? 0.58 : 0.32), gp);
        }
        // Sprint tactique : la main gauche lâche l'arme (elle glisse vers
        // le bas puis sort du champ), l'arme ne tient plus que par la droite
        const one = weaponHolder.userData.oneHand ?? 0;
        if (arm === left && one > 0 && !pv && !grip.cam) {
          if (hold?.l && one > 0.5) { holdArm(left, -1, hold.l, hold.axe); continue; } // (motoneige : la gauche garde le guidon)
          arm.position.y -= one * 0.22; arm.position.z += one * 0.3;
          arm.visible = arm.visible && one < 0.55;
          if (porte) lacherTenue(-1);
        } else if (porte) porter(grip, rl >= 0 && rk ? 0 : 1, fut);
        if (pv) {
          arm.position.sub(pv.userData.home);
          // En plein geste, l'avant-bras ne tourne pas avec la lame : il
          // pointe de l'ÉPAULE vers le poing (IK minimale), seuls poignet
          // et lame pivotent. Mélangé à la prise de repos selon l'écart du
          // pivot (aucun changement à l'arrêt).
          const w = Math.min(1, 2 * Math.acos(Math.min(1, Math.abs(pv.quaternion.w))) / 0.35 +
            pv.position.distanceTo(pv.userData.home) / 0.06);
          if (w > 0.001) ikArm(arm, pv, grip, arm === right ? 1 : -1, w);
        } else if (grip.cam) { // garde : respire à peine, suit le balancement de course
          bobTime += dt * (isMoving ? 4.5 : 0.8);
          arm.position.y += Math.abs(Math.cos(bobTime)) * (isMoving ? 0.012 : 0.003);
        }
      }
      return;
    }

    if (attachedTo !== camera || right.parent !== camera || left.parent !== camera) {
      camera.add(right, left);
      attachedTo = camera;
    }

    if (hold) {
      if (hold.r) holdArm(right, 1, hold.r, hold.axeR ?? hold.axe); else right.visible = false; // (axeR : la massette, le burin dans l'autre main)
      if (hold.l) holdArm(left, -1, hold.l, hold.axe); else left.visible = false;
      return;
    }

    // Au repos les bras tombent le long du corps (hors champ) ; ils ne
    // remontent que pour courir ou tenir quelque chose.
    const target = RIGHT_POSES[mode] ? mode : (isMoving ? 'run' : 'idle');
    lerpTo(cur.r, RIGHT_POSES[target], k);
    lerpTo(cur.l, mirror(RIGHT_POSES[target]), k);

    // En vol, les deux mains restent verrouillées sur leurs manettes : aucun
    // pompage de course, aucun balancement lié à la vitesse du joueur.
    if (jetpackActive || boomboxActive) {
      right.position.copy(cur.r.pos);
      right.rotation.copy(cur.r.rot);
      left.position.copy(cur.l.pos);
      left.rotation.copy(cur.l.rot);
      return;
    }

    bobTime += dt * (isMoving ? 9 : 1.6);
    // Pompage de course en OPPOSITION DE PHASE, surtout avant/arrière (z)
    // comme un vrai jogging, avec un peu de vertical — presque rien à l'arrêt.
    const amp = isMoving ? 1 : 0.12;
    const swing = Math.sin(bobTime);
    const zR = swing * 0.085 * amp, zL = -zR;
    const yR = Math.cos(bobTime * 2) * 0.015 * amp;

    right.position.set(cur.r.pos.x, cur.r.pos.y + yR, cur.r.pos.z + zR);
    right.rotation.set(cur.r.rot.x + swing * 0.22 * amp, cur.r.rot.y, cur.r.rot.z);
    left.position.set(cur.l.pos.x, cur.l.pos.y - yR, cur.l.pos.z + zL);
    left.rotation.set(cur.l.rot.x - swing * 0.22 * amp, cur.l.rot.y, cur.l.rot.z);
  }

  // les bras du personnage choisi (mains.js) dès que son fichier est là
  suivreMains((S) => {
    if (!S) { for (const p of [rightParts, leftParts, fingerParts]) p.replier(); return; }
    for (const p of [rightParts, leftParts, fingerParts]) p.habiller(S);
    for (const m of Object.values(hautBras)) m.scale.setScalar(0); // (sa manche est assez longue)
  });

  return {
    update(...args) { update(...args); updateFinger(args[0]); },
    flipOff() { fingerT = 1.7; },
    setHold(h) { hold = h || null; },
    // bijoux de Séraphine aux poignets (world/bijoux.js) : bracelet à droite ; à gauche la
    // montre au cadran fumé prend la place de la montre tactique
    setBijoux(bj) {
      const M = new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));
      [[1, right, braceletGeo], [2, left, montreGeo]].forEach(([bit, bras, geo], i) => {
        if (bj & bit && !bijouxBras[i]) {
          const m = bijouxBras[i] = new THREE.Mesh(geo().clone().applyMatrix4(new THREE.Matrix4().makeScale(0.061, 0.056, 0.05)).applyMatrix4(M).translate(0, 0, HAND_LOCAL_Z + 0.152), matiereCristal());
          m.userData.noShadow = true; m.frustumCulled = false; m.name = i ? 'bras-montre' : 'bras-bracelet'; bras.add(m);
        }
        if (bijouxBras[i]) bijouxBras[i].visible = !!(bj & bit);
      });
    },
    // lumière d'appoint des bras (voir ARM_FILL)
    setFill(v) { ARM_FILL.value = v; },
    setVisible(v) {
      viewVisible = Boolean(v);
      right.visible = viewVisible;
      left.visible = viewVisible;
      if (!viewVisible) fingerArm.visible = false;
    },
    getJetpackMuzzles() {
      camera.updateWorldMatrix(true, true);
      return [rightParts.muzzle, leftParts.muzzle]
        .map((muzzle) => muzzle.getWorldPosition(new THREE.Vector3()));
    },
    pulseJetpackGuns() {
      for (const flash of [rightParts.flash, leftParts.flash]) {
        flash.material.opacity = 1;
        flash.rotation.z = Math.random() * Math.PI;
      }
    },
  };
}
