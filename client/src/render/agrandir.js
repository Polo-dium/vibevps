import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// AGRANDISSEMENT (28/12/2026, Polo : « baisser la définition, ça fait vraiment cheap »). La scène
// est dessinée PETITE ; avant, c'est le navigateur qui étirait l'image (mélange des quatre pixels
// voisins : tout devient mou, les arêtes montrent des marches). Ici on la reconstruit à la
// définition de l'écran, dans l'esprit de FSR 1 mais réécrit : pour chaque pixel de l'écran on
// mesure dans quel SENS court l'arête la plus proche (tenseur des contrastes), puis on mélange les
// 12 pixels voisins par un noyau allongé LE LONG de l'arête et serré en travers. Le résultat reste
// borné par les quatre plus proches (pas de liseré). L'accentuation vient ensuite, dans la passe
// d'étalonnage, à la définition de l'écran (post.js, netteté adaptative).
// ESSAYÉ, NON RETENU : garder les images précédentes et faire trembler la caméra (DLSS, FSR 2) — plus juste à
// l'arrêt, mais plus mou que ceci dès qu'on avance, et les barreaux fins s'effacent (chiffres : CLAUDE.md).
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export const RECONSTRUIRE = /* glsl */`
  // luminance bon marché (l'image est déjà en valeurs d'écran)
  float agLum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
  // noyau : proche du Lanczos à deux lobes ( (1 − r²)·e^(−1,3 r²) )
  float agNoyau(float r2) { return (1.0 - r2) * exp(-1.3 * r2); }
  // image src (n pixels), lue en p (en pixels de src, centre du pixel i = i + 0,5)
  vec3 agReconstruire(sampler2D src, vec2 n, vec2 p) {
    vec2 q = p - 0.5, f = fract(q);
    ivec2 b = ivec2(floor(q)), fin = ivec2(n) - 1;
    //      b c
    //    e f g h      (f = pixel de base, g à droite, j dessous…)
    //    i j k l
    //      n o
    #define AG(i_, j_) texelFetch(src, clamp(b + ivec2(i_, j_), ivec2(0), fin), 0).rgb
    vec3 cb = AG(0, -1), cc = AG(1, -1);
    vec3 ce = AG(-1, 0), cf = AG(0, 0), cg = AG(1, 0), ch = AG(2, 0);
    vec3 ci = AG(-1, 1), cj = AG(0, 1), ck = AG(1, 1), cl = AG(2, 1);
    vec3 cn = AG(0, 2), co = AG(1, 2);
    float lb = agLum(cb), lc = agLum(cc), le = agLum(ce), lf = agLum(cf), lg = agLum(cg), lh = agLum(ch);
    float li = agLum(ci), lj = agLum(cj), lk = agLum(ck), ll = agLum(cl), ln = agLum(cn), lo = agLum(co);
    // contrastes aux quatre pixels du milieu, pesés selon leur distance
    vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
    vec4 gx = vec4(lg - le, lh - lf, lk - li, ll - lj);
    vec4 gy = vec4(lj - lb, lk - lc, ln - lf, lo - lg);
    float xx = dot(w, gx * gx), yy = dot(w, gy * gy), xy = dot(w, gx * gy);
    // sens du plus fort contraste (vecteur propre du tenseur) et netteté de l'arête
    float d = xx - yy, r = sqrt(d * d + 4.0 * xy * xy), s = xx + yy;
    vec2 t = abs(xy) < 1e-7 ? (d >= 0.0 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) : normalize(vec2(0.5 * (d + r), xy));
    float a = s > 1e-6 ? r / s : 0.0;      // 0 = pas de sens, 1 = arête franche
    a *= smoothstep(0.0004, 0.006, s);      // (dans le bruit, rien à suivre)
    a *= a;
    vec2 k = vec2(1.0 + 0.15 * a, 1.0 - 0.35 * a); // serré en travers, long le long
    vec3 som = vec3(0.0); float poids = 0.0;
    #define AGP(i_, j_, c_) { vec2 o = vec2(float(i_), float(j_)) - f; vec2 e = vec2(dot(o, t), dot(o, vec2(-t.y, t.x))) * k; float g = agNoyau(min(dot(e, e), 4.0)); som += c_ * g; poids += g; }
    AGP(0, -1, cb) AGP(1, -1, cc)
    AGP(-1, 0, ce) AGP(0, 0, cf) AGP(1, 0, cg) AGP(2, 0, ch)
    AGP(-1, 1, ci) AGP(0, 1, cj) AGP(1, 1, ck) AGP(2, 1, cl)
    AGP(0, 2, cn) AGP(1, 2, co)
    return clamp(som / poids, min(min(cf, cg), min(cj, ck)), max(max(cf, cg), max(cj, ck)));
  }`;

export class AgrandirPass extends Pass {
  constructor() {
    super();
    this.needsSwap = false;
    this.enabled = false;
    this.w = this.h = 0;
    this.cible = null;
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, petite: { value: new THREE.Vector2() } },
      vertexShader: VERT,
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 petite; varying vec2 vUv;${RECONSTRUIRE}
        void main() { gl_FragColor = vec4(agReconstruire(tDiffuse, petite, vUv * petite), 1.0); }`,
      depthTest: false, depthWrite: false,
    }));
  }
  /** taille de sortie en pixels d'écran ; null = pas d'agrandissement (mémoire rendue) */
  regler(w, h) {
    this.enabled = !!w;
    if (!w) { this.cible?.dispose(); this.cible = null; this.w = this.h = 0; return; }
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.cible?.dispose();
    this.cible = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }); // (valeurs d'écran : 8 bits suffisent)
  }
  setSize() {} // (celle du composeur est la petite)
  render(renderer, writeBuffer, readBuffer) {
    const u = this.quad.material.uniforms;
    u.tDiffuse.value = readBuffer.texture; u.petite.value.set(readBuffer.width, readBuffer.height);
    renderer.setRenderTarget(this.cible);
    this.quad.render(renderer);
  }
  dispose() { this.cible?.dispose(); this.quad.dispose(); }
}
