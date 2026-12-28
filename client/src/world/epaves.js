// ÉPAVES DE VOITURES (28/12/2026, Polo : « les voitures elles vont exploser quand on tire dessus avec le char ») :
// la tôle calcinée (braises qui s'éteignent), les flammes et la fumée. Aucune lumière dynamique, aucun fichier.
//  - `creerFeu` : UN nuage de points pour toutes les épaves (flammes additives et fumée opaque dans le même dessin).
//  - `carcasse` : la voiture d'origine, cabossée (déplacement lisse des sommets, une géométrie par modèle) et noircie.
import * as THREE from 'three';
import { carGeometry } from './carModels.js';

export function creerFeu(scene, { bas = false } = {}) {
  const N = 8, F = bas ? 8 : 16, K = bas ? 10 : 20, X = bas ? 18 : 34, P = F + K + X, // flammes, fumée, boule de feu
    a = new Float32Array(N * P * 4);
  for (let s = 0; s < N; s++) for (let i = 0; i < P; i++) a.set([s, ((i * 0.618 + s * 0.13) % 1), i < F ? 0 : i < F + K ? 1 : 2, (Math.sin(i * 91.7 + s * 17.3) * 4375.5) % 1], (s * P + i) * 4);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * P * 3), 3)); g.setAttribute('aF', new THREE.BufferAttribute(a, 4));
  const U = { uT: { value: 0 }, uPx: { value: 700 }, uJour: { value: 1 }, uS: { value: Array.from({ length: N }, () => new THREE.Vector4(0, -99, 0, 0)) }, uF: { value: new Float32Array(N) }, uA: { value: new Float32Array(N).fill(99) }, uO: { value: Array.from({ length: N }, () => new THREE.Vector3(0, -99, 0)) } };
  const o = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute vec4 aF; uniform float uT, uPx; uniform vec4 uS[${N}]; uniform float uF[${N}], uA[${N}]; uniform vec3 uO[${N}]; varying vec4 vA; varying float vG;
      void main() {
        int s = int(aF.x + 0.5); vec4 S = uS[s]; float feu = uF[s], fumee = S.w, h = aF.w;
        if (aF.z > 1.5) { // BOULE DE FEU : elle gonfle d'un coup, monte, vire à la suie
          float T = uA[s], k = T / (1.5 + 0.9 * abs(h)), z = 1.0 - 2.0 * aF.y, q = sqrt(1.0 - z * z), w = aF.y * 251.3; vec3 d = vec3(cos(w) * q, abs(z) * 0.9 + 0.1, sin(w) * q);
          vec3 p = uO[s] + d * (3.1 + 1.6 * h) * (1.0 - exp(-5.0 * T)) + vec3(T * 0.5, T * 1.9 * (0.6 + abs(h)), 0.0); vA = vec4(k, 1.0 - smoothstep(0.55, 1.0, k), h, w); vG = 2.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = k < 1.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = clamp(uPx * mix(1.5, 4.6, 1.0 - exp(-3.0 * T)) / max(0.4, -mv.z), 1.0, 700.0); return;
        }
        bool f = aF.z < 0.5;
        float k = fract(uT * (f ? 1.15 + 0.5 * abs(h) : 0.17) + aF.y), a = aF.y * 43.98, r = f ? 0.95 : 0.7; vec3 p = S.xyz + vec3(cos(a) * r * h, 0.0, sin(a) * r * h * 1.6);
        float t = f ? 1.0 - k : 1.0, px;
        if (k / (f ? 1.15 + 0.5 * abs(h) : 0.17) > uA[s]) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; return; } // (pas encore née)
        if (f) { p.y += 0.25 + k * 1.75 * (0.6 + 0.4 * feu); p.xz *= 1.0; px = mix(1.0, 0.25, k) * (0.7 + 0.5 * abs(h)); }
        else { p += vec3(k * k * 5.5 + sin(k * 7.0 + a) * 0.5 * k, 0.9 + k * 13.0, k * 1.6 + cos(k * 6.0 + a) * 0.5 * k); px = mix(0.9, 5.2, sqrt(k)); }
        float I = f ? feu : fumee; vG = f ? 0.0 : 1.0; vA = vec4(k, I * smoothstep(0.0, 0.12, k) * (f ? t : 1.0 - smoothstep(0.45, 1.0, k)), h, a);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = I > 0.01 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = clamp(uPx * px / max(0.4, -mv.z), 1.0, 420.0);
      }`,
    fragmentShader: `
      uniform float uJour, uT; varying vec4 vA; varying float vG;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0; float n = sin(q.x * 5.0 + vA.w + uT * 1.7) * sin(q.y * 4.0 - vA.w * 1.7) * 0.16, d = length(q) + n; float m = 1.0 - smoothstep(0.25, 0.95, d); if (m * vA.y < 0.004) discard;
        if (vG > 1.5) { // blanc, jaune, orange, puis la fumée noire
          float ch = clamp(1.25 - vA.x * 2.1 - d * 0.45 + n, 0.0, 1.0); vec3 c = mix(vec3(0.75, 0.10, 0.01), vec3(1.0, 0.55, 0.12), smoothstep(0.15, 0.5, ch)); c = mix(c, vec3(1.0, 0.95, 0.75), smoothstep(0.6, 0.95, ch));
          float s = 1.0 - smoothstep(0.0, 0.22, ch), a = m * vA.y; gl_FragColor = vec4(mix(c * (0.55 + ch), vec3(0.05) * mix(0.4, 1.2, uJour), s) * a * 0.8, a * mix(0.35, 0.72, s));
        } else if (vG < 0.5) { vec3 c = mix(vec3(1.0, 0.78, 0.32), vec3(0.95, 0.22, 0.04), smoothstep(0.05, 0.75, vA.x + d * 0.35)); gl_FragColor = vec4(c * m * vA.y * 1.15, 0.0); }
        else { float v = mix(0.03, 0.15, vA.x) * mix(0.35, 1.0, uJour); gl_FragColor = vec4((vec3(v) + vec3(0.5, 0.16, 0.03) * (1.0 - smoothstep(0.0, 0.16, vA.x)) * 0.5) * m * vA.y * 0.62, m * vA.y * 0.62); }
        #include <colorspace_fragment>
      }` }));
  o.name = 'epaves-feu'; o.frustumCulled = false; o.visible = false; o.renderOrder = 4; Object.assign(o.userData, { noCull: true, noShadow: true, noTile: true }); scene.add(o);
  // onde au sol : un anneau de poussière et de lumière qui s'ouvre en une demi-seconde
  const ondes = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uT: { value: 9 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vP; uniform float uT; void main() { float r = length(vP), k = clamp(uT / 0.55, 0.0, 1.0), R = 1.0 - pow(1.0 - k, 2.5), b = exp(-pow((r - R * 0.92) / (0.05 + 0.07 * k), 2.0)) + 0.35 * exp(-r * 5.0) * (1.0 - k); gl_FragColor = vec4(vec3(1.0, 0.72, 0.42) * b * (1.0 - k) * step(r, 1.0) * 0.8, 1.0); }' })); m.name = 'epaves-onde'; m.visible = false; m.scale.set(9, 1, 9); m.renderOrder = 3; Object.assign(m.userData, { noCull: true, noShadow: true, noTile: true }); scene.add(m); return m; });
  let rangOnde = 0; const onde = (x, y, z) => { const m = ondes[rangOnde++ % ondes.length]; m.position.set(x, y + 0.12, z); m.material.uniforms.uT.value = 0; m.visible = true; m.updateMatrix(); m.updateMatrixWorld(true); };
  let rang = 0; const pris = Array(N).fill(null);
  return { objet: o, onde,
    /** un foyer : { x, y, z } se déplacent avec l'épave ; flammes ~14 s, fumée ~40 s */
    allumer(ox = 0, oy = -99, oz = 0) { const i = rang; rang = (rang + 1) % N; U.uO.value[i].set(ox, oy, oz); U.uA.value[i] = 0; const f = { i, x: 0, y: -99, z: 0, t: 0 }; if (pris[i]) pris[i].t = 1e9; pris[i] = f; return f; },
    image(dt, { px, jour }) {
      for (const m of ondes) if (m.visible) { const u = m.material.uniforms.uT; u.value += dt; if (u.value > 0.55) m.visible = false; }
      let actif = false; U.uT.value = (U.uT.value + dt) % 1000; U.uPx.value = px; U.uJour.value = jour;
      pris.forEach((f, i) => { if (!f) return; f.t += dt; U.uA.value[i] = f.t; const S = U.uS.value[i], feu = Math.max(0, Math.min(1, (15 - f.t) / 7)), fum = Math.max(0, Math.min(1, (44 - f.t) / 18)); S.set(f.x, f.y, f.z, fum); U.uF.value[i] = feu; if (fum <= 0) { pris[i] = null; S.w = 0; } else actif = true; });
      o.visible = actif;
    } };
}

const geos = new Map();
/** même déformation pour deux sommets au même endroit : aucune fente entre les pièces */
function cabosser(g) {
  const p = g.attributes.position; g.computeBoundingBox(); const H = g.boundingBox.max.y, L = g.boundingBox.max.z;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = Math.max(0, y / H - 0.45), b = Math.sin(x * 4.1 + z * 2.3) * Math.sin(z * 3.7 - y * 3.1) + 0.6 * Math.sin(x * 9.0 + y * 7.0 + z * 6.1);
    p.setXYZ(i, x * (1 + 0.05 * Math.sin(z * 2.9)) + b * 0.02, y - h * (0.24 + 0.16 * Math.sin(z * 1.9 + 0.6)) + b * 0.018 * Math.min(1, y * 3), z + (Math.abs(z) / L) ** 3 * -Math.sign(z) * 0.14 + b * 0.02);
  }
  p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
function geoCarcasse(type) {
  if (!geos.has(type)) { const s = carGeometry(type, 1), g = new THREE.BufferGeometry(); g.setAttribute('position', s.attributes.position.clone()); if (s.index) g.setIndex(s.index.clone()); const fx = s.attributes.carFx; if (fx) g.setAttribute('aVitre', new THREE.BufferAttribute(Float32Array.from({ length: fx.count }, (_, i) => (Math.floor(fx.getX(i) + 1e-4) === 4 ? 1 : 0)), 1)); geos.set(type, cabosser(g)); }
  return geos.get(type);
}
function matiere() { // tôle brûlée : suie, rouille, cendre ; braises (uB) qui s'éteignent
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }); m.userData.braise = { value: 1 }; m.userData.noSeason = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uB = m.userData.braise;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aVitre; varying vec3 vEp; varying float vVi;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEp = position; vVi = aVitre;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vEp; varying float vVi; uniform float uB;
      float eH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float eN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(eH(i), eH(i + vec3(1, 0, 0)), f.x), mix(eH(i + vec3(0, 1, 0)), eH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(eH(i + vec3(0, 0, 1)), eH(i + vec3(1, 0, 1)), f.x), mix(eH(i + vec3(0, 1, 1)), eH(i + 1.0), f.x), f.y), f.z); }`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vVi > 0.5) discard; // (les vitres ont volé)')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float e1 = eN(vEp * 3.1 + 40.0), e2 = eN(vEp * 13.0 + 80.0); vec3 eC = mix(vec3(0.012, 0.011, 0.010), vec3(0.085, 0.036, 0.016), smoothstep(0.42, 0.8, e1)); eC = mix(eC, vec3(0.17, 0.165, 0.155), smoothstep(0.62, 0.95, e2) * 0.5); diffuseColor.rgb = eC;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.24, 0.03) * uB * smoothstep(0.66, 0.98, e1 * 0.75 + e2 * 0.35) * (0.7 + 0.5 * e2);');
  };
  m.customProgramCacheKey = () => 'epave'; return m;
}
/** objet noirci : `modele` = le vrai modèle chargé (voitures d'exposition), sinon la voiture de l'atelier */
export function carcasse(type, modele = null) {
  const m = matiere(), g = new THREE.Group(); g.userData.matiere = m;
  if (modele) { const c = modele.clone(true); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.visible = true; c.traverse((o) => { if (!o.isMesh) return; o.visible = true; o.geometry = cabosserUne(o.geometry); o.material = m; }); g.add(c); } else g.add(new THREE.Mesh(geoCarcasse(type), m));
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } }); g.name = 'epave'; Object.assign(g.userData, { noCull: true, noTile: true, noSeason: true }); return g;
}
const uneFois = new WeakMap();
function cabosserUne(g) { if (!uneFois.has(g)) { const c = new THREE.BufferGeometry(), s = g.attributes.position, p = new Float32Array(s.count * 3); for (let i = 0; i < s.count; i++) p.set([s.getX(i), s.getY(i), s.getZ(i)], i * 3); c.setAttribute('position', new THREE.BufferAttribute(p, 3)); if (g.index) c.setIndex(g.index); uneFois.set(g, c); c.computeVertexNormals(); } return uneFois.get(g); }
