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

// AVEC LA MÉMOIRE DES IMAGES PRÉCÉDENTES (idée du DLSS et de FSR 2, version maison, sans réseau de
// neurones). La caméra tremble de moins d'un pixel d'une image à l'autre (`gigue`) : chaque petite
// image voit donc des détails différents, qu'on range à leur place dans une grande image gardée
// d'une fois sur l'autre. Pour la relire quand on bouge, on calcule d'après la PROFONDEUR où chaque
// point se trouvait à l'image d'avant. Seule la caméra est suivie : ce qui bouge tout seul (gens,
// voitures, eau) est ramené dans la fourchette de couleurs de l'image du moment, donc sans traînée
// mais avec moins de détail retrouvé. Ce qu'on porte (arme, bras, habitacle : à moins de 1,4 m) est
// fixe à l'écran.
export const PHASES = 20;
/** décalage de la caméra, en pixels de la petite image (suite de Halton : couvre le pixel sans motif) */
export function gigue(i) { const h = (n, b) => { let f = 1, r = 0; while (n > 0) { f /= b; r += f * (n % b); n = Math.floor(n / b); } return r; }; const n = (i % PHASES) + 1; return [h(n, 2) - 0.5, h(n, 3) - 0.5]; }
const MEMOIRE = /* glsl */`
  uniform sampler2D tDiffuse, tDepth, tAvant;
  uniform vec2 petite, grande, decal, tan0, tan1, plans;
  uniform mat3 vers; // repère de l'œil de maintenant → celui de l'image d'avant
  uniform vec3 bouge; // œil de maintenant, dans le repère d'avant
  uniform float coupe, etroit, large;
  varying vec2 vUv;
  ${RECONSTRUIRE}
  float prof(ivec2 q) { return texelFetch(tDepth, clamp(q, ivec2(0), ivec2(petite) - 1), 0).x; }
  float loin(float d) { return plans.x * plans.y / (plans.y - d * (plans.y - plans.x)); }
  vec3 ycc(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), dot(c, vec3(-0.25, 0.5, -0.25))); }
  vec3 rvb(vec3 y) { float t = y.x - y.z; return vec3(t + y.y, y.x + y.z, t - y.y); }
  // la grande image d'avant, relue sans flou (Catmull-Rom en 5 lectures)
  vec3 avant(vec2 uv) {
    vec2 p = uv * grande, c = floor(p - 0.5) + 0.5, f = p - c;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2, t0 = (c - 1.0) / grande, t3 = (c + 2.0) / grande, t12 = (c + w2 / w12) / grande;
    vec4 r = vec4(texture2D(tAvant, vec2(t12.x, t0.y)).rgb, 1.0) * (w12.x * w0.y)
      + vec4(texture2D(tAvant, vec2(t0.x, t12.y)).rgb, 1.0) * (w0.x * w12.y)
      + vec4(texture2D(tAvant, t12).rgb, 1.0) * (w12.x * w12.y)
      + vec4(texture2D(tAvant, vec2(t3.x, t12.y)).rgb, 1.0) * (w3.x * w12.y)
      + vec4(texture2D(tAvant, vec2(t12.x, t3.y)).rgb, 1.0) * (w12.x * w3.y);
    return max(r.rgb / r.a, 0.0);
  }
  void main() {
    vec2 p = vUv * petite + decal;             // où ce point est tombé dans la petite image tremblée
    ivec2 b = ivec2(floor(p)), fin = ivec2(petite) - 1;
    vec3 som = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), mn = vec3(9.0), mx = vec3(-9.0); float poids = 0.0, z = 1e9;
    vec2 ech = grande / petite;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      ivec2 q = clamp(b + ivec2(i, j), ivec2(0), fin);
      vec3 c = texelFetch(tDiffuse, q, 0).rgb, y = ycc(c);
      vec2 o = (vec2(b + ivec2(i, j)) + 0.5 - p) * ech; // distance en pixels de la GRANDE image
      float g = exp(-etroit * dot(o, o));
      som += c * g; poids += g; m1 += y; m2 += y * y; mn = min(mn, y); mx = max(mx, y);
      z = min(z, prof(b + ivec2(i, j)));
    }
    // la profondeur d'un plan varie en ligne droite à l'écran : on l'interpole au point exact (un sol
    // rasant relu d'après le pixel voisin devenait flou dès qu'on avançait) ; à un bord, la plus proche
    vec2 h0 = p - 0.5, hf = fract(h0); ivec2 hb = ivec2(floor(h0));
    float zi = loin(mix(mix(prof(hb), prof(hb + ivec2(1, 0)), hf.x), mix(prof(hb + ivec2(0, 1)), prof(hb + 1), hf.x), hf.y));
    z = loin(z); if (zi < z * 1.25 + 0.05) z = zi;
    // d'où vient ce point : même place à l'écran si on le porte, sinon d'après sa distance
    vec2 e = vUv * 2.0 - 1.0; vec2 av = vUv; float attendu = z;
    if (z > 1.4) {
      vec3 P = vers * (vec3(e * tan0, -1.0) * min(z, 2e4)) + bouge;
      attendu = -P.z; av = attendu > 0.05 ? 0.5 + 0.5 * P.xy / (attendu * tan1) : vec2(-1.0);
    }
    float neuf = coupe;
    if (any(lessThan(av, vec2(0.0))) || any(greaterThan(av, vec2(1.0)))) neuf = 1.0;
    // ce point était caché par quelque chose de plus proche : rien à relire
    if (neuf < 0.5 && texture2D(tAvant, av).a < attendu * 0.86 - 0.1) neuf = 1.0;
    vec3 col;
    if (neuf > 0.5) col = agReconstruire(tDiffuse, petite, p);
    else {
      // bornes : les couleurs présentes autour, resserrées sur leur dispersion
      vec3 mu = m1 / 9.0, ec = sqrt(max(m2 / 9.0 - mu * mu, 0.0));
      vec3 lo = max(mn, mu - large * ec), hi = min(mx, mu + large * ec), h = ycc(avant(av));
      vec3 borne = clamp(h, lo, hi); float ecart = length(h - borne);
      float vit = length((av - vUv) * grande);
      // plus un vrai pixel est tombé près, plus on l'écoute ; davantage aussi si la mémoire se trompait
      float k = clamp(poids, 0.0, 1.0) * mix(0.1, 0.16, clamp(vit / 24.0, 0.0, 1.0)) + 0.25 * clamp(ecart * 6.0, 0.0, 1.0) * clamp(poids, 0.15, 1.0);
      col = mix(rvb(borne), som / max(poids, 1e-4), clamp(k, 0.015, 0.6));
    }
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), min(z, 6e4));
  }`;

const _v = new THREE.Matrix4(), _q = new THREE.Vector3();
export class MemoirePass extends Pass {
  constructor(camera) {
    super();
    this.needsSwap = false; this.enabled = false; this.camera = camera; this.w = this.h = 0; this.i = 0; this.coupe = true; this.profondeur = null;
    this.tampons = []; this.avant = { p: new THREE.Vector3(), q: new THREE.Quaternion(), tan: new THREE.Vector2() };
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, tAvant: { value: null }, petite: { value: new THREE.Vector2() }, grande: { value: new THREE.Vector2() }, decal: { value: new THREE.Vector2() }, tan0: { value: new THREE.Vector2() }, tan1: { value: new THREE.Vector2() }, plans: { value: new THREE.Vector2() }, vers: { value: new THREE.Matrix3() }, bouge: { value: new THREE.Vector3() }, coupe: { value: 1 }, etroit: { value: 1.1 }, large: { value: 1.35 } },
      vertexShader: VERT, fragmentShader: MEMOIRE, depthTest: false, depthWrite: false,
    }));
  }
  get cible() { return this.tampons[0]; }
  regler(w, h) {
    this.enabled = !!w; this.coupe = true;
    if (w === this.w && h === this.h) return;
    for (const t of this.tampons) t.dispose(); this.tampons = []; this.w = w || 0; this.h = h || 0;
    if (w) for (let k = 0; k < 2; k++) this.tampons.push(new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type: THREE.HalfFloatType }));
  }
  setSize() {}
  /** autour du rendu de la scène : la caméra tremble, puis se repose */
  trembler(w, h) { if (!this.enabled) return; const [x, y] = gigue(this.i++), e = this.camera.projectionMatrix.elements; this.quad.material.uniforms.decal.value.set(x, y); this.pose = [e[8], e[9]]; e[8] -= (2 * x) / w; e[9] -= (2 * y) / h; }
  reposer() { if (!this.pose) return; const e = this.camera.projectionMatrix.elements; [e[8], e[9]] = this.pose; this.pose = null; }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.quad.material.uniforms, c = this.camera, A = this.avant, e = c.projectionMatrix.elements;
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); c.matrixWorld.decompose(p, q, s);
    const tx = 1 / e[0], ty = 1 / e[5];
    // téléportation, coupure de caméra, coup de zoom : on oublie
    if (p.distanceTo(A.p) > 6 || q.angleTo(A.q) > 0.45 || Math.abs(ty / (A.tan.y || 1) - 1) > 0.2) this.coupe = true;
    u.tan0.value.set(tx, ty); u.tan1.value.copy(this.coupe ? u.tan0.value : A.tan); u.plans.value.set(c.near, c.far);
    const qi = A.q.clone().invert(); u.vers.value.setFromMatrix4(_v.makeRotationFromQuaternion(qi.clone().multiply(q))); u.bouge.value.copy(_q.copy(p).sub(A.p).applyQuaternion(qi));
    u.coupe.value = this.coupe ? 1 : 0; this.coupe = false; A.p.copy(p); A.q.copy(q); A.tan.set(tx, ty);
    this.tampons.reverse(); // [0] = celle qu'on écrit, [1] = celle d'avant
    u.tAvant.value = this.tampons[1].texture; u.tDiffuse.value = readBuffer.texture; u.tDepth.value = this.profondeur();
    u.petite.value.set(readBuffer.width, readBuffer.height); u.grande.value.set(this.w, this.h);
    renderer.setRenderTarget(this.tampons[0]); this.quad.render(renderer);
  }
  dispose() { for (const t of this.tampons) t.dispose(); this.quad.dispose(); }
}
