import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

// MATÉRIAUX PBR PROCÉDURAUX, partagés (créés une fois, à la demande).
// Zéro image : chaque texture est peinte dans un canvas (bruit déterministe)
// puis convertie en normal map par un filtre de Sobel. Les matériaux
// MeshStandard lisent scene.environment (voir render/envmap.js) : l'acier
// renvoie le ciel, le bois verni accroche un spéculaire doux.

function makeRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

// Hauteur (canvas en niveaux de gris) → normal map tangentielle
export function heightToNormal(src, strength = 2) {
  const w = src.width, h = src.height;
  const data = src.getContext('2d').getImageData(0, 0, w, h).data;
  const out = canvas(w);
  // texture non carrée (atlas des conteneurs, 1024 × 256) : la normal map
  // doit avoir la MÊME forme — carrée, elle ne couvrait que le haut de
  // l'image (relief écrasé dans un bandeau, reste sans normale)
  out.height = h;
  const g = out.getContext('2d');
  const img = g.createImageData(w, h);
  const H = (x, y) => data[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return out;
}

function tex(c, { srgb = false, repeat = 1 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Bruit de valeur lissé, tuilable (somme d'octaves)
function paintNoise(g, size, rand, { octaves = 4, base = 128, amp = 60, cell = 32 } = {}) {
  const img = g.createImageData(size, size);
  const acc = new Float32Array(size * size);
  let a = amp;
  for (let o = 0; o < octaves; o++) {
    const n = Math.max(1, Math.round(size / cell));
    const grid = Array.from({ length: n * n }, () => rand() * 2 - 1);
    const at = (x, y) => grid[((y % n) + n) % n * n + (((x % n) + n) % n)];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n, fy = (y / size) * n;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = fx - x0, ty = fy - y0;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const v = (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) +
          (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
        acc[y * size + x] += v * a;
      }
    }
    cell /= 2;
    a /= 2;
  }
  for (let i = 0; i < acc.length; i++) {
    const v = Math.max(0, Math.min(255, base + acc[i]));
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

const cache = new Map();
function once(key, make) {
  if (!cache.has(key)) {
    const v = make();
    // Objets manufacturés : la saison (seasons.js) ne doit pas repeindre
    // un bazooka olive en roux d'automne.
    if (v?.isMaterial) v.userData.noSeason = true;
    cache.set(key, v);
  }
  return cache.get(key);
}

// --- Textures de base ---------------------------------------------------

// Métal : micro-rayures + taches d'usure → rugosité + relief fin
function metalMaps() {
  return once('metalMaps', () => {
    const size = 256, rand = makeRand(11);
    const c = canvas(size), g = c.getContext('2d');
    paintNoise(g, size, rand, { base: 120, amp: 50, cell: 64 });
    g.globalAlpha = 0.35;
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = rand() < 0.5 ? '#e0e0e0' : '#303030';
      g.lineWidth = 0.5 + rand();
      const x = rand() * size, y = rand() * size, l = 4 + rand() * 30, a = rand() * Math.PI;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    g.globalAlpha = 1;
    // TEINTE (données linéaires, multipliée à la couleur — elle-même
    // remontée d'autant, voir `worn`) : bronzage marbré autour de 0,45,
    // plages polies par le frottement, rayures qui mettent l'acier à nu
    // (jusqu'à 1,0), piqûres sombres
    const a = canvas(size), ga = a.getContext('2d');
    paintNoise(ga, size, rand, { base: 112, amp: 26, cell: 48 });
    for (let i = 0; i < 9; i++) {
      const x = rand() * size, y = rand() * size, r = 18 + rand() * 46;
      const gr = ga.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(190,190,188,${0.16 + rand() * 0.2})`);
      gr.addColorStop(1, 'rgba(190,190,188,0)');
      ga.fillStyle = gr;
      ga.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 150; i++) {
      // rayures fines, plutôt dans le sens de la longueur de l'arme
      const x = rand() * size, y = rand() * size, l = 3 + rand() * 26, an = (rand() - 0.5) * (rand() < 0.75 ? 0.5 : 3);
      ga.strokeStyle = `rgba(${225 + rand() * 30 | 0},${225 + rand() * 30 | 0},${220 + rand() * 30 | 0},${0.25 + rand() * 0.55})`;
      ga.lineWidth = 0.4 + rand() * 0.7;
      ga.beginPath(); ga.moveTo(x, y); ga.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); ga.stroke();
    }
    for (let i = 0; i < 500; i++) {
      ga.fillStyle = `rgba(30,28,26,${0.2 + rand() * 0.4})`;
      ga.fillRect(rand() * size, rand() * size, 1, 1);
    }
    return { rough: tex(c, { repeat: 2 }), normal: tex(heightToNormal(c, 1.2), { repeat: 2 }), tint: tex(a, { repeat: 2 }) };
  });
}
// Couleur d'un métal dont la carte de teinte vaut 0,45 en moyenne
// (÷ 0,34 et non 0,45 : le bronzage était si sombre qu'on n'y lisait aucun détail)
const worn = (color) => new THREE.Color(color).multiplyScalar(1 / 0.34);

// Bois verni : cernes serrés et ondulés, fil fin dans le sens de la
// longueur, fibres sombres, pores — 512 px (à 256 il était flou de près)
function woodMaps(hue) {
  return once(`wood${hue}`, () => {
    const size = 512, rand = makeRand(29);
    const col = canvas(size), g = col.getContext('2d');
    const h = canvas(size), gh = h.getContext('2d');
    const img = g.createImageData(size, size), ih = gh.createImageData(size, size);
    const base = new THREE.Color(hue);
    const phase = Array.from({ length: 8 }, () => rand() * 6.28);
    // fil : une valeur par ligne (constante le long de x), lissée
    const fil = new Float32Array(size);
    for (let y = 0; y < size; y++) fil[y] = rand();
    for (let k = 0; k < 2; k++) for (let y = 0; y < size; y++) fil[y] = (fil[y] + fil[(y + 1) % size]) / 2;
    const streak = new Float32Array(size); // fibres sombres : quelques lignes
    for (let i = 0; i < 16; i++) { const y = rand() * size | 0, w = 1 + rand() * 2 | 0, v = 0.1 + rand() * 0.2; for (let d = 0; d < w; d++) streak[(y + d) % size] = v; }
    const TAU = Math.PI * 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size, v = y / size;
        // (toutes les ondulations bouclent en x et en y : la texture se répète)
        const wob = Math.sin(u * TAU + phase[0]) * 1.6 + Math.sin(u * TAU * 3 + phase[1] + Math.sin(v * TAU * 2) * 0.8) * 0.5;
        const ring = 0.5 + 0.5 * Math.sin((v * 46 + wob) * TAU / 2);
        const grain = Math.pow(ring, 2.2);
        const pore = rand() < 0.035 ? 0.2 + rand() * 0.15 : 0;
        const fine = (fil[y] - 0.5) * 0.3 + (rand() - 0.5) * 0.06;
        const k = Math.max(0.3, 0.84 + grain * 0.17 + fine * 0.7 - streak[y] * 0.6 - pore);
        const i = (y * size + x) * 4;
        // le fond des cernes tire vers le brun sombre, les crêtes vers le miel
        img.data[i] = Math.min(255, base.r * 255 * k * (0.98 + grain * 0.04));
        img.data[i + 1] = Math.min(255, base.g * 255 * k);
        img.data[i + 2] = Math.min(255, base.b * 255 * k * (0.94 - grain * 0.06));
        img.data[i + 3] = 255;
        ih.data[i] = ih.data[i + 1] = ih.data[i + 2] = Math.max(0, grain * 0.5 + 0.45 + fine - pore * 1.6 - streak[y]) * 255;
        ih.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    gh.putImageData(ih, 0, 0);
    const map = tex(col, { srgb: true, repeat: 3 });
    map.anisotropy = 8;
    return { map, normal: tex(heightToNormal(h, 1.1), { repeat: 3 }) };
  });
}

// Grain fin (polymère, caoutchouc, tissu) : petit relief granuleux
function grainMaps() {
  return once('grain', () => {
    const size = 128, rand = makeRand(5);
    const c = canvas(size), g = c.getContext('2d');
    paintNoise(g, size, rand, { base: 128, amp: 90, cell: 8, octaves: 2 });
    // (répété 28 fois : à 6, le grain faisait des bosses d'un centimètre sur les crosses)
    return { normal: tex(heightToNormal(c, 1.5), { repeat: 28 }), rough: tex(c, { repeat: 28 }) };
  });
}

// Toile (vêtements) : trame croisée
function fabricMaps() {
  return once('fabric', () => {
    const size = 64;
    const c = canvas(size), g = c.getContext('2d');
    g.fillStyle = '#808080';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < size; i += 4) {
      g.fillStyle = '#a8a8a8';
      g.fillRect(i, 0, 2, size);
      g.fillStyle = '#5a5a5a';
      g.fillRect(0, i + 2, size, 1);
    }
    return { normal: tex(heightToNormal(c, 1.2), { repeat: 8 }) };
  });
}

// Grain de détail tuilable (niveaux de gris centrés sur 128) : multiplié
// en coordonnées MONDE sur les surfaces du décor (voir render/enhance.js),
// il casse le flou des petites textures quand on les regarde de près.
export function detailNoise() {
  return once('detail', () => {
    const size = 256, rand = makeRand(77);
    const c = canvas(size), g = c.getContext('2d');
    paintNoise(g, size, rand, { base: 128, amp: 70, cell: 32, octaves: 4 });
    // gravillons / pores
    for (let i = 0; i < 900; i++) {
      const v = rand() < 0.5 ? 70 : 190;
      g.fillStyle = `rgba(${v},${v},${v},0.35)`;
      g.fillRect(rand() * size, rand() * size, 1 + rand() * 1.5, 1 + rand() * 1.5);
    }
    return tex(c);
  });
}

// --- Matériaux ---------------------------------------------------------

export const PBR = {
  // Acier bronzé des armes (boîtier, canon)
  gunmetal: (color = 0x2e3034) => once(`gm${color}`, () => {
    const m = metalMaps();
    return new THREE.MeshStandardMaterial({
      color: worn(color), map: m.tint, metalness: 0.72, roughness: 0.5, envMapIntensity: 1.25,
      roughnessMap: m.rough, normalMap: m.normal, normalScale: new THREE.Vector2(0.5, 0.5),
    });
  }),
  // Métal brut, plus clair et plus brillant (pièces usinées, marteau)
  steel: (color = 0x8a9099) => once(`st${color}`, () => {
    const m = metalMaps();
    return new THREE.MeshStandardMaterial({
      color: worn(color).multiplyScalar(0.8), map: m.tint, metalness: 0.9, roughness: 0.32, envMapIntensity: 1.3,
      roughnessMap: m.rough, normalMap: m.normal, normalScale: new THREE.Vector2(0.3, 0.3),
    });
  }),
  wood: (color = 0x8a4f26) => once(`wd${color}`, () => {
    const m = woodMaps(color);
    return new THREE.MeshStandardMaterial({
      map: m.map, normalMap: m.normal, normalScale: new THREE.Vector2(0.7, 0.7),
      metalness: 0, roughness: 0.42, envMapIntensity: 1, // verni : il accroche la lumière
    });
  }),
  polymer: (color = 0x1e1f22) => once(`py${color}`, () => {
    const m = grainMaps();
    return new THREE.MeshStandardMaterial({
      color, metalness: 0.05, roughness: 0.68, envMapIntensity: 0.9,
      normalMap: m.normal, normalScale: new THREE.Vector2(0.3, 0.3),
    });
  }),
  // Peinture militaire / laquée (bazooka, minigun)
  paint: (color) => once(`pt${color}`, () => {
    const m = metalMaps();
    return new THREE.MeshStandardMaterial({
      color: worn(color).multiplyScalar(0.85), map: m.tint, metalness: 0.3, roughness: 0.55, envMapIntensity: 1,
      roughnessMap: m.rough, normalMap: m.normal, normalScale: new THREE.Vector2(0.3, 0.3),
    });
  }),
  glass: (color = 0x2a5570) => once(`gl${color}`, () => new THREE.MeshStandardMaterial({
    color, metalness: 0.2, roughness: 0.05,
  })),
  fabric: (color) => once(`fb${color}`, () => new THREE.MeshStandardMaterial({
    color, metalness: 0, roughness: 0.9,
    normalMap: fabricMaps().normal, normalScale: new THREE.Vector2(0.6, 0.6),
  })),
  skin: (color = 0xe0b48e) => once(`sk${color}`, () => new THREE.MeshStandardMaterial({
    color, metalness: 0, roughness: 0.62,
    normalMap: grainMaps().normal, normalScale: new THREE.Vector2(0.15, 0.15),
  })),
  // Gant tactique : cuir synthétique mat
  glove: (color = 0x2a2c30) => once(`gv${color}`, () => new THREE.MeshStandardMaterial({
    color, metalness: 0.05, roughness: 0.66,
    normalMap: grainMaps().normal, normalScale: new THREE.Vector2(0.5, 0.5),
  })),
};

// --- Géométrie : profils extrudés --------------------------------------

// Silhouette de profil (u = vers l'avant/le canon, v = vers le haut)
// extrudée sur `width` (axe x) et biseautée. Le résultat pointe vers -z,
// comme tout ce qui est tenu en vue subjective, centré en x.
export function profileGeo(points, width, { bevel = 0.004, segments = 2, holes = [], thick = bevel, inset = bevel, smooth = true } = {}) {
  const shape = new THREE.Shape(points.map(([u, v]) => new THREE.Vector2(u, v)));
  for (const hole of holes) shape.holes.push(new THREE.Path(hole.map(([u, v]) => new THREE.Vector2(u, v))));
  // SECTION ARRONDIE : `thick` = part de l'épaisseur prise par l'arrondi (de
  // chaque côté), `inset` = retrait du flanc plat par rapport à la silhouette.
  // La silhouette, elle, ne bouge pas : le contour dessiné + `bevel`, comme
  // avant (les mires et les prises de mains ont été relevées dessus).
  const t = Math.min(thick, width * 0.47);
  const depth = Math.max(0.001, width - t * 2);
  let geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: t, bevelSize: inset, bevelOffset: bevel - inset,
    bevelSegments: segments, curveSegments: 8,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(Math.PI / 2); // u → -z, épaisseur → x
  geo.computeVertexNormals();
  // normales lissées par-dessus l'arrondi (les vraies arêtes, > 38°, restent vives)
  if (smooth && bevel > 0) geo = toCreasedNormals(geo, 0.66);
  return geo;
}

// Jusqu'où arrondir un profil sans le déformer : « épaisseur » du contour
// (2 × aire / périmètre ≈ petit côté d'une pièce allongée) et angle le plus
// aigu (un onglet trop rentré se retourne)
export function profileRoundness(points) {
  let area = 0, per = 0, sharp = Math.PI;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = points[i], [x1, y1] = points[(i + 1) % n], [x2, y2] = points[(i + 2) % n];
    area += x0 * y1 - x1 * y0;
    const ax = x0 - x1, ay = y0 - y1, bx = x2 - x1, by = y2 - y1;
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    per += la;
    if (la > 0.006 && lb > 0.006) sharp = Math.min(sharp, Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)))));
  }
  return { size: Math.abs(area) / (per || 1), sharp };
}

// Rectangle aux coins arrondis, en points de profil (u, v)
export function roundedRect(u0, v0, u1, v1, r, steps = 3) {
  const pts = [];
  const corner = (cu, cv, a0) => {
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (i / steps) * (Math.PI / 2);
      pts.push([cu + Math.cos(a) * r, cv + Math.sin(a) * r]);
    }
  };
  corner(u1 - r, v0 + r, -Math.PI / 2);
  corner(u1 - r, v1 - r, 0);
  corner(u0 + r, v1 - r, Math.PI / 2);
  corner(u0 + r, v0 + r, Math.PI);
  return pts;
}
