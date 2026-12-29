// LE TIGRE (27/12/2026, modèle de Polo : Meshy → tools/avions/tigre.py) : l'hélicoptère du jeu. Même interface que
// rafale.js. Cellule, rotor (4 pales, moyeu), rotor de queue et tourelle sont des pièces à part : ils tournent pour de vrai.
// À bord : place avant, à travers la VRAIE verrière du modèle (les vitres peintes s'effacent dans le shader, `VITRES`) ;
// poste de pilotage de Polo dans tigreCockpit.js.
//   creerTigre() → groupe ; nez en −z, roues à y = 0, axe du rotor à x = z = 0, 1 unité = 1 m.
//   userData : animer(dt, { rotor, d }), setInterieur(on), tableau(dt, e), mains(), viser(direction monde), bouches(), gunMuzzles
import * as THREE from 'three';
import { detail } from '../render/detail.js';
import { chargerGlb } from '../render/glb.js';
import { creerCockpitTigre } from './tigreCockpit.js';
import { SIEGES } from '../../../shared/equipage.js';
import { piloteAuPoste, verreDehors } from './piloteBord.js';

const FICHIERS = { pres: '/avions/tigre.glb', loin: '/avions/tigre-loin.glb' }, promesses = {};
const charger = (f) => (promesses[f] ??= chargerGlb(FICHIERS[f]).catch((e) => { console.warn('🚁 Tigre non chargé :', e?.message); promesses[f] = null; return null; }));
// relevé sur le modèle (tigre.py : axes.json)
export const AXES = { rotor: [0, 3.718, 0], queue: [0.579, 3.126, 6.994], canon: [0, 0.987, -4.467] }, BOUT = [0, 0.156, -1.70], REPOS = 0.262; // bout du canon depuis son axe ; il est modélisé relevé de 15°
export const OEIL_TIGRE = { x: 0, y: 2.17, z: -2.80 }, PANIERS = [[-1.64, 1.28, -0.9], [1.64, 1.28, -0.9]];
const ARRIERE = SIEGES[2][0].oeil, R_ROTOR = 6.5, R_QUEUE = 1.33, TOURS = { rotor: 33.7, queue: 83 }; // rad/s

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

/** la même coque, dont on ne garde que les vitres : le verre vu de dehors */
function vitrage(M) {
  const o = M.clone(), uS = { value: M.scale.x }, uT = { value: M.position.clone() }, m = o.material = verreDehors(0xcfe0ea, 0.12, 0.5), f0 = m.onBeforeCompile; o.renderOrder = 5; o.castShadow = o.receiveShadow = false; o.userData = { noShadow: true };
  m.onBeforeCompile = (sh) => { f0(sh); Object.assign(sh.uniforms, { uTiS: uS, uTiT: uT }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTi; uniform float uTiS; uniform vec3 uTiT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTi = position * uTiS + uTiT;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vTi; ${GLSL}`).replace('#include <map_fragment>', 'if (!vitre(vTi)) discard;'); };
  m.customProgramCacheKey = () => 'tigre-verre'; return o;
}

// Rotor lancé : les pales s'effacent dans un disque flou, plus dense au moyeu, avec l'ombre des quatre pales qui file
export function disque(R, normale) {
  const U = { uK: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Color(0x23262a) } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK, uA; uniform vec3 uC; varying vec2 vP; void main() { float r = length(vP); if (r > 1.0 || r < 0.1) discard; float a = atan(vP.y, vP.x) - uA, s = pow(0.5 + 0.5 * cos(a * 4.0), 6.0); float o = uK * (0.10 + 0.20 * s) * (1.0 - smoothstep(0.97, 1.0, r)) * mix(1.3, 0.8, r); gl_FragColor = vec4(uC, o);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  if (normale === 'y') m.rotation.x = -Math.PI / 2; else m.rotation.y = Math.PI / 2; m.renderOrder = 4; Object.assign(m.userData, { noShadow: true, noCull: true }); m.visible = false; return { m, U };
}

export function creerTigre() {
  const groupe = new THREE.Group(), dedans = { value: 0 }, A = { rotor: new THREE.Group(), queue: new THREE.Group(), canon: new THREE.Group() }, tube = new THREE.Group(); for (const k in A) { A[k].position.set(...AXES[k]); groupe.add(A[k]); } A.canon.add(tube); A.canon.rotation.order = 'YXZ';
  const D = disque(R_ROTOR, 'y'), Q = disque(R_QUEUE, 'x'); D.m.position.set(0, AXES.rotor[1] + 0.05, 0); Q.m.position.set(...AXES.queue); groupe.add(D.m, Q.m);
  let pres = null, loin = null, proche = false, bord = false, planche = null, regime = 0, a = 0, b = 0; const dem = {}, mats = { rotor: null, queue: null }, but = [0, 0];
  const piece = (M, n) => { const o = M[n].clone(); o.material = matiere(M[n].material, dedans, M[n]); o.castShadow = o.receiveShadow = true; return o; };
  const voir = () => { if (pres) pres.visible = proche || !loin; if (loin) loin.visible = !(pres && proche); for (const k of ['rotor', 'queue', 'canon']) A[k].visible = !!pres && proche; };
  const chargerPres = () => (dem.pres ??= charger('pres').then((M) => {
    if (!M) { dem.pres = null; return false; } pres = new THREE.Group(); pres.add(piece(M, 'cellule'), verre = vitrage(M.cellule)); verre.visible = false; groupe.add(pres);
    for (const k of ['rotor', 'queue']) { const o = piece(M, k); o.material.transparent = true; mats[k] = o.material; A[k].add(o); } tube.add(piece(M, 'canon')); voir(); return true;
  }));
  const chargerLoin = () => (dem.loin ??= charger('loin').then((M) => { if (!M) { dem.loin = null; return false; } loin = new THREE.Group(); loin.add(piece(M, 'cellule')); groupe.add(loin); voir(); return true; }));
  const v = new THREE.Vector3(), q = new THREE.Quaternion(); let tireur = false, arriere = null, vitre = false, homme = null, verre = null;
  const poste = () => { if (!planche) { planche = creerCockpitTigre(); planche.groupe.position.set(OEIL_TIGRE.x, OEIL_TIGRE.y, OEIL_TIGRE.z); groupe.add(planche.groupe); } };
  /** occupé, vu de dehors : les vitres peintes s'effacent (piloteBord.js) */
  function vitrer(on, dt) { if (on) poste(); if (on && !homme) homme = piloteAuPoste(groupe, OEIL_TIGRE, { l: [-0.28, OEIL_TIGRE.y - 0.78, OEIL_TIGRE.z - 0.2], r: [-0.05, OEIL_TIGRE.y - 0.77, OEIL_TIGRE.z - 0.32] }); vitre = on; if (!bord) { dedans.value = vitre && pres && proche ? 1 : 0; if (planche) { planche.groupe.visible = dedans.value > 0.5; planche.dehors(true); } } if (verre) verre.visible = !bord && dedans.value > 0.5; if (homme) { homme.groupe.visible = vitre && (!bord || tireur) && dedans.value > 0.5; homme.maj(dt); } }
  Object.assign(groupe.userData, {
    /** rotor : régime 0..1 ; d : distance à l'œil */
    animer(dt, { rotor = 0, d = 0, occupe = false }) {
      vitrer(occupe && d < (vitre ? 130 : 110), dt);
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
    setInterieur(on) { if (on) { poste(); planche.dehors(false); if (verre) verre.visible = false; } bord = on; dedans.value = (on || (vitre && proche)) && pres ? 1 : 0; if (planche) planche.groupe.visible = on || dedans.value > 0.5; },
    /** le tireur chez lui : 'tireur' (poste arrière, le pilote devant lui) | null (son viseur est une caméra sous le nez) */
    setPlace(p) {
      if (!!p === tireur) return; tireur = !!p; groupe.userData.setInterieur(tireur); if (tireur) planche.dehors(true);
      if (tireur && !arriere) { arriere = creerCockpitTigre(); arriere.groupe.position.set(...ARRIERE); arriere.dehors(true); groupe.add(arriere.groupe); } if (arriere) arriere.groupe.visible = tireur;
    },
    tableau(dt, e) { if (tireur) { dedans.value = pres ? 1 : 0; arriere.maj(dt, e); return; } if (bord) { dedans.value = pres ? 1 : 0; planche.maj(dt, e); } }, mains: () => (bord && !tireur ? planche.mains() : null),
    charger: () => Promise.all([chargerLoin(), chargerPres()]).then((r) => { proche = true; voir(); return r; }),
  });
  Object.defineProperty(groupe.userData, 'tigre', { get: () => ({ pres: !!pres, loin: !!loin, proche, regime, bord }) }); return groupe;
}
