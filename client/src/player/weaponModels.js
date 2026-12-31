import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PBR, profileGeo, profileRoundness, roundedRect } from '../render/materials.js';

// --- Modèles d'armes détaillés -------------------------------------------
// Silhouettes en PROFILS EXTRUDÉS biseautés (crosse, carcasse, chargeur
// courbe…) plutôt qu'en boîtes, matériaux PBR procéduraux (acier bronzé,
// bois verni, polymère grainé — voir render/materials.js). Chaque modèle
// est ensuite « cuit » : une géométrie fusionnée par matériau, donc 3 à 5
// draw calls par arme, y compris dans les mains des joueurs distants.
// Repère : -z = vers le canon, y = haut, x = droite. u = distance vers
// l'avant (u > 0 → z < 0), v = hauteur.

import { buildMp5Model, buildM16Model, buildM4Model, buildFamasModel, buildKar98kModel, buildEpeeModel, buildDaguesModel, buildLanceModel } from './weaponModels2.js';
import { buildPistoletModel } from './pistolet.js';
import { buildPistilModel } from './pistilPop.js';
import { buildKarambitModel, buildPapillonModel } from './couteaux.js';

export function buildWeaponModel(id) {
  switch (id) {
    case 'mp5': return buildMp5Model();
    case 'm16': return buildM16Model();
    case 'm4': return buildM4Model();
    case 'famas': return buildFamasModel();
    case 'kar98k': return buildKar98kModel();
    case 'kar98ks': return buildKar98kModel(true);
    case 'epee': return buildEpeeModel();
    case 'dagues': return buildDaguesModel();
    case 'lance': return buildLanceModel();
    case 'marteau': return buildMarteauModel();
    case 'pompe': return buildPompeModel();
    case 'minigun': return buildMinigunModel();
    case 'bazooka': return buildBazookaModel();
    case 'pistolet': return buildPistoletModel();
    case 'pistil': return buildPistilModel();
    case 'akimbo': return buildAkimboModel();
    case 'sniper': return buildSniperModel();
    case 'baton': return buildBatonModel();
    case 'couteau': return buildCouteauModel();
    case 'papillon': return buildPapillonModel();
    case 'karambit': return buildKarambitModel();
    default: return buildAkModel();
  }
}

// Outils de modelage : tout s'exprime en (u, v) comme sur un plan d'armurier
export function kit() {
  const parts = []; // { geo, mat, mag }
  let bout = null; // pièces MOBILES : 'mag' (chargeur), 'lev' (levier d'armement) — voir bake
  const place = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1)
    );
    parts.push({ geo: geo.applyMatrix4(m), mat, bout });
  };
  return {
    place,
    // Tout ce qui est modelé entre magOn() et magOff() forme le CHARGEUR : cuit
    // à part (sous-groupe `userData.mag`), il sort du puits au rechargement
    magOn() { bout = 'mag'; },
    magOff() { bout = null; },
    // … et entre levOn() et levOff(), le LEVIER D'ARMEMENT (`userData.levier`) :
    // la main le tire quand le chargeur était vide (recharges.js)
    levOn() { bout = 'lev'; },
    levOff() { bout = null; },
    // Pièce profilée à SECTION ARRONDIE : le bois et le polymère (crosses,
    // garde-mains, poignées) deviennent ovales — l'arrondi prend jusqu'à 42 %
    // de l'épaisseur ; l'acier garde des flancs plats aux arêtes adoucies.
    // `opts.round` dose (0 = arêtes d'origine, 1 = défaut, > 1 = plus rond).
    prof(points, width, mat, x = 0, opts = {}) {
      const bevel = opts.bevel ?? 0.004;
      let o = opts;
      const k = opts.round ?? 1;
      if (opts.thick != null) {
        // arrondi imposé (pièce bombée : couvercle de culasse, garde-main rond)
        o = { ...opts, inset: opts.inset ?? opts.thick, segments: Math.max(opts.segments ?? 2, 6) };
      } else if (bevel > 0 && k > 0) {
        const { size, sharp } = profileRoundness(points);
        const metal = mat.metalness > 0.5;
        const keen = Math.max(0.3, Math.min(1, Math.sin(sharp / 2) / 0.7)); // angle aigu : on rentre moins
        const thick = Math.max(bevel, Math.min(width * 0.42, metal ? 0.0065 : 1) * Math.min(1, k) + (metal ? 0 : 0));
        // (pièce ajourée : retrait limité à 4 mm, le trou se referme sinon)
        const inset = Math.max(bevel, Math.min(thick, size * (metal ? 0.2 : 0.3) * keen, opts.holes?.length ? 0.004 : 1) * k);
        o = { ...opts, thick, inset, segments: Math.max(opts.segments ?? 2, inset > 0.008 ? 6 : 4) };
      } else if (bevel > 0) o = { ...opts, segments: Math.max(opts.segments ?? 2, 3) };
      place(profileGeo(points, width, o), mat, x);
      parts[parts.length - 1].edge = true; // pièce à chanfreins : les arêtes s'usent
    },
    // Cylindre couché le long du canon, de u0 à u1, à la hauteur v ;
    // r = rayon côté bouche (u1), r2 = rayon côté crosse (u0)
    tube(r, u0, u1, v, mat, x = 0, seg = 14, r2 = r) {
      place(new THREE.CylinderGeometry(r2, r, u1 - u0, seg), mat, x, v, -(u0 + u1) / 2, Math.PI / 2);
    },
    // Bloc : arêtes adoucies dès qu'il fait 8 mm dans toutes ses dimensions
    // (mêmes cotes hors tout) ; les petites pièces — stries, crans de mire —
    // restent à angles vifs
    box(u0, u1, v0, v1, w, mat, x = 0) {
      const m = Math.min(u1 - u0, v1 - v0, w);
      if (m >= 0.008 && !mat.userData.sharp) {
        const b = Math.min(m * 0.22, 0.0035);
        place(profileGeo(roundedRect(u0 + b, v0 + b, u1 - b, v1 - b, b * 0.6, 2), w, { bevel: b, segments: 3 }), mat, x);
        parts[parts.length - 1].edge = true;
        return;
      }
      place(new THREE.BoxGeometry(w, v1 - v0, u1 - u0), mat, x, (v0 + v1) / 2, -(u0 + u1) / 2);
    },
    bake() {
      // PATINE cuite en couleurs de sommets (aucun coût au rendu) :
      //  · chaque pièce a sa nuance (±4 %) — plus un bloc d'une seule teinte
      //  · les faces tournées vers le bas sont plus sombres (ombre propre)
      //  · les CHANFREINS des pièces profilées s'éclaircissent par plaques :
      //    bronzage usé sur l'acier, vernis parti sur le bois, plastique lustré
      const byMat = new Map(), magByMat = new Map(), levByMat = new Map();
      parts.forEach(({ geo, mat, edge, bout: b }, pi) => {
        const g = geo.index ? geo.toNonIndexed() : geo;
        for (const name of Object.keys(g.attributes)) {
          if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
        }
        const pos = g.attributes.position, nor = g.attributes.normal;
        const col = new Float32Array(pos.count * 3);
        const kind = mat.metalness > 0.5 ? 2.1 : mat.map && mat.metalness === 0 ? 0.3 : mat.metalness > 0.2 ? 0.8 : 0.5;
        const shade = 0.96 + 0.08 * (Math.sin(pi * 12.9898) * 43758.5453 % 1 + 1) % 1;
        for (let i = 0; i < pos.count; i++) {
          let f = shade * (0.87 + 0.13 * (nor ? nor.getY(i) : 1));
          if (edge && nor) {
            const nx = Math.abs(nor.getX(i));
            if (nx > 0.2 && nx < 0.97) {
              // usure par plaques : bruit lisse le long de l'arme (même valeur
              // pour des sommets voisins → pas de damier)
              const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
              const n = 0.5 + 0.25 * Math.sin(z * 71 + y * 37) + 0.25 * Math.sin(z * 173 - y * 91 + x * 55);
              f *= 1 + kind * Math.max(0, n - 0.25) * 1.3;
            }
          }
          col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = f;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const into = b === 'mag' ? magByMat : b === 'lev' ? levByMat : byMat;
        if (!into.has(mat)) into.set(mat, []);
        into.get(mat).push(g);
      });
      const group = new THREE.Group();
      for (const [mat, geos] of byMat) {
        const mesh = new THREE.Mesh(mergeGeometries(geos), patina(mat));
        group.add(mesh);
      }
      if (magByMat.size) group.userData.mag = bakeMag(group, magByMat);
      if (levByMat.size) {
        const lev = new THREE.Group();
        lev.name = 'levier';
        for (const [mat, geos] of levByMat) lev.add(new THREE.Mesh(mergeGeometries(geos), patina(mat)));
        group.add(lev);
        group.userData.levier = lev;
      }
      return group;
    },
  };
}

// CHARGEUR AMOVIBLE : sous-groupe à part (1 à 2 draw calls de plus) + son
// axe de sortie, relevé sur la géométrie : du centre du haut (lèvres, dans le
// puits) vers le centre du bas (talon) — suit la courbure d'un chargeur banane.
// `grab` = où la main gauche le saisit (bas du corps, flanc gauche).
function bakeMag(group, magByMat) {
  const mg = new THREE.Group();
  mg.name = 'chargeur';
  const all = [];
  for (const [mat, geos] of magByMat) {
    const geo = mergeGeometries(geos);
    mg.add(new THREE.Mesh(geo, patina(mat)));
    all.push(geo);
  }
  group.add(mg);
  let y0 = Infinity, y1 = -Infinity, x0 = Infinity;
  for (const g of all) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); x0 = Math.min(x0, p.getX(i)); }
  }
  let zAvant = Infinity; // bec avant du haut : le chargeur de l'AK s'y accroche et bascule
  const band = (y1 - y0) * 0.18;
  const top = new THREE.Vector3(), bot = new THREE.Vector3();
  let nt = 0, nb = 0;
  for (const g of all) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y > y1 - band) { top.x += p.getX(i); top.y += y; top.z += p.getZ(i); nt++; zAvant = Math.min(zAvant, p.getZ(i)); }
      if (y < y0 + band) { bot.x += p.getX(i); bot.y += y; bot.z += p.getZ(i); nb++; }
    }
  }
  top.divideScalar(Math.max(1, nt)); bot.divideScalar(Math.max(1, nb));
  const axis = bot.clone().sub(top).normalize();
  const grab = top.clone().lerp(bot, 0.62);
  grab.x = x0 - 0.012; // contre le flanc gauche du chargeur
  return { group: mg, axis, grab, len: top.distanceTo(bot), pivot: new THREE.Vector3(top.x, y1, zAvant) };
}

// Variante « couleurs de sommets » d'un matériau, partagée entre les armes
// (l'original reste intact pour les maillages sans attribut de couleur)
const patinaOf = new WeakMap();
function patina(mat) {
  if (mat.isMeshBasicMaterial || mat.transparent) return mat;
  if (!patinaOf.has(mat)) {
    const m = mat.clone();
    m.vertexColors = true;
    // Acier moins miroir : à l'épaule, l'œil rase le dessus de l'arme, et un
    // métal lisse y renvoyait tout le ciel (une plaque blanche en bas de la
    // visée de l'AK)
    if (m.metalness > 0.5) { m.roughness = Math.min(1, m.roughness * 1.3); m.envMapIntensity *= 0.8; }
    // … et surtout : les reflets s'éteignent en incidence RASANTE (le
    // Fresnel y vaut 1 quel que soit le matériau — juste, mais à 3 cm de
    // l'œil ça fait un miroir). Reflets inchangés de face.
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float gunGraze = 0.12 + 0.88 * smoothstep(0.03, 0.4, saturate(dot(geometryNormal, geometryViewDir)));
        reflectedLight.indirectSpecular *= gunGraze;
        reflectedLight.directSpecular *= gunGraze;`);
    };
    m.customProgramCacheKey = () => 'gunGraze';
    m.userData = { ...mat.userData };
    patinaOf.set(mat, m);
  }
  return patinaOf.get(mat);
}

// Pontet en U (profil) entre u0 et u1, sous la carcasse à v0
export function triggerGuard(k, u0, u1, v0, mat, t = 0.006, x = 0) {
  const d = 0.034;
  k.prof([
    [u0, v0], [u0 + t, v0], [u0 + t, v0 - d + t], [u1 - t, v0 - d + t],
    [u1 - t, v0], [u1, v0], [u1, v0 - d], [u0, v0 - d],
  ], 0.012, mat, x, { bevel: 0.002 });
  const um = (u0 + u1) / 2;
  k.prof([[um - 0.004, v0], [um + 0.005, v0], [um, v0 - 0.024], [um - 0.007, v0 - 0.021]], 0.008, mat, x, { bevel: 0.0015 });
}

// AKM : boîtier embouti à flancs plats, couvercle de culasse BOMBÉ et nervuré,
// garde-main à renflement, bloc de prise de gaz, frein de bouche en sifflet,
// chargeur « banane » nervuré, bois verni. Hausse (0,3635 ; 0,064) et guidon
// (0,6 ; 0,070) inchangés : voir SIGHTS dans weapon.js.
function buildAkModel() {
  const k = kit();
  const steel = PBR.gunmetal(0x2a2b2f);
  const black = PBR.gunmetal(0x17181b);
  const wood = PBR.wood(0xa8642c);
  const bakelite = PBR.polymer(0x7a3a1c);

  // Boîtier : tôle emboutie, flancs plats, empreinte ovale au-dessus du puits
  k.prof([[0, -0.034], [0.34, -0.034], [0.34, 0.016], [0.02, 0.016], [0, 0.012]], 0.044, steel, 0, { bevel: 0.003 });
  for (const s of [-1, 1]) k.prof(roundedRect(0.168, -0.024, 0.222, -0.006, 0.008), 0.0016, black, s * 0.0226, { bevel: 0.0006, round: 0 });
  // Couvercle de culasse bombé (demi-rond vu de derrière) + trois nervures
  const dome = { bevel: 0.004, thick: 0.017, inset: 0.011 };
  k.prof(roundedRect(0.015, 0.014, 0.312, 0.04, 0.012), 0.042, steel, 0, dome);
  for (const u of [0.075, 0.15, 0.225]) k.prof(roundedRect(u, 0.014, u + 0.009, 0.0408, 0.004), 0.0432, steel, 0, dome);
  // Bloc de hausse + feuille de hausse à cran en U (3 mm)
  k.prof([[0.33, -0.02], [0.4, -0.02], [0.4, 0.034], [0.37, 0.05], [0.33, 0.05]], 0.038, steel, 0, { bevel: 0.003 });
  k.box(0.355, 0.372, 0.05, 0.059, 0.03, black);
  for (const s of [-1, 1]) k.box(0.355, 0.372, 0.059, 0.064, 0.0135, black, s * 0.00825);
  // Garde-main bas à renflement (la paume s'y cale) + garde-main haut
  k.prof([[0.403, -0.024], [0.423, -0.032], [0.45, -0.033], [0.478, -0.029],
    [0.525, -0.03], [0.543, -0.02], [0.543, 0.006], [0.402, 0.006]],
    0.056, wood, 0, { bevel: 0.006, thick: 0.022, inset: 0.014 });
  k.prof(roundedRect(0.402, 0.02, 0.541, 0.041, 0.009), 0.04, wood, 0, { bevel: 0.004, thick: 0.016, inset: 0.008 });
  for (const u of [0.398, 0.541]) k.prof(roundedRect(u, -0.036, u + 0.007, 0.05, 0.006), 0.05, steel, 0, { bevel: 0.002 }); // frettes
  // Tube d'emprunt de gaz, bloc de prise de gaz, canon
  k.tube(0.011, 0.4, 0.57, 0.035, steel, 0, 16);
  k.prof([[0.548, -0.014], [0.574, -0.014], [0.574, 0.03], [0.566, 0.047], [0.552, 0.047], [0.548, 0.03]], 0.028, steel, 0, { bevel: 0.003 });
  k.tube(0.0095, 0.34, 0.66, 0, black, 0, 16);
  k.box(0.556, 0.57, -0.026, -0.014, 0.012, black); // tenon de baïonnette
  // Bloc de guidon, oreilles, guidon
  k.prof([[0.578, -0.013], [0.615, -0.013], [0.615, 0.046], [0.6, 0.06], [0.59, 0.06], [0.582, 0.046], [0.578, 0.03]],
    0.026, steel, 0, { bevel: 0.003 });
  for (const x of [-0.011, 0.011]) k.box(0.594, 0.606, 0.046, 0.074, 0.004, black, x); // oreilles
  k.box(0.597, 0.603, 0.046, 0.068, 0.003, black); // guidon
  // Frein de bouche en sifflet (AKM)
  k.tube(0.0125, 0.655, 0.688, 0, black, 0, 14);
  k.prof([[0.688, -0.0085], [0.716, -0.0085], [0.703, 0.0085], [0.688, 0.0085]], 0.025, black, 0, { bevel: 0.004, thick: 0.011, inset: 0.006 });
  // Baguette de nettoyage sous le canon, anneau de bretelle
  k.tube(0.003, 0.4, 0.668, -0.019, steel, 0, 8);
  k.place(new THREE.TorusGeometry(0.009, 0.0022, 6, 14), steel, -0.027, -0.03, -0.402, 0, Math.PI / 2);
  // Chargeur courbe nervuré : axe incurvé échantillonné
  k.magOn();
  const axis = (t) => [0.165 + 0.077 * t * t, -0.03 - 0.169 * t];
  const back = [], front = [];
  for (let i = 0; i <= 10; i++) {
    const [cu, cv] = axis(i / 10);
    back.push([cu - 0.033, cv - 0.014 * i / 10]);
    front.unshift([cu + 0.034, cv + 0.012 * i / 10]);
  }
  k.prof([...back, ...front], 0.03, bakelite, 0, { bevel: 0.004, round: 0.5 });
  for (const du of [-0.016, 0.014]) { // nervures de renfort, le long de la courbure
    const pts = [];
    for (let i = 1; i <= 9; i++) { const [cu, cv] = axis(i / 10); pts.push([cu + du, cv]); }
    k.prof([...pts.map(([a, c]) => [a - 0.004, c]), ...pts.slice().reverse().map(([a, c]) => [a + 0.004, c])], 0.0318, bakelite, 0, { bevel: 0.0014, round: 0 });
  }
  k.box(0.17, 0.205, -0.05, -0.034, 0.034, black); // lèvres du chargeur
  k.magOff();
  // arrêtoir : la palette entre pontet et chargeur, que le chargeur plein vient frapper
  k.prof([[0.124, -0.034], [0.137, -0.034], [0.137, -0.058], [0.127, -0.074], [0.12, -0.071]], 0.018, black, 0, { bevel: 0.002 });
  // Poignée pistolet + pontet + détente
  k.prof([[0.05, -0.033], [0.103, -0.033], [0.096, -0.056], [0.066, -0.14],
    [0.025, -0.132], [0.021, -0.119], [0.044, -0.063]], 0.034, bakelite, 0, { bevel: 0.006, segments: 3 });
  triggerGuard(k, 0.076, 0.128, -0.034, black);
  // Bois en deux pentes avec un décroché au col et un chant sombre.
  k.prof([[0, 0.02], [0, -0.034], [-0.047, -0.039], [-0.076, -0.05],
    [-0.23, -0.099], [-0.273, -0.104], [-0.273, -0.003], [-0.256, 0.003],
    [-0.095, 0.004], [-0.069, 0.018]],
    0.042, wood, 0, { bevel: 0.006, thick: 0.017, inset: 0.012 });
  k.prof(roundedRect(-0.283, -0.104, -0.272, -0.002, 0.003), 0.04, black, 0, { bevel: 0.003, thick: 0.012, inset: 0.006 });
  k.place(new THREE.TorusGeometry(0.008, 0.002, 6, 14), steel, 0, -0.089, 0.194);
  // Levier d'armement, sélecteur (flanc droit), rivets
  // (fenêtre sombre du flanc droit : le porte-culasse clair y coulisse avec le levier)
  k.box(0.168, 0.302, 0.002, 0.0175, 0.003, black, 0.0222);
  k.levOn();
  k.box(0.196, 0.298, 0.0035, 0.016, 0.0035, PBR.steel(0x8b9097), 0.0232);
  k.place(new THREE.CylinderGeometry(0.0055, 0.0075, 0.032, 12), steel, 0.038, 0.01, -0.284, 0, 0, Math.PI / 2);
  k.place(new THREE.SphereGeometry(0.0082, 12, 8), steel, 0.054, 0.01, -0.284);
  k.levOff();
  k.prof([[0.05, -0.014], [0.2, -0.004], [0.214, -0.01], [0.2, -0.017], [0.06, -0.021]], 0.003, steel, 0.0236, { bevel: 0.001, round: 0 });
  for (const u of [0.05, 0.12, 0.26, 0.31]) {
    k.place(new THREE.CylinderGeometry(0.004, 0.004, 0.046, 8), black, 0, -0.022, -u, 0, 0, Math.PI / 2);
  }
  return k.bake();
}

// Fusil à pompe : carcasse usinée, pompe striée, tube magasin, crosse bois
function buildPompeModel() {
  const k = kit();
  const steel = PBR.gunmetal(0x2d2f33);
  const black = PBR.gunmetal(0x18191c);
  const wood = PBR.wood(0x9a5a28);
  const poly = PBR.polymer(0x232427);

  k.prof([[-0.01, -0.038], [0.22, -0.038], [0.22, 0.026], [0.2, 0.034], [0.02, 0.034], [-0.01, 0.02]], 0.05, steel, 0, { bevel: 0.004 });
  k.box(0.04, 0.16, 0.008, 0.02, 0.051, black); // fenêtre d'éjection
  k.box(0.128, 0.208, -0.0405, -0.034, 0.03, black); // fenêtre de chargement, sous la carcasse
  k.tube(0.0135, 0.22, 0.68, 0.012, black);
  k.tube(0.0125, 0.22, 0.6, -0.022, steel);
  k.tube(0.0145, 0.585, 0.605, -0.022, black); // bouchon de magasin
  k.place(new THREE.SphereGeometry(0.004, 8, 6), PBR.steel(0xd8d0b0), 0, 0.028, -0.67); // guidon bille
  // Pompe striée : cuite à part (userData.pompe), elle coulisse après chaque coup
  const f = kit();
  f.prof(roundedRect(0.297, -0.045, 0.536, 0.001, 0.014), 0.052, poly, 0, { bevel: 0.006, segments: 3 });
  for (let i = 0; i < 12; i++) {
    const u = 0.314 + i * 0.018;
    f.box(u, u + 0.006, -0.044, -0.004, 0.054, black);
  }
  // Ligne continue du bois, du col cintré au talon.
  k.prof([[0.048, -0.033], [0.028, -0.067], [0.006, -0.091], [-0.026, -0.085],
    [-0.049, -0.067], [-0.084, -0.066], [-0.265, -0.123], [-0.296, -0.125],
    [-0.296, -0.017], [-0.277, -0.01], [-0.124, -0.006], [-0.083, -0.021],
    [-0.057, -0.018], [-0.01, 0.019], [0.005, 0.017]], 0.042, wood, 0, { bevel: 0.006, segments: 4 });
  triggerGuard(k, 0.05, 0.12, -0.038, black);
  for (const s of [-1, 1]) k.prof([[-0.258, -0.032], [-0.136, -0.025], [-0.109, -0.039],
    [-0.252, -0.078]], 0.003, wood, s * 0.021, { bevel: 0.001 });
  k.prof(roundedRect(-0.309, -0.125, -0.295, -0.017, 0.003), 0.044, poly, 0, { bevel: 0.003 });
  const g = k.bake(), fut = f.bake();
  g.add(fut);
  g.userData.pompe = fut;
  return g;
}

// Fusil de précision : châssis vert olive à crosse évidée, canon lourd,
// frein de bouche, lunette avec tourelles et objectif, verrou à boule.
function buildSniperModel() {
  const k = kit();
  const olive = PBR.paint(0x4a5536);
  const steel = PBR.gunmetal(0x26282c);
  const black = PBR.gunmetal(0x141518);
  const lens = PBR.glass(0x3d7fa6);

  // Châssis : crosse évidée (trou de pouce) jusqu'au fût
  k.prof([[-0.278, -0.105], [-0.278, 0.018], [-0.245, 0.025], [-0.094, 0.025],
    [-0.055, 0.012], [0.008, 0.03], [0.402, 0.03], [0.51, 0.01], [0.51, -0.022],
    [0.239, -0.033], [0.121, -0.035],
    [0.085, -0.14], [0.045, -0.14], [0.027, -0.063], [-0.025, -0.047],
    [-0.088, -0.047], [-0.247, -0.106]], 0.05, olive, 0,
    { bevel: 0.006, segments: 3, holes: [[[-0.22, -0.064], [-0.112, -0.034], [-0.09, -0.012], [-0.22, -0.012]]] });
  k.box(-0.29, -0.277, -0.106, 0.018, 0.052, PBR.polymer(0x1a1a1a));
  k.prof(roundedRect(-0.24, 0.018, -0.091, 0.043, 0.009), 0.048, black, 0, { bevel: 0.005 });
  // Boîtier + verrou
  k.tube(0.022, 0.0, 0.3, 0.04, steel);
  k.levOn(); // verrou : manœuvré à la main en fin de rechargement
  k.tube(0.013, -0.045, 0.04, 0.04, PBR.steel(0x8b9097));
  k.place(new THREE.CylinderGeometry(0.005, 0.005, 0.06, 8), steel, 0.04, 0.04, -0.06, 0, 0, Math.PI / 2);
  k.place(new THREE.SphereGeometry(0.011, 10, 8), black, 0.07, 0.04, -0.06);
  k.levOff();
  // chargeur-boîte de 5, devant le pontet
  k.magOn();
  k.prof([[0.172, -0.026], [0.238, -0.026], [0.242, -0.096], [0.176, -0.101]], 0.032, black, 0, { bevel: 0.003 });
  k.box(0.171, 0.247, -0.107, -0.097, 0.037, steel);
  k.magOff();
  triggerGuard(k, 0.1, 0.16, -0.033, black);
  // Canon lourd + frein de bouche
  k.tube(0.012, 0.3, 0.98, 0.032, black, 0, 14, 0.0145);
  k.tube(0.02, 0.98, 1.05, 0.032, black);
  for (const u of [0.995, 1.015, 1.035]) k.box(u, u + 0.008, 0.026, 0.038, 0.042, steel);
  // Lunette : tube, objectif évasé, oculaire, tourelles, colliers
  k.tube(0.018, 0.02, 0.32, 0.098, black);
  k.tube(0.03, 0.32, 0.39, 0.098, black, 0, 16, 0.018);
  k.tube(0.018, -0.03, 0.03, 0.098, black, 0, 16, 0.024);
  k.tube(0.027, 0.385, 0.392, 0.098, lens, 0, 16);
  k.tube(0.021, -0.035, -0.03, 0.098, lens, 0, 16);
  k.place(new THREE.CylinderGeometry(0.012, 0.012, 0.022, 12), steel, 0, 0.125, -0.17);
  k.place(new THREE.CylinderGeometry(0.012, 0.012, 0.022, 12), steel, 0.028, 0.098, -0.17, 0, 0, Math.PI / 2);
  for (const u of [0.06, 0.25]) k.box(u, u + 0.018, 0.06, 0.084, 0.03, steel);
  // Bipied replié
  for (const sx of [-1, 1]) {
    k.place(new THREE.CylinderGeometry(0.005, 0.005, 0.18, 8), black, sx * 0.014, -0.04, -0.5, Math.PI / 2 - 0.12);
  }
  return k.bake();
}

// Deux pistolets polymère (un par poing, x = ±0,16 — voir les prises akimbo
// posées sur holder.userData.grips dans weapon.js)
function buildAkimboModel() {
  const slide = PBR.gunmetal(0x2c2e33);
  const frame = PBR.polymer(0x1d1e21);
  const black = PBR.gunmetal(0x121316);
  const drum = PBR.polymer(0x3a3d43), jonc = PBR.gunmetal(0x565a61);
  // UN groupe par pistolet (userData.sides) : chacun plonge seul quand il
  // se recharge (weapon.js) — avant, les deux étaient cuits d'un bloc et le
  // pontet, oublié à x = 0, flottait entre les deux armes
  const root = new THREE.Group();
  root.userData.sides = {};
  for (const side of [-1, 1]) {
    const k = kit();
    const x = side * 0.16;
    const y = 0.0;
    // Culasse avec stries de préhension
    k.prof(roundedRect(0.195, y + 0.012, 0.405, y + 0.05, 0.006), 0.03, slide, x, { bevel: 0.003 });
    for (let u = 0.205; u < 0.25; u += 0.009) k.box(u, u + 0.004, y + 0.016, y + 0.046, 0.0315, black, x);
    k.box(0.36, 0.37, y + 0.05, y + 0.056, 0.004, black, x); // guidon
    k.box(0.205, 0.215, y + 0.05, y + 0.056, 0.02, black, x); // hausse
    k.tube(0.007, 0.4, 0.425, y + 0.028, black, x);
    // Carcasse + poignée inclinée
    k.prof([[0.2, y + 0.012], [0.4, y + 0.012], [0.4, y - 0.004], [0.28, y - 0.01], [0.255, y - 0.012],
      [0.235, y - 0.11], [0.195, y - 0.113], [0.185, y - 0.1], [0.195, y - 0.02]], 0.028, frame, x, { bevel: 0.005, segments: 2 });
    triggerGuard(k, 0.255, 0.31, y - 0.006, frame, 0.006, x);
    // CHARGEUR TAMBOUR de 50 (demande de Polo) : col droit sorti de la poignée,
    // tambour à flancs nervurés, moyeu et clé de remontage — pièce amovible
    k.magOn();
    k.prof([[0.198, y - 0.1], [0.236, y - 0.1], [0.236, y - 0.146], [0.194, y - 0.146]], 0.022, black, x, { bevel: 0.002 });
    // (27/12/2026, retour de Polo : « pas dans le bon axe ») les cartouches roulent autour de l'axe du
    // tambour, couchées comme dans le canon : il est donc PARALLÈLE au canon, face ronde vers l'œil
    const cu = 0.216, cv = y - 0.181;
    const disque = (rayon, ep, mat, seg = 30) => k.place(new THREE.CylinderGeometry(rayon, rayon, ep, seg), mat, x, cv, -cu, Math.PI / 2);
    disque(0.047, 0.05, drum);
    disque(0.0495, 0.01, jonc);          // jonc du milieu
    disque(0.038, 0.057, drum);
    disque(0.012, 0.063, jonc, 18);      // moyeu
    k.place(new THREE.BoxGeometry(0.03, 0.007, 0.006), black, x, cv, -cu + 0.0335, 0, 0, 0.6); // clé de remontage
    for (let i = 0; i < 6; i++) {         // nervures en étoile sur les deux faces
      const a = (i / 6) * Math.PI * 2 + 0.26;
      k.place(new THREE.BoxGeometry(0.021, 0.005, 0.0605), jonc, x + Math.cos(a) * 0.0245, cv + Math.sin(a) * 0.0245, -cu, 0, 0, a);
    }
    k.magOff();
    const g = k.bake();
    root.add(g);
    root.userData.sides[side] = g;
  }
  return root;
}

// Marteau de chantier : manche bois, tête acier en T (posée de chant)
function buildMarteauModel() {
  const k = kit();
  const wood = PBR.wood(0x9a6a35);
  const steel = PBR.steel(0x7d848e);
  const grip = PBR.polymer(0x9b2a22);
  k.tube(0.0145, 0.06, 0.56, -0.05, wood, 0, 14, 0.0165);
  k.tube(0.0185, 0.06, 0.2, -0.05, grip, 0, 12); // poignée caoutchouc
  k.place(new THREE.BoxGeometry(0.17, 0.062, 0.062), steel, 0, -0.05, -0.54);
  k.place(new THREE.CylinderGeometry(0.042, 0.048, 0.05, 14), steel, 0.1, -0.05, -0.54, 0, 0, Math.PI / 2);
  k.place(new THREE.CylinderGeometry(0.046, 0.046, 0.012, 14), steel, 0.13, -0.05, -0.54, 0, 0, Math.PI / 2);
  k.place(new THREE.ConeGeometry(0.03, 0.08, 4), steel, -0.12, -0.05, -0.54, 0, 0, Math.PI / 2);
  const g = k.bake();
  g.rotation.z = -Math.PI / 2; // tête verticale, on frappe à plat
  return g;
}

// La tavelle de Guignol : bâton de théâtre, poignée gainée, ruban rouge
function buildBatonModel() {
  const k = kit();
  k.tube(0.019, 0.0, 0.72, -0.03, PBR.wood(0xa87b42), 0, 14, 0.0165);
  k.tube(0.019, -0.03, 0.11, -0.03, PBR.fabric(0x54371e), 0, 14);
  k.tube(0.022, 0.62, 0.66, -0.03, PBR.fabric(0xa62633), 0, 10);
  return k.bake();
}

// Couteau de combat (mode « couteaux » de l'arène) : lame à pointe relevée,
// gouttière, garde d'acier, manche gainé, pommeau
function buildCouteauModel() {
  const k = kit();
  const steel = PBR.steel(0xb9c0c8);
  const black = PBR.polymer(0x1b1c1f);
  k.prof([[0.1, -0.046], [0.3, -0.046], [0.345, -0.028], [0.36, -0.012], [0.3, -0.008], [0.1, -0.008]], 0.005, steel, 0, { bevel: 0.002 });
  k.box(0.13, 0.28, -0.026, -0.021, 0.0062, PBR.gunmetal(0x4a4e55)); // gouttière
  k.prof(roundedRect(0.085, -0.058, 0.102, 0.004, 0.004), 0.03, PBR.steel(0x7d848d), 0, { bevel: 0.002 });
  k.tube(0.0155, -0.04, 0.088, -0.027, black, 0, 10, 0.017);
  for (const u of [-0.02, 0.005, 0.03, 0.055]) k.tube(0.0175, u, u + 0.008, -0.027, PBR.fabric(0x2e3a2c), 0, 10);
  k.tube(0.019, -0.055, -0.04, -0.027, PBR.steel(0x7d848d), 0, 10);
  return k.bake();
}

// Minigun : moteur, poignée de transport, faisceau de 6 canons cerclés
function buildMinigunModel() {
  const k = kit();
  const body = PBR.paint(0x3a4048);
  const black = PBR.gunmetal(0x18191c);
  const accent = PBR.paint(0x8a2f2f);
  k.tube(0.062, -0.02, 0.2, 0, body, 0, 18, 0.066);
  k.prof(roundedRect(-0.08, -0.07, 0.04, 0.04, 0.015), 0.085, accent, 0, { bevel: 0.006 });
  k.prof([[-0.04, 0.04], [-0.03, 0.1], [0.12, 0.1], [0.13, 0.06], [0.11, 0.06], [0.1, 0.085], [-0.01, 0.085], [-0.02, 0.04]], 0.016, black, 0, { bevel: 0.003 });
  k.tube(0.012, 0.2, 0.64, 0, black);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.tube(0.011, 0.2, 0.62, Math.sin(a) * 0.032, black, Math.cos(a) * 0.032, 8);
  }
  for (const u of [0.3, 0.6]) k.tube(0.05, u - 0.015, u + 0.015, 0, body, 0, 18);
  return k.bake();
}

// Bazooka : tube olive, évasements, ogive, poignées, viseur rabattable
// Lance-roquettes chargé par la BOUCHE (23/12/2026) : tube d'acier, manchons de
// bois, tuyère évasée, deux poignées. La ROQUETTE est la pièce amovible
// (userData.mag) : partie avec le tir, remise à la main au rechargement.
function buildBazookaModel() {
  const k = kit();
  const steel = PBR.gunmetal(0x34383a);
  const black = PBR.gunmetal(0x1a1b1e);
  const wood = PBR.wood(0x8a5128);
  const olive = PBR.paint(0x5c6b3c);
  const x = 0.02, v = 0.06;
  k.tube(0.027, -0.3, 0.56, v, steel, x, 20);
  k.tube(0.031, 0.535, 0.562, v, black, x, 20);               // bague de bouche
  k.place(new THREE.CircleGeometry(0.0245, 20), AME, x, v, -0.5625, 0, Math.PI, 0); // l'âme, noire
  k.tube(0.03, -0.41, -0.3, v, steel, x, 20, 0.056);          // tuyère
  k.tube(0.0585, -0.42, -0.405, v, black, x, 20);
  k.tube(0.038, -0.09, 0.055, v, wood, x, 20);                // manchons de bois
  k.tube(0.038, 0.17, 0.465, v, wood, x, 20);
  for (const u of [-0.098, 0.05, 0.162, 0.46]) k.tube(0.0395, u, u + 0.012, v, black, x, 20);
  k.prof([[0.064, 0.04], [0.118, 0.04], [0.1, -0.076], [0.058, -0.08]], 0.03, black, x, { bevel: 0.005 });
  triggerGuard(k, 0.12, 0.172, 0.034, black, 0.006, x);
  k.prof([[0.41, 0.04], [0.452, 0.04], [0.446, -0.075], [0.41, -0.075]], 0.032, wood, x, { bevel: 0.005 });
  k.box(0.5, 0.508, v + 0.025, v + 0.075, 0.004, black, x);   // guidon et hausse relevés
  k.box(0.205, 0.213, v + 0.035, v + 0.08, 0.022, black, x);
  // la roquette : propulseur (dans le tube), col, ogive
  k.magOn();
  k.tube(0.02, 0.4, 0.58, v, steel, x, 14);
  k.tube(0.019, 0.56, 0.655, v, black, x, 14);
  const og = [[0.019, 0.65], [0.047, 0.705], [0.05, 0.725], [0.05, 0.755], [0.044, 0.8], [0.031, 0.85], [0.015, 0.893], [0.009, 0.898], [0.009, 0.915], [0, 0.918]];
  k.place(new THREE.LatheGeometry(og.map(([r, u]) => new THREE.Vector2(r, u)), 20), olive, x, v, 0, -Math.PI / 2);
  k.tube(0.0508, 0.735, 0.745, v, PBR.paint(0xc8a13a), x, 20); // bague jaune
  k.magOff();
  return k.bake();
}
const AME = new THREE.MeshBasicMaterial({ color: 0x050506 });
