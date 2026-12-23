// GLACES DE PHARE DE L'HYPERSPORTIVE (23/12/2026, retour de Polo : « des textures
// un peu cheap, notamment les phares »). Le modèle n'a que des creux aux facettes
// froissées : une glace fumée suit le galbe de l'aile au ras de la peau et porte le
// dessin — trois optiques et un trait de LED. Contour et galbe (polynôme de degré 3)
// relevés sur le modèle fin, repère du jeu, côté droit ; le gauche est son miroir.
import * as THREE from 'three';
import { detail } from '../render/detail.js';

const C = [0.7803, -1.783]; // centre (x, z)
const P = [[0.8579, -1.5708], [0.8497, -1.5626], [0.8128, -1.5954], [0.7636, -1.6446], [0.7554, -1.6651], [0.7349, -1.7471], [0.6857, -1.9849], [0.6898, -2.0013], [0.7185, -1.989], [0.7431, -1.9685], [0.7677, -1.9398], [0.7882, -1.9029], [0.8046, -1.8455], [0.8251, -1.7635], [0.8374, -1.7102], [0.8497, -1.6364]];
const K = [0.6326, 0.6964, -1.0666, 1.53, -0.372, 3.2147, -9.4092, -4.1671, 23.7117, -24.556];
function peau(x, z) {
  const a = x - C[0], b = z - C[1];
  let s = 0, n = 0;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4 - i; j++) s += K[n++] * a ** i * b ** j;
  return s;
}
// repère de la glace : u le long (de la pointe avant vers l'arrière), v en travers (vers l'aile)
const A = [0.37, 0.929], L = 0.5, W = 0.2;
const uv = (x, z) => { const a = x - C[0], b = z - C[1]; return [0.5 + (a * A[0] + b * A[1]) / L, 0.5 + (a * A[1] - b * A[0]) / W]; };

// contour rééchantillonné, régulier
const N = 48, bord = [];
{
  const seg = P.map((p, i) => [p, P[(i + 1) % P.length]]), lon = seg.map(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1])), tot = lon.reduce((a, b) => a + b);
  for (let k = 0; k < N; k++) {
    let s = (k / N) * tot, i = 0;
    while (s > lon[i]) s -= lon[i++];
    const [p, q] = seg[i], t = s / lon[i];
    bord.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
  }
}
let geo = null, texs = null;
function geometrie() {
  if (geo) return geo;
  const pos = [], nor = [], tex = [], idx = [], R = 7, n = new THREE.Vector3();
  const pt = (x, z, dy) => {
    const e = 0.004;
    n.set(-(peau(x + e, z) - peau(x - e, z)) / (2 * e), 1, -(peau(x, z + e) - peau(x, z - e)) / (2 * e)).normalize();
    pos.push(x + n.x * dy, peau(x, z) + n.y * dy, z + n.z * dy); nor.push(n.x, n.y, n.z); tex.push(...uv(x, z));
  };
  pt(C[0], C[1], 0.004);
  for (let r = 1; r <= R; r++) for (const [x, z] of bord) { const t = r / R; pt(C[0] + (x - C[0]) * t, C[1] + (z - C[1]) * t, r === R ? -0.004 : 0.004); }
  const id = (r, k) => 1 + (r - 1) * N + (k % N);
  for (let k = 0; k < N; k++) {
    idx.push(0, id(1, k), id(1, k + 1));
    for (let r = 1; r < R; r++) idx.push(id(r, k), id(r + 1, k), id(r + 1, k + 1), id(r, k), id(r + 1, k + 1), id(r, k + 1));
  }
  geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
  // sens des faces : vers le ciel
  const [a, b, c] = [0, 1, 2].map((i) => new THREE.Vector3().fromArray(pos, idx[i] * 3));
  if (b.sub(a).cross(c.sub(a)).y < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  geo.setIndex(idx);
  return geo;
}
function textures() {
  if (texs) return texs;
  const w = 1024, h = 410, faire = (dessin) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    dessin(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  };
  const px = ([x, z], k = 1) => { const [u, v] = uv(C[0] + (x - C[0]) * k, C[1] + (z - C[1]) * k); return [u * w, (1 - v) * h]; };
  // trait de LED : le long du bord côté aile, de la pointe à l'arrière
  const cote = P.slice(7, 16).map((p) => px(p, 0.86));
  const trait = (g, larg, coul) => { g.strokeStyle = coul; g.lineWidth = larg; g.lineCap = g.lineJoin = 'round'; g.beginPath(); cote.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const milieu = [[0.742, -1.86], [0.782, -1.757], [0.817, -1.658]].map((p) => px(p));
  const map = faire((g) => {
    const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#1d2026'); f.addColorStop(1, '#0b0c0f');
    g.fillStyle = f; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,128,140,0.16)'; g.lineWidth = 2; // fines ailettes du boîtier
    for (let x = -h; x < w; x += 22) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h * 0.55, 0); g.stroke(); }
    for (const [x, y] of milieu) {
      const r = 40, k = g.createRadialGradient(x - 8, y - 10, 2, x, y, r);
      k.addColorStop(0, '#dfe8f2'); k.addColorStop(0.22, '#6f7c8c'); k.addColorStop(0.62, '#1a1e25'); k.addColorStop(0.8, '#0a0b0e'); k.addColorStop(0.86, '#8f98a4'); k.addColorStop(1, '#23272e');
      g.fillStyle = k; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    trait(g, 20, '#3a4048'); trait(g, 12, '#f2f5f8');
  });
  const emi = faire((g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    trait(g, 30, 'rgba(120,130,145,0.35)'); trait(g, 12, '#ffffff');
    for (const [x, y] of milieu) { const k = g.createRadialGradient(x, y, 1, x, y, 26); k.addColorStop(0, '#8b8f94'); k.addColorStop(1, '#000'); g.fillStyle = k; g.fillRect(x - 26, y - 26, 52, 52); }
  });
  return (texs = { map, emi });
}

/** les deux glaces ; `lights` = { value : 0 (jour) à 1 (phares allumés) } */
export function pharesHyper(lights) {
  const { map, emi } = textures(), o = { map, emissive: 0xfff4e4, emissiveMap: emi };
  const mat = detail.high ? new THREE.MeshStandardMaterial({ ...o, roughness: 0.08, metalness: 0, envMapIntensity: 1 }) : new THREE.MeshLambertMaterial(o);
  mat.defines = { ...(mat.defines ?? {}), NO_SNOW: '' };
  const g = new THREE.Group();
  for (const s of [1, -1]) {
    const m = new THREE.Mesh(geometrie(), mat);
    m.scale.x = s;
    m.userData.noShadow = true;
    m.onBeforeRender = () => { mat.emissiveIntensity = 0.55 + lights.value * 3; };
    g.add(m);
  }
  return g;
}
