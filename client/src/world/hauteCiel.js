// LE CIEL DE HAUTE ALTITUDE (26/12/2026, Polo : « augmenter le plafond de la skybox… sans trop d'impact sur les perfs ? ») :
// le Rafale monte à 15 240 m, comme le vrai. Là-haut la ville détaillée n'est plus dessinée du tout (couronne.js) ; il
// reste à montrer ce qu'on voit d'un avion : la MER DE NUAGES quand il fait gris en bas (et le soleil au-dessus), un
// ciel qui fonce, et la vraie région jusqu'à 65 km (photo IGN, `public/bron/region.webp`, chargée en montant).
//   ctx.auDessus = 0 (sous les nuages) → 1 (au-dessus) : main.js, sky.js et weather.js lui rendent le beau temps.
import * as THREE from 'three';
import { BED_Y } from './city.js';
import { lisse } from './hauteur.js';

export const NUAGES = 2100, REGION = 65536; // altitude du dessus de la couche ; demi-côté de la photo (m)

export function createHauteCiel(ctx, { scene, camera, renderer }) {
  const S = { k: 0, dans: 0, region: null, etat: 'repos' };
  // ---------- mer de nuages : un disque, sa houle dans le shader (aucun triangle à sculpter)
  const U = { uP: { value: new THREE.Vector3() }, uT: { value: 0 }, uA: { value: 0 }, uC: { value: 1 }, uSoleil: { value: new THREE.Vector3(0, 1, 0) }, uLum: { value: new THREE.Color(1, 1, 1) }, uOmbre: { value: new THREE.Color(0.6, 0.66, 0.78) }, uLoin: { value: new THREE.Color(0.8, 0.85, 0.9) } };
  const mer = new THREE.Mesh(new THREE.CircleGeometry(62000, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      varying vec3 vW; uniform vec3 uP, uSoleil, uLum, uOmbre, uLoin; uniform float uT, uA, uC;
      // (hachage entier : en flottants, des cassures droites apparaissent loin de l'origine — sky.js)
      float h(vec2 p) { uvec2 q = uvec2(ivec2(p)) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; return float(n & 65535u) / 65535.0; }
      float b(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
      const mat2 R = mat2(0.8, -0.6, 0.6, 0.8);
      // houle : grands moutons (dessus ronds, creux nets), puis bourgeons ; chaque octave s'efface quand elle tient sous le pixel
      float houle(vec2 p, float px) { float v = 0.0, a = 0.5, f = 1.0 / 2600.0; for (int i = 0; i < 5; i++) { float n = b(p * f + 17.0 * float(i)); float q = abs(2.0 * n - 1.0); n = mix(n, 1.0 - (1.0 - q) * (1.0 - q), 0.28); v += a * mix(0.60, n, 1.0 - smoothstep(0.25, 0.8, px * f)); p = R * p; f *= 2.3; a *= 0.52; } return v; }
      void main() {
        vec2 p = vW.xz + vec2(uT * 9.0, uT * 2.0); float d = distance(vW, uP), px = max(length(dFdx(vW.xz)), length(dFdy(vW.xz)));
        float e = max(70.0, px * 1.5), v = houle(p, px), vx = houle(p + vec2(e, 0.0), px), vz = houle(p + vec2(0.0, e), px);
        vec3 n = normalize(vec3((v - vx) * 1500.0 / e, 1.0, (v - vz) * 1500.0 / e));
        float l = clamp(dot(n, uSoleil) * 0.95 + 0.12, 0.0, 1.0), creux = smoothstep(0.30, 0.86, v);
        vec3 c = mix(uOmbre * (0.45 + 0.55 * creux), uLum, l * (0.12 + 0.88 * creux));
        float brume = 1.0 - exp(-d * d / (2.0 * 21000.0 * 21000.0)); c = mix(c, uLoin, brume);
        // trouées quand la couverture n'est pas pleine ; tout près, la nappe se dissout (on la traverse)
        float dens = smoothstep(1.0 - uC, 1.25 - uC, v + 0.22); dens = mix(dens, 1.0, brume * step(0.4, uC));
        gl_FragColor = vec4(c, dens * uA * smoothstep(30.0, 420.0, d) * (1.0 - smoothstep(52000.0, 61500.0, length(vW.xz - uP.xz))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mer.name = 'mer-de-nuages'; mer.visible = false; mer.frustumCulled = false; mer.renderOrder = 3; Object.assign(mer.userData, { noCull: true, noTile: true, noShadow: true, noSeason: true }); scene.add(mer);

  // ---------- la région : une couronne de 16 à 65 km, à plat, sous la photo ; remplace le disque de campagne peint
  const bord = 16384 - 90, PLAINE = BED_Y - 0.6;
  async function region() {
    S.etat = 'charge';
    try {
      const r = await fetch('/bron/region.webp'); if (!r.ok) throw new Error(`region ${r.status}`);
      const im = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), t = new THREE.Texture(im);
      t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; renderer.initTexture(t);
      const C = ctx.couronne, H = C.uniformesPhoto(), V = { uReg: { value: t }, uCNuit: H.uCNuit, uCHiver: H.uCHiver, ...C.air };
      const mat = new THREE.MeshLambertMaterial({ color: 0xffffff }); mat.defines = { NO_SNOW: '' }; mat.userData.noSeason = true;
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, V);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRg;').replace('#include <project_vertex>', '#include <project_vertex>\nvRg = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vRg; uniform sampler2D uReg; uniform float uCNuit, uCHiver, uHaut; uniform vec3 uAir, uOeil; ${C.glslTon}`)
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (max(abs(vRg.x), abs(vRg.z)) < ${bord.toFixed(1)}) discard;
            { // le bord se dissout dans le ciel, par un semis de pixels
              float rD = max(distance(vRg.xz, uOeil.xz), max(abs(vRg.x), abs(vRg.z))); if (smoothstep(40000.0, 63000.0, rD) > 0.02 + 0.96 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }`)
          .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 rP = texture2D(uReg, vRg.xz / ${(2 * REGION).toFixed(1)} + 0.5).rgb; diffuseColor.rgb = cTon(rP) * mix(1.0, 0.32, uCNuit);`)
          // villes et bourgs la nuit : ce qui est gris et clair sur la photo
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rV = smoothstep(0.03, 0.10, min(rP.b, rP.r)) * (1.0 - smoothstep(0.015, 0.045, max(rP.r, rP.g) - rP.b)); totalEmissiveRadiance += vec3(1.0, 0.66, 0.34) * rV * uCNuit * 0.05;')
          .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n{ float aD = distance(vRg.xz, uOeil.xz); gl_FragColor.rgb = mix(gl_FragColor.rgb, uAir, max(uHaut, 0.35) * (1.0 - exp(-aD * aD / 1.8e9))); }');
      };
      mat.customProgramCacheKey = () => 'region-haute';
      const m = new THREE.Mesh(new THREE.CircleGeometry(88000, 48).rotateX(-Math.PI / 2), mat); m.position.y = PLAINE; m.name = 'region'; m.receiveShadow = false; m.frustumCulled = false; m.renderOrder = 2; // (dernier des sols : presque tout est caché)
      Object.assign(m.userData, { noCull: true, noTile: true, noShadow: true }); scene.add(m); S.region = m; S.etat = 'pret';
      const camp = scene.getObjectByName('campagne'); if (camp) camp.visible = false;
      S.far0 = camera.far;
    } catch (e) { console.warn('[région]', e); S.etat = 'echec'; }
  }

  // en traversant la couche : un voile blanc sur l'image, sous l'affichage
  const voile = document.createElement('div'); voile.id = 'voile-nuage'; voile.style.cssText = 'position:fixed;inset:0;z-index:1;pointer-events:none;opacity:0;display:none'; document.body.append(voile);
  const c0 = new THREE.Color();
  ctx.updatables.push((dt) => {
    const y = camera.position.y, actif = !ctx.inHiFi && !ctx.dansCoco, vole = actif && y > 450;
    // couverture du jour, telle qu'on la verrait d'en bas (sans la correction d'altitude)
    const couv = Math.max(ctx.cielBrut?.overcast ?? 0, ctx.cielBrut?.storm ?? 0);
    S.k = actif ? lisse(NUAGES - 60, NUAGES + 420, y) : 0; ctx.auDessus = S.k;
    // dans la couche : blanc tout autour (weather.js épaissit la brume)
    S.dans = actif && couv > 0.35 ? Math.max(0, 1 - Math.abs(y - NUAGES) / 170) * Math.min(1, (couv - 0.35) * 3) : 0; ctx.dansNuage = S.dans;
    { const v = Math.min(0.86, S.dans * 1.7), on = v > 0.01; if (on !== (voile.style.display !== 'none')) voile.style.display = on ? '' : 'none'; if (on) { const j = 0.12 + 0.88 * (ctx.env?.daylight ?? 1); voile.style.opacity = v.toFixed(2); voile.style.background = `rgb(${Math.round(206 * j)},${Math.round(212 * j)},${Math.round(219 * j)})`; } }
    const a = actif ? lisse(NUAGES - 700, NUAGES - 120, y) * lisse(0.3, 0.6, couv) : 0;
    mer.visible = a > 0.01 && S.dans < 0.97; if (ctx.horizon) ctx.horizon.userData.voile = Math.max(S.dans, lisse(5000, 9000, y));
    U.uP.value.copy(camera.position); if (scene.fog) U.uLoin.value.copy(scene.fog.color);
    const A = ctx.couronne?.air; if (A) { A.uHaut.value = actif ? lisse(900, 3000, y) : 0; A.uOeil.value.copy(camera.position); if (scene.fog) A.uAir.value.copy(scene.fog.color).lerp(ctx.cielHorizon ?? scene.fog.color, A.uHaut.value * 0.8); if (ctx.horizon) ctx.horizon.userData.haut = A.uHaut.value; }
    if (mer.visible) {
      const jour = ctx.env?.daylight ?? 1, s = ctx.env?.sunDir; U.uT.value = (Date.now() / 1000) % 86400; U.uA.value = a; U.uC.value = Math.min(1, 0.25 + couv * 0.85);
      if (s) U.uSoleil.value.copy(s).setY(Math.max(0.12, Math.abs(s.y))).normalize();
      U.uLum.value.set(0xfff6ea).lerp(c0.set(ctx.cielTeinte ?? 0xffe0b0), 0.35).multiplyScalar(0.16 + 0.84 * jour); U.uOmbre.value.setRGB(0.50, 0.58, 0.74).multiplyScalar(0.12 + 0.88 * jour);
      mer.position.set(camera.position.x, NUAGES, camera.position.z);
    }
    if (S.etat === 'repos' && vole && ctx.couronne?.etat === 'pret' && ctx.couronne.lyon) region();
    if (S.region) {
      S.region.visible = actif && y > 150; const camp = scene.getObjectByName('campagne'); if (camp) camp.visible = !S.region.visible;
      const far = S.region.visible ? 72000 : S.far0; if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); }
    }
  });
  return Object.assign(S, { mer });
}
