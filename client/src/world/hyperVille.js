// VOITURES D'EXPOSITION (23/12/2026, demande de Polo : « une à Bellecour ») : l'HYPERSPORTIVE,
// un seul exemplaire près de la salle d'arcade, et trois GT (24/12/2026) : à côté d'elle, à
// la Part-Dieu et à la Croix-Rousse. E pour la prendre, E pour en sortir ; elle reste là où
// on la laisse (session, non synchronisée, comme les voitures garées). Les modèles
// (hyperModele.js, gtModele.js) ne sont téléchargés qu'une fois en jeu et à portée.
import * as THREE from 'three';
import { carEye, carSpec, createCarRig, DRIVE_HELP } from './carModels.js';
import { chargerHyper, hyperLointaine } from './hyperModele.js';
import { BLEU_GT, chargerGt, gtLointaine } from './gtModele.js';
import { roadPose } from './roadPose.js';
import { detail } from '../render/detail.js';

const NACRE = 0xe9ebe6;
const PRES = detail.level === 'bas' ? 22 : detail.level === 'moyen' ? 35 : 60, LOIN = 320;

/** o : { type, teinte, x, z, yaw (où chercher une place), nom (« l’hypersportive »), id, emoji, mot (annonce), charger, lointaine } */
function exposer(ctx, o) {
  const TYPE = o.type, S = carSpec(TYPE), K = S.taille ?? 1, hl = S.L * K / 2 + 0.07, hw = S.W * K / 2 + 0.05;
  const H = (x, z, y) => { if (y != null) ctx.solY = y + 0.6; const h = ctx.terrainHeight?.(x, z) ?? 0; ctx.solY = undefined; return h; };
  // place libre : l'emprise, un tour de passage, et de quoi partir droit devant
  const libre = (x, z, yaw) => {
    const y = H(x, z), s = Math.sin(yaw), c = Math.cos(yaw);
    for (let l = -16; l <= 3.6; l += 0.8) for (const t of [-1.5, -0.75, 0, 0.75, 1.5]) {
      const X = x + s * l + c * t, Z = z + c * l - s * t;
      if (Math.abs(H(X, Z) - y) > 0.35 || ctx.onTram?.(X, Z) || ctx.waterMask?.isWater(X, Z)) return false;
      if (l > -4 && ctx.greenOnRoad?.(X, Z)) return false;
      for (const b of ctx.colliders.nearby?.(X, Z, 0.7) ?? []) if (b.maxY > y + 0.2 && b.minY < y + 1.8 && X > b.minX - 0.5 && X < b.maxX + 0.5 && Z > b.minZ - 0.5 && Z < b.maxZ + 0.5) return false;
    }
    return true;
  };
  const x0 = o.x, z0 = o.z;
  const V = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, box: null };
  const trouve = (() => {
    for (let r = 0; r < 60; r += 2.5) for (let a = 0; a < (r ? 16 : 1); a++) {
      const X = x0 + Math.cos(a * Math.PI / 8) * r, Z = z0 + Math.sin(a * Math.PI / 8) * r;
      for (let k = 0; k < 8; k++) { const yaw = o.yaw + k * Math.PI / 4; if (libre(X, Z, yaw)) { V.x = X; V.z = Z; V.yaw = yaw; return true; } }
    }
    return false;
  })();
  if (!trouve) return null;

  const anchor = { position: new THREE.Vector3() };
  const boite = () => {
    const s = Math.abs(Math.sin(V.yaw)), c = Math.abs(Math.cos(V.yaw)), ex = s * hl + c * hw, ez = c * hl + s * hw;
    return { minX: V.x - ex, maxX: V.x + ex, minZ: V.z - ez, maxZ: V.z + ez, minY: V.y, maxY: V.y + S.roof[2] - 0.06, car: true, obb: [V.x, V.z, V.yaw, hl, hw] };
  };
  let rig = null, loin = null, car = null, timer = 0, age = 0, manque = false;
  const poser = (g) => { g.position.set(V.x, V.y, V.z); g.rotation.set(V.pitch, V.yaw, V.roll, 'YXZ'); };
  const garer = () => {
    const p = roadPose((x, z) => H(x, z, V.y), V.x, V.z, V.yaw, {});
    if (Math.abs(p.y - V.y) < 1.5) { V.y = p.y; V.pitch = p.pitch; V.roll = p.roll; } else V.pitch = V.roll = 0;
    if (rig) poser(rig.group);
    if (loin) poser(loin);
    ctx.colliders.push(V.box = boite());
  };
  V.y = H(V.x, V.z);
  garer();
  const lerig = () => {
    if (rig) return rig;
    rig = createCarRig(TYPE, o.teinte);
    rig.group.name = o.id;
    rig.group.userData.noCull = rig.group.userData.noTile = true;
    poser(rig.group);
    ctx.scene.add(rig.group);
    return rig;
  };

  const gate = {
    x: V.x, z: V.z, y: V.y + 0.9, r: 3.4, label: `E — Prendre ${o.nom}`, // (POI et invite d'accord)
    action: () => {
      if (car) { sortir(true); return; }
      if (ctx.isDriving?.()) return;
      ctx.colliders.remove?.(V.box);
      ctx.rangerArme?.();
      car = {
        heading: V.yaw, speed: 0, thirdPerson: true, kind: TYPE,
        maxSpeed: S.maxSpeed, acceleration: S.accel, progressif: S.progressif, grip: S.grip, driftGrip: S.driftGrip, turn: S.turn,
        halfL: hl, halfW: S.W * K / 2, eye: carEye(TYPE), rig: lerig(),
      };
      rig.group.visible = true;
      if (loin) loin.visible = false;
      anchor.position.set(V.x, V.y, V.z);
      gate.label = 'E — Couper le moteur et sortir';
      ctx.startDrive?.(car, anchor);
      ctx.notify?.(`${o.mot} — ${DRIVE_HELP}`);
    },
  };
  function sortir(parJoueur) {
    const p = ctx.playerPos?.(), v = car;
    if (p) { V.x = p.x; V.y = p.y; V.z = p.z; }
    V.yaw = v.heading;
    car = null; timer = 0;
    rig.setInterieur?.(false);
    ctx.scene.add(rig.group);
    garer();
    gate.label = `E — Prendre ${o.nom}`;
    if (parJoueur) ctx.stopDrive?.(v, anchor);
  }
  ctx.interactables.push(gate);
  ctx.abortRides?.push(() => { if (car) sortir(false); });
  ctx.pois?.push({ id: o.id, nom: o.nom[0].toUpperCase() + o.nom.slice(1), emoji: o.emoji, x: V.x, z: V.z });

  let demande = false;
  ctx.updatables.push((dt) => {
    const p = ctx.playerPos?.();
    if (!p) return;
    age += dt;
    if (car) {
      if (!rig.group.parent) { ctx.scene.add(rig.group); }
      anchor.position.set(p.x, p.y, p.z); gate.x = p.x; gate.z = p.z; gate.y = undefined;
      return;
    }
    timer -= dt;
    if (timer > 0) return;
    timer = 0.25;
    gate.x = V.x; gate.z = V.z; gate.y = V.y + 0.9;
    const d = Math.hypot(V.x - p.x, V.z - p.z, V.y - p.y);
    // (la version lointaine d'abord : 0,7 Mo, elle tient la place en attendant l'autre)
    if (age > 4 && d < LOIN && !demande) {
      demande = true;
      o.lointaine().then((m) => {
        if (!m) { manque = true; return; }
        loin = new THREE.Group(); loin.name = `${o.id}-loin`; loin.add(m);
        loin.userData.noCull = loin.userData.noTile = true; loin.visible = false;
        poser(loin); ctx.scene.add(loin);
      });
    }
    if (age > 6 && d < 120 && (loin || manque) && !rig) { o.charger(); lerig(); rig.group.visible = false; }
    if (d < 16) rig?.chargerCabine?.();
    const pres = Boolean(rig) && (rig.habillee || manque) && d < PRES;
    if (rig) rig.group.visible = pres;
    if (loin) loin.visible = !pres && d < LOIN;
  });
  return { place: V, prendre: () => gate.action(), get rig() { return rig; }, get loin() { return loin; }, get car() { return car; } };
}

export function buildHyper(ctx) {
  const rep = ctx.arcadeRepere;
  if (!rep) return null;
  const [x, z] = rep.monde(rep.w / 2 + 10, rep.d / 2 + 7);
  ctx.hyper = exposer(ctx, { type: 'hyper', teinte: NACRE, x, z, yaw: rep.yaw + 0.5, nom: 'l’hypersportive', id: 'hypersportive', emoji: '🏎️', mot: '🏎️ L’hypersportive, il n’y en a qu’une à Lyon', charger: () => chargerHyper('pres'), lointaine: () => hyperLointaine() });
  // la GT : à côté d'elle, puis une à la Part-Dieu et une à la Croix-Rousse
  const gt = (id, x0, z0, yaw, teinte) => exposer(ctx, { type: 'gt', teinte, x: x0, z: z0, yaw, nom: 'la GT', id, emoji: '🚙', mot: '🚙 La GT : 0 à 100 en trois secondes', charger: () => chargerGt('pres'), lointaine: () => gtLointaine(teinte) });
  const h = ctx.hyper?.place, lieu = (...ids) => ctx.pois?.find((p) => ids.includes(p.id));
  ctx.gts = [h ? gt('gt', h.x - Math.cos(h.yaw) * 4.2, h.z + Math.sin(h.yaw) * 4.2, h.yaw, BLEU_GT) : null];
  for (const [id, l, teinte] of [['gt-partdieu', lieu('place-charles-b-raudier'), 0x16181c], ['gt-croixrousse', lieu('place-de-la-croix-rousse'), 0x1f4a35]]) if (l) ctx.gts.push(gt(id, l.x + 9, l.z + 6, 0.4, teinte));
  return ctx.hyper;
}
