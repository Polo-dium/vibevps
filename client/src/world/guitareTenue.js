// LA GUITARE EN MAIN (28/12/2026) : celle des musiciens de rue (musiciens.js, TENUES.guitare), tenue par le joueur — sur son
// corps en vue de dos, chez les autres joueurs, et devant soi à la première personne (portée par la caméra, bras de la vue
// subjective). La main gauche va à la case de l'accord, la droite bat les cordes. Local : les autres le savent par `zik`.
import * as THREE from 'three';
import { state } from '../state.js';
import { viewmodelK } from '../player/fov.js';
import { guitare } from './instruments.js';
import { TENUES } from './musiciens.js';

const CASES = [3, 5, 2, 1, 4, 2, 3, 2]; // où va la main pour chaque accord (instruments.js ACCORDS)
/** la met dans les bras d'un personnage : `M` = ses mains (userData.mains) */
function tenir(human) {
  const L = [[0, 'p', 2]], T = TENUES.guitare(human, L); let t = 1; T.objet.userData.noTile = T.objet.userData.noCull = true; T.objet.frustumCulled = false; T.tic(0.1, 0.02, true);
  return { human, objet: T.objet, M: T.mains, gratter(k = 2) { L.push([t, 'p', CASES[k % 8]]); if (L.length > 40) L.splice(1, 20); }, tic(dt) { t += dt; T.tic(t, dt, true); }, oter() { human.group.remove(T.objet); if (human.group.userData.mains === T.mains) human.group.userData.mains = null; } };
}

export function createGuitareTenue(ctx, { remotes, camera }) {
  let soi = null, vue = null, bat = 0, cas = 2, vise = 2, on = false; const autres = new Map(), v = new THREE.Vector3(), a = new THREE.Vector3(), o = new THREE.Vector3();
  const vers = (x, y, z) => { const k = viewmodelK() || 1; camera.worldToLocal(v.set(x, y, z).applyMatrix4(vue.matrixWorld)); v.x *= k; v.y *= k; camera.localToWorld(v); return [v.x, v.y, v.z]; }; // (ce que porte la caméra est écrasé de k au dessin : fov.js)
  function premiere(actif, dt) { // à la première personne : la caisse en bas à droite, le manche qui monte à gauche
    if (!vue) { if (!actif) return; vue = guitare(); vue.userData.noTile = vue.userData.noCull = true; vue.frustumCulled = false; vue.castShadow = false; vue.material = vue.material.clone(); vue.material.defines = { ...vue.material.defines, NO_SNOW: '' }; const X = new THREE.Vector3(-0.93, 0.33, -0.16).normalize(), Z = new THREE.Vector3(0.06, 0.62, 0.78); Z.addScaledVector(X, -Z.dot(X)).normalize(); vue.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Z.clone().cross(X), Z)); camera.add(vue); }
    vue.visible = actif; if (!actif) return; bat = Math.max(0, bat - dt * 5); cas += (vise - cas) * Math.min(1, dt * 12); const m = performance.now() / 1000;
    vue.position.set(0.31, -0.47 + 0.004 * Math.sin(m * 1.7) - 0.004 * bat, -0.6); vue.updateWorldMatrix(true, false);
    const x = 0.15 + 0.65 * 2 ** (-cas / 12), c = Math.cos(Math.min(1, (1 - bat) * 1.4) * Math.PI) * 0.055 * (bat > 0 ? 1 : 0);
    o.set(0, 0, 0).applyMatrix4(vue.matrixWorld); a.set(1, 0, 0).applyMatrix4(vue.matrixWorld).sub(o).normalize(); const axe = [a.x, a.y, a.z]; a.set(0.35, 1, 0.1).normalize().applyMatrix4(vue.matrixWorld).sub(o).normalize();
    ctx.armsHold = { l: vers(x, 0, -0.008), r: vers(0.27, 0.03 + c, 0.05), axe, axeR: [a.x, a.y, a.z], guitare: true };
  }
  const T = {
    montrer(oui) { on = oui; if (!oui) { soi?.oter(); soi = null; premiere(false, 0); if (ctx.armsHold?.guitare) ctx.armsHold = null; } },
    gratter(k) { vise = CASES[k % 8]; bat = 1; soi?.gratter(k); },
    /** selfBody.js, avant l'animation : `dedos` = on voit son personnage */
    corps(body, dedos, dt) {
      if (on && (!soi || soi.human !== body)) { soi?.oter(); soi = tenir(body); }
      if (soi) { soi.tic(dt); body.group.userData.mains = dedos ? soi.M : null; soi.objet.visible = dedos; }
      return !!soi;
    },
    /** à chaque image, avant les bras (main.js) */
    vue(dedos, dt) { const actif = on && !dedos && !state.killcam && !state.photoMode && !ctx.hideSelfBody; premiere(actif, dt); if (!actif && ctx.armsHold?.guitare) ctx.armsHold = null; },
    /** un autre joueur gratte : il a la guitare, et la garde 9 s après le dernier accord */
    autre(id, k) { const h = remotes.getHuman?.(id); if (!h?.group) return; let r = autres.get(id); if (!r || r.human !== h) { r?.oter(); autres.set(id, r = tenir(h)); h.group.userData.guitare = r.M; } r.fin = performance.now() + 9000; r.gratter(k); },
    get autres() { return autres; },
  };
  ctx.updatables.push((dt) => { for (const [id, r] of autres) { const h = remotes.getHuman?.(id); if (h !== r.human || performance.now() > r.fin) { r.oter(); r.human.group.userData.guitare = null; autres.delete(id); } else r.tic(dt); } });
  ctx.guitareEnMain = T; return T;
}
