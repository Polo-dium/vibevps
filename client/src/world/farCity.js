import * as THREE from 'three';
import { setWaterReflection } from '../render/water.js';
import { setFarCut, getFarCut } from '../render/atmosphere.js';
import { compilerLot } from '../render/prechauffe.js';
import { setCityShadowCam, getCityShadowCam } from '../render/ombresVille.js';

const _csCam = new THREE.Vector3();

// VILLE LOINTAINE EN RENDU PLAT (10/12/2026, demande de Polo) — paliers Moyen
// et Bas. Au-delà de la portée de vue, la ville n'est plus dessinée en 3D :
// on la PHOTOGRAPHIE à 360° depuis la position du joueur (cube de 6 vues,
// plan proche à 0,8 × portée : rien de ce qui est près n'y entre), une face
// par image pour étaler le coût, et on l'affiche sur une grande sphère
// derrière tout le reste. La photo est refaite quand on s'est éloigné de
// ~70 m du point de prise (ou toutes les 25 s : lumière, météo), avec un
// fondu de 0,6 s entre l'ancienne et la nouvelle — la jonction avec la 3D
// ne saute pas. Comme ce qui est loin est désormais net, la brume des
// paliers Moyen/Bas peut s'alléger (main.js : densité d'une portée de
// FAR_FOG_VIEW au lieu de la portée réelle). Le joueur à pied reste dans
// les limites de la carte (mur invisible à 40 m du bord).
// (14/12/2026) 8 000 : au-delà de la photo, c'est la banlieue peinte
// (banlieue.js) jusqu'à 30 km, plus de bord de carte à noyer — à 4 000 la
// plaine était blanche à 6 km du belvédère de Fourvière
export const FAR_FOG_VIEW = 8000;
const SIZE = 512;
const MOVE = 100; // m avant une nouvelle photo
const EVERY = 40; // s
const FADE = 0.6; // s
const FACES = [0, 1, 4, 5]; // ±X, ±Z (les faces ±Y restent transparentes)
const PARTS = 4; // passages par face
// REFLETS SEULS (palier Élevé) : chaque passage coûtait ~20 ms, 16 images de
// suite, tous les 45 m le long de l'eau — des à-coups en marchant sur les quais.
// Passages trois fois plus petits, un sur trois images, et plus rarement.
const PARTS_REFLET = 12, MOVE_REFLET = 110, EVERY_REFLET = 120;

export function createFarCity(ctx, { renderer, scene, revealTiles }) {
  // (18/12/2026, Polo : « en Moyen, en jetpack, c'est assez flou ») : au
  // palier Moyen la photo passe à 768 px par face, en 8 bits sRGB (encodés à
  // l'écriture, décodés à la lecture : pas de bandes dans les sombres) —
  // même mémoire que 512 px en demi-flottants. Élevé (reflets des fleuves
  // seulement) et Bas gardent 512.
  const fine = ctx.detail === 'moyen' && !/[?&]loin512/.test(location.search);
  const make = () => new THREE.WebGLCubeRenderTarget(fine ? 768 : SIZE, fine
    ? { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false }
    : { type: THREE.HalfFloatType, generateMipmaps: false });
  const rts = [make(), make()];
  // les 6 caméras de CubeCamera (même convention que le reste de three.js)
  const cube = new THREE.CubeCamera(500, 4500, rts[0]);
  cube.coordinateSystem = renderer.coordinateSystem;
  cube.updateCoordinateSystem();
  const cams = cube.children;
  // faces vides au départ (les faces ±Y ne seront jamais photographiées)
  {
    const prev = renderer.getRenderTarget(), c = new THREE.Color(), a = renderer.getClearAlpha();
    renderer.getClearColor(c);
    renderer.setClearColor(0x000000, 0);
    for (const rt of rts) for (let f = 0; f < 6; f++) { renderer.setRenderTarget(rt, f); renderer.clear(true, true, false); }
    renderer.setRenderTarget(prev);
    renderer.setClearColor(c, a);
  }
  const U = {
    uA: { value: rts[0].texture }, uB: { value: rts[1].texture },
    uMix: { value: 0 }, uPA: { value: new THREE.Vector3() }, uPB: { value: new THREE.Vector3() },
    uOn: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.BackSide,
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform samplerCube uA, uB;
      uniform float uMix, uOn;
      uniform vec3 uPA, uPB;
      varying vec3 vW;
      void main() {
        // chaque photo est relue depuis SON point de prise
        vec4 a = textureCube(uA, normalize(vW - uPA));
        vec4 b = textureCube(uB, normalize(vW - uPB));
        vec4 c = mix(a, b, uMix);
        if (c.a < 0.01) discard;
        gl_FragColor = vec4(c.rgb / max(c.a, 1e-3), c.a * uOn);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const R = 2600;
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 16), mat);
  sphere.name = 'ville-lointaine';
  sphere.frustumCulled = false;
  sphere.renderOrder = -4; // après le ciel et l'horizon, avant la ville
  sphere.userData.noCull = true;
  sphere.userData.noShadow = true;
  sphere.userData.noTile = true;
  sphere.visible = false;
  scene.add(sphere);

  let enabled = false;
  const nears = [0, 0]; // plan proche de chaque photo (coupure, atmosphere.js)
  const stats = { calls: 0, tris: 0, shots: 0 }; // pire face (diagnostic, bancs)
  let front = 0; // photo affichée (indice dans rts)
  let job = null; // prise en cours : { face, p }
  let fading = -1;
  let lastP = null, lastT = -1e9;
  let lastMode = null, waterT = 0, nearWater = false, reflectHigh = false;
  // de l'eau à moins de ~350 m ? (masque d'eau, 3 anneaux × 8 directions)
  const waterNear = (p) => {
    const m = ctx.waterMask;
    if (!m) return false;
    for (const r of [60, 180, 350]) for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      if (m.isWater(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r)) return true;
    }
    return false;
  };
  const clear = new THREE.Color();

  // Une face en PARTS passages : le sol, les monuments et un quart des
  // tuiles d'immeubles au 1er (avec effacement), puis un autre quart à chaque
  // passage SANS effacer (la profondeur est gardée) — le coût d'une face
  // (~1 000 draw calls) est étalé sur 4 images
  function shootFace(rt, face, p, near, part, parts) {
    const cam = cams[face];
    cube.position.copy(p);
    cube.updateMatrixWorld(true);
    cam.near = near;
    cam.updateProjectionMatrix();
    const restore = [ctx.revealBuildingTiles?.(part, parts)];
    if (part === 0) restore.push(revealTiles?.((m) => m.userData.tileOf === ctx.terrainMesh));
    const tilesSet = ctx.buildingTileMeshes;
    const hidden = [];
    // Premier passage : bois et repères masqués par la distance. Seuls les
    // groupes initialement invisibles sont à masquer de nouveau après capture.
    const extras = part === 0
      ? [...(ctx.farCityExtras ?? []), ...(ctx.groupesConfluence ?? []).filter(g => !g.visible)]
      : [];
    for (const o of extras) o.visible = true;
    for (const o of scene.children) {
      if (!o.visible || extras.includes(o)) continue;
      // les LUMIÈRES restent allumées à tous les passages : masquées après
      // le 1er, les 3/4 des immeubles de la photo sortaient noirs
      const skip = o.isLight ? false : part > 0
        ? !tilesSet?.has(o)
        : o.userData.horsPanorama || o === sphere || o.renderOrder <= -4 || o.name === 'nuages' || o.name === 'skyline' ||
          o.isInstancedMesh || o.isPoints || o.isLine || o.isSprite || o.isSkinnedMesh;
      if (skip) { o.visible = false; hidden.push(o); }
    }
    const prevRT = renderer.getRenderTarget(), prevAuto = renderer.autoClear;
    const prevSh = renderer.shadowMap.needsUpdate, prevShA = renderer.shadowMap.autoUpdate;
    renderer.getClearColor(clear);
    const prevAlpha = renderer.getClearAlpha();
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    const bg = scene.background;
    scene.background = null; // fond transparent : seul ce qui est bâti compte
    const cut = getFarCut();
    setFarCut(null); // la photo elle-même ne doit rien couper
    getCityShadowCam(_csCam);
    setCityShadowCam(p); // les ombres de ville se lisent depuis le point de prise
    renderer.setRenderTarget(rt, face);
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = part === 0;
    renderer.render(scene, cam);
    setCityShadowCam(_csCam);
    stats.calls = Math.max(stats.calls, renderer.info.render.calls);
    stats.tris = Math.max(stats.tris, renderer.info.render.triangles);
    stats.shots++;
    renderer.setRenderTarget(prevRT);
    if (cut > 0) setFarCut(U.uPA.value, cut, p); else if (cut < 0) ctx.couronne?.couper?.(p);
    scene.background = bg;
    renderer.setClearColor(clear, prevAlpha);
    renderer.autoClear = prevAuto;
    renderer.shadowMap.autoUpdate = prevShA;
    renderer.shadowMap.needsUpdate = prevSh;
    for (const o of hidden) o.visible = true;
    for (const o of extras) o.visible = false;
    for (const r of restore.reverse()) r?.();
  }

  // PRÉCHAUFFE (17/12/2026, chargement) : une photo rend la ville dans une
  // cible (sortie linéaire, sans ton) — chaque matériau y prend une SECONDE
  // variante de shader (~75 programmes). Compilées au fil des premières
  // prises, elles tombaient toutes sur les premières images de jeu (un gel
  // juste à l'arrivée). On les compile en tâche de fond (compileAsync : le
  // pilote compile en parallèle) AVANT la première photo ; pendant ce temps
  // la portée de vue normale reste affichée. Seuls les objets que la photo
  // dessine sont compilés (mêmes exclusions que shootFace).
  let pret = false, prechauffe = null;
  function prechauffer() {
    const p = ctx.camera?.position ?? new THREE.Vector3();
    const near = enabled ? Math.max(200, (ctx.viewDistance ?? 800) * 0.8) : 40; // comme la prise
    const exclu = (o) => o.userData.horsPanorama || o === sphere || o.renderOrder <= -4 || o.name === 'nuages' || o.name === 'skyline'
      || o.isInstancedMesh || o.isPoints || o.isLine || o.isSprite || o.isSkinnedMesh || o.isLight;
    // ce que la photo dessine vraiment : le visible, plus ce qu'elle révèle
    // (tuiles d'immeubles et de sol, bois et repères lointains)
    const leaves = new Set(), sph = new THREE.Sphere();
    // palier Moyen : les tuiles regroupées sont dessinées par leurs lots
    // (render/tileBatches.js), pas une à une — c'est la variante des lots
    const lots = (ctx.palier?.() === 'moyen' || (ctx.lotsEleve && ctx.palier?.() === 'eleve')) && !ctx.noBatches;
    const garder = (o) => {
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
      if (lots && o.userData.enLot) return;
      if (o.userData.lot) { if (lots) leaves.add(o); return; }
      const g = o.geometry;
      if (g && !o.isInstancedMesh && !o.isBatchedMesh) {
        if (!g.boundingSphere) g.computeBoundingSphere();
        sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
        // tout entier en deçà du plan proche : jamais dans la photo
        if (sph.center.distanceTo(p) + sph.radius < near) return;
      }
      leaves.add(o);
    };
    for (const o of scene.children) if (o.visible && !exclu(o)) o.traverseVisible(garder);
    for (const o of ctx.buildingTileMeshes ?? []) o.traverse(garder);
    for (const o of scene.children) if (o.userData.tileOf === ctx.terrainMesh) o.traverse(garder);
    for (const o of [...(ctx.farCityExtras ?? []), ...(ctx.groupesConfluence ?? [])]) o.traverse(garder);
    if (lots) scene.traverse((o) => { if (o.userData.lot) leaves.add(o); });
    // compile() est synchrone : la cible n'a besoin d'être posée que
    // pendant l'appel (sortie linéaire, sans ton : la variante de la photo).
    // Par lots (compilerLot : un seul relevé des lumières par lot), un lot
    // par tâche — d'un bloc, c'était un gel juste après l'arrivée au palier
    // Élevé (reflets des fleuves, plusieurs milliers de feuilles)
    const progs = new Set(), liste = [...leaves];
    const lot = (i) => {
      if (i >= liste.length) return Promise.resolve();
      const prevRT = renderer.getRenderTarget();
      renderer.setRenderTarget(rts[1 - front], 0);
      try { compilerLot(renderer, liste.slice(i, i + 80), cams[0], scene, progs); }
      finally { renderer.setRenderTarget(prevRT); }
      return new Promise((ok) => setTimeout(ok, 0)).then(() => lot(i + 80));
    };
    // sans KHR_parallel_shader_compile, isReady() ne sait pas répondre :
    // rien à attendre (la photo compilera au premier dessin, comme avant)
    if (!renderer.extensions.has('KHR_parallel_shader_compile')) return lot(0);
    return lot(0).then(() => new Promise((ok) => {
      const t0 = performance.now();
      const voir = () => {
        for (const pr of progs) if (pr.isReady()) progs.delete(pr);
        if (!progs.size || performance.now() - t0 > 60000) ok();
        else setTimeout(voir, 30);
      };
      voir();
    }));
  }

  let vit = 0, avantP = null;
  // lancé en voiture, une photo tous les 100 m = une photo toutes les deux secondes
  const pasPhoto = () => (ctx.allureRapide ? MOVE * 2.2 : MOVE);
  function update(dt) {
    const p = ctx.camera?.position;
    if (!p) return;
    // mur invisible : à pied (pas en vol), à 40 m du bord de la carte
    const B = ctx.worldBound, pp = ctx.playerPos?.();
    // (ni dans une poche — traboules, café, crypte : bâties hors carte, le mur en éjectait)
    if (B && pp && (pp.y ?? 0) < 60 && !ctx.inHiFi && !ctx.inPocket?.(pp.x, pp.z) && !ctx.dansTunnel?.(pp.x, pp.z)) {
      const lim = B - 40;
      if (!ctx.autoroute?.borner(pp) && !ctx.carteContinue?.borner(pp, lim) && !(pp.x > B && ctx.bron?.borner(pp))) { // (au nord, la campagne continue jusqu'aux Monts d'Or : orDansLyon.js)
        if (pp.x > lim) pp.x = lim; else if (pp.x < -lim) pp.x = -lim;
        if (pp.z > lim) pp.z = lim; else if (pp.z < -lim) pp.z = -lim;
      }
    }
    // palier Élevé : pas de ville en rendu plat, mais près de l'eau le même
    // cube (plan proche à 40 m) sert de REFLET aux fleuves (render/water.js)
    if ((waterT -= dt) <= 0) { waterT = 1; nearWater = waterNear(p); }
    const reflOnly = !enabled && reflectHigh && nearWater;
    const on = (enabled || reflOnly) && !ctx.inHiFi && !ctx.inPocket?.(p.x, p.z);
    sphere.visible = enabled && on && U.uOn.value > 0;
    // coupure de la géométrie réelle derrière la photo affichée (pendant le
    // fondu : la plus lointaine des deux, rien ne disparaît trop tôt)
    // (pas après une téléportation : loin du point de prise, la coupure
    // effacerait la ville le temps de la nouvelle photo)
    // pendant un fondu, la nouvelle photo (B, prise près du joueur) fait foi
    const pa = fading >= 0 ? U.uPB.value : U.uPA.value;
    const far = Math.hypot(p.x - pa.x, p.z - pa.z) > pasPhoto() * 1.5;
    if (sphere.visible && !far) setFarCut(pa, (fading >= 0 ? nears[1 - front] : nears[front]) + 2, p);
    else if (!ctx.couronne?.couper?.(p)) setFarCut(null); // (au-delà : la ville légère de couronne.js)
    if (!on) { if (lastMode) setWaterReflection(null, null, 0); lastMode = null; return; }
    const mode = enabled ? 'loin' : 'reflet';
    if (mode !== lastMode) { lastMode = mode; lastP = null; job = null; U.uOn.value = 0; setWaterReflection(null, null, 0); }
    sphere.position.copy(p);
    const now = performance.now() / 1000;
    if (fading >= 0) {
      fading += dt;
      U.uMix.value = Math.min(1, fading / FADE);
      if (fading >= FADE) {
        // la nouvelle photo passe devant : elle devient « A »
        fading = -1;
        front = 1 - front;
        U.uA.value = rts[front].texture; U.uPA.value.copy(U.uPB.value);
        U.uB.value = rts[1 - front].texture;
        U.uMix.value = 0;
        setWaterReflection(rts[front].texture, U.uPA.value, 1);
      }
      return;
    }
    if (ctx.arrivee?.enChute || ctx.arrivee?.lourd) return; // (on tombe, ou les alentours partent encore à la carte graphique : la photo attendra)
    if (!job) {
      if (!pret) {
        if (!prechauffe) {
          stats.programmes = [renderer.info.programs?.length ?? 0];
          prechauffe = prechauffer().then(() => { pret = true; stats.programmes.push(renderer.info.programs?.length ?? 0); });
        }
        return;
      }
      const moved = lastP ? Math.hypot(p.x - lastP.x, p.z - lastP.z, (p.y - lastP.y) * 0.5) : Infinity;
      // en vol ou en voiture, une photo tous les 110 m = une photo en continu : au plus une toutes les ~7 s (reflets seulement)
      vit += ((avantP ? Math.hypot(p.x - avantP.x, p.z - avantP.z) / Math.max(dt, 1e-3) : 0) - vit) * Math.min(1, dt * 1.5); (avantP ??= new THREE.Vector3()).copy(p);
      if (reflOnly && ctx.allureRapide) return; // (en voiture lancée, le reflet des quais garde sa dernière photo)
      if (moved > (enabled ? pasPhoto() : Math.max(MOVE_REFLET, Math.min(vit, 300) * 7)) || now - lastT > (enabled ? EVERY : EVERY_REFLET)) job = { face: 0, part: 0, parts: enabled ? PARTS : PARTS_REFLET, n: 0, p: p.clone(), near: enabled ? Math.max(200, (ctx.viewDistance ?? 800) * 0.8) : 40 };
      return;
    }
    // un quart de face par image ; ni ciel (+Y) ni sol (−Y) : vides
    if (job.parts !== PARTS && job.n++ % 3 && !ctx.arrivee?.enChoix) return;
    shootFace(rts[1 - front], FACES[job.face], job.p, job.near, job.part, job.parts);
    if (++job.part === job.parts) { job.part = 0; job.face++; }
    if (job.face === FACES.length) {
      if (stats.programmes?.length === 2) stats.programmes.push(renderer.info.programs?.length ?? 0); // après la 1re photo (bancs)
      lastP = job.p; lastT = now;
      nears[1 - front] = job.near;
      U.uPB.value.copy(job.p);
      U.uB.value = rts[1 - front].texture;
      if (U.uOn.value === 0) {
        // première photo : affichée tout de suite
        front = 1 - front;
        U.uA.value = rts[front].texture; U.uPA.value.copy(job.p);
        U.uOn.value = 1;
        setWaterReflection(rts[front].texture, job.p, 1);
      } else fading = 0;
      job = null;
    }
  }
  ctx.updatables.push(update);
  ctx.villePhoto = () => sphere.visible; // la photo est affichée : pas de ville légère en plus
  // un morceau de monde arrivé en jeu (orDansLyon.js) : sa variante « photo » se compile avec l'autre, en fond
  ctx.compilerPhoto = (feuilles, progs) => {
    if (!enabled && !reflectHigh) return;
    const avant = renderer.getRenderTarget(); renderer.setRenderTarget(rts[1 - front], 0);
    try { compilerLot(renderer, feuilles, cams[0], scene, progs); } finally { renderer.setRenderTarget(avant); }
  };
  return {
    /** carte graphique perdue puis rendue : la photo est à reprendre */
    oublier() { U.uOn.value = 0; lastP = null; job = null; fading = -1; },
    // reflets des fleuves au palier Élevé (sans ville en rendu plat)
    setReflectHigh(v) { reflectHigh = !!v; },
    setEnabled(v) {
      // appelé à chaque changement de portée (brume du départ, résolution
      // dynamique) : ne rien remettre à zéro si l'état ne change pas — sinon
      // la photo des reflets du palier Élevé repartait de zéro à chaque fois
      const was = enabled;
      enabled = !!v;
      ctx.farCityOn = enabled;
      if (!enabled && was) { U.uOn.value = 0; lastP = null; job = null; fading = -1; }
    },
    get enabled() { return enabled; },
    /** la première photo du lieu est en route (carte d'arrivée : on l'attend derrière l'image) */
    get enCours() { return !!job || (!!prechauffe && !pret); },
    get pret() { return pret; }, // variantes de shader compilées (bancs)
    stats,
    sphere,
  };
}
