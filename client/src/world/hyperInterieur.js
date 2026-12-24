// L'HABITACLE DE L'HYPERSPORTIVE (23/12/2026, demande de Polo : l'ancien était
// celui de toutes les voitures). Planche de bord, volant, portière et rétroviseur =
// modèles de Polo (images → Meshy Pro → tools/voitures/, hyper-cabine.glb ; la
// portière droite est la gauche en miroir) ; le pavillon (toit, traverse, montants
// fondus dans les angles), les baquets et le tunnel sont bâtis ici, avec
// l'alcantara relevée sur la planche de bord (tools/voitures/alcantara.py),
// aux cotes de la voiture. Vivant : le volant tourne, le combiné donne vitesse,
// rapport et régime (la boîte du moteur, player/boite.js), l'écran central
// l'heure, la radio et les G. Rien n'est chargé tant qu'on n'est pas à portée.
// Repère de la voiture : avant en -z, conducteur à gauche (x < 0), sol à y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { detail } from '../render/detail.js';
import { glaceRetro } from '../render/retros.js';
import { boiteHyper, tours, VMAX_BOITE } from '../player/boite.js';

const CX = -0.343; // axe du conducteur = milieu du combiné
/** œil du conducteur dans cet habitacle (controls.js, carSeatCam) */
export const OEIL = { x: CX, y: 1.05, z: 0.12 };
const PLANCHE = [0, 0.7, -0.5], VOLANT = [CX, 0.825, -0.335], INCLINE = -0.36;
const PORTE = [-0.834, 0.5, -0.14], RETRO = [0, 1.2, -0.322];
const BUTEE = 1.9; // rad au volant à plein braquage

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const texture = (w, h, peindre, rx, ry) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; peindre(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
  return t;
};
// carbone : sergé 2 × 2
const carbone = () => texture(64, 64, (g) => {
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const chaine = (x + y) % 4 < 2, k = g.createLinearGradient(x * 8, y * 8, x * 8 + (chaine ? 0 : 8), y * 8 + (chaine ? 8 : 0));
    k.addColorStop(0, chaine ? '#26282c' : '#15161a'); k.addColorStop(0.5, chaine ? '#3f4248' : '#24262b'); k.addColorStop(1, chaine ? '#26282c' : '#15161a');
    g.fillStyle = k; g.fillRect(x * 8, y * 8, 8, 8);
  }
}, 36, 36);

// --- Formes ---------------------------------------------------------------
// surface réglée : grille de points f(i, j) → position ; UV en mètres
function nappe(n, m, f) {
  const P = [], U = [], I = [];
  let lu = 0;
  for (let i = 0; i <= n; i++) {
    let lv = 0;
    if (i) lu += V3(...f(i / n, 0.5)).distanceTo(V3(...f((i - 1) / n, 0.5)));
    for (let j = 0; j <= m; j++) {
      const p = f(i / n, j / m); P.push(...p);
      if (j) lv += V3(...p).distanceTo(V3(...f(i / n, (j - 1) / m)));
      U.push(lu, lv);
      if (i < n && j < m) { const a = i * (m + 1) + j, b = a + m + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
const pave = (w, h, d, x, y, z, r = 0.02, rx = 0) => { const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)); g.rotateX(rx); g.translate(x, y, z); return g; };
// surpiqûre : points de fil le long d'une ligne
function couture(pts, pas = 0.014) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V3(...p))), n = Math.floor(c.getLength() / pas), out = [];
  for (let i = 0; i < n; i++) {
    const p = c.getPointAt((i + 0.5) / n), t = c.getTangentAt((i + 0.5) / n), g = new THREE.BoxGeometry(0.0028, 0.0028, pas * 0.62);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), t)); g.translate(p.x, p.y, p.z); out.push(g);
  }
  return out;
}

// Baquet : profil assise → dossier → appuie-tête, bourrelets latéraux
const SIEGE = [[-0.27, 0.40, 0.2, 0.02], [-0.18, 0.425, 0.235, 0.05], [0, 0.385, 0.24, 0.075], [0.13, 0.37, 0.235, 0.08], [0.2, 0.44, 0.235, 0.09], [0.255, 0.6, 0.245, 0.105], [0.31, 0.78, 0.25, 0.08], [0.35, 0.92, 0.2, 0.045], [0.375, 1.0, 0.125, 0.025], [0.395, 1.09, 0.115, 0.03], [0.41, 1.14, 0.09, 0.01]];
function siege(x, z) {
  const cote = (q) => new THREE.CatmullRomCurve3(SIEGE.map((s) => V3(s[q], s[q + 1], 0))), c = cote(0), w = cote(2);
  const dessus = (u, v, off = 0) => {
    const p = c.getPoint(u), t = c.getTangent(u), l = w.getPoint(u), s = v * 2 - 1, b = Math.abs(s);
    // le bourrelet monte vers les côtés puis redescend au bord
    const h = l.y * (THREE.MathUtils.smoothstep(b, 0.45, 0.82) - THREE.MathUtils.smoothstep(b, 0.86, 1) * 0.75) + 0.006 * Math.cos(s * 9) * (1 - b) + off;
    return [x + s * l.x, p.y + t.x * h, z + p.x - t.y * h]; // normale du profil : vers l'occupant
  };
  const S = 26, T = 22;
  return {
    peau: nappe(S, T, (u, v) => dessus(u, v)),
    coque: nappe(S, T, (u, v) => { const k = 1 - Math.abs(v * 2 - 1) ** 6; return dessus(u, 0.5 + (v - 0.5) * 1.02, -0.004 - 0.075 * k - 0.004); }),
    fil: [...couture([0.1, 0.25, 0.4, 0.55, 0.68, 0.76].map((u) => dessus(u, 0.27, 0.004))), ...couture([0.1, 0.25, 0.4, 0.55, 0.68, 0.76].map((u) => dessus(u, 0.73, 0.004)))],
    sangle: [-1, 1].map((s) => nappe(8, 1, (u, v) => { const p = dessus(0.42 + u * 0.36, 0.5 + s * 0.13 + (v - 0.5) * 0.075, 0.012); return p; })),
  };
}

// PAVILLON d'un seul tenant : une coque (plans du pare-brise, des côtés, du toit et de la cloison
// raccordés en arrondi, vus depuis O) où l'on DÉCOUPE pare-brise, vitres et lunette. Le
// montant est ce qui reste entre les deux ouvertures : il s'élargit de lui-même
// dans les angles du toit. Bord des ouvertures ourlé, fil rouge parallèle aux vitres.
const O = [0, 0.95, -0.05], PLANS = [[0, 0.857, -0.515, 1.235], [0.906, 0.425, 0, 1.05], [-0.906, 0.425, 0, 1.05], [0, 1, 0, 1.262], [0, 0, 1, 0.915], [0, -1, 0, -0.5]];
const DO = PLANS.map(([a, b, c, d]) => d - a * O[0] - b * O[1] - c * O[2]);
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
// distance (m) au bord de l'ouverture la plus proche : < 0 = dans la vitre
const pareBrise = (x, y, z) => { const b = (1.24 - y) * 0.515 - (z + 0.335) * 0.857; return smax((Math.abs(x) - 0.498 - 0.27 * b) * 0.965, 0.03 - b, 0.13); };
const vitre = (x, y, z) => smax(smax((-0.98 + (y - 0.84) * 1.593 + 0.085 - z) * 0.53, y - 1.185, 0.12), (z - 0.5 - (1.2 - y) * 0.2) * 0.98, 0.14);
const lunette = (x, y, z) => (z < 0.6 ? 1 : smax(Math.abs(x) - 0.4, Math.abs(y - 1.065) - 0.085, 0.09));
const bord = (p) => Math.min(pareBrise(...p), vitre(...p), lunette(...p));
function peauPavillon(az, el, lisse = false) {
  const dx = Math.sin(az) * Math.cos(el), dy = Math.sin(el), dz = -Math.cos(az) * Math.cos(el);
  let q = 0;
  PLANS.forEach(([a, b, c], i) => { const n = a * dx + b * dy + c * dz; if (n > 1e-4) q += (n / DO[i]) ** 24; });
  let t = q ** (-1 / 24);
  if (!lisse) { const f = Math.max(0, bord([O[0] + dx * t, O[1] + dy * t, O[2] + dz * t])), w = 0.022; if (f < w) t += 0.016 * (1 - Math.sqrt(1 - (1 - f / w) ** 2)); }
  return [O[0] + dx * t, O[1] + dy * t, O[2] + dz * t];
}
function pavillon() {
  const NA = 256, NE = 74, E0 = -0.14, P = [], N = [], I = [], cle = new Map();
  const somm = (a, e, recul = 0) => {
    const p = peauPavillon(a, e), h = 2e-3, u = V3(...peauPavillon(a + h, e)).sub(V3(...peauPavillon(a - h, e))), v = V3(...peauPavillon(a, e + h)).sub(V3(...peauPavillon(a, e - h)));
    const n = u.cross(v); if (n.lengthSq() < 1e-16) n.set(0, -1, 0); n.normalize();
    const d = V3(p[0] - O[0], p[1] - O[1], p[2] - O[2]).normalize(); if (n.dot(d) > 0) n.negate();
    P.push(p[0] + d.x * recul, p[1] + d.y * recul, p[2] + d.z * recul); N.push(n.x, n.y, n.z);
    return P.length / 3 - 1;
  };
  const A = (i) => (i / NA) * Math.PI * 2, E = (j) => E0 + (j / NE) * (Math.PI / 2 - 0.004 - E0);
  // garde : hors des vitres, au-dessus de la ligne de caisse
  const F = new Float32Array((NA + 1) * (NE + 1));
  const garde = (a, e) => { const p = peauPavillon(a, e, true); return Math.min(bord(p), p[1] - 0.8); };
  for (let j = 0; j <= NE; j++) for (let i = 0; i <= NA; i++) F[j * (NA + 1) + i] = garde(A(i), E(j));
  const noeud = (i, j) => { const k = j * (NA + 1) + i; if (!cle.has(k)) cle.set(k, somm(A(i), E(j))); return cle.get(k); };
  const coupe = (i, j, i2, j2) => {
    const k = `${i},${j},${i2},${j2}`; if (cle.has(k)) return cle.get(k);
    let a = 0, b = 1; const neg = F[j * (NA + 1) + i] < 0; // dichotomie : contour exact
    for (let q = 0; q < 12; q++) { const m = (a + b) / 2; if ((garde(A(i + (i2 - i) * m), E(j + (j2 - j) * m)) < 0) === neg) a = m; else b = m; }
    const m = (a + b) / 2, r = [A(i + (i2 - i) * m), E(j + (j2 - j) * m)], v = [somm(...r), somm(...r, 0.03)];
    cle.set(k, v); return v;
  };
  for (let j = 0; j < NE; j++) for (let i = 0; i < NA; i++) for (const T of [[[i, j], [i + 1, j], [i, j + 1]], [[i + 1, j], [i + 1, j + 1], [i, j + 1]]]) {
    const f = [], c = [];
    for (let q = 0; q < 3; q++) {
      const a = T[q], b = T[(q + 1) % 3], fa = F[a[1] * (NA + 1) + a[0]] > 0, fb = F[b[1] * (NA + 1) + b[0]] > 0;
      if (fa) f.push(noeud(...a));
      if (fa !== fb) { const [u, v] = a[1] < b[1] || (a[1] === b[1] && a[0] < b[0]) ? [a, b] : [b, a], w = coupe(...u, ...v); f.push(w[0]); c.push(w); }
    }
    for (let q = 1; q + 1 < f.length; q++) I.push(f[0], f[q], f[q + 1]);
    if (c.length === 2) { // tranche, tournée vers la vitre
      const L = (k) => V3(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]), k0 = P.length / 3, [a, b, d, e] = [c[0][0], c[0][1], c[1][0], c[1][1]].map(L);
      const n = d.clone().sub(a).cross(b.clone().sub(a)).normalize(), h = T.find(([i2, j2]) => F[j2 * (NA + 1) + i2] <= 0), v = V3(...peauPavillon(A(h[0]), E(h[1]), true)).sub(a), sens = n.dot(v) > 0;
      if (!sens) n.negate();
      for (const q of [a, b, d, e]) { P.push(q.x, q.y, q.z); N.push(n.x, n.y, n.z); }
      I.push(...(sens ? [0, 2, 1, 2, 3, 1] : [0, 1, 2, 2, 1, 3]).map((q) => k0 + q));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I);
  return g;
}
// fil : ligne à 3 cm du bord de la vitre latérale, du pied du montant à la custode
function filDuToit() {
  const pts = [];
  for (let i = 0; i <= 90; i++) {
    const az = 0.6 + (i / 90) * 1.7; let a = -0.13, b = 1.25; // montant du bas vers le haut : bord supérieur de la vitre
    for (let q = 0; q < 24; q++) { const m = (a + b) / 2; if (vitre(...peauPavillon(az, m, true)) < 0.03) a = m; else b = m; }
    const p = peauPavillon(az, (a + b) / 2); if ((a + b) / 2 > -0.11) pts.push(p.map((v, k) => v + (O[k] - v) * 0.0025));
  }
  return [-1, 1].flatMap((s) => couture(pts.map(([x, y, z]) => [s * x, y, z])));
}

function batir(gt = false) {
  const A = [], C = [], F = [], N = [], S = []; // alcantara, carbone, fil rouge, noir, sangles
  for (const s of [-1, 1]) {
    if (!gt) A.push(nappe(6, 6, (u, v) => [s * 0.752, 0.28 + 0.6 * v, 0.5 + u * 0.42])); // panneau de custode, sous la vitre
    // baquet
    const b = siege(s * 0.343, 0.2);
    A.push(b.peau); C.push(b.coque); F.push(...b.fil); S.push(...b.sangle);
  }
  // pavillon d'un seul tenant, et son fil rouge du bas du montant à la custode
  if (gt) { // GT : le pavillon vient du fichier ; banquette et plage arrière sous la lunette
    A.push(pave(1.24, 0.3, 0.42, 0, 0.34, 0.83, 0.07), pave(1.24, 0.5, 0.12, 0, 0.6, 1.03, 0.05, -0.32), pave(1.5, 0.03, 0.85, 0, 0.845, 1.5, 0.01));
  } else {
    A.push(pavillon()); F.push(...filDuToit());
    A.push(pave(1.5, 0.64, 0.05, 0, 0.58, 0.925)); // cloison, sous la lunette
  }
  // tunnel entre les baquets, sous le bout de la console
  A.push(pave(0.2, 0.26, 1.1, 0, 0.36, 0.38, 0.045)); C.push(pave(0.12, 0.012, 0.42, 0, 0.492, 0.2, 0.005));
  for (const s of [-1, 1]) F.push(...couture([[s * 0.08, 0.4915, -0.12], [s * 0.08, 0.4915, 0.86]]));
  N.push(pave(1.5, 0.02, 1.9, 0, 0.26, 0, 0.005), pave(1.46, 0.4, 0.03, 0, 0.45, -0.73, 0.01));
  // colonne de direction
  { const g = new THREE.CylinderGeometry(0.034, 0.05, 0.3, 18); g.rotateX(Math.PI / 2 + INCLINE); g.translate(CX, VOLANT[1] - 0.06, VOLANT[2] - 0.17); N.push(g); }
  const fond = (l) => { const g = mergeGeometries(l.map((q) => (q.index ? q.toNonIndexed() : q.clone())).map((q) => { for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; })); return g; };
  return { A: fond(A), C: fond(C), F: fond(F), N: fond(N), S: fond(S) };
}

// --- Matières -------------------------------------------------------------
// Hors Élevé, pas de reflets d'environnement : la carte de métal du modèle dit
// où renvoyer un ciel de pare-brise (clair en haut, sombre en bas).
function matiereModele(src) {
  const std = detail.high;
  const m = std ? src.clone() : new THREE.MeshLambertMaterial({ map: src.map, normalMap: src.normalMap, normalScale: new THREE.Vector2(0.55, 0.55) });
  m.color.setScalar(std ? 1.5 : 1.7); // (l'alcantara des images est presque noir)
  m.side = THREE.FrontSide;
  m.emissive = new THREE.Color(0xffffff); m.emissiveMap = src.map; m.emissiveIntensity = 0.1;
  if (std) m.envMapIntensity = 0.5;
  m.defines = { ...(m.defines ?? {}), NO_SNOW: '' };
  m.onBeforeCompile = (sh) => {
    if (!std) sh.uniforms.uMetal = { value: src.metalnessMap };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${std ? '' : 'uniform sampler2D uMetal;'}`)
      // les noirs des images sont bouchés : on remonte le pied de la courbe
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = diffuseColor.rgb * 0.92 + vec3( 0.016, 0.0165, 0.018 );')
      .replace('#include <opaque_fragment>', `${std ? '' : `{
          vec3 mr = texture2D( uMetal, vMapUv ).rgb, V = normalize( vViewPosition ), R = reflect( -V, normal );
          float haut = dot( R, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );
          vec3 ciel = mix( vec3( 0.05 ), vec3( 0.75, 0.8, 0.86 ), smoothstep( -0.25, 0.75, haut ) ) * ( 0.15 + 0.85 * min( 1.0, dot( reflectedLight.indirectDiffuse, vec3( 6.0 ) ) ) );
          outgoingLight = mix( outgoingLight, diffuseColor.rgb * ( 0.1 + ciel ) * 0.5, clamp( mr.b * 1.1 - 0.05, 0.0, 0.92 ) );
          outgoingLight += ciel * pow( 1.0 - mr.g, 2.0 ) * ( 1.0 - mr.b ) * ( 0.05 + 0.4 * pow( 1.0 - max( dot( V, normal ), 0.0 ), 4.0 ) );
        }`}
        if ( any( isnan( outgoingLight ) ) || any( isinf( outgoingLight ) ) ) outgoingLight = diffuseColor.rgb * 0.3;
        outgoingLight = clamp( outgoingLight, 0.0, 6.0 );
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `hyperint|${std}`;
  return m;
}
// alcantara de la planche de bord, plaquée selon l'orientation de chaque face (repère
// de l'habitacle) : aucune couture de texture dans les angles fondus
function alcantara() {
  const t = new THREE.TextureLoader().load('/voitures/alcantara.webp'); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  const m = detail.high ? new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.3 }) : new THREE.MeshLambertMaterial();
  m.color.setScalar(detail.high ? 1.5 : 1.7); m.side = THREE.DoubleSide; m.defines = { ...(m.defines ?? {}), NO_SNOW: '' };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uAlc = { value: t };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAlP; varying vec3 vAlN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlP = position * 2.0; vAlN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uAlc; varying vec3 vAlP; varying vec3 vAlN;')
      .replace('#include <map_fragment>', `vec3 alW = pow( abs( vAlN ), vec3( 5.0 ) ) + 1e-4; alW /= alW.x + alW.y + alW.z;
        diffuseColor.rgb *= texture2D( uAlc, vAlP.zy ).rgb * alW.x + texture2D( uAlc, vAlP.xz ).rgb * alW.y + texture2D( uAlc, vAlP.xy ).rgb * alW.z;
        diffuseColor.rgb = diffuseColor.rgb * 0.92 + vec3( 0.016, 0.0165, 0.018 );`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * ${detail.high ? '0.1' : '0.45'};`);
  };
  m.customProgramCacheKey = () => `hyperalc|${detail.high}`;
  return m;
}
const matiere = (o, rough, metal) => {
  if (o.map) o = { emissive: 0xffffff, emissiveMap: o.map, emissiveIntensity: 0.07, ...o };
  const m = detail.high ? new THREE.MeshStandardMaterial({ ...o, roughness: rough, metalness: metal, envMapIntensity: metal > 0.5 ? 0.8 : 0.16 }) : new THREE.MeshLambertMaterial(o);
  m.side = THREE.DoubleSide; m.defines = { ...(m.defines ?? {}), NO_SNOW: '' };
  return m;
};

// --- Écrans ---------------------------------------------------------------
const POLICE = 'system-ui, "Segoe UI", Roboto, sans-serif';
function ecran(w, h, W, H, peindre) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false }));
  m.material.defines = { NO_SNOW: '' };
  return { m, peindre: (o) => { peindre(g, w, h, o); t.needsUpdate = true; } };
}
const ROUGE = '#ff3b30', BLANC = '#f4f6f8', GRIS = '#7d858f';
// combiné : l'hexagone étiré du modèle (bouts pointus à mi-hauteur)
function peindreCombine(g, w, h, o) {
  g.clearRect(0, 0, w, h);
  g.save();
  g.beginPath(); g.moveTo(w * 0.012, h * 0.55); g.lineTo(w * 0.17, h * 0.03); g.lineTo(w * 0.83, h * 0.03); g.lineTo(w * 0.988, h * 0.55); g.lineTo(w * 0.86, h * 0.97); g.lineTo(w * 0.14, h * 0.97); g.closePath(); g.clip();
  g.fillStyle = '#05070b'; g.fillRect(0, 0, w, h);
  // compte-tours : barres du bord gauche au bord droit, 0 à 9 000 tr/min
  const n = 54, k = o.tr / 9000, zone = 8200 / 9000;
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n, x = w * (0.13 + 0.74 * f), H = h * (0.12 + 0.1 * f), on = f <= k;
    g.fillStyle = f > zone ? (on ? ROUGE : '#4a1512') : on ? (o.tr > 7600 ? '#ffb020' : BLANC) : '#20262e';
    g.fillRect(x, h * 0.36 - H, w * 0.0095, H);
  }
  g.textAlign = 'center'; g.fillStyle = GRIS; g.font = `600 ${h * 0.075}px ${POLICE}`;
  for (let i = 0; i <= 9; i++) { g.fillStyle = i > 8 ? ROUGE : GRIS; g.fillText(i, w * (0.13 + 0.74 * i / 9), h * 0.445); }
  g.fillStyle = BLANC; g.font = `italic 800 ${h * 0.42}px ${POLICE}`; g.textBaseline = 'alphabetic';
  g.fillText(o.kmh, w * 0.5, h * 0.83);
  g.fillStyle = GRIS; g.font = `600 ${h * 0.08}px ${POLICE}`; g.fillText('km/h', w * 0.5, h * 0.93);
  g.fillStyle = o.tr > 8200 ? ROUGE : BLANC; g.font = `800 ${h * 0.34}px ${POLICE}`; g.fillText(o.rapport, w * 0.755, h * 0.78);
  g.fillStyle = GRIS; g.font = `600 ${h * 0.075}px ${POLICE}`; g.fillText('RAPPORT', w * 0.755, h * 0.89);
  // pédales : frein et gaz
  for (const [i, v, c] of [[0, o.frein, ROUGE], [1, o.gaz, '#35d07f']]) {
    const x = w * (0.2 + i * 0.045);
    g.fillStyle = '#20262e'; g.fillRect(x, h * 0.53, w * 0.022, h * 0.28); g.fillStyle = c; g.fillRect(x, h * (0.81 - 0.28 * v), w * 0.022, h * 0.28 * v);
  }
  g.fillStyle = GRIS; g.fillText('FREIN  GAZ', w * 0.2335, h * 0.89);
  g.restore();
}
function peindreCentral(g, w, h, o) {
  g.fillStyle = '#070a0f'; g.fillRect(0, 0, w, h);
  // cercle des G : la bille part à l'opposé de l'accélération
  const cx = w * 0.27, cy = h * 0.53, R = h * 0.33;
  g.lineWidth = 3; g.strokeStyle = '#2a323c'; for (const r of [1, 0.5]) { g.beginPath(); g.arc(cx, cy, R * r, 0, 7); g.stroke(); }
  g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke();
  g.fillStyle = ROUGE; g.beginPath(); g.arc(cx + o.gx * R, cy + o.gy * R, h * 0.045, 0, 7); g.fill();
  g.textAlign = 'center'; g.fillStyle = GRIS; g.font = `600 ${h * 0.075}px ${POLICE}`; g.fillText('FORCE G', cx, h * 0.12);
  g.textAlign = 'left'; const x = w * 0.54;
  g.fillStyle = BLANC; g.font = `700 ${h * 0.24}px ${POLICE}`; g.fillText(o.heure, x, h * 0.36);
  g.fillStyle = ROUGE; g.fillRect(x, h * 0.45, w * 0.09, 4);
  g.fillStyle = GRIS; g.font = `600 ${h * 0.075}px ${POLICE}`; g.fillText('RADIO', x, h * 0.59);
  g.fillStyle = BLANC; g.font = `700 ${h * 0.105}px ${POLICE}`; g.fillText(o.radio ?? 'Éteinte', x, h * 0.72, w * 0.42);
  g.fillStyle = GRIS; g.font = `500 ${h * 0.08}px ${POLICE}`; g.fillText(o.titre ?? '', x, h * 0.84, w * 0.42);
}

// --- Glaces des rétroviseurs (render/retros.js) : contours relevés sur les modèles
function glaceCentrale() {
  const s = new THREE.Shape([[70, 455], [92, 385], [130, 325], [165, 308], [400, 290], [720, 281], [1060, 290], [1280, 310], [1325, 345], [1354, 400], [1368, 455], [1340, 490], [1300, 517], [1060, 535], [720, 542], [400, 535], [130, 515], [90, 485]].map(([x, y]) => new THREE.Vector2(-0.1249 + (x - 20) / 5600, 0.0509 - (y - 20) / 5600)));
  const m = glaceRetro(s, 0, 0.012, 0.4); m.position.z = 0.0306;
  return m;
}
function glaceCote(c, gt) { // c = -1 : gauche ; posée sur la coque, relevée comme elle à bord
  const w = 0.062, h = 0.033, r = 0.02, s = new THREE.Shape();
  s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
  const m = glaceRetro(s, -c * 0.34, -0.012, 0.29);
  if (gt) { m.position.set(c * 0.937, 1.02 - gt.decal[1], -0.258 - gt.decal[2]); m.rotation.set(0.1, -c * 0.24, 0, 'YXZ'); m.scale.set(1.18, 1.45, 1); return m; }
  m.position.set(c * 0.895, 0.881 + 0.065, -0.599); m.rotation.y = -c * 0.742;
  return m;
}

const FORMES = {};
/** pieces = { planche, volant } (maillages du fichier) → { groupe, maj(dt, v, ctx) } ;
 *  gt = { garniture (maillage), decal } : le même habitacle dans la GT (gtModele.js) */
export function creerHabitacle(pieces, gt = null) {
  let formes = FORMES[gt ? 'gt' : 'hyper'];
  if (!formes) { const t = performance.now(); formes = FORMES[gt ? 'gt' : 'hyper'] = batir(!!gt); console.info(`🏎️ Habitacle bâti en ${Math.round(performance.now() - t)} ms, ${Object.values(formes).reduce((s, g) => s + g.attributes.position.count / 3, 0)} triangles`); }
  const groupe = new THREE.Group();
  const carbo = matiere({ map: carbone(), color: 0xffffff }, 0.35, 0.1);
  const alc = alcantara();
  const fil = matiere({ color: 0x8c1a1e, emissive: 0x7a0a0e, emissiveIntensity: 0.12 }, 0.7, 0);
  for (const [k, m] of [['A', alc], ['C', carbo], ['F', fil], ['N', matiere({ color: 0x1b1c20 }, 0.95, 0)], ['S', matiere({ color: 0x7c1418 }, 0.8, 0)]]) groupe.add(new THREE.Mesh(formes[k], m));
  const mat = matiereModele(pieces.planche.material), matV = matiereModele(pieces.volant.material);
  const planche = pieces.planche.clone(); planche.material = mat;
  const gp = new THREE.Group(); gp.position.set(...PLANCHE); gp.add(planche); groupe.add(gp);
  const volant = pieces.volant.clone(); volant.material = matV;
  const gv = new THREE.Group(), tourne = new THREE.Group(); gv.position.set(...VOLANT); gv.rotation.x = INCLINE; tourne.add(volant); gv.add(tourne); groupe.add(gv);

  // portières : la gauche, et la même en miroir
  const matP = matiereModele(pieces.porte.material);
  for (const s of [1, -1]) {
    const p = pieces.porte.clone(), g = new THREE.Group(), cote = new THREE.Group();
    p.material = matP; g.add(p); g.rotation.y = -Math.PI / 2; g.position.set(...PORTE); if (gt) { g.position.x += 0.115; g.position.y -= 0.045; } cote.scale.x = s; cote.add(g); groupe.add(cote);
  }
  const matR = matiereModele(pieces.retro.material), retro = pieces.retro.clone();
  retro.material = matR; { const g = new THREE.Group(); g.position.set(...RETRO); if (gt) { g.position.y -= 0.045; g.position.z += 0.03; } g.rotation.set(0.1, -0.16, 0); g.add(retro, glaceCentrale()); groupe.add(g); }
  groupe.add(glaceCote(-1, gt), glaceCote(1, gt));
  if (gt) {
    const g = gt.garniture.clone(); g.material = alc; g.position.sub(new THREE.Vector3(...gt.decal)); groupe.add(g); groupe.position.set(...gt.decal);
  }

  const combine = ecran(768, 253, 0.285, 0.094, peindreCombine), central = ecran(512, 256, 0.18, 0.09, peindreCentral);
  combine.m.position.set(-0.343, 0.1416, -0.1255); central.m.position.set(-0.0005, 0.0905, 0.0752); central.m.rotation.x = -0.415;
  gp.add(combine.m, central.m);
  const E = { regime: 0, angle: 0, t: 9, t2: 9, gx: 0, gy: 0, vf: 0, vu: '' };
  function maj(dt, v, ctx) {
    const vF = v.speed ?? 0, gaz = Math.max(0, Math.min(1, Math.abs(Number(v.throttle) || 0)));
    const b = boiteHyper(Math.abs(vF) / VMAX_BOITE, gaz);
    E.regime += (b.regime - E.regime) * (1 - Math.exp(-14 * dt));
    E.angle += (-(v.steer ?? 0) * BUTEE - E.angle) * (1 - Math.exp(-16 * dt));
    tourne.rotation.z = E.angle;
    const lim = (x) => Math.max(-1, Math.min(1, x)), k = 1 - Math.exp(-6 * dt);
    if (dt > 1e-4) E.gy += (lim((vF - E.vf) / dt / 26) - E.gy) * k;
    E.vf = vF; E.gx += (lim((v.yawRate ?? 0) * vF / 20) - E.gx) * k;
    const nuit = Math.max(ctx?.env?.night ?? 0, 0);
    mat.emissiveIntensity = matV.emissiveIntensity = matP.emissiveIntensity = matR.emissiveIntensity = (detail.high ? 0.1 : 0.32) + nuit * 0.1; fil.emissiveIntensity = (detail.high ? 0.12 : 0.4) + nuit * 1.1;
    E.t += dt; E.t2 += dt;
    if (E.t > 0.05) {
      E.t = 0;
      const o = { kmh: Math.round(Math.hypot(v.vx ?? 0, v.vz ?? 0) * 3.6), tr: Math.round((tours(E.regime) + (E.regime < 0.02 ? Math.sin(performance.now() / 260) * 25 : 0)) / 20) * 20, rapport: vF < -0.4 ? 'R' : Math.abs(vF) < 0.4 && gaz < 0.05 ? 'N' : b.rapport, gaz: v.braking ? 0 : Math.round(gaz * 20) / 20, frein: v.braking ? 1 : 0 };
      const cle = `${o.kmh}|${Math.floor(o.tr / 170)}|${o.rapport}|${o.gaz}|${o.frein}`;
      if (cle !== E.vu) { E.vu = cle; combine.peindre(o); }
    }
    if (E.t2 > 0.2) {
      E.t2 = 0;
      const d = new Date(), r = ctx?.radios?.surEcran?.();
      central.peindre({ heure: `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`, radio: r?.nom, titre: r?.titre, gx: E.gx, gy: E.gy });
    }
  }
  groupe.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = false; }); // (sous le toit : l'ombre de la coque scintillait)
  return { groupe, maj, volant: tourne };
}
