import * as THREE from 'three';
import { carGeometry, carLights, makeCarMaterial } from './carModels.js';
import { hyperLointaine } from './hyperModele.js';
import { f1Lointaine } from './f1Modele.js';
import { gtLointaine } from './gtModele.js';
import { paint } from '../render/sculpt.js';
import { pedaloGeometry, pedaloPalette, SIEGE_PEDALO } from './lacLoisirs.js';
import { makeGlowSprite } from './utils.js';
import { makeVttModel, mainsPilote, PEDALES, PILOTE_Z } from './vttModele.js';
import { SELLE, TEINTES, R as R_MOTO, mainsAuGuidon, makeMotoModel } from './motoModele.js';
import { makeParapente, mainsFreins, OEIL } from './parapente.js';
import { sellette } from './postures.js';
import { EQ_JETPACK, EQ_PARACHUTE, EQ_PEDALO, EQ_ASSIS, EQ_CANNE, EQ_MOTONEIGE, EQ_VTT, EQ_WINGSUIT, EQ_PARAPENTE, EQ_TELEPHONE, CAR_KINDS } from '../player/enginCodes.js';

// ÉQUIPEMENT VISIBLE DES AUTRES (16/12/2026, Polo : « que tout le monde voie
// tout ce qu'on utilise, que ce soit homogène ») — le jetpack se voyait pas
// (un joueur volait les bras ballants), le pédalo non plus, chaque voiture
// devenait un cabriolet gris, un cycliste passait pour un avion (serveur).
// Ici les modèles portés ou montés par un joueur DISTANT ; ils sont posés
// dans la scène et recalés à chaque image sur son groupe (pas enfants de
// l'avatar : `swapIn` remplace le groupe quand l'avatar arrive).

const up = new THREE.Vector3(0, 1, 0);
const tmp = new THREE.Vector3();

// --- Jetpack : dossard, deux bonbonnes rouges, tuyères, sangles, flammes ---
let jetGeo = null;
function jetpackParts() {
  if (jetGeo) return jetGeo;
  const red = new THREE.MeshLambertMaterial({ color: 0xd23b3b });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2a2e36 });
  const strap = new THREE.MeshLambertMaterial({ color: 0x1b1d22 });
  jetGeo = {
    pack: [new THREE.BoxGeometry(0.36, 0.48, 0.12), dark],
    tank: [new THREE.CapsuleGeometry(0.1, 0.36, 4, 10), red],
    nozzle: [new THREE.CylinderGeometry(0.055, 0.085, 0.13, 10), dark],
    strap: [new THREE.BoxGeometry(0.05, 0.5, 0.03), strap],
  };
  return jetGeo;
}
export function makeJetpackModel() {
  const P = jetpackParts();
  const g = new THREE.Group();
  g.name = 'jetpack (joueur distant)';
  const add = ([geo, mat], x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  // repère : dos du personnage, +z = derrière lui (les avatars regardent −z)
  add(P.pack, 0, 0, 0.02);
  const flames = [];
  for (const dx of [-0.15, 0.15]) {
    add(P.tank, dx, 0.02, 0.12);
    add(P.nozzle, dx, -0.3, 0.12);
    add(P.strap, dx * 0.9, 0.06, -0.06).rotation.x = 0.08;
    const f = makeGlowSprite(0xffa24a, 0.55, 0.9);
    f.position.set(dx, -0.52, 0.12);
    f.userData.noShadow = true;
    g.add(f);
    const core = makeGlowSprite(0xfff3c4, 0.25, 1);
    core.position.set(dx, -0.42, 0.12);
    core.userData.noShadow = true;
    g.add(core);
    flames.push(f, core);
  }
  g.userData.flames = flames;
  g.visible = false;
  return g;
}

// --- Parachute : demi-coupole rayée + suspentes (le même que le sien) ---
export function makeParachuteModel() {
  const g = new THREE.Group();
  g.name = 'parachute';
  const geo = new THREE.SphereGeometry(3.2, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.42);
  // caissons rouges et blancs en couleurs de sommets (une seule voile)
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    const white = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 12 + 0.5) % 2 === 1;
    col.set(white ? [0.93, 0.92, 0.88] : [0.91, 0.27, 0.17], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const canopy = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  canopy.scale.y = 0.62;
  g.add(canopy);
  const pts = [];
  for (const [dx, dz] of [[-2.6, 0], [2.6, 0], [0, -2.6], [0, 2.6],
    [-1.9, -1.9], [1.9, 1.9], [-1.9, 1.9], [1.9, -1.9]]) {
    pts.push(new THREE.Vector3(dx, 0.5, dz), new THREE.Vector3(0, -3.6, 0));
  }
  g.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0x2a2e36 })
  ));
  g.visible = false;
  return g;
}

// --- Pédalo à tête de canard (même modèle que le sien) ---
// canne vue des autres : poignée liège + blank carbone de 2,6 m, moulinet
export function makeCanneModel() {
  const g = new THREE.Group();
  const scion = new THREE.Group();
  const blank = new THREE.CylinderGeometry(0.004, 0.014, 2.6, 6);
  blank.translate(0, 1.3, 0);
  scion.add(new THREE.Mesh(blank, new THREE.MeshLambertMaterial({ color: 0x1c2430 })));
  const poignee = new THREE.CylinderGeometry(0.018, 0.018, 0.4, 8);
  poignee.translate(0, 0.05, 0);
  scion.add(new THREE.Mesh(poignee, new THREE.MeshLambertMaterial({ color: 0xb08a5a })));
  const mou = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 10), new THREE.MeshLambertMaterial({ color: 0x9aa2aa }));
  mou.rotation.z = Math.PI / 2;
  mou.position.set(0, 0.12, 0.04);
  scion.add(mou);
  scion.rotation.x = -0.85; // penchée vers l'avant (−z)
  g.add(scion);
  g.userData.scion = scion;
  return g;
}

let pedaloGeo = null;
export function makePedaloModel() {
  pedaloGeo ??= paint(pedaloGeometry(0.05), pedaloPalette());
  const m = new THREE.Mesh(pedaloGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.name = 'pédalo (joueur distant)';
  m.castShadow = true;
  m.visible = false;
  return m;
}

// --- Voiture : le VRAI modèle et la vraie teinte (finesse 1, ~2 k triangles)
export function makeGhostCar(kind, hex) {
  const car = new THREE.Group();
  const im = new THREE.InstancedMesh(carGeometry(kind, 1), makeCarMaterial(), 1);
  im.setMatrixAt(0, new THREE.Matrix4());
  im.setColorAt(0, new THREE.Color(hex));
  im.castShadow = true;
  car.add(im);
  if (kind === 'hyper') hyperLointaine(carLights).then((m) => { if (m) { car.remove(im); car.add(m); } });
  if (kind === 'gt') gtLointaine(hex, carLights).then((m) => { if (m) { car.remove(im); car.add(m); } });
  if (kind === 'f1') f1Lointaine(hex, true).then((m) => { if (m) { car.remove(im); car.add(m); car.userData.maj = (dt) => m.userData.maj?.(dt); } });
  car.visible = false;
  car.userData.key = `${kind}:${hex}`;
  return car;
}
export const carKindOf = (vt) => CAR_KINDS[vt] ?? 'cabrio';

// Recale l'équipement d'un joueur distant `r` (entrée de remotes.js) sur
// son groupe `g` d'après les bits `eq` ; `vry` = cap du pédalo.
export function updateEquipment(scene, r, g, eq, vry, nowSec, vpx = 0, vrz = 0) {
  // jetpack sur le dos
  if (eq & EQ_JETPACK && !r.jetpack) { r.jetpack = makeJetpackModel(); scene.add(r.jetpack); }
  if (r.jetpack) {
    r.jetpack.visible = Boolean(eq & EQ_JETPACK);
    if (r.jetpack.visible) {
      const s = g.scale.y || 1;
      tmp.set(0, 1.22 * s, 0.17).applyAxisAngle(up, g.rotation.y);
      r.jetpack.position.copy(g.position).add(tmp);
      r.jetpack.rotation.set(0, g.rotation.y, 0);
      // flammes qui battent (deux fréquences : pas de clignotement régulier)
      const k = 0.75 + 0.25 * Math.sin(nowSec * 41 + (r.flick ??= Math.random() * 10)) * Math.sin(nowSec * 17.3);
      r.jetpack.userData.flames.forEach((f, i) => {
        const b = i % 2 ? 0.25 : 0.55;
        f.scale.set(b * k, b * (1.4 + 0.6 * k), 1);
      });
    }
  }
  // téléphone en main (ui/telephone.js) : le geste des passants
  const tel = Boolean(eq & EQ_TELEPHONE); if ((tel !== !!r.tel || (tel && r.telDe !== r.human)) && r.human?.setProp) { r.tel = tel; r.telDe = r.human; // (l'avatar remplace l'humain sculpté en route)
    r.human.setProp(tel ? 'phone' : null); if (tel) g.userData.clip = 'sms'; else if (g.userData.clip === 'sms') g.userData.clip = null; }
  // canne à pêche : tenue de la main droite, scion vers l'avant et le haut
  if (eq & EQ_CANNE && !r.canne) { r.canne = makeCanneModel(); scene.add(r.canne); }
  if (r.canne) {
    r.canne.visible = Boolean(eq & EQ_CANNE);
    if (r.canne.visible) {
      const s = g.scale.y || 1;
      tmp.set(0.26, 1.02 * s, -0.25).applyAxisAngle(up, g.rotation.y);
      r.canne.position.copy(g.position).add(tmp);
      r.canne.rotation.set(0, g.rotation.y, 0);
      r.canne.userData.scion.rotation.x = -0.85 + Math.sin(nowSec * 1.3 + (r.flick ??= Math.random() * 10)) * 0.03;
    }
  }
  // voile au-dessus de la tête
  const para = Boolean(eq & EQ_PARAPENTE), rond = Boolean(eq & EQ_PARACHUTE) && !para;
  // parapente : la vraie voile, le pilote assis dans sa sellette, les mains aux freins (déduits du virage)
  if (para && !r.para) { r.para = makeParapente(); r.paraB = 0; r.paraY = vry; scene.add(r.para); }
  if (r.para) {
    r.para.visible = para;
    if (para) {
      const d = Math.atan2(Math.sin(vry - r.paraY), Math.cos(vry - r.paraY)); r.paraY = vry;
      r.paraB += (Math.max(-0.5, Math.min(0.5, -d * 40)) - r.paraB) * 0.06;
      const b = r.paraB; r.para.userData.freiner(Math.max(0, -b * 1.4), Math.max(0, b * 1.4));
      g.rotation.set(0, vry, -b * 0.6, 'YXZ');
      g.position.sub(tmp.set(0, OEIL, 0).applyEuler(g.rotation)); g.position.y += OEIL;
      r.para.position.copy(g.position); r.para.rotation.copy(g.rotation);
      g.userData.posture = sellette(nowSec, b); // (mains : en fin de fonction)
    }
  }
  if (r.paraOn && !para) { g.userData.posture = null; g.rotation.z = 0; }
  r.paraOn = para;
  if (rond && !r.chute) { r.chute = makeParachuteModel(); scene.add(r.chute); }
  if (r.chute) {
    r.chute.visible = rond;
    if (r.chute.visible) {
      r.chute.position.set(g.position.x, g.position.y + 5.2, g.position.z);
      r.chute.rotation.y = g.rotation.y;
    }
  }
  // pédalo : le joueur est à la place de gauche, le pédalo autour de lui
  const pedalo = Boolean(eq & EQ_PEDALO);
  if (pedalo && !r.pedalo) { r.pedalo = makePedaloModel(); scene.add(r.pedalo); }
  if (r.pedalo) {
    r.pedalo.visible = pedalo;
    if (pedalo) {
      tmp.set(SIEGE_PEDALO[0], 0, SIEGE_PEDALO[1]).applyAxisAngle(up, vry);
      r.pedalo.position.set(g.position.x - tmp.x, g.position.y, g.position.z - tmp.z);
      r.pedalo.rotation.set(Math.sin(nowSec * 0.77) * 0.012, vry, Math.sin(nowSec * 0.9) * 0.015);
      // assis face à l'avant du pédalo (humain sculpté, sans clip assis :
      // enfoncé dans le cockpit jusqu'à la taille)
      g.rotation.y = vry;
      if (!r.human?.isAvatar) g.position.y -= 0.3;
    }
  }
  // assis dans un TER : la voiture est déjà là (horaire commun), on ne fait
  // qu'asseoir le joueur face à son cap
  const assis = Boolean(eq & EQ_ASSIS) || r.bord === 'assis'; // (à bord d'un hélicoptère : posé par equipage.js)
  if (assis) {
    g.rotation.y = vry;
    if (!r.human?.isAvatar) g.position.y -= 0.3;
  }
  // motoneige : la position reçue est celle de la selle ; modèle chargé à la demande
  const moto = Boolean(eq & EQ_MOTONEIGE);
  if (moto && !r.moto && !r.motoLoad) {
    r.motoLoad = import('./motoneigeModele.js').then((m) => { r.moto = m.makeMotoneigeModel(0); r.motoSelle = m.SELLE_MOTO;
      // mains sur les poignées (guidon droit : le braquage ne passe pas sur le réseau) — même prise que motoneige.js
      const G = m.GUIDON, S = m.SELLE_MOTO, P = (c) => [c * 0.33, G[1] + 0.3 - S.y + 0.045, G[2] + 0.09 - S.z + 0.085, 0, -0.5, -0.85, -c, 0, 0];
      r.motoMains = { l: P(-1), r: P(1) }; scene.add(r.moto); }).catch(() => {});
  }
  if (r.moto) {
    r.moto.visible = moto;
    if (moto) {
      r.moto.position.copy(g.position);
      r.moto.rotation.set(0, vry, 0);
      tmp.set(0, r.motoSelle.y, r.motoSelle.z).applyAxisAngle(up, vry);
      g.position.add(tmp);
      g.rotation.y = vry;
      if (!r.human?.isAvatar) g.position.y -= 0.3;
    }
  }
  // VTT : la position reçue est celle du vélo ; le pilote est debout sur les pédales
  const vtt = Boolean(eq & EQ_VTT);
  if (vtt && !r.vtt) { r.vtt = makeVttModel(Math.floor((r.flick ??= Math.random() * 10))); r.vttMains = mainsPilote(0); r.vttP = g.position.clone(); r.vttA = [0, 0, 0]; scene.add(r.vtt); }
  if (r.vtt) {
    r.vtt.visible = vtt;
    if (vtt) {
      // pente, inclinaison et rotation des roues déduites du mouvement
      const dx = g.position.x - r.vttP.x, dz = g.position.z - r.vttP.z, d = Math.hypot(dx, dz), A = r.vttA;
      if (d > 0.02) {
        const av = -(dx * Math.sin(vry) + dz * Math.cos(vry));
        if (d < 3) { A[0] += (Math.atan2(g.position.y - r.vttP.y, d) * Math.sign(av || 1) - A[0]) * 0.18; A[2] += av / 0.36; }
        r.vttP.copy(g.position);
      }
      let tour = vry - (r.vttY ?? vry); r.vttY = vry;
      tour = Math.atan2(Math.sin(tour), Math.cos(tour));
      A[1] += (Math.max(-0.6, Math.min(0.6, tour * 14)) - A[1]) * 0.08;
      r.vtt.position.copy(g.position);
      r.vtt.rotation.set(A[0], vry, A[1], 'YXZ');
      r.vtt.userData.tourner(A[2]);
      tmp.set(0, PEDALES, PILOTE_Z).applyEuler(r.vtt.rotation);
      g.position.add(tmp);
      g.rotation.y = vry;
    }
  }
  // moto (veh 1, modèle `moto`) : penchée et roues déduites du mouvement
  const route = r.motoTeinte != null;
  if (route) {
    const t = Math.max(0, TEINTES.indexOf(r.motoTeinte));
    if (r.motoR?.userData.t !== t) { if (r.motoR) scene.remove(r.motoR); r.motoR = makeMotoModel(t); r.motoR.userData.t = t; scene.add(r.motoR); }
    const S = r.motoS ??= { p: g.position.clone(), y: vry, l: 0, a: 0, q: 0, t: nowSec }, dt = Math.min(0.2, Math.max(1e-3, nowSec - S.t));
    const dx = g.position.x - S.p.x, dz = g.position.z - S.p.z, av = -(dx * Math.sin(vry) + dz * Math.cos(vry));
    if (Math.hypot(dx, dz) < 6) {
      S.a += av / R_MOTO;
      const lat = Math.atan2(Math.sin(vry - S.y), Math.cos(vry - S.y)) / dt * av / dt;
      S.l += (Math.max(-0.9, Math.min(0.9, Math.atan(lat / 15))) - S.l) * (1 - Math.exp(-6 * dt));
      if (Math.abs(av) > 0.03) S.q += (Math.max(-0.5, Math.min(0.5, Math.atan2(g.position.y - S.p.y, Math.abs(av)) * Math.sign(av))) - S.q) * (1 - Math.exp(-6 * dt));
    }
    S.p.copy(g.position); S.y = vry; S.t = nowSec;
    r.motoR.position.copy(g.position);
    r.motoR.rotation.set(S.q, vry, S.l);
    r.motoR.userData.rouler(S.a);
    tmp.set(0, SELLE.y, SELLE.z).applyEuler(r.motoR.rotation);
    g.position.add(tmp);
    g.rotation.order = 'YXZ'; g.rotation.set(S.q, vry, S.l);
    if (!r.human?.isAvatar) g.position.y -= 0.3;
    r.routeMains ??= (() => { const [l, d] = mainsAuGuidon(0); return { l: l.main, r: d.main }; })();
  } else if (r.motoS) { r.motoS = null; g.rotation.x = g.rotation.z = 0; }
  if (r.motoR) r.motoR.visible = route;
  // wingsuit : la position reçue est celle du ventre ; assiette dans vpx / vrz
  const aile = Boolean(eq & EQ_WINGSUIT);
  if (aile && !r.aile && !r.aileLoad) r.aileLoad = import('./wingsuitModele.js').then((m) => { r.aileM = m; r.aile = m.makeWingsuitModel(1 + Math.floor((r.flick ??= Math.random() * 10)) % 3); scene.add(r.aile); }).catch(() => {});
  if (r.aile) {
    r.aile.visible = aile;
    if (aile) {
      const P = r.aileM.poseAile(g.position.x, g.position.y, g.position.z, vry, vpx, vrz);
      r.aile.position.set(P.x, P.y, P.z); r.aile.rotation.set(P.rx, P.ry, P.rz, 'YZX');
      g.position.set(P.x, P.y, P.z); g.rotation.set(P.rx, P.ry, P.rz, 'YZX');
      r.aileOn = true;
    } else if (r.aileOn) { r.aileOn = false; g.rotation.set(0, vry, 0, 'XYZ'); }
  }
  g.userData.sit = pedalo || assis || moto || route; // avatars.js : clip `sit`
  g.userData.mains = route ? r.routeMains : moto && r.motoMains ? r.motoMains : vtt ? r.vttMains : aile && r.aileM ? r.aileM.MAINS : para ? mainsFreins(r.para.userData.mains) : g.userData.guitare ?? null; // avatars.js : mains au guidon
}

export function disposeEquipment(scene, r) {
  for (const k of ['jetpack', 'chute', 'pedalo', 'canne', 'para', 'moto', 'motoR', 'vtt', 'aile']) if (r[k]) { scene.remove(r[k]); r[k] = null; }
}
