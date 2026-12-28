// LA MACHINE DU JOUEUR HORS DE LA VILLE : voiture de l'atelier ou MOTO, la
// même interface pour la grille de la route des Alpes et pour les arrivées par
// un tunnel (Lyon, Chamonix). Garée : `garer(cur)` ; au guidon ou au volant :
// `prendre(cur)` rend le véhicule de controls.js, `lacher()` le rend au décor.
import * as THREE from 'three';
import { carSpec, carEye, takeSharedRig, DRIVE_HELP } from './carModels.js';
import { roadPose } from './roadPose.js';
import { TEINTES, geoGaree, materiau } from './motoModele.js';
import { AIDE_MOTO, creerConduiteMoto, rangTeinte, ACC, VMAX } from './motoConduite.js';
import { vitesseDePointe } from '../player/carPhysics.js';
import { cadre } from '../cadre.js';

export const DEUX_ROUES = 'lyon_deux_roues'; // (session) le monde suivant prépare le pilote pendant le tunnel
/** véhicule qui peut passer d'un monde à l'autre : voiture de l'atelier ou moto */
export const passable = (v) => Boolean(v && v.kind && (v.rig || v.moto) && !v.bike && !v.plane && !v.remoteControl);
export const teinteDe = (v) => v?.rig?.paint ?? v?.paint;
/** vitesse de pointe en km/h, arrondie, avec les facteurs de la route */
export const vitesseMax = (type, vmax = 1, acc = 1) => {
  const S = type === 'moto' ? { maxSpeed: VMAX, accel: ACC } : carSpec(type);
  return Math.round(vitesseDePointe(S.maxSpeed * vmax, S.accel * acc) * 3.6);
};

/** o : { vmax, acc } facteurs des voitures ; { vmaxMoto, accMoto } ceux de la moto (les mêmes sinon) */
export function creerMachine(ctx, { vmax = 1, acc = 1, vmaxMoto = vmax, accMoto = acc, sol = (x, z) => ctx.terrainHeight(x, z) } = {}) {
  let type = null, teinte = 0, rig = null, garee = null, conduite = null;
  const ancreAuto = { position: new THREE.Vector3() };
  if (cadre.enAttente) {
    let deux = false;
    try { deux = sessionStorage.getItem(DEUX_ROUES) === '1'; } catch { /* rien */ }
    // (palier Bas : le corps du pilote n'est pas chargé d'office)
    const prep = () => { if (deux) { deux = false; ctx.selfBodyLoad?.(); } };
    ctx.updatables.push(prep);
  }
  const M = {
    get type() { return type; },
    get moto() { return type === 'moto'; },
    get prete() { return type !== null; },
    get ancre() { return type === 'moto' ? conduite.ancre : ancreAuto; },
    get groupe() { return type === 'moto' ? garee : rig?.group; },
    get aide() { return type === 'moto' ? AIDE_MOTO : DRIVE_HELP; },
    choisir(t, hex) {
      const change = t !== type;
      if (change) { if (garee) garee.visible = false; if (rig) { ctx.scene.remove(rig.group); rig = null; } }
      type = t; teinte = hex;
      if (type === 'moto') conduite ??= creerConduiteMoto(ctx);
    },
    peindre(hex) { if (Number.isFinite(hex)) { teinte = hex; if (type !== 'moto') rig?.setPaint?.(hex); } },
    /** posée sur la chaussée ; cur { x, z, yaw } reçoit y */
    garer(cur) {
      if (type === 'moto') {
        if (!garee) {
          garee = new THREE.Mesh(geoGaree(0), materiau());
          garee.name = 'moto-garee'; garee.castShadow = true; garee.userData.noTile = garee.userData.noCull = true;
          ctx.scene.add(garee);
        }
        garee.geometry = geoGaree(rangTeinte(teinte));
        const p = roadPose(sol, cur.x, cur.z, cur.yaw, {});
        garee.position.set(cur.x, p.y, cur.z);
        garee.rotation.set(p.pitch ?? 0, cur.yaw, p.roll ?? 0, 'YXZ');
        garee.visible = true;
        cur.y = p.y;
        return;
      }
      rig = takeSharedRig(ctx.scene, type, teinte);
      const p = roadPose(sol, cur.x, cur.z, cur.yaw, {});
      rig.group.position.set(cur.x, p.y, cur.z);
      rig.group.rotation.set(p.pitch ?? 0, cur.yaw, p.roll ?? 0, 'YXZ');
      cur.y = p.y;
    },
    prendre(cur) {
      M.ancre.position.set(cur.x, cur.y, cur.z);
      if (type === 'moto') {
        if (garee) garee.visible = false;
        return conduite.nouvelle(rangTeinte(teinte), cur.yaw, { vmax: vmaxMoto, acc: accMoto });
      }
      ctx.rangerArme?.();
      const S = carSpec(type);
      return {
        heading: cur.yaw, speed: 0, thirdPerson: true, kind: type, v8: type === 'f1' && teinte === 0xd3141f, // (la F1 rouge : V8)
        maxSpeed: S.maxSpeed * vmax, acceleration: S.accel * acc, progressif: S.progressif,
        grip: S.grip, driftGrip: S.driftGrip, turn: S.turn,
        halfL: S.L * (S.taille ?? 1) / 2 + 0.07, halfW: S.W * (S.taille ?? 1) / 2, eye: carEye(type), rig,
      };
    },
    /** descendu là où l'on est : on pose le pied à côté, pas là où l'on était monté */
    lacher(p) { if (p) M.ancre.position.set(p.x, p.y, p.z); if (type === 'moto') conduite.finir(); },
    /** toujours dans la scène ? (à Lyon, une autre voiture conduite reprend le modèle partagé) */
    get enScene() { return type === 'moto' || !!rig?.group.parent; },
  };
  return M;
}
export const TEINTE_MOTO = TEINTES[0];
/** reposé en roulant par un tunnel : a = { yaw, vx, vz, vF } */
export function lancer(car, a) {
  car.heading = a.yaw; car.vx = a.vx; car.vz = a.vz; car.speed = a.vF;
  car.yawRate = 0; car.steer = 0; car.drifting = false; car.driftCharge = 0; // (stepCar ne les pose qu'à sa première image sans vitesse)
  car.camYaw = null;
}
