// RENDU DES BÊTES : par espèce, trois finesses en InstancedMesh (le shader anime tout : pas de squelette, pas de
// texture). `creerRendu(scene, …)` → { lot(nom), poser(bêtes, œil), … }. Une bête affichée = { nom, x, y, z, yaw, tang,
// roul, ech, phase, amp, galop, cou, tete, regard, couche, assis, queue, graine, teinte, teinte2, motif }.
import * as THREE from 'three';
import { reperes, patronDe } from './modeles.js';

export const MOTIFS = { uni: 0, pie: 1, tigre: 2, ventre: 3, masque: 4, marcassin: 5, feu: 6 };
const CAP = [6, 18, 44], PRES = [1, 1, 1]; // places par finesse
const VPARS = `
  attribute vec4 aP; attribute vec3 aT; attribute vec4 aI; attribute vec4 aJ; attribute vec4 aC;
  uniform vec4 uA1, uA2, uA3; uniform vec2 uAs; uniform float uT; vec3 anP, anN;
  void rx(inout vec3 p, inout vec3 n, vec2 c, float a) { float s = sin(a), k = cos(a); vec2 d = p.yz - c; p.yz = c + vec2(d.x * k - d.y * s, d.x * s + d.y * k); n.yz = vec2(n.y * k - n.z * s, n.y * s + n.z * k); }
  void ry(inout vec3 p, inout vec3 n, float z, float a) { float s = sin(a), k = cos(a); vec2 d = vec2(p.x, p.z - z); p.x = d.x * k + d.y * s; p.z = z - d.x * s + d.y * k; n.xz = vec2(n.x * k + n.z * s, -n.x * s + n.z * k); }
  void animer(inout vec3 p, inout vec3 n) {
    float av = aP.w, zp = mix(uA1.w, uA1.z, av), g = aI.z, cou = aJ.y, as = aJ.z;
    float ph = 6.28318 * (aI.x + mix(aP.z * 0.5 + av * 0.25, av * 0.52 + aP.z * 0.11, g)), S = sin(ph), K = cos(ph);
    float haut = aI.y * mix(0.4, 0.78, g) * S, bas = -aI.y * max(0.0, K) * mix(0.75, 1.5, g) * mix(0.55, 1.0, av);
    haut += cou * mix(1.25, 1.35, av) + as * (av > 0.5 ? -uAs.x : 1.15); bas += -cou * 2.45 - as * (av > 0.5 ? 0.0 : 1.75);
    if (aP.y > 0.0) rx(p, n, vec2(uA1.y, zp), bas * aP.y);
    if (aP.x > 0.0) rx(p, n, vec2(uA1.x, zp), haut * aP.x);
    if (aT.z > 0.0) { float w = sin(uT * mix(2.2, 11.0, step(0.5, aC.y)) + aC.x * 40.0) * aC.y; ry(p, n, uA3.y, w * aT.z); rx(p, n, uA3.xy, (-g * aI.y * 0.5 + as * uAs.x * 0.9) * aT.z); }
    if (aT.x > 0.0) { rx(p, n, uA2.zw, aJ.x * aT.y); ry(p, n, uA2.y, aJ.w * aT.x); rx(p, n, uA2.xy, aI.w * aT.x); }
    // souffle, galop : le tronc se balance ; couché, assis
    float br = sin(uT * 1.7 + aC.x * 30.0) * 0.012 * (1.0 - aP.x) * (1.0 - aT.x); p.x *= 1.0 + br;
    rx(p, n, vec2(uA1.x, 0.0), aI.y * g * 0.13 * sin(6.28318 * aI.x + 0.6)); p.y += aI.y * (g * 0.09 * uA3.z * (0.5 + 0.5 * sin(6.28318 * aI.x * 1.0)) + (1.0 - g) * 0.012 * uA3.z * sin(12.5664 * aI.x));
    if (as > 0.0) { rx(p, n, vec2(uA1.x, uA1.w), as * uAs.x); p.y -= as * uAs.y; }
    p.y -= cou * uA3.w; if (cou + as > 0.0) p.y = max(p.y, 0.012);
  }`;
const FPARS = `
  varying vec3 vAn; varying vec4 vAc; varying vec3 vA2; uniform vec3 uPoil; uniform vec4 uA1f;
  float aH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float aN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(aH(i), aH(i + vec3(1, 0, 0)), f.x), mix(aH(i + vec3(0, 1, 0)), aH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(aH(i + vec3(0, 0, 1)), aH(i + vec3(1, 0, 1)), f.x), mix(aH(i + vec3(0, 1, 1)), aH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float aPoil;`;

function patcher(mat, U, profondeur) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    let v = sh.vertexShader.replace('#include <common>', `#include <common>\n${VPARS}\n${profondeur ? '' : 'attribute vec3 aK; varying vec3 vAn; varying vec4 vAc; varying vec3 vA2;'}`);
    if (profondeur) v = v.replace('#include <begin_vertex>', 'vec3 transformed = position; { vec3 nn = vec3(0.0, 1.0, 0.0); animer(transformed, nn); }');
    else v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nanP = position; anN = objectNormal; animer(anP, anN); objectNormal = anN; vAn = position; vAc = aC; vA2 = aK;').replace('#include <begin_vertex>', 'vec3 transformed = anP;');
    sh.vertexShader = v;
    if (profondeur) return;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FPARS}`)
      .replace('#include <color_fragment>', `
        vec3 aB = vColor * vColor; float aM = vAc.z, aS = vAc.x * 57.0; vec3 q = vAn / uA1f.w; // (couleur rangée en racine ; q : en longueurs de corps)
        float clair = 0.0;
        if (aM > 0.5 && aM < 1.5) clair = smoothstep(0.5, 0.54, aN(q * vec3(4.2, 4.6, 4.4) + aS) * 0.8 + aN(q * 12.0 + aS) * 0.2); // pie
        else if (aM < 2.5 && aM > 1.5) clair = smoothstep(0.35, 0.75, sin((q.z * 1.0 + aN(q * 7.0 + aS) * 0.16) * 58.0) * 0.5 + 0.5) * smoothstep(0.12, 0.3, q.y + 0.1) * smoothstep(uA1f.z - 0.06, uA1f.z + 0.12, q.z) * 0.62; // tigré
        else if (aM < 3.5 && aM > 2.5) clair = smoothstep(0.07, -0.02, q.y - uA1f.y - q.z * -0.12 + (aN(q * 8.0 + aS) - 0.5) * 0.12); // ventre et chaussettes
        else if (aM < 4.5 && aM > 3.5) clair = max(smoothstep(uA1f.z, uA1f.z - 0.2, q.z), max(smoothstep(0.62, 0.8, q.z), smoothstep(uA1f.y * 0.62, uA1f.y * 0.3, q.y))); // extrémités
        else if (aM < 5.5 && aM > 4.5) clair = smoothstep(0.2, 0.75, sin(q.y * 52.0 + sin(q.z * 9.0) * 0.6) * 0.5 + 0.5) * smoothstep(0.55, 0.4, abs(q.z)); // marcassin : rayures en long
        else if (aM > 5.5) clair = max(smoothstep(uA1f.y * 0.8, uA1f.y * 0.5, q.y), smoothstep(uA1f.z - 0.16, uA1f.z - 0.24, q.z)); // noir et feu
        float sombre = step(max(aB.r, max(aB.g, aB.b)), 0.012); aB = mix(aB, vA2, clair * (1.0 - sombre));
        float aPx = max(length(dFdx(vAn)), length(dFdy(vAn)));
        aPoil = (aN(vAn * vec3(uPoil.x, uPoil.x, uPoil.x * uPoil.z) + aS) - 0.5) * (1.0 - smoothstep(0.25, 0.9, aPx * uPoil.x));
        aB *= 0.9 + 0.2 * aN(vAn * 6.0 + aS) + aPoil * (uPoil.z > 0.9 ? 0.95 : 0.5); aB *= mix(0.72, 1.0, smoothstep(0.0, uA1f.x, vAn.y)); // (poil ; plus sombre vers le sol)
        diffuseColor.rgb *= aB;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float dt = dot(dx, r1);
          vec3 gr = sign(dt) * (dFdx(aPoil) * r1 + dFdy(aPoil) * r2) * uPoil.y; vec3 nn = abs(dt) * normal - gr; float l = dot(nn, nn); if (l > 1e-14) normal = nn * inversesqrt(l); }`);
  };
  mat.customProgramCacheKey = () => (profondeur ? 'bete-ombre2' : 'bete2');
  mat.defines = { ...mat.defines, NO_SNOW: '' }; mat.userData.noSeason = true;
  return mat;
}

export function creerRendu(scene, { ombres = true, worker = true, palier = 'moyen' } = {}) {
  const T = { value: 0 }, lots = new Map(), demandes = [], G = new THREE.Group(); G.name = 'animaux'; Object.assign(G.userData, { noCull: true, noTile: true, horsPanorama: true }); scene.add(G);
  let W = null, enCours = null;
  const place = (g) => { // tableaux → géométrie, instances comprises
    const L = lots.get(g.nom), f = g.finesse, cap = CAP[f], geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(g.nor, 3, true)); geo.setAttribute('color', new THREE.BufferAttribute(g.col, 3, true));
    geo.setAttribute('aP', new THREE.BufferAttribute(g.aP, 4)); geo.setAttribute('aT', new THREE.BufferAttribute(g.aT, 3)); geo.setIndex(new THREE.BufferAttribute(g.idx, 1));
    for (const [k, n] of [['aI', 4], ['aJ', 4], ['aC', 4], ['aK', 3]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); }
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const im = new THREE.InstancedMesh(geo, L.mat, cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.setColorAt(0, new THREE.Color(1, 1, 1)); im.count = 0; im.visible = false; im.frustumCulled = false; im.name = `bete-${g.nom}-${f}`;
    im.castShadow = ombres && f < 2; im.customDepthMaterial = L.ombre; im.userData.noCull = im.userData.noTile = true; G.add(im); L.im[f] = im;
  };
  const suite = async () => {
    if (enCours || !demandes.length) return; enCours = demandes.shift();
    const fait = (g) => { try { place(g); } catch (e) { console.error('[animaux]', e); } enCours = null; suite(); };
    if (worker && !W) try { W = new Worker(new URL('./animaux.worker.js', import.meta.url), { type: 'module' }); } catch { worker = false; }
    if (W) { W.onmessage = (e) => { if (e.data.ok) fait(e.data.g); else { console.warn('[animaux]', e.data.erreur); enCours = null; suite(); } }; W.onerror = () => { W.terminate(); W = null; worker = false; demandes.unshift(enCours); enCours = null; suite(); }; W.postMessage(enCours); }
    else { const { tailler } = await import('./modeles.js'); fait(tailler(enCours.nom, enCours.finesse)); }
  };
  function lot(nom) {
    let L = lots.get(nom); if (L) return L;
    const R = reperes(nom), P = patronDe(nom), long = R.l, drop = Math.min(R.hanche * 0.72, (R.zR - R.zA) * 0.7), U = { uT: T, uA1: { value: new THREE.Vector4(R.hanche, R.genou, R.zA, R.zR) }, uA2: { value: new THREE.Vector4(...R.cou, ...R.nuque) }, uA3: { value: new THREE.Vector4(...R.queue, R.h, R.yT - R.p * 0.92) },
      uAs: { value: new THREE.Vector2(Math.asin(drop / (R.zR - R.zA)), drop) }, uPoil: { value: new THREE.Vector3(P.laine ? 26 : P.garrot ? 60 : 24 / long + 34, P.laine ? 0.014 : P.garrot ? 0.012 : 0.004, P.laine ? 1 : 0.35) }, uA1f: { value: new THREE.Vector4(R.yT, R.yT / long, R.nuque[1] / long, long) } };
    L = { nom, im: [], mat: patcher(new THREE.MeshLambertMaterial({ vertexColors: true }), U, false), ombre: patcher(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), U, true), R };
    lots.set(nom, L); for (const f of [2, 1, 0]) if (f || palier !== 'bas') demandes.push({ nom, finesse: f }); suite(); return L;
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S = new THREE.Vector3(), Cc = new THREE.Color(), n = new Map();
  const D = palier === 'eleve' ? [16, 55] : [9, 38];
  /** les bêtes à dessiner cette image, déjà triées de la plus proche à la plus lointaine (champ d = distance) */
  function poser(L, dt, o = null) {
    if (o && Math.hypot(o.x - G.position.x, o.z - G.position.z) > 600) { G.position.set(Math.round(o.x), 0, Math.round(o.z)); G.updateMatrixWorld(true); } // (loin de Lyon, les flottants tremblent)
    T.value = (T.value + dt) % 3600; n.clear();
    for (const b of L) {
      const lt = lot(b.nom); let f = b.d < D[0] ? 0 : b.d < D[1] ? 1 : 2, c = n.get(lt); if (!c) n.set(lt, (c = [0, 0, 0]));
      while (f < 3 && (!lt.im[f] || c[f] >= CAP[f])) f++; if (f > 2) { f = [2, 1, 0].find((k) => lt.im[k] && c[k] < CAP[k]) ?? -1; if (f < 0) continue; }
      const im = lt.im[f], k = c[f]++, g = im.geometry.attributes;
      im.setMatrixAt(k, M.compose(V.set(b.x - G.position.x, b.y, b.z - G.position.z), Q.setFromEuler(E.set(b.tang ?? 0, b.yaw, b.roul ?? 0)), S.setScalar(b.ech ?? 1))); im.setColorAt(k, Cc.setRGB(...(b.teinte ?? [1, 1, 1]).map(Math.sqrt)));
      g.aI.setXYZW(k, b.phase, b.amp, b.galop, b.cou); g.aJ.setXYZW(k, b.tete, b.couche, b.assis, b.regard); g.aC.setXYZW(k, b.graine, b.queue, b.motif ?? 0, 0); g.aK.setXYZ(k, ...(b.teinte2 ?? [1, 1, 1]));
    }
    for (const lt of lots.values()) { const c = n.get(lt); lt.im.forEach((im, f) => { const k = c?.[f] ?? 0; im.count = k; im.visible = k > 0; if (!k) return; const g = im.geometry.attributes; for (const a of [im.instanceMatrix, im.instanceColor, g.aI, g.aJ, g.aC, g.aK]) a.needsUpdate = true; }); }
  }
  return { groupe: G, lot, poser, get pret() { return !enCours && !demandes.length; }, lots };
}

/** angles du cou et de la tête pour que le mufle touche le sol (brouter, fouiller) */
export function poseBroute(nom) {
  const R = reperes(nom), [cy, cz] = R.cou, L = Math.hypot(R.nuque[0] - cy, R.nuque[1] - cz), a0 = Math.atan2(R.nuque[0] - cy, cz - R.nuque[1]);
  let best = [-1, -0.4], e = 1e9;
  for (let c = 0; c > -2.4; c -= 0.04) { const t = Math.max(-1.1, Math.min(0.9, -1.25 - (-0.52 + c))), y = cy + Math.sin(a0 + c) * L + Math.sin(-0.52 + c + t) * R.mus, d = Math.abs(y - 0.05 * R.h); if (d < e) { e = d; best = [c, t]; } }
  return best;
}
