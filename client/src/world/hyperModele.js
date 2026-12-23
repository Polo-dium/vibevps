// L'HYPERSPORTIVE (23/12/2026) : le seul modèle de voiture qui soit un fichier.
// Dessin ORIGINAL (images de Polo → Meshy Pro → tools/voitures/), aucune marque.
// Chargée à la demande, jamais au démarrage. Deux finesses dans public/voitures :
// complète (caisse + une roue avant + une roue arrière) et lointaine, d'un bloc.
// `habiller(rig)` pose ces pièces sur la voiture « en pièces » de carModels.js :
// tout le reste du jeu (conduite, effets, arrivées par les tunnels) ne voit
// qu'un rig ordinaire. Fichier absent : la carrosserie de l'atelier reste.
import * as THREE from 'three';
import { detail } from '../render/detail.js';
import { creerHabitacle, OEIL } from './hyperInterieur.js';
import { pharesHyper } from './hyperPhares.js';

const FICHIERS = { pres: '/voitures/hypersportive.glb', loin: '/voitures/hypersportive-loin.glb', dedans: '/voitures/hyper-cabine.glb' };
// (23/12/2026) à sa cote d'origine (1,12 m de haut) elle paraissait petite à côté des
// voitures de la rue : tout le modèle, roues et habitacle compris, est agrandi
export const TAILLE = 1.08;
const OEIL_T = { ...OEIL, x: OEIL.x * TAILLE, y: OEIL.y * TAILLE, z: OEIL.z * TAILLE };
export const RETRO_HAUT = 0.065; // m, vue intérieure seulement
const promesses = {};
let chargeur = null;
const outil = () => (chargeur ??= Promise.all([
  import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js'),
]).then(([{ GLTFLoader }, { MeshoptDecoder }]) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)));

// quelques sommets du modèle allégé ont une normale ou une tangente NULLE :
// normalisée par la carte graphique, elle donne un pixel invalide que le bloom
// du palier Élevé étale en écran noir. On la refait d'après les triangles.
function reparer(geo) {
  const P = geo.attributes.position, N = geo.attributes.normal, T = geo.attributes.tangent, I = geo.index;
  const court = (a, i) => Math.hypot(a.getX(i), a.getY(i), a.getZ(i)) < 0.5;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), somme = new Map();
  for (let i = 0; i < N.count; i++) if (court(N, i)) somme.set(i, new THREE.Vector3());
  if (somme.size && I) {
    for (let t = 0; t < I.count; t += 3) {
      const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)];
      if (!v.some((i) => somme.has(i))) continue;
      a.fromBufferAttribute(P, v[0]); b.fromBufferAttribute(P, v[1]).sub(a); c.fromBufferAttribute(P, v[2]).sub(a);
      b.cross(c);
      for (const i of v) somme.get(i)?.add(b);
    }
  }
  for (const [i, n] of somme) { if (n.lengthSq() < 1e-16) n.set(0, 1, 0); n.normalize(); N.setXYZ(i, n.x, n.y, n.z); }
  if (T) for (let i = 0; i < T.count; i++) if (court(T, i)) {
    a.fromBufferAttribute(N, i); b.set(Math.abs(a.y) > 0.9 ? 1 : 0, Math.abs(a.y) > 0.9 ? 0 : 1, 0).cross(a).normalize();
    T.setXYZW(i, b.x, b.y, b.z, 1);
  }
}

/** 'pres' | 'loin' | 'dedans' → { nom : maillage } (null si le fichier manque) */
export function chargerHyper(finesse) {
  return (promesses[finesse] ??= outil().then((l) => l.loadAsync(FICHIERS[finesse])).then((g) => {
    const m = {};
    g.scene.traverse((o) => { if (o.isMesh) { reparer(o.geometry); m[o.name] = o; } });
    return m;
  }).catch((e) => { console.warn('🏎️ Hypersportive non chargée :', e?.message); promesses[finesse] = null; return null; }));
}

// phares et feux : les glaces avant sont dans hyperPhares.js ; le bandeau rouge arrière est
// lu dans la texture et allumé par la position dans la voiture. Hors Élevé, pas
// de reflets d'environnement : le vernis renvoie la couleur du ciel.
function matiere(src, feux, objet) {
  const std = detail.high;
  const m = std
    ? src.clone()
    : new THREE.MeshLambertMaterial({ map: src.map, normalMap: src.normalMap, normalScale: src.normalScale });
  if (std) m.envMapIntensity = 0.9;
  m.defines = { ...(m.defines ?? {}), NO_SNOW: '' };
  const uS = { value: objet.scale.x }, uT = { value: objet.position.clone() };
  const caisse = objet.name === 'caisse';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uHyS: uS, uHyT: uT, uHyF: feux.lights, uHyB: feux.brake, uHyD: feux.dedans ??= { value: 0 } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uHyS; uniform vec3 uHyT; varying vec3 vHy;${caisse ? ' uniform float uHyD;' : ''}`)
      // à bord, la portière cachait la moitié basse des rétroviseurs : ils montent de
      // RETRO_HAUT, leur pied s'étire (rien ne change vu de dehors)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvHy = position * uHyS + uHyT;${caisse ? `
        if ( uHyD > 0.5 && abs( vHy.x ) > 0.74 && vHy.z > -0.86 && vHy.z < -0.42 ) transformed.y += ${RETRO_HAUT.toFixed(3)} / uHyS * smoothstep( 0.72, 0.8, vHy.y );` : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uHyF; uniform float uHyB; varying vec3 vHy; uniform float uHyD;')
      .replace('#include <map_fragment>', `${caisse ? `// à bord : la coque a aussi des parois et des sièges intérieurs sommaires ;
        // il n'en reste que le capot, les ailes, l'arrière et les rétroviseurs
        if ( uHyD > 0.5 && vHy.z > -1.24 && vHy.z < 1.5 ) {
          bool retro = abs( vHy.x ) > 0.76 && vHy.y > 0.79 && vHy.z > -0.8 && vHy.z < -0.45;
          bool aile = vHy.z < -0.99 && ( abs( vHy.x ) > 0.66 || vHy.y < 0.74 );
          if ( ! retro && ! aile ) discard;
        }` : ''}
        #include <map_fragment>
        vec3 hyC = diffuseColor.rgb;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${caisse ? `{
          float ar = step( 1.55, vHy.z ) * step( 0.55, vHy.y ) * smoothstep( 0.12, 0.3, hyC.r ) * smoothstep( 0.45, 0.75, 1.0 - hyC.g / max( hyC.r, 1e-3 ) );
          totalEmissiveRadiance += vec3( 1.0, 0.05, 0.03 ) * ar * ( 0.12 + uHyF * 1.5 + uHyB * 2.4 );
        }` : ''}`)
      .replace('#include <opaque_fragment>', `${std ? '' : `
        #ifdef USE_FOG
        {
          vec3 V = normalize( vViewPosition ), R = reflect( -V, normal );
          float haut = dot( R, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );
          float fr = ${caisse ? '0.05' : '0.03'} + 0.55 * pow( 1.0 - max( dot( V, normal ), 0.0 ), 5.0 );
          outgoingLight = mix( outgoingLight, fogColor * mix( 0.22, 1.0, smoothstep( -0.09, 0.14, haut ) ), fr );
        }
        #endif`}
        // garde-fou : jamais de pixel invalide ni d'éclat démesuré vers le bloom
        if ( any( isnan( outgoingLight ) ) || any( isinf( outgoingLight ) ) ) outgoingLight = hyC * 0.3;
        outgoingLight = clamp( outgoingLight, 0.0, 14.0 );
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `hyper|${std}|${caisse}`;
  return m;
}
const nouveauxFeux = (f) => f ?? { lights: { value: 0 }, brake: { value: 0 } };

// cavité des passages de roue : la caisse du modèle est une coque ouverte
const NOIR = new THREE.MeshBasicMaterial({ color: 0x07080a, side: THREE.DoubleSide });
const FOND = new THREE.CircleGeometry(1, 28).rotateY(Math.PI / 2);
const ARCHE = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true, 0, Math.PI).rotateZ(Math.PI / 2);
const HUB = { av: { z: -1.228, y: 0.386, r: 0.386 }, ar: { z: 1.439, y: 0.378, r: 0.373 } };
const X_ROUE = 0.87; // axe de braquage

/** habille un rig de createCarRig('hyper') ; ses pièces d'atelier restent pour la vue intérieure */
export function habiller(rig) {
  const feux = nouveauxFeux();
  rig.group.scale.setScalar(TAILLE);
  let dedans = false, coque = null, cabine = null;
  // garniture sombre sous le volant : l'œil est assez haut pour voir le dessus peint de la caisse
  const tapis = new THREE.Mesh(new THREE.PlaneGeometry(rig.spec.W - 0.3, 1.5).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x1b1c20, emissive: 0x060607 }));
  tapis.position.set(0, rig.spec.belt + 0.15, 0.06); tapis.visible = false;
  rig.sway.add(tapis);
  const voir = () => {
    // Habitacle du modèle : la coque reste affichée, on la voit de l'intérieur
    // (ses faces sont tournées vers dehors : le toit et les vitres disparaissent,
    // le vrai capot reste). Sinon, l'habitacle de l'atelier.
    const vrai = Boolean(cabine && coque);
    tapis.visible = dedans && !vrai;
    if (cabine) cabine.groupe.visible = dedans;
    rig.oeil = vrai ? OEIL_T : undefined;
    if (!coque) return;
    coque.visible = !dedans || vrai;
    (feux.dedans ??= { value: 0 }).value = dedans && vrai ? 1 : 0;
    rig.body.visible = dedans && !vrai;
  };
  const b0 = rig.setBrake, l0 = rig.setLights;
  rig.setBrake = (k) => { b0(k); feux.brake.value = k; };
  rig.setLights = (k) => { l0(k); feux.lights.value = k; };
  rig.setInterieur = (on) => { if (on !== dedans) { dedans = on; voir(); } };
  rig.habillee = false;
  rig.glaces = () => dedans && Boolean(cabine && coque); // rétroviseurs à montrer (render/retros.js)
  rig.tableau = (dt, v, ctx) => cabine?.maj(dt, v, ctx);
  rig.cabine = chargerHyper('dedans').then((M) => {
    if (!M?.planche || !M.volant || !M.porte || !M.retro) return false;
    cabine = creerHabitacle(M);
    rig.sway.add(cabine.groupe);
    voir();
    return true;
  });
  rig.pret = chargerHyper('pres').then((M) => {
    if (!M) return false;
    coque = new THREE.Group();
    const caisse = M.caisse.clone();
    caisse.material = matiere(M.caisse.material, feux, M.caisse);
    caisse.castShadow = caisse.receiveShadow = true;
    coque.add(caisse, pharesHyper(feux.lights));
    for (const h of [HUB.av, HUB.ar]) for (const s of [-1, 1]) {
      const f = new THREE.Mesh(FOND, NOIR); f.scale.setScalar(h.r * 1.07); f.position.set(0.63 * s, h.y, h.z);
      const a = new THREE.Mesh(ARCHE, NOIR); a.scale.set(0.19, h.r * 1.05, h.r * 1.05); a.position.set(0.725 * s, h.y, h.z);
      coque.add(f, a);
    }
    rig.sway.add(coque);
    const mats = {};
    rig.wheels.forEach((w, i) => {
      const nom = i < 2 ? 'roueAv' : 'roueAr', h = i < 2 ? HUB.av : HUB.ar, s = Math.sign(w.pivot.position.x);
      w.roll.children.forEach((c) => { c.visible = false; });
      const roue = M[nom].clone();
      roue.material = mats[nom] ??= matiere(M[nom].material, feux, M[nom]);
      roue.castShadow = true;
      const g = new THREE.Group();
      g.add(roue);
      const f = new THREE.Mesh(FOND, NOIR); f.scale.setScalar(h.r * 0.83); f.position.x = 0.728; g.add(f); // fond de jante
      if (s < 0) g.rotation.y = Math.PI;
      g.position.x = -X_ROUE * s;
      w.pivot.position.set(X_ROUE * s, h.y, h.z);
      w.roll.add(g);
    });
    rig.habillee = true;
    voir();
    return true;
  });
  return rig;
}

/** version lointaine, d'un bloc (garée au loin, voiture d'un autre joueur) ; null sans fichier */
export async function hyperLointaine(lights) {
  const M = await chargerHyper('loin');
  if (!M) return null;
  const m = M.caisse.clone();
  const feux = nouveauxFeux(lights && { lights, brake: { value: 0 } });
  m.material = matiere(M.caisse.material, feux, M.caisse);
  m.castShadow = true;
  const g = new THREE.Group(); g.scale.setScalar(TAILLE); g.add(m, pharesHyper(feux.lights));
  return g;
}
