import * as THREE from 'three';

// LIGNE D'HORIZON DES COLLINES (10/12/2026) : au palier Moyen la portée de vue
// s'arrête à ~850 m et la brume y avale tout — Fourvière et la Croix-Rousse
// disparaissaient de la Presqu'île, alors que c'est LA silhouette de Lyon
// (photo de Polo depuis la fosse aux ours). Un maillage grossier des
// collines (relief + hauteur moyenne du bâti, mailles de ~40 m) est dessiné
// SEULEMENT au-delà de la portée de vue, avec une brume qui s'allège en
// altitude : la ligne de visée vers un sommet sort de la couche de brume
// posée sur la ville, comme en vrai. 1 draw call, quelques milliers de
// triangles, aucune ombre.
export function buildSkyline(ctx, data) {
  const B = ctx.worldBound;
  const th = ctx.terrainHeight;
  if (!B || !th) return null;
  const N = 140, step = (2 * B) / N;
  // bâti par maille : hauteur moyenne pondérée par l'emprise, couverture
  const cover = new Float32Array(N * N), hsum = new Float32Array(N * N);
  const cellOf = (x, z) => {
    const i = Math.floor((x + B) / step), j = Math.floor((z + B) / step);
    return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i;
  };
  for (const b of data.buildings ?? []) {
    const p = b.p;
    if (!p || p.length < 6 || b.sousSol) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      minX = Math.min(minX, p[i]); maxX = Math.max(maxX, p[i]);
      minZ = Math.min(minZ, p[i + 1]); maxZ = Math.max(maxZ, p[i + 1]);
    }
    const c = cellOf((minX + maxX) / 2, (minZ + maxZ) / 2);
    if (c < 0) continue;
    const a = Math.min((maxX - minX) * (maxZ - minZ) * 0.7, step * step);
    cover[c] += a;
    hsum[c] += a * Math.max(3, b.h ?? 10);
  }
  const lift = (c) => {
    if (c < 0) return 0;
    const cv = Math.min(1, cover[c] / (step * step));
    const h = cover[c] > 0 ? hsum[c] / cover[c] : 0;
    return h * Math.min(1, cv * 1.6) * 0.85;
  };
  const isW = (x, z) => ctx.waterMask?.isWater(x, z);
  // sommets
  const M = N + 1;
  const pos = new Float32Array(M * M * 3), col = new Float32Array(M * M * 3), ground = new Float32Array(M * M);
  const roof = new THREE.Color(0x8a6a58), wood = new THREE.Color(0x4f5c44), c = new THREE.Color();
  for (let j = 0; j < M; j++) {
    for (let i = 0; i < M; i++) {
      const x = -B + i * step, z = -B + j * step, k = j * M + i;
      const g = isW(x, z) ? 0 : th(x, z);
      ground[k] = g;
      const cell = cellOf(Math.min(x, B - 1), Math.min(z, B - 1));
      const built = lift(cell);
      // balmes boisées : les pentes sans bâti portent des arbres (~8 m)
      const y = g + (built > 2 ? built : g > 12 ? 8 : 0);
      pos[k * 3] = x; pos[k * 3 + 1] = y - 1.5; pos[k * 3 + 2] = z;
      c.copy(wood).lerp(roof, Math.min(1, built / 12));
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
    }
  }
  // mailles : seulement sur les collines (la ville plate reste à la brume)
  const idx = [];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * M + i, b = a + 1, d = a + M, e = d + 1;
      if (Math.max(ground[a], ground[b], ground[d], ground[e]) < 14) continue;
      idx.push(a, d, b, b, d, e);
    }
  }
  if (!idx.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const U = { uSkyNear: { value: 800 } };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.userData.noSeason = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSkyNear = U.uSkyNear;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uSkyNear;\nvarying float vSkyD;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vec3 skW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vSkyD = length(skW.xz - cameraPosition.xz);
        #ifdef USE_FOG
        // brume allégée vers les sommets (même loi que landmarkFog), raccord
        // exact à la portée de vue
        float skK = mix(1.0, 0.3, smoothstep(12.0, 110.0, skW.y)); // × brume de vallée (×0,5)
        vFogDepth *= mix(1.0, skK, smoothstep(uSkyNear, uSkyNear * 1.7, vSkyD));
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSkyNear;\nvarying float vSkyD;')
      .replace('void main() {', 'void main() {\n  if (vSkyD < uSkyNear * 0.92) discard;');
  };
  mat.customProgramCacheKey = () => 'skyline';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'skyline';
  mesh.userData.noShadow = true;
  mesh.userData.noCull = true;
  mesh.userData.noTile = true;
  mesh.castShadow = mesh.receiveShadow = false;
  ctx.scene.add(mesh);
  ctx.updatables.push(() => {
    const v = ctx.viewDistance ?? 800;
    U.uSkyNear.value = v;
    mesh.visible = !ctx.inHiFi && !ctx.farCityOn && !ctx.couronne?.lyonVisible; // la ville lointaine en rendu plat la remplace
  });
  return { tris: idx.length / 3 };
}
