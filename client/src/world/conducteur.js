// LE CONDUCTEUR VU DE DEHORS (31/12/2026, Polo : « on ne voit pas le perso dans la F1… quel que soit le perso qu'on choisit ») : ton personnage,
// dans SA tenue, assis au volant de tout ce qui roule, mains sur la jante. Les voitures étaient vides ; seule la Formule 1 avait un pilote, toujours
// le même. Caché à bord (la vue intérieure a ses bras à elle). Chargé quand on prend le volant ; rien de plus tant qu'on est à pied.
import * as THREE from 'three';
import { buildAvatar } from './avatars.js';
import { varianteDe, varier } from './variantes.js';

const _a = new THREE.Vector3(), _q = new THREE.Quaternion();
/** où s'assoit le conducteur : l'œil de la voiture ; où sont le volant et les pieds, depuis cet œil */
const VOLANT = [0, -0.3, -0.44], RAYON = 0.165, INCLINE = -0.42;

/** un personnage assis dans le repère de la caisse → { groupe, maj(dt, angle du volant), jeter() } */
export async function asseoirConducteur(parent, oeil, avatar, { pseudo = '', volant = VOLANT } = {}) {
  const a = await buildAvatar(avatar, { exact: true, seated: true }), g = a.group;
  if (pseudo) await varier(a, avatar, varianteDe(pseudo, avatar), { joueur: true }).catch(() => {});
  g.userData.garderLoin = true; g.userData.sit = true; g.traverse((o) => { o.frustumCulled = false; Object.assign(o.userData, { noShadow: true, noCull: true }); });
  const P = [oeil.x, oeil.y, oeil.z], V = [P[0] + volant[0], P[1] + volant[1], P[2] + volant[2]];
  // jambes repliées SOUS la ligne de caisse : rien ne sort du plancher ni des portières
  const posture = { bas: 0, recul: 0, dos: -0.3, tete: 0.02, pieds: { l: [-0.12, 0.2, -0.75], r: [0.12, 0.2, -0.75] }, genou: [0.12, 1, -0.2], pointe: [0, 0.2, -1] };
  g.userData.posture = posture; const mains = { l: [], r: [], coude: [0.35, -1, 0.3] }; g.userData.mains = mains;
  const tenir = (angle) => { // « dix heures dix », et ça tourne avec le volant
    _q.setFromEuler(new THREE.Euler(INCLINE, 0, angle, 'XYZ')); const k = g.scale.x, o = g.position;
    for (const [c, s] of [['l', -1], ['r', 1]]) { _a.set(s * RAYON, 0.03, 0.07).applyQuaternion(_q); mains[c] = [(V[0] + _a.x - o.x) / k, (V[1] + _a.y - o.y) / k, (V[2] + _a.z - o.z) / k]; _a.set(-s * 0.3, 0.1, -0.95).applyQuaternion(_q); mains[c].push(_a.x, _a.y, _a.z); _a.set(-s * 0.2, 1, 0.1).applyQuaternion(_q); mains[c].push(_a.x, _a.y, _a.z); }
  };
  g.position.set(P[0], P[1] - 1.25, P[2] + 0.1); parent.add(g);
  // l'œil du personnage à l'œil de la voiture, quelle que soit sa taille ; pieds devant le bassin
  const tete = a.bone('Bip01_Head'), hanche = a.bone('Bip01_L_Thigh');
  for (let i = 0; i < 3; i++) {
    tenir(0); a.animate(0.03, 0); parent.updateWorldMatrix(true, false); g.updateMatrixWorld(true); if (!tete) break;
    parent.worldToLocal(tete.getWorldPosition(_a)); g.position.x += P[0] - _a.x; g.position.y += P[1] - 0.07 - _a.y; g.position.z += P[2] + 0.1 - _a.z; g.updateMatrixWorld(true);
    if (hanche) { g.worldToLocal(hanche.getWorldPosition(_a)); posture.pieds.l = [-0.13, _a.y - 0.12, _a.z - 0.72]; posture.pieds.r = [0.13, _a.y - 0.12, _a.z - 0.72]; }
  }
  let t = 0;
  return { groupe: g, a, maj(dt, angle = 0) { tenir(angle); t += dt; a.animate(t, 0); }, jeter() { g.removeFromParent(); } };
}

/** `tenue()` : ce que le joueur porte */
export function creerConducteur(ctx, { controls, tenue, pseudo }) {
  let C = null, cle = null, charge = false, angle = 0, rate = 0;
  const S = { get visible() { return !!C?.groupe.visible; }, get cle() { return cle; }, get pret() { return !!C && !charge; } };
  ctx.updatables.push((dt) => {
    const v = controls.vehicle, rig = v && !v.plane && !v.moto && !v.bike && !v.char ? v.rig : null;
    if (!rig?.sway || rig.type === 'f1' || rig.type === 'hyper') { if (C) { C.jeter(); C = null; cle = null; } return; } // (F1 : son pilote à elle, f1Modele.js, dans la même tenue ; hypersportive : vitres noires, d'un seul bloc avec la coque)
    const T = tenue().avatar, k = `${rig.group.uuid}|${rig.type}|${T}`;
    if (k !== cle && !charge && performance.now() > rate) {
      charge = true; const oeil = rig.oeil ?? v.eye; asseoirConducteur(rig.sway, oeil, T, { pseudo: pseudo?.() ?? '', volant: rig.volant }).then((q) => { C?.jeter(); C = q; cle = k; }).catch((e) => { rate = performance.now() + 20000; console.warn('[conducteur]', e); }).finally(() => { charge = false; });
    }
    if (!C) return; C.groupe.visible = !!v.thirdPerson; if (!v.thirdPerson) return;
    angle += (-(v.steer ?? 0) * 1.4 - angle) * (1 - Math.exp(-14 * dt)); C.maj(dt, angle);
  });
  return (ctx.conducteur = S);
}
