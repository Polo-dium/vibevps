// LA FOSSE de coco.png (22/12/2026, Polo : « qu'on se voie vraiment tomber deux
// ou trois secondes, avec notre allié au-dessus, des serpents ou un tigre »).
// Un puits de 16 m sous la dalle, une salle au fond : des serpents sortent des
// tuyaux, une porte s'ouvre en face de vous, le tigre en sort et attaque
// (R.FOSSE_MS, R.MORSURES) : la corde tombe avant la fin, ou on recommence. Matériaux Basic à ombres cuites, comme le reste du local.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculpt } from '../render/sculpt.js';
import { toile, ecrire } from './cocoDecor.js';
import { MORSURES } from '../../../shared/coco-regles.js';

// tuyaux : quatre dans les deux coins DEVANT soi (la porte est à π/2), trois derrière
const angle = (k) => Math.PI / 2 + [0.62, 0.98, 1.9, 3.05, -1.9, -0.98, -0.62][k];
export const FOND_Y = -16, CHUTE_S = 2.2, SORTIE_S = 1.5; // m, secondes
const PX = 2.3, PZ = 1.9, SR = 3.7, SH = 3.9; // puits, demi-salle, hauteur
const NS = 7;
const lisse = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
// chute libre un peu freinée : hauteur des pieds t secondes après
export const chuteY = (t) => FOND_Y * Math.min(1, (t / CHUTE_S) ** 1.85);

const _c = new THREE.Color();
function teinter(g, hex, f) {
  const p = g.attributes.position, a = new Float32Array(p.count * 3); _c.set(hex);
  for (let i = 0; i < p.count; i++) { const k = f(p.getX(i), p.getY(i), p.getZ(i), i); const [r, v, b] = Array.isArray(k) ? k : [k, k, k]; a.set([_c.r * r, _c.g * v, _c.b * b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}
const boite = (x0, x1, y0, y1, z0, z1, hex, k = 1) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed(); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); const n = g.attributes.normal; return teinter(g, hex, (x, y, z, i) => k * (0.62 + 0.3 * n.getY(i) + 0.12 * n.getX(i))); };

function tigre() {
  const g = sculpt([
    { t: 'ell', c: [0, 0.78, 0.62], r: [0.25, 0.27, 0.62], slot: 0, k: 0.1 },
    { t: 'ell', c: [0, 0.86, 0.08], r: [0.24, 0.3, 0.32], slot: 0, k: 0.1 },
    { t: 'cone', a: [0, 0.92, -0.05], b: [0, 0.98, -0.36], r1: 0.2, r2: 0.16, slot: 0, k: 0.08 },
    ...[-1, 1].flatMap((s) => [
      { t: 'cone', a: [s * 0.15, 0.7, 0.02], b: [s * 0.15, 0.12, -0.04 - s * 0.12], r1: 0.115, r2: 0.07, slot: 0, k: 0.06 },
      { t: 'ell', c: [s * 0.15, 0.06, -0.09 - s * 0.12], r: [0.085, 0.06, 0.12], slot: 1, k: 0.04 },
      { t: 'cone', a: [s * 0.15, 0.7, 1.06], b: [s * 0.15, 0.12, 1.1 + s * 0.1], r1: 0.14, r2: 0.07, slot: 0, k: 0.06 },
      { t: 'ell', c: [s * 0.15, 0.06, 1.05 + s * 0.1], r: [0.085, 0.06, 0.12], slot: 1, k: 0.04 },
    ]),
    { t: 'cone', a: [0, 0.82, 1.2], b: [0.12, 0.5, 1.75], r1: 0.05, r2: 0.035, slot: 0, k: 0.05 },
  ], { cell: 0.03 });
  const n = g.attributes.normal, sl = g.attributes.slot;
  return teinter(g, 0xffffff, (x, y, z, i) => {
    const ventre = y < 0.62 && Math.abs(x) < 0.16 && z > 0 && z < 1, s = sl.getX(i);
    // rayures : bandes en travers, ondulées, qui s'effacent vers le ventre
    const r = Math.sin(z * 30 + Math.sin(y * 9 + x * 6) * 1.7 + Math.sin(z * 7) * 0.8);
    const raye = r > 0.25 && !ventre && s < 0.5 ? 0.06 : 1;
    const l = 0.34 + 0.42 * n.getY(i) - 0.12 * n.getZ(i);
    return s > 1.5 ? [0.12 * l, 0.05 * l, 0.05 * l] : s > 0.5 || ventre ? [0.8 * l, 0.72 * l, 0.6 * l] : [0.86 * raye * l, 0.4 * raye * l, 0.09 * raye * l];
  });
}

// la tête, sur sa propre grille fine : front plissé, favoris blancs, rayures
const OEIL = [0.072, 1.018, -0.668];
function teteTigre() {
  const g = sculpt([
    { t: 'cone', a: [0, 0.94, -0.12], b: [0, 0.98, -0.4], r1: 0.19, r2: 0.165, slot: 0, k: 0.06 },
    { t: 'ell', c: [0, 1, -0.5], r: [0.172, 0.158, 0.19], slot: 0, k: 0.05 },
    { t: 'ell', c: [0, 1.0, -0.66], r: [0.05, 0.05, 0.075], slot: 0, k: 0.04 }, // arête du nez
    { t: 'sphere', c: [0, 0.955, -0.752], r: 0.026, slot: 2, k: 0.01 },
    { t: 'ell', c: [0, 0.893, -0.63], r: [0.058, 0.02, 0.085], slot: 3, k: 0.003 }, // palais
    ...[-1, 1].flatMap((s) => [
      { t: 'ell', c: [s * 0.042, 0.922, -0.7], r: [0.052, 0.04, 0.056], slot: 1, k: 0.018 }, // babines
      { t: 'ell', c: [s * 0.135, 0.925, -0.47], r: [0.07, 0.1, 0.075], slot: 1, k: 0.045 }, // favoris
      { t: 'ell', c: [s * 0.075, 1.058, -0.655], r: [0.056, 0.02, 0.034], slot: 0, k: 0.02 }, // arcade
      { t: 'ell', c: [s * 0.125, 1.14, -0.43], r: [0.052, 0.058, 0.024], slot: 0, k: 0.025 },
    ]),
  ], { cell: 0.0125 });
  const n = g.attributes.normal, sl = g.attributes.slot;
  return teinter(g, 0xffffff, (x, y, z, i) => {
    const s = sl.getX(i), ax = Math.abs(x), l = 0.36 + 0.36 * n.getY(i) - 0.2 * n.getZ(i);
    if (s > 2.5) return [0.3 * l, 0.04 * l, 0.05 * l];
    if (s > 1.5) return [0.62 * l, 0.26 * l, 0.24 * l];
    const oeil = Math.hypot(ax - OEIL[0], (y - OEIL[1]) * 1.5) < 0.036 && z < -0.58;
    const front = y > 1.075 && z < -0.32 && Math.sin((y + ax * 0.75) * 118) > 0.25 && ax > 0.012;
    const joue = ax > 0.105 && y < 1.075 && Math.sin((y * 0.75 - z * 0.9) * 74 + ax * 20) > 0.42;
    const cou = z > -0.32 && Math.sin(z * 46 + ax * 9) > 0.35;
    if (oeil || front || joue || cou) return 0.01 + 0.025 * l;
    const clair = s > 0.5 || (Math.hypot(ax - 0.07, (y - 1.085) * 1.3) < 0.036 && z < -0.5) || (y < 0.9);
    return clair ? [0.92 * l, 0.86 * l, 0.74 * l] : [0.95 * l, 0.42 * l, 0.085 * l];
  });
}

// mâchoire du bas (langue, deux crocs) : pivote à l'arrière de la gueule
function machoire() {
  const g = sculpt([
    { t: 'ell', c: [0, -0.02, -0.15], r: [0.082, 0.03, 0.14], slot: 0, k: 0.03 },
    { t: 'ell', c: [0, 0.008, -0.13], r: [0.05, 0.016, 0.11], slot: 1, k: 0.004 },
    { t: 'ell', c: [0, -0.02, -0.02], r: [0.1, 0.05, 0.06], slot: 0, k: 0.04 },
  ], { cell: 0.013 });
  const n = g.attributes.normal, sl = g.attributes.slot;
  return teinter(g, 0xffffff, (x, y, z, i) => { const l = 0.5 + 0.35 * n.getY(i); return sl.getX(i) > 0.5 ? [0.75 * l, 0.2 * l, 0.22 * l] : [0.8 * l, 0.72 * l, 0.6 * l]; });
}
const croc = (x, y, z, h) => { const g = new THREE.ConeGeometry(0.0135, Math.abs(h), 7).toNonIndexed(); if (h < 0) g.rotateX(Math.PI); g.translate(x, y + h / 2, z); return teinter(g, 0xfff4dc, (a, b, c, i) => 0.75 + 0.2 * g.attributes.normal.getX(i)); };

function serpents(U) {
  // un corps le long de s (0 queue → 1 tête), plié dans le vertex shader
  const N = 46, M = 7, pos = [], cor = [], idx = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j < M; j++) {
    const s = i / N, a = (j / M) * 6.2832;
    let r = 0.052 * Math.min(1, s * 5) ** 0.7; if (s > 0.9) r = 0.052 + 0.03 * Math.sin((s - 0.9) * 31.4) * (s < 0.985 ? 1 : 0.4); if (i === N) r = 0.012;
    pos.push(Math.cos(a) * r * (s > 0.9 ? 1.25 : 1), Math.sin(a) * r * 0.8, 0); cor.push(s, Math.sin(a), a);
    if (i < N) { const p = i * M + j, q = i * M + (j + 1) % M; idx.push(p, q, p + M, q, q + M, p + M); }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aCorps', new THREE.Float32BufferAttribute(cor, 3)); g.setIndex(idx);
  const TEINTES = [[0.42, 0.5, 0.16], [0.52, 0.3, 0.12], [0.2, 0.34, 0.3], [0.5, 0.44, 0.24]], inst = [], tei = [];
  for (let k = 0; k < NS; k++) { inst.push(angle(k), (k * 0.61) % 1, 1.35 + ((k * 7) % 5) * 0.16, k * 1.7); tei.push(...TEINTES[k % 4]); }
  g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(inst), 4)); g.setAttribute('aTeinte', new THREE.InstancedBufferAttribute(new Float32Array(tei), 3));
  g.instanceCount = NS;
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `attribute vec3 aCorps, aTeinte; attribute vec4 aInst; uniform float uT, uSort; varying vec3 vC; varying float vL, vS, vR;
      void main() {
        float s = aCorps.x, L = aInst.z, t = uT * (0.8 + 0.3 * fract(aInst.w)) + aInst.w;
        // avancée depuis le tuyau (rayon ${SR.toFixed(1)}) jusqu'à ~1 m du milieu, puis ils tournent autour
        float av = clamp(uSort * 1.25 - aInst.y * 0.9, 0.0, 1.0); float tete = mix(${(SR + 0.1).toFixed(1)} + L * 0.0, 1.05 + 0.25 * aInst.y, smoothstep(0.0, 1.0, av));
        float r = tete + (1.0 - s) * L; float on = sin(s * 11.0 - t * 3.4) * 0.13 * smoothstep(1.0, 0.8, s) * step(0.001, av);
        float an = aInst.x + 0.14 * sin(t * 0.35) * av; vec2 d = vec2(cos(an), sin(an)), n = vec2(-d.y, d.x);
        float leve = smoothstep(0.8, 1.0, s) * smoothstep(0.75, 1.0, av); float haut = leve * (0.28 + 0.06 * sin(t * 2.1));
        r += leve * 0.12 * sin(t * 1.3);
        // le tuyau est à 60 cm du sol : le corps en descend
        float mur = smoothstep(${(SR - 0.7).toFixed(1)}, ${SR.toFixed(1)}, r);
        vec3 p = vec3(d.x * r + n.x * on, 0.05 + haut + mur * 0.55, d.y * r + n.y * on);
        p.xz += n * position.x; p.y += position.y; p.xz -= d * (leve * position.y);
        vL = 0.5 + 0.5 * aCorps.y; vS = s; vC = aTeinte; vR = r; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uLum; varying vec3 vC; varying float vL, vS, vR;
      void main() { if (vR > ${(SR + 0.05).toFixed(2)}) discard;
        float e = step(0.5, fract(vS * 17.0)) * 0.45 + 0.55; vec3 c = vC * mix(e, 1.35, step(vL, 0.2)); float oeil = step(0.955, vS) * step(vS, 0.972) * step(0.62, vL) * step(vL, 0.93);
        c = mix(c, vec3(1.6, 1.3, 0.3), oeil); gl_FragColor = vec4(c * (0.35 + 0.75 * vL) * uLum * (1.15 - 0.16 * vR), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false;
  return m;
}

export function batirFosse(ctx, { ox, y0 }) {
  const groupe = new THREE.Group(); groupe.name = 'coco-fosse'; groupe.visible = false;
  const U = { uT: { value: 0 }, uSort: { value: 0 }, uLum: { value: 1 } };
  const jet = [], garde = (x) => { jet.push(x); return x; };
  const maille = (g, mat, parent = groupe) => { const m = new THREE.Mesh(garde(g), garde(mat)); m.userData.noCull = m.userData.noTile = true; m.frustumCulled = false; parent.add(m); return m; };
  // briques du puits : de plus en plus sombres, et des étages qui défilent
  const briques = garde(toile(256, 256, (g) => {
    g.fillStyle = '#4c4038'; g.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 5; c++) { const n = ((r * 7 + c * 13) % 9) / 9; g.fillStyle = `hsl(${16 + n * 10}, ${22 + n * 10}%, ${34 + n * 13}%)`; g.fillRect(c * 64 - (r % 2) * 32 + 2, r * 32 + 2, 60, 28); }
  }));
  briques.wrapS = briques.wrapT = THREE.RepeatWrapping;
  const murs = [];
  const pan = (w, h, x, y, z, ry, f) => { const g = new THREE.PlaneGeometry(w, h, 1, 12); g.rotateY(ry); g.translate(x, y, z); const uv = g.attributes.uv, p = g.attributes.position; const a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { uv.setXY(i, uv.getX(i) * w / 1.3, p.getY(i) / 1.3); const k = f(p.getY(i), p.getX(i), p.getZ(i)); a.set([k, k * 0.94, k * 0.86], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); murs.push(g); };
  const HT = FOND_Y + SH, H2 = -HT, ym = HT / 2, puits = (y) => 0.16 + 0.95 * Math.exp(y / 4.2);
  pan(PX, H2, 0, ym, PZ / 2, Math.PI, puits); pan(PX, H2, 0, ym, -PZ / 2, 0, puits); pan(PZ, H2, PX / 2, ym, 0, -Math.PI / 2, puits); pan(PZ, H2, -PX / 2, ym, 0, Math.PI / 2, puits);
  const bas = (y) => 0.34 + 0.2 * (1 - (y - FOND_Y) / SH), my = FOND_Y + SH / 2, D = 1.05; // demi-porte
  pan(SR * 2, SH, 0, my, -SR, 0, bas); pan(SR * 2, SH, SR, my, 0, -Math.PI / 2, bas); pan(SR * 2, SH, -SR, my, 0, Math.PI / 2, bas);
  pan(SR - D, SH, -(SR + D) / 2, my, SR, Math.PI, bas); pan(SR - D, SH, (SR + D) / 2, my, SR, Math.PI, bas); pan(D * 2, SH - 2.4, 0, FOND_Y + 2.4 + (SH - 2.4) / 2, SR, Math.PI, bas);
  maille(mergeGeometries(murs), new THREE.MeshBasicMaterial({ map: briques, vertexColors: true, fog: false }));
  // sol, plafond percé, couloir noir derrière la porte, tuyaux
  const sol = new THREE.PlaneGeometry(SR * 2, SR * 2, 14, 14).rotateX(-Math.PI / 2).translate(0, FOND_Y, 0);
  teinter(sol, 0x5b4a3a, (x, y, z) => 0.2 + 0.95 * Math.exp(-(x * x + z * z) / 3.2) + 0.05 * Math.sin(x * 9) * Math.sin(z * 7));
  const pl = [[-SR, -PX / 2, -SR, SR], [PX / 2, SR, -SR, SR], [-PX / 2, PX / 2, -SR, -PZ / 2], [-PX / 2, PX / 2, PZ / 2, SR]].map(([a, b, c, d]) => boite(a, b, HT, HT + 0.1, c, d, 0x2a231e, 0.8));
  const noir = [boite(-D, D, FOND_Y - 0.02, FOND_Y, SR + 0.03, SR + 4, 0x2a211a, 0.8), boite(-D - 0.1, -D, FOND_Y, FOND_Y + 2.4, SR + 0.03, SR + 4, 0x1c1613, 0.6), boite(D, D + 0.1, FOND_Y, FOND_Y + 2.4, SR + 0.03, SR + 4, 0x1c1613, 0.6), boite(-D, D, FOND_Y + 2.4, FOND_Y + 2.5, SR + 0.03, SR + 4, 0x1c1613, 0.4), boite(-D, D, FOND_Y, FOND_Y + 2.4, SR + 4, SR + 4.1, 0x000000)];
  const tuy = [];
  for (let k = 0; k < NS; k++) { const an = angle(k), e = Math.max(Math.abs(Math.cos(an)), Math.abs(Math.sin(an))); const r = SR / e - 0.03; const g = new THREE.TorusGeometry(0.2, 0.05, 8, 18).toNonIndexed(); g.rotateY(Math.PI / 2 - an); g.translate(Math.cos(an) * r, FOND_Y + 0.62, Math.sin(an) * r); tuy.push(teinter(g, 0x6d7a78, (x, y) => 0.4 + (y - FOND_Y) * 0.35)); const d = new THREE.CircleGeometry(0.2, 18).toNonIndexed(); d.rotateY(-Math.PI / 2 - an); d.translate(Math.cos(an) * r, FOND_Y + 0.62, Math.sin(an) * r); tuy.push(teinter(d, 0x000000, () => 0)); }
  const net = (g) => { for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'color') g.deleteAttribute(n); return g.index ? g.toNonIndexed() : g; };
  maille(mergeGeometries([sol, ...pl, ...noir, ...tuy].map(net)), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  // panneaux qu'on lit en tombant
  const pancartes = [['NIVEAU −8', 'archives des lundis', -3.6], ['NIVEAU −12', 'objets trouvés, jamais réclamés', -7], ['NIVEAU −19', 'ancien mardi', -10.6]];
  pancartes.forEach(([a, b, y], i) => {
    const t = garde(toile(512, 200, (g) => { g.fillStyle = '#e9e2c8'; g.fillRect(0, 0, 512, 200); g.strokeStyle = '#2a2a2a'; g.lineWidth = 8; g.strokeRect(8, 8, 496, 184); g.fillStyle = '#202020'; g.textAlign = 'center'; ecrire(g, a, 256, 96, 440, 70); ecrire(g, b, 256, 156, 440, 38, '600'); }));
    const g = new THREE.PlaneGeometry(1.5, 0.59); g.rotateY(Math.PI); g.translate(i % 2 ? 0.25 : -0.2, y, PZ / 2 - 0.02);
    maille(g, new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color().setScalar(0.95 - i * 0.2), fog: false }));
  });
  // la lumière du jour qui tombe du trou
  const cone = garde(toile(4, 64, (g) => { const d = g.createLinearGradient(0, 0, 0, 64); d.addColorStop(0, 'rgba(210,225,255,0.5)'); d.addColorStop(1, 'rgba(210,225,255,0)'); g.fillStyle = d; g.fillRect(0, 0, 4, 64); }));
  const rai = maille(new THREE.CylinderGeometry(0.75, 1.7, SH, 24, 1, true).translate(0, FOND_Y + SH / 2, 0), new THREE.MeshBasicMaterial({ map: cone, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.3, fog: false }));
  // la porte : tôle rouillée, gonds à gauche
  const porte = new THREE.Group(); porte.position.set(D, FOND_Y, SR + 0.02); groupe.add(porte);
  maille(new THREE.PlaneGeometry(D * 2, 2.4).rotateY(Math.PI).translate(-D, 1.2, 0), new THREE.MeshBasicMaterial({ color: 0x9a9a9a, fog: false, map: garde(toile(256, 292, (g) => { g.fillStyle = '#5a4a3c'; g.fillRect(0, 0, 256, 292); for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${150 + (i % 4) * 12},${70 + (i % 3) * 14},30,0.13)`; g.fillRect((i * 53) % 256, (i * 97) % 292, 6 + (i * 7) % 34, 4 + (i * 11) % 46); } g.strokeStyle = '#2c241e'; g.lineWidth = 12; g.strokeRect(6, 6, 244, 280); g.fillStyle = '#e8dfc4'; g.fillRect(48, 70, 160, 62); g.fillStyle = '#9a1f17'; g.textAlign = 'center'; ecrire(g, 'RAYURES', 128, 100, 140, 30); ecrire(g, '(ne pas ouvrir)', 128, 122, 140, 18, '600'); })) }), porte);
  // le tigre, dans le noir, puis sur le seuil
  const fauve = new THREE.Group(); fauve.scale.setScalar(1.45); groupe.add(fauve);
  const matF = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), uPas = { value: 0 }, uAmp = { value: 0 }, uPatte = { value: 0 };
  matF.onBeforeCompile = (sh) => { // les pattes marchent, l'avant droite griffe, la queue balaie
    Object.assign(sh.uniforms, { uPas, uAmp, uPatte });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uPas, uAmp, uPatte;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float bas = clamp((0.72 - transformed.y) / 0.66, 0.0, 1.0) * smoothstep(0.0, 0.03, abs(transformed.x)) * step(transformed.z, 1.25);
        float arr = step(0.55, transformed.z), ph = uPas + (transformed.x > 0.0 ? 0.0 : 3.1416) + arr * 1.9;
        transformed.z += sin(ph) * 0.17 * uAmp * bas; transformed.y += max(0.0, cos(ph)) * 0.09 * uAmp * bas;
        float pg = bas * (1.0 - arr) * step(0.0, transformed.x) * step(transformed.z, 0.3) * uPatte; transformed.z -= pg * 0.42; transformed.y += pg * 0.62; transformed.x -= pg * 0.16;
        float q = smoothstep(1.2, 1.75, transformed.z); transformed.x += q * 0.22 * sin(uPas * 0.7); }`);
  };
  maille(tigre(), matF, fauve); maille(teteTigre(), matF, fauve);
  const matG = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), gueule = new THREE.Group(); gueule.position.set(0, 0.885, -0.5); gueule.scale.set(0.74, 0.9, 0.82); fauve.add(gueule);
  maille(machoire(), matG, gueule); maille(mergeGeometries([croc(-0.05, 0, -0.245, 0.05), croc(0.05, 0, -0.245, 0.05)]), matG, gueule);
  maille(mergeGeometries([croc(-0.036, 0.9, -0.725, -0.07), croc(0.036, 0.9, -0.725, -0.07)]), matG, fauve);
  // le premier essai du Stagiaire : TOUTE la corde, d'un coup
  const tas = maille(mergeGeometries([0, 1, 2, 3].map((k) => teinter(new THREE.TorusGeometry(0.24 - k * 0.025, 0.034, 7, 26).rotateX(Math.PI / 2).translate(0.03 * Math.sin(k * 2.2), 0.035 + k * 0.055, 0.03 * Math.cos(k * 2.2)).toNonIndexed(), 0xd2b071, (x, y, z) => 0.7 + 0.25 * Math.sin(Math.atan2(z, x) * 13)))), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  const yeux = maille(mergeGeometries([-1, 1].flatMap((s) => [
    teinter(new THREE.SphereGeometry(0.0215, 14, 10).scale(1.2, 0.8, 0.7).rotateZ(s * 0.28).translate(s * OEIL[0], OEIL[1], OEIL[2]).toNonIndexed(), 0xc9f03c, () => 1),
    teinter(new THREE.SphereGeometry(0.009, 10, 8).scale(0.6, 1.5, 0.5).translate(s * (OEIL[0] - 0.004), OEIL[1], OEIL[2] - 0.0135).toNonIndexed(), 0x000000, () => 0),
  ])), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), fauve);
  const snk = serpents(U); snk.position.y = FOND_Y; snk.userData.noCull = snk.userData.noTile = true; groupe.add(snk); jet.push(snk.geometry, snk.material);
  // la corde
  const corde = new THREE.Group(); groupe.add(corde);
  maille(new THREE.PlaneGeometry(D * 2, 2.4).translate(-D, 1.2, 0), new THREE.MeshBasicMaterial({ color: 0x2b1f17, fog: false }), porte);
  { const g = new THREE.CylinderGeometry(0.03, 0.03, -FOND_Y + 2, 7, 40, true); const p = g.attributes.position; g.translate(0, 0, 0); maille(teinter(g.toNonIndexed(), 0xd2b071, (x, y, z) => 0.65 + 0.35 * Math.sin(y * 26 + Math.atan2(z, x) * 2)), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), corde).position.y = (-FOND_Y + 2) / 2; void p;
    maille(teinter(new THREE.SphereGeometry(0.1, 12, 9).toNonIndexed(), 0xd2b071, (x, y) => 0.75 + y * 3), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), corde); }
  ctx.scene.add(groupe);

  return {
    groupe,
    placer(c) { groupe.position.set(ox + c.v, y0, c.u); groupe.visible = true; },
    cacher() { groupe.visible = false; },
    // age : secondes depuis la chute ; tCorde : secondes depuis la corde (null)
    maj(t, age, tCorde, tangage = 0, rate = false) {
      rai.material.opacity = 0.3 * (1 - lisse((tangage - 0.35) / 0.4)); // (vu d'en dessous, le cône ferait un disque)
      const a = age - CHUTE_S;
      U.uT.value = t; U.uSort.value = lisse(a / 2.6);
      porte.rotation.y = -1.6 * lisse((a - 0.5) / 1.7);
      // il sort (1,6 → 3,9 s), puis attaque à chaque morsure ; la corde partie, il saute dans le vide
      const v = lisse((a - 1.5) / 2.4), ms = age * 1000;
      let coup = 0, patte = 0; MORSURES.forEach((m, i) => { const q = (ms - m) / 1000, k = q > -0.32 && q < 0.45 ? (q < 0 ? lisse((q + 0.32) / 0.32) : 1 - lisse(q / 0.45)) : 0; coup = Math.max(coup, k); if (i % 2) patte = Math.max(patte, k); });
      if (tCorde != null) coup = tCorde > 0.7 && tCorde < 1.5 ? Math.sin((tCorde - 0.7) / 0.8 * Math.PI) * 1.5 : 0;
      fauve.visible = a > 0.5;
      fauve.position.set(0.12 * Math.sin(t * 1.4) * v, FOND_Y + 0.02 * Math.sin(t * 3.1) + (tCorde != null ? 0.3 : 0.05) * coup, SR + 2.7 - (SR + 0.55) * v - 0.5 * coup);
      fauve.rotation.set((tCorde != null ? 0.35 : ms < MORSURES[0] + 450 ? 0.02 : -0.42) * coup, 0.05 * Math.sin(t * 1.1) * v, 0);
      const marche = v > 0.01 && v < 0.99 ? 1 : 0; uAmp.value += (marche - uAmp.value) * 0.12; uPas.value = (SR + 0.55) * v * 3.1 + t * 0.6; uPatte.value = patte;
      gueule.rotation.x = -(0.1 + 0.16 * v + 0.5 * coup);
      matF.color.setScalar(0.04 + 0.95 * v * v); matG.color.copy(matF.color); yeux.visible = a > 0.7 && (t * 0.37) % 1 > 0.035;
      // la corde du Stagiaire, premier essai : elle arrive entière
      const q = (age - 5.7) / 0.5; tas.visible = rate && q > 0; tas.position.set(0.62, FOND_Y + 7 * (1 - Math.min(1, q) ** 2), 1.15);
      corde.visible = tCorde != null; if (tCorde != null) corde.position.y = FOND_Y + 1.1 + (1 - Math.min(1, tCorde / 0.55)) * -FOND_Y;
    },
    detruire() { groupe.removeFromParent(); for (const j of jet) j.dispose?.(); },
  };
}
