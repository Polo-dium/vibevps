// LA GRANDE ROUE DE BELLECOUR (23/12/2026, demande de Polo : « les deux pylônes qui partent en V,
// attachés à rien… elle est plus grande en vrai »). Avant : 17 m de haut, deux bâtons croisés.
// Ici, la taille de la vraie (55 m, 28 cabines fermées ; presse lyonnaise, 2021) et un dessin à
// nous : moyeu à paliers porté de chaque côté par un pylône en A et sa jambe de force, posés sur
// un châssis lesté, plateforme d'embarquement, rayons et double jante en treillis, cabines
// extérieures à la jante qui restent d'aplomb.
//
// Position calée sur Date.now() : la même chez tous les joueurs (avant, chacun la sienne).
// Repère local : essieu le long de x (est-ouest, comme la vraie depuis 2021), roue dans le plan yz.
// Appels de dessin : châssis + roue + 3 lots de cabines, et les ampoules la nuit.
import * as THREE from 'three';
import { Atelier, matiereAtelier, colliderTourne } from './atelier.js';
import { landmarkFog } from '../render/atmosphere.js';
import { state } from '../state.js';
import { EQ_ASSIS } from '../player/enginCodes.js';

const N = 28, R = 25.7, JANTE = 23.9, MOYEU = 28.1, DEMI = 0.95; // m
const TOUR = 96000; // ms par tour (1,7 m/s à la cabine)
const PONT = 1.05;  // plateforme
const CAB = { r: 1.05, bas: -1.15, haut: 1.4 };
const BLANC = 0xeceff1, GRIS = 0x9aa3ab, ROUGE = 0xa3262b, OR = 0xc79a3c, BOIS = 0x8a6a48;

export const angleRoue = (t = Date.now()) => ((t % TOUR) / TOUR) * Math.PI * 2;

function chassis() {
  const A = new Atelier(), H = MOYEU;
  // longerons, traverses, lests
  for (const s of [-1, 1]) {
    A.pave(s * 5.2 - 0.35, s * 5.2 + 0.35, 0.05, 0.75, -13, 13, GRIS);
    A.pave(s * 7.6 - 0.9, s * 7.6 + 0.9, 0.05, 0.45, -1.1, 1.1, GRIS);
    A.pave(s * 5.2, s * 7.6, 0.1, 0.4, -0.25, 0.25, GRIS);
    for (const z of [-11.6, 11.6]) {
      A.pave(-1.05 + s * 2.3, 1.05 + s * 2.3, 0.05, 1.2, z - 1.3, z + 1.3, 0xcfd4d8); // blocs de lest
      A.pave(-1.05 + s * 2.3, 1.05 + s * 2.3, 0.5, 0.72, z - 1.32, z + 1.32, ROUGE);
    }
  }
  for (const z of [-11.6, 0, 11.6]) A.pave(-5.2, 5.2, 0.05, 0.4, z - 0.25, z + 0.25, GRIS);
  // pylônes en A : deux jambes, entretoises et croisillons ; jambe de force dehors
  for (const s of [-1, 1]) {
    const pied = (z) => [s * 5.2, 0.7, z * 11.6], tete = (z) => [s * 1.95, H, z * 0.42];
    const pt = (z, t) => pied(z).map((v, i) => v + (tete(z)[i] - v) * t);
    for (const z of [-1, 1]) {
      A.barre(pied(z), tete(z), 0.34, BLANC, 10, 0.24);
      A.pave(s * 5.2 - 0.6, s * 5.2 + 0.6, 0.7, 0.86, z * 11.6 - 0.6, z * 11.6 + 0.6, 0x5c656d); // platine
      A.tour([[0.5, 0], [0.46, 0.5], [0.36, 0.95]], 10, ROUGE, s * 5.17, 0.82, z * 11.5);
    }
    const T = [0.2, 0.42, 0.62, 0.8];
    for (const t of T) A.barre(pt(-1, t), pt(1, t), 0.13, BLANC, 6);
    for (let i = 0; i + 1 < T.length; i++) for (const z of [-1, 1]) A.barre(pt(z, T[i]), pt(-z, T[i + 1]), 0.075, BLANC, 5);
    // jambe de force latérale, reliée au pylône à mi-hauteur
    A.barre([s * 7.6, 0.45, 0], [s * 2.05, H - 1.1, 0], 0.26, BLANC, 9, 0.18);
    A.barre([s * 4.95, 13.5, 0], pt(1, 0.42), 0.07, BLANC, 5); A.barre([s * 4.95, 13.5, 0], pt(-1, 0.42), 0.07, BLANC, 5);
    // palier : le pylône TIENT l'essieu
    A.pave(s * 1.95 - 0.42, s * 1.95 + 0.42, H - 0.95, H + 0.72, -0.85, 0.85, BLANC);
    A.add(new THREE.CylinderGeometry(0.95, 0.95, 0.5, 20).rotateZ(Math.PI / 2).translate(s * 2.42, H, 0), ROUGE);
    A.add(new THREE.CylinderGeometry(0.55, 0.55, 0.62, 16).rotateZ(Math.PI / 2).translate(s * 2.5, H, 0), OR);
  }
  // plateforme en bois, jupe rouge à liseré, garde-corps, deux escaliers côté statue (−x)
  const X = 4.7, Z = 7.6;
  A.pave(-X, X, PONT - 0.12, PONT, -Z, Z, BOIS);
  for (let x = -X + 0.3; x < X; x += 0.6) A.pave(x - 0.012, x + 0.012, PONT, PONT + 0.004, -Z, Z, 0x5f4830);
  A.pave(-X + 0.05, X - 0.05, 0.02, PONT - 0.12, -Z + 0.05, Z - 0.05, ROUGE);
  for (const s of [-1, 1]) {
    A.pave(-X, X, PONT - 0.3, PONT - 0.2, s * Z - 0.03, s * Z + 0.03, OR);
    A.pave(s * X - 0.03, s * X + 0.03, PONT - 0.3, PONT - 0.2, -Z, Z, OR);
  }
  const garde = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 1.5));
    for (const h of [0.5, 1.05]) A.barre([a[0], PONT + h, a[1]], [b[0], PONT + h, b[1]], h > 1 ? 0.035 : 0.02, h > 1 ? OR : BLANC, 5);
    for (let i = 0; i <= n; i++) { const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n; A.barre([x, PONT, z], [x, PONT + 1.05, z], 0.028, BLANC, 5); }
  };
  garde([-X, -Z], [X, -Z]); garde([X, -Z], [X, Z]); garde([X, Z], [-X, Z]);
  garde([-X, -Z], [-X, -5.4]); garde([-X, -2.6], [-X, 2.6]); garde([-X, 5.4], [-X, Z]);
  for (const z of [-4, 4]) for (let i = 0; i < 3; i++) A.pave(-X - 0.36 * (3 - i), -X - 0.36 * (2 - i), 0, 0.26 * (i + 1), z - 1.4, z + 1.4, 0xb9b0a2);
  // guérite : soubassement rouge, vitres sombres, toit à bannes rayées
  const gx = -9.6, gz = -8.4;
  A.pave(gx - 1.2, gx + 1.2, 0, 1.05, gz - 1, gz + 1, ROUGE);
  A.pave(gx - 1.24, gx + 1.24, 1.05, 1.15, gz - 1.04, gz + 1.04, OR);
  A.pave(gx - 1.1, gx + 1.1, 1.15, 2.2, gz - 0.9, gz + 0.9, 0x2a3136);
  for (const x of [-1.12, 1.12]) for (const z of [-0.92, 0.92]) A.pave(gx + x - 0.07, gx + x + 0.07, 1.1, 2.3, gz + z - 0.07, gz + z + 0.07, BLANC);
  for (let i = 0; i < 10; i++) {
    const a0 = (i / 10) * 6.2832, a1 = ((i + 1) / 10) * 6.2832, g = new THREE.BufferGeometry(), r = 1.95;
    const p = (a, y, k) => [gx + Math.cos(a) * r * k, y, gz + Math.sin(a) * r * k];
    g.setAttribute('position', new THREE.Float32BufferAttribute([...p(a1, 2.3, 1), ...p(a0, 2.3, 1), gx, 3.35, gz, ...p(a0, 2.3, 1), ...p(a1, 2.3, 1), ...p(a1, 2.08, 1.02), ...p(a0, 2.3, 1), ...p(a1, 2.08, 1.02), ...p(a0, 2.08, 1.02)], 3));
    g.computeVertexNormals();
    // (faces tournées vers le dehors)
    if (g.attributes.normal.getY(0) < 0) { const q = g.attributes.position.array; for (let t = 0; t < 27; t += 9) for (let c = 0; c < 3; c++) [q[t + c], q[t + 3 + c]] = [q[t + 3 + c], q[t + c]]; g.computeVertexNormals(); }
    A.add(g, i % 2 ? BLANC : ROUGE);
  }
  A.tour([[0.09, 0], [0.13, 0.1], [0, 0.32]], 8, OR, gx, 3.32, gz);
  return A.fin();
}

function roue() {
  const A = new Atelier(), P = (r, a, x) => [x, r * Math.sin(a), r * Math.cos(a)];
  const da = (Math.PI * 2) / N;
  for (const s of [-1, 1]) {
    const x = s * DEMI;
    for (let i = 0; i < N * 2; i++) A.barre(P(JANTE, i * da / 2, x), P(JANTE, (i + 1) * da / 2, x), 0.115, BLANC, 6);
    for (let i = 0; i < N; i++) {
      const a = i * da;
      A.barre(P(21.9, a, x * 0.9), P(21.9, a + da, x * 0.9), 0.08, BLANC, 5);
      A.barre(P(21.9, a, x * 0.9), P(JANTE, a, x), 0.06, BLANC, 5);
      A.barre(P(21.9, a, x * 0.9), P(JANTE, a + da / 2, x), 0.045, BLANC, 4);
      A.barre(P(21.9, a + da, x * 0.9), P(JANTE, a + da / 2, x), 0.045, BLANC, 4);
      // rayons tendus du flasque à la jante (croisés d'un côté à l'autre)
      A.barre(P(1.5, a + s * 0.35, s * 1.25), P(21.9, a, x * 0.9), 0.055, BLANC, 4);
      // bras de la cabine : deux barres de chaque côté, jusqu'à son pivot
      A.barre(P(JANTE, a - da * 0.2, x), P(R, a, s * 1.12), 0.045, BLANC, 6);
      A.barre(P(JANTE, a + da * 0.2, x), P(R, a, s * 1.12), 0.045, BLANC, 6);
    }
    A.add(new THREE.CylinderGeometry(1.75, 1.75, 0.18, 28).rotateZ(Math.PI / 2).translate(s * 1.25, 0, 0), BLANC);
    A.add(new THREE.CylinderGeometry(1.15, 1.35, 0.14, 28).rotateZ(-s * Math.PI / 2).translate(s * 1.4, 0, 0), ROUGE);
  }
  for (let i = 0; i < N; i++) { // entretoises entre les deux jantes
    const a = i * da;
    A.barre(P(JANTE, a + da / 2, -DEMI), P(JANTE, a + da / 2, DEMI), 0.06, BLANC, 5);
    A.barre(P(21.9, a, -DEMI * 0.9), P(21.9, a, DEMI * 0.9), 0.05, BLANC, 5);
    A.barre(P(21.9, a, -DEMI * 0.9), P(JANTE, a + da / 2, DEMI), 0.04, BLANC, 4);
  }
  A.add(new THREE.CylinderGeometry(0.85, 0.85, 2.5, 20).rotateZ(Math.PI / 2), BLANC);
  A.add(new THREE.CylinderGeometry(0.38, 0.38, 5.4, 12).rotateZ(Math.PI / 2), GRIS);
  return A.fin();
}

// cabine : nacelle ronde, bandeau rouge, montants, toit en dôme, banquettes
function cabine() {
  const A = new Atelier(), { r, bas, haut } = CAB;
  A.tour([[0, bas], [r * 0.72, bas], [r * 0.95, bas + 0.16], [r, bas + 0.62]], 20, 0xf2f0ea);
  A.tour([[r + 0.012, bas + 0.44], [r + 0.02, bas + 0.62]], 20, ROUGE);
  A.tour([[r + 0.03, bas + 0.62], [r + 0.045, bas + 0.655], [r + 0.02, bas + 0.69], [r - 0.04, bas + 0.69]], 20, OR);
  // vu de dedans : plancher, tôle intérieure, plafond
  A.add(new THREE.CircleGeometry(r * 0.95, 20).rotateX(-Math.PI / 2).translate(0, bas + 0.07, 0), 0x6d5a45);
  A.tour([[r - 0.04, bas + 0.68], [r - 0.05, bas + 0.07]], 20, 0xd9d2c4);
  A.tour([[r + 0.05, haut - 0.42], [r * 0.9, haut - 0.2], [r * 0.5, haut - 0.05], [0, haut]], 20, 0xf2f0ea);
  A.tour([[r + 0.02, haut - 0.46], [r + 0.06, haut - 0.42]], 20, OR);
  A.add(new THREE.CircleGeometry(r, 20).rotateX(Math.PI / 2).translate(0, haut - 0.44, 0), 0xe8e2d4, { bas: 0 });
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; A.barre([Math.cos(a) * r * 0.985, bas + 0.66, Math.sin(a) * r * 0.985], [Math.cos(a) * r * 0.985, haut - 0.42, Math.sin(a) * r * 0.985], 0.022, 0xd8dcdf, 5); }
  for (const s of [-1, 1]) { A.pave(-0.62, 0.62, bas + 0.42, bas + 0.5, s * 0.66 - 0.2, s * 0.66 + 0.2, 0x7a2024); A.pave(-0.62, 0.62, bas + 0.07, bas + 0.42, s * 0.7 - 0.1, s * 0.7 + 0.1, 0x4a3a2c); }
  for (const s of [-1, 1]) A.add(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 12).rotateZ(Math.PI / 2).translate(s * 1.1, 0, 0), GRIS);
  return A.fin();
}

// ampoules : jantes, rayons, moyeu. aA = [rayon 0-1, rang du rayon, côté]
function ampoules() {
  const pos = [], att = [], mettre = (r, a, x, k) => { pos.push(x, r * Math.sin(a), r * Math.cos(a)); att.push(r / JANTE, k); };
  for (const s of [-1, 1]) {
    for (let i = 0; i < N * 8; i++) mettre(JANTE + 0.05, (i / (N * 8)) * Math.PI * 2, s * 1.09, i / 8);
    for (let i = 0; i < N; i++) for (let j = 0; j < 14; j++) { const t = j / 13, r = 2.4 + t * 19; mettre(r, (i / N) * Math.PI * 2 + s * 0.35 * (1 - (r - 1.5) / 20.4) , s * (1.35 - 0.42 * t), i); }
    for (let i = 0; i < 20; i++) mettre(1.55, (i / 20) * Math.PI * 2, s * 1.5, i * 1.4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aA', new THREE.Float32BufferAttribute(att, 2));
  return g;
}
const MAT_AMPOULES = () => new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uK: { value: 0 }, uPx: { value: 600 } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `attribute vec2 aA; uniform float uT, uK, uPx; varying vec3 vC;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = max(1.0, -mv.z);
      // trois tableaux qui s'enchaînent : balayage, ondes, rayons blancs et rouges
      float m = mod(uT / 14.0, 3.0), f = smoothstep(0.0, 0.08, fract(m));
      float a = 0.45 + 0.55 * step(0.5, fract(aA.y / 7.0 - uT * 0.22));
      float b = 0.35 + 0.65 * smoothstep(0.35, 0.0, abs(fract(aA.x * 1.5 - uT * 0.28) - 0.5));
      float r = mod(floor(aA.y), 4.0) < 2.0 ? 1.0 : 0.0;
      vec3 or = vec3(1.0, 0.72, 0.36), blanc = vec3(1.0, 0.92, 0.78), rouge = vec3(1.0, 0.16, 0.10);
      vec3 c0 = mix(or * 0.5, blanc, a), c1 = mix(rouge * 0.8, or, b) * (0.4 + 0.8 * b), c2 = mix(rouge, blanc, r);
      vec3 c = m < 1.0 ? mix(c2, c0, f) : m < 2.0 ? mix(c0, c1, f) : mix(c1, c2, f);
      float px = 0.30 * uPx / d;
      vC = c * uK * exp(-d / 3200.0) * min(1.0, px / 1.7);
      gl_PointSize = clamp(px, 1.7, 30.0);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `varying vec3 vC; void main() { vec2 q = gl_PointCoord - 0.5; float r = max(0.0, 1.0 - dot(q, q) * 4.0); gl_FragColor = vec4(vC * (0.25 * r + 1.3 * r * r * r), 1.0); }`,
});

export function buildGrandeRoueReelle(ctx, { x, z, yaw }) {
  const co = Math.cos(yaw), si = Math.sin(yaw), y0 = Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
  const monde = (lx, lz) => [x + lx * co + lz * si, z - lx * si + lz * co];
  ctx.pois?.push({ id: 'roue', nom: 'La Grande Roue', emoji: '🎡', x, z });
  const g = new THREE.Group();
  g.name = 'grande-roue'; g.position.set(x, y0, z); g.rotation.y = yaw;
  g.userData.noCull = true;
  const mat = matiereAtelier({ emissive: 0x15171a }); // (dessous des cabines : jamais tout noirs)
  const fixe = new THREE.Mesh(chassis(), mat); fixe.name = 'roue-chassis';
  const tourne = new THREE.Mesh(roue(), mat); tourne.name = 'roue-jante'; tourne.position.y = MOYEU;
  for (const m of [fixe, tourne]) { m.castShadow = m.receiveShadow = true; m.userData.noCull = m.userData.noTile = true; g.add(m); }
  // cabines : trois lots qui partagent les MÊMES matrices (une seule mise à jour)
  const vitres = new THREE.CylinderGeometry(CAB.r, CAB.r, 1.5, 20, 1, true).translate(0, 0.245, 0);
  const plafonnier = new THREE.CylinderGeometry(0.34, 0.34, 0.03, 14).translate(0, CAB.haut - 0.47, 0);
  const matVitre = new THREE.MeshLambertMaterial({ color: 0xb9d3dc, transparent: true, opacity: 0.3, depthWrite: false, emissive: 0xffc98a, emissiveIntensity: 0 });
  const matLampe = new THREE.MeshBasicMaterial({ color: 0xfff0d4 });
  const lots = [[cabine(), mat], [vitres, matVitre], [plafonnier, matLampe]].map(([geo, m]) => new THREE.InstancedMesh(geo, m, N));
  const M = lots[0].instanceMatrix; M.setUsage(THREE.DynamicDrawUsage);
  lots.forEach((im, i) => {
    im.instanceMatrix = M; im.name = `roue-cabines-${i}`; im.castShadow = i === 0;
    im.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, MOYEU, 0), R + 2);
    im.userData.noCull = true; if (i) im.userData.noShadow = true;
    g.add(im);
  });
  const lampes = new THREE.Points(ampoules(), MAT_AMPOULES());
  lampes.name = 'roue-ampoules'; lampes.userData.noShadow = lampes.userData.noCull = true; lampes.visible = false;
  tourne.add(lampes);
  landmarkFog(g, 0.5);
  ctx.scene.add(g);

  // collisions : plateforme (on monte dessus), marches, garde-corps, châssis, guérite
  const X = 4.7, Z = 7.6, bloc = (...b) => colliderTourne(ctx, monde, yaw, [b[0], b[1], y0 + b[2], y0 + b[3], b[4], b[5]]);
  bloc(-X, X, 0, PONT, -Z, Z);
  for (const s of [-4, 4]) for (let i = 0; i < 3; i++) bloc(-X - 0.36 * (3 - i), -X - 0.36 * (2 - i), 0, 0.26 * (i + 1), s - 1.4, s + 1.4);
  for (const [a, b, c, d] of [[-X, X, -Z - 0.06, -Z + 0.06], [-X, X, Z - 0.06, Z + 0.06], [X - 0.06, X + 0.06, -Z, Z], [-X - 0.06, -X + 0.06, -Z, -5.4], [-X - 0.06, -X + 0.06, -2.6, 2.6], [-X - 0.06, -X + 0.06, 5.4, Z]]) bloc(a, b, PONT, PONT + 1.7, c, d);
  for (const s of [-1, 1]) {
    bloc(s * 5.2 - 0.4, s * 5.2 + 0.4, 0, 0.8, -13, 13); bloc(s * 7.6 - 0.9, s * 7.6 + 0.9, 0, 2.6, -0.6, 0.6);
    for (const v of [-11.6, 11.6]) { bloc(s * 5.2 - 0.5, s * 5.2 + 0.5, 0, 3, v - 0.6, v + 0.6); bloc(s * 2.3 - 1.05, s * 2.3 + 1.05, 0, 1.2, v - 1.3, v + 1.3); }
  }
  bloc(-10.8, -8.4, 0, 3, -9.4, -7.4);

  // UN TOUR DE ROUE : on monte dans la cabine du bas et on regarde Lyon ; E pour descendre
  let bord = null; // { i }
  const cab = (i, phi) => { const a = (i / N) * Math.PI * 2 - phi; return [MOYEU + R * Math.sin(a), R * Math.cos(a)]; };
  const pied = monde(-X - 0.9, 4);
  const attente = { x: 0, z: 0 }; [attente.x, attente.z] = monde(-2.4, 4);
  const porte = {
    x: attente.x, z: attente.z, y: y0 + PONT + 1.2, r: 4.2, label: 'E — Monter dans la Grande Roue',
    action: () => (bord ? descendre() : monter()),
  };
  // (l'œil et la cabine sont posés d'après le MÊME instant : la caméra passe avant les animations)
  let phiVue = 0;
  const siege = () => {
    phiVue = angleRoue();
    const [cy, cz] = cab(bord.i, phiVue), [wx, wz] = monde(0.2, cz + 0.52); // (en retrait et de côté : le pivot de la cabine n'est pas devant les yeux)
    porte.x = wx; porte.z = wz;
    return { x: wx, y: y0 + cy + CAB.bas + 0.07, z: wz, eye: 1.36 };
  };
  // `n` : numéro de cabine imposé (bancs : la vue du haut)
  function monter(n = null) {
    if (ctx.isDriving?.()) return;
    const phi = angleRoue();
    let i = n ?? 0, best = Infinity;
    for (let k = 0; n == null && k < N; k++) { const [cy] = cab(k, phi); if (cy < best) { best = cy; i = k; } }
    bord = { i }; phiVue = phi;
    ctx.rangerArme?.(); ctx.hideSelfBody = true;
    porte.label = 'E — Descendre de la Grande Roue'; porte.y = undefined;
    if (ctx.rideFollow) ctx.rideFollow(() => (bord ? siege() : null));
    const cap = Math.atan2(co, -si); // vers l'ouest : la Saône et Fourvière
    ctx.setLook?.(cap, -0.06);
    state.engin = { eq: EQ_ASSIS, vry: cap };
    ctx.notify?.('🎡 Un tour au-dessus de Bellecour : Fourvière en face, les Alpes derrière. E quand tu veux descendre.', 6000);
  }
  function finir() {
    bord = null; ctx.rideFollow?.(null); ctx.hideSelfBody = false; state.engin = null;
    porte.label = 'E — Monter dans la Grande Roue'; porte.x = attente.x; porte.z = attente.z; porte.y = y0 + PONT + 1.2;
  }
  function descendre() {
    finir();
    ctx.rideTick?.(pied[0], y0 + 0.05, pied[1]);
    ctx.notify?.('🎡 Retour au plancher des gones !');
  }
  ctx.interactables.push(porte);
  ctx.abortRides?.push(() => { if (bord) finir(); });

  const m4 = new THREE.Matrix4(), taille = new THREE.Vector2(), U = lampes.material.uniforms;
  ctx.updatables.push(() => {
    const phi = bord ? phiVue : angleRoue();
    tourne.rotation.x = phi;
    for (let i = 0; i < N; i++) { const [cy, cz] = cab(i, phi); M.array.set(m4.makeTranslation(0, cy, cz).elements, i * 16); }
    M.needsUpdate = true;
    const nuit = Math.max(0, Math.min(1, ((ctx.env?.night ?? 0) - 0.12) / 0.4));
    lampes.visible = nuit > 0.01;
    U.uK.value = nuit * 1.25; U.uT.value = (Date.now() % 4200000) / 1000;
    matVitre.emissiveIntensity = nuit * 0.55; matVitre.opacity = bord ? 0.1 : 0.3;
    if (lampes.visible && ctx.camera && ctx.renderer) { ctx.renderer.getDrawingBufferSize(taille); U.uPx.value = taille.y / Math.tan((ctx.camera.fov * Math.PI) / 360); }
  });
  ctx.grandeRoue = { monter, descendre, monde, yaw, get bord() { return bord; }, cabine: (i) => cab(i, angleRoue()) };
  return g;
}
