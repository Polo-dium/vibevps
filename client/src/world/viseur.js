// VISEUR DE CASQUE du Rafale (24/12/2026, demande de Polo : « l'affichage tête haute
// doit suivre le regard »). Où que le pilote tourne la tête, il garde vitesse,
// altitude, charge et cap du regard (panneau accroché à la tête) ; l'horizon, l'échelle
// de tangage, le vecteur vitesse et la croix du canon restent, eux, posés sur le VRAI
// monde : ce sont des traits en volume autour de l'œil, coupés aux bords du viseur par
// le shader — aucun redessin, ils ne traînent jamais derrière la tête.
// Regard vers la planche de bord : tout s'efface, on lit les écrans.
import { mach } from '../player/vol.js';
import * as THREE from 'three';
import { state } from '../state.js';
import { cadrans } from './fort/fleurRegles.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { detail } from '../render/detail.js';

const D = 0.62, L = 0.5, H = 0.42, PX = 640, PY = Math.round(PX * H / L); // distance à l'œil, panneau, toile
const E = 0.0024; // épaisseur d'un trait
// palier Élevé : l'étalonnage pâlit les verts vifs, illisibles sur un ciel clair — un vert
// plus soutenu ; partout, un liseré sombre sous chaque trait
const vert = () => (detail.high ? '#00b45a' : '#2bff8e');
let gras = 0;
const rad = (d) => (d * Math.PI) / 180;

// un trait = un rectangle fin sur le plan z = −D
function trait(x0, y0, x1, y1, e = E) {
  const l = Math.hypot(x1 - x0, y1 - y0), b = e < 0.002 ? gras * 0.3 : gras; // (liseré fin sur les chiffres)
  return new THREE.PlaneGeometry(l + e * 0.6 + b, e + b).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, -D);
}
const cercle = (r, n = 20, e = E) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; return trait(Math.cos(a) * r, Math.sin(a) * r, Math.cos(b) * r, Math.sin(b) * r, e); });
// chiffres en bâtonnets : segments a b c d e f g
const SEG = { a: [0, 2, 1, 2], b: [1, 1, 1, 2], c: [1, 0, 1, 1], d: [0, 0, 1, 0], e: [0, 0, 0, 1], f: [0, 1, 0, 2], g: [0, 1, 1, 1] };
const CHIFFRES = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
function nombre(n, cx, cy, h = 0.0155) {
  const s = String(n), w = h * 0.5, pas = w * 1.7, x0 = cx - ((s.length - 1) * pas + w) / 2;
  return [...s].flatMap((c, i) => [...CHIFFRES[+c]].map((k) => { const [a, b, u, v] = SEG[k]; return trait(x0 + i * pas + a * w, cy + (b / 2 - 0.5) * h, x0 + i * pas + u * w, cy + (v / 2 - 0.5) * h, 0.0019); }));
}

// matière des traits « dans le monde » : fenêtre du viseur, en angles depuis l'œil
function matiereTraits(uK) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
  m.defines = { NO_SNOW: '' };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uK = uK;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOeil;').replace('#include <project_vertex>', '#include <project_vertex>\nvOeil = mvPosition.xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOeil; uniform float uK;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 a = abs( vOeil.xy ) / max( 1e-3, - vOeil.z );
        diffuseColor.a *= uK * step( vOeil.z, 0.0 ) * ( 1.0 - smoothstep( 0.27, 0.3, a.x ) ) * ( 1.0 - smoothstep( 0.235, 0.26, a.y ) ); }`);
  };
  m.customProgramCacheKey = () => 'viseur';
  return m;
}

/** `groupe` : à poser sur l'ŒIL du pilote, dans le repère de l'avion ; `arme` : ce que lâche le second bouton ;
 *  `seuil` : regard baissé (rad) à partir duquel tout s'efface (planche plus haute = plus tôt) */
export function creerViseur({ arme = 'BOMBE', seuil = 0.3 } = {}) {
  const groupe = new THREE.Group(); groupe.name = 'rafale-viseur';
  const uK = { value: 1 }, mat = matiereTraits(uK);
  const teinter = (g, hex, a) => { const c = new THREE.Color(hex), n = g.attributes.position.count, t = new Float32Array(n * 4); for (let i = 0; i < n; i++) t.set([c.r, c.g, c.b, a], i * 4); g.setAttribute('color', new THREE.BufferAttribute(t, 4)); return g; };
  // (dessiné deux fois : le liseré d'abord, puis le trait)
  const maille = (faire, ordre = 8) => {
    gras = 0.0032; const fond = teinter(mergeGeometries(faire()), '#00150a', 0.5); gras = 0; const trait = teinter(mergeGeometries(faire()), vert(), 1);
    const m = new THREE.Mesh(mergeGeometries([fond, trait]), mat); m.renderOrder = ordre; groupe.add(m); return m; };

  // échelle de tangage : un barreau tous les 5°, pointillés sous l'horizon
  const barreaux = () => { const tous = [];
  for (let d = -85; d <= 85; d += 5) {
    const w = d === 0 ? 0.2 : d % 10 ? 0.036 : 0.066, t = 0.034, l = [];
    for (const s of [-1, 1]) {
      if (d < 0) { const n = Math.round(w / 0.012); for (let i = 0; i < n; i++) l.push(trait(s * (t + (i * w) / n), 0, s * (t + ((i + 0.58) * w) / n), 0)); }
      else l.push(trait(s * t, 0, s * (t + w), 0));
      if (d) { l.push(trait(s * (t + w), 0, s * (t + w), Math.sign(-d) * 0.007)); if (d % 10 === 0) l.push(...nombre(Math.abs(d), s * (t + w + 0.02), 0)); }
    }
    tous.push(...l.map((g) => g.rotateX(rad(d))));
  }
  return tous; };
  const echelle = maille(barreaux);
  // vecteur vitesse : là où l'avion va vraiment
  const vecteur = maille(() => [...cercle(0.0072), trait(-0.0072, 0, -0.0195, 0), trait(0.0072, 0, 0.0195, 0), trait(0, 0.0072, 0, 0.0142)]);
  // croix du canon, sur l'axe de l'avion ; son cercle pendant le tir
  const canon = maille(() => [trait(-0.0062, 0, 0.0062, 0), trait(0, -0.0062, 0, 0.0062)]), cible = maille(() => cercle(0.025, 28));

  // panneau accroché à la tête
  const c = document.createElement('canvas'); c.width = PX; c.height = PY;
  const g = c.getContext('2d'), tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter;
  const panneau = new THREE.Mesh(new THREE.PlaneGeometry(L, H).translate(0, 0, -D), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
  panneau.material.defines = { NO_SNOW: '' }; panneau.renderOrder = 9; groupe.add(panneau);

  const eul = new THREE.Euler(), inv = new THREE.Quaternion(), tete = new THREE.Quaternion(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), AV = new THREE.Vector3(0, 0, -1);
  const nb = (n, k = 3) => String(Math.max(0, Math.round(n))).padStart(k, '0');
  let t = 1;

  function dessiner({ vitesse, alt, gaz, bombe, G = 1, alerte }, cap, nez) {
    const X = PX / 2, Y0 = PY / 2;
    g.clearRect(0, 0, PX, PY);
    g.strokeStyle = g.fillStyle = vert(); g.lineWidth = 3; g.shadowColor = 'rgba(0,18,9,0.95)'; g.shadowBlur = 6; g.lineCap = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
    // cap du regard
    g.save(); g.beginPath(); g.rect(PX * 0.24, 0, PX * 0.52, 64); g.clip(); g.font = '700 22px ui-monospace, Menlo, monospace';
    for (let k = -4; k <= 4; k++) {
      const d = Math.round(cap / 10) * 10 + k * 10, x = X + (d - cap) * 7.4, w = ((d % 360) + 360) % 360;
      g.beginPath(); g.moveTo(x, 44); g.lineTo(x, w % 30 ? 38 : 33); g.stroke();
      if (w % 30 === 0) g.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'O' }[w] ?? String(w / 10).padStart(2, '0'), x, 20);
    }
    g.restore(); g.beginPath(); g.moveTo(X, 48); g.lineTo(X - 7, 58); g.lineTo(X + 7, 58); g.closePath(); g.stroke();
    // vitesse (km/h) à gauche, altitude (m) à droite
    g.font = '700 31px ui-monospace, Menlo, monospace';
    const fou = state.cadransFous == null ? null : cadrans(state.cadransFous, alt, vitesse); // (acte II du fort : les cadrans mentent, l'avion non)
    g.strokeRect(6, Y0 - 64, 88, 42); g.fillText(nb(fou ? fou.vit : vitesse * 3.6), 50, Y0 - 41, 84);
    g.strokeRect(PX - 94, Y0 - 64, 88, 42); g.fillText(nb(fou ? fou.alt : alt), PX - 50, Y0 - 41, 84);
    // charge : encadrée et doublée d'un avertissement quand le voile arrive
    g.font = '700 29px ui-monospace, Menlo, monospace';
    g.fillText(`${G < 0 ? '−' : ''}${Math.abs(G).toFixed(1).replace('.', ',')} G`, 50, Y0 + 34);
    { const M = mach(vitesse, Math.max(0, alt)); if (M >= 0.8) g.fillText(`M ${M.toFixed(2).replace('.', ',')}`, 50, Y0 + 66); } // (vol.js)
    if (alerte) { g.strokeRect(4, Y0 + 14, 94, 40); g.font = '800 34px ui-monospace, Menlo, monospace'; g.fillText('RELÂCHE', X, Y0 - 104); }
    g.font = '700 19px ui-monospace, Menlo, monospace';
    g.fillText(fou ? fou.uVit : 'KM/H', 53, Y0 - 10, 96); g.fillText(fou ? fou.uAlt : 'M', PX - 53, Y0 - 10, 98);
    g.fillText(gaz > 0.9 ? 'PC' : `GAZ ${Math.round(gaz * 100)}`, 62, PY - 104); g.fillText(bombe ? arme : `${arme} ···`, PX - 66, PY - 104);
    // tête tournée : une flèche rappelle où est le nez de l'avion
    if (nez) {
      g.save(); g.translate(X + nez[0] * 205, Y0 - nez[1] * 150); g.rotate(Math.atan2(-nez[1], nez[0]));
      g.beginPath(); g.moveTo(16, 0); g.lineTo(-6, -10); g.lineTo(-6, 10); g.closePath(); g.stroke(); g.restore();
      g.fillText('NEZ', X + nez[0] * 165, Y0 - nez[1] * 118);
    }
    tx.needsUpdate = true;
  }

  return {
    groupe,
    /** e.q : l'avion ; e.regard : la caméra (quaternions du monde) ; e.tete : l'œil, décalé par les G */
    maj(dt, e) {
      inv.copy(e.q).invert(); tete.copy(inv).multiply(e.regard ?? e.q);
      if (e.tete) groupe.position.copy(e.tete);
      panneau.quaternion.copy(tete);
      // vers la planche de bord : on s'efface
      eul.setFromQuaternion(tete, 'YXZ');
      const bas = Math.max(0, Math.min(1, (-eul.x - seuil) / 0.16)) * (Math.abs(eul.y) < 1.9 ? 1 : 0), k = 1 - bas;
      uK.value = k; panneau.material.opacity = k; groupe.visible = k > 0.01;
      eul.setFromQuaternion(e.regard ?? e.q, 'YXZ');
      echelle.quaternion.setFromAxisAngle(Y, eul.y).premultiply(inv);
      const file = e.vitesse > 8 && e.vel && v.copy(e.vel).normalize().applyQuaternion(inv).z < -0.2;
      vecteur.visible = Boolean(file);
      if (file) vecteur.quaternion.setFromUnitVectors(AV, v);
      cible.visible = Boolean(e.tir);
      t += dt;
      if (t < 1 / 20 || !groupe.visible) return;
      t = 0;
      // où est le nez, vu de la tête ?
      v.set(0, 0, -1).applyQuaternion(tete.copy(inv).multiply(e.regard ?? e.q).invert());
      const r = Math.hypot(v.x, v.y), loin = Math.acos(Math.max(-1, Math.min(1, -v.z)));
      dessiner(e, ((-eul.y * 180 / Math.PI) % 360 + 360) % 360, loin > 0.33 && r > 1e-3 ? [v.x / r, v.y / r] : null);
    },
  };
}
