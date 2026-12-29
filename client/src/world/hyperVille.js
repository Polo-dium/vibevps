// VOITURES D'EXPOSITION (23/12/2026, demande de Polo : « une à Bellecour ») : l'HYPERSPORTIVE,
// un seul exemplaire près de la salle d'arcade, et trois GT (24/12/2026) : à côté d'elle, à
// la Part-Dieu et à la Croix-Rousse. E pour la prendre, E pour en sortir ; elle reste là où
// on la laisse (session, non synchronisée, comme les voitures garées). Les modèles
// (hyperModele.js, gtModele.js) ne sont téléchargés qu'une fois en jeu et à portée.
import * as THREE from 'three';
import { carEye, carSpec, createCarRig, DRIVE_HELP } from './carModels.js';
import { chargerHyper, hyperLointaine } from './hyperModele.js';
import { BLEU_GT, chargerGt, gtLointaine } from './gtModele.js';
import { chargerF1, F1_AZUR, F1_ROUGE, f1Lointaine, f1Nom } from './f1Modele.js';
import { avatarsEnabled, buildAvatar } from './avatars.js';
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
  // tapée, ou visée par un obus (heurts.js)
  let absente = false; const chez = [];
  const prendre = () => {
    if (car || absente) return null; if (!chez.length) chez.push(V.x, V.z, V.y, V.yaw); gate.x = gate.z = 1e9;
    const bouger = (x, y, z, yaw, pitch, roll) => { Object.assign(V, { x, y, z, yaw, pitch, roll }); for (const g of [rig?.group, loin]) if (g) { poser(g); g.updateMatrix(); g.updateMatrixWorld(true); } };
    return { type: TYPE, paint: o.teinte, pitch: V.pitch, roll: V.roll, chez, bouger, poser(b) { V.box = b; timer = 0; }, modele: () => loin,
      cacher() { absente = true; V.box = null; if (rig) rig.group.visible = false; if (loin) loin.visible = false; },
      revenir() { [V.x, V.z, V.y, V.yaw] = chez; absente = false; timer = 0; garer(); } };
  };
  const boite = () => {
    const s = Math.abs(Math.sin(V.yaw)), c = Math.abs(Math.cos(V.yaw)), ex = s * hl + c * hw, ez = c * hl + s * hw;
    return { minX: V.x - ex, maxX: V.x + ex, minZ: V.z - ez, maxZ: V.z + ez, minY: V.y, maxY: V.y + S.roof[2] - 0.06, car: true, obb: [V.x, V.z, V.yaw, hl, hw], prendre };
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
      if (absente || V.box?.corps) return;
      if (ctx.isDriving?.()) return;
      ctx.colliders.remove?.(V.box);
      ctx.rangerArme?.();
      car = {
        heading: V.yaw, speed: 0, thirdPerson: true, kind: TYPE, v8: TYPE === 'f1' && o.teinte === F1_ROUGE,
        maxSpeed: S.maxSpeed, acceleration: S.accel, progressif: S.progressif, grip: S.grip, driftGrip: S.driftGrip, turn: S.turn, brake: S.brake,
        halfL: hl, halfW: S.W * K / 2, eye: carEye(TYPE), rig: lerig(),
      };
      rig.group.visible = true; rig.pilote?.(true);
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
    rig.setInterieur?.(false); rig.pilote?.(false);
    ctx.scene.add(rig.group);
    garer();
    gate.label = `E — Prendre ${o.nom}`;
    if (parJoueur) ctx.stopDrive?.(v, anchor);
  }
  ctx.interactables.push(gate);
  ctx.abortRides?.push(() => { if (car) sortir(false); });
  ctx.pois?.push({ id: o.id, nom: o.nom[0].toUpperCase() + o.nom.slice(1), emoji: o.emoji, x: V.x, z: V.z });

  // LE PILOTE attend debout à côté de sa voiture ; au volant c'est lui qu'on est : il n'est plus dehors
  let ami = null, amiT = 0;
  const pilote = (dt, d) => {
    if (!o.pilote || !avatarsEnabled()) return;
    if (d < 45 && !ami && age > 7 && !ctx.arrivee?.enChute) { ami = { }; buildAvatar(o.pilote).then((a) => { ami.a = a; const g = a.group; g.name = `${o.id}-pilote`; g.userData.noCull = g.userData.noTile = true; ctx.scene.add(g); }).catch(() => {}); }
    const g = ami?.a?.group; if (!g) return;
    g.visible = !car && d < 90;
    if (!g.visible || d > 60 || (!ami.x && ctx.arrivee?.enChute)) return; // (sa première pose coûte cher : pas pendant la chute)
    amiT += dt;
    const c = Math.cos(V.yaw), s = Math.sin(V.yaw), X = V.x + c * 1.75 - s * 0.5, Z = V.z - s * 1.75 - c * 0.5;
    if (!V.box?.corps && !absente && (ami.x !== X || ami.z !== Z)) { ami.x = X; ami.z = Z; g.position.set(X, H(X, Z, V.y), Z); g.userData.baseY = g.position.y; g.rotation.y = V.yaw - 0.5; }
    g.userData.clip = ['wait', 'look', null][Math.floor(amiT / 11) % 3];
    ami.a.animate(amiT, 0);
  };
  let demande = false;
  ctx.updatables.push((dt) => {
    const p = ctx.playerPos?.();
    if (!p) return;
    age += dt;
    pilote(dt, Math.hypot(V.x - p.x, V.z - p.z, V.y - p.y));
    if (car) {
      if (!rig.group.parent) { ctx.scene.add(rig.group); }
      anchor.position.set(p.x, p.y, p.z); gate.x = p.x; gate.z = p.z; gate.y = undefined;
      return;
    }
    timer -= dt;
    if (timer > 0) return;
    timer = 0.25; if (ctx.arrivee?.enChute) return; // (une voiture qui apparaît = des shaders à compiler : pas en pleine chute)
    if (ctx.arrivee?.enChoix && age > 1) age = Math.max(age, 8); // (derrière la carte d'arrivée : tout de suite)
    if (absente) { gate.x = gate.z = 1e9; return; }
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
    if (age > 6 && d < (o.approche ?? 120) && (loin || manque) && !rig) { o.charger(); lerig(); rig.group.visible = false; }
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
  // les deux FORMULE 1 (27/12/2026), chacune avec son pilote
  const f1 = (id, k, teinte, nom, pil) => (h ? exposer(ctx, { type: 'f1', teinte, x: h.x - Math.cos(h.yaw) * k, z: h.z + Math.sin(h.yaw) * k, yaw: h.yaw, nom, id, emoji: '🏁', pilote: pil, approche: 60, mot: '🏁 Formule 1 : 260 km/h, et des freins à l’avenant', charger: () => { chargerF1(f1Nom(teinte)); chargerF1('pieces'); }, lointaine: () => f1Lointaine(teinte) }) : null);
  ctx.f1s = [f1('f1-azur', -5.5, F1_AZUR, 'la Formule 1 azur', 'pilote_azur'), f1('f1-rouge', -11, F1_ROUGE, 'la Formule 1 rouge', 'pilote_rouge')];
  return ctx.hyper;
}
