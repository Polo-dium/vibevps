// ARBRES LOINTAINS VUS D'EN HAUT (21/12/2026, capture de Polo au-dessus de
// Fourvière comparée à Google Earth : « ça n'a rien à voir »). L'imposteur
// lointain n'était que deux panneaux verticaux en croix : vus du jetpack, de
// l'avion ou d'un belvédère ils ne montrent que leur tranche — la colline
// boisée sortait en sol nu piqueté de quelques cèdres. On ajoute un CHAPEAU :
// une pyramide basse de 4 triangles posée sur la couronne, qui porte la vue
// DE DESSUS du houppier (moitié droite du même atlas). Les couronnes relevées
// au LiDAR se touchent : le bois se referme comme en vrai.
//
// Atlas 128 × 64 : moitié gauche = silhouette de côté, moitié droite = vue de
// dessus. Tout est blanc ou gris : la teinte vient de la couleur d'instance.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coverageMips } from './trees.js';

const S = 64;
const lcg = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function toile() {
  const c = document.createElement('canvas');
  c.width = S * 2; c.height = S;
  return [c, c.getContext('2d')];
}

function finir(c) {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Géométrie : deux panneaux en croix (3,2 × 5,6 m, pied au sol) + chapeau.
// `cone` : persistants (la pyramide EST la silhouette du cèdre).
export function impostorGeometry(cone = false) {
  const plan = (ry) => {
    const p = new THREE.PlaneGeometry(3.2, 5.6);
    const uv = p.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5);
    if (ry) p.rotateY(ry);
    p.translate(0, 2.8, 0);
    return p;
  };
  // chapeau : sommet à la cime, bord carré (le disque de la texture y est inscrit)
  const top = cone ? 5.5 : 5.05, rim = cone ? 2.0 : 3.75, h = cone ? 1.5 : 1.72;
  const pos = [], uv = [];
  const coin = [[-h, -h], [h, -h], [h, h], [-h, h]];
  for (let k = 0; k < 4; k++) {
    const a = coin[k], b = coin[(k + 1) % 4];
    pos.push(0, top, 0, b[0], rim, b[1], a[0], rim, a[1]);
    uv.push(0.75, 0.5, 0.5 + (b[0] / h + 1) * 0.25, (b[1] / h + 1) * 0.5, 0.5 + (a[0] / h + 1) * 0.25, (a[1] / h + 1) * 0.5);
  }
  const cap = new THREE.BufferGeometry();
  cap.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  cap.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  cap.computeVertexNormals();
  const g = mergeGeometries([plan(0).toNonIndexed(), plan(Math.PI / 2).toNonIndexed(), cap]);
  return g;
}

// Feuillu en feuilles : grappe de boules (côté), houppier bosselé (dessus)
export function leafyImpostorTexture() {
  const [c, g] = toile();
  g.fillStyle = '#6b4a2f';
  g.fillRect(S * 0.46, S * 0.7, S * 0.08, S * 0.28);
  const rnd = lcg(51);
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * S * 0.3;
    const x = S * 0.5 + Math.cos(a) * r, y = S * 0.37 + Math.sin(a) * r * 0.9;
    const v = Math.round(170 + (S * 0.37 - y) * 1.6 + rnd() * 40);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath(); g.arc(x, y, S * (0.04 + rnd() * 0.05), 0, Math.PI * 2); g.fill();
  }
  // dessus : creux sombres au bord, bosses claires vers la cime
  const cx = S * 1.5, cy = S * 0.5;
  for (let i = 0; i < 110; i++) {
    const t = i / 110, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - t) * S * 0.4 * (0.85 + rnd() * 0.15);
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    const v = Math.round(120 + t * 105 + rnd() * 30);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath(); g.arc(x, y, S * (0.05 + rnd() * 0.05), 0, Math.PI * 2); g.fill();
  }
  return finir(c);
}

// Feuillu d'hiver : branches nues (côté), ramure rayonnante (dessus)
export function bareImpostorTexture() {
  const [c, g] = toile();
  g.strokeStyle = '#ffffff';
  g.lineCap = 'round';
  const rnd = lcg(19);
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(S / 2, S); g.lineTo(S / 2, S * 0.64); g.stroke();
  const cy = S * 0.36, rx = S * 0.47, ry = S * 0.34;
  const inOvo = (x, y) => ((x - S / 2) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const twig = (x, y, a, len, w, depth, ok) => {
    const x2 = x + Math.cos(a) * len, y2 = y - Math.sin(a) * len;
    if (!ok(x2, y2)) return;
    g.lineWidth = w;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
    if (depth > 0) for (const sp of [-0.45, 0, 0.45]) if (sp !== 0 || depth % 2) twig(x2, y2, a + sp + (rnd() - 0.5) * 0.3, len * 0.74, Math.max(0.8, w * 0.7), depth - 1, ok);
  };
  for (let k = 0; k < 6; k++) twig(S / 2, S * 0.64, Math.PI / 2 + (k - 2.5) * 0.36, S * 0.13, 2, 6, inOvo);
  // dessus : charpentières en étoile, puis le menu bois qui remplit le disque
  const cx = S * 1.5, R = S * 0.46;
  const inDisc = (x, y) => (x - cx) ** 2 + (y - S / 2) ** 2 <= R * R;
  for (let k = 0; k < 7; k++) twig(cx, S / 2, (k / 7) * Math.PI * 2 + rnd() * 0.5, S * 0.12, 2.2, 6, inDisc);
  for (let k = 0; k < 5; k++) twig(cx, S / 2, (k / 5) * Math.PI * 2 + rnd() * 0.5, S * 0.17, 1.2, 5, inDisc);
  return coverageMips(c, { zones: [[0, 0.5], [0.5, 1]], minW: 8 });
}

// Cèdre : étages en pagode (côté), plateaux en étoile (dessus)
export function coniferImpostorTexture() {
  const [c, g] = toile();
  g.fillStyle = '#6b4a2f';
  g.fillRect(S * 0.47, S * 0.72, S * 0.06, S * 0.28);
  const rnd = lcg(61);
  for (let k = 0; k < 6; k++) {
    const t = k / 5;
    const y = S * (0.66 - t * 0.56), w = S * (0.08 + 0.36 * Math.pow(1 - t, 0.85));
    for (let i = 0; i < 14; i++) {
      const x = S / 2 + (rnd() * 2 - 1) * w, yy = y + (rnd() - 0.4) * S * 0.07;
      const v = 200 + rnd() * 55;
      g.fillStyle = `rgb(${v - 12},${v},${v - 8})`;
      g.beginPath(); g.ellipse(x, yy, S * 0.06, S * 0.025, (rnd() - 0.5) * 0.4, 0, Math.PI * 2); g.fill();
    }
  }
  g.fillStyle = 'rgb(160,170,155)';
  g.beginPath(); g.moveTo(S / 2, S * 0.02); g.lineTo(S * 0.44, S * 0.2); g.lineTo(S * 0.56, S * 0.2); g.fill();
  // dessus : plateaux de rameaux, des plus bas (larges, sombres) à la flèche
  const cx = S * 1.5, cy = S * 0.5;
  for (let k = 0; k < 5; k++) {
    const t = k / 4, R = S * 0.44 * (1 - t * 0.78), n = 9 - k;
    const v = Math.round(105 + t * 120);
    g.fillStyle = `rgb(${v - 10},${v},${v - 6})`;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + k * 0.4 + rnd() * 0.3;
      g.beginPath();
      g.ellipse(cx + Math.cos(a) * R * 0.55, cy + Math.sin(a) * R * 0.55, R * 0.52, R * 0.2, a, 0, Math.PI * 2);
      g.fill();
    }
  }
  return finir(c);
}
