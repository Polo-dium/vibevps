import * as THREE from 'three';

// CASQUE QUI SAUTE (07/12/2026, demande de Polo) — élimination d'un tir à la
// tête : un casque kaki s'envole de la tête de la victime (poussé dans le
// sens du tir, en tournoyant), rebondit au sol et y reste 6 s. Purement
// local (c'est le tireur qui le voit) ; 4 casques au plus, géométrie et
// matériaux partagés, 2 maillages par casque.

const MAX = 4;

export function createHelmetPop(ctx) {
  // coque (demi-sphère un peu aplatie) + jugulaire/bord
  const shell = new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  shell.scale(1, 0.82, 1.12);
  const rim = new THREE.TorusGeometry(0.152, 0.012, 5, 18);
  rim.rotateX(Math.PI / 2);
  rim.scale(1, 1, 1.12);
  rim.translate(0, 0.012, 0);
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x4f5a39, roughness: 0.75, metalness: 0.15, side: THREE.DoubleSide });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x2b2f24, roughness: 0.6, metalness: 0.3 });
  const live = []; // { g, v, w, life, rest, flat }

  function pop(head, from) {
    if (live.length >= MAX) ctx.scene.remove(live.shift().g);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(shell, shellMat), new THREE.Mesh(rim, rimMat));
    g.traverse((o) => { o.userData.noShadow = true; });
    g.position.set(head.x, head.y + 1.72, head.z);
    ctx.scene.add(g);
    let dx = head.x - from.x, dz = head.z - from.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    live.push({
      g, life: 6, rest: false, floor: head.y,
      v: new THREE.Vector3(dx * 3.2 + (Math.random() - 0.5), 4.2 + Math.random(), dz * 3.2 + (Math.random() - 0.5)),
      w: new THREE.Vector3(9 + Math.random() * 6, Math.random() * 4 - 2, Math.random() * 6 - 3),
      // posé à l'envers (coque au sol) une fois sur deux, sinon sur le flanc
      flat: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() < 0.5 ? Math.PI : 1.2, Math.random() * 6.3, 0)),
    });
  }

  ctx.updatables.push((dt) => {
    for (let i = live.length - 1; i >= 0; i--) {
      const h = live[i];
      h.life -= dt;
      if (h.life <= 0) { ctx.scene.remove(h.g); live.splice(i, 1); continue; }
      if (h.rest) { h.g.quaternion.slerp(h.flat, Math.min(1, dt * 8)); continue; }
      h.v.y -= 17 * dt;
      h.g.position.addScaledVector(h.v, dt);
      h.g.rotation.x += h.w.x * dt; h.g.rotation.y += h.w.y * dt; h.g.rotation.z += h.w.z * dt;
      if (h.g.position.y < h.floor + 0.09 && h.v.y < 0) {
        h.g.position.y = h.floor + 0.09;
        if (h.v.y > -2) { h.rest = true; continue; }
        h.v.y *= -0.35; h.v.x *= 0.5; h.v.z *= 0.5;
        h.w.multiplyScalar(0.5);
      }
    }
  });
  return pop;
}
