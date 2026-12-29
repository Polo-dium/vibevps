// LE RAFALE (24/12/2026, modèle de Polo : Meshy → tools/avions/cuire.py) : l'avion à
// réaction du jeu, à la place du Mirage 2000. Fichiers chargés à la demande : la version
// de loin à moins de 1 500 m, la complète (cellule + jambes de train) à moins de 260 m.
// Tant qu'ils manquent, l'ancien modèle maison (`repli`) reste affiché.
//   creerRafale({ repli }) → groupe ; nez en −z, roues à y = 0, 1 unité = 1 m.
//   userData : animer(dt, { alt, vitesse, gaz, tangage, d }), setInterieur(on),
//              tableau(dt, { … }), gunMuzzles, poser({ train, gaz, t }) (banc), pret
import { borner, piloteAuPoste, profil, verreDehors } from './piloteBord.js';
import * as THREE from 'three';
import { detail } from '../render/detail.js';
import { chargerGlb } from '../render/glb.js';
import { creerCockpit } from './rafaleCockpit.js';

const FICHIERS = { pres: '/avions/rafale.glb', loin: '/avions/rafale-loin.glb' };
const promesses = {};
export function chargerRafale(finesse) {
  return (promesses[finesse] ??= chargerGlb(FICHIERS[finesse]).catch((e) => { console.warn('✈️ Rafale non chargé :', e?.message); promesses[finesse] = null; return null; }));
}

// relevé sur le modèle (cuire.py : charnieres.json) : jambes de train, tuyères
const JAMBES = { trainAv: [0.003, 1.503, -2.609], trainG: [-1.029, 1.366, 2.071] };
const TUYERE = { x: 0.5, y: 2.08, z: 6.5, r: 0.43 }, ROUES_Z = 2.42;
export const OEIL_RAFALE = { x: 0, y: 3.3, z: -3.42 };
export const CANONS = [[-0.92, 2.35, -2.9], [0.92, 2.35, -2.9]];
const lisse = (k) => k * k * (3 - 2 * k);

// VITRES de la verrière, relevées de profil (z, y) : trois panneaux entre deux arceaux ; le reste (montants, rail) est peint
const VERRE = `bool verre( vec3 p ) {
  if ( abs( p.x ) > 0.52 || p.z < -4.97 || p.z > -1.3 || p.y < ( p.z > -3.7 ? 3.035 : mix( 3.01, 2.925, clamp( ( -3.8 - p.z ) / 0.96, 0.0, 1.0 ) ) ) ) return false;
  float k = ( p.y - 3.03 ) / 0.51; // les arceaux penchent
  return ( p.z < mix( -1.62, -1.12, k ) && p.z > mix( -2.57, -2.41, k ) ) || ( p.z < mix( -2.70, -2.50, k ) && p.z > mix( -3.62, -3.83, k ) ) || p.z < mix( -3.80, -3.97, k );
}`;
// gabarit de la coque autour du poste : dos (y) et demi-largeur au rail (x), par z
const DEHORS = `bool dehors( vec3 p ) { float z = p.z, haut = ${profil([[-1.4, 3.3], [-1.9, 3.44], [-2.45, 3.57], [-2.9, 3.64], [-3.3, 3.66], [-3.6, 3.64], [-3.9, 3.56], [-4.2, 3.42], [-4.6, 3.19], [-5, 2.96]])} - 0.055, w = ${profil([[-1.4, 0.4], [-2, 0.43], [-2.6, 0.465], [-3.4, 0.475], [-3.8, 0.46], [-4.2, 0.42], [-4.6, 0.36], [-4.9, 0.3]])} - 0.02;
  if ( p.y > haut || z < -4.33 ) return true; float k = clamp( ( p.y - 3.02 ) / max( 0.02, haut - 3.0 ), 0.0, 1.0 ); return abs( p.x ) > w * sqrt( 1.0 - k * k * 0.92 ); }`;
/** la même coque, dont on ne garde que les vitres : le verre vu de dehors */
function verriere(M) {
  const o = M.clone(), uS = { value: M.scale.x }, uT = { value: M.position.clone() }, m = o.material = verreDehors(), f = m.onBeforeCompile; o.renderOrder = 5; o.castShadow = o.receiveShadow = false; o.userData = { noShadow: true };
  m.onBeforeCompile = (sh) => { f(sh); Object.assign(sh.uniforms, { uRafS: uS, uRafT: uT }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRaf; uniform float uRafS; uniform vec3 uRafT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRaf = position * uRafS + uRafT;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRaf; ${VERRE}`).replace('#include <map_fragment>', 'if ( !verre( vRaf ) ) discard;'); };
  m.customProgramCacheKey = () => 'rafale-verre'; return o;
}
/** LA CUVE du poste, vue de dehors : sans elle, le regard plongeant passait à travers le fuselage (faces arrière éliminées)
 *  et tombait sur le sol. Bord au rail (z, demi-largeur, y), parois et fond sombres. Dessinée de dehors seulement. */
function cuve() {
  const B = [[-1.5, 0.35, 3.01], [-1.75, 0.395, 3.02], [-2.1, 0.42, 3.02], [-2.7, 0.455, 3.02], [-3.4, 0.465, 3.02], [-3.8, 0.45, 3.0], [-4.2, 0.4, 2.955], [-4.6, 0.32, 2.925], [-4.9, 0.2, 2.9]], pos = [], idx = [];
  for (const [z, w, y] of B) for (const [kx, dy] of [[-1, 0], [-0.94, -0.3], [-0.7, -0.62], [0.7, -0.62], [0.94, -0.3], [1, 0]]) pos.push(w * kx, y + dy, z);
  for (let i = 0; i < B.length - 1; i++) for (let k = 0; k < 5; k++) { const a = i * 6 + k; idx.push(a, a + 1, a + 6, a + 1, a + 7, a + 6); }
  const n = (B.length - 1) * 6; for (const b of [0, n]) for (let k = 1; k < 5; k++) idx.push(b, b + k, b + k + 1); // (fermée aux deux bouts)
  // casquette au-dessus de la planche de bord, jusqu'au nez : ce qui la dépasse du poste, bâti pour l'œil du pilote, sortait en éclats
  const C = [[-4.32, 0.36, 2.93, 0.25], [-4.6, 0.29, 2.92, 0.15], [-4.88, 0.17, 2.89, 0.06]], c0 = pos.length / 3; for (const [z, w, y, h] of C) for (let k = 0; k <= 8; k++) { const t = (k / 8) * Math.PI; pos.push(-w * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.7, y + h * Math.sin(t) ** 0.6, z); }
  for (let i = 0; i < C.length - 1; i++) for (let k = 0; k < 8; k++) { const a = c0 + i * 9 + k; idx.push(a, a + 9, a + 1, a + 1, a + 9, a + 10); } for (let k = 1; k < 8; k++) idx.push(c0, c0 + k, c0 + k + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const o = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x24272b, side: THREE.DoubleSide, defines: { NO_SNOW: '' } })); o.userData = { noShadow: true }; o.castShadow = false; return o;
}

function matiere(src, dedans, objet) {
  const std = detail.high, m = std ? src.clone() : new THREE.MeshLambertMaterial({ map: src.map, normalMap: src.normalMap, normalScale: src.normalScale });
  if (std) m.envMapIntensity = 0.85;
  m.defines = { ...(m.defines ?? {}), NO_SNOW: '' };
  const uS = { value: objet.scale.x }, uT = { value: objet.position.clone() }, cellule = objet.name === 'cellule';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uDedans: dedans, uRafS: uS, uRafT: uT });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRaf; uniform float uRafS; uniform vec3 uRafT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRaf = position * uRafS + uRafT;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRaf; uniform float uDedans;' + ( cellule ? VERRE : '' ))
      // à bord, la verrière peinte du modèle s'efface : rafaleCockpit.js bâtit l'habitacle
      .replace('#include <map_fragment>', `${cellule ? 'if ( uDedans > 1.5 ) { if ( verre( vRaf ) ) discard; } else if ( uDedans > 0.5 && vRaf.y > 2.88 && abs( vRaf.x ) < ( vRaf.z < -2.95 ? 0.8 : 0.58 ) && vRaf.z > ( vRaf.x > 0.3 ? -4.95 : -5.4 ) && vRaf.z < -1.3 ) discard;' : ''}\n#include <map_fragment>`)
      .replace('#include <opaque_fragment>', `${std ? '' : `
        #ifdef USE_FOG
        { // peinture satinée : un peu du ciel dans le rayon réfléchi
          vec3 V = normalize( vViewPosition ), R = reflect( -V, normal );
          float haut = dot( R, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );
          float fr = 0.03 + 0.4 * pow( 1.0 - max( dot( V, normal ), 0.0 ), 5.0 );
          outgoingLight = mix( outgoingLight, fogColor * mix( 0.25, 1.0, smoothstep( -0.1, 0.2, haut ) ), fr );
        }
        #endif`}
        if ( any( isnan( outgoingLight ) ) || any( isinf( outgoingLight ) ) ) outgoingLight = diffuseColor.rgb * 0.3;
        outgoingLight = clamp( outgoingLight, 0.0, 14.0 );
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `rafale|${std}|${cellule}`;
  return m;
}

// Postcombustion des deux moteurs : deux cônes additifs (un seul dessin), cœur bleuté,
// disques de choc, longueur et force d'après la manette des gaz.
let geoFlamme = null;
function flammes() {
  if (!geoFlamme) {
    const N = 20, M = 14, pos = [], cote = [], idx = [];
    for (const x of [-1, 1]) for (const c of [1, 0.52]) {
      const b = pos.length / 3;
      for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2; pos.push(Math.cos(a), Math.sin(a), j / M); cote.push(x, c); }
      for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const p = b + j * (N + 1) + i; idx.push(p, p + 1, p + N + 1, p + 1, p + N + 2, p + N + 1); }
    }
    geoFlamme = new THREE.BufferGeometry();
    geoFlamme.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geoFlamme.setAttribute('cote', new THREE.Float32BufferAttribute(cote, 2));
    geoFlamme.setIndex(idx);
  }
  const u = { uP: { value: 0 }, uT: { value: Math.random() * 10 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, // un peu opaque : en addition pure, tout virait au blanc sur le ciel
    vertexShader: `attribute vec2 cote; uniform float uP, uT; varying vec3 vN, vV; varying float vS, vC;
      void main() {
        float s = position.z, vac = 1.0 + 0.05 * sin( uT * 47.0 + s * 9.0 ) + 0.04 * sin( uT * 83.0 );
        float L = mix( 0.25, cote.y > 0.8 ? 4.6 : 6.2, uP ) * vac;
        float r = ${TUYERE.r.toFixed(2)} * cote.y * mix( 0.94, 0.1, pow( s, 0.85 ) ) * ( 1.0 + 0.09 * sin( s * 26.0 - 1.2 ) * uP * ( 1.0 - s ) );
        vec3 p = vec3( position.xy * r + vec2( ${TUYERE.x.toFixed(2)} * cote.x, ${TUYERE.y.toFixed(2)} ), ${TUYERE.z.toFixed(2)} + s * L );
        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        vN = normalMatrix * vec3( position.xy, 0.12 ); vV = -mv.xyz; vS = s; vC = cote.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uP; varying vec3 vN, vV; varying float vS, vC;
      void main() {
        float f = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 1.6 );
        float choc = 0.55 + 0.45 * pow( 0.5 + 0.5 * cos( vS * 26.0 ), 2.0 );
        vec3 c = vC > 0.8 ? mix( vec3( 0.55, 0.42, 1.0 ), vec3( 1.0, 0.42, 0.12 ), smoothstep( 0.02, 0.5, vS ) ) : mix( vec3( 0.75, 0.9, 1.3 ), vec3( 1.2, 0.72, 0.4 ), smoothstep( 0.1, 0.75, vS ) );
        float a = f * pow( max( 0.0, 1.0 - vS ), 1.7 ) * mix( 1.0, choc, uP ) * mix( 0.12, vC > 0.8 ? 0.42 : 0.8, uP );
        gl_FragColor = vec4( c * a * 1.15, min( 1.0, a * 1.25 ) );
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geoFlamme, mat);
  m.frustumCulled = false; m.renderOrder = 3;
  // fond des tuyères : braise qui monte avec les gaz
  const fond = new THREE.Mesh(new THREE.CircleGeometry(TUYERE.r * 0.86, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  const fond2 = fond.clone(); fond.position.set(-TUYERE.x, TUYERE.y, TUYERE.z - 0.12); fond2.position.set(TUYERE.x, TUYERE.y, TUYERE.z - 0.12);
  const g = new THREE.Group(); g.add(m, fond, fond2);
  g.traverse((o) => { Object.assign(o.userData, { noShadow: true, noCull: true }); });
  return { groupe: g, maj(p, t) { u.uP.value = p; u.uT.value = t; m.visible = p > 0.01; fond.material.color.setRGB(1.5 * p, 0.42 * p, 0.12 * p); } };
}

// Ventre : plaques derrière les ouvertures laissées par les jambes de train
function trappes(mat) {
  const g = new THREE.Group();
  for (const [x, y, z, w, l] of [[0, 1.74, -2.75, 0.5, 1.5], [-0.98, 1.64, 2.3, 0.7, 1.4], [0.98, 1.64, 2.3, 0.7, 1.4]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, l), mat); m.position.set(x, y, z); g.add(m); }
  return g;
}

export function creerRafale({ repli = null } = {}) {
  const groupe = new THREE.Group(), corps = new THREE.Group(), dedans = { value: 0 }, jambes = [], feu = flammes();
  groupe.add(corps);
  let pres = null, loin = null, cockpit = null, train = 0, gaz = 0, t = Math.random() * 10, proche = false, bord = false, ouvert = false, vitre = false, homme = null, vitres = null, fond = null, borne = null, demande = {};
  if (repli) corps.add(repli);
  feu.groupe.visible = false; corps.add(feu.groupe);
  const pneu = new THREE.MeshLambertMaterial({ color: 0x17181a }), gris = new THREE.MeshLambertMaterial({ color: 0x5f656b });

  const chargerPres = () => (demande.pres ??= chargerRafale('pres').then((M) => {
    if (!M) { demande.pres = null; return false; }
    pres = new THREE.Group();
    const piece = (nom) => { const o = M[nom].clone(); o.material = matiere(M[nom].material, dedans, M[nom]); o.castShadow = o.receiveShadow = true; return o; };
    pres.add(piece('cellule'), trappes(gris), vitres = verriere(M.cellule), fond = cuve()); vitres.visible = fond.visible = false;
    const jambe = (o, [x, y, z], sens) => { const j = new THREE.Group(); j.position.set(x, y, z); j.add(o); pres.add(j); jambes.push({ j, y, sens }); };
    const g = piece('trainG'), d = g.clone(); // le droit est le miroir du gauche
    d.scale.x *= -1; d.position.x *= -1;
    jambe(piece('trainAv'), JAMBES.trainAv, -1); jambe(g, JAMBES.trainG, 1); jambe(d, [-JAMBES.trainG[0], JAMBES.trainG[1], JAMBES.trainG[2]], 1);
    corps.add(pres); voir(); poser();
    return true;
  }));
  const chargerLoin = () => (demande.loin ??= chargerRafale('loin').then((M) => {
    if (!M) { demande.loin = null; return false; }
    loin = new THREE.Group();
    const o = M.cellule.clone(); o.material = matiere(M.cellule.material, dedans, M.cellule); o.castShadow = true;
    const pieds = loin.userData.pieds = new THREE.Group();
    for (const [x, z, r] of [[0, -2.75, 0.28], [-1.35, 2.5, 0.4], [1.35, 2.5, 0.4]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.5, 0.16), gris); b.position.set(x * 0.9, 0.95, z);
      const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.24, 10).rotateZ(Math.PI / 2), pneu); w.position.set(x, r, z);
      pieds.add(b, w);
    }
    loin.add(o, pieds); corps.add(loin); voir();
    return true;
  }));
  function voir() {
    if (repli) repli.visible = !pres && !loin;
    if (pres) pres.visible = proche || !loin;
    if (loin) { loin.visible = !(pres && proche); loin.userData.pieds.visible = train < 0.5; }
    feu.groupe.visible = !!(pres || loin);
  }
  function poser(o = {}) {
    train = o.train ?? train; gaz = o.gaz ?? gaz; t = o.t ?? t;
    const k = lisse(train);
    for (const { j, y, sens } of jambes) { j.rotation.x = sens * k * 1.62; j.position.y = y + 0.5 * k * k; j.visible = train < 0.985; }
    if (loin) loin.userData.pieds.visible = train < 0.5;
    feu.maj(gaz, t);
  }
  /** alt : hauteur au-dessus du sol ; vitesse en m/s ; gaz 0..1 ; tangage en rad ; d : distance à l'œil */
  function animer(dt, { alt = 0, vitesse = 0, gaz: g = 0, tangage = 0, d = 0, occupe = false }) {
    vitrer(occupe && d < (vitre ? 130 : 110), dt);
    if (d < 1500) { chargerLoin(); if (d < 260) chargerPres(); }
    const p = d < (proche ? 200 : 180);
    if (p !== proche) { proche = p; voir(); }
    if (d > 2500) return;
    const sortir = alt < 9 || (alt < 45 && vitesse < 75);
    train = Math.min(1, Math.max(0, train + (sortir ? -dt : dt) / 2.2));
    gaz += (g - gaz) * (1 - Math.exp(-5 * dt)); t += dt;
    // au sol, l'avion se cabre autour de ses roues principales, pas de son milieu
    const lever = alt < 0.6 ? Math.sin(Math.max(0, tangage)) * ROUES_Z : 0;
    corps.position.y += (lever - corps.position.y) * (1 - Math.exp(-8 * dt));
    poser();
  }
  // OCCUPÉ, VU DE DEHORS : la verrière peinte s'efface, on voit le poste et le pilote à travers le verre (piloteBord.js)
  function vitrer(on, dt) {
    if (on && !cockpit) { cockpit = creerCockpit(OEIL_RAFALE); cockpit.groupe.visible = false; corps.add(cockpit.groupe); }
    if ((on || bord) && !homme && cockpit) { const P = cockpit.prises; homme = piloteAuPoste(corps, OEIL_RAFALE, { l: P.l.map((v, i) => v + [OEIL_RAFALE.x, OEIL_RAFALE.y, OEIL_RAFALE.z][i]), r: P.r.map((v, i) => v + [OEIL_RAFALE.x, OEIL_RAFALE.y, OEIL_RAFALE.z][i]) }, { bord: { prise: 0.7, l: [OEIL_RAFALE.x - 0.39, OEIL_RAFALE.y - 0.585, OEIL_RAFALE.z - 0.37, 0.05, -0.35, -1, 1, 0, 0], r: [OEIL_RAFALE.x + 0.44, OEIL_RAFALE.y - 0.585, OEIL_RAFALE.z - 0.40, -0.6, -0.12, -0.8, 0, 1, 0], hanche: [0, -0.70, 0.115], dos: -0.24, taille: 1.12, pieds: { l: [-0.12, -0.82, -0.74], r: [0.12, -0.82, -0.74] } } }); }
    if (vitre !== on) { vitre = on; maj(); } else if (on && !dedans.value) maj();
    if (homme) { homme.aBord(bord); if (bord && cockpit?.pret) homme.ecart = cockpit.ecarts(); homme.groupe.visible = (bord || (vitre && !ouvert)) && dedans.value > 0.5; homme.maj(dt); }
    if (dedans.value > 1.5 && cockpit?.pret) { if (!borne) { borne = { on: { value: 1 }, inv: { value: new THREE.Matrix4() } }; borner(cockpit.groupe, borne, DEHORS, 'rafale'); } corps.updateWorldMatrix(true, false); borne.inv.value.copy(corps.matrixWorld).invert(); }
  }
  // (appelé dès qu'on pilote, même en vue de poursuite : le cockpit se télécharge d'avance)
  function maj() { const v = bord || ouvert || vitre; dedans.value = v && pres && cockpit?.pret ? (bord || ouvert ? 1 : 2) : 0; if (vitres) vitres.visible = fond.visible = dedans.value > 1.5; if (cockpit) { cockpit.groupe.visible = v; cockpit.dehors(dedans.value > 1.5); } if (borne) borne.on.value = dedans.value > 1.5 ? 1 : 0; }
  // éjection (ejection.js) : le poste reste ouvert, vu de dehors ; `vide` = siège et verrière partis pour de bon
  function poste(on, vide = false) { if (on || vide) { ouvert = true; if (!vide) cockpit?.siege(true, true); } else { ouvert = false; cockpit?.siege(true, true); } maj(); }
  function setInterieur(on, pilote = on) {
    if (pilote && !cockpit) { cockpit = creerCockpit(OEIL_RAFALE); cockpit.groupe.visible = false; corps.add(cockpit.groupe); }
    if (on === bord) return;
    bord = on; maj();
  }
  Object.assign(groupe.userData, {
    animer, poser, setInterieur, gunMuzzles: CANONS.map((p) => new THREE.Vector3(...p)),
    homme: () => homme, corps: () => bord && !!homme?.corps, tenir: (P) => homme?.tenir(P), poste, siege: () => cockpit?.pieceSiege() ?? null, verriere: (on) => cockpit?.siege(undefined, on), siegeVisible: (on) => cockpit?.siege(on), poignee: (k) => cockpit?.poignee(k),
    tableau: (dt, e) => { if (bord) { dedans.value = pres && cockpit?.pret ? 1 : 0; cockpit?.maj(dt, e); } },
    mains: () => (bord ? cockpit?.mains() ?? null : null), chargerBord: () => { setInterieur(bord, true); return cockpit.charge; },
    charger: () => Promise.all([chargerLoin(), chargerPres()]).then((r) => { proche = true; voir(); return r; }),
  });
  Object.defineProperty(groupe.userData, 'rafale', { get: () => ({ pres: !!pres, loin: !!loin, proche, train, gaz, bord }) }); // bancs
  return groupe;
}
