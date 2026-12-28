import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { matiereCristal, pointe, octaedre, Soupe, TEINTES, aleas } from './cristalModele.js';
import { buste, repos } from './soie.js';

// LES BIJOUX DE SÉRAPHINE, PORTÉS (24/12/2026, Polo : « être fier d'avoir fait un truc,
// pouvoir le montrer ») : bracelet, montre, pendentif, cape et couronne de cristal, posés
// sur le squelette de l'avatar d'après sa pose de repos (soie.js `repos`), aux mesures de
// CHAQUE modèle (tour de tête, casque compris, dos, épaules). Un bit par pièce
// (shared/cristaux.js PIECES), `bj` sur le réseau : tout le monde les voit. À la première
// personne, le bracelet et la montre sont aussi aux poignets (player/arms.js).
// Une géométrie par pièce, deux matières pour tout le jeu.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ARGENT = [0.62, 0.65, 0.7], CUIR = [0.1, 0.075, 0.06], OR = [0.75, 0.55, 0.22];
const peindre = (g, c) => {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
};
const cache = new Map();
const garder = (cle, f) => { let g = cache.get(cle); if (!g) cache.set(cle, g = f()); return g; };

// --- au poignet : y = axe de l'avant-bras, rayon 1 = le poignet, z = dessus du bras ---
/** bracelet : sept pointes de cristal couchées sur un lien d'argent */
export const braceletGeo = () => garder('bracelet', () => {
  const S = new Soupe(), r = aleas(5), T = TEINTES.roche;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, n = V(Math.sin(a), 0, Math.cos(a)), t = V(Math.cos(a), 0, -Math.sin(a)), gros = i === 0 ? 1.5 : 1;
    pointe(S, { o: n.clone().multiplyScalar(1.12).addScaledVector(V(0, 1, 0), -0.28 * gros).addScaledVector(t, 0.02), dir: V(0, 1, 0).addScaledVector(t, 0.25 * (i % 2 ? 1 : -1)), R: 0.2 * gros, L: 0.62 * gros, teinte: T, r });
  }
  return mergeGeometries([S.geo(), ...[-0.12, 0.12].map((y) => peindre(new THREE.TorusGeometry(1.09, 0.055, 6, 26).rotateX(Math.PI / 2).translate(0, y, 0), ARGENT))]);
});
/** montre : bracelet de cuir, boîtier d'argent, cadran en lame de quartz fumé, aiguilles d'or */
export const montreGeo = () => garder('montre', () => {
  const S = new Soupe(), [c0, c1] = TEINTES.fume, N = 10, z = 1.34, R = 0.5;
  for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832; S.tri(V(0, 0, z + 0.05), V(Math.cos(a) * R, Math.sin(a) * R, z - 0.02), V(Math.cos(b) * R, Math.sin(b) * R, z - 0.02), c1, c0, c0); }
  return mergeGeometries([S.geo(),
    peindre(new THREE.CylinderGeometry(1.08, 1.08, 0.62, 24, 1, true), CUIR), peindre(new THREE.CylinderGeometry(1.04, 1.04, 0.62, 24, 1, true).scale(-1, 1, 1), CUIR),
    peindre(new THREE.CylinderGeometry(0.6, 0.66, 0.3, 20).rotateX(Math.PI / 2).translate(0, 0, z - 0.19), ARGENT),
    peindre(new THREE.TorusGeometry(0.55, 0.075, 7, 22).translate(0, 0, z - 0.02), OR),
    peindre(new THREE.BoxGeometry(0.06, 0.32, 0.03).translate(0, 0.14, z + 0.08), OR), peindre(new THREE.BoxGeometry(0.26, 0.055, 0.03).translate(0.1, 0, z + 0.08), OR)]);
});

// --- au buste : mètres, x à droite, y en haut, z vers l'arrière, origine à la base du cou ---
/** pendentif : chaîne d'argent, octaèdre de fluorite rose serti */
const pendentifGeo = (av) => garder(`pendentif${av.toFixed(2)}`, () => {
  const S = new Soupe(), r = aleas(9), pts = [];
  for (let i = 0; i <= 26; i++) { // du côté gauche de la nuque au sternum, puis l'autre côté
    const t = i / 26 - 0.5, k = Math.abs(t) * 2;
    pts.push(V(Math.sin(t * Math.PI) * 0.078 * Math.min(1, k * 1.9), -0.185 * (1 - k) ** 1.15 + 0.045 * k, -av * (1 - k * k) - 0.012 + 0.03 * k));
  }
  const bas = V(0, -0.225, -av - 0.022);
  octaedre(S, bas, 0.027, TEINTES.fluorite, r);
  octaedre(S, bas.clone().add(V(-0.018, 0.012, 0.006)), 0.014, TEINTES.fluorite, r); octaedre(S, bas.clone().add(V(0.018, 0.006, 0.004)), 0.011, TEINTES.fluorite, r);
  return mergeGeometries([S.geo(), peindre(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0028, 4), ARGENT), peindre(new THREE.TorusGeometry(0.008, 0.0025, 5, 10).translate(0, -0.194, -av - 0.017), ARGENT)]);
});
/** cape : un drap bleu nuit de l'épaule au mollet, doublé de rose, bordé d'argent ; col de cristaux fumés */
const capeGeo = (e, dos) => garder(`cape${e.toFixed(2)}|${dos.toFixed(2)}`, () => {
  const N = 26, M = 28, H = 1.14, pos = [], idx = [], ond = [];
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const u = (i / N) * 2 - 1, t = j / M, pli = Math.sin(u * 13 + 0.7) * 0.5 + Math.sin(u * 7.3 + 2) * 0.5;
    const l = e * (0.62 + 0.5 * Math.min(1, t * 5)) + 0.15 * t; // les épaules, puis elle s'évase
    const epaule = Math.max(0, 1 - t * 6);
    const x = u * l, y = 0.045 - t * H - 0.075 * Math.abs(u) ** 1.6 * (1 - epaule * 0.5);
    const enveloppe = (1 - u * u) ** 0.5; // le dos est bombé, les bords reviennent vers l'avant
    const z = (dos + 0.018) * (0.25 + 0.75 * enveloppe) - 0.045 * Math.abs(u) ** 3 + 0.12 * t + pli * 0.03 * Math.min(1, t * 1.6) - epaule * 0.045 * enveloppe;
    pos.push(x, y, z); ond.push(u, t);
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aDrap', new THREE.Float32BufferAttribute(ond, 2)); // u : −1 à 1 en travers ; t : du col à l'ourlet
  g.setIndex(idx); g.computeVertexNormals();
  return g;
});
const colGeo = (e, dos) => garder(`col${e.toFixed(2)}|${dos.toFixed(2)}`, () => { // le col : des pointes fumées et claires en éventail derrière la nuque
  const S = new Soupe(), r = aleas(21);
  for (let i = 0; i < 13; i++) {
    const a = ((i / 12) * 2 - 1) * 1.35, k = Math.cos(a * 0.8), o = V(Math.sin(a) * e * 0.56, 0.015 + 0.02 * k, Math.cos(a) * (dos * 0.82) + 0.012);
    pointe(S, { o, dir: V(Math.sin(a) * 0.55, 1, 0.55 * Math.cos(a)), R: 0.0095 + 0.003 * (i % 2), L: (0.05 + 0.055 * k) * (i % 2 ? 0.8 : 1), teinte: i % 2 ? TEINTES.roche : TEINTES.fume, r });
  }
  for (const s of [-1, 1]) { octaedre(S, V(s * e * 0.52, -0.035, -dos * 0.5), 0.017, TEINTES.fluorite, r); }
  return S.geo();
});

// --- à la tête : mètres, y vers le haut, origine au centre du tour de tête ; rx, rz : demi-axes ---
const couronneGeo = (rx, rz) => garder(`couronne${rx.toFixed(3)}|${rz.toFixed(3)}`, () => {
  const S = new Soupe(), r = aleas(3), N = 16;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.2832, dev = Math.max(0, -Math.cos(a)), n = V(Math.sin(a), 0, Math.cos(a)); // z arrière : le devant est à −z
    const T = i % 2 ? TEINTES.fume : TEINTES.roche, L = 0.05 + 0.055 * dev + (i % 2 ? 0 : 0.016);
    pointe(S, { o: V(n.x * rx, 0.004, n.z * rz), dir: V(n.x * 0.24, 1, n.z * 0.24), R: 0.0105 + 0.004 * dev, L, teinte: T, r });
    if (i % 2 === 0) octaedre(S, V(n.x * (rx + 0.006), -0.004, n.z * (rz + 0.006)), 0.0085, TEINTES.fluorite, r);
  }
  // les deux gwindels, au front
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const t = k / 4 - 0.5, a = s * 0.3 + t * 0.12; pointe(S, { o: V(Math.sin(a) * (rx + 0.01), 0.0, -Math.cos(a) * (rz + 0.01)), dir: V(s * 0.18 + t * 1.1, 1, -0.2), R: 0.006, L: 0.055 * (1 - t * t), teinte: TEINTES.gwindel, r, plat: 0.6 }); }
  const anneau = (y, e) => peindre(new THREE.TorusGeometry(1, e, 6, 34).rotateX(Math.PI / 2).scale(rx, 1, rz).scale(1, rx, 1).translate(0, y, 0), ARGENT);
  return mergeGeometries([S.geo(), anneau(-0.012, 0.03), anneau(0.008, 0.024), peindre(new THREE.CylinderGeometry(1, 1, 0.02, 34, 1, true).scale(rx, 1, rz).translate(0, -0.002, 0), [0.4, 0.43, 0.48])]);
});

// La cape bouge : bas du drap qui ondule avec le vent et la marche.
export const uCape = { value: 0 };
let mCape = null;
function matiereCape() {
  if (mCape) return mCape;
  mCape = new THREE.MeshPhongMaterial({ side: THREE.DoubleSide, specular: 0x1a2236, shininess: 14 });
  mCape.defines = { NO_SNOW: '' };
  mCape.onBeforeCompile = (sh) => {
    sh.uniforms.uCape = uCape;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uCape; attribute vec2 aDrap; varying vec2 vDrap;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vDrap = aDrap;
      { float aBas = aDrap.y, k = aBas * aBas; transformed.z += k * (0.045 * sin(uCape * 2.1 + position.x * 5.0 - aBas * 4.0) + 0.025 * sin(uCape * 5.3 - aBas * 7.0));
        transformed.x += k * 0.03 * sin(uCape * 1.4 + aBas * 3.0); }`);
    // le drap se dessine ici : galon d'argent, semis d'éclats, frise de losanges à l'ourlet
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vDrap;').replace('#include <color_fragment>', `#include <color_fragment>
      {
        float u = vDrap.x, t = vDrap.y, px = max(fwidth(u), fwidth(t)) + 1e-4;
        float bord = max(smoothstep(0.945 - px, 0.945 + px, abs(u)), smoothstep(0.972 - px, 0.972 + px, t));
        vec2 q = vec2(u * 9.0, (t - 0.905) * 16.0); q.x = fract(q.x) - 0.5;
        float l = abs(q.x) * 1.15 + abs(q.y), e = px * 9.0;
        float frise = (smoothstep(0.52 + e, 0.52 - e, l) - smoothstep(0.36 + e, 0.36 - e, l)) + smoothstep(0.17 + e, 0.17 - e, l);
        vec2 g = vec2(u * 7.0, t * 9.0); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 f = fract(g) - 0.5;
        float semis = smoothstep(0.05 + e, 0.05 - e, abs(f.x) + abs(f.y)) * step(t, 0.82) * step(0.12, t) * 0.8;
        vec3 drap = vec3(0.022, 0.045, 0.135) * (1.0 + 0.35 * sin(u * 13.0 + 0.7)), argent = vec3(0.5, 0.56, 0.66);
        diffuseColor.rgb = gl_FrontFacing ? mix(drap, argent, clamp(max(bord, max(frise, semis)), 0.0, 1.0)) : mix(vec3(0.3, 0.035, 0.085), argent, bord);
      }`);
  };
  mCape.customProgramCacheKey = () => 'cape2';
  return mCape;
}

// --- mesures d'un modèle : poignets, dos, tour de tête (casque compris) -----------
const mesures = new WeakMap();
export function mesurer(R, B) {
  const cle = R.sk.geometry;
  if (mesures.has(cle)) return mesures.get(cle);
  const u = 1 / R.unite(B.nom), inv = new THREE.Matrix4().makeBasis(B.x, B.y, B.z).setPosition(B.cou).invert(); // liaison → mètres, repère du buste
  const tete = [], dosZ = [], avZ = [], q = new THREE.Vector3();
  R.sk.parent.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const P = o.geometry.attributes.position, I = o.geometry.attributes.skinIndex, W = o.geometry.attributes.skinWeight, noms = o.skeleton.bones.map((b) => b.name);
    for (let i = 0; i < P.count; i++) {
      q.fromBufferAttribute(P, i).applyMatrix4(o.bindMatrix).applyMatrix4(inv).multiplyScalar(u);
      const n = noms[I.getX(i)], w = W.getX(i);
      if (w > 0.45 && /Head|HeadNub|Eyebrow|Forehead/i.test(n)) tete.push([q.x, q.y, q.z]);
      else if (Math.abs(q.x) < 0.1 && q.y < -0.05 && q.y > -0.32) (q.z > 0 ? dosZ : avZ).push(q.z);
    }
  });
  const quant = (a, k) => { if (!a.length) return null; a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * k))]; };
  let haut = quant(tete.map((p) => p[1]), 0.999) ?? 0.32;
  const bande = tete.filter((p) => p[1] > haut - 0.1 && p[1] < haut - 0.05), X = bande.map((p) => p[0]), Z = bande.map((p) => p[2]);
  const x0 = quant(X, 0.01) ?? -0.08, x1 = quant(X, 0.99) ?? 0.08, z0 = quant(Z, 0.01) ?? -0.1, z1 = quant(Z, 0.99) ?? 0.1;
  const m = { haut, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, rx: Math.min(0.16, (x1 - x0) / 2 + 0.004), rz: Math.min(0.18, (z1 - z0) / 2 + 0.004), dos: Math.min(0.24, quant(dosZ, 0.97) ?? 0.12), avant: Math.min(0.24, -(quant(avZ, 0.03) ?? -0.12)) };
  mesures.set(cle, m);
  return m;
}

const NOMS = ['bracelet', 'montre', 'pendentif', 'cape', 'couronne'];
function poser(os, nom, geo, mat, matrice, sac) {
  const m = new THREE.Mesh(geo, mat);
  m.name = `bijou-${nom}`; m.userData.noShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false;
  m.matrix.copy(matrice); os.add(m); sac.push(m);
}
function fabriquer(human, k) {
  const sac = [], mc = matiereCristal();
  const nom = NOMS[k];
  if (!human.model) { // humain sculpté (palier Bas) : au groupe, aux cotes de human.js
    const g = human.group, M = new THREE.Matrix4();
    if (k < 2) { const b = k ? human.foreL : human.foreR; if (b) poser(b, nom, k ? montreGeo() : braceletGeo(), mc, M.makeScale(0.036, 0.036, 0.036).setPosition(0, -0.2, 0), sac); }
    if (k === 2) poser(g, nom, pendentifGeo(0.13), mc, M.makeTranslation(0, 1.53, 0), sac);
    if (k === 3) { M.makeTranslation(0, 1.5, 0); poser(g, nom, capeGeo(0.34, 0.13), matiereCape(), M, sac); poser(g, 'col', colGeo(0.34, 0.13), mc, M, sac); }
    if (k === 4) poser(g, nom, couronneGeo(0.115, 0.125), mc, M.makeTranslation(0, 1.83, 0), sac);
    return sac;
  }
  const R = repos(human.model), B = R && buste(R);
  if (!B) return sac;
  const m = mesurer(R, B), u = R.unite(B.nom);
  if (k < 2) {
    const c = k ? 'L' : 'R', main = R.P(`Bip01_${c}_Hand`), coude = R.P(`Bip01_${c}_Forearm`), doigt = R.P(`Bip01_${c}_Finger1`), petit = R.P(`Bip01_${c}_Finger4`) ?? R.P(`Bip01_${c}_Finger3`);
    if (!main || !coude) return sac;
    const y = coude.clone().sub(main).normalize(); // de la main vers le coude
    const paume = doigt && petit ? doigt.clone().sub(petit) : B.z.clone(); paume.addScaledVector(y, -paume.dot(y)).normalize();
    let z = paume.clone().cross(y).normalize(); if (z.dot(B.x) * (k ? -1 : 1) < 0) z.negate(); // le dessus du poignet regarde dehors
    const x = y.clone().cross(z);
    const a = R.attacher(`Bip01_${c}_Forearm`, main.clone().addScaledVector(y, 0.03 * u), x, y, z);
    poser(a.os, nom, k ? montreGeo() : braceletGeo(), mc, a.mat.multiply(new THREE.Matrix4().makeScale(0.037, 0.036, 0.031)), sac);
    return sac;
  }
  if (k === 4) {
    const o = B.cou.clone().addScaledVector(B.x, m.cx * u).addScaledVector(B.y, (m.haut - 0.075) * u).addScaledVector(B.z, m.cz * u);
    const a = R.attacher('Bip01_Head', o, B.x, B.y, B.z);
    poser(a.os, nom, couronneGeo(m.rx, m.rz), mc, a.mat, sac);
    return sac;
  }
  const a = R.attacher(B.nom, B.cou, B.x, B.y, B.z);
  if (k === 2) poser(a.os, nom, pendentifGeo(m.avant), mc, a.mat, sac);
  if (k === 3) { const e = (B.larg / u) * 0.5 + 0.045; poser(a.os, nom, capeGeo(e, m.dos), matiereCape(), a.mat, sac); poser(a.os, 'col', colGeo(e, m.dos), mc, a.mat, sac); }
  return sac;
}

/** Met, change ou retire les bijoux d'un humain (avatar ou sculpté) : `bj`, un bit par pièce. */
export function mettreBijoux(human, bj = 0, { sauf = 0 } = {}) {
  const g = human?.group;
  if (!g) return;
  const B = g.userData.bijoux ??= {};
  for (let k = 0; k < NOMS.length; k++) {
    const met = !!(bj & ~sauf & (1 << k));
    if (met && !B[k]) { try { B[k] = fabriquer(human, k); } catch (e) { console.warn('bijou', NOMS[k], e); B[k] = []; } }
    for (const m of B[k] ?? []) m.visible = met;
  }
}

/** les cinq pièces à leurs cotes moyennes, pour l'étal de Séraphine (cristalliere.js) : [nom, géométrie, matière] */
export const pourEtal = () => { const mc = matiereCristal(); return [['bracelet', braceletGeo(), mc], ['montre', montreGeo(), mc], ['pendentif', pendentifGeo(0.13), mc], ['cape', capeGeo(0.27, 0.13), matiereCape()], ['col', colGeo(0.27, 0.13), mc], ['couronne', couronneGeo(0.095, 0.115), mc]]; };
