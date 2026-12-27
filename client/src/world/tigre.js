// LE TIGRE (27/12/2026, modèle de Polo : Meshy → tools/avions/tigre.py) : l'hélicoptère du jeu. Même interface que
// rafale.js. Cellule, rotor (4 pales, moyeu), rotor de queue et tourelle sont des pièces à part : ils tournent pour de vrai.
// À bord : place avant, à travers la VRAIE verrière du modèle (les vitres peintes s'effacent dans le shader, `VITRES`) ;
// planche PROVISOIRE à deux écrans, en attendant le cockpit que Polo prépare.
//   creerTigre() → groupe ; nez en −z, roues à y = 0, axe du rotor à x = z = 0, 1 unité = 1 m.
//   userData : animer(dt, { rotor, d }), setInterieur(on), tableau(dt, e), mains(), viser(direction monde), bouches(), gunMuzzles
import * as THREE from 'three';
import { detail } from '../render/detail.js';
import { chargerGlb } from '../render/glb.js';
import { creerViseur } from './viseur.js';

const FICHIERS = { pres: '/avions/tigre.glb', loin: '/avions/tigre-loin.glb' }, promesses = {};
const charger = (f) => (promesses[f] ??= chargerGlb(FICHIERS[f]).catch((e) => { console.warn('🚁 Tigre non chargé :', e?.message); promesses[f] = null; return null; }));
// relevé sur le modèle (tigre.py : axes.json)
export const AXES = { rotor: [0, 3.718, 0], queue: [0.579, 3.126, 6.994], canon: [0, 0.987, -4.467] }, BOUT = [0, 0.156, -1.70], REPOS = 0.262; // bout du canon depuis son axe ; il est modélisé relevé de 15°
export const OEIL_TIGRE = { x: 0, y: 2.17, z: -2.80 }, PANIERS = [[-1.64, 1.28, -0.9], [1.64, 1.28, -0.9]];
const R_ROTOR = 6.5, R_QUEUE = 1.33, TOURS = { rotor: 33.7, queue: 83 }; // rad/s

// vitres, en mètres : polygones convexes vus de côté (z, y), panneaux du toit et pare-brise (z0, z1)
const K = 7.42, cote = (P) => P.map(([x, y]) => [(x + 0.135) * K, (y + 0.301) * K]);
const VITRES = [cote([[-0.603, -0.053], [-0.563, 0.017], [-0.452, 0.034], [-0.452, -0.030], [-0.522, -0.094], [-0.573, -0.094]]), cote([[-0.434, 0.046], [-0.347, 0.099], [-0.262, 0.099], [-0.258, 0.047], [-0.320, -0.024], [-0.434, -0.024]])], TOIT = [[-0.616, -0.567], [-0.549, -0.461], [-0.443, -0.353]].map((p) => p.map((x) => (x + 0.135) * K));
const f = (v) => v.toFixed(4);
const dansVitre = VITRES.map((P) => P.map((a, i) => { const b = P[(i + 1) % P.length]; return `((${f(b[0] - a[0])}) * (p.y - (${f(a[1])})) - (${f(b[1] - a[1])}) * (p.z - (${f(a[0])})) < 0.0)`; }).join(' && ')).map((s) => `(${s})`).join(' || ');
const GLSL = `bool vitre(vec3 p) { float x = abs(p.x); if (p.y < 1.4 || p.z > 0.0 || p.z < -4.0) return false; if (x > 0.40 && x < 0.75) return ${dansVitre}; return x < 0.355 && p.y > 1.72 && (${TOIT.map(([a, b]) => `(p.z > ${f(a)} && p.z < ${f(b)})`).join(' || ')}); }`;

function matiere(src, dedans, o) {
  const std = detail.high, m = std ? src.clone() : new THREE.MeshLambertMaterial({ map: src.map, normalMap: src.normalMap, normalScale: src.normalScale }); if (std) m.envMapIntensity = 0.8; m.side = THREE.DoubleSide;
  m.defines = { ...(m.defines ?? {}), NO_SNOW: '' }; const uS = { value: o.scale.x }, uT = { value: o.position.clone() }, cellule = o.name === 'cellule';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uDedans: dedans, uTiS: uS, uTiT: uT });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTi; uniform float uTiS; uniform vec3 uTiT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTi = position * uTiS + uTiT;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vTi; uniform float uDedans; ${cellule ? GLSL : ''}`)
      .replace('#include <map_fragment>', `${cellule ? 'if (uDedans > 0.5 && vitre(vTi)) discard;' : ''}\n#include <map_fragment>\n${cellule ? 'if (uDedans > 0.5 && !gl_FrontFacing) diffuseColor.rgb = vec3(0.085, 0.092, 0.090) * (0.86 + 0.14 * step(0.06, fract(vTi.z * 2.3)));' : ''}`) // intérieur : garnissage sombre
      .replace('#include <opaque_fragment>', 'if (any(isnan(outgoingLight)) || any(isinf(outgoingLight))) outgoingLight = diffuseColor.rgb * 0.3; outgoingLight = clamp(outgoingLight, 0.0, 14.0);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `tigre|${std}|${cellule}`; return m;
}

// Rotor lancé : les pales s'effacent dans un disque flou, plus dense au moyeu, avec l'ombre des quatre pales qui file
function disque(R, normale) {
  const U = { uK: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Color(0x23262a) } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK, uA; uniform vec3 uC; varying vec2 vP; void main() { float r = length(vP); if (r > 1.0 || r < 0.1) discard; float a = atan(vP.y, vP.x) - uA, s = pow(0.5 + 0.5 * cos(a * 4.0), 6.0); float o = uK * (0.10 + 0.20 * s) * (1.0 - smoothstep(0.97, 1.0, r)) * mix(1.3, 0.8, r); gl_FragColor = vec4(uC, o);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  if (normale === 'y') m.rotation.x = -Math.PI / 2; else m.rotation.y = Math.PI / 2; m.renderOrder = 4; Object.assign(m.userData, { noShadow: true, noCull: true }); m.visible = false; return { m, U };
}

// ---------- planche provisoire : casquette, deux écrans, manche à droite, pas général à gauche ; tout depuis l'œil
function creerPlanche() {
  const g = new THREE.Group(), noir = new THREE.MeshLambertMaterial({ color: 0x1d2022 }), gris = new THREE.MeshLambertMaterial({ color: 0x33383b }); for (const m of [noir, gris]) m.defines = { NO_SNOW: '' };
  const b = (w, h, d, x, y, z, m = noir, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; g.add(o); return o; };
  b(0.62, 0.30, 0.06, 0, -0.44, -0.66, gris, -0.32); b(0.66, 0.025, 0.15, 0, -0.272, -0.655, noir, -0.06); b(0.16, 0.26, 0.09, 0, -0.74, -0.58, noir, -0.2);
  for (const c of [-1, 1]) { b(0.13, 0.05, 0.75, c * 0.34, -0.60, -0.18, gris); b(0.02, 0.012, 0.6, c * 0.275, -0.57, -0.2, noir); }
  b(0.44, 0.07, 0.42, 0, -0.80, -0.05, new THREE.MeshLambertMaterial({ color: 0x3c4136 }));
  const ecran = (x) => { const c = document.createElement('canvas'); c.width = 300; c.height = 260; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const o = new THREE.Mesh(new THREE.PlaneGeometry(0.245, 0.212), new THREE.MeshBasicMaterial({ map: t, toneMapped: false, fog: false })); o.position.set(x, -0.445, -0.615); o.rotation.x = -0.32; g.add(o); return { c, x: c.getContext('2d'), t }; };
  const E = [ecran(-0.145), ecran(0.145)], levier = (x, z, h) => { const p = new THREE.Group(), t = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, h, 10).translate(0, h / 2, 0), gris), k = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.075, 4, 12).translate(0, h + 0.03, 0), noir); p.add(t, k); p.position.set(x, -0.575, z); g.add(p); return p; };
  const manche = levier(0.335, -0.36, 0.10), pas = levier(-0.335, -0.30, 0.09); pas.rotation.x = -0.9;
  const viseur = creerViseur({ arme: 'ROQ.', seuil: 0.06 }); g.add(viseur.groupe); g.traverse((o) => { o.frustumCulled = false; Object.assign(o.userData, { noShadow: true, noCull: true }); });
  let te = 9; const v = new THREE.Vector3(), prise = { l: [0, 0, 0], r: [0, 0, 0], axe: [1, 0, 0], axeR: [0, 1, 0] };
  const cadran = (X, titre) => { X.fillStyle = '#05100c'; X.fillRect(0, 0, 300, 260); X.strokeStyle = '#1f6d4c'; X.strokeRect(5, 5, 290, 250); X.fillStyle = '#69f0ae'; X.font = '700 17px monospace'; X.textAlign = 'center'; X.fillText(titre, 150, 28); };
  return { g, maj(dt, e) {
    manche.rotation.x += (-(e.cmd?.tangage ?? 0) * -0.25 - manche.rotation.x) * Math.min(1, dt * 9); manche.rotation.z += (-(e.cmd?.roulis ?? 0) * 0.25 - manche.rotation.z) * Math.min(1, dt * 9); pas.rotation.x += (-0.9 + (e.cmd?.collectif ?? 0) * 0.28 - pas.rotation.x) * Math.min(1, dt * 6);
    viseur.maj(dt, e); if ((te += dt) < 0.12) return; te = 0;
    { const X = E[0].x; cadran(X, 'ROTOR'); const n = e.rotor ?? 0, l = e.gaz ?? 0; for (const [x, k, t] of [[85, n, 'TOURS'], [215, l, 'COUPLE']]) { X.lineWidth = 13; X.strokeStyle = '#12382a'; X.beginPath(); X.arc(x, 118, 45, 2.4, 7.0); X.stroke(); X.strokeStyle = k > 0.93 && t === 'COUPLE' ? '#ffb040' : '#69f0ae'; X.beginPath(); X.arc(x, 118, 45, 2.4, 2.4 + 4.6 * k); X.stroke(); X.font = '700 24px monospace'; X.fillText(Math.round(k * 100), x, 127); X.font = '14px monospace'; X.fillText(t, x, 184); } X.lineWidth = 2; X.font = '700 18px monospace'; X.fillText(`ROQUETTES ${e.bombe ? 'PRÊTES' : '…'}`, 150, 232); E[0].t.needsUpdate = true; }
    { const X = E[1].x; cadran(X, `CAP ${String(Math.round(((-(e.cap ?? 0) * 180) / Math.PI % 360 + 360) % 360)).padStart(3, '0')}`); X.save(); X.beginPath(); X.rect(60, 42, 180, 150); X.clip(); X.translate(150, 117); X.rotate(e.roulis ?? 0); X.translate(0, (e.tangage ?? 0) * 190); X.fillStyle = '#2f6fb0'; X.fillRect(-200, -300, 400, 300); X.fillStyle = '#7a4f28'; X.fillRect(-200, 0, 400, 300); X.fillStyle = '#fff'; X.fillRect(-200, -1, 400, 2); for (const d of [-20, -10, 10, 20]) X.fillRect(-22, -d * 3.3, 44, 1.5); X.restore(); X.fillStyle = '#ffd34d'; X.fillRect(105, 116, 30, 3); X.fillRect(165, 116, 30, 3); X.fillStyle = '#69f0ae'; X.font = '700 19px monospace'; X.fillText(`${Math.round((e.vitesse ?? 0) * 3.6)} KM/H   ${Math.round(e.alt ?? 0)} M`, 150, 226); E[1].t.needsUpdate = true; }
  }, mains() { g.updateWorldMatrix(true, true); v.set(0, 0.125, 0).applyMatrix4(pas.matrixWorld).toArray(prise.l); v.set(0, 0.125, 0).applyMatrix4(manche.matrixWorld).toArray(prise.r); v.set(0.2, 1, 0).transformDirection(pas.matrixWorld).toArray(prise.axe); v.set(-0.1, 1, -0.1).transformDirection(manche.matrixWorld).toArray(prise.axeR); return prise; } };
}

export function creerTigre() {
  const groupe = new THREE.Group(), dedans = { value: 0 }, A = { rotor: new THREE.Group(), queue: new THREE.Group(), canon: new THREE.Group() }, tube = new THREE.Group(); for (const k in A) { A[k].position.set(...AXES[k]); groupe.add(A[k]); } A.canon.add(tube); A.canon.rotation.order = 'YXZ';
  const D = disque(R_ROTOR, 'y'), Q = disque(R_QUEUE, 'x'); D.m.position.set(0, AXES.rotor[1] + 0.05, 0); Q.m.position.set(...AXES.queue); groupe.add(D.m, Q.m);
  let pres = null, loin = null, proche = false, bord = false, planche = null, regime = 0, a = 0, b = 0; const dem = {}, mats = { rotor: null, queue: null }, but = [0, 0];
  const piece = (M, n) => { const o = M[n].clone(); o.material = matiere(M[n].material, dedans, M[n]); o.castShadow = o.receiveShadow = true; return o; };
  const voir = () => { if (pres) pres.visible = proche || !loin; if (loin) loin.visible = !(pres && proche); for (const k of ['rotor', 'queue', 'canon']) A[k].visible = !!pres && proche; };
  const chargerPres = () => (dem.pres ??= charger('pres').then((M) => {
    if (!M) { dem.pres = null; return false; } pres = new THREE.Group(); pres.add(piece(M, 'cellule')); groupe.add(pres);
    for (const k of ['rotor', 'queue']) { const o = piece(M, k); o.material.transparent = true; mats[k] = o.material; A[k].add(o); } tube.add(piece(M, 'canon')); voir(); return true;
  }));
  const chargerLoin = () => (dem.loin ??= charger('loin').then((M) => { if (!M) { dem.loin = null; return false; } loin = new THREE.Group(); loin.add(piece(M, 'cellule')); groupe.add(loin); voir(); return true; }));
  const v = new THREE.Vector3(), q = new THREE.Quaternion();
  Object.assign(groupe.userData, {
    /** rotor : régime 0..1 ; d : distance à l'œil */
    animer(dt, { rotor = 0, d = 0 }) {
      if (d < 1500) { chargerLoin(); if (d < 220) chargerPres(); } const p = d < (proche ? 200 : 180); if (p !== proche) { proche = p; voir(); }
      regime += Math.max(-dt / 6, Math.min(dt / 2.5, rotor - regime)); if (d > 2500) return;
      a = (a + dt * TOURS.rotor * regime * regime) % (Math.PI * 2); b = (b + dt * TOURS.queue * regime * regime) % (Math.PI * 2); A.rotor.rotation.y = a; A.queue.rotation.x = b;
      const k = Math.max(0, (regime - 0.35) / 0.65); D.U.uK.value = Q.U.uK.value = k; D.m.visible = Q.m.visible = k > 0.01; D.U.uA.value = a * 0.13; Q.U.uA.value = b * 0.11; // (le disque tourne lentement : l'œil voit un battement, pas un mixeur)
      if (mats.rotor) mats.rotor.opacity = mats.queue.opacity = 1 - 0.72 * k;
      const c = 1 - Math.exp(-9 * dt); A.canon.rotation.y += (but[0] - A.canon.rotation.y) * c; tube.rotation.x += (but[1] - REPOS - tube.rotation.x) * c;
    },
    /** la tourelle suit cette direction du monde (null = droit devant) ; rend la direction vraiment tenue */
    viser(dir) { if (!dir) { but[0] = but[1] = 0; return null; } v.copy(dir).applyQuaternion(q.copy(groupe.quaternion).invert()); but[0] = Math.max(-1.6, Math.min(1.6, Math.atan2(-v.x, -v.z))); but[1] = Math.max(-0.75, Math.min(0.42, Math.asin(Math.max(-1, Math.min(1, v.y / (v.length() || 1)))))); return dir.set(-Math.sin(but[0]) * Math.cos(but[1]), Math.sin(but[1]), -Math.cos(but[0]) * Math.cos(but[1])).applyQuaternion(groupe.quaternion); },
    bouches: () => { groupe.updateMatrix(); groupe.updateMatrixWorld(true); return [tube.localToWorld(new THREE.Vector3(...BOUT))]; },
    gunMuzzles: [new THREE.Vector3(AXES.canon[0], AXES.canon[1], AXES.canon[2] - 1.7)],
    setInterieur(on) { if (on && !planche) { planche = creerPlanche(); planche.g.position.set(OEIL_TIGRE.x, OEIL_TIGRE.y, OEIL_TIGRE.z); groupe.add(planche.g); } bord = on; dedans.value = on && pres ? 1 : 0; if (planche) planche.g.visible = on; },
    tableau(dt, e) { if (bord) { dedans.value = pres ? 1 : 0; planche.maj(dt, e); } }, mains: () => (bord ? planche.mains() : null),
    charger: () => Promise.all([chargerLoin(), chargerPres()]).then((r) => { proche = true; voir(); return r; }),
  });
  Object.defineProperty(groupe.userData, 'tigre', { get: () => ({ pres: !!pres, loin: !!loin, proche, regime, bord }) }); return groupe;
}
