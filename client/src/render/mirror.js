import * as THREE from 'three';

// FLAQUES-MIROIRS DE L'ARÈNE (13/12/2026, d'après une vidéo de référence de
// Polo : un stand de tir Unreal dont le béton détrempé reflète les lampes,
// les caisses et les verrières). Le sol de l'arène est un plan (y = h) : on
// le rend une seconde fois vu par une caméra symétrique (même méthode que le
// Reflector de three : caméra « retournée » sans inverser les faces, plan de
// coupe), dans une petite cible, et le shader du sol la
// relit en projection là où il y a de l'eau — net dans les flaques, flou
// (mipmaps) sur l'enrobé mouillé, déformé par les ronds de pluie.
//
// Arène seulement (décor ~150 appels, la ville est à 20 km et ne coûte rien) ;
// palier Bas : rien. La cible est en demi-flottants : les néons > 1 gardent
// leur éclat (et le bloom du palier Élevé les reprend dans les flaques).

const _normal = new THREE.Vector3(0, 1, 0);
const _refPos = new THREE.Vector3(), _camPos = new THREE.Vector3(), _rot = new THREE.Matrix4();
const _look = new THREE.Vector3(), _view = new THREE.Vector3(), _target = new THREE.Vector3();


export function createFloorMirror(ctx, { y = 0, scale = 0.5, far: FAR = 450, every = 1 } = {}) {
  const renderer = ctx.renderer, camera = ctx.camera, scene = ctx.scene;
  const rt = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
  });
  const vcam = new THREE.PerspectiveCamera();
  const uniforms = {
    tMirror: { value: rt.texture },
    mirrorMatrix: { value: new THREE.Matrix4() },
    mirrorOn: { value: 0 },
    mirrorGain: { value: 1 }, // (banc d'essai)
  };
  const size = new THREE.Vector2();
  // sols qui LISENT le reflet : masqués pendant sa prise — vus de dessous ils
  // ne dessinent rien, mais l'appel lierait la cible en lecture et en
  // écriture à la fois (« Feedback loop », appel rejeté par WebGL)
  const sols = [];
  let busy = false, tick = 0;

  // every = 2 (palier Moyen) : reflet refait une image sur deux. La matrice de
  // projection reste celle de la prise : le reflet garde sa place au sol,
  // avec une image de retard seulement.
  function render() {
    if (!ctx.inHiFi || busy) { uniforms.mirrorOn.value = 0; return; }
    if (uniforms.mirrorOn.value && ++tick % every) return;
    uniforms.mirrorOn.value = 0;
    // taille de la cible : une fraction de l'image (recalculée si l'écran change)
    renderer.getDrawingBufferSize(size);
    const w = Math.max(64, Math.round(size.x * scale)), h = Math.max(64, Math.round(size.y * scale));
    if (rt.width !== w || rt.height !== h) rt.setSize(w, h);

    _refPos.set(0, y, 0);
    _camPos.setFromMatrixPosition(camera.matrixWorld);
    _view.subVectors(_refPos, _camPos);
    _view.x = 0; _view.z = 0; // le plan est infini : seule la hauteur compte
    if (_view.dot(_normal) > 0) return; // œil sous le sol
    _view.set(_camPos.x, 2 * y - _camPos.y, _camPos.z);
    _rot.extractRotation(camera.matrixWorld);
    _look.set(0, 0, -1).applyMatrix4(_rot).add(_camPos);
    _target.set(_look.x, 2 * y - _look.y, _look.z);
    vcam.position.copy(_view);
    vcam.up.set(0, 1, 0).applyMatrix4(_rot).reflect(_normal);
    vcam.lookAt(_target);
    // portée courte : l'arène tient dans 300 m
    vcam.near = camera.near; vcam.far = Math.min(camera.far, FAR);
    vcam.fov = camera.fov; vcam.aspect = camera.aspect; vcam.zoom = camera.zoom;
    vcam.updateMatrixWorld();
    vcam.updateProjectionMatrix();

    uniforms.mirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);

    // Pas de plan de coupe oblique : il bascule aussi le plan du fond, et le
    // tri par champ de vision laissait passer la ville à 20 km (480 appels,
    // 1 M de triangles pour le reflet). Rien n'est sous le sol de l'arène
    // (la dalle n'a pas de face du dessous, les sols sont vus de dos) : la
    // projection normale, à portée courte, suffit.

    // ni bras ni arme (portés par la caméra), ni passe d'ombre
    const hidden = [];
    for (const c of camera.children) if (c.visible) { c.visible = false; hidden.push(c); }
    for (const c of sols) if (c.visible) { c.visible = false; hidden.push(c); }
    const sm = renderer.shadowMap, autoUp = sm.autoUpdate, need = sm.needsUpdate;
    sm.autoUpdate = false; sm.needsUpdate = false;
    const prevRT = renderer.getRenderTarget(), prevXR = renderer.xr.enabled;
    renderer.xr.enabled = false;
    busy = true;
    try {
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, vcam);
    } finally {
      busy = false;
      renderer.setRenderTarget(prevRT);
      renderer.xr.enabled = prevXR;
      sm.autoUpdate = autoUp; sm.needsUpdate = need;
      for (const c of hidden) c.visible = true;
    }
    uniforms.mirrorOn.value = 1;
  }

  // Patch à chaîner APRÈS roadShaderPatch (il lit roadPuddle, roadRipple,
  // roadRipDir, roadWet). Ajout émissif : marche en Lambert comme en PBR.
  function patch(sh) {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 mirrorMatrix;\nvarying vec4 vMirUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMirUv = mirrorMatrix * (modelMatrix * vec4(transformed, 1.0));');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tMirror;\nuniform float mirrorOn, mirrorGain;\nvarying vec4 vMirUv;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (mirrorOn > 0.5) {
  vec3 eyeM = normalize(vViewPosition);
  float ndvM = clamp(dot(nonPerturbedNormal, eyeM), 0.0, 1.0);
  float frM = 0.03 + 0.97 * pow(1.0 - ndvM, 4.0);
  vec2 muv = vMirUv.xy / vMirUv.w + roadRipDir * roadRipple * 0.018;
  vec3 sharpM = textureLod(tMirror, muv, 0.0).rgb; // pas de mip : en rasant il floutait tout
  vec3 blurM = textureLod(tMirror, muv, 3.5).rgb;
  // flaque : miroir net ; enrobé mouillé : reflet étalé et faible
  // bornée : la lampe au sodium (HDR ~2,4) faisait flamber le bloom
  vec3 reflM = min(mix(blurM * 0.9 * roadWet, sharpM * 1.15, roadPuddle), vec3(0.9));
  totalEmissiveRadiance += reflM * frM * mix(0.6, 1.0, roadPuddle) * mirrorGain;
  // l'eau est un miroir sombre : le sol dessous ne se voit plus guère
  diffuseColor.rgb *= 1.0 - roadPuddle * (0.35 + 0.5 * frM);
}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
reflectedLight.indirectSpecular *= 1.0 - mirrorOn * roadPuddle * 0.9;`);
  }

  return { render, patch, uniforms, sols, target: rt, dispose: () => rt.dispose() };
}
