// DÉCOR QUI CASSE EN VOITURE (23/12/2026, demande de Polo : « tout réagit », sans
// que « les arbres partent juste en volant », et sans alourdir les petites machines).
// docs/DECOR-CASSABLE.md. Règles et physique : casseCorps.js (pur).
//
// - Ce sont les INSTANCES elles-mêmes qui bougent (render/instlod.js
//   `deplacerInstance`) : aucun maillage ni appel de dessin de plus, à part les
//   éclats (UN nuage de points), les souches et les planches (deux InstancedMesh, trois avec
//   les pieds de banc).
// - Un objet cassable est une fiche `e` = { parts: [[im, rang]…] }, remplie par
//   `lier(liste, im)`. Avec un obstacle : `casse: fiche(sorte, e)` sur le collider ;
//   sans obstacle : `leger(ctx, …)`.
// - Au plus 44 corps en mouvement (16 au palier Bas), endormis dès qu'ils se posent ;
//   tout revient en place une fois loin et hors du regard. Local : rien sur le réseau.
// `?nocasse` coupe.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { deplacerInstance, lireInstance } from '../render/instlod.js';
import { closestOn } from '../player/colShape.js';
import { surCourse } from './routeFermee.js';
import { SORTES, PLANCHES, hautCassable, perteArbre, creerCorps, frapper, avancer, creerChute, avancerChute } from './casseCorps.js';

/** chaque élément de `liste` retient l'instance qui le dessine (plusieurs maillages possibles) */
export const lier = (liste, im, fiche = (e) => e) => liste.forEach((e, k) => { (fiche(e).parts ??= []).push([im, k]); });
export const fiche = (sorte, e, o) => ({ sorte, e, ...o });
/** objet sans obstacle pour les piétons (chaise, potelet) : seules les voitures le touchent */
export const leger = (ctx, sorte, e, x, y, z, r) => (ctx.decorLeger ??= []).push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, minY: y, maxY: y + 1, casse: { sorte, e, leger: true } });

const CELL = 12, cle = (x, z) => Math.floor(x / CELL) * 100003 + Math.floor(z / CELL);
const ranger = (liste, xz) => {
  const g = new Map();
  liste.forEach((o, i) => { const [x, z] = xz(o); const k = cle(x, z); const l = g.get(k); if (l) l.push(i); else g.set(k, [i]); });
  return g;
};

export function createCasse(ctx, { controls, audio, bas = false }) {
  if (new URLSearchParams(location.search).has('nocasse')) return null;
  const MAX = bas ? 16 : 44, SOUCHES = 24;
  const H = (x, y, z) => { const avant = ctx.solY; ctx.solY = y; const h = ctx.terrainHeight?.(x, z) ?? 0; ctx.solY = avant; return h; };
  const vifs = [], tombes = []; // corps en mouvement ; tout ce qui n'est plus à sa place
  const chutes = [];
  let temps = 0;

  // --- Éclats : bois, papiers, feuilles, gouttes ----------------------------
  const N = bas ? 220 : 480;
  const p0 = new Float32Array(N * 3), v0 = new Float32Array(N * 3), m0 = new Float32Array(N * 4).fill(-99), c0 = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p0, 3));
  geo.setAttribute('aV', new THREE.BufferAttribute(v0, 3));
  geo.setAttribute('aM', new THREE.BufferAttribute(m0, 4)); // naissance, durée, taille, légèreté (0 bois … 1 feuille, 2 goutte)
  geo.setAttribute('aC', new THREE.BufferAttribute(c0, 3));
  const U = { uT: { value: 0 }, uPx: { value: 700 }, uJour: { value: 1 } };
  const nuage = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec3 aV; attribute vec4 aM; attribute vec3 aC; uniform float uT, uPx; varying vec4 vC; varying float vG;
      void main() {
        float age = uT - aM.x, k = clamp(age / aM.y, 0.0, 1.0), feuille = aM.w > 0.5 && aM.w < 1.5 ? 1.0 : 0.0;
        float frein = mix(1.0, (1.0 - exp(-2.2 * age)) / max(2.2 * age, 0.001), feuille); // l'air retient les feuilles
        vec3 p = position + aV * age * frein;
        p.y -= mix(6.0, 0.0, feuille) * age * age + feuille * max(0.0, age - 0.25) * 1.3;
        p.xz += feuille * 0.25 * vec2(sin(age * 5.0 + aV.x * 9.0), cos(age * 4.3 + aV.z * 7.0)) * min(1.0, age);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uPx * aM.z * (0.65 + 0.35 * abs(sin(age * 11.0 + aV.y * 5.0))) / max(0.3, -mv.z), 1.0, 60.0);
        vC = vec4(aC, 1.0 - smoothstep(0.75, 1.0, k)); vG = aM.w;
        if (age < 0.0 || k >= 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      uniform float uJour; varying vec4 vC; varying float vG;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        if (vG > 1.5) { float a = 1.0 - smoothstep(0.2, 0.5, length(q)); gl_FragColor = vec4(vC.rgb * uJour, a * vC.a * 0.6); }
        else { if (abs(q.x) * 1.7 + abs(q.y) > 0.5) discard; gl_FragColor = vec4(vC.rgb * uJour, vC.a); }
        #include <colorspace_fragment>
      }`,
  }));
  nuage.name = 'casse-eclats'; nuage.frustumCulled = false; nuage.visible = false;
  nuage.userData.noCull = true; nuage.userData.noShadow = true;
  ctx.scene.add(nuage);
  let tete = 0, sale = false, finEclats = 0;
  const teinte = new THREE.Color();
  const R = (a = 1) => (Math.random() - 0.5) * 2 * a; // cosmétique, local : pas de graine
  function eclat(x, y, z, vx, vy, vz, vie, taille, hex, genre) {
    const i = tete; tete = (tete + 1) % N;
    p0[i * 3] = x; p0[i * 3 + 1] = y; p0[i * 3 + 2] = z;
    v0[i * 3] = vx; v0[i * 3 + 1] = vy; v0[i * 3 + 2] = vz;
    m0[i * 4] = temps; m0[i * 4 + 1] = vie; m0[i * 4 + 2] = taille; m0[i * 4 + 3] = genre;
    teinte.setHex(hex); c0[i * 3] = teinte.r; c0[i * 3 + 1] = teinte.g; c0[i * 3 + 2] = teinte.b;
    sale = true; finEclats = Math.max(finEclats, temps + vie); nuage.visible = true;
  }
  function gerbe(n, teintes, x, y, z, vx, vz, etale, genre = 0, taille = 0.05) {
    for (let i = 0; i < (bas ? n >> 1 : n); i++) {
      eclat(x + R(etale), y + R(etale), z + R(etale), vx * (0.3 + Math.random() * 0.8) + R(2.4), 1.5 + Math.random() * 4, vz * (0.3 + Math.random() * 0.8) + R(2.4),
        genre === 1 ? 2.4 + Math.random() * 2.2 : 0.9 + Math.random() * 0.7, taille * (0.6 + Math.random() * 0.9), teintes[Math.floor(Math.random() * teintes.length)], genre);
    }
  }

  // --- Un objet lâche ---------------------------------------------------------
  const M = new THREE.Matrix4(), M1 = new THREE.Matrix4(), T = new THREE.Matrix4(), box = new THREE.Box3(), union = new THREE.Box3();
  const V = new THREE.Vector3(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1);
  const allure = (v) => Math.hypot(v.vx ?? 0, v.vz ?? 0);

  function casser(b, v, pos) {
    const f = b.casse, S = SORTES[f?.sorte], sp = allure(v);
    if (!S || f.fait || sp < S.seuil || (v.bike && !v.moto)) return 0;
    if (f.arbre != null) return abattre(f, v, sp);
    if (!f.e.parts?.length) return 0;
    f.fait = true;
    const dx = v.vx / sp, dz = v.vz / sp;
    // repère du premier maillage ; boîte commune à toutes les pièces
    const parts = f.e.parts.map(([im, k]) => ({ im, k, m0: lireInstance(im, k, new THREE.Matrix4()) }));
    const inv = M1.copy(parts[0].m0).invert();
    union.makeEmpty();
    for (const p of parts) { p.im.geometry.boundingBox ?? p.im.geometry.computeBoundingBox(); union.union(box.copy(p.im.geometry.boundingBox).applyMatrix4(M.multiplyMatrices(inv, p.m0))); }
    const demi = union.getSize(new THREE.Vector3()).multiplyScalar(0.5), centre = union.getCenter(new THREE.Vector3()).applyMatrix4(parts[0].m0);
    // un mât à bras large tiendrait debout sur sa boîte : on ne garde que le mât
    if (S.mat) { demi.x = Math.min(demi.x, 0.2); demi.z = Math.min(demi.z, 0.2); centre.x = parts[0].m0.elements[12]; centre.z = parts[0].m0.elements[14]; }
    const q0 = new THREE.Quaternion().setFromRotationMatrix(parts[0].m0);
    const base = parts[0].m0.elements[13];
    const o = { f, b, parts, q0inv: q0.clone().invert(), centre, pied: base - H(centre.x, base + 0.3, centre.z), t: temps, x: centre.x, z: centre.z };
    if (!f.leger) ctx.colliders.remove?.(b);
    if (S.planches) { disloquer(o, S, v, pos, sp, dx, dz, f); return S.perte; }
    tombes.push(o);
    if (S.eclats) gerbe(S.eclats[0], S.eclats[1], centre.x, centre.y, centre.z, v.vx * 0.5, v.vz * 0.5, 0.25);
    f.e.surCasse?.(dx, dz);
    audio.casse?.(S.son, Math.min(1, sp / 18));
    navigator.vibrate?.(12 + Math.round(S.perte * 120));
    if (f.sorte === 'incendie') jets.push({ x: centre.x, y: base, z: centre.z, fin: temps + 14, t: 0 });
    if (vifs.length >= MAX) { endormir(vifs[0]); }
    o.c = creerCorps([demi.x, demi.y, demi.z], centre.toArray(), q0.toArray());
    // de quel côté de l'axe de la voiture il se trouve : il part un peu de ce côté
    const cote = Math.sign((centre.x - pos.x) * -dz + (centre.z - pos.z) * dx) || 1, lat = 0.1 + Math.random() * 0.3;
    const force = Math.min(21, sp * S.elan * (0.8 + Math.random() * 0.35));
    const l = Math.hypot(1, lat), ux = (dx - dz * cote * lat) / l, uz = (dz + dx * cote * lat) / l;
    frapper(o.c, [centre.x - dx * demi.x, base + Math.min(0.45, demi.y * (S.bas ?? 0.6)), centre.z - dz * demi.z], [ux * force, force * S.haut * (0.7 + Math.random() * 0.6), uz * force]);
    vifs.push(o);
    return S.perte;
  }
  // --- Un banc qui vole en éclats : l'instance disparaît, ses planches et ses pieds partent ---
  const NP = bas ? 36 : 110, NF = 12;
  const planches = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), NP);
  const fonte = (() => {
    const P = []; for (const [w, h, d, y, z, rx] of [[0.055, 0.44, 0.055, 0.22, 0.17, 0], [0.055, 0.9, 0.055, 0.45, -0.24, -0.24], [0.05, 0.05, 0.5, 0.405, -0.02, 0], [0.06, 0.04, 0.46, 0.66, 0, 0], [0.045, 0.2, 0.045, 0.55, 0.2, 0]]) P.push(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(0, y - 0.45, z + 0.02));
    return new THREE.InstancedMesh(mergeGeometries(P), new THREE.MeshLambertMaterial({ color: 0x263029 }), NF);
  })();
  const NUL = new THREE.Matrix4().makeScale(0, 0, 0), places = new Map([[planches, { n: NP, k: 0, qui: [] }], [fonte, { n: NF, k: 0, qui: [] }]]);
  const preparer = (im, nom) => {
    for (let i = 0; i < im.count; i++) { im.setMatrixAt(i, NUL); if (im !== fonte) im.setColorAt(i, teinte.setHex(0xffffff)); }
    im.name = nom; im.frustumCulled = false; im.castShadow = true; im.visible = false; Object.assign(im.userData, { noCull: true, noTile: true }); ctx.scene.add(im);
  };
  preparer(planches, 'planches'); preparer(fonte, 'pieds-de-banc');
  /** d'autres pièces volantes (roues et tôles d'une voiture qui explose, heurts.js) */
  const reserver = (im, nom) => { places.set(im, { n: im.count, k: 0, qui: [] }); preparer(im, nom); };
  const MB = new THREE.Matrix4(), QB = new THREE.Quaternion(), QI = new THREE.Quaternion(), EB = new THREE.Euler(), PB = new THREE.Vector3(), SB = new THREE.Vector3();
  // une pièce : [im, demi-dimensions, centre et quaternion dans le monde, échelle, teinte]
  function piece(im, demi, p, q, ech, hex) {
    const P = places.get(im), k = P.k; P.k = (P.k + 1) % P.n;
    const vieux = P.qui[k]; if (vieux) { retirer(vieux); }
    const m0 = MB.compose(p, q, ech).clone();
    im.visible = true; if (hex != null) { im.setColorAt(k, teinte.setHex(hex)); im.instanceColor.needsUpdate = true; }
    const o = { f: {}, b: null, piece: true, parts: [{ im, k, m0 }], q0inv: q.clone().invert(), centre: p.clone(), pied: 0, t: temps, x: p.x, z: p.z, c: creerCorps(demi, p.toArray(), q.toArray()) };
    P.qui[k] = o; tombes.push(o);
    if (vifs.length >= MAX) endormir(vifs[0]);
    vifs.push(o);
    return o;
  }
  function retirer(o) {
    let i = vifs.indexOf(o); if (i >= 0) vifs.splice(i, 1);
    i = tombes.indexOf(o); if (i >= 0) tombes.splice(i, 1);
    remettre(o);
  }
  function disloquer(o, S, v, pos, sp, dx, dz, f) {
    const p0 = o.parts[0], L = PLANCHES[S.planches], q0 = QB.setFromRotationMatrix(p0.m0).clone();
    for (const pt of o.parts) deplacerInstance(pt.im, pt.k, NUL);
    o.c = null; tombes.push(o);
    gerbe(S.eclats[0], S.eclats[1], o.centre.x, o.centre.y, o.centre.z, v.vx * 0.5, v.vz * 0.5, 0.35, 0, 0.09);
    f.e.surCasse?.(dx, dz);
    audio.casse?.(S.son, Math.min(1, 0.35 + sp / 16));
    navigator.vibrate?.(45);
    // chaque pièce part selon sa distance au point d'impact : au milieu elle file devant la
    // voiture, au bout elle tournoie sur place
    const lancer = (o2, bras) => {
      const c = o2.c, k = Math.max(0.35, 1 - bras * 0.45), F = Math.min(19, sp * S.elan * (0.55 + Math.random() * 0.6) * k), ec = (Math.random() - 0.5) * 0.7;
      frapper(c, [c.p[0] - dx * 0.1 + R(0.25), c.p[1] - 0.06, c.p[2] - dz * 0.1 + R(0.25)], [(dx - dz * ec) * F, 1.2 + F * (0.12 + Math.random() * 0.3), (dz + dx * ec) * F]);
    };
    const bras = (p) => Math.abs((p.x - pos.x) * -dz + (p.z - pos.z) * dx);
    for (const [w, h, d, x, y, z, rx, hex, cassee] of L) {
      const bouts = cassee && !bas ? (() => { const c = (Math.random() - 0.5) * 0.7 * w; return [[-w / 2, c], [c, w / 2]]; })() : [[-w / 2, w / 2]];
      for (const [a, b] of bouts) {
        const l = b - a; if (l < 0.12) continue;
        PB.set(x + (a + b) / 2, y, z).applyMatrix4(p0.m0);
        QI.setFromEuler(EB.set(rx, 0, 0)).premultiply(q0);
        lancer(piece(planches, [l / 2, h / 2, d / 2], PB, QI, SB.set(l, h, d), hex), bras(PB));
      }
    }
    for (const x of [-0.78, 0.78]) { PB.set(x, 0.45, -0.02).applyMatrix4(p0.m0); lancer(piece(fonte, [0.03, 0.45, 0.25], PB, q0, S1, null), bras(PB) + 0.6); }
  }
  function endormir(o) { const i = vifs.indexOf(o); if (i >= 0) vifs.splice(i, 1); if (o.c && !o.c.pose) { o.c.p[1] = H(o.c.p[0], o.c.p[1], o.c.p[2]) + o.pied + Math.min(...o.c.demi); poser(o); } }
  function poser(o) {
    const { p, q } = o.c;
    T.compose(V.set(p[0], p[1], p[2]), Q.set(q[0], q[1], q[2], q[3]).multiply(o.q0inv), S1);
    T.multiply(M.makeTranslation(-o.centre.x, -o.centre.y, -o.centre.z));
    for (const pt of o.parts) deplacerInstance(pt.im, pt.k, M.multiplyMatrices(T, pt.m0));
  }
  function remettre(o) {
    if (o.piece) { // une planche : elle rend sa place
      const { im, k } = o.parts[0], P = places.get(im);
      if (P.qui[k] === o) { P.qui[k] = null; deplacerInstance(im, k, NUL); if (!P.qui.some(Boolean)) im.visible = false; }
      return;
    }
    for (const pt of o.parts) deplacerInstance(pt.im, pt.k, pt.m0);
    o.f.fait = false;
    if (o.b && !o.f.leger) ctx.colliders.push(o.b);
    o.f.e?.surRemis?.();
  }
  // murs (vraies formes) : les objets ne traversent pas les façades
  const mur = (p, r) => {
    for (const b of ctx.colliders.nearby(p[0], p[2], r + 0.3)) {
      if (b.casse || b.poly || b.maxY < p[1] + 0.05 || b.minY > p[1] + 0.3) continue;
      const [x, z, e] = closestOn(b, p[0], p[2]), dx = p[0] - x, dz = p[2] - z, d = Math.hypot(dx, dz);
      if (d < r + e && d > 1e-3) return [dx / d, dz / d, r + e - d];
    }
    return null;
  };

  // --- Les arbres --------------------------------------------------------------
  const CASSURE = 0.62; // m au-dessus du sol : là où le tronc lâche
  const souches = new THREE.InstancedMesh((() => {
    // souche déchiquetée : écorce sur les côtés, bois clair en dents au-dessus
    const g = new THREE.CylinderGeometry(0.27, 0.44, CASSURE, 9, 1).toNonIndexed(), a = g.attributes.position, c = new Float32Array(a.count * 3);
    const n = g.attributes.normal, ecorce = new THREE.Color(0x857c68), bois = new THREE.Color(0xc7a473);
    for (let i = 0; i < a.count; i++) {
      (n.getY(i) > 0.7 ? bois : ecorce).toArray(c, i * 3);
      if (a.getY(i) > 0.2) a.setY(i, CASSURE / 2 + (Math.hypot(a.getX(i), a.getZ(i)) > 0.1 ? 0.22 * Math.abs(Math.sin(Math.atan2(a.getZ(i), a.getX(i)) * 3.5 + 1)) - 0.08 : -0.06));
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.computeVertexNormals();
    return g;
  })(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), SOUCHES);
  souches.count = 0; souches.name = 'souches'; souches.frustumCulled = false; souches.userData.noCull = true;
  ctx.scene.add(souches);
  let rangSouche = 0, arbres = null;
  const secousses = [];
  const hiver = () => ctx.arbresCasse?.nu;
  const feuillage = (i, n, vx, vz, etale) => {
    const [x, z, , ty = 0] = ctx.treeSpots[i], h = ctx.arbresCasse.haut[i];
    gerbe(n, hiver() && ctx.arbresCasse.rang[i] >= 0 ? [0x6b4f36, 0x8a6a48, 0x57442f] : [0x4f7a35, 0x6b9446, 0x3d5f2c], x, ty + h * 0.62, z, vx, vz, etale, 1, 0.09);
  };
  function pieces(i) {
    const A = ctx.arbresCasse, r = A.rang[i];
    return [[A.trunks, i], r >= 0 ? [A.foliage, r] : [A.everFoliage, -r - 1]].map(([im, k]) => ({ im, k, m0: lireInstance(im, k, new THREE.Matrix4()) }));
  }
  function abattre(f, v, sp) {
    const i = f.arbre, [x, z, , ty = 0] = ctx.treeSpots[i], h = ctx.arbresCasse.haut[i];
    if (h > hautCassable(sp)) { // il tient bon : il tremble et se déplume
      if (!secousses.some((s) => s.i === i)) { secousses.push({ i, t: 0, k: Math.min(1, sp / 20), dx: v.vx / sp, dz: v.vz / sp, parts: pieces(i) }); feuillage(i, 26, 0, 0, 1.6); audio.casse?.('tronc', Math.min(1, sp / 16)); }
      return 0;
    }
    if (chutes.length > 5) return 0;
    f.fait = true;
    const dx = v.vx / sp, dz = v.vz / sp, parts = pieces(i), ep = parts[0].m0.elements[0];
    const o = { f, b: null, parts, t: temps, x, z };
    tombes.push(o);
    // le bas du tronc reste en souche : la partie qui tombe commence à la cassure
    const fut = parts[0], B = fut.im.geometry.boundingBox ?? (fut.im.geometry.computeBoundingBox(), fut.im.geometry.boundingBox);
    const e = fut.m0.elements, haut = e[13] + B.max.y * e[5], pied = e[13] + B.min.y * e[5], k = (haut - ty - CASSURE) / Math.max(0.5, haut - pied);
    o.coupe = [{ ...fut, m0: M.makeTranslation(0, haut, 0).multiply(M1.makeScale(1, k, 1)).multiply(T.makeTranslation(0, -haut, 0)).multiply(fut.m0).clone() }, parts[1]];
    // la couronne touche le sol avant le tronc ; la pente dans le sens de la chute compte
    const pente = (H(x + dx * h * 0.6, ty + 1, z + dz * h * 0.6) - ty) / (h * 0.6);
    const fin = Math.PI / 2 - Math.atan(pente) - Math.min(0.32, (parts[1].m0.elements[0] * 1.1) / h);
    chutes.push({ o, x, z, y: ty + CASSURE, axe: new THREE.Vector3(dz, 0, -dx), c: creerChute(sp, h), fin, i, bruit: false });
    M.makeScale(ep * 1.05, 1, ep * 1.05).setPosition(x, ty + CASSURE / 2 - 0.04, z);
    souches.setMatrixAt(rangSouche, M); souches.instanceMatrix.needsUpdate = true;
    o.souche = rangSouche;
    rangSouche = (rangSouche + 1) % SOUCHES; souches.count = Math.min(SOUCHES, souches.count + 1);
    gerbe(16, [0xc9a878, 0xa9855a, 0x6b4a2c], x, ty + 0.6, z, v.vx * 0.4, v.vz * 0.4, 0.2, 0, 0.08);
    feuillage(i, 20, v.vx * 0.15, v.vz * 0.15, 1.2);
    audio.casse?.('arbre', Math.min(1, sp / 18));
    navigator.vibrate?.(60);
    return perteArbre(h);
  }
  function pencher(parts, x, y, z, axe, a) {
    T.makeTranslation(x, y, z).multiply(M.makeRotationAxis(axe, a)).multiply(M1.makeTranslation(-x, -y, -z));
    for (const pt of parts) deplacerInstance(pt.im, pt.k, M.multiplyMatrices(T, pt.m0));
  }

  // --- Ce qu'une voiture a autour d'elle (en plus des obstacles de la ville) ----
  let grille = null, autour = [], ax = Infinity, az = Infinity;
  const jets = [];
  // (rangé au chargement : 104 000 arbres d'un coup feraient sauter le premier virage)
  function indexer() {
    const L = ctx.decorLeger ?? [];
    grille = { l: ranger(L, (o) => [(o.minX + o.maxX) / 2, (o.minZ + o.maxZ) / 2]), a: ctx.arbresCasse ? ranger(ctx.treeSpots, (t) => [t[0], t[1]]) : new Map() };
  }
  function proches(pos) {
    if (Math.abs(pos.x - ax) + Math.abs(pos.z - az) < 2) return autour;
    ax = pos.x; az = pos.z;
    const L = ctx.decorLeger ?? [], A = ctx.arbresCasse;
    arbres ??= new Map();
    autour = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const k = cle(pos.x + i * CELL, pos.z + j * CELL);
      for (const n of grille.l.get(k) ?? []) autour.push(L[n]);
      for (const n of grille.a.get(k) ?? []) {
        let b = arbres.get(n);
        if (b === undefined) {
          const [x, z, , ty = 0] = ctx.treeSpots[n], r = Math.min(0.34, 0.26 * Math.pow(A.haut[n] / 6.5, 0.6));
          // (La Choulans garde son décor de course : on n'y ajoute pas d'obstacle)
          b = surCourse(x, z, 10) ? null : { minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, minY: ty, maxY: ty + 4, casse: { sorte: 'arbre', arbre: n } };
          arbres.set(n, b);
        }
        if (b) autour.push(b);
      }
    }
    return autour;
  }
  // Ce qui traîne déjà par terre est repoussé par la caisse
  function pousser(v, pos) {
    const sp = allure(v);
    if (sp < 2) return;
    const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading), hl = (v.halfL ?? 2.15) + 0.1, hw = (v.halfW ?? 0.9) + 0.1;
    for (const o of tombes) {
      if (!o.c || temps - o.t < 0.25) continue;
      const dx = o.c.p[0] - pos.x, dz = o.c.p[2] - pos.z;
      if (Math.abs(dx) + Math.abs(dz) > 6 || Math.abs(o.c.p[1] - pos.y) > 1.6) continue;
      const lz = dx * fx + dz * fz, lx = dx * -fz + dz * fx;
      if (Math.abs(lz) > hl + 0.15 || Math.abs(lx) > hw + 0.15) continue;
      const ux = v.vx / sp, uz = v.vz / sp, reste = sp * 1.05 - (o.c.v[0] * ux + o.c.v[2] * uz);
      if (reste < 1) continue;
      const cote = Math.sign(lx) || 1;
      frapper(o.c, [o.c.p[0] - ux * 0.2, o.c.p[1] - 0.05, o.c.p[2] - uz * 0.2], [ux * reste - fz * cote * 1.2, 0.8 + reste * 0.12, uz * reste + fx * cote * 1.2]);
      o.t = temps;
      if (!vifs.includes(o)) { if (vifs.length >= MAX) endormir(vifs[0]); vifs.push(o); }
    }
  }
  controls.setCasse?.({ casser, proches, pousser });

  const regard = new THREE.Vector3();
  let ronde = 0;
  const image = (dt) => {
    temps += dt;
    U.uT.value = temps;
    if (nuage.visible) {
      U.uPx.value = (ctx.renderer?.domElement?.height ?? window.innerHeight) * 0.9;
      U.uJour.value = 0.25 + 0.75 * (1 - Math.min(1, ctx.env?.night ?? 0));
      if (sale) { for (const a of Object.values(geo.attributes)) a.needsUpdate = true; sale = false; }
      if (temps > finEclats) nuage.visible = false;
    }
    for (let i = vifs.length - 1; i >= 0; i--) {
      const o = vifs[i], c = o.c, [x, y, z] = c.p;
      const y0 = H(x, y + 0.3, z) + o.pied;
      const sol = { y: y0, gx: (H(x + 0.6, y + 0.3, z) + o.pied - y0) / 0.6, gz: (H(x, y + 0.3, z + 0.6) + o.pied - y0) / 0.6 };
      if (Math.abs(sol.gx) > 1.2) sol.gx = 0; // (rebord : on garde le niveau du centre)
      if (Math.abs(sol.gz) > 1.2) sol.gz = 0;
      avancer(c, dt, sol, Math.hypot(c.v[0], c.v[2]) > 0.6 ? mur : null);
      poser(o);
      if (c.dort) vifs.splice(i, 1);
    }
    for (let i = chutes.length - 1; i >= 0; i--) {
      const A = chutes[i];
      avancerChute(A.c, dt, A.fin);
      pencher(A.o.coupe, A.x, A.y, A.z, A.axe, A.c.a);
      if (A.c.touche && !A.bruit) {
        A.bruit = true; audio.casse?.('chute', 0.9);
        const k = A.c.h * 0.6, g = [ctx.treeSpots[A.i][0] - A.axe.z * k, ctx.treeSpots[A.i][1] + A.axe.x * k];
        gerbe(26, hiver() ? [0x6b4f36, 0x8a6a48] : [0x4f7a35, 0x6b9446], g[0], A.y + 0.4, g[1], 0, 0, 1.6, 1, 0.09);
      }
      if (A.c.fini) chutes.splice(i, 1);
    }
    for (let i = secousses.length - 1; i >= 0; i--) {
      const s = secousses[i], [x, z, , ty = 0] = ctx.treeSpots[s.i];
      s.t += dt;
      const a = s.t < 0.9 ? 0.05 * s.k * Math.sin(s.t * 26) * Math.exp(-4 * s.t) : 0;
      pencher(s.parts, x, ty, z, V.set(s.dz, 0, -s.dx), a);
      if (s.t >= 0.9) secousses.splice(i, 1);
    }
    for (let i = jets.length - 1; i >= 0; i--) { // poteau d'incendie arraché : geyser
      const j = jets[i], f = Math.min(1, (j.fin - temps) / 3);
      if (temps > j.fin) { jets.splice(i, 1); continue; }
      for (j.t += dt * (bas ? 60 : 130); j.t > 1; j.t--) eclat(j.x + R(0.08), j.y + 0.1, j.z + R(0.08), R(1.3), (7.5 + Math.random() * 2.5) * f, R(1.3), 1.5, 0.12 + Math.random() * 0.12, 0xdcefff, 2);
    }
    // une fois par seconde : ce qu'on ne voit plus revient à sa place
    if ((ronde -= dt) > 0 || !tombes.length) return;
    ronde = 1;
    const p = ctx.playerPos?.();
    if (!p) return;
    ctx.camera?.getWorldDirection(regard);
    for (let i = tombes.length - 1; i >= 0; i--) {
      const o = tombes[i];
      if (vifs.includes(o) || chutes.some((c) => c.o === o)) continue;
      const loin = (x, z) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); return d > 130 || (d > 35 && (dx * regard.x + dz * regard.z) / d < 0.2); };
      if (temps - o.t < (tombes.length > 120 ? 10 : 45) || !loin(o.x, o.z) || (o.c && !loin(o.c.p[0], o.c.p[2]))) continue;
      if (o.souche != null) { souches.setMatrixAt(o.souche, M.makeScale(0, 0, 0)); souches.instanceMatrix.needsUpdate = true; }
      remettre(o);
      tombes.splice(i, 1);
    }
  };
  indexer();
  ctx.updatables.push(image);
  return ctx.casse = { gerbe, piece, reserver, casser, image, vifs, tombes, chutes, get temps() { return temps; }, planches, toutRemettre() { vifs.length = chutes.length = 0; for (const o of tombes.splice(0)) remettre(o); souches.count = rangSouche = 0; } };
}
