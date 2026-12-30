import * as THREE from 'three';

// TOITURES DE LA VRAIE VILLE 🏠 : à partir de l'empreinte OSM d'un immeuble,
// un toit en pente (bande inclinée du bord du mur vers un polygone rétréci,
// puis terrasson plat) — mansarde de zinc à lucarnes façon Bellecour, ou
// toit de tuiles canal à faible pente, la signature des toits de Lyon.
// Plus une corniche en saillie au sommet des murs. Tout est géométrie cuite
// dans les tuiles de ville existantes (aucun draw call par immeuble).

// Polygone décalé de `d` vers l'INTÉRIEUR (d < 0 : vers l'extérieur).
// Retourne null si le décalage dégénère (empreinte trop étroite, angles
// trop aigus, polygone retourné) — l'appelant garde alors un toit plat.
export function insetPolygon(pts, d) {
  const n = pts.length;
  if (n < 3) return null;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % n];
    area += x1 * z2 - x2 * z1;
  }
  if (Math.abs(area) < 1e-3) return null;
  const sgn = area > 0 ? 1 : -1; // intérieur à gauche si aire > 0
  const lines = [];
  for (let i = 0; i < n; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % n];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.25) return null;
    const ex = (x2 - x1) / len, ez = (z2 - z1) / len;
    const nx = -ez * sgn, nz = ex * sgn; // normale intérieure
    lines.push({ px: x1 + nx * d, pz: z1 + nz * d, ex, ez, nx, nz });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = lines[(i - 1 + n) % n], b = lines[i];
    const cr = a.ex * b.ez - a.ez * b.ex;
    let x, z;
    if (Math.abs(cr) < 0.05) {
      x = b.px; z = b.pz; // arêtes quasi alignées
    } else {
      const t = ((b.px - a.px) * b.ez - (b.pz - a.pz) * b.ex) / cr;
      x = a.px + a.ex * t;
      z = a.pz + a.ez * t;
    }
    // Limite d'onglet : un angle très aigu enverrait le sommet au loin
    if (Math.hypot(x - pts[i][0], z - pts[i][1]) > Math.abs(d) * 3.2) return null;
    out.push([x, z]);
  }
  let a2 = 0;
  for (let i = 0; i < n; i++) {
    const [x1, z1] = out[i], [x2, z2] = out[(i + 1) % n];
    a2 += x1 * z2 - x2 * z1;
    // chaque arête garde son sens (sinon le polygone s'est retourné)
    const ox = pts[(i + 1) % n][0] - pts[i][0], oz = pts[(i + 1) % n][1] - pts[i][1];
    if ((x2 - x1) * ox + (z2 - z1) * oz <= 0) return null;
  }
  if (Math.sign(a2) !== Math.sign(area)) return null;
  if (d > 0 && Math.abs(a2) < Math.abs(area) * 0.15) return null;
  return out;
}

// --- Tuiles canal : UNE forme, deux usages ------------------------------
// Relief en mètres au-dessus du voligeage (x le long de l'égout, y vers le
// faîtage) : couverts arrondis tous les 40 cm (colonnes alignées, comme les
// toits de Lyon) et rangs de 32 cm dont le bas repose sur le rang du dessous
// (ressaut de 2,8 cm). TUILE_GLSL (shader, de près) et tuileShade (JS, image
// cuite pour le loin) DOIVENT rester identiques.
// (30/12/2026, Polo : « les tuiles, de près, ça devient des carrés ») : le dessus était presque plat. Vrai couvert en demi-rond,
// plus large et plus haut au pied qu'en tête, posé sur un courant creux.
const RP = 0.4, RL = 0.32, RA = 0.082, RB = 0.017, RJ = 0.007, RC = 0.012;
const fract = (x) => x - Math.floor(x);
const hash2 = (a, b) => fract(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453);
function tuileH(x, y) {
  const t = fract(y / RL), s = Math.abs(fract(x / RP + 0.5) - 0.5) * 2, c = 0.74 - 0.06 * t, q = s / c;
  const j = hash2(Math.floor(x / RP + 0.5) % 5, Math.floor(y / RL) % 5);
  return q < 1 ? RC + (RA * (1 - 0.05 * t) + RJ * j) * Math.sqrt(1 - q * q) + RB * (1 - t) * Math.sqrt(1 - q * q) : RC * Math.min(1, (q - 1) / 0.5) ** 2 + RC * (1 - Math.min(1, (q - 1) * 6));
}
function tuileShade(x, y) {
  const e = 0.004;
  const h = tuileH(x, y);
  const dx = (tuileH(x + e, y) - tuileH(x - e, y)) / (2 * e);
  const dy = -RB / RL * (h > RC * 1.2 ? 1 : 0.2);
  let nx = -dx, ny = -dy, nz = 1;
  const nl = Math.hypot(nx, ny, nz);
  nx /= nl; ny /= nl; nz /= nl;
  // lumière moyenne d'un pan vu du ciel (bien plus d'en haut que de côté)
  const L = [0.3, 0.4, 0.866];
  const shade = Math.min(1.25, Math.max(0.35, (nx * L[0] + ny * L[1] + nz * L[2]) / L[2]));
  const c = tuileAlbedo(Math.floor(x / RP + 0.5) % 5, Math.floor(y / RL) % 5, h, fract(y / RL));
  return c.map((v) => v * shade);
}
function tuileAlbedo(cx, cy, h, t) {
  const j = hash2(cx, cy), j2 = hash2(cy + 7, cx + 3);
  const ao = (0.42 + 0.58 * Math.min(1, h / 0.075)) * (1 - 0.35 * Math.max(0, Math.min(1, (t - 0.8) / 0.2)));
  const b = 0.66 * (0.84 + 0.3 * j) * ao;
  return [b * (1 + 0.1 * (j2 - 0.5)), b, b * (1 - 0.14 * (j2 - 0.5))];
}

// Mêmes formules en GLSL. Parallaxe à OCCLUSION par marche de rayon dans ce
// relief analytique : aucune lecture de texture, 8 à 37 évaluations d'un cosinus
// selon l'incidence, seulement sur les pixels de tuiles proches (≤ ~5 cm par pixel).
const TUILE_GLSL = /* glsl */ `
float tuileHash(vec2 c) { return fract(sin(c.x * 12.9898 + c.y * 78.233) * 43758.5453); }
vec2 tuileCell(vec2 m) { return mod(floor(vec2(m.x / ${RP} + 0.5, m.y / ${RL})), 5.0); }
float tuileH(vec2 m) {
  float t = fract(m.y / ${RL}), s = abs(fract(m.x / ${RP} + 0.5) - 0.5) * 2.0, q = s / (0.74 - 0.06 * t);
  if (q < 1.0) return ${RC} + (${RA} * (1.0 - 0.05 * t) + ${RJ} * tuileHash(tuileCell(m)) + ${RB} * (1.0 - t)) * sqrt(1.0 - q * q);
  float a = min(1.0, (q - 1.0) / 0.5); return ${RC} * a * a + ${RC} * (1.0 - min(1.0, (q - 1.0) * 6.0));
}
`;

// Atlas 3 cases (u ∈ [0;1/3[ zinc + lucarne peinte, [1/3;2/3[ tuiles canal,
// [2/3;1[ zinc nu — sous les lucarnes 3D du palier Élevé), en
// niveaux de gris clairs : la couleur de sommet (zinc bleuté, terre cuite)
// donne la teinte, la texture le relief.
function makeRoofAtlas() {
  const W = 768, H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  // --- Zinc à joints debout + lucarne (case 256×256 = un module de fenêtre)
  g.fillStyle = '#d6dade';
  g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    g.fillStyle = 'rgba(70,76,86,0.55)';
    g.fillRect(x, 0, 3, 256);
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.fillRect(x + 3, 0, 2, 256);
  }
  // Coulures / patine
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(90,96,104,${0.04 + (i % 5) * 0.012})`;
    g.fillRect((i * 97) % 256, (i * 53) % 200, 6 + (i % 4) * 4, 40 + (i % 7) * 10);
  }
  // Case « zinc nu » : copie du zinc AVANT la lucarne peinte
  g.drawImage(c, 0, 0, 256, 256, 512, 0, 256, 256);
  // Lucarne : jouées de pierre, fronton cintré, vitre sombre à petits bois
  const lx = 92, lw = 72, ly = 70, lh = 120; // canvas : y vers le bas (haut du toit = 0)
  g.fillStyle = 'rgba(40,40,44,0.45)'; // ombre portée sous la lucarne
  g.fillRect(lx + 6, ly + 12, lw, lh);
  g.fillStyle = '#f2ece0';
  g.fillRect(lx, ly, lw, lh);
  g.beginPath();
  g.arc(lx + lw / 2, ly + 2, lw / 2 + 6, Math.PI, 0);
  g.fill();
  g.fillStyle = '#1f2833';
  g.fillRect(lx + 12, ly + 14, lw - 24, lh - 30);
  g.fillStyle = '#e8e2d4';
  g.fillRect(lx + lw / 2 - 2, ly + 14, 4, lh - 30);
  g.fillRect(lx + 12, ly + 50, lw - 24, 4);
  g.fillStyle = '#b9b2a4';
  g.fillRect(lx - 4, ly + lh - 14, lw + 8, 10); // appui
  // --- Tuiles canal : cuites depuis la MÊME forme que le relief du shader
  // (tuileShade) — au loin l'image prend le relais du relief sans saut.
  // Une case = 2 m × 1,6 m = 5 colonnes de couverts × 5 rangs.
  const img = g.createImageData(256, 256);
  for (let py = 0; py < 256; py++) {
    for (let px = 0; px < 256; px++) {
      // flipY de three : le haut du canvas = v = 1 (haut du pan)
      const lin = tuileShade((px + 0.5) / 256 * 2, (1 - (py + 0.5) / 256) * 1.6);
      const o = (py * 256 + px) * 4;
      for (let k = 0; k < 3; k++) img.data[o + k] = Math.round(255 * Math.pow(Math.min(1, lin[k]), 1 / 2.2));
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 256, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Matériau des pans de toit : la case d'atlas est choisie par sommet
// (attribut `atlas`), la répétition se fait dans le fragment (fract) avec
// des dérivées explicites pour éviter les liserés de mip aux raccords.
// relief : parallaxe des tuiles canal (paliers Moyen et Élevé). `?noparallaxe`
// la coupe pour comparer.
export function makeRoofSlopeMaterial(pbr, relief = true) {
  const params = { vertexColors: true, map: makeRoofAtlas() };
  const mat = pbr
    ? new THREE.MeshStandardMaterial({ ...params, roughness: 0.78, metalness: 0.05, envMapIntensity: 0.5 })
    : new THREE.MeshLambertMaterial(params);
  if (relief) mat.defines = { TUILE_RELIEF: '' };
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float atlas;\nvarying float vAtlas;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvAtlas = atlas;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vAtlas;\n${TUILE_GLSL}`)
      .replace('#include <map_fragment>', `
        float tuileK = 0.0;
        vec3 tuileN = vec3(0.0);
        #ifdef USE_MAP
          vec2 tuDx = dFdx(vMapUv), tuDy = dFdy(vMapUv);
          vec2 auv = vec2(fract(vMapUv.x) / 3.0 + vAtlas, fract(vMapUv.y));
          vec4 sampledDiffuseColor = textureGrad(map, auv,
            tuDx * vec2(1.0 / 3.0, 1.0), tuDy * vec2(1.0 / 3.0, 1.0));
          #ifdef TUILE_RELIEF
          {
            // mètres sur le pan : u = 2 m, v = 1,6 m (addRoof)
            vec2 m = vMapUv * vec2(2.0, 1.6);
            vec2 s0 = tuDx * vec2(2.0, 1.6), s1 = tuDy * vec2(2.0, 1.6);
            // repère tangent tiré des dérivées écran (hors branchement)
            vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
            vec3 Nv = normalize(vNormal);
            vec3 q1p = cross(q1, Nv), q0p = cross(Nv, q0);
            vec3 Tv = q1p * s0.x + q0p * s1.x;
            vec3 Bv = q1p * s0.y + q0p * s1.y;
            // pas de pixel en mètres : le relief s'efface au profit de
            // l'image cuite entre 2 et 5 cm par pixel (rangs de 32 cm)
            float fp = max(length(s0), length(s1));
            tuileK = abs(vAtlas - 0.3333) < 0.01 ? 1.0 - smoothstep(0.02, 0.05, fp) : 0.0;
            if (tuileK > 0.0) {
              Tv = normalize(Tv);
              Bv = normalize(Bv);
              vec3 Vv = normalize(vViewPosition) * -1.0;
              vec3 Vt = vec3(dot(Vv, Tv), dot(Vv, Bv), max(dot(Vv, Nv), 0.18));
              // la surface géométrique = le haut des couverts ; on descend
              // le long du rayon jusqu'à rencontrer la tuile
              const float RH = ${RA + RB + RJ + RC};
              // pas adaptés à l'incidence : 10 de face, 32 en rasant
              int steps = int(mix(32.0, 10.0, Vt.z));
              vec2 dm = -Vt.xy / Vt.z * (RH / float(steps)); float dz = RH / float(steps);
              // LE RESSAUT D'UN RANG EST UNE MARCHE (30/12/2026 : un point sur deux passait à travers, le bord des tuiles
              // sortait moucheté de noir) : chaque fois que le rayon change de rang, les deux côtés de la marche sont relevés
              vec2 a = m, p = m; float za = 0.0, z = 0.0, bord = 0.0, sy = dm.y > 0.0 ? 1.0 : -1.0; bool vu = false;
              for (int i = 0; i < 34; i++) {
                if (i > steps) break;
                vec2 b = a + dm; float zb = za + dz, ra = floor(a.y / ${RL}), rb = floor(b.y / ${RL});
                if (ra != rb) {
                  float yb = max(ra, rb) * ${RL}, k = clamp((yb - a.y) / dm.y, 0.0, 1.0), zc = za + dz * k; vec2 c = vec2(a.x + dm.x * k, yb);
                  if (zc >= RH - tuileH(c - vec2(0.0, sy * 1e-4))) { p = c - vec2(0.0, sy * 1e-4); z = zc; vu = true; }
                  else if (zc >= RH - tuileH(c + vec2(0.0, sy * 1e-4))) { p = c + vec2(0.0, sy * 1e-4); z = zc; bord = 1.0; break; } // la tranche de la tuile
                  else { a = c + vec2(0.0, sy * 1e-4); za = zc; }
                  if (vu) break;
                }
                if (zb >= RH - tuileH(b)) { p = b; z = zb; vu = true; break; }
                a = b; za = zb; p = b; z = zb;
              }
              if (vu) { // dichotomie entre le dernier point dehors et le premier dedans, sur le même rang
                vec2 b = p; float zb = z; for (int i = 0; i < 5; i++) { p = (a + b) * 0.5; z = (za + zb) * 0.5; if (z >= RH - tuileH(p)) { b = p; zb = z; } else { a = p; za = z; } }
                p = b; z = zb;
              }
              float h = tuileH(p), t = fract(p.y / ${RL});
              // normale : courbure relevée de part et d'autre, pente du rang ; la tranche regarde vers l'égout
              float dhx = clamp((tuileH(p + vec2(0.006, 0.0)) - tuileH(p - vec2(0.006, 0.0))) / 0.012, -3.0, 3.0);
              vec3 nt = bord > 0.5 ? normalize(vec3(-dhx * 0.5, -0.45, 1.0)) : normalize(vec3(-dhx, h > ${RC * 1.2} ? ${RB / RL} : 0.0, 1.0));
              tuileN = normalize(Tv * nt.x + Bv * nt.y + Nv * nt.z);
              // couleur de la tuile (mêmes formules que tuileAlbedo)
              vec2 cell = tuileCell(p);
              float j = tuileHash(cell), j2 = tuileHash(vec2(cell.y + 7.0, cell.x + 3.0));
              float ao = (0.42 + 0.58 * min(1.0, h / 0.075)) * (1.0 - 0.35 * clamp((t - 0.8) / 0.2, 0.0, 1.0)); if (bord > 0.5) ao = 0.40;
              float br = 0.66 * (0.84 + 0.3 * j) * ao;
              vec3 alb = vec3(br * (1.0 + 0.1 * (j2 - 0.5)), br, br * (1.0 - 0.14 * (j2 - 0.5)));
              sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, alb, tuileK);
            }
          }
          #endif
          diffuseColor *= sampledDiffuseColor;
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef TUILE_RELIEF
          if (tuileK > 0.0) normal = normalize(mix(normal, tuileN, tuileK));
        #endif`);
  };
  mat.customProgramCacheKey = () => 'roofAtlas' + (relief ? '|tuile' : '');
  return mat;
}

// Ajoute toiture + corniche d'un immeuble dans les accumulateurs de tuile.
// pts : empreinte (sens horaire, comme les murs), y1 : haut des murs.
// Retourne { yTop, inset } (yTop = altitude du terrasson, pour colliders
// et superstructures).
export function addRoof(tile, pts, y1, { kind, roofColor, stoneColor, cornice, dormers = null }) {
  // Points trop proches retirés (les arêtes minuscules cassent le décalage)
  const p = [];
  for (const q of pts) {
    const last = p[p.length - 1];
    if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > 0.3) p.push(q);
  }
  if (p.length > 3 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.3) p.pop();

  const tri = (arr, col, c, a, b, d, wantY) => {
    // triangle (a, b, d) orienté pour que sa normale ait le signe voulu
    // (wantY : +1 vers le ciel, -1 vers le sol, 0 = face extérieure, gérée
    // par l'ordre fourni)
    let B = b, D = d;
    if (wantY) {
      // composante y de (B - a) × (D - a)
      const ny = (B[2] - a[2]) * (D[0] - a[0]) - (B[0] - a[0]) * (D[2] - a[2]);
      if (Math.sign(ny) !== wantY) { B = d; D = b; }
    }
    arr.push(...a, ...B, ...D);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  };
  const flat = (poly, y, c) => {
    try {
      const tris = THREE.ShapeUtils.triangulateShape(poly.map(([x, z]) => new THREE.Vector2(x, z)), []);
      for (const [a, b, d] of tris) {
        tri(tile.rp, tile.rc, c, [poly[a][0], y, poly[a][1]], [poly[b][0], y, poly[b][1]], [poly[d][0], y, poly[d][1]], 1);
      }
    } catch { /* empreinte dégénérée */ }
  };
  // Quad vertical comme les murs : (bas1, bas2, haut2) = face extérieure
  const wallQuad = (arr, col, c, a, b, ya, yb, a2 = a, b2 = b) => {
    arr.push(a[0], ya, a[1], b[0], ya, b[1], b2[0], yb, b2[1],
      a[0], ya, a[1], b2[0], yb, b2[1], a2[0], yb, a2[1]);
    for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
  };

  // Corniche : bandeau saillant en pierre au sommet des murs
  if (cornice && p.length >= 3) {
    const out = insetPolygon(p, -0.32);
    if (out) {
      const yc = y1 - 0.34, yt = y1 + 0.05;
      for (let i = 0; i < p.length; i++) {
        const j = (i + 1) % p.length;
        wallQuad(tile.rp, tile.rc, stoneColor, out[i], out[j], yc, yt);
        // sous-face (vers le sol) et dessus (vers le ciel)
        const P1 = [p[i][0], yc, p[i][1]], P2 = [p[j][0], yc, p[j][1]];
        const O1 = [out[i][0], yc, out[i][1]], O2 = [out[j][0], yc, out[j][1]];
        tri(tile.rp, tile.rc, stoneColor, P1, P2, O2, -1);
        tri(tile.rp, tile.rc, stoneColor, P1, O2, O1, -1);
        const T = (q) => [q[0], yt, q[2]];
        tri(tile.rp, tile.rc, stoneColor, T(P1), T(P2), T(O2), 1);
        tri(tile.rp, tile.rc, stoneColor, T(P1), T(O2), T(O1), 1);
      }
    }
  }

  // corniche seule (toit réel posé à part, world/toitsReels.js)
  if (kind === 'aucun') return { yTop: y1, inset: null, poly: p };
  let inset = null, d = 0;
  if (kind !== 'plat' && p.length >= 3) {
    for (const dd of kind === 'zinc' ? [1.5, 1.1] : [3, 2.2, 1.5]) {
      inset = insetPolygon(p, dd);
      if (inset) { d = dd; break; }
    }
  }
  if (!inset) {
    flat(p, y1, roofColor);
    return { yTop: y1, inset: null, poly: p };
  }
  const zinc = kind === 'zinc';
  const mh = zinc ? 2.4 : d * 0.42; // mansarde raide / tuiles à ~23°
  const yTop = y1 + mh;
  const slopeLen = Math.hypot(d, mh);
  // Lucarnes en volume (palier Élevé) : la case de zinc nu remplace la
  // lucarne peinte, et chaque travée reçoit sa vraie lucarne (InstancedMesh)
  const real = zinc && dormers;
  const atlas = zinc ? (real ? 2 / 3 : 0) : 1 / 3;
  for (let i = 0; i < p.length; i++) {
    const j = (i + 1) % p.length;
    const len = Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]);
    if (real && len > 2.6) {
      const u = Math.max(1, Math.round(len / 3));
      for (let k = 0; k < u; k++) {
        const t = (k + 0.5) / u;
        if (t * len < 1.3 || (1 - t) * len < 1.3) continue;
        const Px = p[i][0] + (p[j][0] - p[i][0]) * t, Pz = p[i][1] + (p[j][1] - p[i][1]) * t;
        const Qx = inset[i][0] + (inset[j][0] - inset[i][0]) * t, Qz = inset[i][1] + (inset[j][1] - inset[i][1]) * t;
        const dd = Math.hypot(Qx - Px, Qz - Pz);
        if (dd < 0.5) continue;
        const ix = (Qx - Px) / dd, iz = (Qz - Pz) / dd; // vers l'intérieur
        const s0 = 0.22 * dd;
        dormers.push([Px + ix * s0, y1 + (mh * s0) / dd, Pz + iz * s0, Math.atan2(-ix, -iz)]);
      }
    }
    // zinc : un module de lucarne par travée de fenêtre (aligné sur la
    // façade) ; tuiles : ~2 m de tuile par répétition
    const u = zinc ? Math.max(1, Math.round(len / 3)) : len / 2;
    const v = zinc ? 1 : slopeLen / 1.6;
    wallQuad(tile.sp, tile.sc, roofColor, p[i], p[j], y1, yTop, inset[i], inset[j]);
    tile.suv.push(0, 0, u, 0, u, v, 0, 0, u, v, 0, v);
    for (let k = 0; k < 6; k++) tile.sa.push(atlas);
  }
  // Terrasson : zinc plus sombre, ou faîtage de tuiles
  const topC = roofColor.clone().multiplyScalar(zinc ? 0.82 : 0.9);
  if (zinc) flat(inset, yTop, topC);
  else {
    // Tuiles : le dessus reste couvert de tuiles (le gravier des
    // toits-terrasses, teinté terre cuite, faisait un aplat granuleux),
    // rangs parallèles au plus long côté, en mètres monde comme les pans
    let ex = 1, ez = 0, best = 0;
    for (let i = 0; i < inset.length; i++) {
      const q = inset[(i + 1) % inset.length];
      const l = Math.hypot(q[0] - inset[i][0], q[1] - inset[i][1]);
      if (l > best) { best = l; ex = (q[0] - inset[i][0]) / l; ez = (q[1] - inset[i][1]) / l; }
    }
    const uvOf = (x, z) => [(x * ex + z * ez) / 2, (-x * ez + z * ex) / 1.6];
    try {
      const tris = THREE.ShapeUtils.triangulateShape(inset.map(([x, z]) => new THREE.Vector2(x, z)), []);
      for (const [a, b, dd] of tris) {
        let A = inset[a], B = inset[b], D = inset[dd];
        if ((B[1] - A[1]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[1] - A[1]) < 0) [B, D] = [D, B];
        for (const q of [A, B, D]) {
          tile.sp.push(q[0], yTop, q[1]);
          tile.sc.push(topC.r, topC.g, topC.b);
          tile.suv.push(...uvOf(q[0], q[1]));
          tile.sa.push(atlas);
        }
      }
    } catch { /* empreinte dégénérée */ }
  }
  return { yTop, inset, poly: p };
}

// --- Superstructures en volume (InstancedMesh par tuile de ville) ---------
function colored(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const c = new THREE.Color(hex);
  const arr = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < arr.length; i += 3) { arr[i] = c.r; arr[i + 1] = c.g; arr[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

// Lucarne de mansarde : jouées en pierre, fenêtre à meneau, chapeau de zinc
// cintré. Origine = bas de la face avant posée sur le pan, +z vers la rue.
let dormerGeo = null, chimneyGeo = null;
export function dormerGeometry(mergeGeometries) {
  if (dormerGeo) return dormerGeo;
  const STONE = 0xece4d4, GLASS = 0x1c2430, ZINC = 0x8c949e;
  const body = new THREE.BoxGeometry(1.1, 1.3, 1.4);
  body.translate(0, 0.65, -0.7);
  const glass = new THREE.PlaneGeometry(0.64, 0.92);
  glass.translate(0, 0.66, 0.006);
  const mullion = new THREE.BoxGeometry(0.05, 0.92, 0.03);
  mullion.translate(0, 0.66, 0.012);
  const transom = new THREE.BoxGeometry(0.64, 0.04, 0.03);
  transom.translate(0, 0.86, 0.012);
  const sill = new THREE.BoxGeometry(0.86, 0.07, 0.12);
  sill.translate(0, 0.17, 0.04);
  const cap = new THREE.CylinderGeometry(0.62, 0.62, 1.55, 10, 1, false, 0, Math.PI);
  cap.rotateX(Math.PI / 2);
  cap.rotateZ(Math.PI / 2);
  cap.translate(0, 1.3, -0.7);
  dormerGeo = mergeGeometries([
    colored(body, STONE), colored(glass, GLASS), colored(mullion, STONE),
    colored(transom, STONE), colored(sill, STONE), colored(cap, ZINC),
  ]);
  return dormerGeo;
}

// Souche de cheminée lyonnaise : fût enduit (teinté par instance à la
// couleur de l'immeuble), dalle de couronnement, trois mitrons de terre cuite
export function chimneyGeometry(mergeGeometries) {
  if (chimneyGeo) return chimneyGeo;
  const stack = new THREE.BoxGeometry(0.95, 1.3, 0.52);
  stack.translate(0, 0.65, 0);
  const band = new THREE.BoxGeometry(1.0, 0.06, 0.57);
  band.translate(0, 1.05, 0);
  const slab = new THREE.BoxGeometry(1.06, 0.08, 0.62);
  slab.translate(0, 1.34, 0);
  const parts = [colored(stack, 0xffffff), colored(band, 0xe6e2da), colored(slab, 0xb8b6b0)];
  for (const x of [-0.3, 0, 0.3]) {
    const pot = new THREE.CylinderGeometry(0.085, 0.11, 0.34, 6, 1, true);
    pot.translate(x, 1.55, 0);
    parts.push(colored(pot, 0xc06a45));
  }
  chimneyGeo = mergeGeometries(parts);
  return chimneyGeo;
}
