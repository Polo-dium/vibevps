import { withMatiere } from '../render/matieres.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRand } from './layout.js';
import { landmarkFog } from '../render/atmosphere.js';
import { MAP } from './mapScale.js';
import { roadHalf } from './roadfit.js';
import { sculpt, paint } from '../render/sculpt.js';
import { detail } from '../render/detail.js';

// PLACES ET REPÈRES DU VRAI LYON (ville OSM) : les données OSM n'ont que
// les bâtiments et les rues — les grandes places restaient en sol nu (en
// herbe au pied de la Croix-Rousse !). On les dalle à leur vraie position
// (coordonnées GPS → repère du jeu, même projection que tools/fetch-osm.mjs)
// et on y pose leurs fontaines : Bartholdi aux Terreaux, les Jacobins,
// Saint-Jean. Plus la tour métallique de Fourvière, absente des données.
// Les immeubles OSM recouvrent naturellement le dallage là où ils sont :
// pas besoin de découper les places au contour exact.

const LAT0 = 45.7578, LON0 = 4.8320;
export function lyonXZ(lat, lon, scale = 0.5) {
  return [
    (lon - LON0) * 111320 * Math.cos((LAT0 * Math.PI) / 180) * scale,
    (LAT0 - lat) * 111132 * scale,
  ];
}

// [nom, lat, lon, largeur réelle (m, est-ouest), profondeur réelle (nord-sud), rotation (°), fontaine]
const PLACES = [
  ['Place des Terreaux', 45.76742, 4.83345, 105, 82, 0, 'bartholdi'],
  ['Place de la Comédie', 45.76765, 4.83585, 50, 38, 0, null],
  ['Place des Jacobins', 45.760513, 4.833536, 64, 56, 0, 'jacobins'], // point de la fontaine (11/12)
  // République et Célestins : points corrigés le 11/12/2026 (Célestins :
  // coordonnées Wikipédia ; République : élargissement de la rue de la
  // République relevé sur le bâti OSM, ~100 m plus au sud que l'ancien point)
  ['Place de la République', 45.76074, 4.83571, 56, 92, 0, 'jets'],
  ['Place Saint-Jean', 45.76075, 4.82810, 44, 36, 0, 'saintjean'],
  ['Place des Célestins', 45.759791, 4.831837, 52, 52, 45, null],
  ['Place Sathonay', 45.76965, 4.83020, 48, 52, 0, null],
  ['Place Carnot', 45.75065, 4.82755, 150, 105, 20, null],
  // PLATEAU DE LA CROIX-ROUSSE (13/12/2026) : la place (10 500 m², deux
  // parties, statue de Jacquard au centre) et l'esplanade du Gros Caillou au
  // bout du boulevard. Sans plan, les jardins des collines (jardins.js) les
  // fermaient de murs comme des jardins privés. Points : place = partie sud
  // relevée sur le bâti OSM (au nord du boulevard, à l'ouest de la Grande
  // Rue) ; Gros Caillou = moyenne de deux relevés publiés (45,774554 /
  // 4,835005 et 45,774745 / 4,834765).
  ['Place de la Croix-Rousse', 45.774852, 4.832064, 80, 120, 0, null],
  ['Esplanade du Gros Caillou', 45.77465, 4.834885, 70, 70, 0, null],
  // Parvis ouest de la gare Part-Dieu (13/12/2026) : une plaine dallée vide
  // de 250 m entre la gare et le boulevard Vivier-Merle
  ['Place Charles-Béraudier', 45.7605, 4.8588, 60, 200, 0, null],
  // Place Antonin-Poncet (14/12/2026, Polo) : le jardin dans le
  // prolongement de Bellecour, face à la Grande Poste, autour du clocher de la
  // Charité (charite.js) — un parking enterré y sortait en immeuble
  ['Place Antonin-Poncet', 45.75632, 4.83425, 150, 100, 0, null],
];
// Repère exact des monuments de ces places (pas le centre de l'îlot)
const CAILLOU = [45.77465, 4.834885];

// Habillage par place (11/12/2026, banc photo : Carnot était un aplat gris
// de 200 m) : 'jardin' = square à la française (pelouses bordées, allées de
// stabilisé, platanes en double rangée sur la promenade, monument central),
// 'arbres' = stabilisé planté (Sathonay), 'buren' = dallage + la grille des
// 69 jets au ras du sol des Terreaux ; par défaut, dallage de granit.
// 11/12/2026 (suite) : 'mail' = dallage à calepinage + deux alignements
// d'arbres sur grilles de fonte le long des grands côtés (République),
// 'rosace' = cercles de granit sombre autour de la fontaine + bancs en rond
// (Jacobins), 'square' = petit jardin clos : pelouse centrale bordée,
// stabilisé, arbres au pourtour (Célestins) ; 'dalle' a aussi son calepinage.
// Places au contour posé à la main (rectangle de PLACES, cellules libres)
const HAND_RECT = new Set(['Place de la République', 'Place des Célestins']);
const STYLE = {
  'Place Carnot': 'jardin', 'Place Sathonay': 'arbres', 'Place des Terreaux': 'buren',
  'Place de la République': 'mail', 'Place des Jacobins': 'rosace', 'Place des Célestins': 'square',
  'Place de la Croix-Rousse': 'arbres', 'Esplanade du Gros Caillou': 'square',
  'Place Charles-Béraudier': 'mail', 'Place Antonin-Poncet': 'jardin',
};
const EMOJI = { 'Place de la Croix-Rousse': '🧵', 'Esplanade du Gros Caillou': '🪨', 'Place Charles-Béraudier': '🚉', 'Place Antonin-Poncet': '🌳' };

function slabTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rand = makeRand(2207);
  g.fillStyle = '#9a958b';
  g.fillRect(0, 0, S, S);
  // grandes dalles de granit clair (4 × 4 par tuile de 3 m) en quinconce
  const n = 4, w = S / n;
  for (let r = 0; r < n; r++) {
    for (let k = 0; k < n + 1; k++) {
      const x = k * w - (r % 2) * w * 0.5;
      const t = rand();
      const v = 176 + t * 26;
      g.fillStyle = `rgb(${v},${v - 4},${v - 12})`;
      g.fillRect(x + 1.5, r * w + 1.5, w - 3, w - 3);
      for (let i = 0; i < 70; i++) {
        g.fillStyle = rand() < 0.5 ? 'rgba(60,55,50,0.12)' : 'rgba(255,255,250,0.1)';
        g.fillRect(x + rand() * w, r * w + rand() * w, 1.5, 1.5);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

// Sol d'une place : le maillage du terrain (sommets tous les ~13 m) passe
// AU-DESSUS de la vraie hauteur dans les creux (Terreaux, en pente : 6 cm,
// le sol vert perçait le dallage) — on relève d'autant (banc photo, 11/12)
function floorY(ctx, x, z) {
  const H = (a, b) => Math.max(0, ctx.terrainHeight?.(a, b) ?? 0);
  const h = H(x, z), s = 6.5;
  const m = (H(x + s, z) + H(x - s, z) + H(x, z + s) + H(x, z - s)) / 4;
  return h + Math.min(0.4, Math.max(0, m - h));
}

// Dallage : grille de 2 m qui épouse le terrain, UV en coordonnées monde
function paving(ctx, cx, cz, w, d, yaw, lift = 0.035) {
  const STEP = 2;
  const nx = Math.max(1, Math.ceil(w / STEP)), nz = Math.max(1, Math.ceil(d / STEP));
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const lx = -w / 2 + (w * i) / nx, lz = -d / 2 + (d * j) / nz;
      const x = cx + lx * c + lz * s, z = cz - lx * s + lz * c;
      const y = floorY(ctx, x, z) + lift;
      pos.push(x, y, z);
      uv.push(x / 3, z / 3);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, e = a + nx + 1, f = e + 1;
      idx.push(a, e, b, b, e, f);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const STONE = 0xc9c0ae;
function fountain(ctx, x, z, kind, waterMat) {
  const y = Math.max(0, floorY(ctx, x, z));
  const stone = new THREE.MeshLambertMaterial({ color: STONE });
  const bronze = new THREE.MeshStandardMaterial({ color: 0x3e3a33, metalness: 0.7, roughness: 0.45 });
  const lead = new THREE.MeshStandardMaterial({ color: 0x8f969c, metalness: 0.6, roughness: 0.4 });
  const g = new THREE.Group();
  const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = true; g.add(m); return m; };
  const jets = [];
  const jet = (px, py, pz, h, r) => {
    const m = add(new THREE.ConeGeometry(r, h, 8, 1, true), waterMat.jet, px, py + h / 2, pz);
    m.castShadow = false;
    m.userData.cityPart = 'jet';
    jets.push(m);
  };
  if (kind === 'bartholdi') {
    // La fontaine Bartholdi : grand bassin, rocher, char de la Garonne tiré
    // par quatre chevaux cabrés (stylisés), vasques de plomb
    const R = 8;
    add(new THREE.CylinderGeometry(R, R + 0.3, 0.7, 28), stone, 0, 0.35, 0);
    add(new THREE.CircleGeometry(R - 0.45, 28).rotateX(-Math.PI / 2), waterMat.pool, 0, 0.62, 0).castShadow = false;
    add(new THREE.CylinderGeometry(2.6, 3.4, 2.2, 10), stone, 0, 1.6, 0);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const hx = Math.cos(a) * 3.3, hz = Math.sin(a) * 3.3;
      const horse = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1.5, 4, 8), lead);
      body.rotation.z = Math.PI / 2 - 0.6; // cabré
      body.position.y = 0.7;
      const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.9, 4, 8), lead);
      neck.position.set(0.85, 1.55, 0);
      neck.rotation.z = -0.3;
      const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.5, 4, 6), lead);
      head.position.set(1.2, 2.0, 0);
      head.rotation.z = -1.1;
      horse.add(body, neck, head);
      horse.position.set(hx, 2.4, hz);
      horse.rotation.y = -a;
      g.add(horse);
      jet(Math.cos(a) * 1.6, 2.7, Math.sin(a) * 1.6, 1.4, 0.25);
    }
    // char + figure allégorique
    add(new THREE.BoxGeometry(2.4, 1.0, 1.6), lead, 0, 3.2, 0);
    add(new THREE.CapsuleGeometry(0.45, 1.6, 4, 10), lead, 0, 4.9, 0);
    add(new THREE.SphereGeometry(0.32, 10, 8), lead, 0, 6.1, 0);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      jet(Math.cos(a) * (R - 1.6), 0.6, Math.sin(a) * (R - 1.6), 1.0, 0.18);
    }
  } else if (kind === 'jacobins' || kind === 'saintjean') {
    // Fontaine à vasques superposées (Jacobins : quatre statues autour)
    const big = kind === 'jacobins';
    const R = big ? 5 : 3.2;
    add(new THREE.CylinderGeometry(R, R + 0.25, 0.6, 24), stone, 0, 0.3, 0);
    add(new THREE.CircleGeometry(R - 0.35, 24).rotateX(-Math.PI / 2), waterMat.pool, 0, 0.55, 0).castShadow = false;
    add(new THREE.CylinderGeometry(0.5, 0.8, big ? 3.2 : 2.2, 10), stone, 0, big ? 1.9 : 1.4, 0);
    add(new THREE.CylinderGeometry(big ? 2.2 : 1.5, 0.6, 0.45, 18), stone, 0, big ? 3.4 : 2.5, 0);
    add(new THREE.CylinderGeometry(0.35, 0.5, 1.6, 10), stone, 0, big ? 4.4 : 3.3, 0);
    add(new THREE.CylinderGeometry(big ? 1.1 : 0.8, 0.35, 0.3, 14), stone, 0, big ? 5.2 : 4.1, 0);
    jet(0, big ? 5.3 : 4.2, 0, 1.2, 0.22);
    if (big) {
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2;
        add(new THREE.CapsuleGeometry(0.3, 1.0, 4, 8), bronze, Math.cos(a) * 1.5, 2.4, Math.sin(a) * 1.5);
        add(new THREE.SphereGeometry(0.22, 8, 6), bronze, Math.cos(a) * 1.5, 3.2, Math.sin(a) * 1.5);
      }
    }
  } else if (kind === 'jets') {
    // GRAND BASSIN RECTANGULAIRE de la place de la République (si grand
    // qu'on ne traverse pas la place en diagonale) : margelle de pierre,
    // plan d'eau, deux rangées de jets — 11/12/2026, d'après Wikipédia
    const L = 34, W = 9;
    add(new THREE.BoxGeometry(W + 0.8, 0.45, L + 0.8), stone, 0, 0.22, 0);
    add(new THREE.PlaneGeometry(W - 0.2, L - 0.2).rotateX(-Math.PI / 2), waterMat.pool, 0, 0.4, 0).castShadow = false;
    for (let k = 0; k < 12; k++) {
      const pz = -L / 2 + 2 + (k * (L - 4)) / 11;
      for (const px of [-2.2, 2.2]) jet(px, 0.4, pz, 1.2 + ((k + (px > 0 ? 1 : 0)) % 3) * 0.45, 0.13);
    }
  }
  g.position.set(x, y, z);
  ctx.scene.add(g);
  if (kind === 'jets') {
    ctx.colliders.push({ minX: x - 5.2, maxX: x + 5.2, minZ: z - 17.4, maxZ: z + 17.4, minY: y, maxY: y + 0.45 });
  } else {
    const r = kind === 'bartholdi' ? 8.3 : kind === 'jacobins' ? 5.3 : 3.5;
    ctx.colliders.push({ minX: x - r * 0.75, maxX: x + r * 0.75, minZ: z - r * 0.75, maxZ: z + r * 0.75, minY: y, maxY: y + 0.7 });
  }
  return jets;
}

// Tour métallique de Fourvière (1894, 86 m) : treillis effilé à quatre
// pieds, deux plateformes, fût et antenne — absente des données OSM
function tourMetallique(ctx, x, z, H) {
  const y0 = Math.max(0, ctx.terrainHeight?.(x, z) ?? 0) - 0.5;
  const parts = [];
  const beam = (ax, ay, az, bx, by, bz, r) => {
    const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
    const len = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(r, r, len, 4, 1, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
    g.translate(ax, ay, az);
    parts.push(g);
  };
  // demi-largeur du fût en fonction de la hauteur : évasé en bas, effilé
  const half = (h) => 0.35 + 3.6 * Math.pow(1 - h / H, 2.2);
  const LEV = 14;
  for (let i = 0; i < LEV; i++) {
    const h0 = (H * 0.86 * i) / LEV, h1 = (H * 0.86 * (i + 1)) / LEV;
    const w0 = half(h0), w1 = half(h1);
    const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < 4; k++) {
      const [sx, sz] = C[k], [tx, tz] = C[(k + 1) % 4];
      beam(sx * w0, h0, sz * w0, sx * w1, h1, sz * w1, 0.16);     // montant
      beam(sx * w0, h0, sz * w0, tx * w1, h1, tz * w1, 0.07);     // croix de Saint-André
      beam(tx * w0, h0, tz * w0, sx * w1, h1, sz * w1, 0.07);
      beam(sx * w1, h1, sz * w1, tx * w1, h1, tz * w1, 0.08);     // ceinture
    }
  }
  const plat = (h, w) => { const g = new THREE.BoxGeometry(w * 2 + 1, 0.25, w * 2 + 1); g.translate(0, h, 0); parts.push(g); };
  plat(H * 0.3, half(H * 0.3));
  plat(H * 0.62, half(H * 0.62));
  plat(H * 0.86, half(H * 0.86) + 0.6); // sommet, au pied de l'antenne
  // garde-corps du sommet (4 lisses)
  { const w = half(H * 0.86) + 1.05, y = H * 0.86 + 1.05;
    for (const [ax, az, bx, bz] of [[-w, -w, w, -w], [w, -w, w, w], [w, w, -w, w], [-w, w, -w, -w]]) beam(ax, y, az, bx, y, bz, 0.04);
    for (const [cx, cz] of [[-w, -w], [w, -w], [w, w], [-w, w]]) beam(cx, H * 0.86, cz, cx, y, cz, 0.04); }
  beam(0, H * 0.86, 0, 0, H, 0, 0.18); // antenne
  const geo = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => {
    for (const k of Object.keys(p.attributes)) if (k !== 'position' && k !== 'normal') p.deleteAttribute(k);
    return p;
  }));
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x8a7a66 }));
  mesh.position.set(x, y0, z);
  mesh.castShadow = true;
  ctx.scene.add(landmarkFog(mesh, 0.3)); // repère : visible de loin (render/atmosphere.js)
  // SILHOUETTE LOINTAINE (11/12/2026) : au-delà de ~170 m les poutrelles du
  // treillis (7 à 16 cm) tombent sous le pixel et la tour disparaissait du
  // panorama (vue de Bellecour, des quais de Saône). Fût plein effilé, plus
  // mince que le treillis (il est à moitié vide), sombre ; ses fragments à
  // moins de 170 m de l'œil sont jetés : de près, seul le treillis se voit.
  {
    const segs = [];
    const S = 8;
    for (let i = 0; i < S; i++) {
      const h0 = (H * 0.86 * i) / S, h1 = (H * 0.86 * (i + 1)) / S;
      const r0 = half(h0) * 0.62 * Math.SQRT2, r1 = half(h1) * 0.62 * Math.SQRT2;
      const g = new THREE.CylinderGeometry(r1, r0, h1 - h0, 4, 1, false);
      g.rotateY(Math.PI / 4);
      g.translate(0, (h0 + h1) / 2, 0);
      segs.push(g.toNonIndexed());
    }
    const ant = new THREE.CylinderGeometry(0.35, 0.45, H * 0.14, 4, 1, false);
    ant.translate(0, H * 0.93, 0);
    segs.push(ant.toNonIndexed());
    for (const g of segs) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const farMat = new THREE.MeshLambertMaterial({ color: 0x5e5246 });
    // patch repris par landmarkFog (qui chaîne userData.shaderPatch)
    farMat.userData.shaderPatch = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'void main() {\n  if (length(vViewPosition) < 170.0) discard;');
    };
    farMat.userData.shaderPatchKey = 'tourLoin';
    const far = new THREE.Mesh(mergeGeometries(segs), farMat);
    far.position.set(x, y0, z);
    far.userData.noShadow = true;
    ctx.scene.add(landmarkFog(far, 0.3));
  }
  // feu rouge de balisage au sommet
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020 }));
  light.position.set(x, y0 + H + 0.3, z);
  light.userData.noShadow = true;
  ctx.scene.add(light);
  ctx.colliders.push({ minX: x - 3.8, maxX: x + 3.8, minZ: z - 3.8, maxZ: z + 3.8, minY: y0, maxY: y0 + 2 });
  // plateformes et sommet praticables (on s'y pose en volant)
  for (const [h, w] of [[H * 0.3, half(H * 0.3) + 0.5], [H * 0.62, half(H * 0.62) + 0.5], [H * 0.86, half(H * 0.86) + 1.1]]) {
    ctx.colliders.push({ minX: x - w, maxX: x + w, minZ: z - w, maxZ: z + w, minY: y0 + h - 0.6, maxY: y0 + h + 0.125 });
  }
  ctx.pois?.push({ id: 'tour-metallique', nom: 'Tour métallique de Fourvière', emoji: '🗼', x, z });
}

// Grain de pierre photo de près sur les dallages (render/matieres.js) — un
// clone de matériau perd le patch : le reposer sur chaque clone
const stone = (m) => withMatiere(m, 'trottoir', { size: 2.2, bump: 0.35, mix: 0.6, chroma: 0 });

export function buildPlacesLyon(ctx, scale = 0.5) {
  const mat = stone(new THREE.MeshLambertMaterial({
    map: slabTexture(), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  const waterMat = {
    pool: new THREE.MeshStandardMaterial({ color: 0x24494f, roughness: 0.08, metalness: 0, envMapIntensity: 1 }),
    jet: new THREE.MeshLambertMaterial({ color: 0xe8f4f8, emissive: 0x4a6870, transparent: true, opacity: 0.55, depthWrite: false }),
  };
  const geos = [];
  const geosGrey = []; // Terreaux : granit gris (comme son îlot, sinon les deux se battent)
  const over = []; // places recalées sur leur monument : dallage AU-DESSUS des rues
  const jets = [];
  const plans = ctx.placePlans ?? {};
  for (const [nom, lat, lon, w, d, rot, kind] of PLACES) {
    // Place recalée sur son monument (Saint-Jean : devant la façade de la
    // cathédrale, voir world/monuments.js) : [x, z, angle]
    const ov = ctx.placeOverrides?.[nom];
    const [x, z] = ov ?? lyonXZ(lat, lon, scale);
    if (ctx.waterMask?.isWater(x, z)) continue;
    const plan = plans[nom];
    // emprise réelle trouvée (planPlacesLyon) : habillée par dressPlans
    // dallage GPS gardé sous les places dallées (il bouche les liserés entre
    // l'îlot et les voies piétonnes) ; les squares n'en ont pas besoin
    // PLACE SAINT-JEAN (14/12/2026, banc photo) : posé sous les rues pavées
    // qui la traversent, le rectangle n'apparaissait qu'entre leurs rubans —
    // une tache blanche en dents de scie. Il passe au-dessus, bordé de granit.
    if (ov) {
      const yaw = ov[2], W = w * scale, D = d * scale;
      over.push(paving(ctx, x, z, W, D, yaw, 0.085));
      const c = Math.cos(yaw), sn = Math.sin(yaw);
      for (const [lx, lz, bw, bd] of [[0, -D / 2, W + 0.5, 0.5], [0, D / 2, W + 0.5, 0.5], [-W / 2, 0, 0.5, D + 0.5], [W / 2, 0, 0.5, D + 0.5]]) {
        over.push(paving(ctx, x + lx * c + lz * sn, z - lx * sn + lz * c, bw, bd, yaw, 0.095));
        over[over.length - 1].userData = { band: true };
      }
    } else if (!plan || plan.style === 'dalle' || plan.style === 'buren') (plan?.style === 'buren' ? geosGrey : geos).push(paving(ctx, x, z, w * scale, d * scale, (rot * Math.PI) / 180));
    if (kind) {
      // Bartholdi : côté nord de la place, face à l'Hôtel de Ville
      const fz = kind === 'bartholdi' ? z - d * scale * 0.18 : z;
      jets.push(...fountain(ctx, x, fz, kind, waterMat));
      if (plan) plan.fountainAt = [x, fz];
    }
    ctx.pois?.push({ id: nom.toLowerCase().replace(/\W+/g, '-'), nom, emoji: EMOJI[nom] ?? '⛲', x, z });
  }
  if (over.length) {
    const slabs = over.filter((g) => !g.userData.band), bands = over.filter((g) => g.userData.band);
    const m2 = stone(mat.clone());
    m2.polygonOffsetFactor = m2.polygonOffsetUnits = -4;
    m2.color.set(0xd2c8b8); // pierre beige de la place, pas le blanc éclatant du dallage
    const mesh = new THREE.Mesh(mergeGeometries(slabs), m2);
    mesh.receiveShadow = true;
    mesh.name = 'places-recalees';
    ctx.scene.add(mesh);
    const bm = new THREE.Mesh(mergeGeometries(bands), stone(new THREE.MeshLambertMaterial({ map: mat.map, color: 0x8f8a80, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })));
    bm.receiveShadow = true;
    bm.name = 'places-bordures';
    ctx.scene.add(bm);
  }
  if (geosGrey.length) {
    const gm = stone(mat.clone());
    gm.color.set(0xb4b1ab);
    const mesh = new THREE.Mesh(mergeGeometries(geosGrey), gm);
    mesh.receiveShadow = true;
    mesh.name = 'places-granit-gps';
    ctx.scene.add(mesh);
  }
  if (geos.length) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
    mesh.receiveShadow = true;
    mesh.name = 'places';
    ctx.scene.add(mesh);
  }
  const lawnMat = new THREE.MeshLambertMaterial({ map: lawnTexture(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  lawnMat.userData.noSeason = true; // gazon tondu et arrosé, comme à Bellecour
  withMatiere(lawnMat, 'herbe', { size: 2.5, bump: 0.45, mix: 0.85, chroma: 0.2 });
  const buren = dressPlans(ctx, {
    slab: mat,
    gravel: withMatiere(new THREE.MeshLambertMaterial({ map: gravelTexture(), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'sol', { size: 3, bump: 0.55, mix: 0.8, chroma: 0.15 }),
    lawn: lawnMat,
    stone: new THREE.MeshLambertMaterial({ color: 0xd8d1c2 }),
    bronze: new THREE.MeshStandardMaterial({ color: 0x47402f, metalness: 0.65, roughness: 0.5 }),
    tile: new THREE.MeshLambertMaterial({ color: 0x4a4b4e, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    // granit un ton sous le dallage (bandes de calepinage, rosace)
    band: stone(new THREE.MeshLambertMaterial({ map: mat.map, color: 0x9b958b, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })),
    bench: new THREE.MeshLambertMaterial({ color: 0x2f5a3a }),
  });
  // Jets de Buren : UN InstancedMesh de cônes, animés seulement de près
  if (buren.length) {
    const im = new THREE.InstancedMesh(new THREE.ConeGeometry(0.07, 1, 6, 1, true).translate(0, 0.5, 0), waterMat.jet, buren.length);
    im.name = 'places-jets-buren';
    im.castShadow = false;
    const m4 = new THREE.Matrix4();
    const pose = (tt) => {
      buren.forEach(([x, y, z], i) => {
        // chaque jet monte et retombe à son rythme (vague qui traverse la place)
        const h = 0.25 + 0.75 * Math.max(0, Math.sin(tt * 0.9 + i * 0.37));
        im.setMatrixAt(i, m4.makeScale(1, h, 1).setPosition(x, y + 0.05, z));
      });
      im.instanceMatrix.needsUpdate = true;
    };
    pose(0);
    im.computeBoundingSphere();
    ctx.scene.add(im);
    let tb = 0, acc = 0;
    const c0 = buren[0];
    ctx.updatables.push((dt) => {
      tb += dt; acc += dt;
      if (acc < 1 / 20) return; // 20 i/s suffisent
      acc = 0;
      const p = ctx.camera?.position;
      if (p && Math.hypot(p.x - c0[0], p.z - c0[2]) < 220) pose(tb);
    });
  }
  // Jets d'eau qui pulsent doucement
  let t = 0;
  ctx.updatables.push((dt) => {
    t += dt;
    for (let i = 0; i < jets.length; i++) jets[i].scale.y = 0.85 + 0.15 * Math.sin(t * 3 + i * 1.7);
  });
  // Tour métallique : ~47 m à l'ouest et ~33 m au nord de la basilique —
  // écart réel reporté depuis la basilique DU JEU (reculée de 18 m vers
  // l'ouest dans cityReal.js), sinon la tour lui rentrerait dedans
  const [tx, tz] = lyonXZ(45.76250, 4.82190, scale);
  const [bx, bz] = lyonXZ(45.76220, 4.82250, scale);
  const bas = ctx.pois?.find((p) => p.id === 'basilique');
  tourMetallique(ctx, (bas?.x ?? bx) + (tx - bx), (bas?.z ?? bz) + (tz - bz), 86 * MAP.hScale); // 86 m réels
}

// ---------------------------------------------------------------------------
// EMPRISE RÉELLE DES PLACES (11/12/2026). Le rectangle GPS ne collait pas aux
// vraies places : à Carnot il couvrait la moitié de l'îlot, en biais, et
// laissait autour un grand sol nu. On cherche maintenant l'ÎLOT LIBRE autour
// du centre : grille de 1 m (bâti + 0,6 m, rues carrossables avec leurs
// trottoirs ; les voies piétonnes ne coupent pas une place), remplissage
// depuis le centre borné au rectangle attendu × 1,5. Repère de la place =
// axes principaux de l'îlot (ACP), étendue = centiles 2-98 %. Calculé AVANT
// les arbres (planPlacesLyon, cityReal.js) : les platanes des squares
// passent par ctx.extraTreeSpots dans buildGreenery (aucun rand() partagé).
const RES = 1;
function regionOf(ctx, data, cx, cz, w, d, rot, opts = {}) {
  const R = Math.ceil(Math.max(w, d) * 1.0) + 10;
  const n = 2 * R;
  const g = new Uint8Array(n * n); // 0 libre, 1 occupé, 2 place
  const x0 = cx - R, z0 = cz - R;
  const ci = (x) => Math.floor((x - x0) / RES), ri = (z) => Math.floor((z - z0) / RES);
  for (const b of data.buildings ?? []) {
    if (b.sousSol) continue; // parking enterré (charite.js)
    if (b.monument) {
      // monument d'une place (markPlaceMonuments) : il est DANS la place
      const m = Object.values(ctx.placeMonuments ?? {}).some((q) => Math.hypot(q.x - cx, q.z - cz) < Math.max(w, d) * 1.5);
      if (m) continue;
    }
    const p = b.p;
    let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      if (p[i] < bx0) bx0 = p[i]; if (p[i] > bx1) bx1 = p[i];
      if (p[i + 1] < bz0) bz0 = p[i + 1]; if (p[i + 1] > bz1) bz1 = p[i + 1];
    }
    if (bx1 < x0 || bx0 > x0 + n || bz1 < z0 || bz0 > z0 + n) continue;
    for (let r = Math.max(0, ri(bz0) - 1); r <= Math.min(n - 1, ri(bz1) + 1); r++) {
      const z = z0 + (r + 0.5) * RES;
      const xs = [];
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const za = p[j + 1], zb = p[i + 1];
        if ((za <= z && zb > z) || (zb <= z && za > z)) xs.push(p[j] + ((p[i] - p[j]) * (z - za)) / (zb - za));
      }
      xs.sort((a, c) => a - c);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let c = Math.max(0, ci(xs[k] - 0.6)); c <= Math.min(n - 1, ci(xs[k + 1] + 0.6)); c++) g[r * n + c] = 1;
      }
    }
  }
  // orientation des rues qui bordent la place (histogramme des angles
  // modulo 90°, pondéré par la longueur) : les côtés de l'îlot les suivent
  const hist = new Float32Array(90);
  for (const road of data.roads ?? []) {
    if (road.w < 5.5) continue; // voies piétonnes : elles traversent les places
    const rr = roadHalf(road) + 1.6;
    for (let i = 0; i + 3 < road.p.length; i += 2) {
      const xa = road.p[i], za = road.p[i + 1], xb = road.p[i + 2], zb = road.p[i + 3];
      if (Math.max(xa, xb) + rr < x0 || Math.min(xa, xb) - rr > x0 + n || Math.max(za, zb) + rr < z0 || Math.min(za, zb) - rr > z0 + n) continue;
      const len = Math.hypot(xb - xa, zb - za), k = Math.max(1, Math.ceil(len / 0.8));
      const deg = ((Math.atan2(zb - za, xb - xa) * 180) / Math.PI % 90 + 90) % 90;
      hist[Math.floor(deg) % 90] += len;
      for (let t = 0; t <= k; t++) {
        const x = xa + ((xb - xa) * t) / k, z = za + ((zb - za) * t) / k;
        for (let r = Math.max(0, ri(z - rr)); r <= Math.min(n - 1, ri(z + rr)); r++) {
          for (let c = Math.max(0, ci(x - rr)); c <= Math.min(n - 1, ci(x + rr)); c++) {
            const dx = x0 + (c + 0.5) * RES - x, dz = z0 + (r + 0.5) * RES - z;
            if (dx * dx + dz * dz <= rr * rr) g[r * n + c] = 1;
          }
        }
      }
    }
  }
  // voies du tram (Perrache longe Carnot) : jamais de pelouse dessus
  for (const t of data.trams ?? []) {
    const p = t.p ?? t;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const xa = p[i], za = p[i + 1], xb = p[i + 2], zb = p[i + 3];
      const len = Math.hypot(xb - xa, zb - za), k = Math.max(1, Math.ceil(len / 0.8));
      for (let s2 = 0; s2 <= k; s2++) {
        const x = xa + ((xb - xa) * s2) / k, z = za + ((zb - za) * s2) / k;
        for (let r = Math.max(0, ri(z - 4)); r <= Math.min(n - 1, ri(z + 4)); r++) {
          for (let c = Math.max(0, ci(x - 4)); c <= Math.min(n - 1, ci(x + 4)); c++) g[r * n + c] = 1;
        }
      }
    }
  }
  // la place Bellecour a son propre sol (cityReal.js) : jamais dans une autre
  // place — sans le parking enterré, Antonin-Poncet débordait sur son jardin
  // est (14/12/2026)
  const B = ctx.bellecourRect, BR = ctx.belleRot;
  if (B && BR) {
    const bcx = BR.cx ?? (B.minX + B.maxX) / 2, bcz = BR.cz ?? (B.minZ + B.maxZ) / 2;
    const c = Math.cos(BR.yaw), sn = Math.sin(BR.yaw);
    for (let k = 0; k < n * n; k++) {
      if (g[k] !== 0) continue;
      const dx = x0 + ((k % n) + 0.5) * RES - bcx, dz = z0 + (Math.floor(k / n) + 0.5) * RES - bcz;
      const lx = bcx + dx * c - dz * sn, lz = bcz + dx * sn + dz * c;
      if (lx > B.minX - 1 && lx < B.maxX + 1 && lz > B.minZ - 1 && lz < B.maxZ + 1) g[k] = 1;
    }
  }
  // remplissage borné au rectangle attendu × 2 (repère GPS de la place)
  const cr = Math.cos(rot), sr = Math.sin(rot);
  const inRect = (x, z) => {
    const dx = x - cx, dz = z - cz;
    return Math.abs(dx * cr - dz * sr) < w && Math.abs(dx * sr + dz * cr) < d;
  };
  // CONTOUR POSÉ À LA MAIN (opts.rect, 11/12/2026) : la place = les cellules
  // libres du rectangle relevé (repère GPS de PLACES), sans remplissage —
  // pour les places que le remplissage ne sait pas isoler (République,
  // Célestins : elles débouchent sur des rues piétonnes)
  if (opts.rect) {
    let cnt = 0;
    for (let k = 0; k < n * n; k++) {
      if (g[k] !== 0) continue;
      const x = x0 + ((k % n) + 0.5) * RES, z = z0 + (Math.floor(k / n) + 0.5) * RES;
      const dx = x - cx, dz = z - cz;
      if (Math.abs(dx * cr - dz * sr) < w / 2 && Math.abs(dx * sr + dz * cr) < d / 2 && !ctx.waterMask?.isWater(x, z)) {
        g[k] = 2;
        cnt++;
      }
    }
    if (cnt < w * d * 0.25) return null;
    return finish(cx, cz, -rot, w / 2, d / 2, cnt);
  }
  // Plusieurs graines (centre + 8 points du rectangle attendu) : le point GPS
  // tombe parfois dans une poche voisine (Célestins : 70 m² entre deux
  // immeubles) — on garde la plus grande composante libre (11/12/2026)
  const flood = (seed, mark) => {
    const stack = [seed];
    g[seed] = mark;
    let cnt = 0;
    while (stack.length) {
      const k = stack.pop();
      cnt++;
      const r = Math.floor(k / n), c = k % n;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const r2 = r + dr, c2 = c + dc;
        if (r2 < 0 || c2 < 0 || r2 >= n || c2 >= n) continue;
        const k2 = r2 * n + c2;
        if (g[k2] !== 0) continue;
        const x = x0 + (c2 + 0.5) * RES, z = z0 + (r2 + 0.5) * RES;
        if (!inRect(x, z) || ctx.waterMask?.isWater(x, z)) continue;
        g[k2] = mark;
        stack.push(k2);
      }
    }
    return cnt;
  };
  const seeds = [[0, 0]];
  for (const fu of [-0.3, 0, 0.3]) for (const fv of [-0.3, 0, 0.3]) if (fu || fv) seeds.push([fu * w, fv * d]);
  let bestMark = 0, count = 0, mark = 3;
  for (const [lu, lv] of seeds) {
    const sx = cx + lu * cr + lv * sr, sz = cz - lu * sr + lv * cr;
    let seed = -1;
    for (let rad = 0; rad < 8 && seed < 0; rad++) {
      for (let r = ri(sz) - rad; r <= ri(sz) + rad && seed < 0; r++) {
        for (let c = ci(sx) - rad; c <= ci(sx) + rad; c++) {
          if (r >= 0 && c >= 0 && r < n && c < n && g[r * n + c] === 0) { seed = r * n + c; break; }
        }
      }
    }
    if (seed < 0) continue;
    const cnt = flood(seed, mark);
    if (cnt > count) { count = cnt; bestMark = mark; }
    mark++;
  }
  if (!bestMark) return null;
  for (let k = 0; k < n * n; k++) if (g[k] >= 3) g[k] = g[k] === bestMark ? 2 : 0;
  if (count < w * d * 0.2) return null; // îlot introuvable : rectangle GPS
  // axes principaux
  let mx = 0, mz = 0;
  for (let k = 0; k < n * n; k++) if (g[k] === 2) { mx += k % n; mz += Math.floor(k / n); }
  mx /= count; mz /= count;
  // pic de l'histogramme lissé (fenêtre de ±4°, circulaire sur 90°)
  let best = 0, bestV = -1;
  for (let a = 0; a < 90; a++) {
    let v = 0;
    for (let k = -4; k <= 4; k++) v += hist[(a + k + 90) % 90] * (5 - Math.abs(k));
    if (v > bestV) { bestV = v; best = a; }
  }
  let th = (best + 0.5) * Math.PI / 180;
  // grand axe = la plus grande étendue des deux directions
  const spread = (t) => {
    const c = Math.cos(t), s2 = Math.sin(t);
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k < n * n; k += 3) {
      if (g[k] !== 2) continue;
      const u = ((k % n) - mx) * c + (Math.floor(k / n) - mz) * s2;
      if (u < lo) lo = u; if (u > hi) hi = u;
    }
    return hi - lo;
  };
  if (spread(th + Math.PI / 2) > spread(th)) th += Math.PI / 2;
  const ct = Math.cos(th), st = Math.sin(th);
  const us = [], vs = [];
  for (let k = 0; k < n * n; k++) {
    if (g[k] !== 2) continue;
    const dx = (k % n) - mx, dz = Math.floor(k / n) - mz;
    us.push(dx * ct + dz * st); vs.push(-dx * st + dz * ct);
  }
  us.sort((a, b) => a - b); vs.sort((a, b) => a - b);
  const q = (arr, f) => arr[Math.min(arr.length - 1, Math.floor(arr.length * f))];
  const u0 = q(us, 0.02), u1 = q(us, 0.98), v0 = q(vs, 0.02), v1 = q(vs, 0.98);
  // îlot trop découpé (réseau de rues piétonnes plutôt qu'une place :
  // République, Célestins au banc photo, remplissage 0,38-0,41) → on garde
  // le rectangle GPS ; les vraies places remplissent ≥ 0,54 de leur cadre
  if (count / Math.max(1, (u1 - u0) * (v1 - v0)) < 0.45) return null;
  const ox = x0 + (mx + 0.5) * RES, oz = z0 + (mz + 0.5) * RES;
  const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
  const fcx = ox + uc * ct - vc * st, fcz = oz + uc * st + vc * ct;
  return finish(fcx, fcz, th, (u1 - u0) / 2, (v1 - v0) / 2, count);

  function finish(fcx, fcz, th, A, B, count) {
    const ct = Math.cos(th), st = Math.sin(th);
    const has = (x, z) => {
      const c = ci(x), r = ri(z);
      return c >= 0 && r >= 0 && c < n && r < n && g[r * n + c] === 2;
    };
    // distance (en cellules, bornée) au bord de l'îlot
    const edgeDist = (x, z, max = 6) => {
      for (let d2 = 0; d2 <= max; d2++) {
        for (const [ax, az] of [[d2, 0], [-d2, 0], [0, d2], [0, -d2], [d2, d2], [-d2, d2], [d2, -d2], [-d2, -d2]]) {
          if (!has(x + ax, z + az)) return d2;
        }
      }
      return max + 1;
    };
    return {
      g, n, x0, z0, count, has, edgeDist,
      cx: fcx, cz: fcz, th, A, B,
      // repère local de la place : u le long du grand axe, v en travers
      toWorld: (u, v) => [fcx + u * ct - v * st, fcz + u * st + v * ct],
    };
  }
}

function plantRows(plan, spots, rand, insets = [4, 10]) {
  // promenade plantée : deux rangées à 4 m et 10 m du bord, tous les 8 m
  const { A, B } = plan;
  for (const inset of insets) {
    const a = A - inset, b = B - inset;
    if (a < 6 || b < 6) continue;
    const edges = [[-a, -b, a, -b], [a, -b, a, b], [a, b, -a, b], [-a, b, -a, -b]];
    for (const [ua, va, ub, vb] of edges) {
      const len = Math.hypot(ub - ua, vb - va), k = Math.floor(len / 8);
      for (let i = 0; i < k; i++) {
        const t = (i + 0.5) / k;
        const [x, z] = plan.toWorld(ua + (ub - ua) * t, va + (vb - va) * t);
        if (!plan.has(x, z) || plan.edgeDist(x, z, 3) < 3) continue;
        spots.push([x, z, 0.95 + rand() * 0.3]);
      }
    }
  }
}

// MONUMENTS DES PLACES dans OSM (11/12/2026, banc photo) : le monument de
// la République de Carnot est cartographié comme un BÂTIMENT (17 m, 7 m de
// large) — il sortait en tour de briques au milieu des pelouses. Repéré ici
// AVANT buildOsmBuildings (cityReal.js), marqué b.monument (sauté après ses
// rand() : la séquence des immeubles ne bouge pas) et rebâti en statue par
// dressPlans, à sa vraie place.
const MONUMENTS = { 'Place Carnot': 'republique' };
export function markPlaceMonuments(ctx, data, scale = 0.5) {
  const found = {};
  for (const [nom, lat, lon, w, d] of PLACES) {
    if (!MONUMENTS[nom]) continue;
    const [cx, cz] = lyonXZ(lat, lon, scale);
    const R = Math.max(w, d) * scale * 0.6;
    let best = null;
    for (const b of data.buildings ?? []) {
      const p = b.p;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < p.length; i += 2) {
        x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]);
        z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]);
      }
      const size = Math.max(x1 - x0, z1 - z0);
      const x = (x0 + x1) / 2, z = (z0 + z1) / 2, dist = Math.hypot(x - cx, z - cz);
      if (dist > R || size > 14 || (b.h ?? 0) < 6) continue;
      if (!best || dist < best.dist) best = { b, x, z, dist, size };
    }
    if (!best) continue;
    best.b.monument = true;
    found[nom] = { x: best.x, z: best.z, h: best.b.h, r: best.size / 2 };
  }
  ctx.placeMonuments = found;
  return found;
}

// Pelouses d'un square : quatre autour d'une croisée d'allées de 10 m, la
// promenade plantée fait le tour (14 m) ; un îlot pas tout à fait rectangle
// rogne le côté extérieur jusqu'à ce que tout le pourtour soit dans la place
function lawnRects(plan) {
  const { A, B } = plan;
  const band = 14, gap = 5;
  const ua = gap, ub = A - band, va = gap, vb = B - band;
  plan.lawns = { ua, ub, va, vb, gap, band }; // repères du marché de Noël (noel.js)
  const out = [];
  if (ub - ua <= 8 || vb - va <= 6) return out;
  for (const su of [-1, 1]) for (const sv of [-1, 1]) {
    let u0 = su > 0 ? ua : -ub, u1 = su > 0 ? ub : -ua;
    let v0 = sv > 0 ? va : -vb, v1 = sv > 0 ? vb : -va;
    const inside = () => {
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        for (const [u, v] of [[u0 + (u1 - u0) * t, v0], [u0 + (u1 - u0) * t, v1], [u0, v0 + (v1 - v0) * t], [u1, v0 + (v1 - v0) * t]]) {
          const [x, z] = plan.toWorld(u, v);
          if (!plan.has(x, z) || plan.edgeDist(x, z, 2) < 2) return false;
        }
      }
      return true;
    };
    for (let it = 0; it < 60 && !inside(); it++) {
      if (su > 0) u1 -= 1; else u0 += 1;
      if (sv > 0) v1 -= 1; else v0 += 1;
    }
    if (u1 - u0 < 8 || v1 - v0 < 6) continue;
    out.push([u0, u1, v0, v1]);
  }
  return out;
}

// Plan de chaque place (avant les arbres) : emprise, repère, arbres, chalets
export function planPlacesLyon(ctx, data, scale = 0.5) {
  const plans = {};
  const rand = makeRand(6113);
  const trees = [];
  for (const [nom, lat, lon, w, d, rot] of PLACES) {
    if (ctx.placeOverrides?.[nom]) continue; // place recalée sur un monument
    const [x, z] = lyonXZ(lat, lon, scale);
    if (ctx.waterMask?.isWater(x, z)) continue;
    const plan = regionOf(ctx, data, x, z, w * scale, d * scale, (rot * Math.PI) / 180, { rect: HAND_RECT.has(nom) });
    if (!plan) continue;
    plan.style = STYLE[nom] ?? 'dalle';
    plans[nom] = plan;
    if (nom === 'Esplanade du Gros Caillou') plan.caillou = lyonXZ(CAILLOU[0], CAILLOU[1], scale);
    const spots = [];
    if (plan.style === 'jardin' || plan.style === 'arbres') plantRows(plan, spots, rand);
    if (plan.style === 'square') plantRows(plan, spots, rand, [3]);
    if (plan.style === 'mail') {
      // deux alignements le long des grands côtés, à 6 m du bord, tous les 9 m
      plan.mailTrees = [];
      // le long du GRAND côté (République : nord-sud, v)
      const long = plan.B > plan.A;
      for (const sv of [-1, 1]) {
        for (let t = -(long ? plan.B : plan.A) + 6; t <= (long ? plan.B : plan.A) - 6; t += 9) {
          const [tx, tz] = long ? plan.toWorld(sv * (plan.A - 6), t) : plan.toWorld(t, sv * (plan.B - 6));
          if (!plan.has(tx, tz) || plan.edgeDist(tx, tz, 3) < 3) continue;
          spots.push([tx, tz, 0.9 + rand() * 0.25]);
          plan.mailTrees.push([tx, tz]);
        }
      }
    }
    if (plan.style === 'jardin') {
      plan.lawnRects = lawnRects(plan);
      // bosquets dans les pelouses (Carnot est un square arboré, pas un
      // terrain de foot) : grille lâche de 17 m, jamais près du monument
      const mo = ctx.placeMonuments?.[nom];
      for (const [u0, u1, v0, v1] of plan.lawnRects) {
        for (let u = u0 + 6; u <= u1 - 6; u += 17) {
          for (let v = v0 + 6; v <= v1 - 6; v += 17) {
            const [tx, tz] = plan.toWorld(u + (rand() - 0.5) * 5, v + (rand() - 0.5) * 5);
            if (mo && Math.hypot(tx - mo.x, tz - mo.z) < 16) continue;
            spots.push([tx, tz, 0.85 + rand() * 0.35]);
          }
        }
      }
    }
    for (const [tx, tz, sc] of spots) trees.push([tx, tz, sc, Math.max(0, ctx.terrainHeight?.(tx, tz) ?? 0)]);
  }
  ctx.placePlans = plans;
  ctx.extraTreeSpots = [...(ctx.extraTreeSpots ?? []), ...trees];
  return plans;
}

// --- textures du square
function lawnTexture() {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rand = makeRand(4409);
  // bandes de tonte (deux tons) + touffes
  for (let k = 0; k < 4; k++) {
    g.fillStyle = k % 2 ? '#47693a' : '#4f7341'; // gazon d'hiver, moins vif (le bloom le saturait)
    g.fillRect(0, (k * S) / 4, S, S / 4);
  }
  for (let i = 0; i < 2600; i++) {
    const v = rand();
    g.fillStyle = `rgba(${40 + v * 60},${90 + v * 70},${30 + v * 30},0.45)`;
    g.fillRect(rand() * S, rand() * S, 1.2, 2.4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}
function gravelTexture() {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rand = makeRand(5521);
  g.fillStyle = '#c9bc9f'; // stabilisé clair des squares lyonnais
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(${150 + rand() * 40},${135 + rand() * 30},${105 + rand() * 25},0.18)`;
    g.beginPath(); g.arc(rand() * S, rand() * S, 12 + rand() * 30, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 5200; i++) {
    const v = rand();
    g.fillStyle = `rgba(${150 + v * 95},${135 + v * 90},${110 + v * 80},0.55)`;
    g.fillRect(rand() * S, rand() * S, 1.3, 1.3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

// Sol de l'îlot (bords dilatés d'une maille, glissés sous les trottoirs),
// drapé sur le relief. Intérieur : runs de cellules pleines par rangée ;
// BORD en carrés marchants (14/12/2026) : chaque maille du bord garde la
// part de carré du côté intérieur, coupée par les milieux d'arêtes — le bord
// suit des pans à 45° au lieu de l'escalier de cases d'un mètre (la place
// Saint-Jean finissait en dents de scie sur les pavés).
function regionGeometry(ctx, plan, uvScale) {
  const { g, n, x0, z0 } = plan;
  const pos = [], uv = [], idx = [];
  const H = (x, z) => floorY(ctx, x, z) + 0.035;
  const on = (r, c) => r >= 0 && c >= 0 && r < n && c < n && g[r * n + c] === 2;
  const cellIn = (r, c) => on(r, c) || on(r - 1, c) || on(r + 1, c) || on(r, c - 1) || on(r, c + 1);
  // sommet (r, c) = coin haut-gauche de la maille (r, c) : dedans si une des
  // 4 mailles qui le touchent l'est
  const cornerIn = (r, c) => cellIn(r, c) || cellIn(r - 1, c) || cellIn(r, c - 1) || cellIn(r - 1, c - 1);
  const vert = (x, z) => {
    pos.push(x, H(x, z), z);
    uv.push(x / uvScale, z / uvScale);
    return pos.length / 3 - 1;
  };
  for (let r = 0; r <= n; r++) {
    let c = 0;
    while (c <= n) {
      const k = [cornerIn(r, c), cornerIn(r, c + 1), cornerIn(r + 1, c + 1), cornerIn(r + 1, c)];
      if (k[0] && k[1] && k[2] && k[3]) {
        // run de mailles pleines
        let e = c;
        while (e + 1 <= n && e - c < 5 && cornerIn(r, e + 2) && cornerIn(r + 1, e + 2)) e++;
        const xa = x0 + c * RES, xb = x0 + (e + 1) * RES, za = z0 + r * RES, zb = za + RES;
        const a = vert(xa, za), b = vert(xb, za), cc = vert(xa, zb), d = vert(xb, zb);
        idx.push(a, cc, b, b, cc, d);
        c = e + 1;
        continue;
      }
      if (k[0] || k[1] || k[2] || k[3]) {
        // maille du bord : polygone découpé (coins dedans + milieux d'arêtes)
        const xa = x0 + c * RES, za = z0 + r * RES;
        const P = [[xa, za], [xa + RES, za], [xa + RES, za + RES], [xa, za + RES]];
        const poly = [];
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          if (k[i]) poly.push(P[i]);
          if (k[i] !== k[j]) poly.push([(P[i][0] + P[j][0]) / 2, (P[i][1] + P[j][1]) / 2]);
        }
        if (poly.length >= 3) {
          const ids = poly.map(([x, z]) => vert(x, z));
          // éventail (ordre des sommets : sens horaire vu du dessus, comme les runs)
          for (let i = 1; i + 1 < ids.length; i++) idx.push(ids[0], ids[i + 1], ids[i]);
        }
      }
      c++;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Rectangle du repère local (u0..u1, v0..v1) drapé, posé à `lift` du sol ;
// UV en mètres locaux (les bandes de tonte suivent l'allée)
function localRect(ctx, plan, u0, u1, v0, v1, lift, uvScale) {
  const STEP = 4;
  const nu = Math.max(1, Math.ceil((u1 - u0) / STEP)), nv = Math.max(1, Math.ceil((v1 - v0) / STEP));
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = u0 + ((u1 - u0) * i) / nu, v = v0 + ((v1 - v0) * j) / nv;
      const [x, z] = plan.toWorld(u, v);
      pos.push(x, floorY(ctx, x, z) + lift, z);
      uv.push(u / uvScale, v / uvScale);
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, e = a + nu + 1, f = e + 1;
      idx.push(a, e, b, b, e, f);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Bande de calepinage en travers de la place (à u fixe), découpée aux
// seuls tronçons DANS l'îlot (à plus d'1 m du bord) : rien ne déborde sur
// les rues autour d'un îlot irrégulier
function localStrip(ctx, plan, u, width, lift, skip = null, alongU = false) {
  const out = [];
  let run = null;
  const flush = () => {
    if (run && run[1] - run[0] >= 1.5) {
      const g = alongU ? localRect(ctx, plan, run[0], run[1], u - width / 2, u + width / 2, lift, 1)
        : localRect(ctx, plan, u - width / 2, u + width / 2, run[0], run[1], lift, 1);
      out.push(g);
    }
    run = null;
  };
  const span = alongU ? plan.A : plan.B;
  for (let v = -span - 4; v <= span + 4; v += 1) {
    const [x, z] = alongU ? plan.toWorld(v, u) : plan.toWorld(u, v);
    const ok = plan.has(x, z) && plan.edgeDist(x, z, 1) >= 1 && !(skip && skip(x, z));
    if (ok) run = run ? [run[0], v] : [v, v];
    else flush();
  }
  flush();
  return out;
}

// Bordure de pierre d'une pelouse : 4 boîtes fines dans le repère local
function curbGeos(ctx, plan, u0, u1, v0, v1) {
  const out = [];
  const W = 0.22, Hh = 0.14;
  const seg = (ua, va, ub, vb) => {
    const [xa, za] = plan.toWorld(ua, va), [xb, zb] = plan.toWorld(ub, vb);
    const len = Math.hypot(xb - xa, zb - za);
    const geo = new THREE.BoxGeometry(len + W, Hh, W);
    geo.rotateY(-Math.atan2(zb - za, xb - xa));
    const mx = (xa + xb) / 2, mz = (za + zb) / 2;
    geo.translate(mx, floorY(ctx, mx, mz) + Hh / 2, mz);
    out.push(geo);
  };
  seg(u0, v0, u1, v0); seg(u1, v0, u1, v1); seg(u1, v1, u0, v1); seg(u0, v1, u0, v0);
  return out;
}

// Monument central de Carnot (monument de la République, 1889) : socle à
// degrés, piédestal, groupe de bronze stylisé
function monumentRepublique(ctx, x, z, stone, bronze) {
  const y = Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
  const parts = [];
  const g = new THREE.Group();
  const add = (geo, mat, py) => { const m = new THREE.Mesh(geo, mat); m.position.y = py; m.castShadow = true; m.receiveShadow = true; g.add(m); };
  add(new THREE.BoxGeometry(9, 0.5, 9), stone, 0.25);
  add(new THREE.BoxGeometry(7, 0.5, 7), stone, 0.75);
  add(new THREE.BoxGeometry(4.2, 4.5, 4.2), stone, 3.25);
  add(new THREE.BoxGeometry(5, 0.5, 5), stone, 5.75);
  add(new THREE.CylinderGeometry(1.1, 1.4, 5, 12), stone, 8.5);
  add(new THREE.CapsuleGeometry(0.7, 2.6, 4, 10), bronze, 13);
  add(new THREE.SphereGeometry(0.5, 10, 8), bronze, 15.2);
  // bras levé tenant le rameau
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.6, 4, 6), bronze);
  arm.position.set(0.55, 15.4, 0); arm.rotation.z = -0.35; arm.castShadow = true;
  g.add(arm);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const fig = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.5, 4, 8), bronze);
    fig.position.set(Math.cos(a) * 2.6, 2.1, Math.sin(a) * 2.6);
    fig.castShadow = true;
    g.add(fig);
  }
  g.position.set(x, y, z);
  g.name = 'monument-republique';
  ctx.scene.add(g);
  ctx.colliders.push({ minX: x - 4.5, maxX: x + 4.5, minZ: z - 4.5, maxZ: z + 4.5, minY: y, maxY: y + 1 });
  ctx.colliders.push({ minX: x - 2.1, maxX: x + 2.1, minZ: z - 2.1, maxZ: z + 2.1, minY: y + 1, maxY: y + 16 });
  return parts;
}

// STATUE DE JACQUARD (place de la Croix-Rousse) : pierre (1947, 2,80 m),
// debout en redingote, la main gauche posée sur la mécanique de son métier,
// un rouleau de cartons perforés dans la droite ; haut piédestal à corniche.
// Regard vers le boulevard (sud, +z) : les figures sculptées regardent -z.
let jacquardGeo = null;
function jacquardFigure() {
  if (jacquardGeo) return jacquardGeo;
  const S = 2.8; // hauteur de la statue
  const P = (x, y, z) => [x * S, y * S, z * S];
  const prims = [
    // jambes (pantalon), souliers
    { t: 'cone', a: P(-0.055, 0.03, 0), b: P(-0.05, 0.47, 0), r1: 0.042 * S, r2: 0.055 * S, k: 0.04 },
    { t: 'cone', a: P(0.06, 0.03, -0.01), b: P(0.05, 0.47, 0), r1: 0.042 * S, r2: 0.055 * S, k: 0.04 },
    { t: 'ell', c: P(-0.055, 0.02, -0.03), r: [0.04 * S, 0.025 * S, 0.075 * S], k: 0.03 },
    { t: 'ell', c: P(0.065, 0.02, -0.045), r: [0.04 * S, 0.025 * S, 0.075 * S], k: 0.03 },
    // redingote : basques évasées jusqu'aux genoux, buste, col
    { t: 'cone', a: P(0, 0.74, 0), b: P(0, 0.3, 0.015), r1: 0.115 * S, r2: 0.15 * S, k: 0.06 },
    { t: 'ell', c: P(0, 0.72, 0), r: [0.135 * S, 0.12 * S, 0.095 * S], k: 0.08 },
    { t: 'ell', c: P(0, 0.79, 0.005), r: [0.15 * S, 0.06 * S, 0.09 * S], k: 0.06 },
    { t: 'cone', a: P(0, 0.82, 0.01), b: P(0, 0.875, 0), r1: 0.06 * S, r2: 0.045 * S, k: 0.03 },
    // tête, cheveux en arrière
    { t: 'ell', c: P(0, 0.925, -0.005), r: [0.052 * S, 0.064 * S, 0.058 * S], k: 0.03 },
    { t: 'ell', c: P(0, 0.945, 0.012), r: [0.055 * S, 0.05 * S, 0.055 * S], k: 0.02 },
    { t: 'ell', c: P(0, 0.915, -0.058), r: [0.012 * S, 0.016 * S, 0.012 * S], k: 0.01 },
    // bras droit : rouleau de cartons tenu contre la hanche
    { t: 'cone', a: P(-0.15, 0.78, 0.005), b: P(-0.17, 0.6, -0.02), r1: 0.042 * S, r2: 0.036 * S, k: 0.04 },
    { t: 'cone', a: P(-0.17, 0.6, -0.02), b: P(-0.1, 0.5, -0.09), r1: 0.035 * S, r2: 0.03 * S, k: 0.03 },
    { t: 'cone', a: P(-0.13, 0.49, -0.07), b: P(-0.05, 0.55, -0.12), r1: 0.026 * S, r2: 0.026 * S, k: 0.01 },
    // bras gauche : main posée sur la mécanique, à côté de lui
    { t: 'cone', a: P(0.15, 0.78, 0.005), b: P(0.21, 0.6, -0.03), r1: 0.042 * S, r2: 0.036 * S, k: 0.04 },
    { t: 'cone', a: P(0.21, 0.6, -0.03), b: P(0.26, 0.47, -0.06), r1: 0.035 * S, r2: 0.03 * S, k: 0.03 },
    { t: 'ell', c: P(0.27, 0.45, -0.065), r: [0.03 * S, 0.018 * S, 0.035 * S], k: 0.02 },
    // la mécanique Jacquard : caisson sur un pied, cartons qui pendent
    { t: 'box', c: P(0.31, 0.39, -0.05), h: [0.075 * S, 0.05 * S, 0.07 * S], round: 0.02, k: 0.01 },
    { t: 'cone', a: P(0.31, 0.0, -0.05), b: P(0.31, 0.34, -0.05), r1: 0.05 * S, r2: 0.035 * S, k: 0.02 },
    { t: 'box', c: P(0.39, 0.27, -0.05), h: [0.012 * S, 0.12 * S, 0.06 * S], rot: [0, 0, 0.12], k: 0.005 },
  ];
  jacquardGeo = paint(sculpt(prims, { cell: detail.high ? 0.035 : 0.055 }), [new THREE.Color(0xd3cab8)]);
  return jacquardGeo;
}

function statueJacquard(ctx, x, z, stone) {
  const y = floorY(ctx, x, z);
  const g = new THREE.Group();
  const add = (geo, mat, py) => { const m = new THREE.Mesh(geo, mat); m.position.y = py; m.castShadow = m.receiveShadow = true; g.add(m); };
  add(new THREE.BoxGeometry(6.4, 0.35, 6.4), stone, 0.175);
  add(new THREE.BoxGeometry(5.2, 0.35, 5.2), stone, 0.525);
  add(new THREE.BoxGeometry(3.4, 0.5, 3.4), stone, 0.95);
  add(new THREE.BoxGeometry(2.6, 3.2, 2.6), stone, 2.8);
  add(new THREE.BoxGeometry(3.0, 0.32, 3.0), stone, 4.56);
  add(new THREE.BoxGeometry(2.8, 0.25, 2.8), stone, 4.85);
  const fig = new THREE.Mesh(jacquardFigure(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  fig.position.y = 4.975;
  fig.rotation.y = Math.PI; // regard vers le boulevard (+z)
  fig.castShadow = fig.receiveShadow = true;
  g.add(fig);
  g.position.set(x, y, z);
  g.name = 'statue-jacquard';
  ctx.scene.add(g);
  ctx.colliders.push({ minX: x - 3.2, maxX: x + 3.2, minZ: z - 3.2, maxZ: z + 3.2, minY: y, maxY: y + 0.7 });
  ctx.colliders.push({ minX: x - 1.7, maxX: x + 1.7, minZ: z - 1.7, maxZ: z + 1.7, minY: y + 0.7, maxY: y + 7.8 });
}

// LE GROS CAILLOU (esplanade, bout du boulevard de la Croix-Rousse) : bloc
// erratique de quartzite (~24 t, donc ~9 m³ : 3,3 × 1,9 × 2,9 m), arrondi
// et bosselé, beige rosé veiné de gris, posé sur un socle bas de pierre.
let caillouGeo = null;
function caillouGeometry() {
  if (caillouGeo) return caillouGeo;
  const rnd = makeRand(1862); // année de sa découverte (percement de la ficelle)
  const prims = [
    { t: 'ell', c: [0, 0.95, 0], r: [1.62, 0.92, 1.42], k: 0.3 },
    { t: 'ell', c: [0.55, 1.15, -0.35], r: [0.95, 0.75, 0.9], rot: [0.2, 0.4, 0.1], k: 0.45 },
    { t: 'ell', c: [-0.7, 0.8, 0.45], r: [0.9, 0.7, 0.85], rot: [0, -0.3, 0.15], k: 0.45 },
    // aplat de pose (il ne roule pas)
    { t: 'box', c: [0, -0.4, 0], h: [3, 0.42, 3], sub: true, k: 0.12 },
  ];
  // bosses et méplats : petits volumes fondus ou creusés à la surface
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2, h = 0.35 + rnd() * 1.3;
    const rr = 1 - Math.pow((h - 0.95) / 0.95, 2);
    const cx = Math.cos(a) * 1.55 * Math.sqrt(Math.max(0.05, rr)), cz = Math.sin(a) * 1.35 * Math.sqrt(Math.max(0.05, rr));
    const r = 0.25 + rnd() * 0.35;
    prims.push({ t: 'sphere', c: [cx, h, cz], r, sub: i % 3 === 0, k: 0.25, slot: i % 2 });
  }
  // cassures franches : demi-espaces tournés qui taillent des méplats
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rnd() * 0.5, tilt = 0.5 + rnd() * 0.6;
    const d = 1.25 + rnd() * 0.25;
    prims.push({
      t: 'box', c: [Math.cos(a) * (d + 1.2), 1.1 + rnd() * 0.5, Math.sin(a) * (d + 1.2) * 0.9],
      h: [1.2, 1.6, 1.6], rot: [0, -a, tilt * (i % 2 ? 1 : -1) * 0.5], sub: true, k: 0.06, slot: 1,
    });
  }
  const geo = sculpt(prims, { cell: detail.high ? 0.05 : 0.08 });
  caillouGeo = paint(geo, [new THREE.Color(0xc7b6a2), new THREE.Color(0xa9a39a)]);
  return caillouGeo;
}

function grosCaillou(ctx, x, z, stone) {
  const y = floorY(ctx, x, z);
  const g = new THREE.Group();
  const socle = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.55, 28), stone);
  socle.position.y = 0.275;
  socle.receiveShadow = socle.castShadow = true;
  const dalle = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 0.12, 48), stone);
  dalle.position.y = 0.03;
  dalle.receiveShadow = true;
  const rock = new THREE.Mesh(caillouGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  rock.position.y = 0.5;
  rock.rotation.y = 0.6;
  rock.castShadow = rock.receiveShadow = true;
  // plaque de bronze sur le socle, côté boulevard (ouest)
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.5), new THREE.MeshLambertMaterial({ color: 0x5b4a2e }));
  plaque.position.set(-2.38, 0.3, 0);
  plaque.rotation.z = -0.07;
  g.add(dalle, socle, rock, plaque);
  g.position.set(x, y, z);
  g.name = 'gros-caillou';
  ctx.scene.add(g);
  ctx.colliders.push({ minX: x - 2.2, maxX: x + 2.2, minZ: z - 2.2, maxZ: z + 2.2, minY: y, maxY: y + 0.55 });
  ctx.colliders.push({ minX: x - 1.5, maxX: x + 1.5, minZ: z - 1.5, maxZ: z + 1.5, minY: y + 0.55, maxY: y + 2.4 });
}

function benchGeometry() {
  const parts = [];
  const box = (w, h, d, x, y, z) => parts.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  box(1.8, 0.06, 0.45, 0, 0.45, 0);
  box(1.8, 0.4, 0.05, 0, 0.72, -0.22);
  for (const sx of [-0.8, 0.8]) box(0.06, 0.45, 0.45, sx, 0.22, 0);
  return mergeGeometries(parts);
}

// Habille les places planifiées ; renvoie les jets animés (Buren)
function dressPlans(ctx, mats) {
  const plans = ctx.placePlans ?? {};
  const slab = [], slabGrey = [], gravel = [], lawn = [], curb = [], tiles = [], bands = [];
  const benches = [], burenJets = [];
  for (const [nom, plan] of Object.entries(plans)) {
    const { A, B } = plan;
    if (plan.style === 'jardin') {
      gravel.push(regionGeometry(ctx, plan, 2));
      // quatre pelouses autour d'une croisée d'allées de 10 m et d'un rond
      // central ; la promenade plantée fait le tour (14 m)
      const band = 14, gap = 5;
      const ua = gap, ub = A - band, va = gap, vb = B - band;
      if (ub - ua > 8 && vb - va > 6) {
        for (const [u0, u1, v0, v1] of plan.lawnRects ?? []) {
          // coin rogné par le rond du monument : la pelouse reste carrée,
          // le rond est tracé par-dessus en stabilisé
          lawn.push(localRect(ctx, plan, u0, u1, v0, v1, 0.075, 6));
          curb.push(...curbGeos(ctx, plan, u0, u1, v0, v1));
        }
        // bancs sur la promenade, dos aux platanes, face aux pelouses
        const st = Math.sin(plan.th), ct = Math.cos(plan.th);
        for (let u = -ub + 3; u <= ub - 3; u += 9) {
          if (Math.abs(u) < gap + 2) continue;
          for (const sv of [-1, 1]) {
            const [x, z] = plan.toWorld(u, sv * (vb + 1.4));
            benches.push([x, z, Math.atan2(sv * st, -sv * ct)]);
          }
        }
      }
      // rond en stabilisé au-dessus des pelouses + monument, à la VRAIE
      // place du monument quand OSM l'a (markPlaceMonuments), sinon au centre
      const mo = ctx.placeMonuments?.[nom];
      const ring = new THREE.CircleGeometry(mo ? 10 : 12, 40).rotateX(-Math.PI / 2);
      const [mx, mz] = mo ? [mo.x, mo.z] : plan.toWorld(0, 0);
      ring.translate(mx, floorY(ctx, mx, mz) + 0.09, mz);
      const p = ring.attributes.position, uvA = ring.attributes.uv;
      for (let i = 0; i < p.count; i++) uvA.setXY(i, p.getX(i) / 2, p.getZ(i) / 2);
      gravel.push(ring);
      if (!mo?.propre) monumentRepublique(ctx, mx, mz, mats.stone, mats.bronze);
    } else if (plan.style === 'arbres') {
      gravel.push(regionGeometry(ctx, plan, 2));
    } else if (plan.style === 'square') {
      gravel.push(regionGeometry(ctx, plan, 2));
      // pelouse centrale bordée, rognée jusqu'à tenir dans l'îlot (3 m)
      let a = A - 7, b = B - 7;
      const fits = () => {
        for (let k = 0; k <= 8; k++) {
          const t = k / 8;
          for (const [u, v] of [[-a + 2 * a * t, -b], [-a + 2 * a * t, b], [-a, -b + 2 * b * t], [a, -b + 2 * b * t]]) {
            const [x, z] = plan.toWorld(u, v);
            if (!plan.has(x, z) || plan.edgeDist(x, z, 3) < 3) return false;
          }
        }
        return true;
      };
      for (let it = 0; it < 40 && !fits(); it++) { a -= 0.7; b -= 0.7; }
      if (a > 3 && b > 3) {
        lawn.push(localRect(ctx, plan, -a, a, -b, b, 0.075, 6));
        curb.push(...curbGeos(ctx, plan, -a, a, -b, b));
        const st = Math.sin(plan.th), ct = Math.cos(plan.th);
        for (const sv of [-1, 1]) {
          const [x, z] = plan.toWorld(0, sv * (b + 1.6));
          benches.push([x, z, Math.atan2(sv * st, -sv * ct)]);
        }
      }
    } else {
      (plan.style === 'buren' ? slabGrey : slab).push(regionGeometry(ctx, plan, 3));
      // CALEPINAGE : bandes de granit sombre tous les 7 m en travers de la
      // place (le dallage n'est plus un aplat uniforme vu de loin)
      if (plan.style !== 'buren') {
        // rosace : les bandes s'arrêtent au cercle extérieur (13,8 m)
        const fa = plan.style === 'rosace' && plan.fountainAt && plan.has(...plan.fountainAt) ? plan.fountainAt : null;
        const skip = fa ? (x, z) => Math.hypot(x - fa[0], z - fa[1]) < 14.6 : null;
        for (let u = -A + 3.5; u <= A - 3.5; u += 7) bands.push(...localStrip(ctx, plan, u, 0.45, 0.05, skip));
      }
    }
    if (plan.style === 'mail') {
      // grilles d'arbres en fonte (carré sombre de 1,6 m au pied de chaque
      // arbre) et bancs entre deux arbres, face au milieu de la place
      const st = Math.sin(plan.th), ct = Math.cos(plan.th);
      for (const [x, z] of plan.mailTrees ?? []) {
        const t = new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2);
        t.rotateY(-plan.th);
        t.translate(x, floorY(ctx, x, z) + 0.055, z);
        tiles.push(t);
      }
      const long = B > A;
      for (const sv of [-1, 1]) {
        for (let t = -(long ? B : A) + 10.5; t <= (long ? B : A) - 10.5; t += 18) {
          const [x, z] = long ? plan.toWorld(sv * (A - 6), t) : plan.toWorld(t, sv * (B - 6));
          if (!plan.has(x, z) || plan.edgeDist(x, z, 3) < 3) continue;
          // face au milieu de la place
          benches.push([x, z, long ? Math.atan2(-sv * ct, -sv * st) : Math.atan2(sv * st, -sv * ct)]);
        }
      }
    }
    // (la fontaine doit être DANS l'îlot : aux Jacobins du jeu, des rues
    // tournent autour — on ne peint pas une rosace sur la chaussée)
    if (plan.style === 'rosace' && plan.fountainAt && plan.has(...plan.fountainAt)) {
      // rosace : deux anneaux de granit sombre et huit rayons autour de la
      // fontaine des Jacobins, bancs de pierre en cercle face à elle
      const [fx, fz] = plan.fountainAt;
      const fy = floorY(ctx, fx, fz) + 0.05;
      for (const [r0, r1] of [[8.2, 8.7], [13.2, 13.8]]) {
        const ring = new THREE.RingGeometry(r0, r1, 56).rotateX(-Math.PI / 2);
        ring.translate(fx, fy, fz);
        bands.push(ring);
      }
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + plan.th;
        const ray = new THREE.PlaneGeometry(4.5, 0.35).rotateX(-Math.PI / 2);
        ray.translate(11, 0, 0);
        ray.rotateY(-a);
        ray.translate(fx, fy, fz);
        bands.push(ray);
      }
      for (let k = 0; k < 8; k++) {
        const a = ((k + 0.5) / 8) * Math.PI * 2 + plan.th;
        const x = fx + Math.cos(a) * 15.5, z = fz + Math.sin(a) * 15.5;
        if (!plan.has(x, z) || plan.edgeDist(x, z, 2) < 2) continue;
        // dos à l'extérieur : regard vers la fontaine
        benches.push([x, z, Math.atan2(-Math.cos(a), -Math.sin(a))]);
      }
    }
    if (plan.style === 'buren') {
      // Les 69 jets au ras du sol (Daniel Buren, 1994) : grille régulière
      // de dalles sombres, à l'écart de la fontaine Bartholdi
      const fb = plan.fountainAt;
      const STEP = 5.9;
      for (let u = -A + 6; u <= A - 6 && burenJets.length < 69; u += STEP) {
        for (let v = -B + 6; v <= B - 6 && burenJets.length < 69; v += STEP) {
          const [x, z] = plan.toWorld(u, v);
          if (!plan.has(x, z) || plan.edgeDist(x, z, 3) < 3) continue;
          if (fb && Math.hypot(x - fb[0], z - fb[1]) < 14) continue;
          const y = floorY(ctx, x, z);
          const t = new THREE.PlaneGeometry(1.2, 1.2).rotateX(-Math.PI / 2);
          t.rotateY(-plan.th);
          t.translate(x, y + 0.045, z);
          tiles.push(t);
          burenJets.push([x, y, z]);
        }
      }
      // TERREAUX (14/12/2026) : granit gris quadrillé de bandes sombres qui
      // passent ENTRE les jets (la place sortait en dallage blanc uni)
      for (let u = -A + 6 - STEP / 2; u <= A - 6 + STEP / 2; u += STEP) bands.push(...localStrip(ctx, plan, u, 0.35, 0.05));
      for (let v = -B + 6 - STEP / 2; v <= B - 6 + STEP / 2; v += STEP) bands.push(...localStrip(ctx, plan, v, 0.35, 0.05, null, true));
    }
  }
  const addMesh = (geos, mat, name) => {
    if (!geos.length) return null;
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.receiveShadow = true;
    m.name = name;
    ctx.scene.add(m);
    return m;
  };
  // Monuments du plateau de la Croix-Rousse
  const cr = plans['Place de la Croix-Rousse'];
  if (cr) {
    const [x, z] = cr.toWorld(0, 0);
    if (cr.has(x, z)) statueJacquard(ctx, x, z, mats.stone);
  }
  const gc = plans['Esplanade du Gros Caillou'];
  if (gc) {
    const [x, z] = gc.caillou && gc.has(...gc.caillou) ? gc.caillou : gc.toWorld(0, 0);
    grosCaillou(ctx, x, z, mats.stone);
  }
  addMesh(slab, mats.slab, 'places');
  if (slabGrey.length) {
    const grey = stone(mats.slab.clone());
    grey.color.set(0xb4b1ab);
    addMesh(slabGrey, grey, 'places-granit');
  }
  addMesh(gravel, mats.gravel, 'places-stabilise');
  addMesh(lawn, mats.lawn, 'places-pelouses');
  const c = addMesh(curb, mats.stone, 'places-bordures');
  if (c) c.castShadow = false;
  addMesh(tiles, mats.tile, 'places-buren');
  addMesh(bands, mats.band, 'places-calepinage');
  if (benches.length) {
    const im = new THREE.InstancedMesh(benchGeometry(), mats.bench, benches.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    benches.forEach(([x, z, ry], i) => {
      const y = Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
      im.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, ry), one));
      ctx.colliders.push({ minX: x - 0.9, maxX: x + 0.9, minZ: z - 0.9, maxZ: z + 0.9, minY: y, maxY: y + 0.5 });
    });
    im.name = 'places-bancs';
    im.castShadow = true;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    ctx.scene.add(im);
  }
  return burenJets;
}
