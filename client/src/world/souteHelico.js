// LA SOUTE DE L'HÉLICOPTÈRE DE POLICE (29/12/2026), dessinée seulement pour qui s'y trouve : le modèle a ses sièges, mais
// une coque brute autour. Plancher de tôle larmée, parois matelassées, banquette du fond, mains courantes, percée des
// deux portes ouvertes (z −2,05 à −0,65, y 1,33 à 2,78, relevées sur le modèle). Un seul maillage, couleurs de sommets.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const Z0 = -2.05, Z1 = -0.65, ZF = 0.62, SOL = 1.33, HAUT = 2.79, X = 0.98; // porte : Z0..Z1 ; fond : ZF
let geo = null, mat = null;

function larmee() { // tôle larmée et capiton dans une seule image : moitié basse, moitié haute
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#8b8e92'; g.fillRect(0, 256, 256, 256); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.save(); g.translate(16 + x * 32, 272 + y * 32); g.rotate((x + y) % 2 ? 0.78 : -0.78); g.fillStyle = '#6b6e72'; g.fillRect(-11, -2, 22, 6); g.fillStyle = '#c3c6ca'; g.fillRect(-11, -4, 22, 5); g.restore(); }
  g.fillStyle = '#b9bcc0'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const d = g.createRadialGradient(32 + x * 64, 28 + y * 64, 4, 32 + x * 64, 32 + y * 64, 44); d.addColorStop(0, '#dcdee1'); d.addColorStop(1, '#8d9095'); g.fillStyle = d; g.fillRect(x * 64 + 1, y * 64 + 1, 62, 62); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function batir() {
  const L = [], teinte = (G, c, uv) => { const n = G.attributes.position.count, a = new Float32Array(n * 3), C = new THREE.Color(c); for (let i = 0; i < n; i++) C.toArray(a, i * 3); G.setAttribute('color', new THREE.BufferAttribute(a, 3)); const U = G.attributes.uv; for (let i = 0; i < n; i++) if (uv) U.setXY(i, U.getX(i) * uv[0], uv[2] + U.getY(i) * uv[1]); else U.setXY(i, 0.12, 0.9); L.push(G.toNonIndexed()); };
  const boite = (x0, x1, y0, y1, z0, z1, c, uv = null) => { const G = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); G.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); teinte(G, c, uv); };
  const tube = (a, b, r, c) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), G = new THREE.CylinderGeometry(r, r, A.distanceTo(B), 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); G.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); teinte(G, c); };
  const sol = 0x8a8f96, paroi = 0x7f8791, fonce = 0x34383e, bord = 0xd8b431;
  boite(-X, X, SOL - 0.05, SOL, Z0 - 0.5, ZF, sol, [2, 0.496, 0.002]);
  boite(-X, X, HAUT, HAUT + 0.05, Z0 - 0.1, ZF, paroi, [2, 0.49, 0.505]);
  boite(-X, X, SOL, HAUT, ZF, ZF + 0.05, paroi, [2, 0.49, 0.505]);
  for (const s of [-1, 1]) {
    const e = (a, b) => (s < 0 ? [-b, -a] : [a, b]), [p0, p1] = e(X - 0.03, X + 0.04), [m0, m1] = e(X - 0.06, X + 0.13), [r0, r1] = e(X - 0.03, X + 0.07);
    boite(p0, p1, SOL, HAUT, Z1 + 0.05, ZF, paroi, [1.4, 0.49, 0.505]); // paroi derrière la porte
    boite(m0, m1, SOL, HAUT, Z1, Z1 + 0.07, fonce); boite(m0, m1, SOL, HAUT, Z0 - 0.06, Z0, fonce); // montants
    boite(r0, r1, SOL - 0.02, SOL + 0.02, Z0, Z1, bord); boite(m0, m1, HAUT - 0.07, HAUT + 0.02, Z0, Z1, fonce); // seuil jaune, linteau
    tube([s * (X - 0.09), 1.75, Z1 + 0.03], [s * (X - 0.09), 2.5, Z1 + 0.03], 0.018, bord); tube([s * (X - 0.09), 1.75, Z0 - 0.02], [s * (X - 0.09), 2.4, Z0 - 0.02], 0.018, bord); // poignées
    boite(...e(X - 0.05, X - 0.032), 2.02, 2.42, -0.38, 0.12, 0x10151b); boite(...e(X - 0.056, X - 0.03), 1.98, 2.02, -0.42, 0.16, fonce); boite(...e(X - 0.056, X - 0.03), 2.42, 2.46, -0.42, 0.16, fonce); // hublot aveugle
    tube([s * 0.62, HAUT - 0.06, Z0 + 0.1], [s * 0.62, HAUT - 0.06, ZF - 0.1], 0.014, 0xb9bcc0); // main courante
  }
  boite(-0.85, 0.85, SOL + 0.36, SOL + 0.46, ZF - 0.5, ZF - 0.02, 0x1f3f7a); boite(-0.85, 0.85, SOL + 0.46, SOL + 1.0, ZF - 0.12, ZF - 0.02, 0x1f3f7a); boite(-0.8, 0.8, SOL, SOL + 0.36, ZF - 0.42, ZF - 0.08, fonce); // banquette
  for (const x of [-0.42, 0.42]) { boite(x - 0.03, x + 0.03, SOL + 0.46, SOL + 0.99, ZF - 0.135, ZF - 0.115, 0x9aa0a6); boite(x - 0.05, x + 0.05, SOL + 0.46, SOL + 0.5, ZF - 0.36, ZF - 0.28, 0xc9ccd0); }
  boite(0.42, 0.8, SOL, SOL + 0.26, -0.42, -0.08, 0xc23326); boite(0.55, 0.67, SOL + 0.26, SOL + 0.264, -0.31, -0.19, 0xf2f2f2); // trousse de secours
  const G = mergeGeometries(L); for (const g of L) g.dispose(); return G;
}
export function creerSoute() {
  geo ??= batir(); mat ??= (() => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: larmee(), emissive: 0x0b0d10 }); m.defines = { NO_SNOW: '' }; return m; })();
  const m = new THREE.Mesh(geo, mat); m.name = 'police-soute'; Object.assign(m.userData, { noShadow: true, noCull: true, noTile: true }); return m;
}
