// LE CIEL DE HAUTE ALTITUDE (26/12/2026, Polo : « augmenter le plafond de la skybox… sans trop d'impact sur les perfs ? ») :
// le Rafale monte à 15 240 m, comme le vrai. Là-haut la ville détaillée n'est plus dessinée du tout (couronne.js) ; il
// reste à montrer ce qu'on voit d'un avion : la MER DE NUAGES quand il fait gris en bas (et le soleil au-dessus), un
// ciel qui fonce, et la vraie région jusqu'à 65 km (photo IGN, `public/bron/region.webp`, chargée en montant).
//   ctx.auDessus = 0 (sous les nuages) → 1 (au-dessus) : main.js, sky.js et weather.js lui rendent le beau temps.
import * as THREE from 'three';
import { BED_Y } from './city.js';
import { lisse } from './hauteur.js';
import { AIR_U, AIR_PARS, airDe } from '../render/air.js';
import { creerMer, EPAISSEUR } from './merNuages.js';

export const NUAGES = 2100, REGION = 65536; // altitude du milieu de la couche ; demi-côté de la photo (m)

export function createHauteCiel(ctx, { scene, camera, renderer }) {
  const S = { k: 0, dans: 0, region: null, etat: 'repos' };
  // ---------- mer de nuages en volume (merNuages.js)
  const M = creerMer(), U = M.U, mer = M.mesh; scene.add(mer);

  // ---------- la région : une couronne de 16 à 65 km, à plat, sous la photo ; remplace le disque de campagne peint
  const bord = 16384 - 90, PLAINE = BED_Y - 0.6, DY = 168 + (ctx.alpes?.repere.ty ?? -168); // (à Chamonix les altitudes sont absolues)
  const loinDeLyon = () => (ctx.ville ? 1e6 : Math.max(Math.abs(camera.position.x), Math.abs(camera.position.z)));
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
          varying vec3 vRg; uniform sampler2D uReg; uniform float uCNuit, uCHiver; ${AIR_PARS} ${C.glslTon}`)
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (max(abs(vRg.x), abs(vRg.z)) < ${bord.toFixed(1)}) discard;
            { // le bord se dissout dans le ciel, par un semis de pixels
              float rD = max(distance(vRg.xz, uAirOeil.xz), max(abs(vRg.x), abs(vRg.z))); if (smoothstep(40000.0, 63000.0, rD) > 0.02 + 0.96 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }`)
          .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 rP = texture2D(uReg, vRg.xz / ${(2 * REGION).toFixed(1)} + 0.5).rgb; diffuseColor.rgb = cTon(rP) * mix(1.0, 0.32, uCNuit);`)
          // villes et bourgs la nuit : ce qui est gris et clair sur la photo
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rV = smoothstep(0.03, 0.10, min(rP.b, rP.r)) * (1.0 - smoothstep(0.015, 0.045, max(rP.r, rP.g) - rP.b)); totalEmissiveRadiance += vec3(1.0, 0.66, 0.34) * rV * uCNuit * 0.05;')
          .replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\n' + airDe('vRg'));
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
    const al = ctx.alpes?.montre ?? false, y = camera.position.y - DY, actif = !ctx.inHiFi && !ctx.dansCoco && (!ctx.ville || ctx.ville === 'ciel' || !!ctx.alpes?.enVol), vole = actif && y > 450;
    // couverture du jour, telle qu'on la verrait d'en bas (sans la correction d'altitude)
    const couv = Math.max(ctx.cielBrut?.overcast ?? 0, ctx.cielBrut?.storm ?? 0);
    S.k = actif ? lisse(NUAGES - 60, NUAGES + 420, y) : 0; ctx.auDessus = S.k;
    // dans la couche : blanc tout autour (weather.js épaissit la brume)
    S.dans = actif && couv > 0.35 ? Math.max(0, 1 - Math.abs(y - NUAGES) / (EPAISSEUR + 40)) * Math.min(1, (couv - 0.35) * 3) : 0; ctx.dansNuage = S.dans;
    { const v = Math.min(0.86, S.dans * 1.7), on = v > 0.01; if (on !== (voile.style.display !== 'none')) voile.style.display = on ? '' : 'none'; if (on) { const j = 0.12 + 0.88 * (ctx.env?.daylight ?? 1); voile.style.opacity = v.toFixed(2); U.uGris.value.setRGB(206 / 255 * j, 212 / 255 * j, 219 / 255 * j, THREE.SRGBColorSpace); voile.style.background = `rgb(${Math.round(206 * j)},${Math.round(212 * j)},${Math.round(219 * j)})`; } }
    U.uDans.value = S.dans;
    const a = actif ? lisse(NUAGES - 700, NUAGES - 120, y) * lisse(0.3, 0.6, couv) : 0;
    mer.visible = a > 0.01 && S.dans < 0.97 && M.cuire(renderer); // (cuit par tranches en montant)
    if (ctx.horizon) ctx.horizon.userData.voile = Math.max(S.dans, lisse(5000, 9000, y));
    if (vole && couv > 0.3) M.cuire(renderer);
    if (scene.fog) U.uLoin.value.copy(scene.fog.color);
    { const A = AIR_U; A.uNuit.value = 1 - 0.93 * S.k * Math.min(1, couv * 1.2); A.uAirHaut.value = actif ? Math.max(lisse(900, 3000, y), al ? lisse(13000, 21000, loinDeLyon()) : 0) : ctx.ville && al ? 1 : 0; A.uAirOeil.value.copy(camera.position); if (scene.fog) A.uAirTon.value.copy(scene.fog.color).lerp(ctx.cielHorizon ?? scene.fog.color, Math.min(1, A.uAirHaut.value * 2));
      ctx.fogAltitude = al && !ctx.ville ? 1 - 0.96 * Math.min(1, A.uAirHaut.value * 1.6) : 1; // (la brume du jeu laisse la place à l'air : sinon le pays de Lyon porte les deux, et les Alpes une seule)
      if (ctx.horizon) ctx.horizon.userData.haut = A.uAirHaut.value; }
    if (mer.visible) {
      const jour = ctx.env?.daylight ?? 1, s = ctx.env?.sunDir; U.uT.value = (Date.now() / 1000) % 86400; U.uA.value = a; U.uC.value = Math.min(0.92, 0.2 + couv * 0.85);
      if (s) U.uSoleil.value.copy(s).setY(Math.max(0.12, Math.abs(s.y))).normalize();
      U.uLum.value.set(0xfff6ea).lerp(c0.set(ctx.cielTeinte ?? 0xffe0b0), 0.35).multiplyScalar(0.16 + 0.84 * jour); U.uOmbre.value.setRGB(0.50, 0.58, 0.74).multiplyScalar(0.12 + 0.88 * jour);
      M.poser(camera.position, NUAGES + DY); M.rayon(al ? 165000 : 62000); { const r = ctx.alpes?.repere; if (r) U.uDec.value.set(-r.tx, -r.tz); } // (les mêmes nuages au-dessus de la même montagne, d'une page à l'autre)
    }
    if (S.etat === 'repos' && vole && ctx.couronne?.etat === 'pret' && ctx.couronne.lyon && (!ctx.alpes || ctx.alpes.etat === 'echec')) region(); // (repli : les Alpes ne sont pas sur ce serveur)
    if (ctx.alpes?.etat === 'pret') { // vrai relief jusqu'au Cervin : ni disque de campagne, ni silhouette peinte
      S.far0 ??= camera.far; const camp = scene.getObjectByName('campagne') ?? null; if (camp) camp.visible = !al; if (ctx.horizon && al) ctx.horizon.userData.voile = Math.max(ctx.horizon.userData.voile ?? 0, lisse(250, 420, y), loinDeLyon() > 17000 ? 1 : 0);
      const mh = ctx.ville ? (S.mh ??= scene.getObjectByName('montagne-horizon')) : null; if (mh) mh.visible = !al;
      const far = al ? 240000 : S.far0; if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); }
    } else if (S.region) {
      S.region.visible = actif && y > 150; const camp = scene.getObjectByName('campagne'); if (camp) camp.visible = !S.region.visible;
      const far = S.region.visible ? 72000 : S.far0; if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); }
    }
  });
  return Object.assign(S, { mer });
}
