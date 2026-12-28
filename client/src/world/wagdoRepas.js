// MANGER AU WAGDO (28/12/2026) : ce qu'on a commandé vient dans la main, trois bouchées, et ça requinque.
import * as THREE from 'three';
import { audio } from '../audio.js';
import { state } from '../state.js';
import { repasWagdo } from './boutiquesMeubles.js';

const MOTS = { grand: ['C’est… étonnamment bon.', 'Il y a de la quenelle dedans, non ?'], nuggets: ['On dirait de la quenelle. C’est de la quenelle.', 'Croustillant dehors, brochet dedans.'], frites: ['Un vrai goût de Rhône. Rive gauche, nette.', 'Salées comme il faut.'], shake: ['La praline a gagné. Il n’y a plus que de la praline.', 'Rose, froid, parfait.'] };
let encours = false;
export function manger(ctx, id, notify) {
  if (encours || !ctx.camera) return; encours = true; ctx.rangerArme?.();
  const plat = repasWagdo(id), o = plat.getObjectByName('manger'), g = new THREE.Group(), bouches = o.children.length; g.add(o); o.position.set(0, -0.08, 0); ctx.camera.add(g); g.traverse((m) => { m.frustumCulled = false; m.renderOrder = 5; });
  const DUREE = 4.6, coups = [1.1, 2.3, 3.5]; let t = 0, n = 0;
  const fin = () => { ctx.camera.remove(g); encours = false; const i = ctx.updatables.indexOf(tic); if (i >= 0) ctx.updatables.splice(i, 1); const l = MOTS[id]; notify?.(l[Math.floor(Math.random() * l.length)]); ctx.requinquer?.(); };
  const tic = (dt) => {
    t += dt; if (t >= DUREE || state.driving) return fin();
    const c = coups[Math.min(n, 2)], k = Math.max(0, 1 - Math.abs(t - c) / 0.34), e = Math.min(1, t / 0.35) * Math.min(1, (DUREE - t) / 0.35);
    g.position.set(0.13 - 0.12 * k, -0.62 + 0.42 * e + 0.07 * k, -0.46 + 0.16 * k); g.rotation.set(0.32 - 0.25 * k, -0.35 + 0.3 * k, 0.05);
    if (n < 3 && t > coups[n]) { n++; audio.croquer?.(); const reste = Math.ceil(bouches * (1 - n / 3)); o.children.forEach((q, i) => { if (i >= reste && id !== 'grand') q.visible = false; }); if (id === 'grand') o.scale.set(1 - n * 0.16, 1 - n * 0.05, 1 - n * 0.16); if (id === 'grand' && n === 3) o.visible = false; }
  };
  ctx.updatables.push(tic);
}
