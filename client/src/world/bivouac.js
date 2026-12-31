// LE BIVOUAC DU BLOC DEBOUT (24/12/2026, idée de Polo : « des choses à explorer en haut, et une plante
// spéciale qu'un hippie a plantée ») — sur le grand bloc de Couzon, dans sa petite forêt : hamac, feu de
// camp, guitare, fanions, carillon, une boîte à biscuits et son carnet, et LA FLEUR (inventée) qui
// chante la nuit. Son pétale servira à la mission de la forêt fantaisiste (`lyon_fleur_couzon`).
// Le personnage et son carnet sont une fiction ; l'histoire vraie du bloc est sur le panneau du pied.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ouvrirChoix } from '../ui/choix.js';
import { audio } from '../audio.js';
import { h2 } from './couzonRelief.js';

const PANNEAU = `Ce bloc de 30 mètres de haut faisait partie de la falaise.

Le 21 octobre 1993, il s’en est détaché et il est descendu d’une quinzaine de mètres, d’un seul tenant, en restant debout avec sa forêt sur la tête. Un bâtiment a été touché en contrebas. Personne n’a été blessé.

La carrière donnait la pierre jaune dont une bonne partie de Lyon est bâtie. Le relief que tu vois a été relevé au laser par l’IGN.

Dans le jeu, on a le droit de grimper. En vrai, la falaise est dangereuse : ne t’en approche pas.`;
const CARNET = `« Printemps 93. Personne ne monte ici. J’ai accroché le hamac entre les deux chênes et planté la graine que m’a donnée la vieille de la forêt aux champignons. Elle m’a dit : pas trop d’eau, beaucoup de musique.

Été. Elle a poussé. Elle est rose, puis bleue, ça dépend de ce que je joue. Elle n’aime pas le mi mineur.

21 octobre. Je faisais la sieste. Grand bruit, grand silence. Quand j’ai ouvert un œil, la falaise était plus haute qu’avant. Ou moi plus bas. Quinze mètres ! La guitare n’a même pas bougé.

Novembre. Je redescends, la vue n’est plus la même. Je laisse la fleur. Si tu lis ça, prends un pétale : la forêt te reconnaîtra. »

— Zéphyrin, dit « la Sieste »`;

const peint = (g, c, k = 0) => {
  if (g.index) g = g.toNonIndexed();
  g.deleteAttribute('uv');
  const n = g.attributes.position.count, a = new Float32Array(n * 3), q = new THREE.Color(c);
  for (let i = 0; i < n; i++) { const t = 1 - k * h2(Math.floor(i / 3), 7, n); a.set([q.r * t, q.g * t, q.b * t], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};

export function buildBivouac(ctx, H, { x: X, z: Z }) {
  const G = new THREE.Group(); G.name = 'bivouac'; ctx.scene.add(G);
  const parts = [], add = (g, c, k = 0.15) => { parts.push(peint(g, c, k)); };
  const sol = (x, z) => H(X + x, Z + z);
  // (les trois chênes eux-mêmes sont plantés par couzon.js)
  const poteau = (x, z, h, r) => { const y = sol(x, z); ctx.colliders.push({ minX: X + x - r, maxX: X + x + r, minZ: Z + z - r, maxZ: Z + z + r, minY: y - 1, maxY: y + h }); return y; };
  // hamac entre deux chênes
  const A = [-2.5, 1.6], B = [0.7, 2.7], yA = poteau(...A, 4.6, 0.16), yB = poteau(...B, 4.4, 0.15), hA = yA + 1.55, hB = yB + 1.5;
  {
    const n = 18, m = 6, g = new THREE.PlaneGeometry(1, 1, n, m), p = g.attributes.position, c = new Float32Array(p.count * 3), dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz);
    const RAIES = [0xc8452f, 0xe8b23a, 0x2f8f83, 0xe9dcc0, 0x7a3f8a, 0xe8b23a].map((v) => new THREE.Color(v));
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5, v = p.getY(i), creux = Math.sin(u * Math.PI), larg = 0.25 + 1.05 * creux;
      p.setXYZ(i, X + A[0] + dx * (0.08 + 0.84 * u) - (dz / l) * v * larg, hA + (hB - hA) * u - 0.95 * creux + Math.abs(v) ** 2 * 1.5 * creux, Z + A[1] + dz * (0.08 + 0.84 * u) + (dx / l) * v * larg);
      const q = RAIES[Math.floor(u * 17.99) % 6]; c.set([q.r, q.g, q.b], i * 3);
    }
    let h = g.toNonIndexed(); h.deleteAttribute('uv'); h.deleteAttribute('normal');
    const cn = new THREE.BufferAttribute(c, 3), col = new Float32Array(h.attributes.position.count * 3), ix = g.index.array;
    for (let i = 0; i < ix.length; i++) { const k = ix[i - (i % 3)]; col.set([cn.getX(k), cn.getY(k), cn.getZ(k)], i * 3); }
    h.setAttribute('color', new THREE.BufferAttribute(col, 3)); h.computeVertexNormals();
    parts.push(h);
    for (const [P, h0, u] of [[A, hA, 0.08], [B, hB, 0.92]]) add(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(X + P[0], h0 + 0.12, Z + P[1]), new THREE.Vector3(X + A[0] + dx * u, hA + (hB - hA) * u, Z + A[1] + dz * u)), 1, 0.02, 4), 0xd8caa6);
  }
  // fanions d'un arbre à l'autre, carillon de cailloux
  const C = [1.9, -1.9], yC = poteau(...C, 4.2, 0.13), FAN = [0xe4573d, 0xf2c14e, 0x3fa796, 0x4f6fc4, 0xf4efe1];
  for (const [P, Q, a, b, n] of [[B, C, yB + 3.4, yC + 3.3, 13], [A, C, yA + 3.5, yC + 3.4, 15]]) for (let i = 0; i <= n; i++) {
    const u = i / n, y = a + (b - a) * u - Math.sin(u * Math.PI) * 0.55, x = X + P[0] + (Q[0] - P[0]) * u, z = Z + P[1] + (Q[1] - P[1]) * u, s = new THREE.Shape([new THREE.Vector2(-0.11, 0), new THREE.Vector2(0.11, 0), new THREE.Vector2(0, -0.26)]);
    add(new THREE.ShapeGeometry(s).rotateY(-Math.atan2(Q[1] - P[1], Q[0] - P[0])).translate(x, y, z), FAN[(i * 3) % 5], 0);
    if (i < n) { const v = (i + 1) / n; add(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(x, y, z), new THREE.Vector3(X + P[0] + (Q[0] - P[0]) * v, a + (b - a) * v - Math.sin(v * Math.PI) * 0.55, Z + P[1] + (Q[1] - P[1]) * v)), 1, 0.008, 3), 0xe9dcc0); }
  }
  for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.018, 0.018, 0.3 + 0.05 * i, 6).translate(X + C[0] - 0.35 + Math.cos(i) * 0.09, yC + 2.35 - 0.025 * i, Z + C[1] + 0.2 + Math.sin(i) * 0.09), 0xc9b27a);
  add(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 10).translate(X + C[0] - 0.35, yC + 2.62, Z + C[1] + 0.2), 0x5a4532);
  // feu éteint, rondins
  const yF = sol(0, 0);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, r = 0.14 + 0.05 * h2(i, 1, 3); add(new THREE.IcosahedronGeometry(r, 0).translate(X + Math.cos(a) * 0.55, yF + 0.07, Z + Math.sin(a) * 0.55), 0x9b9080, 0.25); }
  add(new THREE.CylinderGeometry(0.46, 0.46, 0.04, 12).translate(X, yF + 0.02, Z), 0x2a2622, 0.4);
  for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.04, 0.05, 0.62, 6).rotateZ(1.1).rotateY(i * 1.6).translate(X, yF + 0.17, Z), 0x3a2a1e, 0.4);
  for (const [x, z, r] of [[-1.25, -0.5, 0.4], [0.1, 1.35, -0.2]]) { const y = sol(x, z); add(new THREE.CylinderGeometry(0.19, 0.2, 1.05, 9).rotateZ(Math.PI / 2).rotateY(r + (z > 0 ? 0 : 1.3)).translate(X + x, y + 0.17, Z + z), 0x6b5138, 0.25); }
  // guitare contre l'arbre
  {
    const g = [], y = sol(...C), corps = new THREE.Shape(); corps.absarc(0, 0, 0.2, Math.PI * 0.75, Math.PI * 2.25); corps.absarc(0, 0.29, 0.15, -Math.PI * 0.25, Math.PI * 1.25);
    g.push(peint(new THREE.ExtrudeGeometry(corps, { depth: 0.09, bevelEnabled: false, curveSegments: 8 }), 0xc58a45, 0.1), peint(new THREE.CircleGeometry(0.06, 12).translate(0, 0.2, 0.092), 0x20150d), peint(new THREE.BoxGeometry(0.05, 0.62, 0.03).translate(0, 0.74, 0.09), 0x3c2617), peint(new THREE.BoxGeometry(0.075, 0.15, 0.03).translate(0, 1.1, 0.085), 0x3c2617), peint(new THREE.BoxGeometry(0.12, 0.025, 0.02).translate(0, -0.06, 0.1), 0x20150d));
    for (const q of g) parts.push(q.rotateX(-0.2).rotateY(-2.2).translate(X + C[0] - 0.42, y + 0.2, Z + C[1] - 0.12));
  }
  // boîte à biscuits
  const bx = -1.35, bz = -1.35, yBo = sol(bx, bz);
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.13, 14).translate(X + bx, yBo + 0.07, Z + bz), 0xa5342c); add(new THREE.CylinderGeometry(0.18, 0.18, 0.035, 14).translate(X + bx, yBo + 0.15, Z + bz), 0xe6c15a);
  const g = mergeGeometries(parts.map((p) => { for (const k of Object.keys(p.attributes)) if (!['position', 'normal', 'color'].includes(k)) p.deleteAttribute(k); return p; }));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); mat.userData.noSeason = true;
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.name = 'bivouac-objets'; m.userData.noCull = m.userData.noTile = true; G.add(m);

  // ---------- LA FLEUR : spirale de tige, sept pétales qui respirent, cœur lumineux
  const fx = 4.6, fz = -3.6, FX = X + fx, FZ = Z + fz, FY = H(FX, FZ), U = { uT: { value: 0 }, uNuit: { value: 0 }, uChant: { value: 0 }, uNote: { value: new THREE.Vector4(0, 0, 0, 0) } };
  const fl = [], F = (geo, r, v, b, part) => { if (geo.index) geo = geo.toNonIndexed(); const n = geo.attributes.position.count, c = new Float32Array(n * 3), q = new Float32Array(n); for (let i = 0; i < n; i++) { c.set([r, v, b], i * 3); q[i] = part; } geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); geo.setAttribute('part', new THREE.BufferAttribute(q, 1)); geo.deleteAttribute('uv'); fl.push(geo); };
  const tige = []; for (let i = 0; i <= 16; i++) { const u = i / 16; tige.push(new THREE.Vector3(Math.sin(u * 7) * 0.09 * (1 - u * 0.4), u * 0.95, Math.cos(u * 7) * 0.09 * (1 - u * 0.4))); }
  F(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tige), 30, 0.02, 6), 0.12, 0.34, 0.20, 0);
  for (let i = 0; i < 5; i++) { const s = new THREE.SphereGeometry(1, 8, 5).scale(0.07, 0.012, 0.23).translate(0, 0, 0.23).rotateX(-0.45).rotateY(i * 1.257); F(s.translate(0, 0.06 + 0.03 * i, 0), 0.10, 0.40, 0.22, 0); }
  for (let i = 0; i < 7; i++) F(new THREE.SphereGeometry(1, 10, 7).scale(0.085, 0.02, 0.19).translate(0, 0, 0.2).rotateX(-0.55).rotateY((i / 7) * 6.283).translate(0.02, 0.97, 0.05), 1, 1, 1, 1 + i / 7);
  F(new THREE.SphereGeometry(0.07, 12, 9).translate(0.02, 1.0, 0.05), 1, 0.85, 0.4, 3);
  const fm = new THREE.MeshLambertMaterial({ vertexColors: true });
  fm.userData.noSeason = true;
  fm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; varying float vPart; varying vec3 vF; uniform float uT, uChant;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPart = part; vF = position;
        float sw = sin(uT * 1.1) * 0.05 * position.y * position.y; transformed.x += sw; transformed.z += cos(uT * 0.8) * 0.03 * position.y;
        if (part > 0.5 && part < 2.5) { float r = length(position.xz - vec2(0.02, 0.05)); transformed.y += r * r * (1.4 * sin(uT * 1.6 + part * 6.0) * (0.5 + uChant)); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart; varying vec3 vF; uniform float uT, uNuit, uChant; uniform vec4 uNote;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 iris = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + uT * 0.35 + length(vF.xz) * 11.0 + vPart * 2.0);
        if (vPart > 0.5 && vPart < 2.5) diffuseColor.rgb = mix(mix(vec3(0.85, 0.16, 0.50), iris, 0.6), uNote.rgb, uNote.a);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vPart > 2.5 ? vec3(1.0, 0.72, 0.25) * (0.7 + 0.8 * uNuit + uChant) : vPart > 0.5 ? diffuseColor.rgb * (0.10 + 0.75 * uNuit + 0.6 * uChant + 0.35 * uNote.a) * (1.0 - 0.45 * uNote.a) : vec3(0.0);`);
  };
  fm.customProgramCacheKey = () => 'fleur-couzon';
  const fleur = new THREE.Mesh(mergeGeometries(fl), fm); fleur.position.set(FX, FY - 0.02, FZ); fleur.scale.setScalar(0.95); fleur.name = 'fleur-couzon'; fleur.castShadow = true; fleur.userData.noCull = fleur.userData.noTile = true; G.add(fleur);
  // lucioles autour, la nuit (une texture ronde : un point sans image est un carré)
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const k = cv.getContext('2d'), gr = k.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, 'rgba(255,240,190,.55)'); gr.addColorStop(1, 'rgba(255,220,150,0)'); k.fillStyle = gr; k.fillRect(0, 0, 32, 32);
  const N = 26, pg = new THREE.BufferGeometry(), pp = new Float32Array(N * 3); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(FX, FY + 1, FZ), 6);
  const lm = new THREE.PointsMaterial({ size: 0.13, map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe6a0, opacity: 0 }), lu = new THREE.Points(pg, lm);
  lu.userData.noCull = lu.userData.noTile = true; G.add(lu);

  let chant = 0, note = 0, noteD = 1; const api = ctx.bivouacCouzon = { centre: { x: X, z: Z }, fleur: { x: FX, y: FY + 0.95, z: FZ }, mission: null, chanter(d = 3.5) { chant = d / 3.5; }, note(c, d) { const q = new THREE.Color(c); U.uNote.value.set(q.r, q.g, q.b, 0.9); note = noteD = d; } }; // (acte II du fort : fort/fleur.js)
  const cueillie = () => { try { return localStorage.getItem('lyon_fleur_couzon') === '1'; } catch { return false; } };
  // la fleur ouvre le val des Veilleurs (world/foret)
  const entrer = () => ouvrirChoix({ titre: '🌸 La fleur de Zéphyrin', texte: 'Le pétale chauffe dans ta poche. Derrière le parfum, il y a une forêt.', options: [{ label: 'Entrer dans le val des Veilleurs', action: () => (ctx.monde ?? ctx).voyages?.aller('foret') }], annuler: 'Rester à Couzon' });
  ctx.fleurCouzon = cueillie();
  ctx.interactables.push(
    { x: FX, z: FZ, r: 2, y: FY + 0.95, y0: FY - 3, y1: FY + 4, get label() { return api.mission?.label() ?? (cueillie() ? 'E — Respirer la fleur' : 'E — Cueillir un pétale'); }, action: () => {
      if (api.mission?.action()) return;
      chant = 1; [0, 0.22, 0.46, 0.8].forEach((t, i) => audio.cloche?.(0.10, 0, [2.0, 2.52, 3.0, 4.0][i], t));
      if (cueillie()) { entrer(); return; }
      try { localStorage.setItem('lyon_fleur_couzon', '1'); } catch { /* stockage indisponible */ }
      ctx.fleurCouzon = true; ctx.notify?.('🌸 Un pétale de la fleur de Zéphyrin. Il est tiède, et il change de couleur. Garde-le : la forêt te reconnaîtra. Respire la fleur pour y entrer.', 9000);
    } },
    { x: X + bx, z: Z + bz, r: 1.8, y: yBo + 0.2, y0: yBo - 3, y1: yBo + 4, label: 'E — Ouvrir la boîte à biscuits', action: () => ouvrirChoix({ titre: '📓 Un carnet, au fond de la boîte', texte: CARNET, lecture: true, options: [{ label: 'Remettre le carnet', action: () => {} }], annuler: 'Échap — Fermer' }) },
  );
  ctx.updatables.push((dt) => {
    const p = ctx.camera.position, d = Math.hypot(p.x - X, p.z - Z), vu = d < 260;
    if (G.visible !== vu) G.visible = vu;
    if (!vu) return;
    U.uT.value += dt; chant = Math.max(0, chant - dt / 3.5); U.uChant.value = Math.min(1, chant); if (note > 0) { note -= dt; U.uNote.value.w = 0.9 * Math.max(0, Math.min(1, (note / noteD) * 2)); }
    const nuit = Math.max(0, Math.min(1, ((ctx.env?.night ?? 0) - 0.3) * 2)); U.uNuit.value = nuit;
    lu.visible = nuit > 0.05 || chant > 0.05; lm.opacity = Math.max(nuit, chant) * 0.9;
    if (!lu.visible || d > 90) return;
    const t = U.uT.value;
    for (let i = 0; i < N; i++) { const a = t * (0.15 + 0.2 * h2(i, 1, 5)) + i * 2.4, r = 0.5 + 2.6 * h2(i, 2, 5); pp.set([FX + Math.cos(a) * r, FY + 0.5 + 1.7 * h2(i, 3, 5) + Math.sin(t * 0.9 + i) * 0.3, FZ + Math.sin(a * 1.2) * r], i * 3); }
    pg.attributes.position.needsUpdate = true;
  });

  // ---------- panneau au pied, sur le chemin : l'histoire vraie
  const px = 2288.5, pz = -1702, py = H(px, pz), c2 = document.createElement('canvas'); c2.width = 512; c2.height = 340;
  const q = c2.getContext('2d'); q.fillStyle = '#3c4a3d'; q.fillRect(0, 0, 512, 340); q.fillStyle = '#f1e7cd'; q.fillRect(14, 14, 484, 312); q.fillStyle = '#2c3a2e'; q.textAlign = 'center'; q.font = '900 50px Georgia, serif'; q.fillText('LE BLOC DEBOUT', 256, 76, 450); q.font = '600 27px Georgia, serif'; q.fillText('Carrière de Couzon · 21 octobre 1993', 256, 118, 450);
  q.fillStyle = '#d9c49a'; q.fillRect(40, 146, 220, 160); q.fillStyle = '#b8a076'; q.fillRect(276, 206, 92, 100); q.fillStyle = '#55703d'; q.fillRect(40, 136, 220, 14); q.fillRect(276, 196, 92, 14); q.strokeStyle = '#a23c22'; q.lineWidth = 7; q.beginPath(); q.moveTo(420, 160); q.lineTo(420, 280); q.moveTo(402, 258); q.lineTo(420, 284); q.lineTo(438, 258); q.stroke();
  const tx = new THREE.CanvasTexture(c2); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  const bois = new THREE.MeshLambertMaterial({ color: 0x5c4229 }), face = new THREE.MeshLambertMaterial({ map: tx }), pa = new THREE.Group(); pa.name = 'panneau-couzon';
  const pl = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1, 0.05), [bois, bois, bois, bois, face, bois]); pl.position.y = 1.35; pl.rotation.x = -0.25; pa.add(pl);
  for (const s of [-0.62, 0.62]) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.4, 0.09), bois); o.position.set(s, 0.6, -0.06); pa.add(o); }
  pa.position.set(px, py, pz); pa.rotation.y = Math.PI / 2 - 0.2; pa.traverse((o) => { o.castShadow = true; }); ctx.scene.add(pa);
  ctx.colliders.push({ minX: px - 0.3, maxX: px + 0.3, minZ: pz - 0.75, maxZ: pz + 0.75, minY: py - 0.5, maxY: py + 1.6 });
  ctx.interactables.push({ x: px, z: pz, r: 2.6, y: py + 1.35, label: 'E — Lire le panneau', action: () => ouvrirChoix({ titre: '🪨 Le bloc debout', texte: PANNEAU, lecture: true, options: [{ label: 'Fermer', action: () => {} }], annuler: 'Échap — Fermer' }) });
  return { groupe: G, fleur: { x: FX, y: FY, z: FZ } };
}
