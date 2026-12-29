// Ce qui vit dans le fort (24/12/2026) : portes, plateau, cabine, antenne, hologramme, mur-écran, cuve,
// balises de la piste, sons. Rien que du rendu : l'état vient de index.js.
import * as THREE from 'three';
import { Coque, matiereFort, M, teinte, TOUR } from './bati.js';
import { T, CHAUD, NEUTRE } from './outils.js';
import { AX, CZ, YB, YR, RADOME, SALLES, BOUCHE } from './plan.js';
import { getAudioGraph } from '../../audio.js';

const LAMPE = [{ x: 0, y: 7, z: 5, c: NEUTRE, i: 40, libre: true }, { x: 0, y: 7, z: -5, c: NEUTRE, i: 40, libre: true }];

/** porte à deux vantaux (ou grille qui monte). rend { g, poser(k) } : k = 0 fermée … 1 ouverte */
export function creerPorte(d, E) {
  const g = new THREE.Group(); g.position.set(d.x, d.y, d.z); if (d.axe === 'x') g.rotation.y = Math.PI / 2; g.updateMatrixWorld(true);
  const mat = matiereFort({ mur: [0.14, 0.14, 0.14] }), l = d.l / 2, h = d.h, vantaux = [];
  const ajoute = (C, nom) => { const m = C.fin(mat, `fort-porte-${nom}`); m.matrixAutoUpdate = true; g.add(m); return m; };
  const nouvelle = () => new Coque({ lampes: LAMPE, amb: [0.16, 0.16, 0.17] });
  if (d.genre === 'grille') {
    const C = nouvelle(); for (let a = -l + 0.1; a <= l; a += 0.32) C.tube([a, 0, 0], [a, h, 0], 0.03, M.tole, T.jaune, 6); for (let y = 0.15; y < h; y += 1.1) C.pave(-l, l, y, y + 0.1, -0.05, 0.05, M.tole, T.sombre, { sans: '' });
    const m = ajoute(C, 'grille'); return { g, mat, poser: (k) => { m.position.y = k * (h + 0.1); m.visible = k < 0.97; } };
  }
  for (const s of [-1, 1]) {
    const C = nouvelle(), ep = d.genre === 'vitree' ? 0.06 : d.genre === 'roche' ? 0.7 : 0.34, a0 = s < 0 ? -l : 0, a1 = s < 0 ? 0 : l;
    if (d.genre === 'vitree') { for (const [p, q, u, v] of [[a0, a1, 0, 0.12], [a0, a1, h - 0.12, h], [a0, a0 + 0.1, 0, h], [a1 - 0.1, a1, 0, h], [a0, a1, 1.0, 1.08]]) C.pave(p, q, u, v, -ep / 2, ep / 2, M.tole, T.acier, { sans: '' }); }
    else {
      const c = d.genre === 'roche' ? T.sombre : 0x6b7379; C.pave(a0, a1, 0, h, -ep / 2, ep / 2, M.tole, c, { sans: '', pas: 1.6 });
      for (const f of [-1, 1]) { const z = f * (ep / 2 + 0.05); for (let y = 0.7; y < h - 0.4; y += 1.5) C.pave(a0 + 0.25, a1 - 0.25, y, y + 0.16, Math.min(z, f * ep / 2), Math.max(z, f * ep / 2), M.tole, 0x565e64, { sans: '' });
        const n = Math.round(l / 0.45); for (let i = 0; i < n; i++) { const w = l / n, x = a0 + i * w, o = [f > 0 ? x : x + w, 0.12, z * 1.02], u = [f > 0 ? w : -w, 0, 0]; C.plan(o, u, [0, 0.42, 0], M.uni, i % 2 ? T.jaune : T.noir, { pas: 1e9 }); }
        C.plan([f > 0 ? (s < 0 ? -0.09 : 0.03) : (s < 0 ? -0.03 : 0.09), 0.6, z * 1.03], [f > 0 ? 0.06 : -0.06, 0, 0], [0, h - 1.2, 0], M.lueur, [1.2, 0.5, 0.1], { pas: 1e9 }); }
    }
    vantaux.push([ajoute(C, `vantail${s}`), s]);
    if (d.genre === 'vitree') { const v = new THREE.Mesh(new THREE.PlaneGeometry(l - 0.2, h - 0.24), new THREE.MeshBasicMaterial({ color: 0x9fd0d8, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, fog: false })); v.position.set((a0 + a1) / 2, h / 2, 0); vantaux.at(-1)[0].add(v); v.userData.noShadow = true; }
  }
  void E;
  return { g, mat, poser: (k) => { for (const [m, s] of vantaux) m.position.x = s * k * (l + 0.02); g.visible = k < 0.995 || d.genre === 'vitree'; } };
}

/** cabine de l'ascenseur de verre (repère : centre du plancher) */
export function creerCabine() {
  const g = new THREE.Group(), C = new Coque({ lampes: [{ x: 0, y: 3, z: 0, c: NEUTRE, i: 8 }], amb: [0.2, 0.21, 0.22] });
  C.tour(0, 0, [[2.55, 0], [1.2, 0], [0, 0]], M.cire, 0x55606a, { seg: 40 }); C.tour(0, 0, [[2.55, -0.3], [2.55, 0]], M.tole, T.acier, { seg: 40 }); C.tour(0, 0, [[0, -0.3], [2.55, -0.3]], M.tole, T.sombre, { seg: 40 });
  C.tour(0, 0, [[2.2, 0.012], [2.1, 0.012]], M.lueur, [0.3, 1.3, 1.6], { seg: 40 });
  C.tour(0, 0, [[0, 3.25], [2.5, 3.25]], M.tole, T.clair, { seg: 40 }); C.tour(0, 0, [[2.5, 3.2], [2.5, 3.5], [0, 3.6]], M.tole, T.acier, { seg: 40 }); C.tour(0, 0, [[1.5, 3.24], [1.9, 3.24]], M.lueur, NEUTRE.map((v) => v * 3), { seg: 40 });
  for (let i = 0; i < 8; i++) { if (i === 0 || i === 4) continue; const a = (i / 8) * 6.283; C.tube([Math.cos(a) * 2.45, 0, Math.sin(a) * 2.45], [Math.cos(a) * 2.45, 3.25, Math.sin(a) * 2.45], 0.03, M.tole, T.acier, 5); }
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const a = s * (0.55 + i * 0.225), b = a + s * 0.225; C.tube([Math.cos(a) * 2.38, 1.05, Math.sin(a) * 2.38], [Math.cos(b) * 2.38, 1.05, Math.sin(b) * 2.38], 0.03, M.tole, T.bois, 6); }
  C.pave(-0.3, 0.3, 0, 1.05, 1.95, 2.2, M.tole, T.orange, { sans: 'B' }); C.geo(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 14).translate(0, 1.07, 2.07), M.lueur, [0.2, 1.7, 0.7]);
  const m = C.fin(matiereFort({ mur: [0.15, 0.16, 0.17] }), 'fort-cabine'); m.matrixAutoUpdate = true; g.add(m);
  const v = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 3.2, 40, 1, true, 0.42, Math.PI * 2 - 0.84), new THREE.MeshBasicMaterial({ color: 0xa8dbe4, transparent: true, opacity: 0.10, side: THREE.DoubleSide, depthWrite: false, fog: false })); v.position.y = 1.65; v.rotation.y = 0; v.userData.noShadow = true; g.add(v);
  return g;
}
/** cage de l'ascenseur, à travers la montagne */
export function creerCage(mat) {
  const L = []; for (let y = YB + 26; y < YR - 3; y += 7) L.push({ x: AX, y, z: CZ, c: CHAUD, i: 12, libre: true });
  const C = new Coque({ lampes: L, amb: [0.05, 0.05, 0.055] }), pr = []; for (let y = YB + 22; y <= YR; y += 2) pr.push([3.05, Math.min(y, YR)]); const e = C.eclat; C.eclat = function (p, n) { this.lampes = L.filter((l) => Math.abs(l.y - p[1]) < 14); return e.call(this, p, n); };
  C.tour(AX, CZ, pr, M.roche, T.roche, { seg: 36, dedans: true, a0: 0.785, a1: 0.785 + Math.PI * 2 }); for (const l of L) C.tour(AX, CZ, [[2.95, l.y - 0.07], [2.95, l.y + 0.07]], M.lueur, CHAUD.map((v) => v * 2.6), { seg: 36, dedans: true });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.785; C.tube([AX + Math.cos(a) * 2.92, YB + 21, CZ + Math.sin(a) * 2.92], [AX + Math.cos(a) * 2.92, YR, CZ + Math.sin(a) * 2.92], 0.07, M.tole, T.acier, 6); }
  return C.fin(mat, 'fort-cage');
}

/** antenne de la boule : parabole ajourée sur son berceau, 6 tours par minute */
export function creerAntenne() {
  const g = new THREE.Group(), fixe = new THREE.Group(), tour = new THREE.Group(); g.position.set(RADOME.x, YR, RADOME.z); fixe.position.y = 5.9; g.add(fixe); fixe.add(tour);
  const C = new Coque({ lampes: [{ x: 4, y: 7, z: -7, c: [0.95, 1, 1], i: 60, libre: true }, { x: -4, y: 8, z: 7, c: [0.95, 1, 1], i: 40, libre: true }], amb: [0.34, 0.36, 0.38] });
  const R = 7.2, F = 5.4; // (creux vers −z)
  const q = (r, a) => [Math.cos(a) * r, 2.6 + Math.sin(a) * r * 0.72, -2.6 + (R * R - r * r) / (4 * F)];
  const N = 40; for (let i = 0; i < N; i++) { const a = (i / N) * 6.283, b = ((i + 1) / N) * 6.283; for (let k = 0; k < 7; k++) { const r0 = (k / 7) * R, r1 = ((k + 1) / 7) * R; for (const s of [1, -1]) { const V = [q(r0, a), q(r1, a), q(r1, b), q(r0, b)].map((p) => C.v(p, [-p[0] / 9 * s, -(p[1] - 2.6) / 9 * s, -0.9 * s], [p[0], p[1]], M.grille, teinte(0xdfe4e2))); if (s > 0) C.idx.push(V[0], V[2], V[1], V[0], V[3], V[2]); else C.idx.push(V[0], V[1], V[2], V[0], V[2], V[3]); } } C.tube(q(R, a), q(R, b), 0.07, M.tole, 0xc9cfcd, 5); if (i % 4 === 0) for (let k = 0; k < 7; k++) { const p = q((k / 7) * R, a), z = q(((k + 1) / 7) * R, a); C.tube([p[0], p[1], p[2] + 0.12], [z[0], z[1], z[2] + 0.12], 0.05, M.tole, T.acier, 5); } }
  // cornet au foyer, bras, contrepoids, berceau
  const foyer = [0, 2.6, -5.6]; for (const a of [0.6, 2.54, 4.71]) C.tube(q(R * 0.96, a), foyer, 0.055, M.tole, T.acier, 5); C.pave(-0.28, 0.28, 2.32, 2.88, -5.9, -5.3, M.tole, T.orange, { sans: '' });
  C.tour(0, 0, [[1.3, 0], [1.3, 0.5], [0.9, 0.7]], M.tole, 0xb9c0bf, { seg: 24 }); for (const s of [-1, 1]) { C.tube([s * 0.9, 0.5, 0.3], [s * 1.3, 2.6, 0.4], 0.16, M.tole, 0xb9c0bf, 8); C.tube([s * 0.9, 0.5, 1.2], [s * 1.3, 2.6, 0.5], 0.10, M.tole, 0xb9c0bf, 8); } C.tube([-1.5, 2.6, 0.4], [1.5, 2.6, 0.4], 0.2, M.tole, T.acier, 10); C.pave(-0.8, 0.8, 2.0, 3.1, 0.9, 1.9, M.tole, T.bleu, { sans: '', pas: 0.8 }); C.tube([0, 2.6, -1.0], [0, 2.6, 1.2], 0.25, M.tole, T.acier, 10);
  const m = C.fin(matiereFort({ mur: [0.4, 0.42, 0.44] }), 'fort-antenne'); m.matrixAutoUpdate = true; tour.add(m);
  return { g, tour, fixe };
}

/** hologramme : le relief des Monts d'Or en points et courbes de niveau, au-dessus du socle */
export function creerHologramme(H, half) {
  const N = 150, P = new Float32Array(N * N * 3), I = [], L = half * 0.92; let mn = 1e9, mx = -1e9;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = -L + (2 * L * i) / (N - 1), z = -L + (2 * L * j) / (N - 1), h = H(x, z); mn = Math.min(mn, h); mx = Math.max(mx, h); P.set([x / L, h, z / L], (j * N + i) * 3); }
  for (let j = 0; j + 1 < N; j++) for (let i = 0; i + 1 < N; i++) { const a = j * N + i; I.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I);
  const U = { uT: { value: 0 }, uMn: { value: mn }, uE: { value: 2.2 * 2.4 / (2 * L) }, uFort: { value: new THREE.Vector2(AX / L, CZ / L) }, uAl: { value: 0 }, uR: { value: 2.2 } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'uniform float uMn, uE, uR; varying vec3 vP; void main() { vP = vec3(position.x, position.y, position.z); vec3 p = vec3(position.x * uR, (position.y - uMn) * uE, position.z * uR); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: `uniform float uT, uAl; uniform vec2 uFort; varying vec3 vP; void main() { float r = max(abs(vP.x), abs(vP.z)), rr = length(vP.xz); if (rr > 1.0) discard;
      float f = vP.y / 25.0, w = fwidth(f), c = 1.0 - smoothstep(0.0, w * 1.3, abs(fract(f - 0.5) - 0.5)); float f2 = vP.y / 100.0, w2 = fwidth(f2), c2 = 1.0 - smoothstep(0.0, w2 * 1.8, abs(fract(f2 - 0.5) - 0.5));
      float a = atan(vP.z - uFort.y, vP.x - uFort.x), b = fract((a - uT * 0.63) / 6.2832), ba = pow(b, 7.0); vec3 col = mix(vec3(0.05, 0.75, 0.62), vec3(0.95, 0.75, 0.30), smoothstep(380.0, 600.0, vP.y));
      col = mix(col, vec3(1.0, 0.12, 0.06), uAl); float d = length(vP.xz - uFort), o = 1.0 - smoothstep(0.0, 0.012, abs(d - fract(uT * 0.35) * 0.30)); float e = 0.10 + 0.55 * c + 0.9 * c2 + 0.55 * ba + o * (1.0 - fract(uT * 0.35)) * 1.2; e *= smoothstep(1.0, 0.93, rr) * (0.92 + 0.08 * sin(uT * 37.0)); gl_FragColor = vec4(col * e * 0.72, 1.0); }` }));
  m.position.set(AX, SALLES.commande.bas + 1.0, -316); m.frustumCulled = false; m.name = 'fort-hologramme'; m.userData.noShadow = true; m.renderOrder = 3;
  const pic = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.4, 8, 1, true).rotateX(Math.PI).translate(AX / L * 2.2, (H(AX, CZ) - mn) * U.uE.value + 0.24, CZ / L * 2.2), new THREE.MeshBasicMaterial({ color: 0xffb050, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.add(pic);
  return { m, U };
}

/** mur-écran du commandement : carte ombrée des Monts d'Or, balayage, échos, bandeau d'état */
export function creerMurEcran(H, half) {
  const W = 1024, HH = 384, c = document.createElement('canvas'); c.width = W; c.height = HH; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  const fond = document.createElement('canvas'); fond.width = 384; fond.height = 384; const L = half * 0.9;
  { const f = fond.getContext('2d'), im = f.createImageData(384, 384), pas = (2 * L) / 384; for (let j = 0; j < 384; j++) for (let i = 0; i < 384; i++) { const x = -L + i * pas, z = -L + j * pas, h = H(x, z), k = Math.max(0, Math.min(1, 0.55 + (H(x - pas, z - pas) - H(x + pas, z + pas)) / 34)), b = Math.abs((h / 50) % 1 - 0.5) > 0.44 ? 40 : 0, o = (j * 384 + i) * 4; im.data[o] = 6 + k * 34 + b * 0.4; im.data[o + 1] = 30 + k * 84 + b; im.data[o + 2] = 36 + k * 76 + b * 0.9; im.data[o + 3] = 255; } f.putImageData(im, 0, 0); }
  const S = SALLES.commande, mesh = new THREE.Mesh(new THREE.PlaneGeometry(32, 32 * HH / W), new THREE.MeshBasicMaterial({ map: t, fog: false, toneMapped: true })); mesh.position.set(AX, YB + 4.4, S.z0 + 0.6); mesh.name = 'fort-mur-ecran'; mesh.userData.noShadow = true; mesh.material.color.setScalar(1.5);
  let depuis = 1; const coco = new Image();
  const px = (x, z) => [320 + ((x + L) / (2 * L)) * 384, ((z + L) / (2 * L)) * 384];
  return { mesh, maj(dt, temps, d) { // d : { echos: [[x, z, nom, couleur]], titre, lignes, alerte }
    if ((depuis += dt) < 0.16) return; depuis = 0;
    const V = d.alerte ? '#ff5a3a' : '#46f0b0'; g.fillStyle = '#04141a'; g.fillRect(0, 0, W, HH); g.drawImage(fond, 320, 0); if (d.alerte) { g.fillStyle = `rgba(255,30,10,${0.12 + 0.1 * Math.sin(temps * 5)})`; g.fillRect(0, 0, W, HH); }
    const [fx, fy] = px(AX, CZ), a = temps * 0.63; const cg = g.createConicGradient?.(a, fx, fy); if (cg) { cg.addColorStop(0, 'rgba(0,0,0,0)'); cg.addColorStop(0.84, 'rgba(0,0,0,0)'); cg.addColorStop(1, d.alerte ? 'rgba(255,90,60,.5)' : 'rgba(70,240,176,.42)'); g.save(); g.beginPath(); g.rect(320, 0, 384, 384); g.clip(); g.fillStyle = cg; g.beginPath(); g.arc(fx, fy, 420, 0, 7); g.fill(); g.restore(); }
    g.strokeStyle = V; g.lineWidth = 1; g.globalAlpha = 0.5; for (const r of [60, 120, 180]) { g.beginPath(); g.arc(fx, fy, r, 0, 7); g.stroke(); } g.globalAlpha = 1; g.strokeRect(320.5, 0.5, 383, 383);
    g.fillStyle = '#ffb44a'; g.beginPath(); g.moveTo(fx, fy - 7); g.lineTo(fx + 6, fy + 5); g.lineTo(fx - 6, fy + 5); g.fill(); g.font = '700 12px ui-monospace, monospace'; g.fillText('FORT', fx + 9, fy + 4);
    for (const [x, z, nom, col] of d.echos) { const [ex, ey] = px(x, z); if (ex < 324 || ex > 700 || ey < 4 || ey > 380) continue; g.fillStyle = g.strokeStyle = col; if (!nom) { g.fillRect(ex - 1.5, ey - 1.5, 3, 3); continue; } g.fillRect(ex - 3, ey - 3, 6, 6); g.beginPath(); g.arc(ex, ey, 8 + 3 * Math.sin(temps * 6), 0, 7); g.stroke(); g.fillText(nom, ex + 13, ey + 4); }
    g.fillStyle = V; g.font = '800 27px system-ui, sans-serif'; g.fillText(d.titre, 18, 40, 290); g.fillRect(18, 52, 284, 2); g.font = '600 16px ui-monospace, monospace'; d.lignes.slice(0, 13).forEach((l, i) => { g.fillStyle = l.startsWith('!') ? '#ffb44a' : '#a8e8ff'; g.fillText(l.replace(/^!/, ''), 18, 82 + i * 23, 290); });
    g.fillStyle = V; g.font = '800 20px system-ui, sans-serif'; g.fillText('FORT DES GONES', 722, 38); g.font = '700 42px ui-monospace, monospace'; const n = new Date(Date.now()); g.fillText(n.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), 722, 92); g.fillRect(722, 108, 284, 2);
    g.font = '600 15px ui-monospace, monospace'; (d.salles ?? []).slice(0, 11).forEach(([s, e], i) => { const y = 134 + i * 22; g.fillStyle = e ? '#46f0b0' : '#ff7a50'; g.fillRect(722, y - 10, 10, 10); g.fillStyle = '#a8e8ff'; g.fillText(s, 742, y, 260); }); 
    if (d.image) { // Coco, sur tous les écrans du fort (acte II) : l'image tremble comme un signal mal reçu
      if (!coco.src) coco.src = '/coco.png'; g.fillStyle = 'rgba(4,20,26,.82)'; g.fillRect(320, 0, 384, 384);
      if (coco.naturalWidth) for (let y = 0; y < 24; y++) { const dx = Math.random() < 0.12 ? (Math.random() - 0.5) * 60 : Math.sin(temps * 3 + y) * 1.5; g.drawImage(coco, 0, (y * coco.height) / 24, coco.width, coco.height / 24, 336 + dx, 16 + y * 14.7, 352, 14.9); }
      g.font = '700 19px ui-monospace, monospace'; g.fillStyle = '#ffd9a0'; g.fillText('coco.png', 466, 376);
    }
    t.needsUpdate = true;
  } };
}

/** la cuve de la Souche 0 : liquide qui luit, bulles, et quelque chose qui respire */
export function creerCuve() {
  const U = { uT: { value: 0 }, uK: { value: 0 } }, g = new THREE.Group(); g.position.set(-146.5, YB + 0.62, -285.5);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 3.14, 36, 1, true), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.FrontSide,
    vertexShader: 'varying vec3 vP, vV; varying vec3 vN; void main() { vP = position; vN = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.0); vV = -m.xyz; gl_Position = projectionMatrix * m; }',
    fragmentShader: `uniform float uT, uK; varying vec3 vP, vV, vN; float h(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() { float a = atan(vP.z, vP.x), f = max(0.0, dot(normalize(vN), normalize(vV))); vec2 q = vec2(a * 2.4, vP.y * 1.6);
        // la masse au centre, vue à travers le liquide : elle gonfle et retombe
        float x = sqrt(max(0.0, 1.0 - f * f)), s = 0.5 + 0.08 * sin(uT * 1.3) + 0.16 * uK, c = smoothstep(s, s - 0.3, length(vec2(x, (vP.y - 0.1 * sin(uT * 0.7)) * 0.62)) + 0.32 * (n(q * 1.7 + uT * 0.21) - 0.5));
        float b = 0.0; for (int k = 0; k < 3; k++) { vec2 p = vec2(a * (5.0 + float(k) * 2.0), vP.y * (2.2 + float(k)) - uT * (0.8 + 0.35 * float(k))); vec2 i = floor(p), u = fract(p) - 0.5; float r = 0.10 + 0.12 * h(i + float(k) * 9.0); b += step(0.72, h(i)) * (smoothstep(r, r - 0.05, length(u)) - 0.75 * smoothstep(r - 0.05, r - 0.1, length(u))); }
        vec3 col = mix(vec3(0.34, 0.85, 0.12), vec3(0.75, 1.0, 0.35), pow(1.0 - f, 2.0)) * (0.55 + 0.35 * n(q + vec2(0.0, uT * 0.3))); col = mix(col, vec3(0.05, 0.12, 0.03), c * 0.92); col += vec3(0.7, 1.0, 0.5) * b * 0.7; gl_FragColor = vec4(col, 0.90);\n#include <colorspace_fragment>\n }` }));
  m.position.y = 1.57; m.userData.noShadow = true; m.name = 'fort-cuve'; g.add(m);
  return { g, U };
}

/** balises de la piste : barrettes qui courent vers le jour ; pont roulant du hangar ; fumée de lumière au bout */
export function creerBalises() {
  const n = 46, geo = new THREE.BoxGeometry(0.35, 0.05, 1.5), U = { uT: { value: 0 }, uV: { value: 0.35 }, uAl: { value: 0 } }, m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'attribute float rang; varying float vR; void main() { vR = rang; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float uT, uV, uAl; varying float vR; void main() { float k = pow(1.0 - fract(vR / 11.0 - uT * uV), 6.0); vec3 c = mix(vec3(0.2, 0.95, 1.1), vec3(1.6, 0.25, 0.1), uAl); gl_FragColor = vec4(c * (0.16 + 2.2 * k), 1.0);\n#include <colorspace_fragment>\n}' }), n * 2), r = new Float32Array(n * 2), M4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) for (const s of [0, 1]) { const k = i * 2 + s; m.setMatrixAt(k, M4.makeTranslation(AX + (s ? 6.9 : -6.9), YB + 0.03, -128 + i * 5)); r[k] = i; }
  geo.setAttribute('rang', new THREE.InstancedBufferAttribute(r, 1)); m.frustumCulled = false; m.name = 'fort-balises'; Object.assign(m.userData, { noShadow: true, noCull: true, noTile: true });
  return { m, U };
}
export function creerPont() {
  const C = new Coque({ lampes: [{ x: 0, y: 6, z: 0, c: NEUTRE, i: 60, libre: true }, { x: 0, y: -10, z: 4, c: NEUTRE, i: 60, libre: true }], amb: [0.1, 0.1, 0.1] });
  for (const z of [-0.8, 0.8]) C.pave(-22.6, 22.6, 0.1, 0.9, z - 0.18, z + 0.18, M.tole, T.jaune, { sans: '', pas: 3 }); for (const s of [-1, 1]) C.pave(s * 22.6 - 0.4, s * 22.6 + 0.4, 0, 0.7, -1.6, 1.6, M.tole, T.sombre, { sans: '' });
  C.pave(5.2, 7, 0.9, 1.5, -1, 1, M.tole, T.sombre, { sans: '' }); C.tube([6.1, 0.9, 0], [6.1, -2.4, 0], 0.03, M.uni, T.noir, 5); C.pave(5.85, 6.35, -2.9, -2.4, -0.14, 0.14, M.tole, T.jaune, { sans: '' }); C.geo(new THREE.TorusGeometry(0.17, 0.05, 6, 14, 4.4).translate(6.1, -3.1, 0), M.tole, T.acier);
  const m = C.fin(matiereFort({}), 'fort-pont'); m.matrixAutoUpdate = true; m.position.set(AX, YB + 9.2, -178); return m;
}
/** gyrophares : lumière tournante, sprites additifs */
export function creerGyros(points) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3)); const U = { uT: { value: 0 }, uK: { value: 0 }, uE: { value: 700 } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'uniform float uT, uE; varying float vK; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vK = pow(0.5 + 0.5 * sin(uT * 7.0 + position.x), 4.0); gl_PointSize = clamp((1.2 + 2.6 * vK) * uE / -p.z, 2.0, 260.0); gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform float uK; varying float vK; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.13, 0.05) * (pow(max(0.0, 1.0 - d), 2.2) * (0.25 + vK)) * uK, 1.0);\n#include <colorspace_fragment>\n}' })); m.frustumCulled = false; m.name = 'fort-gyros'; Object.assign(m.userData, { noShadow: true, noCull: true, noTile: true });
  // les faisceaux : deux lames de lumière opposées par gyrophare, dans la même phase que la tache qui balaie les murs (bati.js)
  const P = [], C = [], B = []; for (const [x, y, z] of points) for (const s of [0, Math.PI]) for (const [a, k] of [[-0.2, 0], [0.2, 0]]) { P.push(x, y, z, x, y, z, x, y, z); C.push(s, 0, s + a, 1, s + k, 1); B.push(0, a < 0 ? 0 : 1, 1); }
  const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); f.setAttribute('aA', new THREE.Float32BufferAttribute(C, 2)); f.setAttribute('aB', new THREE.Float32BufferAttribute(B, 1));
  const F = new THREE.Mesh(f, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: `attribute vec2 aA; attribute float aB; uniform float uT; varying float vR, vB; void main() { float a = aA.x + uT * ${TOUR}; vR = aA.y; vB = aB; vec3 p = position + vec3(cos(a), -0.16, sin(a)) * 11.0 * aA.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`, fragmentShader: 'uniform float uK; varying float vR, vB; void main() { float b = vR > 0.001 ? clamp(vB / vR, 0.0, 1.0) : 1.0; gl_FragColor = vec4(vec3(1.0, 0.10, 0.04) * b * b * pow(1.0 - vR, 1.4) * 0.5 * smoothstep(0.5, 1.0, uK), 1.0);\n#include <colorspace_fragment>\n}' }));
  F.frustumCulled = false; F.name = 'fort-faisceaux'; F.renderOrder = 5; Object.assign(F.userData, { noShadow: true, noCull: true, noTile: true }); return { m, U, f: F };
}

// ---------- sons (synthèse) : ventilation du fort, moteurs, sas, corne d'alerte
export function creerSons() {
  let N = null;
  const init = () => { if (N) return N; const { ctx, master, bruit, bruitLong } = getAudioGraph(); if (!ctx || ctx.state !== 'running') return null;
    const boucle = (buf, type, f, q = 0.7, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(master); s.start(0, Math.random()); return { g: g.gain, f: b.frequency, r: s.playbackRate }; };
    const osc = (f, type = 'sine', coupe = 420) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; const b = ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = coupe; const g = ctx.createGain(); g.gain.value = 0; o.connect(b).connect(g).connect(master); o.start(); return { g: g.gain, o: o.frequency }; };
    N = { ctx, master, bruit, air: boucle(bruitLong, 'lowpass', 260), souffle: boucle(bruit, 'bandpass', 640, 0.5), ronfle: osc(50, 'triangle'), moteur: osc(74, 'sawtooth'), moteur2: osc(111, 'sawtooth'), corne: osc(420, 'square'), hurle: osc(620, 'sawtooth', 2100) }; return N; };
  const vers = (p, v, t = 0.25) => p.setTargetAtTime(v, N.ctx.currentTime, t);
  const coup = (f0, f1, d, vol, filtre = 900) => { if (!init()) return; const { ctx, master, bruit } = N, t = ctx.currentTime, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = bruit; s.loop = true; b.type = 'lowpass'; b.frequency.setValueAtTime(filtre, t); b.frequency.exponentialRampToValueAtTime(120, t + d); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(b).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + d); const o = ctx.createOscillator(), h = ctx.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d * 0.8); h.gain.setValueAtTime(vol * 0.8, t); h.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(h).connect(master); o.start(t); o.stop(t + d); };
  return {
    maj(dt, { dedans, vaste, moteur, alerte, rouge = 0, temps }) { if (!dedans && !N) return; if (!init()) return; vers(N.air.g, dedans ? 0.10 + 0.06 * vaste : 0, 0.6); vers(N.souffle.g, dedans ? 0.012 : 0, 0.6); vers(N.ronfle.g, dedans ? 0.016 : 0, 0.6); vers(N.moteur.g, moteur * 0.045, 0.2); vers(N.moteur2.g, moteur * 0.02, 0.2); vers(N.moteur.o, 52 + 26 * moteur, 0.5); vers(N.moteur2.o, 79 + 38 * moteur, 0.5); const k = (temps % 1.7) / 1.7; N.corne.o.value = 330 + 190 * (k < 0.5 ? k * 2 : 2 - k * 2); vers(N.corne.g, dedans ? alerte * 0.035 : alerte * 0.008, 0.08);
      const h = (temps % 2.4) / 2.4, m = h < 0.7 ? h / 0.7 : 1 - (h - 0.7) / 0.3; N.hurle.o.value = 430 + 430 * m * m * (3 - 2 * m); vers(N.hurle.g, rouge * (dedans ? 0.03 : 0.008), 0.12); }, // (l'alerte rouge : une sirène qui monte et retombe, en plus de la corne)
    porte(lourde, vol = 1) { if (lourde) { coup(70, 34, 0.9, 0.28 * vol, 1400); setTimeout(() => coup(58, 30, 0.5, 0.36 * vol, 700), 1500); } else coup(300, 180, 0.22, 0.05 * vol, 3200); },
    clac(vol = 1) { coup(95, 40, 0.35, 0.3 * vol, 1800); },
  };
}
void BOUCHE;
