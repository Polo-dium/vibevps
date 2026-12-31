import * as THREE from 'three';
import { vol } from './instlod.js';
import { creerCadence } from './cadence.js';

// OMBRES DE VILLE (21/12/2026, demande de Polo : « rendu AAAA en restant
// jouable sur petites machines ») : les ombres du soleil à l'échelle de TOUTE
// la ville, à tous les paliers — y compris le palier Bas, qui n'avait aucune
// ombre, et au-delà du cadre d'ombre des autres (58 m au Moyen : passé le
// coin de la rue, tout était au soleil).
//
// Principe (carte de « plafond d'ombre ») :
//  1. UNE fois au chargement, la ville est rendue vue du dessus dans une
//     carte des hauteurs H (terrain + immeubles + monuments + ponts).
//  2. En continu, par bandes (quelques lignes par image), une passe plein
//     cadre marche dans H vers le soleil et écrit pour chaque case
//     l'altitude S SOUS LAQUELLE on est à l'ombre :
//     S(x, z) = max_t ( H(p + t·d) − t·tan(élévation) ).
//  3. Chaque matériau éclairé lit S une fois (UNE lecture de texture) et
//     éteint le soleil si le pixel est sous S : sol, façades, toits, voitures,
//     passants, bras et arme — tout prend l'ombre des immeubles, sans passe
//     d'ombre ni draw call de plus.
//
// Branché comme la brume (atmosphere.js) sur un morceau de shader de
// three.js (lights_fragment_begin) : aucun matériau à retoucher, aucune
// variante de programme. Les uniformes sont des objets simples partagés par
// référence ; la texture renvoie `this` à clone() pour la même raison
// (cloneUniforms copierait la texture d'une cible de rendu → null).
//
// `?noombres` coupe (A/B au banc photo).

const P = { x: 1, y: 0, z: 0, w: 0 }; // demi-emprise, 1 / emprise, taille d'une case (m), force 0..1
const CAM = { x: 0, y: 0, z: 0 }; // œil de la caméra qui rend (cameraPosition vaut 0 sur les Lambert)
const NEAR = { x: 0, y: 0, z: 0, w: 0 }; // centre xz du cadre d'ombre réel, demi-côté, part gardée dedans
const BASE = 100; // H et S sont stockés + 100 m (fond = −100 m)
// LUMIÈRE DU CIEL (21/12/2026) : x = force 0..1, y = hauteur (m) sur laquelle
// l'occlusion s'efface en montant le long d'une façade
const AO = { x: 0, y: 16 };

const empty = new THREE.DataTexture(new Uint16Array([0, 0]), 1, 1, THREE.RGFormat, THREE.HalfFloatType);
empty.needsUpdate = true;
empty.clone = function () { return this; };
const MAP = { value: empty };

const extra = {
  cityShMap: MAP,
  cityShP: { value: P },
  cityShCam: { value: CAM },
  cityShNear: { value: NEAR },
  cityShAo: { value: AO },
};
Object.assign(THREE.UniformsLib.fog, extra);
for (const lib of Object.values(THREE.ShaderLib)) {
  if (lib.uniforms?.fogColor) Object.assign(lib.uniforms, extra);
}

const C = THREE.ShaderChunk;
C.fog_pars_fragment += `
#ifdef USE_FOG
	uniform sampler2D cityShMap;
	uniform vec4 cityShP;
	uniform vec3 cityShCam;
	uniform vec4 cityShNear;
	uniform vec2 cityShAo;
#endif
`;
// La normale décale la lecture vers la rue (1,2 case) : une façade au soleil
// lirait sinon le plafond d'ombre de son propre immeuble, étalé par le
// filtrage. Dessus et dessous ne se décalent pas.
C.lights_fragment_begin = C.lights_fragment_begin.replace(
  '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )',
  // cityShK : part du soleil gardée ; cityShRaw : la même sans le fondu du
  // cadre d'ombre réel (eau) ; cityAoK : part de la lumière du ciel gardée
  `float cityShK = 1.0, cityShRaw = 1.0, cityAoK = 1.0;
#if defined( USE_FOG )
	if ( cityShP.w > 0.0 || cityShAo.x > 0.0 ) {
		vec3 csW = cityShCam + vFogDir;
		vec3 csN = inverseTransformDirection( geometryNormal, viewMatrix );
		vec2 csO = csN.xz * ( cityShP.z * 1.2 );
		vec2 csU = vec2( csW.x + csO.x + cityShP.x, cityShP.x - csW.z - csO.y ) * cityShP.y;
		if ( csU.x > 0.0 && csU.x < 1.0 && csU.y > 0.0 && csU.y < 1.0 ) {
			vec2 csT = texture2D( cityShMap, csU ).rg - ${BASE.toFixed(1)};
			float csK = smoothstep( 0.35, 3.2, csT.x - csW.y ) * cityShP.w;
			cityShRaw = 1.0 - csK;
			// dans le cadre de la vraie carte d'ombre, elle a le dernier mot sur le détail
			vec2 csD = abs( csW.xz - cityShNear.xy );
			csK *= mix( cityShNear.w, 1.0, smoothstep( cityShNear.z * 0.7, cityShNear.z * 0.95, max( csD.x, csD.y ) ) );
			cityShK = 1.0 - csK;
			// LUMIÈRE DU CIEL : csT.y = hauteur moyenne de ce qui bouche l'horizon
			// autour du point ; plus on est dessous, moins on voit de ciel
			cityAoK = 1.0 - cityShAo.x * smoothstep( 0.4, cityShAo.y, csT.y - csW.y );
		}
	}
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )`
).replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  // le soleil est la 1re lumière directionnelle de la scène ; la lumière
  // d'appoint (rebond) suit la lumière du ciel
  'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= ( UNROLLED_LOOP_INDEX == 0 ) ? cityShK : cityAoK;'
);
C.lights_fragment_end = C.lights_fragment_end.replace(
  'RE_IndirectDiffuse( irradiance,',
  'RE_IndirectDiffuse( irradiance * cityAoK,'
);

// Caméra qui rend (main.js à chaque image ; farCity.js le temps d'une photo)
export function setCityShadowCam(p) { CAM.x = p.x; CAM.y = p.y; CAM.z = p.z; }
export function getCityShadowCam(out) { return out.set(CAM.x, CAM.y, CAM.z); }

const heightMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: `
    varying float vY;
    #include <common>
    #include <batching_pars_vertex>
    void main() {
      #include <batching_vertex>
      #include <begin_vertex>
      #include <project_vertex>
      vec4 wp = vec4( transformed, 1.0 );
      #ifdef USE_BATCHING
        wp = batchingMatrix * wp; // tuiles regroupées (render/tileBatches.js)
      #endif
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
      #endif
      vY = ( modelMatrix * wp ).y;
    }`,
  fragmentShader: `
    varying float vY;
    void main() { gl_FragColor = vec4( vY + ${BASE.toFixed(1)}, 0.0, 0.0, 1.0 ); }`,
});

const STEPS = 44;
const bakeMat = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  uniforms: {
    uH: { value: null },
    uDir: { value: new THREE.Vector2(1, 0) }, // pas d'une case vers le soleil, en UV
    uTan: { value: 1 }, // mètres perdus par mètre parcouru
    uCell: { value: 1 }, // taille d'une case (m)
    uPx: { value: 1 }, // une case en UV
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
  // Marche à pas croissants (×1,085) : 1,5 case → ~330 m. La case de départ
  // est sautée : le pied d'un mur au soleil ne prend pas l'ombre de son mur.
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D uH;
    uniform vec2 uDir;
    uniform float uTan, uCell, uPx;
    void main() {
      float s = 0.0, t = 1.5;
      for ( int i = 0; i < ${STEPS}; i ++ ) {
        float h = texture2D( uH, vUv + uDir * t ).r;
        s = max( s, h - t * uCell * uTan );
        t = t * 1.085 + 0.35;
      }
      #ifdef AVEC_CIEL
      // HORIZON MOYEN (lumière du ciel) : dans 8 directions, la hauteur de ce
      // qui dépasse un regard à 35° au-dessus du sol, à 3 distances (~4, 9,
      // 19 m en cases de 1,7 m) ; moyenne ajoutée au sol
      float g = texture2D( uH, vUv ).r, a = 0.0;
      for ( int k = 0; k < 8; k ++ ) {
        float an = float( k ) * 0.7853982 + 0.3;
        vec2 d = vec2( cos( an ), sin( an ) ) * uPx;
        float m = 0.0;
        m = max( m, texture2D( uH, vUv + d * 2.5 ).r - g - 2.5 * uCell * 0.7 );
        m = max( m, texture2D( uH, vUv + d * 5.5 ).r - g - 5.5 * uCell * 0.7 );
        m = max( m, texture2D( uH, vUv + d * 11.0 ).r - g - 11.0 * uCell * 0.7 );
        a += min( m, 26.0 );
      }
      gl_FragColor = vec4( s, g + a * 0.125, 0.0, 1.0 );
      #else
      gl_FragColor = vec4( s, 0.0, 0.0, 1.0 ); // G protégé par le masque d'écriture
      #endif
    }`,
});

// L'horizon moyen ne dépend pas du soleil : il n'est cuit qu'UNE fois (premier
// tour du balayage, fenêtre de départ) par cette variante ; ensuite seule
// l'ombre est refaite, le canal G protégé par le masque d'écriture
const bakeCielMat = bakeMat.clone();
bakeCielMat.uniforms = bakeMat.uniforms;
bakeCielMat.defines = { AVEC_CIEL: '' };

const erodeMat = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  uniforms: { uH: { value: null }, uPx: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D uH;
    uniform float uPx;
    void main() {
      float h = texture2D( uH, vUv ).r;
      h = min( h, min( texture2D( uH, vUv + vec2( uPx, 0.0 ) ).r, texture2D( uH, vUv - vec2( uPx, 0.0 ) ).r ) );
      h = min( h, min( texture2D( uH, vUv + vec2( 0.0, uPx ) ).r, texture2D( uH, vUv - vec2( 0.0, uPx ) ).r ) );
      gl_FragColor = vec4( h, 0.0, 0.0, 1.0 );
    }`,
});

// ctx : monde prêt (ctx.worldBound, tuiles découpées). `reveal` = liste de
// fonctions qui rendent visible toute la ville et renvoient de quoi défaire.
// `size` : 4096 → cases de 1,7 m sur la carte de Lyon (une rue de 5 m reste
// ouverte) ; `reach` (m) : demi-côté de la FENÊTRE refaite en continu autour
// du joueur (portée de vue + marge). Hors fenêtre, un balayage lent (quelques
// lignes par image) garde le reste de la ville à peu près à l'heure : c'est
// ce que voient la photo de la ville lointaine et les vols.
export function createCityShadows(ctx, { renderer, scene, size = 4096, reach = 600, sweepRows = 4, reveal = [], trees = null, liberer = null, lent = null }) {
  const gl = renderer.getContext();
  const ok = renderer.capabilities.isWebGL2 !== false &&
    (gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float'));
  const bound = ctx.worldBound;
  if (!ok || !bound || new URLSearchParams(location.search).has('noombres')) return null;
  size = Math.min(size, renderer.capabilities.maxTextureSize);
  const cell = (2 * bound) / size;
  const opts = {
    format: THREE.RedFormat, type: THREE.HalfFloatType, depthBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping,
  };
  const rtH = new THREE.WebGLRenderTarget(size, size, opts);
  const rtS = new THREE.WebGLRenderTarget(size, size, { ...opts, format: THREE.RGFormat }); // R = plafond d'ombre, G = horizon moyen
  rtH.texture.colorSpace = rtS.texture.colorSpace = THREE.NoColorSpace;
  // partagée telle quelle par tous les matériaux (voir en tête)
  rtS.texture.isRenderTargetTexture = false;
  rtS.texture.clone = function () { return this; };

  const quadScene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bakeMat);
  quad.frustumCulled = false;
  quadScene.add(quad);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // 1. carte des hauteurs : la ville vue du dessus, une fois
  const cam = new THREE.OrthographicCamera(-bound, bound, bound, -bound, 1, 3000);
  cam.up.set(0, 0, -1);
  cam.position.set(0, 2000, 0);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  const clear = new THREE.Color();
  const stats = { calls: 0, tris: 0, ms: 0 };
  // LA CARTE DES HAUTEURS, D'UN COUP (derrière l'écran de chargement) OU PAR TRANCHES (30/12/2026, boîte noire : 6,5 s figées en vol quand
  // Lyon se construisait caché : toute la ville partait à la carte graphique dans la même image). `N` passages ; entre deux, tout est remis en place.
  function* releverHauteurs(N) {
    const t0 = performance.now(), rtRaw = new THREE.WebGLRenderTarget(size, size, { ...opts, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    stats.calls = stats.tris = 0; let fini = false;
    try {
      for (let k = 0; k < N; k++) { N = passage(rtRaw, k, N); yield; }
      terminer(rtRaw, t0); fini = true;
    } finally { if (!fini) rtRaw.dispose(); }
  }
  /** état du rendu gardé, `f` appelé, état rendu */
  function aPart(f) {
    const prevRT = renderer.getRenderTarget(), prevA = renderer.getClearAlpha(), prevAuto = renderer.autoClear, prevSh = renderer.shadowMap.autoUpdate, prevNeed = renderer.shadowMap.needsUpdate, bg = scene.background, om = scene.overrideMaterial;
    renderer.getClearColor(clear); const c0 = clear.clone(); renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; scene.background = null; scene.overrideMaterial = heightMat; renderer.setClearColor(0x000000, 1);
    f();
    renderer.setRenderTarget(prevRT); renderer.setClearColor(c0, prevA); renderer.autoClear = prevAuto; scene.overrideMaterial = om; scene.background = bg; renderer.shadowMap.autoUpdate = prevSh; renderer.shadowMap.needsUpdate = prevNeed;
  }
  function passage(rtRaw, k, N) {
    const undo = reveal.map((f) => f?.());
    const hidden = [];
    scene.traverseVisible((o) => {
      if (!o.isMesh && !o.isPoints && !o.isLine && !o.isSprite) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      const skip = !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.renderOrder <= -4 || o.userData.horsPanorama ||
        !m || m.transparent || m.depthWrite === false || m.blending === THREE.AdditiveBlending || m.side === THREE.BackSide ||
        /nuages|skyline|campagne|banlieue|horizon/.test(o.name);
      if (skip) hidden.push(o);
    });
    for (const o of hidden) o.visible = false;
    // CARRÉ PAR CARRÉ (27/12/2026) : ce qui est loin du joueur est rendu à la mémoire aussitôt (`liberer`, render/carres.js)
    const carres = liberer ? scene.children.filter((o) => o.visible && (o.userData.tileOf || o.userData.cityTile)) : []; if (!carres.length) N = 1;
    const autres = N > 1 ? scene.children.filter((o) => o.visible && !o.isLight && !o.userData.tileOf && !o.userData.cityTile) : [], rang = (o) => (o.userData.rangHauteur ??= numero++) % N;
    for (const o of autres) o.visible = rang(o) === k; if (N > 1) for (const o of carres) o.visible = rang(o) === k;
    aPart(() => { renderer.setRenderTarget(rtRaw); renderer.autoClear = k === 0; renderer.render(scene, cam); stats.calls += renderer.info.render.calls; stats.tris += renderer.info.render.triangles; });
    for (const o of carres) { if (o.visible && liberer(o)) { o.geometry.dispose(); stats.liberes = (stats.liberes ?? 0) + 1; } o.visible = true; }
    for (const o of autres) o.visible = true; for (const o of hidden) o.visible = true; for (const u of undo.reverse()) u?.();
    return N;
  }
  let numero = 0, gen = null, fenetre = false; const cadence = creerCadence(renderer, { repos: 1, repit: 60 });
  function terminer(rtRaw, t0) { aPart(() => {
    renderer.setRenderTarget(rtRaw);
    // HOUPPIERS : les arbres sont des instances (hors du rendu ci-dessus) —
    // un disque au bas de la couronne par arbre feuillu (`trees` : x, z,
    // hauteur, rayon), par-dessus la ville (la profondeur garde le plus haut)
    const arbres = trees?.();
    stats.arbres = 0;
    if (arbres?.length) {
      const n = arbres.length / 4;
      const im = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), heightMat, n);
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < n; i++) {
        const r = arbres[i * 4 + 3];
        m4.makeScale(r, 1, r).setPosition(arbres[i * 4], arbres[i * 4 + 2], arbres[i * 4 + 1]);
        im.setMatrixAt(i, m4);
      }
      im.frustumCulled = false;
      const sc = new THREE.Scene();
      sc.add(im);
      renderer.autoClear = false;
      renderer.render(sc, cam);
      im.geometry.dispose(); im.dispose();
      stats.arbres = n;
    }
    // ÉROSION d'une case (minimum en croix) : la lecture filtrée de H puis de
    // S étale chaque ombre d'environ une case — sans ça une rue de 5 m dans
    // l'axe du soleil sortait entièrement à l'ombre (banc : rue Saint-Jean)
    erodeMat.uniforms.uH.value = rtRaw.texture;
    erodeMat.uniforms.uPx.value = 1 / size;
    quad.material = erodeMat;
    renderer.setRenderTarget(rtH);
    renderer.render(quadScene, quadCam);
    quad.material = bakeMat;
    rtRaw.dispose();
    });
    stats.ms = Math.round(performance.now() - t0);
  }

  // 2. plafond d'ombre : rectangles de cases [u0 ; u1[ × [v0 ; v1[
  bakeMat.uniforms.uH.value = rtH.texture;
  bakeMat.uniforms.uCell.value = cell;
  bakeMat.uniforms.uPx.value = 1 / size;
  const dir = new THREE.Vector3(0.4, 0.8, 0.4);
  function bake(u0, v0, u1, v1, ciel = false) {
    u0 = Math.max(0, u0); v0 = Math.max(0, v0); u1 = Math.min(size, u1); v1 = Math.min(size, v1);
    if (u1 <= u0 || v1 <= v0) return;
    const prevRT = renderer.getRenderTarget(), prevAuto = renderer.autoClear;
    renderer.setRenderTarget(rtS);
    renderer.autoClear = false;
    renderer.setScissorTest(true);
    renderer.setScissor(u0, v0, u1 - u0, v1 - v0);
    quad.material = ciel ? bakeCielMat : bakeMat;
    // masque posé à la main (three ne connaît que tout ou rien) et rendu
    // aussitôt : son cache reste sur « tout écrire »
    if (!ciel) gl.colorMask(true, false, false, false);
    renderer.render(quadScene, quadCam);
    if (!ciel) gl.colorMask(true, true, true, true);
    quad.material = bakeMat;
    renderer.setScissorTest(false);
    renderer.setRenderTarget(prevRT);
    renderer.autoClear = prevAuto;
  }
  function setDir(d) {
    dir.copy(d);
    const hl = Math.hypot(d.x, d.z) || 1e-4;
    // u = (x + B) / 2B, v = (B − z) / 2B ; un pas = une case
    bakeMat.uniforms.uDir.value.set(d.x / hl / size, -d.z / hl / size);
    bakeMat.uniforms.uTan.value = Math.min(Math.max(d.y, 0.02) / hl, 50);
  }
  const toU = (x) => Math.floor((x + bound) / cell), toV = (z) => Math.floor((bound - z) / cell);

  P.x = bound; P.y = 1 / (2 * bound); P.z = cell;
  const BANDS = 24; // la fenêtre du joueur est refaite en 24 images
  const SWEEP = sweepRows; // lignes du balayage de fond par image (Bas : 2 → la ville entière en ~40 s)
  let band = 0, sweep = 0, firstSweep = true, ready = false, strength = 0, enabled = true;
  let wu = 0, wv = 0; // coin de la fenêtre en cours (figé le temps d'un tour)
  const half = Math.ceil(reach / cell);
  function startWindow(pos) { wu = toU(pos.x) - half; wv = toV(pos.z) - half; band = 0; }
  const hauteurs = { tex: rtH.texture, bound, base: BASE };
  const api = {
    size, cell, rtH, rtS, stats, reach,
    get ready() { return ready; },
    get hauteurs() { return ready ? hauteurs : null; }, // (pluie et neige : rien sous un toit, world/precipitations.js)
    // d = direction VERS la lumière (monde), k = force 0..1, pos = joueur ;
    // near = cadre de la vraie carte d'ombre { x, z, r, keep }
    // ao = force de l'occlusion du ciel 0..1
    update(d, k, pos, near, ao = 0) {
      if (!enabled) { P.w = 0; AO.x = 0; return; }
      AO.x = ao;
      if (!ready) {
        if (lent?.()) { // (page cachée derrière une autre, ou en vol : un passage à la fois, le suivant quand la carte graphique a fini et s'est reposée)
          // (31/12/2026 : le premier passage portait tout ce qui n'est pas un carré, et la première cuisson partait d'un bloc : 3,4 s figées)
          gen ??= (function* () { yield* releverHauteurs(64); setDir(d); startWindow(pos); const h = Math.ceil((2 * half) / 32); for (let b = 0; b < 32; b++) { bake(wu, wv + b * h, wu + 2 * half, wv + (b + 1) * h, true); yield; } fenetre = true; })();
          if (!cadence.libre()) return; if (!gen.next().done) { cadence.pose(); return; } gen = null;
        } else { if (gen) { while (!gen.next().done); gen = null; } else for (const _ of releverHauteurs(6)); }
        setDir(d);
        if (!fenetre) { startWindow(pos); bake(wu, wv, wu + 2 * half, wv + 2 * half, true); }
        fenetre = false;
        MAP.value = rtS.texture;
        ready = true;
      } else if (k > 0.01 && vol.h < 700) { // (d'avion, plus haut, la vraie ville n'est plus dessinée)
        // saut (téléportation, réapparition, heure imposée) : la fenêtre est
        // refaite d'un coup, sinon on verrait un tour entier d'ombres périmées
        const jump = Math.abs(toU(pos.x) - half - wu) > half * 0.6 || Math.abs(toV(pos.z) - half - wv) > half * 0.6 || dir.dot(d) < 0.9995;
        setDir(d);
        if (jump) {
          startWindow(pos);
          bake(wu, wv, wu + 2 * half, wv + 2 * half);
        }
        if (band === 0) startWindow(pos);
        const rows = Math.ceil((2 * half) / BANDS);
        bake(wu, wv + band * rows, wu + 2 * half, wv + (band + 1) * rows);
        band = (band + 1) % BANDS;
        // premier tour du balayage 16 fois plus vite (Bas 32 lignes par image, Élevé 128) : toute la ville a
        // ses ombres et sa lumière du ciel en une à deux secondes
        const n = firstSweep ? SWEEP * 16 : SWEEP;
        bake(0, sweep, size, sweep + n, firstSweep); // 1er tour : avec l'horizon moyen (lumière du ciel)
        sweep += n;
        if (sweep >= size) { sweep = 0; firstSweep = false; }
      }
      strength = k;
      P.w = k;
      if (near) { NEAR.x = near.x; NEAR.y = near.z; NEAR.z = near.r; NEAR.w = near.keep; } else { NEAR.z = 0; NEAR.w = 1; }
    },
    /** carte graphique perdue puis rendue : hauteurs et ombres sont à refaire (les carrés endormis manquent à la carte des hauteurs) */
    oublier() { ready = false; gen?.return(); gen = null; firstSweep = true; sweep = band = 0; },
    // tout refaire d'un coup (bancs : heure imposée) ; heights = reprendre aussi la carte des hauteurs
    refresh(d, heights = false) {
      const tout = heights || !ready;
      if (tout) { gen?.return(); gen = null; for (const _ of releverHauteurs(6)); }
      setDir(d ?? dir);
      bake(0, 0, size, size, tout);
      MAP.value = rtS.texture;
      ready = true;
    },
    // coupe la lecture ET la mise à jour (banc A/B à chaud : ctx.cityShadows.setEnabled(false))
    setEnabled(on) { enabled = !!on; P.w = on ? strength : 0; if (!on) AO.x = 0; },
    // BANC : image (data URL) d'un carré de `half` m autour de (x, z) — 'H' hauteurs, 'S' plafond d'ombre, 'A' horizon moyen
    debugImage(which, x, z, halfM = 200, px = 512) {
      const rt = new THREE.WebGLRenderTarget(px, px);
      const m = new THREE.ShaderMaterial({
        depthTest: false,
        uniforms: { t: { value: which === 'H' ? rtH.texture : rtS.texture }, r: { value: new THREE.Vector4((x + bound) * P.y, (bound - z) * P.y, halfM * P.y, which === 'A' ? 1 : 0) } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
        fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec4 r;
          void main() { vec4 c = texture2D( t, r.xy + ( vUv - 0.5 ) * 2.0 * r.z ); float h = ( r.w > 0.5 ? c.g : c.r ) - ${BASE.toFixed(1)}; gl_FragColor = vec4( vec3( clamp( h / 60.0, 0.0, 1.0 ) ), 1.0 ); }`,
      });
      const q = quad.material;
      quad.material = m;
      const prevRT = renderer.getRenderTarget();
      renderer.setRenderTarget(rt);
      renderer.render(quadScene, quadCam);
      const buf = new Uint8Array(px * px * 4);
      renderer.readRenderTargetPixels(rt, 0, 0, px, px, buf);
      renderer.setRenderTarget(prevRT);
      quad.material = q;
      m.dispose(); rt.dispose();
      const c = document.createElement('canvas');
      c.width = c.height = px;
      const g = c.getContext('2d'), im = g.createImageData(px, px);
      for (let yy = 0; yy < px; yy++) im.data.set(buf.subarray((px - 1 - yy) * px * 4, (px - yy) * px * 4), yy * px * 4);
      g.putImageData(im, 0, 0);
      return c.toDataURL('image/png');
    },
  };
  return api;
}
