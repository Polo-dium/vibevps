// MAINS ET BRAS DE LA PREMIÈRE PERSONNE (28/12/2026, Polo : « tu reprends celles du militaire français ») :
// les vrais bras des personnages de Polo (tools/pilotes/mains.py → avatars/mains_<nom>.glb), doigts articulés,
// à la place des mains sculptées d'arms.js, qui restent le repli tant que le fichier n'est pas là.
// Repère du fichier : x vers le bout des doigts, y vers le pouce, z sort de la paume, origine au poignet, main
// GAUCHE ; la droite est son miroir. Repère du bras (arms.js) : −z vers les doigts, +y dos de la main.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { chargerScene } from '../render/glb.js';
import { detail } from '../render/detail.js';

export const Z_POIGNET = -0.35 + 0.055; // (HAND_LOCAL_Z + le pli du poignet)
const promesses = {};
/** scène du fichier, ou null s'il manque */
export function chargerMains(nom) {
  return (promesses[nom] ??= chargerScene(`/avatars/mains_${nom}.glb`).catch((e) => { console.warn('🧤 Mains non chargées :', e?.message); promesses[nom] = null; return null; }));
}

// ---------- gestes (PUR : angles absolus des phalanges sous l'horizontale, écart, points du pouce) ----------
// mesures d'une main : J[doigt][0..3] (articulations, 0 = pouce), r[doigt][0..2] (rayons)
export const lireManche = (pose) => { const [n, r, b] = pose.split(':'); return n === 'manche' ? { r: +(r ?? 0.018), b: +(b ?? 0) } : null; };
// centre du manche dans le repère de la main : contre la paume, sous les jointures
const manche = (m) => ({ x: 0.087, z: 0.0125 + m.r });
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function fermer(J, r, m) { // chaque phalange se plie jusqu'à toucher le cuir
  const c = manche(m), cx = c.x + J[0][1] * Math.tan(m.b), out = [];
  let x = J[0][0], z = J[0][2], a = 0.1;
  for (let j = 0; j < 3; j++) {
    const l = dist(J[j], J[j + 1]), d = m.r + r[j] - 0.0015, max = a + (j ? 1.7 : 1.5);
    for (; a < max; a += 0.02) {
      const ux = Math.cos(a + 0.02), uz = Math.sin(a + 0.02), t = Math.max(0, Math.min(l, (cx - x) * ux + (c.z - z) * uz));
      if (Math.hypot(x + ux * t - cx, z + uz * t - c.z) < d) break;
    }
    out.push(a); x += Math.cos(a) * l; z += Math.sin(a) * l;
  }
  return out;
}
/** pose → { doigts : [index…auriculaire][3 angles], ecart : [4], pouce : [3 points visés] } ; `droite` : l'index vise la détente */
export function geste(pose, droite, M) {
  if (pose.includes('>')) { // « A>B@k » : à mi-chemin entre deux gestes (jeuCouteau.js)
    const [a, r] = pose.split('>'), [b, k] = r.split('@'), A = geste(a, droite, M), B = geste(b, droite, M), mix = (x, y) => (Array.isArray(x) ? x.map((v, i) => mix(v, y[i])) : x + (y - x) * +k);
    return { doigts: mix(A.doigts, B.doigts), ecart: mix(A.ecart, B.ecart), pouce: mix(A.pouce, B.pouce) };
  }
  const m = lireManche(pose), P = (x, y, z) => [-0.295 - z, -x, -y]; // (points notés dans le repère du bras droit)
  const doigts = [], ecart = [];
  for (let i = 0; i < 4; i++) {
    const detente = (pose === 'grip' && droite || pose === 'poignee') && i === 0;
    doigts.push(pose === 'bird' ? (i === 1 ? [-0.06, -0.04, -0.02] : [1.5, 2.9, 3.7])
      : pose === 'fist' ? [1.35, 2.75, 3.6]
        : pose === 'repos' ? [0.34 + i * 0.09, 0.95 + i * 0.12, 1.4 + i * 0.13]
          : pose === 'garde' ? [0.12 + i * 0.03, 1.3, 1.75]
          : pose === 'ouverte' ? [0.1 + i * 0.07, 0.4 + i * 0.1, 0.68 + i * 0.1] // la lame est en l'air
          : pose === 'telephone' ? [0.2 + i * 0.05, 0.5 + i * 0.07, 0.95 + i * 0.08] // à plat derrière l'appareil (pliable.js)
          : pose === 'index' ? (i ? [0.95 + i * 0.1, 1.95 + i * 0.06, 2.6] : [0.02, 0.2, 0.42]) // elle tourne autour de l'index
          : pose === 'poignee' ? (detente ? [0.16, 0.55, 1.0] : [0.4, 1.72, 2.7])
            : m ? fermer(M.J[i + 1], M.r[i + 1], m)
              : detente ? [0.2, 0.75, 1.25] : [0.55 + i * 0.05, 1.6 + i * 0.04, 2.55]);
    ecart.push((1.5 - i) * (pose === 'bird' && i !== 1 ? 0 : pose === 'repos' ? 0.05 : 0.02));
  }
  let pouce;
  if (m) {
    const c = manche(m), t = M.r[0][1], autour = (y, d, a) => [c.x - Math.cos(a) * d + y * Math.tan(m.b), y, c.z + Math.sin(a) * d];
    pouce = [autour(0.043, m.r + t, 0.35), autour(0.041, m.r + t + 0.003, 1.25), autour(0.024, m.r + t + 0.012, 2.05)];
  } else if (pose === 'poignee') pouce = [P(-0.04, -0.03, -0.346), P(-0.038, -0.055, -0.37), P(-0.034, -0.058, -0.398)];
  else if (pose === 'garde') pouce = [[0.05, 0.052, 0.018], [0.06, 0.057, 0.055], [0.07, 0.05, 0.085]]; // debout contre le flanc du garde-main
  else if (pose === 'telephone') pouce = [[0.046, 0.05, 0.026], [0.07, 0.058, 0.044], [0.095, 0.05, 0.047]]; // il passe devant le bord
  else if (pose === 'ouverte' || pose === 'index') pouce = [[0.045, 0.058, 0.014], [0.07, 0.078, 0.022], [0.092, 0.084, 0.03]];
  else if (pose === 'grip' || pose === 'repos') pouce = [P(-0.043, -0.014, -0.354), P(-0.041, -0.022, -0.384), P(-0.026, -0.027, -0.408)];
  else pouce = [P(-0.044, -0.024, -0.348), P(-0.036, -0.043, -0.37), P(-0.013, -0.05, -0.38)];
  return { doigts, ecart, pouce };
}

// ---------- squelette ----------
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _av = new THREE.Quaternion(), _r = new THREE.Quaternion();
const REPERE = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, -1, 0, -1, 0, 0, Z_POIGNET, 0, 0, 0, 1); // fichier → bras gauche
const cadre = (droite) => { const g = new THREE.Group(), f = new THREE.Group(); if (droite) g.scale.x = -1; f.matrixAutoUpdate = false; f.matrix.copy(REPERE); g.add(f); return [g, f]; };

const mats = new Map();
function matiere(src, habiller) {
  const cle = src.uuid + detail.high; if (mats.has(cle)) return mats.get(cle);
  const m = habiller(detail.high ? src : new THREE.MeshLambertMaterial({ map: src.map, normalMap: src.normalMap }));
  m.normalScale = new THREE.Vector2(0.9, 0.9); m.defines = { ...(m.defines ?? {}), NO_SNOW: '' };
  mats.set(cle, m); return m;
}

/** un bras dans le repère d'arms.js : `bras` (groupe à poser dans le bras), `main` (groupe à poser dans la main,
 *  qui plie au poignet), `poser(pose)` ; `habiller(matière)` : lumière d'appoint de la vue subjective */
export function creerBras(scene, droite, habiller = (m) => m.clone()) {
  const S = clone(scene), [bras, fb] = cadre(droite), [main, fm] = cadre(droite); bras.name = 'bras-perso'; main.name = 'main-perso';
  let peau = null; S.traverse((o) => { if (o.isSkinnedMesh) peau = o; });
  const os = Object.fromEntries(peau.skeleton.bones.map((b) => [b.name, b])), M = os.Main.userData;
  fm.add(os.Main); fb.add(os.Bras, peau);
  peau.material = matiere(peau.material, habiller); peau.frustumCulled = false; peau.userData.vmPeau = true; peau.receiveShadow = false;
  const D = Array.from({ length: 5 }, (_, f) => [0, 1, 2].map((i) => os[`D${f}${i}`])), repos = D.map((d) => d.map((b) => b.quaternion.clone()));
  let vue = null;
  return { bras, main, peau, matiere: peau.material, doigts: D,
    poser(pose) {
      if (pose === vue) return; vue = pose;
      const g = geste(pose, droite, M);
      for (let f = 1; f < 5; f++) {
        const e = g.ecart[f - 1], ce = Math.cos(e), se = Math.sin(e); _av.identity();
        for (let i = 0; i < 3; i++) {
          const a = g.doigts[f - 1][i], ca = Math.cos(a), sa = Math.sin(a);
          _x.set(ca * ce, ca * se, sa); _z.set(-sa * ce, -sa * se, ca); _y.crossVectors(_z, _x);
          _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
          D[f][i].quaternion.copy(_av).invert().multiply(_q); _av.copy(_q);
        }
      }
      // pouce : chaque phalange vise son point, sans vriller
      _av.identity(); _p.fromArray(M.J[0][0]);
      for (let i = 0; i < 3; i++) {
        const l = dist(M.J[0][i], M.J[0][i + 1]);
        _q.copy(_av).multiply(repos[0][i]); _x.set(1, 0, 0).applyQuaternion(_q);
        _d.fromArray(g.pouce[i]).sub(_p).normalize();
        _q.premultiply(_r.setFromUnitVectors(_x, _d));
        D[0][i].quaternion.copy(_av).invert().multiply(_q); _av.copy(_q); _p.addScaledVector(_d, l);
      }
    },
  };
}

/** main refermée sur un manche rond et son avant-bras, à poser n'importe où (bâtons de ski, canne à pêche) :
 *  groupe centré SUR le manche — axe du manche = x (pouce vers −x à droite), +y dos de la main, −z doigts.
 *  `vers` : direction du coude dans le repère de ce groupe */
export function brasTenant(scene, droite, rayon, vers, habiller) {
  const b = creerBras(scene, droite, habiller), g = new THREE.Group(), main = new THREE.Group(), av = new THREE.Group(), y = 0.0125 + rayon;
  b.poser(`manche:${rayon}:0`); main.add(b.main); main.position.set(0, y, 0.087 - Z_POIGNET); // (0,087 m du poignet au centre du manche)
  b.bras.position.z = -Z_POIGNET; av.add(b.bras); av.position.set(0, y, 0.087); av.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), vers.clone().normalize());
  g.add(main, av); return { groupe: g, peau: b.peau };
}

/** main et avant-bras dans une pose, origine au POIGNET (repère du bras : −z doigts, +y dos) ; `vers` : le coude */
export function brasPose(scene, droite, pose, vers, habiller) {
  const b = creerBras(scene, droite, habiller), g = new THREE.Group(), av = new THREE.Group();
  b.poser(pose); b.main.position.z = b.bras.position.z = -Z_POIGNET; av.add(b.bras); av.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), vers.clone().normalize());
  g.add(b.main, av); return { groupe: g, peau: b.peau, poser: b.poser };
}

// ---------- la tenue du joueur : une seule source, tout ce qui montre ses mains s'y abonne ----------
let portee = null, voulue = null; const abonnes = new Set();
/** fn(scene) tout de suite si les mains sont là, puis à chaque changement de tenue */
export function suivreMains(fn) { abonnes.add(fn); if (portee) fn(portee); return () => abonnes.delete(fn); }
export async function porterMains(nom) {
  voulue = nom; if (nom === null) { portee = null; for (const f of abonnes) f(null); return true; } // (tenue de ville : bras sculptés)
  const S = await chargerMains(nom); if (voulue !== nom) return false;
  if (!S) { if (!portee) for (const f of abonnes) f(null); return false; } // (repli d'arms.js)
  portee = S; for (const f of abonnes) f(S); return true;
}
