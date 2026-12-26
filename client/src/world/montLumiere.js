// LUMIÈRE DU MASSIF (18/12/2026, « un rendu toujours plus cool ») : la carte
// d'ombre du jeu ne porte qu'à quelques dizaines de mètres ; en montagne ce
// sont les VERSANTS qui se font de l'ombre (l'ubac à l'ombre le matin, l'ombre
// des aiguilles qui traverse la vallée au couchant). On la calcule sur le
// relief lui-même :
//   - R : OMBRE PORTÉE du relief pour la direction du soleil (ou de la lune)
//     du moment — marche de rayon dans la grille des altitudes, pénombre
//     douce ; refaite par tranches de ~2,5 ms par image dès que l'astre a
//     tourné de ~0,6°, publiée d'un coup (jamais d'image à moitié faite) ;
//   - G : OCCLUSION DU CIEL, fixe (8 directions) — couloirs, pieds de parois
//     et fonds de combes plus sombres, crêtes claires.
// Une seule texture RGBA de N × N en coordonnées monde (rangée 0 = nord),
// lue par le sol, les chalets, les épicéas et les routes (`lumPars`,
// `lumVertex`, `lumLights`). Aucun triangle, aucune passe de rendu.
import * as THREE from 'three';

export const LUM_PARS = `
  uniform sampler2D uLum; uniform float uLumHalf, uLumMix;
  vec2 mLum(vec3 w) {
    vec2 uv = (w.xz + uLumHalf) / (2.0 * uLumHalf);
    vec3 t = texture2D(uLum, clamp(uv, 0.002, 0.998)).rgb;
    // fondu de l'ombre précédente (B) vers la nouvelle (R) : elle GLISSE au lieu de sauter
    vec2 c = vec2(mix(t.b, t.r, uLumMix), t.g);
    float inMap = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    return mix(vec2(1.0, 0.92), c, inMap);
  }`;
// à poser après <lights_fragment_end> (Lambert et Standard) ; `L` = mLum(…)
export const LUM_LIGHTS = `
  reflectedLight.directDiffuse *= mLumV.r;
  reflectedLight.indirectDiffuse *= mix(1.0, mLumV.g, 0.8);`;

export function createLumiere(...a) { const it = createLumiereG(...a); for (;;) { const r = it.next(); if (r.done) return r.value; } }
export function* createLumiereG(ctx, grid, half) {
  const N = ctx.detail === 'bas' ? 384 : 576;
  const cell = (2 * half) / N;
  // altitudes ramenées à la grille de la texture (centre des cases)
  const hs = new Float32Array(N * N);
  const { n, res, half: gh, h } = grid;
  let hMax = -Infinity;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (!i && !(j & 63)) yield;
    const x = -half + (i + 0.5) * cell, z = -half + (j + 0.5) * cell;
    const gi = Math.min(n - 1, Math.max(0, Math.round((x + gh) / res))), gj = Math.min(n - 1, Math.max(0, Math.round((z + gh) / res)));
    const v = h[gj * n + gi];
    hs[j * N + i] = v;
    if (v > hMax) hMax = v;
  }
  const data = new Uint8Array(N * N * 4).fill(255);
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;

  // ---------- occlusion du ciel (demi-définition, 8 directions, 6 pas)
  {
    const M = N >> 1, ao = new Float32Array(M * M);
    const DIRS = [];
    for (let k = 0; k < 8; k++) DIRS.push([Math.cos((k * Math.PI) / 4 + 0.3), Math.sin((k * Math.PI) / 4 + 0.3)]);
    const STEPS = [1.5, 3, 6, 12, 24, 48]; // en cases de la grille fine (60 m … 1,9 km)
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      if (!i && !(j & 7)) yield;
      const ci = i * 2, cj = j * 2, h0 = hs[cj * N + ci];
      let occ = 0;
      for (const [dx, dz] of DIRS) {
        let mt = 0;
        for (const s of STEPS) {
          const a = Math.round(ci + dx * s), b = Math.round(cj + dz * s);
          if (a < 0 || b < 0 || a >= N || b >= N) break;
          const t = (hs[b * N + a] - h0) / (s * cell);
          if (t > mt) mt = t;
        }
        occ += mt / Math.sqrt(1 + mt * mt); // sinus de l'angle d'horizon
      }
      ao[j * M + i] = 1 - occ / 8;
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (!i && !(j & 31)) yield;
      const fx = Math.min(M - 1.001, i / 2), fz = Math.min(M - 1.001, j / 2), a = Math.floor(fx), b = Math.floor(fz), u = fx - a, v = fz - b;
      const k = b * M + a;
      const val = (ao[k] * (1 - u) + ao[k + 1] * u) * (1 - v) + (ao[k + M] * (1 - u) + ao[k + M + 1] * u) * v;
      // 1 = ciel entier ; un fond de couloir garde ~45 % de la lumière du ciel
      data[(j * N + i) * 4 + 1] = Math.round(255 * Math.min(1, Math.max(0.45, 0.2 + val * 0.95)));
    }
  }

  // ---------- ombre portée : une rangée de la texture à la fois
  const stage = new Uint8Array(N * N);
  const TMAX = 12000;
  function row(j, dx, dz, tanS) {
    for (let i = 0; i < N; i++) {
      // départ relevé selon la pente locale : sur un versant raide, la grille (plus
      // proche voisin) s'ombrait elle-même en bandes horizontales (route des Alpes, 19/12/2026)
      const k0 = j * N + i, gx = hs[k0 + (i < N - 1 ? 1 : 0)] - hs[k0 - (i > 0 ? 1 : 0)], gz = hs[k0 + (j < N - 1 ? N : 0)] - hs[k0 - (j > 0 ? N : 0)];
      const h0 = hs[k0] + 3 + 0.6 * Math.hypot(gx, gz);
      let t = cell * 1.6, m = 1; // m = plus petite marge (tangente) au-dessus du relief
      while (t < TMAX) {
        const a = Math.round(i + (dx * t) / cell), b = Math.round(j + (dz * t) / cell);
        if (a < 0 || b < 0 || a >= N || b >= N) break;
        const ray = h0 + t * tanS;
        if (ray > hMax) break;
        const mg = (ray - hs[b * N + a]) / t;
        if (mg < m) { m = mg; if (m < -0.03) break; }
        t += Math.max(cell * 0.8, t * 0.07);
      }
      // pénombre : marge de −0,01 à +0,045 (≈ 3°)
      const s = Math.min(1, Math.max(0, (m + 0.01) / 0.055));
      stage[j * N + i] = Math.round(255 * s * s * (3 - 2 * s));
    }
  }
  const cur = new THREE.Vector3(0, -1, 0); // direction de la dernière ombre publiée
  let job = null;
  // (19/12/2026, Polo : « les ombres avancent par saccades en début et fin de
  // journée ») : l'ombre publiée était remplacée d'un coup ~1 fois par seconde.
  // L'ancienne passe dans le canal B et le shader fond B → R sur la durée qui
  // sépare deux publications (`uLumMix`).
  let pubT = 0, fonduMs = 0, premier = true;
  const publish = () => {
    for (let k = 0; k < N * N; k++) { const o = k * 4; data[o + 2] = premier ? stage[k] : Math.round(data[o + 2] + (data[o] - data[o + 2]) * U.uLumMix.value); data[o] = stage[k]; }
    tex.needsUpdate = true;
    const now = performance.now();
    fonduMs = premier || fondre === false ? 0 : Math.min(2500, Math.max(250, now - pubT));
    pubT = now; premier = false;
    U.uLumMix.value = fonduMs ? 0 : 1;
  };
  let fondre = true;
  const start = (dir) => {
    const l = Math.hypot(dir.x, dir.z) || 1e-6;
    job = { j: 0, dx: dir.x / l, dz: dir.z / l, tanS: Math.max(0.005, dir.y / l), dir: dir.clone() };
  };
  // budget en ms ; `Infinity` = tout de suite (chargement, bancs)
  const work = (budget) => {
    if (!job) return;
    const t0 = performance.now();
    while (job.j < N) {
      row(job.j++, job.dx, job.dz, job.tanS);
      if (performance.now() - t0 > budget) return;
    }
    cur.copy(job.dir);
    job = null;
    publish();
  };
  const U = { uLum: { value: tex }, uLumHalf: { value: half }, uLumMix: { value: 1 } };
  const api = {
    U, tex, doux: false,
    // dir = direction VERS l'astre qui éclaire (monde, normalisée)
    update(dir, budget = 2.5) {
      // monde bâti par tranches (orDansLyon.js) : la première ombre aussi se fait en douceur
      if (api.doux) { if (!job) start(dir); work(budget); if (!job) api.doux = false; return; }
      // saut d'heure (voyage, banc photo, réglage) : tout de suite, sans tranche
      if (cur.dot(dir) < 0.995) { fondre = false; start(dir); work(Infinity); fondre = true; return; }
      if (fonduMs) U.uLumMix.value = Math.min(1, (performance.now() - pubT) / fonduMs);
      // (seuil resserré : ~0,35° au lieu de 0,6° — pas plus de calcul par image, des pas plus petits)
      if (!job && cur.dot(dir) < 0.99998) start(dir);
      work(budget);
    },
    bakeNow(dir) { fondre = false; start(dir); work(Infinity); fondre = true; },
  };
  return api;
}
