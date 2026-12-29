// PHARE DE RECHERCHE d'un hélicoptère (29/12/2026) : aucune vraie lumière. Un faisceau (UN panneau tourné vers l'œil,
// en halo le long de l'axe) et une tache additive posée là où il touche le sol ou un mur. La nuit surtout.
import * as THREE from 'three';

const _z = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
export function creerPhare(ctx, { portee = 420, ouverture = 0.1, nom = 'phare-police' } = {}) {
  const U = { uK: { value: 0 }, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uR: { value: 1 } }, add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false };
  const fais = new THREE.Mesh(new THREE.PlaneGeometry(2, 1, 1, 12).translate(0, 0.5, 0), new THREE.ShaderMaterial({ ...add, uniforms: U,
    vertexShader: 'uniform vec3 uA, uB; uniform float uR; varying vec2 vP; void main() { vec3 p = mix(uA, uB, position.y), ax = normalize(uB - uA), vu = normalize(p - cameraPosition), c = cross(ax, vu); c /= max(length(c), 0.02); vP = vec2(position.x, position.y); gl_Position = projectionMatrix * viewMatrix * vec4(p + c * position.x * mix(0.16, uR, position.y), 1.0); }',
    fragmentShader: 'uniform float uK; varying vec2 vP; void main() { float g = exp(-vP.x * vP.x * 4.5) - 0.011; gl_FragColor = vec4(vec3(0.82, 0.9, 1.0) * uK * max(g, 0.0) * (0.42 * pow(1.0 - vP.y, 1.6) + 0.05 * (1.0 - vP.y)), 1.0); }' }));
  const tache = new THREE.Mesh(new THREE.RingGeometry(0.001, 1, 36, 5), new THREE.ShaderMaterial({ ...add, uniforms: { uK: { value: 0 } }, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    vertexShader: 'attribute vec2 aP; varying vec2 vP; void main() { vP = aP; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK; varying vec2 vP; void main() { float r = length(vP), g = smoothstep(1.0, 0.72, r) * (0.62 + 0.38 * exp(-r * r * 5.0)); gl_FragColor = vec4(vec3(0.86, 0.92, 1.0) * g * uK, 1.0); }' }));
  const pos = tache.geometry.attributes.position, plat = pos.array.slice(); { const q = new Float32Array(pos.count * 2); for (let i = 0; i < pos.count; i++) { q[i * 2] = plat[i * 3]; q[i * 2 + 1] = plat[i * 3 + 1]; } tache.geometry.setAttribute('aP', new THREE.BufferAttribute(q, 2)); }
  for (const o of [fais, tache]) { o.name = nom; o.frustumCulled = false; o.visible = false; o.renderOrder = 7; Object.assign(o.userData, { noShadow: true, noCull: true, noTile: true, noSeason: true }); ctx.scene.add(o); }
  const H = (x, z) => ctx.terrainHeight?.(x, z) ?? 0; let k = 0, drape = false; const but = new THREE.Vector3(), O = {
    but, get k() { return k; },
    /** o : le projecteur, d : direction du monde (norme 1), on : allumé, nuit 0..1 */
    maj(dt, o, d, on, nuit = 1) {
      k += ((on ? 0.12 + 0.88 * Math.min(1, nuit * 1.4) : 0) - k) * Math.min(1, dt * 7); const vu = k > 0.01; fais.visible = tache.visible = vu; if (!vu) return;
      let L = Math.min(portee, ctx.worldHit?.(a.copy(o).addScaledVector(d, 2.5), d, portee) ?? portee) + 2.5, mur = L < portee;
      if (d.y < -0.02) for (let s = 4, p = 0; s < L; p = s, s += Math.max(3, s * 0.05)) if (o.y + d.y * s <= H(o.x + d.x * s, o.z + d.z * s)) { let u = p, v = s; for (let i = 0; i < 9; i++) { const m = (u + v) / 2; if (o.y + d.y * m <= H(o.x + d.x * m, o.z + d.z * m)) v = m; else u = m; } L = v; mur = false; break; }
      but.copy(o).addScaledVector(d, L); const h = H(but.x, but.z), R = Math.max(0.8, L * ouverture), pose = L < portee + 2;
      if (mur && but.y - h < 0.6) mur = false; // (touché au ras du sol : elle se couche au lieu de se dresser)
      if (!mur) n.set(H(but.x - 1.5, but.z) - H(but.x + 1.5, but.z), 3, H(but.x, but.z - 1.5) - H(but.x, but.z + 1.5)).normalize(); else n.copy(d).negate().setY(but.y - h > 0.6 ? 0 : 1).normalize();
      tache.visible = pose; tache.position.copy(but).addScaledVector(n, 0.12); tache.quaternion.setFromUnitVectors(_z, n); const biais = Math.min(2.6, 1 / Math.max(0.36, Math.abs(n.dot(d))));
      // tache étirée dans le sens du faisceau
      b.copy(d).addScaledVector(n, -d.dot(n)); if (b.lengthSq() > 1e-4) { b.normalize(); c.crossVectors(n, b); m4.makeBasis(b, c, n); tache.quaternion.setFromRotationMatrix(m4); } tache.scale.set(R * biais, R, 1);
      // au sol, elle épouse le terrain : chaque point est posé dessus
      if (!mur && pose) { tache.updateMatrix(); a.set(plat[0], plat[1], 0); for (let i = 0; i < pos.count; i++) { a.set(plat[i * 3], plat[i * 3 + 1], 0).applyMatrix4(tache.matrix); pos.setXYZ(i, a.x - but.x, H(a.x, a.z) - but.y + 0.18, a.z - but.z); } pos.needsUpdate = true; drape = true; tache.position.copy(but); tache.quaternion.identity(); tache.scale.set(1, 1, 1); } else if (drape) { pos.array.set(plat); pos.needsUpdate = true; drape = false; }
      tache.updateMatrix(); tache.updateMatrixWorld(true);
      tache.material.uniforms.uK.value = k * 0.85 * Math.min(1, 1.3 - L / portee * 0.7); U.uK.value = k; U.uA.value.copy(o); U.uB.value.copy(but); U.uR.value = R;
    },
    couper() { k = 0; fais.visible = tache.visible = false; }, objets: [fais, tache],
  };
  return O;
}
const m4 = new THREE.Matrix4();
