// L'HABITACLE DE L'HYPERSPORTIVE (23/12/2026, demande de Polo : l'ancien était
// celui de toutes les voitures). Planche de bord et volant = modèles de Polo
// (images → Meshy Pro → tools/voitures/, public/voitures/hyper-habitacle.glb) ;
// tout le reste — pavillon, montants, portières, baquets, tunnel — est bâti ici,
// aux cotes de la voiture. Vivant : le volant tourne, le combiné donne vitesse,
// rapport et régime (la boîte du moteur, player/boite.js), l'écran central
// l'heure, la radio et les G. Rien n'est chargé tant qu'on n'est pas à portée.
// Repère de la voiture : avant en -z, conducteur à gauche (x < 0), sol à y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { detail } from '../render/detail.js';
import { boiteHyper, tours, VMAX_BOITE } from '../player/boite.js';

const CX = -0.343; // axe du conducteur = milieu du combiné
/** œil du conducteur dans cet habitacle (controls.js, carSeatCam) */
export const OEIL = { x: CX, y: 1.05, z: 0.12 };
const PLANCHE = [0, 0.7, -0.5], VOLANT = [CX, 0.825, -0.335], INCLINE = -0.36;
const BUTEE = 1.9; // rad au volant à plein braquage

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const texture = (w, h, peindre, rx, ry) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; peindre(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
  return t;
};
// alcantara : grain fin et marbrures légères (graine fixe)
const alcantara = () => texture(256, 256, (g, w, h) => {
  g.fillStyle = '#5b5d64'; g.fillRect(0, 0, w, h);
  let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '70,72,78' : '10,10,12'},0.05)`; g.beginPath(); g.ellipse(r() * w, r() * h, 8 + r() * 26, 5 + r() * 12, r() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(90,92,98,0.16)' : 'rgba(0,0,0,0.2)'; g.fillRect(r() * w, r() * h, 1.4, 1.4); }
}, 7, 7);
// carbone : sergé 2 × 2
const carbone = () => texture(64, 64, (g) => {
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const chaine = (x + y) % 4 < 2, k = g.createLinearGradient(x * 8, y * 8, x * 8 + (chaine ? 0 : 8), y * 8 + (chaine ? 8 : 0));
    k.addColorStop(0, chaine ? '#26282c' : '#15161a'); k.addColorStop(0.5, chaine ? '#3f4248' : '#24262b'); k.addColorStop(1, chaine ? '#26282c' : '#15161a');
    g.fillStyle = k; g.fillRect(x * 8, y * 8, 8, 8);
  }
}, 22, 22);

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
// boudin de section aplatie le long d'une courbe (montants, longerons)
function boudin(pts, l, e, large) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V3(...p))), n = 10, L = V3(...large).normalize();
  return nappe(n, 12, (u, v) => {
    const p = c.getPoint(u), t = c.getTangent(u), a = L.clone().addScaledVector(t, -L.dot(t)).normalize(), b = t.cross(a), w = v * Math.PI * 2;
    const cs = Math.cos(w), sn = Math.sin(w), q = (x) => Math.sign(x) * Math.abs(x) ** 0.6;
    return [p.x + a.x * q(cs) * l / 2 + b.x * q(sn) * e / 2, p.y + a.y * q(cs) * l / 2 + b.y * q(sn) * e / 2, p.z + a.z * q(cs) * l / 2 + b.z * q(sn) * e / 2];
  });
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

function batir() {
  const A = [], C = [], M = [], F = [], N = [], S = []; // alcantara, carbone, métal, fil rouge, noir, sangles
  for (const s of [-1, 1]) {
    const pied = [s * 0.71, 0.84, -0.93], tete = [s * 0.5, 1.245, -0.31], bTete = [s * 0.545, 1.23, 0.42], bPied = [s * 0.735, 0.85, 0.62];
    A.push(boudin([pied, [s * 0.625, 1.03, -0.66], [s * 0.545, 1.185, -0.42], tete], 0.055, 0.035, [1, 0.45, 0]));
    // longeron de toit, d'un montant à l'autre, et montant arrière large
    A.push(boudin([[s * 0.505, 1.238, -0.36], [s * 0.548, 1.25, -0.05], [s * 0.556, 1.245, 0.2], [s * 0.545, 1.225, 0.55]], 0.085, 0.05, [1, 0.5, 0]));
    A.push(boudin([bTete, [s * 0.63, 1.08, 0.52], bPied], 0.2, 0.05, [0, 0.2, 1]));
    A.push(nappe(6, 6, (u, v) => { const z = 0.52 + u * 0.4, k = v; return [s * (0.75 - 0.2 * k ** 2), 0.3 + 0.95 * k - 0.06 * u * k, z]; })); // panneau de custode
    // portière : accoudoir en relief, insert de carbone, poignée
    const prof = [[0.885, 0.70], [0.875, 0.735], [0.80, 0.745], [0.70, 0.748], [0.665, 0.74], [0.645, 0.67], [0.61, 0.655], [0.575, 0.675], [0.54, 0.735], [0.42, 0.75], [0.2, 0.75]];
    const pc = new THREE.CatmullRomCurve3(prof.map(([y, x]) => V3(x, y, 0)), false, 'centripetal');
    const porte = (z, v, off = 0) => { const p = pc.getPoint(v), k = THREE.MathUtils.smoothstep(z, -0.82, -0.5) * (1 - THREE.MathUtils.smoothstep(z, 0.4, 0.62)); return [s * (0.75 - (0.75 - p.x) * (p.y > 0.86 ? 1 : k) - off), p.y, z]; };
    A.push(nappe(22, 34, (u, v) => porte(-0.95 + u * 1.6, v)));
    C.push(nappe(18, 6, (u, v) => porte(-0.5 + u * 0.92, 0.13 + v * 0.14, 0.004)));
    F.push(...couture([-0.9, -0.5, 0, 0.6].map((z) => [s * 0.705, 0.8875, z])), ...couture([-0.5, -0.1, 0.4].map((z) => porte(z, 0.58, 0.003))));
    M.push(pave(0.014, 0.022, 0.15, s * 0.725, 0.752, -0.3, 0.007));
    // baquet
    const b = siege(s * 0.343, 0.2);
    A.push(b.peau); C.push(b.coque); F.push(...b.fil); S.push(...b.sangle);
  }
  // ciel de toit bombé, traverse de pare-brise, cloison arrière et sa lunette
  A.push(nappe(10, 12, (u, v) => { const s = v * 2 - 1, z = -0.34 + u * 1.26; return [s * 0.56, 1.278 - 0.045 * s * s - 0.02 * (u * 2 - 1) ** 2 - 0.09 * Math.max(0, u - 0.7), z]; }));
  A.push(boudin([[-0.52, 1.243, -0.33], [0, 1.268, -0.36], [0.52, 1.243, -0.33]], 0.075, 0.035, [0, 0.3, 1]));
  A.push(pave(1.5, 0.72, 0.05, 0, 0.62, 0.92)); A.push(pave(1.16, 0.07, 0.05, 0, 1.2, 0.92));
  for (const s of [-1, 1]) A.push(pave(0.3, 0.32, 0.05, s * 0.5, 1.08, 0.92));
  // tunnel entre les baquets, sous le bout de la console
  A.push(pave(0.2, 0.26, 1.1, 0, 0.36, 0.38, 0.045)); C.push(pave(0.12, 0.012, 0.42, 0, 0.492, 0.2, 0.005));
  for (const s of [-1, 1]) F.push(...couture([[s * 0.08, 0.4915, -0.12], [s * 0.08, 0.4915, 0.86]]));
  N.push(pave(1.5, 0.02, 1.9, 0, 0.26, 0, 0.005), pave(1.46, 0.4, 0.03, 0, 0.45, -0.73, 0.01));
  // colonne de direction
  { const g = new THREE.CylinderGeometry(0.034, 0.05, 0.3, 18); g.rotateX(Math.PI / 2 + INCLINE); g.translate(CX, VOLANT[1] - 0.06, VOLANT[2] - 0.17); N.push(g); }
  // rétroviseur intérieur
  N.push(pave(0.23, 0.062, 0.022, 0, 1.18, -0.33, 0.02, 0.1)); { const g = new THREE.CylinderGeometry(0.007, 0.01, 0.07, 8); g.translate(0, 1.235, -0.34); N.push(g); }
  const fond = (l) => { const g = mergeGeometries(l.map((q) => (q.index ? q.toNonIndexed() : q.clone())).map((q) => { for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; })); return g; };
  return { A: fond(A), C: fond(C), M: fond(M), F: fond(F), N: fond(N), S: fond(S) };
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

let formes = null;
/** pieces = { planche, volant } (maillages du fichier) → { groupe, maj(dt, v, ctx) } */
export function creerHabitacle(pieces) {
  formes ??= batir();
  const groupe = new THREE.Group();
  const carbo = matiere({ map: carbone(), color: 0xffffff }, 0.35, 0.1);
  const alc = matiere({ map: alcantara(), color: detail.high ? 0x9a9a9a : 0xffffff }, 0.95, 0);
  const fil = matiere({ color: 0x8c1a1e, emissive: 0x7a0a0e, emissiveIntensity: 0.12 }, 0.7, 0);
  for (const [k, m] of [['A', alc], ['C', carbo], ['M', matiere({ color: 0xb8bcc2 }, 0.3, 0.9)], ['F', fil], ['N', matiere({ color: 0x1b1c20 }, 0.95, 0)], ['S', matiere({ color: 0x7c1418 }, 0.8, 0)]]) groupe.add(new THREE.Mesh(formes[k], m));
  // miroir : le ciel derrière, sans rendu de plus
  const glace = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.046), new THREE.MeshBasicMaterial({ color: 0x55606b, fog: false }));
  glace.position.set(0, 1.181, -0.3175); glace.rotation.x = 0.1; groupe.add(glace);

  const mat = matiereModele(pieces.planche.material), matV = matiereModele(pieces.volant.material);
  const planche = pieces.planche.clone(); planche.material = mat;
  const gp = new THREE.Group(); gp.position.set(...PLANCHE); gp.add(planche); groupe.add(gp);
  const volant = pieces.volant.clone(); volant.material = matV;
  const gv = new THREE.Group(), tourne = new THREE.Group(); gv.position.set(...VOLANT); gv.rotation.x = INCLINE; tourne.add(volant); gv.add(tourne); groupe.add(gv);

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
    mat.emissiveIntensity = matV.emissiveIntensity = 0.1 + nuit * 0.1; fil.emissiveIntensity = 0.12 + nuit * 1.1;
    glace.material.color.setHex(0x55606b).multiplyScalar(1 - 0.85 * Math.min(1, nuit));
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
