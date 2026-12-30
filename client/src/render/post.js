import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { AOPass } from './ao.js';
import { AgrandirPass } from './agrandir.js';

// RENDU « CINÉ » (palier Élevé uniquement) : la scène passe par un
// composeur au lieu d'aller droit à l'écran.
//  - MSAA ×4 sur la cible HDR (le composeur perd l'antialias du canvas)
//  - bloom HDR à demi-résolution : néons, lampadaires, soleil, éclairs de
//    bouche bavent comme dans un vrai moteur — seuil relevé le jour pour
//    que les façades blanches au soleil ne s'embrasent pas
//  - occlusion ambiante en espace écran à demi-résolution (render/ao.js)
//  - étalonnage final : contraste en S, saturation, léger virage
//    ombres froides / hautes lumières chaudes, vignette, puis netteté
//    adaptative (type AMD CAS) : textures et arêtes nettes comme dans un
//    shooter moderne, sans halos — 4 lectures, quasi gratuit
//  - « look caméra » dans la MÊME passe (aucune cible de rendu en plus) :
//    légère distorsion en barillet, aberration chromatique qui ne naît
//    que vers les bords, grain de film animé, noirs relevés vers le
//    bleu-vert ; sous l'orage (averse partagée, arène) l'image se
//    désature et se refroidit, les hautes lumières restent chaudes
// Bas et Moyen gardent le rendu direct : zéro coût ajouté sur mobile.

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    contrast: { value: 1.08 },
    saturation: { value: 1.1 },
    vignette: { value: 0.32 },
    night: { value: 0 },
    texel: { value: new THREE.Vector2(1, 1) },
    sharpness: { value: 0.55 },
    time: { value: 0 },
    storm: { value: 0 },
    arena: { value: 0 },
    grain: { value: 0.045 },
    fringe: { value: 0.003 },
    barrel: { value: 0.03 },
    drops: { value: 0 },
    shockC: { value: new THREE.Vector2(0.5, 0.5) },
    shockT: { value: 1 },
    shockK: { value: 0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float contrast, saturation, vignette, night, sharpness;
    uniform float time, storm, arena, grain, fringe, barrel, drops, shockT, shockK;
    uniform vec2 shockC;
    uniform vec2 texel;
    varying vec2 vUv;
    float filmHash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }
    // GOUTTES SUR L'OBJECTIF (07/12/2026) : une goutte par cellule d'une
    // grille, qui naît, grossit, glisse parfois, puis sèche ; xy = pente
    // de la goutte (sert à réfracter l'image), z = présence
    float dropHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    vec3 dropLayer(vec2 uv, float cells, float t, float amt) {
      vec2 p = uv * cells;
      vec2 id = floor(p), f = fract(p) - 0.5;
      float h = dropHash(id);
      if (h > amt) return vec3(0.0);
      float period = 3.0 + 3.5 * dropHash(id + 1.7);
      float ph = fract(t / period + h * 7.3);
      vec2 c = vec2(dropHash(id + 3.1), dropHash(id + 5.3)) * 0.6 - 0.3;
      // près d'une goutte sur deux GLISSE : posée, elle part d'un coup et
      // file vers le bas en accélérant, s'étire et s'amincit (17/12/2026,
      // Polo : « qu'elles glissent un peu plus vite »)
      float slider = step(0.45, dropHash(id + 9.9));
      float sp = clamp((ph - 0.22) * 2.6, 0.0, 1.0);
      c.y += 0.2 * slider;
      c.y -= slider * sp * sp * 1.05;
      float r = (0.08 + 0.12 * dropHash(id + 7.7)) * smoothstep(0.0, 0.06, ph) * (1.0 - smoothstep(0.72, 1.0, ph));
      r *= 1.0 - slider * 0.35 * sp;
      r *= smoothstep(-0.55, -0.3, c.y); // (sort de sa case en douceur)
      // rayon nul : smoothstep(0, 0) n'est pas défini et remplissait TOUTE la case
      // (carrés plantés sur l'image dans l'arène, palier Élevé, vus le 24/12/2026)
      if (r < 1e-3) return vec3(0.0);
      vec2 d = f - c;
      d.y *= 1.0 - 0.45 * slider * sp; // (étirée en glissant)
      d.x *= 1.0 + 0.25 * slider * sp;
      float dist = length(d);
      float m = 1.0 - smoothstep(r * 0.7, r, dist);
      return vec3(d / max(r, 1e-3) * m, m);
    }
    void main() {
      // Gouttes : l'image est lue à travers elles (lentilles inversées)
      vec2 vUv0 = vUv;
      vec3 drop = vec3(0.0);
      if (drops > 0.01) {
        vec2 asp = vec2(texel.y / texel.x, 1.0);
        drop = dropLayer(vUv0 * asp, 7.0, time, 0.55 * drops);
        vec3 d2 = dropLayer(vUv0 * asp + 0.37, 13.0, time * 1.3, 0.45 * drops);
        if (d2.z > drop.z) drop = d2;
      }
      // Objectif : barillet discret (le centre grossit de 3 %, les coins
      // ne bougent pas : jamais de lecture hors de l'image)
      vec2 dc = vUv - 0.5;
      float r2 = dot(dc, dc);
      // (moins de gouttes au centre : le réticule et la cible restent nets)
      drop *= mix(0.25, 1.0, smoothstep(0.015, 0.09, r2));
      vec2 vUv = 0.5 + dc * (1.0 - barrel * (0.5 - r2) * 2.0) - drop.xy * 0.03;
      // ONDE DE CHOC d'une explosion proche : un anneau qui s'élargit et
      // déplace l'image vers l'extérieur
      if (shockK > 0.0 && shockT < 1.0) {
        vec2 sv = (vUv0 - shockC) * vec2(texel.y / texel.x, 1.0);
        float sr = length(sv);
        float sb = clamp((sr - shockT * 0.75) / 0.045, -5.0, 5.0);
        vUv -= normalize(sv + 1e-5) / vec2(texel.y / texel.x, 1.0) * exp(-sb * sb) * (1.0 - shockT) * shockK * 0.03;
      }
      // Netteté adaptative : le poids négatif des voisins est modulé par
      // le contraste local (fort dans les zones plates, faible sur les
      // arêtes déjà dures — pas de liseré blanc autour des silhouettes)
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec3 cn = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
      vec3 cs = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
      vec3 ce = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
      vec3 cw = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;
      vec3 mn = min(c, min(min(cn, cs), min(ce, cw)));
      vec3 mx = max(c, max(max(cn, cs), max(ce, cw)));
      vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0));
      vec3 wgt = -amp * mix(0.125, 0.2, sharpness) * sharpness;
      c = clamp((c + (cn + cs + ce + cw) * wgt) / (1.0 + 4.0 * wgt), 0.0, 1.0);
      // Aberration chromatique : rouge et bleu glissent en sens opposés,
      // nulle au centre (le réticule reste net), franche dans les coins
      vec2 ca = dc * r2 * fringe * 4.0;
      float fr = smoothstep(0.02, 0.3, r2);
      c.r = mix(c.r, texture2D(tDiffuse, vUv + ca).r, fr);
      c.b = mix(c.b, texture2D(tDiffuse, vUv - ca).b, fr);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // Saturation puis contraste en S autour du gris moyen
      // (nuit néon de l'arène : on garde la couleur, plus de contraste)
      float st = storm * (1.0 - arena);
      c = mix(vec3(l), c, saturation * (1.0 - 0.24 * st) + 0.12 * arena);
      c = clamp((c - 0.5) * (contrast + 0.06 * st + 0.1 * arena) + 0.5, 0.0, 1.0);
      c = c * c * (3.0 - 2.0 * c) * 0.18 + c * 0.82;
      // Virage : ombres bleutées, hautes lumières chaudes (moins la nuit)
      // Sous l'orage, le virage s'accentue (ombres sarcelle, lueurs ambrées)
      vec3 shadowTint = mix(vec3(0.95, 1.0, 1.07), vec3(0.86, 1.0, 1.1), st);
      vec3 highTint = mix(mix(vec3(1.04, 1.0, 0.94), vec3(1.09, 1.0, 0.88), st), vec3(1.0), night);
      // arène : ombres sarcelle profondes, hautes lumières ambrées (teal & orange)
      shadowTint = mix(shadowTint, vec3(0.8, 1.0, 1.14), arena);
      highTint = mix(highTint, vec3(1.1, 1.0, 0.86), arena);
      c *= mix(shadowTint, highTint, smoothstep(0.15, 0.85, l));
      // Noirs de pellicule : jamais tout à fait bouchés, tirant sur le bleu-vert
      c = c * (1.0 - 0.022) + vec3(0.012, 0.02, 0.026) * (1.0 - l);
      // Vignette douce
      vec2 d = vUv - 0.5;
      c *= 1.0 - (vignette + 0.1 * st + 0.14 * arena) * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
      // Gouttes : reflet en haut à gauche, bord un peu sombre
      if (drop.z > 0.0) {
        float hl = pow(clamp(dot(drop.xy, vec2(-0.6, 0.75)), 0.0, 1.0), 4.0);
        c = c * (1.0 - 0.18 * drop.z * smoothstep(0.55, 1.0, length(drop.xy))) + hl * drop.z * 0.22;
      }
      // Grain de film : fin, animé, plus présent dans les tons moyens et sombres
      float g = filmHash(gl_FragCoord.xy + fract(time * 7.13) * vec2(311.0, 173.0)) - 0.5;
      c += g * grain * (1.0 - 0.6 * l);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

// PASSE DE SCÈNE MULTIÉCHANTILLONNÉE À PART (ticket #16). Avant, les DEUX
// tampons du composeur étaient en MSAA ×4 demi-flottant avec profondeur :
// chaque passe plein écran (composition de l'AO, fondu du bloom, sortie)
// écrivait 4 échantillons par pixel puis les « résolvait » — trois écritures
// et trois résolutions inutiles par image, seule la scène a des arêtes à
// lisser. La scène est maintenant rendue dans SA cible MSAA (+ profondeur
// pour l'AO) et le composeur travaille sur des tampons simples. L'AO lit
// directement cette cible (aucune copie) ; AO coupée, une copie la remplace.
class ScenePass extends Pass {
  constructor(scene, camera, w, h) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.needsSwap = false;
    this.samples = 4; this.compact = true; this.w = w; this.h = h;
    this.creer();
    this.copy = new FullScreenQuad(new THREE.ShaderMaterial({
      ...CopyShader, uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms), depthTest: false, depthWrite: false,
    }));
    this.handoff = null; // passe suivante qui sait lire this.target elle-même (AO)
  }
  // COULEUR COMPACTE (22/12/2026) : R11F_G11F_B10F = 4 octets par échantillon au
  // lieu de 8 (l'image de la scène n'a pas besoin d'opacité) — avec 4 échantillons
  // par pixel, c'est la mémoire vive de la puce qui débordait sur tablette.
  creer() {
    const o = { type: THREE.HalfFloatType, samples: this.samples };
    if (this.compact) { o.format = THREE.RGBFormat; o.internalFormat = 'R11F_G11F_B10F'; }
    this.target = new THREE.WebGLRenderTarget(this.w, this.h, o);
    this.target.depthTexture = new THREE.DepthTexture(this.w, this.h);
  }
  regler({ samples = this.samples, compact = this.compact }) {
    if (samples === this.samples && compact === this.compact) return;
    this.samples = samples; this.compact = compact;
    this.target.depthTexture.dispose(); this.target.dispose();
    this.creer();
  }
  setSize(w, h) { this.w = w; this.h = h; this.target.setSize(w, h); }
  render(renderer, writeBuffer, readBuffer) {
    const autoClear = renderer.autoClear;
    renderer.autoClear = false; // (un seul effacement, comme RenderPass)
    this.target.resolveDepthBuffer = !!this.handoff?.enabled; // (sans occlusion, personne ne lit la profondeur : inutile de la rassembler)
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = autoClear;
    if (this.handoff?.enabled) { this.handoff.source = this.target; return; }
    this.copy.material.uniforms.tDiffuse.value = this.target.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    this.copy.render(renderer);
  }
  dispose() {
    this.target.depthTexture.dispose();
    this.target.dispose();
    this.copy.dispose();
  }
}

export function createPost(renderer, scene, camera) {
  const size = renderer.getSize(new THREE.Vector2());
  // tampons du composeur : HDR simples (ni MSAA ni profondeur, voir ScenePass)
  const target = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
  });
  const composer = new EffectComposer(renderer, target);
  const scenePass = new ScenePass(scene, camera, size.x, size.y);
  composer.addPass(scenePass);
  const ao = new AOPass(camera);
  scenePass.handoff = ao;
  composer.addPass(ao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.3, 0.55, 1.0);
  // un pixel isolé très brillant (reflet du soleil) s'étalait en CARRÉ dans les petites
  // images du bloom : entrée bornée
  bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = clamp( texture2D( tDiffuse, vUv ), 0.0, 9.0 );');
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // image dessinée petite, reconstruite à la définition de l'écran (agrandir.js) ; l'étalonnage
  // lit alors la grande image et travaille au pixel de l'écran (netteté et grain fins)
  const agrandir = new AgrandirPass();
  composer.addPass(agrandir);
  const grade = new ShaderPass(GradeShader);
  const lireGrade = grade.render;
  grade.render = function (r, w, lu, ...a) { return lireGrade.call(this, r, w, agrandir.enabled ? agrandir.cible : lu, ...a); };
  composer.addPass(grade);

  let enabled = false, leger = false, aoVoulue = true, haloVoulu = true;
  const doser = () => { ao.enabled = aoVoulue && !leger; bloom.enabled = haloVoulu && !leger; };
  let arenaOn = false;
  let shockAt = -1e9;
  // (image reconstruite : un peu plus d'accentuation, elle se fait au pixel de l'écran)
  const nettete = () => { grade.uniforms.sharpness.value = arenaOn ? 1.0 : agrandir.enabled ? 0.7 : 0.55; };
  const api = {
    /** rendu ciné complet */
    get enabled() { return enabled && !leger; },
    setEnabled(on) { enabled = on; },
    /** LÉGER (30/12/2026) : ni occlusion ni halo, mais la scène reste dessinée dans la MÊME cible. Quitter la cible pour l'écran demande une
     *  autre variante de chaque shader : descendre d'un palier en refaisait compiler 240 (6 images/s pendant 20 s en vol, boîte noire de Polo). */
    setLeger(on) { leger = on; doser(); },
    /** `sortie` = [largeur, hauteur] du canevas en pixels d'écran, quand elle dépasse celle du rendu.
     *  Le rapport de pixels du moteur reste celui du RENDU (taille des points, nuages…) ; seul le canevas grandit. */
    setSize(w, h, sortie = null) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
      const pr = renderer.getPixelRatio();
      const g = enabled && sortie && sortie[0] > w * pr * 1.04 ? sortie : null, [W, H] = g ?? [Math.max(1, Math.round(w * pr)), Math.max(1, Math.round(h * pr))];
      agrandir.regler(g?.[0], g?.[1]); nettete();
      if (g) {
        const c = renderer.domElement; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
        renderer.setViewport(0, 0, W / pr, H / pr); // (écran entier, dans l'unité du moteur)
      }
      grade.uniforms.texel.value.set(1 / W, 1 / H);
    },
    // Occlusion ambiante coupée quand la machine peine (voir la boucle)
    setAO(on) { aoVoulue = on; doser(); },
    get ao() { return ao.enabled; },
    // anticrénelage ×2 / ×4, couleur compacte (main.js, bancPerfs.js)
    regler(o) { scenePass.regler(o); },
    get echantillons() { return scenePass.samples; },
    get reglages() { return grade.uniforms; }, // (bancs)
    get agrandi() { return agrandir.enabled; },
    setBloom(on) { haloVoulu = on; doser(); }, // (mesure de fluidité : bancPerfs.js)
    // Réglages qui suivent l'heure : la nuit, le bloom s'ouvre un peu. Les
    // halos additifs des lampadaires dépassent déjà 1 en HDR : seuil haut,
    // sinon toute la place baigne dans un brouillard lumineux.
    setNight(night) {
      if (arenaOn) return; // (réglages de l'arène : setArena)
      bloom.threshold = 1.0 - 0.05 * night;
      bloom.strength = 0.26 + 0.1 * night;
      bloom.radius = 0.4;
      grade.uniforms.night.value = night;
      grade.uniforms.vignette.value = 0.32 + 0.12 * night;
    },
    // Orage 0..1 : étalonnage plus froid et désaturé (voir main.js)
    setStorm(v) { grade.uniforms.storm.value = v; },
    // Gouttes sur l'objectif 0..1 (main.js : pluie, chassées au sprint)
    setDrops(v) { grade.uniforms.drops.value = v; },
    // NUIT NÉON de l'arène (world/arenaNeon.js) : bloom large et généreux
    // (les tubes HDR bavent dans la brume), étalonnage sarcelle / ambre
    setArena(on) {
      arenaOn = Boolean(on);
      grade.uniforms.arena.value = arenaOn ? 1 : 0;
      // ARÈNE PLUS NETTE (17/12/2026, Polo : « plus sharp, plus AAA ») :
      // netteté adaptative poussée, grain et franges divisés par deux,
      // bloom moins large (il noyait les arêtes dans un voile)
      const U = grade.uniforms;
      nettete();
      U.grain.value = arenaOn ? 0.02 : 0.045;
      U.fringe.value = arenaOn ? 0.0014 : 0.003;
      if (!arenaOn) return;
      bloom.threshold = 0.86;
      bloom.strength = 0.5;
      bloom.radius = 0.5;
      grade.uniforms.night.value = 0.6;
      grade.uniforms.vignette.value = 0.36;
    },
    // Onde de choc : centre à l'écran (0..1), force 0..1 (selon la distance)
    shock(u, v, k) {
      if (!enabled || k <= 0.02) return;
      grade.uniforms.shockC.value.set(u, v);
      grade.uniforms.shockK.value = Math.min(1, k);
      shockAt = performance.now();
    },
    // cible où la scène est vraiment rendue (null = l'écran) : la préchauffe
    // en fond y dessine ses tranches pour obtenir les mêmes variantes
    sceneTarget() { return enabled ? scenePass.target : null; },
    render() {
      grade.uniforms.time.value = (performance.now() / 1000) % 600;
      grade.uniforms.shockT.value = Math.min(1, (performance.now() - shockAt) / 550);
      if (enabled) composer.render();
      else renderer.render(scene, camera);
    },
  };
  api.setSize(size.x, size.y);
  return api;
}
