// LA GT (24/12/2026, « Midnight Velocity », modèle de Polo : Meshy → tools/voitures/gt.py) :
// coupé grand tourisme, un FICHIER comme l'hypersportive, chargé à la demande et posé sur
// le rig ordinaire de carModels.js. Ses vitres sont une pièce à part : on voit l'habitacle
// du dehors et la rue du dedans. L'habitacle reprend planche, volant et portières de
// l'hypersportive (hyperInterieur.js) sous l'envers de SA caisse (« garniture ») : montants
// et découpes des vitres tombent juste. La laque est teintable, comme les voitures de rue.
import * as THREE from 'three';
import { dessousAuto } from './dessousAuto.js';
import { detail } from '../render/detail.js';
import { chargerGlb } from '../render/glb.js';
import { chargerHyper } from './hyperModele.js';
import { creerHabitacle, OEIL } from './hyperInterieur.js';

const FICHIERS = { pres: '/voitures/gt.glb', loin: '/voitures/gt-loin.glb' };
export const BLEU_GT = 0x265c7a; // sa teinte d'origine
const DECAL = [0, 0.13, 0.13]; // l'habitacle de l'hypersportive, plus haut et plus en arrière
const OEIL_GT = { x: OEIL.x + DECAL[0], y: OEIL.y + DECAL[1], z: OEIL.z + DECAL[2] };
const HUB = { av: { z: -1.3971, y: 0.3842 }, ar: { z: 1.402, y: 0.3888 }, r: 0.3836 }, X_ROUE = 0.86;
const promesses = {};
export function chargerGt(finesse) {
  return (promesses[finesse] ??= chargerGlb(FICHIERS[finesse]).catch((e) => { console.warn('🏎️ GT non chargée :', e?.message); promesses[finesse] = null; return null; }));
}

// (reflets d'après la forme, pas d'après la carte de relief : la tôle est lisse)
const CIEL = `vec3 V = normalize( vViewPosition ), G = normalize( vNormal ), R = reflect( -V, G );
  float haut = dot( R, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ), f5 = pow( 1.0 - max( dot( V, G ), 0.0 ), 5.0 );`;
// laque (tout ce qui est bleu dans l'image du modèle prend la teinte demandée), bandeau de
// phares, feux en L cuivrés qui rougissent, vernis qui renvoie le ciel hors palier Élevé
function matiere(src, feux, teinte, objet) {
  const std = detail.high, roue = objet.name === 'roue';
  const m = std ? src.clone() : new THREE.MeshLambertMaterial({ map: src.map, normalMap: src.normalMap, normalScale: src.normalScale });
  m.normalScale = new THREE.Vector2(0.35, 0.35).multiplyScalar(roue ? 2.4 : 1);
  if (std) m.envMapIntensity = 0.95;
  m.defines = { ...(m.defines ?? {}), NO_SNOW: '' };
  const uS = { value: objet.scale.x }, uT = { value: objet.position.clone() };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uGtS: uS, uGtT: uT, uGtF: feux.lights, uGtB: feux.brake, uGtP: teinte });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGtS; uniform vec3 uGtT; varying vec3 vGt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGt = position * uGtS + uGtT;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGtF, uGtB; uniform vec3 uGtP; varying vec3 vGt;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 gtC = diffuseColor.rgb;
        float gtL = ${roue ? '0.0' : 'smoothstep( 0.035, 0.11, gtC.b - gtC.r )'};
        diffuseColor.rgb = mix( gtC, uGtP * clamp( dot( gtC, vec3( 0.2126, 0.7152, 0.0722 ) ) / 0.0946, 0.35, 1.25 ), gtL );
        ${roue ? '' : `float gtAr = step( 1.93, vGt.z ) * step( 0.55, vGt.y ) * step( vGt.y, 1.02 ) * step( 0.2, abs( vGt.x ) ) * smoothstep( 0.05, 0.16, gtC.r - gtC.b ) * ( 1.0 - gtL );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.32, 0.015, 0.012 ), gtAr );`}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${roue ? '' : `float gtAv = step( vGt.z, -1.6 ) * step( 0.6, vGt.y ) * smoothstep( 0.45, 0.75, min( gtC.r, gtC.b ) );
        totalEmissiveRadiance += vec3( 1.0, 0.97, 0.9 ) * gtAv * ( 0.5 + uGtF * 2.6 ) + vec3( 1.0, 0.02, 0.012 ) * gtAr * ( 0.1 + uGtF * 0.42 + uGtB * 1.4 );`}`)
      .replace('#include <opaque_fragment>', `${std ? '' : `
        #ifdef USE_FOG
        { ${CIEL}
          outgoingLight = mix( outgoingLight, fogColor * mix( 0.2, 1.0, smoothstep( -0.16, 0.26, haut ) ), ( 0.02 + 0.06 * gtL ) + ( 0.25 + 0.35 * gtL ) * f5 );
          #if NUM_DIR_LIGHTS > 0
          float sp = pow( max( dot( normal, normalize( directionalLights[ 0 ].direction + V ) ), 0.0 ), 40.0 );
          outgoingLight += directionalLights[ 0 ].color * sp * 0.13 * gtL;
          #endif
        }
        #endif`}
        if ( any( isnan( outgoingLight ) ) || any( isinf( outgoingLight ) ) ) outgoingLight = gtC * 0.3;
        outgoingLight = clamp( outgoingLight, 0.0, 14.0 );
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `gt|${std}|${roue}`;
  return m;
}
// vitres : à peine fumées, le ciel dedans en rasant ; invisibles du siège (faces vers dehors)
let verre = null, verrePlein = null;
// (`plein` : glace presque noire, tant que l'habitacle n'est pas chargé)
function vitrage(plein) {
  if (plein) { if (!verrePlein) { const v = vitrage(); verrePlein = v.clone(); verrePlein.opacity = 0.93; verrePlein.defines = { NO_SNOW: '' }; verrePlein.onBeforeCompile = v.onBeforeCompile; } return verrePlein; }
  if (verre) return verre;
  verre = new THREE.MeshLambertMaterial({ color: 0x0a0e11, transparent: true, opacity: 0.5, depthWrite: false });
  verre.defines = { NO_SNOW: '' };
  verre.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      #ifdef USE_FOG
      { ${CIEL}
        float k = 0.1 + 0.75 * f5;
        outgoingLight = mix( outgoingLight, fogColor * mix( 0.16, 1.0, smoothstep( -0.1, 0.16, haut ) ), k );
        diffuseColor.a = mix( diffuseColor.a, 1.0, k );
      }
      #endif
      #include <opaque_fragment>`);
  };
  return verre;
}
const uTeinte = (hex) => ({ value: new THREE.Color(hex) });

const NOIR = new THREE.MeshBasicMaterial({ color: 0x07080a, side: THREE.DoubleSide });
const FOND = new THREE.CircleGeometry(1, 28).rotateY(Math.PI / 2);
const ARCHE = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true, 0, Math.PI).rotateZ(Math.PI / 2);

// plaques françaises (numéro inventé), sur les deux emplacements blancs du modèle
let plaque = null;
function plaques() {
  if (!plaque) {
    const c = document.createElement('canvas'); c.width = 384; c.height = 80; const g = c.getContext('2d');
    g.fillStyle = '#f1f1ec'; g.fillRect(0, 0, 384, 80); g.fillStyle = '#1c4fa3'; g.fillRect(0, 0, 32, 80); g.fillRect(352, 0, 32, 80);
    g.fillStyle = '#15161a'; g.font = '700 60px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GT-069-LY', 192, 43, 300);
    g.fillStyle = '#fff'; g.font = '700 21px Arial, sans-serif'; g.fillText('F', 16, 62); g.fillText('69', 368, 62);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    plaque = { g: new THREE.PlaneGeometry(0.53, 0.108), m: new THREE.MeshLambertMaterial({ map: t }) }; plaque.m.defines = { NO_SNOW: '' };
  }
  return [[0.306, -2.288, Math.PI], [0.423, 2.229, 0]].map(([y, z, r]) => { const m = new THREE.Mesh(plaque.g, plaque.m); m.position.set(0, y, z); m.rotation.y = r; return m; });
}

/** habille un rig de createCarRig('gt') */
export function habillerGt(rig) {
  const feux = { lights: { value: 0 }, brake: { value: 0 } }, teinte = uTeinte(rig.paint);
  let dedans = false, coque = null, cabine = null, caisse = null, glaces = null;
  const voir = () => {
    const vrai = Boolean(cabine && coque);
    rig.oeil = vrai ? OEIL_GT : undefined;
    if (!coque) return;
    // à bord, la caisse reste : ses faces regardent dehors, il n'en reste que le capot,
    // les ailes et les rétroviseurs — sauf sans habitacle (celui de l'atelier prend le relais)
    coque.visible = !dedans || vrai; rig.body.visible = dedans && !vrai;
  };
  const b0 = rig.setBrake, l0 = rig.setLights, p0 = rig.setPaint;
  rig.setBrake = (k) => { b0(k); feux.brake.value = k; };
  rig.setLights = (k) => { l0(k); feux.lights.value = k; };
  rig.setPaint = (hex) => { p0(hex); teinte.value.set(hex); };
  rig.setInterieur = (on) => { if (on !== dedans) { dedans = on; voir(); } };
  rig.habillee = false;
  rig.glaces = () => dedans && Boolean(cabine && coque);
  rig.tableau = (dt, v, ctx) => cabine?.maj(dt, v, ctx);
  rig.pret = chargerGt('pres').then((M) => {
    if (!M?.caisse) return false;
    coque = new THREE.Group();
    caisse = M.caisse.clone(); caisse.material = matiere(M.caisse.material, feux, teinte, M.caisse); caisse.castShadow = caisse.receiveShadow = true;
    glaces = M.vitres.clone(); glaces.material = vitrage(!cabine); glaces.renderOrder = 2;
    coque.add(caisse, glaces, ...plaques());
    for (const h of [HUB.av, HUB.ar]) for (const s of [-1, 1]) {
      const f = new THREE.Mesh(FOND, NOIR); f.scale.setScalar(HUB.r * 1.1); f.position.set(0.63 * s, h.y, h.z);
      const a = new THREE.Mesh(ARCHE, NOIR); a.scale.set(0.24, HUB.r * 1.09, HUB.r * 1.09); a.position.set(0.75 * s, h.y, h.z);
      coque.add(f, a);
    }
    rig.sway.add(coque);
    { const [ombre, plancher] = dessousAuto(rig.spec.L, rig.spec.W, 0.21); rig.group.add(ombre); coque.add(plancher); }
    const mat = matiere(M.roue.material, feux, teinte, M.roue);
    rig.wheels.forEach((w, i) => {
      const h = i < 2 ? HUB.av : HUB.ar, s = Math.sign(w.pivot.position.x);
      w.roll.children.forEach((c) => { c.visible = false; });
      const g = new THREE.Group(), r = M.roue.clone(); r.material = mat; r.castShadow = true;
      const f = new THREE.Mesh(FOND, NOIR); f.scale.setScalar(HUB.r * 0.8); f.position.x = 0.73;
      g.add(r, f); if (s < 0) g.rotation.y = Math.PI;
      g.position.x = -X_ROUE * s; w.pivot.position.set(X_ROUE * s, h.y, h.z); w.roll.add(g);
    });
    rig.habillee = true; voir();
    return M;
  });
  // l'habitacle (75 Mo de textures) : seulement quand on s'approche ou qu'on prend le volant ;
  // on le voit alors derrière les vitres
  rig.chargerCabine = () => (rig.cabine ??= rig.pret.then(async (M) => {
    const H = M && await chargerHyper('dedans');
    if (!H?.planche || !M.garniture) return false;
    cabine = creerHabitacle(H, { garniture: M.garniture, decal: DECAL });
    rig.sway.add(cabine.groupe); glaces.material = vitrage(); voir();
    return true;
  }));
  return rig;
}

/** version lointaine, d'un bloc (garée au loin, voiture d'un autre joueur) ; null sans fichier */
export async function gtLointaine(hex = BLEU_GT, lights = { value: 0 }) {
  const M = await chargerGt('loin');
  if (!M) return null;
  const m = M.caisse.clone();
  m.material = matiere(M.caisse.material, { lights, brake: { value: 0 } }, uTeinte(hex), M.caisse); m.castShadow = true;
  const g = new THREE.Group(); g.add(m);
  return g;
}
