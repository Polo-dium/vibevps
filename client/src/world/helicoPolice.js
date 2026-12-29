// L'HÉLICOPTÈRE DE POLICE (29/12/2026, trois modèles de Polo → tools/avions/helico-police.py) : même interface que
// tigre.js. Portes FERMÉES en vol, coque aux portes OUVERTES quand il est posé rotor arrêté. Vraies vitres : l'image
// de la coque les porte dans son alpha ; de près elles s'effacent et la même coque est redessinée en verre, avec le
// poste de pilotage (deuxième cockpit de Polo, sans ses écrans de trop) et le pilote derrière.
// Pas d'armes : phare de recherche (phareAerien.js) et sirène.
//   userData : animer(dt, { rotor, d, occupe, nuit }), setInterieur(on), tableau(dt, e), mains(), viser(dir), gyro, phareA(k)
import * as THREE from 'three';
import { audio } from '../audio.js';
import { detail } from '../render/detail.js';
import { chargerGlb } from '../render/glb.js';
import { assiette, machine } from './ecransHelico.js';
import { piloteAuPoste, verreDehors } from './piloteBord.js';
import { creerSoute } from './souteHelico.js';
import { disque } from './tigre.js';
import { makeGlowSprite } from './utils.js';

const promesses = {}, charger = (f) => (promesses[f] ??= chargerGlb(`/avions/${f}.glb`).catch((e) => { console.warn('🚁 Police non chargée :', f, e?.message); promesses[f] = null; return null; }));
// relevés sur le modèle (helico-police.py)
export const OEIL_POLICE = { x: 0.56, y: 2.3, z: -2.81 }, VUE_POLICE = { x: 0.56, y: 2.28, z: -2.93 }, // place du pilote ; œil de la vue à bord
  PHARES = [[-0.8, 0.72, -3.42], [0.8, 0.72, -3.42]];
const AXES = { rotor: [0, 4.267, 0], queue: [-0.123, 3.821, 8.078] }, R_ROTOR = 6.3, R_QUEUE = 1.11, TOURS = { rotor: 40, queue: 96 };
const uNuit = { value: 0 };
const FINI = '#include <opaque_fragment>', SAIN = `if (any(isnan(outgoingLight)) || any(isinf(outgoingLight))) outgoingLight = diffuseColor.rgb * 0.3; outgoingLight = clamp(outgoingLight, 0.0, 14.0);\n${FINI}`;

/** genre : 'peau' (coque, vitres dans l'alpha) | 'cabine' | 'poste' | '' */
function matiere(M, U, genre = '') {
  const src = M.material, std = detail.high, m = std ? src.clone() : new THREE.MeshLambertMaterial({ map: src.map, normalMap: src.normalMap, normalScale: src.normalScale }); if (std) m.envMapIntensity = genre === 'poste' ? 0.5 : 0.85;
  m.side = THREE.DoubleSide; m.transparent = false; m.defines = { ...(m.defines ?? {}), NO_SNOW: '' }; const uS = { value: M.scale.x }, uT = { value: M.position.clone() };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uVerre: U.verre, uSoute: U.soute ?? { value: 0 }, uNuit, uTiS: uS, uTiT: uT });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTi; uniform float uTiS; uniform vec3 uTiT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTi = position * uTiS + uTiT;');
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTi; uniform float uVerre, uNuit, uSoute;');
    if (genre === 'peau') f = f.replace('#include <map_fragment>', `#include <map_fragment>\nif (uVerre > 0.5 && diffuseColor.a < 0.72) discard; diffuseColor.a = 1.0;\n${std ? '' : 'diffuseColor.rgb *= 1.3;'}\nif (uSoute > 0.5 && !gl_FrontFacing) discard; if (uVerre > 0.5 && !gl_FrontFacing) diffuseColor.rgb = vec3(0.12, 0.125, 0.13);`);
    if (genre === 'peau') f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.16 * uNuit;');
    if (genre === 'cabine') f = f.replace('#include <map_fragment>', `#include <map_fragment>`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.05 + 0.05 * uNuit);');
    if (genre === 'poste') f = f.replace('#include <map_fragment>', `#include <map_fragment>\nvec3 ckC = diffuseColor.rgb; diffuseColor.rgb = pow(ckC, vec3(0.86)) * ${std ? '1.1' : '1.7'};`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ float hi = max(ckC.r, max(ckC.g, ckC.b)), lo = min(ckC.r, min(ckC.g, ckC.b)); totalEmissiveRadiance += ckC * (smoothstep(0.12, 0.35, hi - lo) * 0.7 + ${std ? '0.08' : '0.16'} + uNuit * smoothstep(0.25, 0.6, lo) * 0.35); }`);
    sh.fragmentShader = f.replace(FINI, SAIN);
  };
  m.customProgramCacheKey = () => `police|${std}|${genre}`; return m;
}
/** la même coque, dont on ne garde que les vitres */
function vitrage(M) {
  const o = M.clone(), m = o.material = verreDehors(0xc4d8e6, 0.13, 0.55), f0 = m.onBeforeCompile; m.map = M.material.map; o.renderOrder = 5; o.castShadow = o.receiveShadow = false; o.userData = { noShadow: true };
  m.onBeforeCompile = (sh) => { f0(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (diffuseColor.a > 0.72) discard; diffuseColor = vec4(diffuse, 1.0);'); };
  m.customProgramCacheKey = () => 'police-verre'; return o;
}

/** la cabine derrière les sièges, vue du poste seulement : l'arc du cadre prolongé vers l'arrière, percé de ses hublots,
 *  et une cloison (depuis l'œil, en mètres). À bord la coque du modèle n'est pas dessinée : elle ferait double. */
function cabine() {
  const A = [[-1.055, -0.97], [-1.06, -0.62], [-1.045, -0.36], [-1.0, 0.02], [-0.925, 0.22], [-0.74, 0.40], [-0.46, 0.475], [0, 0.505]].map(([x, y]) => [x * 1.015, y + (y > 0 ? 0.012 : 0)]), arc = [...A, ...A.slice(0, -1).reverse().map(([x, y]) => [-x, y])], Z = [-0.52, -0.20, 0.55, 0.68, 1.30, 1.42], P = [], C = [], cx = -0.56;
  const quad = (a, b, c, d, k) => { for (const q of [a, b, c, a, c, d]) { P.push(...q); C.push(k, k * 1.02, k * 1.05); } };
  for (let i = 0; i < arc.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) {
    const [x0, y0] = arc[i], [x1, y1] = arc[i + 1], cote = i < 7 ? i : 13 - i, trou = cote === 2 && (j === 1 || j === 3); if (trou) continue;
    const k = cote < 2 ? 0.13 : cote > 4 ? 0.2 : 0.16; quad([cx + x0, y0, Z[j]], [cx + x1, y1, Z[j]], [cx + x1, y1, Z[j + 1]], [cx + x0, y0, Z[j + 1]], k * (j % 2 ? 1 : 0.82));
    if (cote === 1 || cote === 3) { const bx = cote === 1 ? (i < 7 ? x1 : x0) : (i < 7 ? x0 : x1), by = cote === 1 ? -0.36 : 0.02, dx = bx < 0 ? 0.035 : -0.035; quad([cx + bx, by - 0.02, Z[j]], [cx + bx + dx, by - 0.02, Z[j]], [cx + bx + dx, by - 0.02, Z[j + 1]], [cx + bx, by - 0.02, Z[j + 1]], 0.2); quad([cx + bx + dx, by - 0.02, Z[j]], [cx + bx + dx, by + 0.02, Z[j]], [cx + bx + dx, by + 0.02, Z[j + 1]], [cx + bx + dx, by - 0.02, Z[j + 1]], 0.17); } // rebords des hublots
  }
  const z = Z.at(-1); for (let i = 0; i < arc.length - 1; i++) for (const q of [[cx + arc[i][0], arc[i][1], z], [cx + arc[i + 1][0], arc[i + 1][1], z], [cx, -0.97, z]]) { P.push(...q); C.push(0.12, 0.125, 0.13); }
  quad([cx - 1.055, -0.965, 0], [cx + 1.055, -0.965, 0], [cx + 1.055, -0.965, z], [cx - 1.055, -0.965, z], 0.05);
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); G.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x0c0d0f }); m.defines = { NO_SNOW: '' }; return new THREE.Mesh(G, m);
}

// --- le poste ---------------------------------------------------------------------------------
const MANCHE = [-0.1904, -0.7504, -0.616], ECRANS = [[-0.2643, -0.1176, -0.448, -0.268], [-0.655, -0.467, -0.446, -0.262]], Z_ECRAN = -0.7487; // [gauche, droite, bas, haut] depuis l'œil
function poste(U) {
  const g = new THREE.Group(); g.name = 'police-poste'; const cadre = new THREE.Group(), manches = [0, 1].map((i) => { const m = new THREE.Group(); m.position.set(MANCHE[0] - (i ? 0.7392 : 0), MANCHE[1], MANCHE[2]); g.add(m); return m; }); g.add(cadre);
  const marquer = (o) => Object.assign(o.userData, { noShadow: true, noCull: true, noTile: true }); let pret = false;
  charger('police-cockpit').then((M) => { if (!M?.poste) return; const met = (n, ou) => { const o = M[n].clone(); o.material = matiere(M[n], U, 'poste'); ou.add(o); }; met('poste', g); met('cadre', cadre); for (const m of manches) met('manche', m); g.traverse(marquer); pret = true; });
  const cab = cabine(); cadre.add(cab);
  const E = ECRANS.map(([a, b, y0, y1]) => { const c = document.createElement('canvas'); c.width = 384; c.height = 352; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; const m = new THREE.Mesh(new THREE.PlaneGeometry(b - a, y1 - y0), new THREE.MeshBasicMaterial({ map: t, toneMapped: false, fog: false })); m.material.defines = { NO_SNOW: '' }; m.position.set((a + b) / 2, (y0 + y1) / 2, Z_ECRAN); g.add(m); m.visible = false; return { x: c.getContext('2d'), t, m }; });
  g.traverse(marquer); let te = 9, n = 0; const v = new THREE.Vector3(), prise = { l: [0, 0, 0], r: [0, 0, 0], axe: [0, 0.3, -1], axeR: [0, 1, 0] };
  return {
    groupe: g, cadre, get pret() { return pret; }, aBord(on, soute = false) { cadre.visible = on; cab.visible = !soute; for (const e of E) e.m.visible = on; },
    maj(dt, e) {
      const k = Math.min(1, dt * 9), c = e.cmd ?? {}; for (const m of manches) { m.rotation.x += ((c.tangage ?? 0) * 0.15 - m.rotation.x) * k; m.rotation.z += (-(c.roulis ?? 0) * 0.15 - m.rotation.z) * k; }
      if ((te += dt) < 0.05) return; te = 0; const i = n++ % 3 ? 0 : 1; if (i) machine(E[1].x, e, [['PHARE', e.phare ? 'ALLUMÉ' : 'ÉTEINT', e.phare], ['SIRÈNE', e.sirene ? 'EN MARCHE' : 'COUPÉE', e.sirene], ['HAUTEUR', `${Math.round(e.alt ?? 0)} M`, true]]); else assiette(E[0].x, e); E[i].t.needsUpdate = true;
    },
    mains() { // droite : le manche ; gauche : les manettes du pupitre central
      if (!pret) return null; g.updateWorldMatrix(true, true); v.set(0.012, 0.275, -0.045).applyMatrix4(manches[0].matrixWorld).toArray(prise.r); v.set(-0.5, -0.455, -0.27).applyMatrix4(g.matrixWorld).toArray(prise.l); v.set(-0.25, 0.9, -0.3).transformDirection(manches[0].matrixWorld).toArray(prise.axeR); v.set(1, 0.1, 0).transformDirection(g.matrixWorld).toArray(prise.axe); return prise;
    },
  };
}

export function creerHelicoPolice() {
  const groupe = new THREE.Group(), U = { verre: { value: 0 }, soute: { value: 0 } }, A = { rotor: new THREE.Group(), queue: new THREE.Group() }; for (const k in A) { A[k].position.set(...AXES[k]); groupe.add(A[k]); }
  const D = disque(R_ROTOR, 'y'), Q = disque(R_QUEUE, 'x'); D.m.position.set(0, AXES.rotor[1] + 0.05, 0); Q.m.position.set(...AXES.queue); groupe.add(D.m, Q.m);
  // feux : bleus de police (deux éclats, l'un puis l'autre), rouge anticollision sous le ventre, position aux bouts du plan fixe
  const feu = (c, t, p) => { const s = makeGlowSprite(c, t, 0); s.position.set(...p); s.visible = false; groupe.add(s); return s; }, bleus = [feu(0x3f7bff, 3.4, [-1.75, 3.0, -1.3]), feu(0x3f7bff, 3.4, [1.75, 3.0, -1.3])], rouge = feu(0xff3020, 2, [0, 0.95, 0.6]), pos = [feu(0xff3b36, 0.7, [-1.75, 2.6, 6.6]), feu(0x46ff74, 0.7, [1.75, 2.6, 6.6])];
  let place = null, soute = null, pres = null, ouverte = null, loin = null, proche = false, bord = false, P = null, homme = null, regime = 0, a = 0, b = 0, h = 0, occ = false, portes = 0, phare = 0; const dem = {}, mats = {}, verres = [];
  const piece = (M, n, genre) => { const o = M[n].clone(); o.material = matiere(M[n], U, genre); o.castShadow = genre !== 'cabine'; o.receiveShadow = true; return o; };
  const coque = (M, n) => { const g = new THREE.Group(), v = vitrage(M[n]); verres.push(v); g.add(piece(M, n, 'peau'), piece(M, `${n}_dedans`, 'cabine'), v); g.children[1].visible = false; v.visible = false; g.userData.dedans = g.children[1]; groupe.add(g); return g; };
  function voir() {
    if (place === 'soute') { if (pres) pres.visible = !ouverte; if (ouverte) { ouverte.visible = true; ouverte.userData.dedans.visible = false; } if (loin) loin.visible = false; for (const k of ['rotor', 'queue']) A[k].visible = true; for (const x of verres) x.visible = false; return; }
    const o = proche && portes > 0.5 && ouverte && !bord; if (pres) pres.visible = (proche || !loin) && !o && !bord; if (ouverte) ouverte.visible = !!o; if (loin) loin.visible = !bord && (!proche || !(pres || ouverte)); for (const k of ['rotor', 'queue']) A[k].visible = !!pres && proche;
    const v = U.verre.value > 0.5; for (const c of [pres, ouverte]) if (c) { c.userData.dedans.visible = v; } for (const x of verres) x.visible = v && !bord;
  }
  const pretes = {
    pres: () => (dem.pres ??= charger('police').then((M) => { if (!M?.fermee) { dem.pres = null; return false; } pres = coque(M, 'fermee'); for (const k of ['rotor', 'queue']) { const o = piece(M, k, ''); o.material.transparent = true; mats[k] = o.material; A[k].add(o); } voir(); return true; })),
    ouverte: () => (dem.ouverte ??= charger('police-ouverte').then((M) => { if (!M?.ouverte) { dem.ouverte = null; return false; } ouverte = coque(M, 'ouverte'); voir(); return true; })),
    loin: () => (dem.loin ??= charger('police-loin').then((M) => { if (!M?.fermee) { dem.loin = null; return false; } loin = new THREE.Group(); loin.add(piece(M, 'fermee', 'peau')); groupe.add(loin); voir(); return true; })),
  };
  const asseoir = () => { if (P) return; P = poste(U); P.groupe.position.set(OEIL_POLICE.x, OEIL_POLICE.y, OEIL_POLICE.z); P.aBord(false); groupe.add(P.groupe); };
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), UD = groupe.userData;
  Object.assign(UD, {
    gyro: false, passagers: 0, gunMuzzles: [], phareDit: 0,
    animer(dt, { rotor = 0, d = 0, occupe = false, nuit = 0 }) {
      uNuit.value = nuit; if (d < 1800) { pretes.loin(); if (d < 220) pretes.pres(); if (d < 90 && !occupe && regime < 0.3) pretes.ouverte(); }
      const p = d < (proche ? 200 : 180), veut = proche && !!(pres || ouverte) && d < (U.verre.value ? 100 : 80); let change = false; if (p !== proche) { proche = p; change = true; }
      if (veut || bord) asseoir(); const net = (veut && P?.pret) || bord || place ? 1 : 0; if (net !== U.verre.value) { U.verre.value = net; change = true; } if (P) P.groupe.visible = net > 0;
      occ = occupe; if (net && (occupe || bord) && !homme) homme = piloteAuPoste(groupe, OEIL_POLICE, { l: [OEIL_POLICE.x - 0.5, OEIL_POLICE.y - 0.45, OEIL_POLICE.z - 0.27], r: [OEIL_POLICE.x - 0.18, OEIL_POLICE.y - 0.475, OEIL_POLICE.z - 0.66] }); if (homme) { homme.groupe.visible = !!net && occupe && (!bord || !!place); homme.maj(dt); }
      regime += Math.max(-dt / 6, Math.min(dt / 2.5, rotor - regime)); if (UD.passagers && d < 220) pretes.ouverte(); const po = (UD.passagers && ouverte) || (regime < 0.22 && rotor < 0.05 && !occupe) ? 1 : 0; /* des passagers aux portes : on vole portes ouvertes */ if (po !== portes) { portes = po; change = true; if (d < 40 && (ouverte || pres)) audio.trainDoors?.(0.5); } if (change) voir(); if (d > 3500) return;
      a = (a + dt * TOURS.rotor * regime * regime) % (Math.PI * 2); b = (b + dt * TOURS.queue * regime * regime) % (Math.PI * 2); A.rotor.rotation.y = a; A.queue.rotation.x = b;
      const k = Math.max(0, (regime - 0.35) / 0.65); D.U.uK.value = Q.U.uK.value = k; D.m.visible = Q.m.visible = k > 0.01; D.U.uA.value = a * 0.13; Q.U.uA.value = b * 0.11; if (mats.rotor) mats.rotor.opacity = mats.queue.opacity = 1 - 0.72 * k;
      h = (h + dt) % 60; const f = h % 0.9, on = regime > 0.15, j = 0.35 + 0.65 * Math.min(1, nuit * 2), eclat = (s) => (f > s && f < s + 0.07) || (f > s + 0.13 && f < s + 0.2) ? 1 : 0;
      bleus.forEach((s, i) => { s.visible = UD.gyro && !bord; s.material.opacity = eclat(i * 0.45) * j; }); rouge.visible = on && !bord; rouge.material.opacity = h % 1.2 < 0.09 ? j : 0; for (const s of pos) { s.visible = on && nuit > 0.2 && !bord; s.material.opacity = 0.8 * nuit; }
    },
    /** les projecteurs suivent cette direction du monde, bornée (vers l'avant et le bas) ; rend la direction tenue */
    viser(dir) { v.copy(dir).applyQuaternion(q.copy(groupe.quaternion).invert()); const l = Math.max(-1.9, Math.min(1.9, Math.atan2(-v.x, -v.z))), s = Math.max(-1.45, Math.min(0.12, Math.asin(Math.max(-1, Math.min(1, v.y / (v.length() || 1)))))); return dir.set(-Math.sin(l) * Math.cos(s), Math.sin(s), -Math.cos(l) * Math.cos(s)).applyQuaternion(groupe.quaternion); },
    projecteur: (out, i = 1) => { groupe.updateMatrix(); groupe.updateMatrixWorld(true); return groupe.localToWorld(out.set(...PHARES[i])); },
    setInterieur(on) { if (on === bord) return; if (on) asseoir(); bord = on; if (on) U.verre.value = 1; P?.aBord(on); if (P) P.groupe.visible = U.verre.value > 0; voir(); },
    /** un passager à bord, chez lui : 'copilote' (le poste, de l'autre siège) | 'soute' (derrière, portes ouvertes) | null */
    setPlace(p) {
      if (p === place) return; const avant = place; place = p; if (avant === 'copilote' && p !== 'copilote') UD.setInterieur(false);
      if (p === 'copilote') UD.setInterieur(true); U.soute.value = p === 'soute' ? 1 : 0; if (p === 'soute') { asseoir(); pretes.ouverte(); U.verre.value = 1; if (!soute) groupe.add(soute = creerSoute()); P.groupe.visible = true; }
      if (soute) soute.visible = p === 'soute'; P?.aBord(!!p, p === 'soute'); voir();
    },
    tableau(dt, e) { if (bord || place) P.maj(dt, e); }, mains: () => (bord && !place ? P.mains() : null),
    charger: () => Promise.all([pretes.loin(), pretes.pres(), pretes.ouverte(), (asseoir(), 1)]),
  });
  Object.defineProperty(UD, 'police', { get: () => ({ pres: !!pres, ouverte: !!ouverte, loin: !!loin, proche, portes, regime, bord, verre: U.verre.value, poste: !!P?.pret, pilote: !!homme?.pret }) }); return groupe;
}
