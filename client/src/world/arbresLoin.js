// ARBRES LOINTAINS (refaits le 22/12/2026, retour de Polo : « une vraie
// différence entre les arbres de près et les arbres de loin »). L'ancienne
// version lointaine était DESSINÉE À LA MAIN (deux panneaux en croix, un
// chapeau, matériau non éclairé, couleurs réglées à l'œil) : ni la même forme,
// ni la même lumière, ni la même neige que l'arbre en volume — au passage des
// 150 m, un platane gris moucheté de blanc devenait une ombrelle mauve et un
// cèdre blanc de neige un cône vert vif.
//
// L'imposteur est désormais la PHOTO DU VRAI ARBRE, prise au chargement : la
// même géométrie et les mêmes textures, vues sous quatre angles (à plat, 25°,
// 55°, d'en haut), rangées dans un atlas. Il est éclairé comme lui (Lambert),
// porte la même couleur d'instance et la même neige (2e rangée de l'atlas).
// Un seul panneau tourné vers l'œil : 2 triangles au lieu de 8.
// FONDU : entre FONDU0 et FONDU1 mètres, les pixels passent de l'un à l'autre
// en tramé (`fonduProche` sur l'arbre en volume) — plus de saut.
import * as THREE from 'three';
import { ROTOR, ROTOR_PARS, ROTOR_PLIE } from '../render/ventRotor.js';
import { NEIGE_NU } from './trees.js';

const S = 128, SUR = 4; // côté d'une vue, suréchantillonnage de la photo
const VUES = [0, 0.4363, 0.96, Math.PI / 2];
export const FONDU0 = 124, FONDU1 = 150;

// 1 le temps d'une image de rétroviseur (render/retros.js) : l'imposteur sert aussi de près
export const PLATS_DE_PRES = { value: 0 };
const TRAME = 'float trameA = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );';
const FONDU = `smoothstep( ${FONDU0.toFixed(1)}, ${FONDU1.toFixed(1)}, vLoin )`;

// Arbre en volume : s'efface en tramé à l'approche de FONDU1
export function fonduProche(mat, cle) {
  const patch = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vLoin;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vLoin = 0.0;
        #ifdef USE_INSTANCING
        { vec3 oeil = - ( vec4( viewMatrix[ 3 ].xyz, 0.0 ) * viewMatrix ).xyz; vLoin = distance( oeil.xz, instanceMatrix[ 3 ].xz + modelMatrix[ 3 ].xz ); }
        #endif`);
    if (cle !== 'tronc') { Object.assign(sh.uniforms, ROTOR); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + ROTOR_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>' + ROTOR_PLIE(0.6, 'clamp(0.35 + 0.35 * length(position), 0.0, 1.0)')); } // (houppiers secoués par un hélicoptère)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLoin;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if ( vLoin > ${FONDU0.toFixed(1)} ) { ${TRAME} if ( trameA < ${FONDU} ) discard; }`);
  };
  const avant = mat.onBeforeCompile, k0 = mat.customProgramCacheKey?.bind(mat);
  const cle0 = Object.hasOwn(mat, 'customProgramCacheKey') ? k0() : '';
  mat.onBeforeCompile = (sh, r) => { avant?.call(mat, sh, r); patch(sh); };
  mat.customProgramCacheKey = () => `${cle0}|fondu-${cle}`;
  if (cle === 'nu') mat.defines = { ...mat.defines, NEIGE_FEUILLAGE: NEIGE_NU.toFixed(2) }; // (clone() ne copie pas les `defines`)
  mat.userData.shaderPatch = patch; // (copie PBR du palier Élevé, enhance.js)
  mat.userData.shaderPatchKey = `fondu-${cle}`;
  return mat;
}

// --- La photo --------------------------------------------------------------
const VERT = `
  attribute vec3 color; varying vec2 vU; varying vec3 vC, vP;
  void main() { vU = uv; vC = color; vP = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`;
const FRAG = `
  uniform sampler2D map; uniform float uMap, uTest, uNeige, uMasque; uniform vec3 uCoul; varying vec2 vU; varying vec3 vC, vP;
  void main() {
    vec4 t = uMap > 0.5 ? texture2D( map, vU ) : vec4( 1.0 );
    if ( t.a < uTest ) discard;
    vec3 n = cross( dFdx( vP ), dFdy( vP ) ); float l = length( n );
    float ny = l > 1e-12 ? n.y / l : 0.0;
    vec3 c = min( t.rgb * vC * uCoul, 1.0 );
    c = uMasque > 0.5 ? vec3( smoothstep( 0.34, 0.82, ny ) * uNeige ) : mix( c * 12.92, 1.055 * pow( max( c, 1e-5 ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
    gl_FragColor = vec4( c, 1.0 );
  }`;

// pieces : [{ geo, map, test, coul: Color, neige 0..1, pos: [y], sy }]
function photographier(renderer, pieces) {
  const scene = new THREE.Scene(), box = new THREE.Box3(), jetables = [];
  for (const p of pieces) {
    let geo = p.geo;
    if (!geo.attributes.color) {
      geo = geo.clone();
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
      jetables.push(geo);
    }
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
      uniforms: { map: { value: p.map ?? null }, uMap: { value: p.map ? 1 : 0 }, uTest: { value: p.test ?? 0 }, uCoul: { value: p.coul ?? new THREE.Color(1, 1, 1) }, uNeige: { value: p.neige ?? 1 }, uMasque: { value: 0 } },
    });
    jetables.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.y = p.y; m.scale.y = p.sy ?? 1;
    m.frustumCulled = false;
    m.updateMatrixWorld(true);
    scene.add(m);
    geo.computeBoundingBox();
    box.union(geo.boundingBox.clone().applyMatrix4(m.matrixWorld));
  }
  // cadre : la plus petite sphère centrée sur l'axe de l'arbre qui le contient
  const cy = (box.max.y + Math.max(0, box.min.y)) / 2;
  let R = 0;
  const v = new THREE.Vector3();
  scene.traverse((o) => {
    const a = o.geometry?.attributes.position;
    for (let i = 0; i < (a?.count ?? 0); i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); v.y -= cy; R = Math.max(R, v.length()); }
  });
  R *= 1.03;
  const P = S * SUR, W = P * VUES.length;
  const rt = new THREE.WebGLRenderTarget(W, P, { depthBuffer: true, generateMipmaps: false, minFilter: THREE.LinearFilter });
  const cam = new THREE.OrthographicCamera(-R, R, R, -R, 0.1, R * 4);
  const garde = { rt: renderer.getRenderTarget(), auto: renderer.autoClear, col: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), ombre: renderer.shadowMap.autoUpdate };
  renderer.shadowMap.autoUpdate = false;
  renderer.autoClear = false;
  const lire = (masque) => {
    scene.traverse((o) => { if (o.material) o.material.uniforms.uMasque.value = masque; });
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0, 0);
    rt.scissorTest = false; rt.viewport.set(0, 0, W, P);
    renderer.setRenderTarget(rt);
    renderer.clear();
    VUES.forEach((e, i) => {
      cam.position.set(0, cy + Math.sin(e) * R * 2, Math.cos(e) * R * 2);
      cam.up.set(0, Math.cos(e), -Math.sin(e));
      cam.lookAt(0, cy, 0);
      cam.updateMatrixWorld(true);
      rt.viewport.set(i * P, 0, P, P);
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
    });
    const px = new Uint8Array(W * P * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, W, P, px);
    return px;
  };
  const coul = lire(0), neige = lire(1);
  renderer.setRenderTarget(garde.rt);
  renderer.autoClear = garde.auto;
  renderer.setClearColor(garde.col, garde.a);
  renderer.shadowMap.autoUpdate = garde.ombre;
  rt.dispose();
  for (const j of jetables) j.dispose();
  return { coul, neige, W, P, R, cy };
}

// Atlas : 4 vues en largeur, couleur (bas) et neige (haut). Niveaux réduits à la
// main : couleur moyennée sur les seuls pixels pleins, transparence tramée selon
// la densité des rameaux (comme coverageMips, trees.js) — une réduction ordinaire
// faisait s'évaporer la ramure ou la figeait en pâtés.
function atlas({ coul, neige, W, P }, densite) {
  let w = S * VUES.length, h = S;
  let al = new Float32Array(w * h), c = new Float32Array(w * h * 3), n = new Float32Array(w * h);
  for (let y = 0; y < P; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (coul[i + 3] < 128) continue;
    const q = ((y / SUR) | 0) * w + ((x / SUR) | 0);
    al[q]++; c[q * 3] += coul[i]; c[q * 3 + 1] += coul[i + 1]; c[q * 3 + 2] += coul[i + 2]; n[q] += neige[i];
  }
  for (let q = 0; q < al.length; q++) al[q] /= SUR * SUR;
  for (let q = 0; q < al.length; q++) { c[q * 3] /= SUR * SUR; c[q * 3 + 1] /= SUR * SUR; c[q * 3 + 2] /= SUR * SUR; n[q] /= SUR * SUR; } // (prémultipliées)
  let seed = 9157;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const niveaux = [];
  for (;;) {
    const d = new Uint8Array(w * h * 2 * 4);
    let ta = 1e-6, tr = 0, tg = 0, tb = 0, tn = 0;
    for (let q = 0; q < al.length; q++) { ta += al[q]; tr += c[q * 3]; tg += c[q * 3 + 1]; tb += c[q * 3 + 2]; tn += n[q]; }
    for (let q = 0; q < al.length; q++) {
      const a = al[q], vide = a < 0.02, k = vide ? 1 / ta : 1 / a; // pixels vides : teinte moyenne (pas de liseré)
      const A = rnd() < Math.min(1, a * densite) ? 255 : 0, o = q * 4, m = (al.length + q) * 4;
      d[o] = (vide ? tr : c[q * 3]) * k; d[o + 1] = (vide ? tg : c[q * 3 + 1]) * k; d[o + 2] = (vide ? tb : c[q * 3 + 2]) * k; d[o + 3] = A;
      d[m] = d[m + 1] = d[m + 2] = (vide ? tn : n[q]) * k; d[m + 3] = 255;
    }
    niveaux.push({ data: d, width: w, height: h * 2 });
    if (h <= 8) break;
    const w2 = w >> 1, h2 = h >> 1, a2 = new Float32Array(w2 * h2), c2 = new Float32Array(w2 * h2 * 3), n2 = new Float32Array(w2 * h2);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
      const q = y * w2 + x;
      for (const i of [2 * y * w + 2 * x, 2 * y * w + 2 * x + 1, (2 * y + 1) * w + 2 * x, (2 * y + 1) * w + 2 * x + 1]) {
        a2[q] += al[i] / 4; n2[q] += n[i] / 4;
        for (let t = 0; t < 3; t++) c2[q * 3 + t] += c[i * 3 + t] / 4;
      }
    }
    al = a2; c = c2; n = n2; w = w2; h = h2;
  }
  const t = new THREE.DataTexture(niveaux[0].data, niveaux[0].width, niveaux[0].height, THREE.RGBAFormat);
  t.mipmaps = niveaux;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearMipmapNearestFilter;
  t.magFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// → { geo, mat } : instances à poser avec la matrice (x, sol, z, échelles sx, s, sx)
export function imposteurArbre(renderer, pieces, { color = null, noSeason = false, densite = 1.1, apres = null, cle = '' } = {}) {
  const ph = photographier(renderer, pieces);
  const geo = new THREE.PlaneGeometry(2, 2);
  const mat = new THREE.MeshLambertMaterial({ map: atlas(ph, densite), alphaTest: 0.5, color: color ?? 0xffffff });
  mat.defines = { ...mat.defines, NO_SNOW: '' }; // (neige de l'atlas)
  mat.userData.noSeason = noSeason;
  const f = (x) => x.toFixed(4);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPres = PLATS_DE_PRES;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vLoin; varying vec2 vAt;')
      .replace('#include <defaultnormal_vertex>', `
        vec3 iP = instanceMatrix[ 3 ].xyz + modelMatrix[ 3 ].xyz; // (série posée dans un groupe décalé : orDansLyon.js)
        float iX = length( instanceMatrix[ 0 ].xyz ), iY = length( instanceMatrix[ 1 ].xyz );
        vec3 iC = iP + vec3( 0.0, ${f(ph.cy)} * iY, 0.0 );
        vec3 iO = - ( vec4( viewMatrix[ 3 ].xyz, 0.0 ) * viewMatrix ).xyz;
        vec3 iV = normalize( iO - iC );
        iV.y = clamp( iV.y, 0.0, 0.9998 );
        iV.xz = normalize( iV.xz + vec2( 1e-5 ) ) * sqrt( 1.0 - iV.y * iV.y );
        vec3 iR = normalize( vec3( iV.z, 0.0, - iV.x ) ), iU = cross( iV, iR );
        float iH = fract( iP.x * 0.731 + iP.z * 0.417 ), iE = asin( iV.y );
        float iK = iE < ${f(VUES[1])} ? iE / ${f(VUES[1])} : iE < ${f(VUES[2])} ? 1.0 + ( iE - ${f(VUES[1])} ) / ${f(VUES[2] - VUES[1])} : 2.0 + ( iE - ${f(VUES[2])} ) / ${f(VUES[3] - VUES[2])};
        iK = min( floor( iK + iH ), 3.0 );
        float iM = fract( iH * 7.0 ) < 0.5 ? - 1.0 : 1.0;
        vAt = vec2( ( iK + 0.5 + position.x * iM * 0.496 ) / 4.0, ( 0.5 + position.y * 0.496 ) * 0.5 );
        vec3 iW = iC + iR * position.x * ${f(ph.R)} * iX + iU * position.y * ${f(ph.R)} * length( vec2( iY * cos( iE ), iX * sin( iE ) ) );
        vLoin = distance( iO.xz, iP.xz );
        vec3 transformedNormal = ( viewMatrix * vec4( normalize( iV * 0.4 + iR * position.x * 0.45 + iU * position.y * 0.3 + vec3( 0.0, 0.7, 0.0 ) ), 0.0 ) ).xyz;`)
      .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4( iW, 1.0 );\ngl_Position = projectionMatrix * mvPosition;')
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4( iW, 1.0 );');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLoin; varying vec2 vAt; uniform float uPres;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if ( vLoin < ${FONDU1.toFixed(1)} && uPres < 0.5 ) { ${TRAME} if ( trameA >= ${FONDU} ) discard; }`)
      .replace('#include <map_fragment>', 'diffuseColor *= texture2D( map, vAt );')
      .replace('#include <fog_fragment>', `
        float nA = texture2D( map, vAt + vec2( 0.0, 0.5 ) ).r * fogSnow.x;
        vec3 nC = vec3( 0.9, 0.94, 1.0 ) * fogSnow.y * mix( 0.6, 1.0, clamp( dot( gl_FragColor.rgb, vec3( 0.299, 0.587, 0.114 ) ) * 2.6, 0.0, 1.0 ) );
        #ifndef TONE_MAPPING
        nC *= pow( fogSnow.y, 1.2 );
        #endif
        gl_FragColor.rgb = mix( gl_FragColor.rgb, nC, nA );
        #include <fog_fragment>`);
    apres?.(sh); // (retouches d'un autre monde : sapins.js)
  };
  mat.customProgramCacheKey = () => `arbre-loin-${f(ph.cy)}-${f(ph.R)}${cle}`;
  return { geo, mat, R: ph.R, cy: ph.cy };
}
