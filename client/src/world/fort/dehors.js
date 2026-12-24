// LE FORT VU DE DEHORS (24/12/2026) : la boule du radar au sommet du Mont Thou, le portail dans la pente,
// la bouche de la piste au sud. Matériaux éclairés par le vrai soleil (le dedans, lui, est cuit).
import * as THREE from 'three';
import { Atelier } from '../atelier.js';
import { withMatiere } from '../../render/matieres.js';
import { AX, CZ, YA, YB, YR, SOMMET, RADOME, PORTAIL, BOUCHE } from './plan.js';

const BETON = 0xb9b3a4, BETON2 = 0xa39d8f, METAL = 0x5d666c;

export function batirDehors(ctx, H, O) {
  const G = new THREE.Group(); G.name = 'fort-dehors'; ctx.scene.add(G);
  const beton = new THREE.MeshLambertMaterial({ vertexColors: true }); withMatiere(beton, 'enduit', { wall: true, size: 3.2, bump: 0.8, mix: 0.8, chroma: 0, far: 90 });
  const metal = new THREE.MeshLambertMaterial({ vertexColors: true });
  const A = new Atelier(), F = new Atelier();
  const { x: X, z: Z, y: YC, r: R, ronde: RO } = RADOME;

  // ---------- la boule : 320 panneaux plats, joints sombres ; la même coque se voit du dedans
  const ico = new THREE.IcosahedronGeometry(R, 3).toNonIndexed(), n = ico.attributes.position.count, bar = new Float32Array(n * 3), tein = new Float32Array(n);
  for (let i = 0; i < n; i++) { bar[i * 3 + (i % 3)] = 1; tein[i] = ((Math.floor(i / 3) * 2654435761) >>> 0) / 4294967296; }
  ico.deleteAttribute('uv'); ico.deleteAttribute('normal'); ico.computeVertexNormals(); ico.setAttribute('bar', new THREE.BufferAttribute(bar, 3)); ico.setAttribute('tein', new THREE.BufferAttribute(tein, 1));
  const uJ = { value: 1 }, porte = `if (vPl.x < -${(R - 6).toFixed(1)} && abs(vPl.z) < 1.28 && vPl.y < ${(YR + 2.7 - YC).toFixed(2)}) discard;`;
  const coque = new THREE.MeshLambertMaterial({ color: 0xf1f3f1 });
  const patch = (dedans) => (sh) => {
    sh.uniforms.uJ = uJ;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 bar; attribute float tein; varying vec3 vBa, vPl; varying float vTe;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBa = bar; vTe = tein; vPl = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBa, vPl; varying float vTe; uniform float uJ;').replace('#include <map_fragment>', `${porte}
      { vec3 w = fwidth(vBa), a = smoothstep(vec3(0.0), w * 1.1 + 0.014, vBa); float j = min(a.x, min(a.y, a.z)), k = 1.0 - smoothstep(0.03, 0.4, max(w.x, w.y));
        ${dedans ? `float ciel = 0.55 + 0.45 * normalize(vPl).y; diffuseColor.rgb = mix(vec3(0.16, 0.20, 0.25), vec3(0.95, 0.97, 0.93) * (0.62 + 0.5 * ciel), uJ) * (0.90 + 0.16 * vTe) * mix(0.30, 1.0, j);`
          : `diffuseColor.rgb *= (0.93 + 0.07 * vTe) * mix(1.0, mix(0.62, 1.0, j), k); diffuseColor.rgb *= 0.90 + 0.10 * smoothstep(-6.0, 2.0, vPl.y);`} }`);
  };
  coque.onBeforeCompile = patch(false); coque.customProgramCacheKey = () => 'fort-boule';
  const peau = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, fog: false }); peau.defines = { NO_SNOW: '' }; peau.onBeforeCompile = patch(true); peau.customProgramCacheKey = () => 'fort-boule-dedans';
  const boule = new THREE.Mesh(ico, coque), dedans = new THREE.Mesh(ico, peau);
  for (const m of [boule, dedans]) { m.position.set(X, YC, Z); m.userData.noCull = m.userData.noTile = true; G.add(m); }
  { const g = new THREE.Group(); g.name = 'fort-boule-coque'; g.userData.dansInterieur = g.userData.noCull = true; g.add(dedans); ctx.scene.add(g); } // (dessinée du dedans : render/interieurs.js ne garde que ce qui est marqué)
  boule.name = 'fort-boule'; boule.castShadow = true; dedans.name = 'fort-boule-dedans'; dedans.visible = false;

  // ---------- son socle : tour évasée, chemin de ronde, cage de l'ascenseur
  const S0 = SOMMET - 2;
  A.tour([[9.6, S0], [9.4, SOMMET + 0.6], [8.8, SOMMET + 0.6], [8.4, SOMMET + 4.6], [9.2, YR - 2.2], [RO - 0.4, YR - 0.75], [RO, YR - 0.75], [RO, YR - 0.02], [8.2, YR - 0.02]], 64, BETON, X, 0, Z);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.196, c = Math.cos(a), s = Math.sin(a); if (c < -0.93) continue; const g = new THREE.BoxGeometry(0.5, 6.6, 0.55); g.translate(9.0, SOMMET + 3.6, 0).rotateY(-a).translate(X, 0, Z); A.add(g, BETON2); void s; }
  for (const [y0, y1] of [[SOMMET + 1.6, SOMMET + 2.5]]) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; if (Math.cos(a) < -0.8) continue; F.add(new THREE.BoxGeometry(0.16, y1 - y0, 1.5).translate(8.75, (y0 + y1) / 2, 0).rotateY(-a).translate(X, 0, Z), 0x1c2226); }
  const garde = (a0, a1) => { const m = Math.max(1, Math.round((a1 - a0) / 0.13)); for (let i = 0; i <= m; i++) { const a = a0 + ((a1 - a0) * i) / m, p = (t, h) => [X + Math.cos(t) * (RO - 0.18), YR + h, Z + Math.sin(t) * (RO - 0.18)]; F.barre(p(a, 0), p(a, 1.12), 0.035, METAL); if (i < m) for (const h of [1.12, 0.75, 0.38]) F.barre(p(a, h), p(a + (a1 - a0) / m, h), 0.03, METAL, 5); } };
  const ouv = Math.PI - 0.24; garde(-ouv, ouv);
  for (let i = 0; i < 46; i++) { const a = -ouv + (2 * ouv * i) / 46, b = -ouv + (2 * ouv * (i + 1)) / 46; O.seg(X + Math.cos(a) * RO, Z + Math.sin(a) * RO, X + Math.cos(b) * RO, Z + Math.sin(b) * RO, YR - 0.6, YR + 1.15); }
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283, b = ((i + 1) / 24) * 6.283; O.seg(X + Math.cos(a) * 9.2, Z + Math.sin(a) * 9.2, X + Math.cos(b) * 9.2, Z + Math.sin(b) * 9.2, S0, YR - 0.9); }
  // (la peau de la boule arrête les pas et les tirs, sauf à la porte)
  for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.283, b = ((i + 1) / 28) * 6.283, m = (a + b) / 2; for (const [h0, h1, r] of [[0, 3, 10.4], [3, 8, 11.9], [8, 14, 12.2], [14, 18, 10.2]]) { if (h0 === 0 && Math.cos(m) < -0.97) continue; O.seg(X + Math.cos(a) * r, Z + Math.sin(a) * r, X + Math.cos(b) * r, Z + Math.sin(b) * r, YR + h0, YR + h1); } }
  O.bloc(X - 8, X + 8, YC + 9, YC + R, Z - 8, Z + 8, { noClimb: false });
  // cage : quatre faces de béton, tête vitrée ouverte à l'est
  const kx = AX, kz = CZ, k = 3.1, yT = YR + 3.7;
  for (const s of [-1, 1]) A.pave(kx - k, kx + k, S0, YR - 0.05, kz + s * (k - 0.25) - 0.25, kz + s * (k - 0.25) + 0.25, BETON2); for (const s of [-1, 1]) A.pave(kx + s * (k - 0.25) - 0.25, kx + s * (k - 0.25) + 0.25, S0, YR - 0.05, kz - k, kz + k, BETON2);
  A.pave(kx - k - 0.3, kx + k + 0.3, yT, yT + 0.4, kz - k - 0.3, kz + k + 0.3, BETON); A.pave(kx - k - 0.35, kx + k + 0.2, YR - 0.5, YR - 0.02, kz - k - 0.35, kz - k + 0.55, BETON); A.pave(kx - k - 0.35, kx + k + 0.2, YR - 0.5, YR - 0.02, kz + k - 0.55, kz + k + 0.35, BETON);
  for (const a of [-k + 0.1, k - 0.1]) for (const b of [-k + 0.1, k - 0.1]) F.pave(kx + a - 0.1, kx + a + 0.1, YR - 0.05, yT, kz + b - 0.1, kz + b + 0.1, METAL);
  O.bloc(kx - k, kx + k, S0, yT + 0.4, kz - k - 0.2, kz - k + 0.3); O.bloc(kx - k, kx + k, S0, yT + 0.4, kz + k - 0.3, kz + k + 0.2); O.bloc(kx - k - 0.2, kx - k + 0.3, S0, yT + 0.4, kz - k, kz + k); O.bloc(kx + k - 0.3, kx + k + 0.1, S0, YR - 0.4, kz - k, kz + k); O.bloc(kx - k, kx + k, yT, yT + 0.4, kz - k, kz + k, { noClimb: false });
  const verre = new THREE.MeshLambertMaterial({ color: 0x9fc4cc, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
  const vit = (l, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(l, h), verre); m.position.set(x, y, z); m.rotation.y = ry; m.userData.noShadow = true; G.add(m); };
  vit(2 * k, 3.7, kx, YR + 1.85, kz - k + 0.1, 0); vit(2 * k, 3.7, kx, YR + 1.85, kz + k - 0.1, 0); vit(2 * k, 3.7, kx - k + 0.1, YR + 1.85, kz, Math.PI / 2);
  // feux rouges, paratonnerre, petites antennes sur la ronde
  F.barre([X, YC + R - 0.1, Z], [X, YC + R + 2.4, Z], 0.05, METAL); for (const [a, h] of [[2.2, 5.5], [2.5, 4.2], [-2.3, 6.5]]) { const x = X + Math.cos(a) * 14, z = Z + Math.sin(a) * 14; F.barre([x, YR, z], [x, YR + h, z], 0.06, METAL); for (let i = 0; i < 4; i++) F.barre([x - 0.5, YR + h - 0.3 - i * 0.5, z], [x + 0.5, YR + h - 0.3 - i * 0.5, z], 0.018, 0xc9ced0, 4); O.bloc(x - 0.15, x + 0.15, YR, YR + h, z - 0.15, z + 0.15); }
  // banc et longue-vue pour regarder Lyon
  { const a = 1.25, x = X + Math.cos(a) * 14.2, z = Z + Math.sin(a) * 14.2; F.tour([[0.22, YR], [0.12, YR + 0.1], [0.08, YR + 1.15]], 12, 0x2f5d50, x, 0, z); F.add(new THREE.CylinderGeometry(0.09, 0.14, 0.75, 12).rotateX(Math.PI / 2 - 0.1).rotateY(0.35).translate(x, YR + 1.35, z), 0x2f5d50); }

  // ---------- le portail : tête de béton dans la pente, ailes, auvent, projecteurs
  { const x0 = PORTAIL.x - 0.9, W = 10.5, HT = 10.4, sh = new THREE.Shape(); sh.moveTo(-W, -1.5); sh.lineTo(W, -1.5); sh.lineTo(W, HT - 3.2); sh.lineTo(6.6, HT); sh.lineTo(-6.6, HT); sh.lineTo(-W, HT - 3.2); sh.closePath();
    const t = new THREE.Path(); t.moveTo(-5.07, -0.12); t.lineTo(-5.07, 3.7); t.bezierCurveTo(-5.05, 5.45, -2.7, 6.52, 0, 6.52); t.bezierCurveTo(2.7, 6.52, 5.05, 5.45, 5.07, 3.7); t.lineTo(5.07, -0.12); t.closePath(); sh.holes.push(t); // (un doigt plus large que la voûte du dedans)
    A.add(new THREE.ExtrudeGeometry(sh, { depth: 9, bevelEnabled: false, curveSegments: 10 }).rotateY(Math.PI / 2).translate(x0, YA, CZ), BETON); // (l'axe z de l'extrusion devient +x : vers la montagne)
    for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(12, 7, 1).translate(-6, 1.5, 0).rotateY(s * 0.42).translate(x0 + 0.6, YA, CZ + s * (W - 0.2)); A.add(g, BETON2); O.seg(x0, CZ + s * W, x0 - 11 * Math.cos(0.42), CZ + s * (W + 11 * Math.sin(0.42)), YA - 1, YA + 5); O.bloc(x0, x0 + 9, YA - 1, YA + HT, CZ + s * 5, CZ + s * W); }
    O.bloc(x0, x0 + 9, YA + 6.4, YA + HT, CZ - 5, CZ + 5);
    for (const s of [-1, 1]) { F.pave(x0 - 0.5, x0, YA + 7.0, YA + 7.35, CZ + s * 4 - 0.5, CZ + s * 4 + 0.5, METAL); for (let i = 0; i < 4; i++) { const z = CZ + s * (5.7 + 0.0), y = YA + 0.6 + i * 0.75; A.pave(x0 - 0.12, x0 + 0.05, y, y + 0.42, z - 0.35, z + 0.35, i % 2 ? 0xe2a81e : 0x1b1d1f); } }
    A.pave(-392.5, x0 + 0.4, YA - 1.2, YA + 0.0, CZ - 11.5, CZ + 11.5, 0x8f897c); // parvis
    // plots, guérite, barrière, chicane
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const x = x0 - 2.5 - i * 2.4, z = CZ + s * (6.4 + i * 0.2); A.pave(x - 0.8, x + 0.8, YA - 0.4, YA + 0.75, z - 0.28, z + 0.28, i % 2 ? 0xd9d3c4 : 0xc2452a); O.bloc(x - 0.8, x + 0.8, YA - 0.5, YA + 0.75, z - 0.3, z + 0.3, { noClimb: false }); }
  }
  const signe = (txt, sous, l, h, x, y, z, ry, fond = '#1d2a2e', encre = '#f0e3c0') => { const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round((1024 * h) / l); const g = c.getContext('2d'); g.fillStyle = fond; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = encre; g.lineWidth = 8; g.strokeRect(14, 14, c.width - 28, c.height - 28); g.fillStyle = encre; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = c.height * (sous ? 0.46 : 0.6); do g.font = `800 ${s}px Georgia, serif`; while (g.measureText(txt).width > 930 && (s -= 3) > 20); g.fillText(txt, 512, c.height * (sous ? 0.4 : 0.52)); if (sous) { s = c.height * 0.17; do g.font = `600 ${s}px system-ui, sans-serif`; while (g.measureText(sous).width > 930 && (s -= 2) > 14); g.fillText(sous, 512, c.height * 0.77); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(l, h), new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0 })); m.position.set(x, y, z); m.rotation.y = ry; m.userData.noShadow = true; G.add(m); return m; };
  const signes = [signe('FORT DES GONES', 'Mont Thou · creusé main · visite sur sourire', 9.5, 1.9, PORTAIL.x - 0.97, YA + 8.35, CZ, -Math.PI / 2)];
  { // panneau au bord de la route
    const x = -389.5, z = CZ + 15.5, y = H(x, z); for (const s of [-1.2, 1.2]) F.barre([x + s, y - 0.3, z], [x + s, y + 2.7, z], 0.06, METAL); signes.push(signe('FORT DES GONES', '← l’entrée, sous la montagne · la boule, là-haut', 3.2, 1.1, x, y + 2.15, z + 0.07, 0, '#5e1f1c')); const d = signe('FORT DES GONES', 'l’entrée, sous la montagne → · la boule, là-haut', 3.2, 1.1, x, y + 2.15, z - 0.07, Math.PI, '#5e1f1c'); signes.push(d); }

  // ---------- la bouche de la piste : casemate basse, joues inclinées, balisage
  { const z1 = BOUCHE.z + 0.4, W = 16, HT = 13.4, sh = new THREE.Shape(); sh.moveTo(-W, -3); sh.lineTo(W, -3); sh.lineTo(W, 4.5); sh.lineTo(10.6, HT); sh.lineTo(-10.6, HT); sh.lineTo(-W, 4.5); sh.closePath(); const t = new THREE.Path(); t.moveTo(-9.08, -0.12); t.lineTo(-9.08, 5); t.bezierCurveTo(-9.05, 8.25, -5.0, 10.74, 0, 10.74); t.bezierCurveTo(5.0, 10.74, 9.05, 8.25, 9.08, 5); t.lineTo(9.08, -0.12); t.closePath(); sh.holes.push(t);
    A.add(new THREE.ExtrudeGeometry(sh, { depth: 44, bevelEnabled: false, curveSegments: 10 }).translate(AX, YB, z1 - 44), BETON2);
    for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(1, 9, 18).translate(0, 0, 9).rotateY(s * 0.3).translate(AX + s * (W - 0.6), YB, z1 - 0.5); A.add(g, BETON); O.seg(AX + s * W, z1, AX + s * (W + 5.2), z1 + 17, YB - 3, YB + 4.5); O.bloc(AX + s * 9, AX + s * W, YB - 3, YB + 8, z1 - 44, z1); }
    O.bloc(AX - W, AX + W, YB + 10.6, YB + HT, z1 - 44, z1, { noClimb: false });
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) F.pave(AX + s * 8.4 - 0.2, AX + s * 8.4 + 0.2, YB - 0.3, YB + 0.28, z1 + 2 + i * 2.4 - 0.2, z1 + 2 + i * 2.4 + 0.2, 0xe2a81e);
    A.pave(AX - 12, AX + 12, YB - 1.4, YB - 0.01, z1 - 0.4, z1 + 22, 0x80807a); }

  const structure = new THREE.Mesh(A.fin(), beton), fer = new THREE.Mesh(F.fin(), metal);
  for (const m of [structure, fer]) { m.castShadow = m.receiveShadow = true; m.userData.noCull = m.userData.noTile = true; G.add(m); } structure.name = 'fort-beton'; fer.name = 'fort-ferronnerie'; ctx.taggables?.push(structure);

  // ---------- lumières de nuit : halos (feux rouges de la boule, projecteurs, balises de la piste)
  const P = [], C = [], T = []; const feu = (x, y, z, c, t) => { P.push(x, y, z); C.push(...c); T.push(t); };
  feu(X, YC + R + 2.5, Z, [1, 0.10, 0.05], 5); for (const a of [0, 1.571, 3.142, 4.712]) feu(X + Math.cos(a) * (R + 0.2), YC, Z + Math.sin(a) * (R + 0.2), [1, 0.10, 0.05], 3.4);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; feu(X + Math.cos(a) * (RO - 0.3), YR + 0.25, Z + Math.sin(a) * (RO - 0.3), [1, 0.72, 0.4], 1.7); }
  for (const s of [-1, 1]) { feu(PORTAIL.x - 1.5, YA + 6.9, CZ + s * 4, [1, 0.85, 0.6], 4.5); for (let i = 0; i < 9; i++) feu(AX + s * 8.4, YB + 0.4, BOUCHE.z + 2.4 + i * 2.4, i % 3 ? [0.3, 0.9, 1] : [1, 0.75, 0.3], 1.3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('taille', new THREE.Float32BufferAttribute(T, 1));
  const uH = { uN: { value: 0 }, uT: { value: 0 }, uE: { value: 700 } };
  const halos = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: uH, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: 'attribute float taille; uniform float uE, uN, uT; varying vec3 vC; void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); float r = color.g < 0.2 ? 0.45 + 0.55 * smoothstep(0.3, 0.7, 0.5 + 0.5 * sin(uT * 2.2)) : 1.0; vC = color * r * (color.g < 0.2 ? 0.25 + 0.75 * uN : uN); gl_PointSize = clamp(taille * uE / -m.z, 2.5, 220.0); gl_Position = projectionMatrix * m; }',
    fragmentShader: 'varying vec3 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.4) + 0.9 * smoothstep(0.16, 0.05, d); gl_FragColor = vec4(vC * a, 1.0);\n#include <colorspace_fragment>\n}' }));
  halos.frustumCulled = false; halos.name = 'fort-feux'; Object.assign(halos.userData, { noShadow: true, noCull: true, noTile: true }); G.add(halos);

  return {
    G, boule, dedans, halos,
    maj(dt, nuit, h, dansBoule) { uH.uN.value = nuit; uH.uT.value += dt; uH.uE.value = h * 0.9; uJ.value = 1 - nuit; dedans.visible = dansBoule; for (const m of signes) m.material.emissiveIntensity = nuit * 0.5; },
  };
}
