// RÉTROVISEURS VIVANTS (23/12/2026, idée de Polo : « tricher comme dans les vieux
// jeux ») : à bord de l'hypersportive, UNE petite image de ce qui est derrière,
// refaite une image sur deux ou trois, que les trois glaces se partagent
// (chacune en lit un morceau, retourné gauche-droite). La ville n'est pas refaite :
// seulement le ciel, le sol, les immeubles et les voitures à moins de PORTEE ; ni
// ombres recalculées, ni herbe, ni passants, ni petit décor.
import * as THREE from 'three';
import { setFogCamera } from './atmosphere.js';
import { setCityShadowCam } from './ombresVille.js';
import { compilerLot } from './prechauffe.js';
import { volume } from './interieurs.js';
import { lodEntries } from './instlod.js';
import { PLATS_DE_PRES } from '../world/arbresLoin.js';

// demi-champ de l'image, en tangentes : ±33° en largeur, ±10° en hauteur
const TX = 0.64, TY = 0.175, OEIL = new THREE.Vector3(0, 1.12, 1.3);
const U = { tRetro: { value: null }, uRetroOn: { value: 0 } };

/** glace : contour (Shape) en mètres, vue de face ; cx, cy = où elle regarde (tangentes, cx > 0 =
 *  vers la gauche de la voiture) ; demi = demi-largeur du morceau lu */
export function glaceRetro(shape, cx, cy, demi) {
  const g = new THREE.ShapeGeometry(shape, 8), P = g.attributes.position, uv = g.attributes.uv;
  g.computeBoundingBox();
  const b = g.boundingBox, L = b.max.x - b.min.x, mx = (b.max.x + b.min.x) / 2, my = (b.max.y + b.min.y) / 2, k = (2 * demi) / L;
  for (let i = 0; i < P.count; i++) uv.setXY(i, 0.5 + (cx - (P.getX(i) - mx) * k) / (2 * TX), 0.5 + (cy + (P.getY(i) - my) * k) / (2 * TY));
  return new THREE.Mesh(g, (glaceRetro.mat ??= new THREE.ShaderMaterial({
    uniforms: U, fog: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform sampler2D tRetro; uniform float uRetroOn; varying vec2 vUv;
      void main() {
        // verre à peine teinté
        vec3 c = mix( vec3( 0.03, 0.034, 0.04 ), min( texture2D( tRetro, vUv ).rgb, vec3( 3.0 ) ) * vec3( 0.84, 0.88, 0.92 ), uRetroOn );
        gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
}

export function createRetros(ctx, { renderer, scene, controls, palier }) {
  const rt = new THREE.WebGLRenderTarget(640, 176, { type: THREE.HalfFloatType, generateMipmaps: false });
  U.tRetro.value = rt.texture;
  const cam = new THREE.PerspectiveCamera(2 * Math.atan(TY) * 180 / Math.PI, TX / TY, 0.12, 5000);
  const oeil = new THREE.Vector3(), c = new THREE.Vector3(), avantCam = new THREE.Vector3(), demiTour = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const gardes = new Set(), caches = [], stats = { on: false, prises: 0, appels: 0, triangles: 0, ms: 0, gardes: 0 };
  let tick = 0, tri = 0, pret = false, prepa = null;
  const api = { render, stats, coupe: /[?&]noretro/.test(location.search), target: rt, gardes, cam };

  // ce qui mérite d'être vu dans un miroir de quelques centimètres
  function trier(portee) {
    gardes.clear();
    for (const o of scene.children) {
      if (o.isLight || (!o.isSprite && ((o.renderOrder <= -4 && o.name !== 'nuages') || o.renderOrder >= 900))) { gardes.add(o); continue; }
      if (o.isPoints || o.isLine || o.isSprite || o.isSkinnedMesh || o.isCamera) continue;
      if (o.userData.auRetro) { gardes.add(o); continue; } // (séries qui couvrent la ville : voitures)
      if (o.isInstancedMesh || o.isBatchedMesh) continue;
      const v = volume(o);
      if (v.r === Infinity || v.r < 1.6) continue;
      // couvre toute la ville d'un bloc (rails, garde-corps, bordures…) : trop de triangles pour un miroir
      // (Lyon seulement : en montagne, c'est le relief)
      if (v.r > 900 && !ctx.ville) { if (o.name === 'campagne' || o.userData.eau) gardes.add(o); continue; }
      const e = o.matrixWorld.elements;
      c.set(e[12] + v.dx, e[13] + v.dy, e[14] + v.dz);
      if (c.distanceTo(oeil) - v.r < portee) gardes.add(o);
    }
    stats.gardes = gardes.size;
  }
  // ARBRES : leur version plate (2 triangles, world/arbresLoin.js), même à deux pas
  const PLACES = 320, m4 = new THREE.Matrix4(), col = new THREE.Color();
  let arbres = null;
  function planter() {
    arbres ??= (ctx.arbresPlats ?? []).map((im) => {
      const a = new THREE.InstancedMesh(im.geometry, im.material, PLACES);
      a.setColorAt(0, col); a.frustumCulled = false; a.visible = false; a.name = 'arbres-retro';
      Object.assign(a.userData, { noCull: true, noShadow: true, noTile: true });
      scene.add(a);
      return { a, e: lodEntries().find((e) => e.im === im) };
    });
    for (const { a, e } of arbres) {
      let k = 0;
      const poser = (i) => {
        const dx = e.xs[i] - oeil.x, dz = e.zs[i] - oeil.z;
        if (k >= PLACES || dx * dx + dz * dz > 12100 || dx * avantCam.x + dz * avantCam.z < -8) return; // derrière la voiture, à moins de 110 m
        a.setMatrixAt(k, m4.fromArray(e.mats, i * 16));
        if (e.cols) a.setColorAt(k, col.fromArray(e.cols, i * 3));
        k++;
      };
      if (e?.mats) {
        if (e.cells) { const X = Math.floor(oeil.x / 96), Z = Math.floor(oeil.z / 96); for (let x = X - 1; x <= X + 1; x++) for (let z = Z - 1; z <= Z + 1; z++) for (const i of e.cells.get(x * 65536 + z) ?? []) poser(i); }
        else for (let i = 0; i < e.n; i++) poser(i);
      }
      a.count = k; a.instanceMatrix.needsUpdate = true; a.instanceColor.needsUpdate = true;
    }
  }
  // variantes de shader de cette cible : compilées en fond avant la première image
  function preparer() {
    const progs = new Set(), l = arbres.map((q) => q.a);
    for (const o of gardes) o.traverseVisible((m) => { if (m.material && (m.isMesh || m.isPoints)) l.push(m); });
    scene.traverse((m) => { if (m.userData.lot) l.push(m); });
    const avant = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    try { compilerLot(renderer, l, cam, scene, progs); } finally { renderer.setRenderTarget(avant); }
    if (!renderer.extensions.has('KHR_parallel_shader_compile')) return Promise.resolve();
    const t0 = performance.now();
    return new Promise((ok) => { const voir = () => { for (const p of progs) if (p.isReady()) progs.delete(p); if (!progs.size || performance.now() - t0 > 20000) ok(); else setTimeout(voir, 30); }; voir(); });
  }

  // à appeler AVANT setFogCamera / setCityShadowCam de l'image : l'œil y est remis ensuite
  function render() {
    const v = controls.vehicle, rig = v?.rig, on = !!rig?.glaces?.() && !api.coupe && !ctx.inHiFi;
    stats.on = on;
    if (!on) { U.uRetroOn.value = 0; tick = 0; tri = 0; return; }
    const p = palier(), bas = p === 'bas';
    if (tick++ % (bas ? 3 : 2)) return;
    const t0 = performance.now(), car = rig.group;
    car.updateWorldMatrix(true, false);
    oeil.copy(OEIL).applyMatrix4(car.matrixWorld);
    cam.position.copy(oeil);
    car.getWorldQuaternion(cam.quaternion).multiply(demiTour);
    cam.updateMatrixWorld();
    if (--tri <= 0) { tri = 12; trier(bas ? 110 : 170); cam.getWorldDirection(avantCam); planter(); }
    if (!pret) { prepa ??= preparer().then(() => { pret = true; }); return; }
    for (const o of scene.children) if (o.visible && !gardes.has(o)) { o.visible = false; caches.push(o); }
    if (car.visible) { car.visible = false; caches.push(car); }
    for (const { a } of arbres) a.visible = a.count > 0;
    PLATS_DE_PRES.value = 1;
    const sm = renderer.shadowMap, auto = sm.autoUpdate, besoin = sm.needsUpdate, avant = renderer.getRenderTarget(), eff = renderer.autoClear;
    sm.autoUpdate = false; sm.needsUpdate = false;
    try {
      setFogCamera(oeil); setCityShadowCam(oeil);
      renderer.autoClear = true;
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
      stats.appels = renderer.info.render.calls; stats.triangles = renderer.info.render.triangles;
    } finally {
      renderer.setRenderTarget(avant); renderer.autoClear = eff;
      sm.autoUpdate = auto; sm.needsUpdate = besoin;
      PLATS_DE_PRES.value = 0;
      for (const { a } of arbres) a.visible = false;
      for (const o of caches) o.visible = true;
      caches.length = 0;
    }
    U.uRetroOn.value = 1; stats.prises++;
    stats.ms += (performance.now() - t0 - stats.ms) * 0.1;
  }
  return api;
}
