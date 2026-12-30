// NUAGES EN VOLUME (27/12/2026, Polo : « c'est les nuages qui font le plus artificiel en vol, ils foutent à l'intérieur de
// la cabine, et un motif assez visible de haut »). Remplace merNuages.js (un champ de HAUTEURS traversé par le regard) :
// une vraie densité à trois dimensions, avec ses bourgeons, ses trous et son dessous plat, traversée par le regard dans
// une PETITE image (un tiers de l'écran en largeur et en hauteur), relue ensuite en grand. Dix fois moins de pixels
// calculés : quarante pas coûtent moins que les douze d'avant à pleine définition.
//   1. petite image : [lumière, distance, ciel reçu, opacité], les trois premiers multipliés par l'opacité
//   2. dans la scène : un voile plein écran posé À LA DISTANCE DU NUAGE (gl_FragDepth). Une montagne devant le cache, et
//      l'avion aussi : jamais plus près que `PRES` — plus de brouillard dans la cabine, on traverse vraiment le nuage.
// Pas de motif : quatre lectures tournées et décalées les unes des autres (41 km, 17 km, 3,9 km, 640 m), et la forme est
// déformée par la carte des régions.
import * as THREE from 'three';
import { cuire } from './nuagesBruit.js';

export const DESSOUS = 1870, DESSUS = 2560; // la couche (altitude au-dessus de Lyon, m)
const PRES = 75, PRES_BORD = 260; // à bord, l'avion est dessiné dix fois plus grand et plus loin (player/fov.js, loupe) : son nez et ses ailes dépassaient 75 m
const R = { eleve: [3, 40], moyen: [3.6, 32], bas: [5, 22] }; // réduction de l'image, pas du regard

const DENSITE = /* glsl */`
  uniform highp sampler3D uForme; uniform sampler2D uCarte; uniform float uY0, uY1, uCouv, uT; uniform vec2 uDec;
  float remap(float v, float a, float b) { return clamp((v - a) / (b - a), 0.0, 1.0); }
  // région : x couverture au-dessus de ce point, y hauteur des sommets, zw décalage de la forme
  vec4 region(vec2 p) {
    p += uDec + vec2(uT * 9.0, uT * 2.0);
    vec4 a = texture(uCarte, p / 41000.0), b = texture(uCarte, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 17300.0 + 0.31);
    float w = a.r * 0.6 + b.r * 0.4; // (somme de deux rangs : resserrée autour du milieu)
    return vec4(clamp(uCouv + (w - 0.5) * mix(1.5, 0.75, uCouv), 0.0, 1.0), clamp(0.30 + 0.85 * (a.g * 0.3 + b.g * 0.7), 0.0, 1.0), (b.gr - 0.5) * 520.0);
  }
  float forme(vec3 p, vec4 r, float lod) {
    float h = (p.y - uY0) / (uY1 - uY0); if (h <= 0.0 || h >= 1.0) return 0.0;
    vec3 q = vec3(p.x + uDec.x + uT * 9.0 + r.z, p.y * 1.25, p.z + uDec.y + uT * 2.0 + r.w);
    float n = textureLod(uForme, q / 3900.0, lod).r;
    float prof = smoothstep(0.0, 0.10, h) * (1.0 - smoothstep(r.y * 0.45, r.y, h)); // dessous plat, sommets plus ou moins hauts
    return remap(n * (0.35 + 0.65 * prof) * step(0.001, prof) + 0.18 * prof, 1.0 - r.x * 0.93, 1.0 - r.x * 0.93 + 0.28) * prof;
  }`;

export function creerNuages() {
  const vide3 = new THREE.Data3DTexture(new Uint8Array([0, 0]), 1, 1, 1); vide3.format = THREE.RGFormat; vide3.needsUpdate = true; const vide2 = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); vide2.needsUpdate = true;
  const U = { uForme: { value: vide3 }, uCarte: { value: vide2 }, uY0: { value: DESSOUS }, uY1: { value: DESSUS }, uCouv: { value: 0.5 }, uT: { value: 0 }, uDec: { value: new THREE.Vector2() }, uOeil: { value: new THREE.Vector3() }, uCam: { value: new THREE.Matrix4() }, uTan: { value: new THREE.Vector2(1, 1) }, uSoleil: { value: new THREE.Vector3(0, 1, 0) }, uMax: { value: 62000 } };
  const cible = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const marche = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, depthTest: false, depthWrite: false, defines: { NP: 40 },
    vertexShader: 'out vec2 vN; void main() { vN = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`precision highp float; precision highp sampler3D; in vec2 vN; out vec4 sortie; uniform vec3 uOeil, uSoleil; uniform mat4 uCam; uniform vec2 uTan; uniform float uMax; ${DENSITE}
      void main() {
        sortie = vec4(0.0); vec3 d = normalize(mat3(uCam) * vec3(vN * uTan, -1.0)), o = uOeil;
        // tranche traversée par le regard
        float t0 = 0.0, t1 = uMax;
        if (abs(d.y) > 1e-4) { float a = (uY0 - o.y) / d.y, b = (uY1 - o.y) / d.y; t0 = max(0.0, min(a, b)); t1 = min(uMax, max(a, b)); } else if (o.y < uY0 || o.y > uY1) return;
        if (t1 <= t0) return;
        float L = min(t1 - t0, 9000.0 + t0 * 0.9), bruit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        // pas serrés près de l'œil, de plus en plus longs
        float k = clamp(log2(L / 1500.0), 0.02, 3.4), e = exp(k) - 1.0, tr = 1.0, lum = 0.0, amb = 0.0, dist = 0.0, t = t0;
        float cosS = dot(d, uSoleil), phase = 0.62 + 0.5 * pow(max(cosS, 0.0), 5.0) + 0.16 * max(-cosS, 0.0);
        for (int i = 0; i < NP; i++) {
          float a = t0 + L * (exp(k * (float(i) + 0.0) / float(NP)) - 1.0) / e, b = t0 + L * (exp(k * (float(i) + 1.0) / float(NP)) - 1.0) / e, ds = b - a; t = a + ds * bruit;
          vec3 p = o + d * t; float lod = clamp(log2(max(t * 0.0032, ds * 0.4) / 61.0), 0.0, 4.0);
          vec4 r = region(p.xz); if (r.x < 0.02) continue;
          float D = forme(p, r, lod); if (D < 0.002) continue;
          // bourgeons : mordent les bords, de moins en moins loin de l'œil
          float fin = 1.0 - smoothstep(5000.0, 16000.0, t);
          if (fin > 0.0) { float g = textureLod(uForme, vec3(p.x + uDec.x + uT * 11.0, p.y, p.z + uDec.y).zxy / 640.0, clamp(log2(max(t * 0.0032, ds * 0.3) / 10.0), 0.0, 4.0)).g; if (t < 2200.0) g = mix(g, textureLod(uForme, vec3(p.z, p.x + uDec.x + uT * 12.0, p.y) / 211.0, clamp(log2(max(t * 0.0032, ds * 0.3) / 3.3), 0.0, 4.0)).g, 0.34 * (1.0 - smoothstep(900.0, 2200.0, t)));
            D = remap(D, (1.0 - g) * 0.62 * fin, 1.0); if (D < 0.002) continue; }
          // vers le soleil : trois relevés
          float ep = forme(p + uSoleil * 70.0, r, lod) * 90.0 + forme(p + uSoleil * 210.0, r, lod + 0.5) * 190.0 + forme(p + uSoleil * 520.0, r, lod + 1.0) * 420.0;
          float h = clamp((p.y - uY0) / (uY1 - uY0), 0.0, 1.0), da = 1.0 - exp(-D * ds * 0.016), poids = tr * da;
          float s = (0.86 * exp(-ep * 0.030) + 0.27 * exp(-ep * 0.0040)) * (1.0 - 0.4 * exp(-D * 10.0)) * phase; // lumière simple + rediffusée ; bords fins un peu moins blancs
          lum += poids * s; amb += poids * (0.46 + 0.54 * h * sqrt(h)) * (0.45 + 0.55 * exp(-ep * 0.010)); dist += poids * t; tr *= 1.0 - da; if (tr < 0.02) { tr = 0.0; break; }
        }
        float al = 1.0 - tr; if (al < 0.004) return;
        al *= 1.0 - smoothstep(uMax * 0.72, uMax * 0.98, dist / max(1.0 - tr, 0.004));
        float f = al / max(1.0 - tr, 0.004); sortie = vec4(lum * f, dist * f * 0.001, amb * f, al);
      }` });
  const V = { tN: { value: cible.texture }, uPx: { value: new THREE.Vector2(1, 1) }, uCam: U.uCam, uTan: U.uTan, uA: { value: 0 }, uLum: { value: new THREE.Color(1, 1, 1) }, uOmbre: { value: new THREE.Color(0.6, 0.66, 0.78) }, uLoin: { value: new THREE.Color(0.8, 0.85, 0.9) }, uVoile: { value: 21000 }, uPres: { value: PRES } };
  const voile = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: V, transparent: true, depthWrite: false, fog: false,
    // LA PROFONDEUR DU TRIANGLE compte aussi (30/12/2026, Polo : « l'avion disparaissait et réapparaissait avec les nuages ») : posé à 0, il
    // passait à ~6 m de l'œil, donc DEVANT l'avion, pour toute puce qui trie avant d'avoir calculé gl_FragDepth. Il est désormais à la distance
    // la plus proche qu'un nuage puisse prendre : l'avion reste devant quoi qu'il arrive.
    vertexShader: 'out vec2 vN; uniform vec2 uTan; uniform float uPres; void main() { vN = position.xy; float z = uPres / length(vec3(uTan, 1.0)); gl_Position = vec4(position.xy, clamp((projectionMatrix[2][2] * -z + projectionMatrix[3][2]) / z, -1.0, 1.0), 1.0); }',
    fragmentShader: /* glsl */`precision highp float; in vec2 vN; layout(location = 0) out highp vec4 pc_fragColor;
      #define gl_FragColor pc_fragColor
      uniform sampler2D tN; uniform vec2 uPx, uTan; uniform mat4 uCam, projectionMatrix; uniform vec3 uLum, uOmbre, uLoin; uniform float uA, uVoile, uPres;
      void main() {
        // (cinq lectures : le grain du semis de la petite image se fond)
        vec2 u = vN * 0.5 + 0.5; vec4 s = texture(tN, u) * 0.28 + (texture(tN, u + uPx * vec2(0.9, 0.35)) + texture(tN, u + uPx * vec2(-0.35, 0.9)) + texture(tN, u + uPx * vec2(-0.9, -0.35)) + texture(tN, u + uPx * vec2(0.35, -0.9))) * 0.18;
        if (s.a < 0.004) discard;
        vec3 v = s.rgb / s.a; float dist = v.y * 1000.0, z = max(uPres, dist) / length(vec3(vN * uTan, 1.0));
        gl_FragDepth = clamp(0.5 * (projectionMatrix[2][2] * -z + projectionMatrix[3][2]) / z + 0.5, 0.0, 1.0);
        vec3 c = uOmbre * (0.08 + 0.64 * v.z) + uLum * v.x * 0.80;
        c = mix(c, uLoin, 1.0 - exp(-dist * dist / (2.0 * uVoile * uVoile)));
        gl_FragColor = vec4(c, s.a * uA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  voile.name = 'nuages-volume'; voile.visible = false; voile.frustumCulled = false; voile.renderOrder = 2.5; Object.assign(voile.userData, { noCull: true, noTile: true, noShadow: true, noSeason: true, horsPanorama: true });
  const ecran = new THREE.Scene(), tri = new THREE.Mesh(voile.geometry, marche), plat = new THREE.Camera(), taille = new THREE.Vector2(), noir = new THREE.Color(); tri.frustumCulled = false; ecran.add(tri); ecran.matrixWorldAutoUpdate = false;
  let four = null;
  const O = { mesh: voile, U, V, cible, passe: 0,
    /** à appeler à chaque image jusqu'à ce que ce soit vrai : bruits faits dans un worker, par tranches sinon */
    cuire(renderer) {
      if (four === true) return true;
      if (!four) { four = { gen: null, fini: null }; try { const w = new Worker(new URL('./nuages.worker.js', import.meta.url), { type: 'module' }), repli = () => { four.gen ??= cuire(); w.terminate(); }; w.onmessage = (e) => { four.fini = e.data; w.terminate(); }; w.onerror = repli; w.postMessage(0); } catch { four.gen = cuire(); } }
      if (four.gen) { const r = four.gen.next(); if (r.done) four.fini = r.value; } if (!four.fini) return false; const { V: v, W, n, m } = four.fini;
      const f = new THREE.Data3DTexture(v, n, n, n); f.format = THREE.RGFormat; f.wrapS = f.wrapT = f.wrapR = THREE.RepeatWrapping; f.magFilter = THREE.LinearFilter; f.minFilter = THREE.LinearMipmapLinearFilter; f.generateMipmaps = true; f.unpackAlignment = 1; f.needsUpdate = true;
      const c = new THREE.DataTexture(W, m, m); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.magFilter = THREE.LinearFilter; c.minFilter = THREE.LinearMipmapLinearFilter; c.generateMipmaps = true; c.needsUpdate = true;
      renderer.initTexture(f); renderer.initTexture(c); U.uForme.value = f; U.uCarte.value = c; four = true; return true;
    },
    get pret() { return four === true; },
    /** la petite image, juste avant le vrai rendu de la scène */
    rendre(renderer, cam, palier = 'eleve', freine = 1, aBord = false) {
      if (!voile.visible) return; V.uPres.value = aBord ? PRES_BORD : PRES; let [red, pas] = R[palier] ?? R.moyen; red *= freine; renderer.getDrawingBufferSize(taille); const w = Math.max(2, Math.ceil(taille.x / red)), h = Math.max(2, Math.ceil(taille.y / red));
      if (cible.width !== w || cible.height !== h) cible.setSize(w, h); if (marche.defines.NP !== pas) { marche.defines.NP = pas; marche.needsUpdate = true; }
      cam.updateMatrixWorld(); U.uCam.value.copy(cam.matrixWorld); U.uOeil.value.setFromMatrixPosition(cam.matrixWorld); const P = cam.projectionMatrix.elements; U.uTan.value.set(1 / P[0], 1 / P[5]); V.uPx.value.set(1 / w, 1 / h);
      const rt = renderer.getRenderTarget(), sm = renderer.shadowMap, a = sm.autoUpdate, n = sm.needsUpdate, al = renderer.getClearAlpha(), ac = renderer.autoClear; renderer.getClearColor(noir); sm.autoUpdate = false; sm.needsUpdate = false; renderer.autoClear = false;
      renderer.setRenderTarget(cible); renderer.render(ecran, plat); renderer.setRenderTarget(rt); renderer.autoClear = ac; renderer.setClearColor(noir, al); sm.autoUpdate = a; sm.needsUpdate = n; O.passe++;
    } };
  return O;
}
