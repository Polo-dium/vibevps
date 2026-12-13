import * as THREE from 'three';

// CANON QUI CHAUFFE (07/12/2026, demande de Polo) — après une longue rafale,
// le bout du canon rougit (manchon additif en couleurs de sommets, aucune
// lumière) puis FUME en refroidissant : une trentaine de volutes en UN
// nuage de points (1 draw call), dans le monde, qui montent et se dissipent.
// La chauffe (`temp`, 0..1) est tenue par weapon.js : chaque tir la monte
// (un peu pour les automatiques, plus pour les gros calibres), elle retombe
// d'elle-même en ~10 s.

const N = 32;

// Bouche du canon d'un modèle : point le plus en avant (−z) du modèle, au
// centre des sommets situés dans les 2 premiers centimètres (mis en cache)
export function muzzleOf(model) {
  if (model.userData.muzzle !== undefined) return model.userData.muzzle;
  model.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const pts = [];
  const v = new THREE.Vector3();
  model.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes.position) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 1) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(m).toArray());
  });
  if (!pts.length) return (model.userData.muzzle = null);
  let zMin = Infinity;
  for (const p of pts) zMin = Math.min(zMin, p[2]);
  let x = 0, y = 0, n = 0;
  for (const p of pts) if (p[2] < zMin + 0.02) { x += p[0]; y += p[1]; n++; }
  return (model.userData.muzzle = new THREE.Vector3(x / n, y / n, zMin));
}

export function createBarrelHeat(scene) {
  // Manchon de chauffe : tube ouvert, plus vif vers la bouche
  const LEN = 0.16;
  const glowGeo = new THREE.CylinderGeometry(0.0185, 0.0185, LEN, 14, 6, true);
  glowGeo.rotateX(Math.PI / 2); // le long de z ; z = −LEN/2 côté bouche
  {
    const p = glowGeo.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = Math.max(0, Math.min(1, 0.5 - p.getZ(i) / LEN)); // 1 à la bouche, 0 au fond
      const a = k * k;
      col[i * 3] = a; col[i * 3 + 1] = a * 0.42; col[i * 3 + 2] = a * 0.12;
    }
    glowGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const glowMat = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const glow = new THREE.Mesh(glowGeo, glowMat);
  glow.visible = false;
  glow.frustumCulled = false;
  glow.userData.noShadow = true;

  // Volutes de fumée : points doux, taille et opacité par point
  const pos = new Float32Array(N * 3), alpha = new Float32Array(N), size = new Float32Array(N);
  const vel = Array.from({ length: N }, () => new THREE.Vector3());
  const life = new Float32Array(N), maxLife = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const uScale = { value: 600 };
  const smokeMat = new THREE.ShaderMaterial({
    uniforms: { uScale },
    transparent: true, depthWrite: false,
    vertexShader: `attribute float aAlpha; attribute float aSize; varying float vA;
      uniform float uScale;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vA = aAlpha;
        gl_PointSize = aSize * uScale / max(0.05, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = clamp(1.0 - dot(c, c) * 4.0, 0.0, 1.0);
        if (vA * d < 0.004) discard;
        gl_FragColor = vec4(vec3(0.78, 0.8, 0.82), vA * d * d);
      }`,
  });
  const smoke = new THREE.Points(geo, smokeMat);
  smoke.frustumCulled = false;
  smoke.userData.noShadow = true;
  smoke.visible = false;
  scene.add(smoke);
  let next = 0, emitT = 0, alive = 0;
  const _m = new THREE.Vector3();

  return {
    // le manchon suit le modèle en main (null : aucune arme à feu)
    attach(model) {
      if (glow.parent) glow.parent.remove(glow);
      const mz = model ? muzzleOf(model) : null;
      if (!mz) return;
      glow.position.set(mz.x, mz.y, mz.z + 0.012 + LEN / 2);
      model.add(glow);
    },
    // temp 0..1 ; `idle` = le tireur a lâché la détente (la fumée sort alors)
    update(dt, temp, idle, camera) {
      const k = Math.max(0, Math.min(1, (temp - 0.38) / 0.5));
      glow.visible = k > 0.01 && Boolean(glow.parent);
      glowMat.opacity = k * (0.75 + 0.1 * Math.sin(performance.now() / 90));
      // fumée : d'autant plus dense que le canon est chaud
      if (glow.parent && idle && temp > 0.28) {
        emitT -= dt;
        if (emitT <= 0) {
          emitT = 0.16 - 0.1 * Math.min(1, temp);
          glow.updateWorldMatrix(true, false);
          _m.set(0, 0, -LEN / 2).applyMatrix4(glow.matrixWorld);
          const i = next; next = (next + 1) % N;
          pos[i * 3] = _m.x; pos[i * 3 + 1] = _m.y; pos[i * 3 + 2] = _m.z;
          vel[i].set((Math.random() - 0.5) * 0.06, 0.22 + Math.random() * 0.12, (Math.random() - 0.5) * 0.06);
          maxLife[i] = life[i] = 1.1 + Math.random() * 0.6;
          size[i] = 0.02;
        }
      }
      alive = 0;
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) { alpha[i] = 0; continue; }
        alive++;
        life[i] -= dt;
        const t = 1 - Math.max(0, life[i]) / maxLife[i]; // 0 → 1
        vel[i].x += (Math.random() - 0.5) * 0.25 * dt; // volute qui ondule
        vel[i].z += (Math.random() - 0.5) * 0.25 * dt;
        pos[i * 3] += vel[i].x * dt; pos[i * 3 + 1] += vel[i].y * dt; pos[i * 3 + 2] += vel[i].z * dt;
        size[i] = 0.02 + 0.09 * t;
        alpha[i] = 0.32 * Math.sin(Math.min(1, t * 1.3) * Math.PI) * (1 - t * 0.5);
      }
      smoke.visible = alive > 0;
      if (alive) {
        geo.attributes.position.needsUpdate = true;
        geo.attributes.aAlpha.needsUpdate = true;
        geo.attributes.aSize.needsUpdate = true;
        // taille à l'écran : demi-hauteur de l'image / tan(demi-champ)
        const h = (window.innerHeight || 720) * Math.min(2, window.devicePixelRatio || 1);
        uScale.value = ((h / 2) / Math.tan((camera.fov * Math.PI) / 360)) * (camera.zoom || 1);
      }
    },
  };
}
