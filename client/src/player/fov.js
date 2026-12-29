// CHAMP DE VISION RÉGLABLE (menu ☰ → Réglages, menu Commandes N).
// Affiché comme dans CoD : degrés HORIZONTAUX rapportés à un écran 4:3
// (même chiffre quel que soit l'écran), de 60 à 120. three.js veut le champ
// VERTICAL : 120 « CoD » = 104,8° vertical ; la valeur d'origine (75° PC,
// 82° tactile) = 91 / 98.
//
// L'ARME ET LES BRAS (enfants de la caméra) gardent la taille et la place
// qu'ils ont au champ d'origine : juste avant leur dessin, leur matrice monde
// est écrasée en x et y dans le repère de la caméra par k = tan(champ / 2) /
// tan(champ d'origine / 2), la profondeur ne bouge pas — la projection écran
// de chaque sommet est celle du champ d'origine (c'est le « champ de l'arme »
// séparé des FPS). Visée, recul, mires : inchangés (le centre reste le
// centre). Matrice rendue telle quelle après le dessin (rayons, bouche du
// canon, traceurs : rien d'autre ne la voit).
import * as THREE from 'three';

const KEY = 'lyon_fov';
export const FOV_MIN = 60, FOV_MAX = 120;
const D = Math.PI / 180;
const toV = (h) => (2 * Math.atan(Math.tan((h * D) / 2) / (4 / 3))) / D;
const toH = (v) => (2 * Math.atan(Math.tan((v * D) / 2) * (4 / 3))) / D;

// CHAMP À BORD (27/12/2026, Polo : « pousser la fov jusqu'à 170 dans le cockpit ») : réglage à part, avions et voitures vus de
// l'intérieur. Au-delà de ~150 le milieu de l'image devient minuscule (projection plate) : c'est voulu, à chacun son goût.
export const FOV_BORD_MAX = 170; const KEY_BORD = 'lyon_fov_bord'; let bordH = null, reel = false;
let refV = 75, userH = null, cam = null;
let canApply = () => true;

export function initFov(camera, ref, { applicable } = {}) {
  cam = camera; refV = ref;
  if (applicable) canApply = applicable;
  let s = NaN;
  try { s = Number(localStorage.getItem(KEY)); } catch { /* stockage indisponible */ }
  // ?fov=N impose une valeur sans l'enregistrer (bancs d'essai)
  const q = Number(new URLSearchParams(location.search).get('fov'));
  if (q >= FOV_MIN && q <= FOV_MAX) s = q;
  userH = s >= FOV_MIN && s <= FOV_MAX ? s : null;
  let b = NaN; try { b = Number(localStorage.getItem(KEY_BORD)); } catch { /* */ } const qb = Number(new URLSearchParams(location.search).get('fovbord')); if (qb) b = qb; bordH = b >= FOV_MIN && b <= FOV_BORD_MAX ? b : null;
  camera.fov = baseFov();
  camera.updateProjectionMatrix();
}

/** champ VERTICAL à bord ; null = pas réglé (celui d'à pied) */
export const bordFov = () => (bordH != null ? toV(bordH) : null);
export const fovBordH = () => Math.round(bordH ?? fovH());
export function setFovBordH(h) { bordH = Math.max(FOV_MIN, Math.min(FOV_BORD_MAX, Math.round(h))); try { localStorage.setItem(KEY_BORD, String(bordH)); } catch { /* */ } return bordH; }

/** Champ VERTICAL de base (réglage du joueur, sinon celui d'origine). */
export function baseFov() { return userH != null ? toV(userH) : refV; }
/** Valeur affichée (horizontale 4:3), arrondie. */
export function fovH() { return Math.round(userH ?? toH(refV)); }
export function fovDefaultH() { return Math.round(toH(refV)); }

export function setFovH(h) {
  h = Math.max(FOV_MIN, Math.min(FOV_MAX, Math.round(h)));
  // revenir pile sur la valeur d'origine = plus de réglage
  userH = h === fovDefaultH() ? null : h;
  try { userH == null ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, String(h)); } catch { /* */ }
  if (cam && canApply()) { cam.fov = baseFov(); cam.updateProjectionMatrix(); }
  return h;
}

// --- Champ de l'arme -------------------------------------------------------
const _S = new THREE.Matrix4(), _M = new THREE.Matrix4();
const saved = new WeakMap();
let k = 1, loupe = 1; // loupe : tout ce qui touche l'œil est dessiné N fois plus grand et plus loin (même image, plan proche reculé d'autant)
const _L = new THREE.Matrix4();

function hook(o) {
  o.userData.vmFov = true;
  const before = o.onBeforeRender, after = o.onAfterRender;
  o.onBeforeRender = function (r, s, c, g, m, gr) {
    before.call(this, r, s, c, g, m, gr);
    if (c !== cam || (k === 1 && loupe === 1) || ((this.userData.noVmFov || this.userData.vmLoupe) && loupe === 1)) return;
    let keep = saved.get(this);
    if (!keep) saved.set(this, (keep = new THREE.Matrix4()));
    keep.copy(this.matrixWorld);
    _M.copy(c.matrixWorld).multiply(this.userData.vmLoupe || this.userData.noVmFov ? _L : _S).multiply(c.matrixWorldInverse);
    this.matrixWorld.premultiply(_M);
    this.userData.vmFovOn = true;
  };
  o.onAfterRender = function (r, s, c, g, m, gr) {
    if (this.userData.vmFovOn) { this.matrixWorld.copy(saved.get(this)); this.userData.vmFovOn = false; }
    after.call(this, r, s, c, g, m, gr);
  };
}

// Ni l'arme ni les bras ne se couvrent de neige (render/atmosphere.js) : le matériau est
// marqué la première fois qu'on le voit sous la caméra, avant son premier dessin
const vus = new WeakSet();
function sansNeige(o) {
  for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
    if (!m || vus.has(m)) continue;
    vus.add(m);
    if (!(m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial) || m.defines?.NO_SNOW != null) continue;
    m.defines = { ...(m.defines ?? {}), NO_SNOW: '' };
    m.needsUpdate = true;
  }
}

/** À appeler à chaque image avant le rendu : pose les crochets sur ce que
 *  porte la caméra (armes changées, objets ajoutés) et calcule k. */
export function updateViewmodelFov() {
  if (!cam) return;
  k = reel || Math.abs(cam.fov - refV) < 0.01 ? 1
    : Math.tan((cam.fov * D) / 2) / Math.tan((refV * D) / 2);
  for (const c of cam.children) c.traverse((o) => { if (o.material) sansNeige(o); });
  if (k === 1 && loupe === 1) return;
  _S.makeScale(k * loupe, k * loupe, loupe); _L.makeScale(loupe, loupe, loupe);
  for (const c of cam.children) c.traverse((o) => {
    if (!o.userData.vmFov && (o.isMesh || o.isPoints || o.isLine || o.isSprite) && (!o.isSkinnedMesh || o.userData.vmPeau)) hook(o); // (vmPeau : les bras de la vue subjective, mains.js)
    if (loupe !== 1) o.frustumCulled = false; // (à 40 cm de l'œil, devant un plan proche à 1 m : le tri effaçait les mains du pilote)
  });
}

/** loupe du moment (precipitations.js : la neige doit passer derrière l'habitacle agrandi) */
export const loupeDe = () => loupe;

/** En vol à bord : le plan proche recule à 1 m pour que des montagnes à 100 km ne papillotent plus ; l'habitacle, à 30 cm
 *  de l'œil, est agrandi `n` fois autour de l'œil le temps du dessin — projeté, c'est exactement la même image. */
export function setLoupe(n, groupe, aBord = false) {
  reel = aBord; loupe = n; // (à bord d'un avion, les mains gardent l'échelle des commandes qu'elles tiennent)
  if (n === 1 || !groupe) return;
  groupe.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !o.userData.vmFov) { o.userData.vmLoupe = true; hook(o); } });
}

/** Facteur d'écrasement en x, y des objets portés par la caméra (1 au champ d'origine) :
 *  pour poser une main de la vue subjective sur un objet du MONDE (guidon), viser (x / k, y / k, z). */
export const viewmodelK = () => (reel ? 1 : k);
