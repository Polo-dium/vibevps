// LE RAFALE DU FORT (24/12/2026) : garé dans le hangar, il décolle par la piste SOUTERRAINE et sort de la
// montagne plein sud, vers Lyon. Le même avion que partout ailleurs (world/aviation.js) ; seule aide :
// sous la montagne il reste au milieu de la piste et le nez en bas, dehors il cabre tout seul un instant.
import * as THREE from 'three';
import { AX, BOUCHE, LIEUX, YB } from './plan.js';
import { makeFlyablePlane } from '../aviation.js';
import { carGeometry, makeCarMaterial } from '../carModels.js';
import { EN } from '../../i18n.js';

export function garerRafale(ctx, fort) {
  const [x, y, z, cap] = LIEUX.avion;
  let sorti = 1e9, dit = false;
  // (l'avion vole dans le monde entier : dans Lyon, il est posé dans SON repère — decale.js)
  const [wx, wy, wz] = ctx.dehors?.(x, y, z) ?? [x, y, z], ici = (p) => { const q = ctx.ici?.(p.x, p.y, p.z); return q ? { x: q[0], y: q[1], z: q[2] } : p; };
  const A = makeFlyablePlane(ctx.monde ?? ctx, wx, wz, cap, 0xb8c5d2, {
    jet: true, sol: wy, libre: true, plafond: 1900 - y + wy, label: 'E — Piloter le Rafale du fort',
    pilote(car, g, dt) {
      const q = ctx.playerPos(), dedans = q.z < BOUCHE.z + 2 && q.y < YB + 11 && Math.abs(q.x - AX) < 24;
      fort.envol = dedans;
      if (dedans) {
        sorti = 0; car.groundPitchMax = 0;
        if (!dit) { dit = true; ctx.notify?.(EN ? '🛫 Full throttle: the runway keeps you straight. Outside, pull up!' : '🛫 Pleins gaz : la piste te garde au milieu. Dehors, tire le manche !', 6000); }
        // cap sur l'axe de la piste, plus ferme à mesure qu'on file
        const vise = Math.PI - Math.max(-0.35, Math.min(0.35, (q.x - AX) * 0.06)); let e = vise - car.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
        if (Math.abs(e) < 1.3 && car.speed > 4) { car.heading += e * (1 - Math.exp(-dt * Math.min(4.5, car.speed / 12))); car.yawRate *= Math.exp(-dt * 6); }
        car.pitchRate = 0; car.pitch = Math.min(0, car.pitch);
      } else if ((sorti += dt) < 2.2) { car.groundPitchMax = 0.2; if (car.speed > 45 && car.pitch < 0.2 && Math.abs(car.roll) < 0.5) car.pitchRate = Math.max(car.pitchRate, 0.3); }
    },
  });
  A.groupe.userData.dansInterieur = true; A.groupe.name = 'rafale-du-fort';
  let t = 0;
  ctx.updatables.push((dt) => {
    if (A.auVol()) return; if (fort.envol) fort.envol = false; dit = false;
    const G = A.groupe, q = ctx.playerPos?.(); if (!q) return; const g = ici(G.position), chez = Math.hypot(g.x - x, g.z - z) < 30 && g.y < YB + 11;
    G.userData.forceHidden = chez && !fort.vues?.has('hangar') && !fort.vues?.has('piste'); if (G.userData.forceHidden) G.visible = false; else if (chez) G.visible = true;
    if (!chez && (t += dt) > 3) { t = 0; if (Math.hypot(q.x - g.x, q.z - g.z) > 420) A.ramener(); } // (Zita l'a fait rentrer)
  });
  return A;
}

/** trois véhicules du fort, garés le long du hangar : décor */
export function vehiculesDuFort(ctx, fort, O) {
  const g = fort.pieces.hangar.g, mat = makeCarMaterial({ lights: 'off' });
  for (const [type, x, z, cap, teinte] of [['suv', AX + 17.5, -146.5, Math.PI / 2, 0x3a4a45], ['suv', AX + 17.5, -142.6, Math.PI / 2, 0x3a4a45], ['utilitaire', AX - 18.5, -132.6, -Math.PI / 2, 0xd4602a]]) {
    const m = new THREE.InstancedMesh(carGeometry(type, 0), mat, 1); m.setMatrixAt(0, new THREE.Matrix4().makeRotationY(cap).setPosition(x, YB, z)); m.setColorAt(0, new THREE.Color(teinte)); m.frustumCulled = false; m.userData.noShadow = true; m.name = `fort-${type}`; g.add(m);
    O.bloc(x - 2.3, x + 2.3, YB, YB + 1.8, z - 0.95, z + 0.95);
  }
}
