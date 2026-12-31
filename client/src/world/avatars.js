import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { garder, reessayer } from '../render/reessai.js';
import { passe } from '../render/freeze.js';
import * as THREE from 'three';
import { osProches } from '../render/ossature.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { detail } from '../render/detail.js';
import { emoteDe } from '../../../shared/emotes.js';

// AVATARS RÉALISTES (Microsoft Rocketbox, licence MIT — voir
// client/public/avatars/LICENSE-rocketbox.md) : passants et PNJ causeurs.
// Fichiers GLB préparés hors ligne (maillage soudé, textures 512 px) ; les
// animations (repos, marche sur place, conversation) sont dans UN fichier
// par silhouette (anim_f / anim_m), partagé : même squelette Bip01 pour tous.
// Chargés en tâche de fond après le démarrage ; tant qu'ils ne sont pas là
// (ou au palier Bas), les humains sculptés (human.js) restent en place.

export const CROWD = {
  // female_adult_06 (femme voilée) retirée à la demande de Polo (17/12/2026) :
  // la 6e place reprend female_adult_03 (les appelants indexent sur 6 noms)
  f: ['female_adult_01', 'female_adult_02', 'female_adult_03', 'female_adult_04', 'female_adult_05', 'female_adult_03'],
  m: ['male_adult_01', 'male_adult_08', 'male_adult_03', 'male_adult_04', 'male_adult_05', 'male_adult_06'],
};
// Passants en plus (21/12/2026) : mêmes fichiers Rocketbox, préparés pareil.
// (female_adult_10, voilée comme la 06, laissée de côté : même demande de Polo.)
export const CROWD_PLUS = {
  f: ['female_adult_07', 'female_adult_08', 'female_adult_09', 'female_adult_11', 'female_adult_12'],
  m: ['male_adult_02', 'male_adult_07', 'male_adult_09', 'male_adult_10', 'male_adult_11', 'male_adult_12'],
};
const isFem = (name) => /female/.test(name);
// Hors palier Élevé, on s'en tient à 3 femmes + 3 hommes (+ Lucie et
// Kévin) : un autre nom est ramené au plus proche de ce jeu (même sexe)
const LIGHT = new Set([...CROWD.f.slice(0, 4), ...CROWD.m.slice(0, 4), 'business_female_01', 'male_adult_10', 'military_male_02', 'female_adult_12', 'male_adult_11', 'male_adult_05', 'pilote_azur', 'pilote_rouge', 'soldat']); // (05 : Monsieur Gaspard)
/** un PNJ à nom garde son visage à tous les paliers (hors Bas) */
export const garderVisage = (name) => { LIGHT.add(name); return name; };
function pickName(name) {
  if (detail.level === 'eleve' || LIGHT.has(name)) return name;
  if (/military/.test(name)) return 'military_male_02';
  const list = (isFem(name) ? CROWD.f : CROWD.m).slice(0, 4);
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

// Distribution des avatars des JOUEURS et des bots : des militaires en
// treillis (Rocketbox « Professions »). Le même pseudo donne toujours le
// même personnage, chez tout le monde — y compris pour soi (corps à la 1re
// personne, killcam). Hors palier Élevé, pickName ramène les autres au modèle
// le plus léger (military_male_02 : 8 000 triangles, 2 textures) ; le soldat de
// Polo (13 000 triangles, 1 texture) reste lui-même.
const PLAYER_CAST = ['military_male_02', 'soldat', 'military_female_01', 'military_male_01']; // (soldat : modèle de Polo, il a déjà ses gants)
export function avatarFor(pseudo) {
  let h = 0;
  for (const ch of String(pseudo)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  // les ZOMBIES de l'arène (« 🧟 Nom ») : des passants en civil, pas des soldats
  if (String(pseudo).startsWith('🧟')) {
    const civ = [...CROWD.m.slice(0, 4), ...CROWD.f.slice(0, 3)];
    return civ[h % civ.length];
  }
  return PLAYER_CAST[h % PLAYER_CAST.length];
}

let loaderP = null;
const getLoader = () => (loaderP ??= Promise.resolve(new GLTFLoader())); // (dans le paquet principal : un morceau de code à part pouvait manquer pendant une mise à jour)
const lire = (url) => reessayer(() => getLoader().then((l) => l.loadAsync(url)));
const models = new Map(); // nom → Promise<{ scene }>
const anims = new Map(); // 'f' | 'm' → Promise<AnimationClip[]>

// Hors palier Élevé : textures ramenées de 512 à 256 px (4 fois moins de
// mémoire vidéo par personnage, invisible à l'échelle d'un passant)
const halved = new Map();
function halfTexture(tex) {
  const img = tex?.image;
  const T = (img?.width ?? 0) >= 1024 ? 512 : 256; // (pilotes de course : une seule grande image)
  if (!img || (img.width ?? 0) <= T) return tex ?? null;
  if (halved.has(tex)) return halved.get(tex);
  const c = document.createElement('canvas');
  c.width = c.height = T;
  c.getContext('2d').drawImage(img, 0, 0, T, T);
  const t = new THREE.CanvasTexture(c);
  t.flipY = tex.flipY;
  t.colorSpace = tex.colorSpace;
  t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
  halved.set(tex, t);
  return t;
}

// Suivi pour le diagnostic (touche le texte en haut à gauche) et les ombres
// de contact : tous les groupes d'avatars vivants, et combien ont été
// animés depuis la dernière lecture.
export const avatarStats = { groups: [], models: [], animated: 0, drawn: 0 };

// TRI DES AVATARS HORS CHAMP. Leurs maillages ne sont pas triés par three.js
// (frustumCulled = false : la boîte englobante d'un maillage à peau ne suit
// pas l'animation) — sans ce tri, CHAQUE avatar de la ville était envoyé au
// GPU à chaque image, même dans le dos du joueur ou à des kilomètres (les
// bots de l'arène vus depuis la ville, et inversement). On masque donc le
// MODÈLE (jamais le groupe, que le code du monde pilote) dès qu'il sort du
// champ de la caméra ou dépasse `maxDist`. À appeler une fois par image.
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sp = new THREE.Sphere();
export function cullAvatars(camera, maxDist = 130, radius = 1.6) {
  _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _fr.setFromProjectionMatrix(_pm);
  const cp = camera.position, max2 = maxDist * maxDist;
  let drawn = 0;
  const list = avatarStats.models;
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i];
    if (!m.parent) { list.splice(i, 1); continue; }
    // (le pilote dans son avion, à la première personne : l'appareil vient de bouger, sa place d'il y a une image est à dix mètres)
    if (m.parent.userData.aBord) { m.visible = true; m.parent.updateWorldMatrix(true, false); m.parent.updateMatrixWorld(true); drawn++; continue; }
    const e = m.matrixWorld.elements;
    const dx = e[12] - cp.x, dy = e[13] - cp.y, dz = e[14] - cp.z;
    let on = dx * dx + dy * dy + dz * dz < max2 && !m.parent.userData.crowd && !m.parent.userData.cache; // (horde instanciée ; conducteur d'une voiture fermée)
    if (on) {
      _sp.center.set(e[12], e[13] + 0.95, e[14]);
      _sp.radius = radius;
      on = _fr.intersectsSphere(_sp);
    }
    if (m.visible !== on) m.visible = on;
    if (on && m.userData.enRetard) m.updateMatrixWorld(true);
    if (on) drawn++;
  }
  avatarStats.drawn = drawn;
}
let viewer = null; // () => position du joueur (LOD d'animation)
export function setAvatarViewer(fn) { viewer = fn; }

// GANTS DES JOUEURS (18/12/2026, bras unifiés : « les mêmes mains ») : à la
// première personne les mains sont gantées de noir (arms.js) ; chez les
// autres et en vue de dos, l'avatar militaire avait les mains nues. On peint
// donc le gant DANS LA TEXTURE du modèle : tous les triangles portés par les
// os de la main et des doigts sont remplis de la couleur du gant (un peu
// transparente : le modelé peint des doigts reste), une fois au chargement.
const GANT = 'rgba(56, 59, 65, 0.93)';
const gantes = new Map(); // texture d'origine → copie peinte
function ganter(scene, os = /Hand|Finger/i, teinte = GANT) {
  scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const g = o.geometry, uv = g.attributes.uv, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    if (!uv || !si || !sw) return;
    const main = o.skeleton.bones.map((b) => os.test(b.name));
    if (!main.some(Boolean)) return;
    const poids = new Float32Array(uv.count);
    for (let i = 0; i < uv.count; i++) {
      let w = 0;
      for (let c = 0; c < 4; c++) if (main[si.getComponent(i, c)]) w += sw.getComponent(i, c);
      poids[i] = w;
    }
    const mats = [].concat(o.material), idx = g.index?.array;
    const n = idx ? idx.length : uv.count;
    const groupes = g.groups.length ? g.groups : [{ start: 0, count: n, materialIndex: 0 }];
    for (const gr of groupes) {
      const mat = mats[gr.materialIndex ?? 0];
      const tex = mat?.map, img = tex?.image;
      if (!img?.width) continue;
      let x = null, W = img.width, H = img.height;
      for (let t = gr.start; t + 2 < Math.min(n, gr.start + gr.count); t += 3) {
        const a = idx ? idx[t] : t, b = idx ? idx[t + 1] : t + 1, c = idx ? idx[t + 2] : t + 2;
        if (poids[a] < 0.5 || poids[b] < 0.5 || poids[c] < 0.5) continue;
        if (!x) {
          // toile à peindre : celle de la texture réduite, sinon une copie
          let cible = gantes.get(tex);
          if (!cible) {
            if (img.getContext) cible = tex;
            else {
              const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
              cv.getContext('2d').drawImage(img, 0, 0);
              cible = new THREE.CanvasTexture(cv);
              cible.flipY = tex.flipY; cible.colorSpace = tex.colorSpace; cible.wrapS = tex.wrapS; cible.wrapT = tex.wrapT;
              cible.channel = tex.channel;
            }
            gantes.set(tex, cible);
          }
          if (cible !== tex) mat.map = cible;
          x = cible.image.getContext('2d');
          x.fillStyle = teinte; x.strokeStyle = teinte; x.lineWidth = 2; x.lineJoin = 'round';
          cible.needsUpdate = true;
        }
        const fy = tex.flipY, Y = (v) => (fy ? 1 - v : v) * H;
        x.beginPath();
        x.moveTo(uv.getX(a) * W, Y(uv.getY(a))); x.lineTo(uv.getX(b) * W, Y(uv.getY(b))); x.lineTo(uv.getX(c) * W, Y(uv.getY(c)));
        x.closePath(); x.fill(); x.stroke();
      }
    }
  });
}

function loadModel(name) {
  garder(models, name, () => lire(`/avatars/${name}.glb`).then((g) => {
      // Matériaux plus légers hors palier Élevé (Lambert, comme le décor)
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        // Ombre portée au palier Élevé seulement : dans la carte d'ombre,
        // chaque avatar se redessine (3 à 5 draw calls + sa peau recalculée).
        // Ailleurs, une ombre de contact ronde le pose au sol (render/blobs.js).
        o.castShadow = detail.high;
        o.receiveShadow = false;
        o.frustumCulled = false; // volume fixe posé sur le groupe (voir plus bas)
        if (!detail.high) {
          o.material = [].concat(o.material).map((m) => new THREE.MeshLambertMaterial({
            name: m.name, map: halfTexture(m.map), alphaTest: m.alphaTest, side: m.side,
          }));
          if (o.material.length === 1) o.material = o.material[0];
        }
      });
      if (PLAYER_CAST.includes(name) && name !== 'soldat') { try { ganter(g.scene); } catch { /* mains nues : sans gravité */ } }
      return g;
    }));
  return models.get(name);
}

function loadAnims(sex) {
  return garder(anims, sex, () => lire(`/avatars/anim_${sex}.glb`).then((g) => g.animations));
}

// VIE DES RUES (21/12/2026) : clips en plus (téléphone, SMS, écoute, rire,
// regard alentour, attente, flânerie, photo, salut — tools/rocketbox,
// `VIE_<Nom>`), dans un fichier à part par silhouette, chargé seulement quand
// un passant en demande un (`group.userData.clip`). Joueurs et bots ne le
// chargent jamais.
const vie = new Map(), viePret = {};
function loadVie(sex) {
  if (!vie.has(sex)) {
    vie.set(sex, lire(`/avatars/vie_${sex}.glb`).then((g) => {
      const m = {};
      for (const c of g.animations) m[c.name] = c;
      viePret[sex] = m;
      return m;
    }).catch((err) => { console.warn('Clips de la vie des rues indisponibles :', err?.message ?? err); viePret[sex] = {}; return {}; }));
  }
  return vie.get(sex);
}
// EMOTES (shared/emotes.js) : fichier à part lui aussi, chargé quand quelqu'un en fait
// une (560 Ko, tools/rocketbox/emotes.mjs)
const emo = new Map(), emoPret = {};
function loadEmo(sex) {
  if (!emo.has(sex)) {
    emo.set(sex, lire(`/avatars/emo_${sex}.glb`).then((g) => {
      emoPret[sex] = Object.fromEntries(g.animations.map((c) => [c.name, c]));
    }).catch((err) => { console.warn('Emotes indisponibles :', err?.message ?? err); emoPret[sex] = {}; }));
  }
  return emo.get(sex);
}
export const VIE_CLIPS = ['talk2', 'listen', 'listen2', 'laugh', 'phone', 'sms', 'look', 'wait', 'stroll', 'photo', 'wave'];

// Précharge : ces avatars (et leurs animations) arrivent l'un après l'autre
export async function preloadAvatars(names) {
  const ok = [];
  for (const n of names) {
    try {
      await Promise.all([loadModel(n), loadAnims(isFem(n) ? 'f' : 'm')]);
      ok.push(n);
    } catch (err) {
      console.warn('Avatar indisponible :', n, err?.message ?? err);
    }
  }
  return ok;
}

// Instance prête à poser : même interface que buildHuman() pour ce que les
// passants et les PNJ utilisent (group, hitMeshes, animate, clearTint,
// shirtMat pour le flash de dégâts) + talk(on) pour gesticuler.
// { seated: true } : assis à une table (clip `sit`, terrasses).
// { exact: true } : CE modèle, même hors palier Élevé (une tenue choisie, un vendeur)
export async function buildAvatar(name0, { seated = false, exact = false } = {}) {
  const name = exact ? name0 : pickName(name0);
  const [gltf, clips] = await Promise.all([loadModel(name), loadAnims(isFem(name) ? 'f' : 'm')]);
  const model = cloneSkinned(gltf.scene);
  // les modèles regardent +z ; convention du jeu : regard vers -z au repos
  model.rotation.y = Math.PI;
  let group = new THREE.Group();
  let adopte = false; // upgradeInPlace : les pièces vivent dans le groupe de l'humain d'origine
  group.add(model);
  const meshes = [];
  // matériaux propres à l'instance (le flash rouge ne doit teinter qu'elle) ;
  // textures et géométries restent partagées
  const tintable = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    tintable.push(...[].concat(o.material));
    meshes.push(o);
  });
  // FLASH DE TOUCHE (blanc, bref) et LISERÉ de silhouette (ennemis de
  // l'arène, néon rouge dans la brume) : termes émissifs ajoutés au shader
  // de l'instance, pilotés par uniforms — aucune recompilation en jeu
  const fxHit = { value: 0 }, fxRim = { value: new THREE.Color(0, 0, 0) };
  for (const m of tintable) {
    m.defines = { ...(m.defines ?? {}), NO_SNOW: '' }; // pas de neige sur les épaules (atmosphere.js)
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m);
    m.onBeforeCompile = (sh, r) => {
      prev?.call(m, sh, r);
      sh.uniforms.uHitFx = fxHit;
      sh.uniforms.uRimFx = fxRim;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uHitFx;\nuniform vec3 uRimFx;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          {
            float fxr = clamp(1.0 - abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
            // LISERÉ LISIBLE DE LOIN (ticket #16) : au-delà de ~12 m le
            // personnage ne fait plus que quelques pixels de large et le
            // liseré en fxr³ tombait sous le pixel ; il s'élargit avec la
            // distance (fxr^3 → fxr^1,6) et compense la brume exponentielle
            // de l'arène (sinon un adversaire à 40 m se fondait dans la brume
            // et le halo des néons). Plafonné à ×1,8, jamais un aplat.
            float fxd = length(vViewPosition);
            float fxw = 3.0 - 1.4 * smoothstep(12.0, 45.0, fxd);
            float fxk = 1.0;
            #if defined(USE_FOG) && defined(FOG_EXP2)
              float fxdd = clamp(fogDensity * fxd, 0.0, 6.0);
              fxk = 1.0 / max(0.55, exp(-fxdd * fxdd * mix(1.0, fxdd, fogShape.x)));
            #endif
            totalEmissiveRadiance += vec3(uHitFx) + uRimFx * (pow(fxr, fxw) * fxk);
          }`);
    };
    m.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|avfx`;
  }
  const mixer = new THREE.AnimationMixer(model);
  const sexe = isFem(name) ? 'f' : 'm';
  const act = {};
  for (const c of clips) act[c.name] = mixer.clipAction(c);
  const rest = (seated && act.sit) || act.idle;
  rest?.play();
  let cur = rest, talking = false;
  // décale chaque instance dans ses boucles (pas de foule synchronisée)
  mixer.setTime(Math.random() * 5);
  // VOLUMES DE TIR FIXES, pris debout au repos et élargis de 0,5 m (bras
  // tendus, course, accroupi). three.js les calculait au PREMIER tir reçu,
  // dans la pose du moment, puis ne les refaisait jamais : un corps visé
  // pour la première fois pendant sa chute (ragdoll : squelette décalé du
  // groupe) gardait une boîte à côté de lui, et les balles le traversaient
  // ensuite à chaque vie — la moitié des zombies recyclés de l'arène.
  group.updateMatrixWorld(true);
  for (const m of meshes) {
    if (!m.isSkinnedMesh) continue;
    m.computeBoundingBox();
    const k = 0.5 / Math.max(1e-6, m.matrixWorld.getMaxScaleOnAxis());
    m.boundingBox.expandByScalar(k);
    m.boundingSphere = m.boundingBox.getBoundingSphere(new THREE.Sphere());
    osProches(m); // (au-dessus des Alpes, les vêtements tremblaient)
  }
  const to = (a, fade = 0.35) => {
    if (!a || a === cur) return;
    a.reset().play();
    if (cur) a.crossFadeFrom(cur, fade, true);
    cur = a;
  };
  let prop = null;
  let last = performance.now(), skip = 0, acc = 0;
  // Marche : la vitesse de lecture suit la vitesse au sol (la marche
  // Rocketbox fait ~1,35 m/s). speed > 0.3 → marche, sinon repos/causette.
  // `speed` arrive au format de human.js (m/s × 2,6) : on le ramène.
  // EMOTE en cours : `group.userData.emote` = code réseau `em` (0 = aucune)
  let emVu = 0, em = null, emT0 = 0, emLast = 0;
  function suivreEmote(now) {
    const v = group.userData.emote | 0;
    if (v !== emVu) {
      emVu = v;
      const avant = em;
      em = emoteDe(v); emT0 = now;
      if (avant?.pose && avant !== em) relacherEmote();
      if (em?.clip) {
        if (emoPret[sexe]) act['e:' + em.clip]?.reset(); else loadEmo(sexe);
      }
    }
    if (em?.clip && emoPret[sexe] && !act['e:' + em.clip]) {
      const c = emoPret[sexe][em.clip];
      if (c) act['e:' + em.clip] = mixer.clipAction(c);
    }
  }
  function animate(_phase, speed) {
    if (rag.on) return; // mort : le squelette appartient au ragdoll
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const v = speed / 2.6;
    suivreEmote(now);
    // clip demandé par le passant (vie des rues) : chargé à la demande
    const want = group.userData.clip;
    if (want && !act[want]) {
      const m = viePret[sexe];
      if (!m) loadVie(sexe);
      else if (m[want]) {
        act[want] = mixer.clipAction(m[want]);
        // clips coupés à quelques secondes : aller-retour, pas de saut au rebouclage
        if (want !== 'stroll') act[want].setLoop(THREE.LoopPingPong, Infinity);
      }
    }
    if (seated) { /* reste assis */ } else if (group.userData.sit && act.sit) {
      to(act.sit, 0.3); // joueur distant assis dans son pédalo (equipement.js)
    } else if (em?.clip && act['e:' + em.clip]) {
      to(act['e:' + em.clip], 0.2);
    } else if (em) {
      to(act.idle, 0.2); // geste os par os (poserEmote), ou capture encore en chargement
    } else if (group.userData.posture) {
      to(act.idle, 0.2); // jambes et buste posés os par os (tenirPosture)
    } else if (group.userData.crouch && act.crouch) {
      // accroupi (capture de mouvement : le bassin descend vraiment)
      to(act.crouch, 0.18);
    } else if (v > 2.7 && act.run) {
      // course (≈ 3,8 m/s à vitesse de lecture 1) : la foulée suit la vitesse
      to(act.run, 0.18);
      act.run.timeScale = Math.max(0.8, Math.min(1.7, v / 3.8));
    } else if (v > 0.3) {
      if (want === 'stroll' && act.stroll) {
        // flânerie (≈ 0,9 m/s à vitesse de lecture 1)
        to(act.stroll, 0.3);
        act.stroll.timeScale = Math.max(0.7, Math.min(1.5, v / 0.9));
      } else {
        to(act.walk, 0.25);
        // (zombie : foulée traînante, plus lente que la vitesse réelle)
        if (act.walk) act.walk.timeScale = Math.max(0.6, Math.min(2.0, v / 1.35)) * (zombie ? 0.72 : 1);
      }
    } else to((want && want !== 'stroll' && act[want]) || (talking ? act.talk : act.idle));
    // Loin du joueur, l'animation ralentit sa cadence : une image sur trois
    // au-delà de 30 m, une sur huit au-delà de 70 m (le temps écoulé est
    // rattrapé d'un coup : la démarche reste juste, seulement moins fluide)
    let every = !model.visible ? 8 : group.userData.far ? 3 : 1; // hors champ : au ralenti
    const vp = group.parent && viewer?.();
    if (vp) {
      const e = group.matrixWorld.elements;
      const d2 = (e[12] - vp.x) ** 2 + (e[14] - vp.z) ** 2;
      every = d2 > 4900 ? 8 : d2 > 900 ? 3 : every;
    }
    acc += dt;
    if ((skip = (skip + 1) % every) !== 0) return;
    avatarStats.animated++;
    mixer.update(acc);
    acc = 0;
    if (!adopte) group.position.y = group.userData.baseY ?? group.position.y;
    tenirPosture();
    tenirMains();
    if (em?.pose || emLast) poserEmote(now);
    group.userData.apres?.(); // visage animé (world/visage.js)
  }
  // MAINS SUR CE QU'ON TIENT, chez les AUTRES joueurs (guidon de motoneige :
  // equipement.js pose `group.userData.mains = { l, r }`, même format que
  // `ctx.selfPose.mains` — poignet [x, y, z] + sens des doigts + sens
  // auriculaire → index, repère du groupe). Après l'animation.
  let moi = null, tenait = false;
  // POSTURE (27/12/2026) : skis (en chaise), parapente (assis dans la sellette), chez soi et chez
  // les autres. `group.userData.posture` = { bas, recul : bassin descendu / reculé (m) ; dos, tete :
  // penchés vers l'avant (rad) ; pieds : { l, r } chevilles [x, y, z] ; genou : vers où plient les
  // genoux ; pointe : sens cheville → orteils }, tout dans le repère du groupe (−z devant).
  let bassin = null; // hauteur du bassin donnée par le clip : le mixeur ne réécrit pas une valeur qui n'a pas changé
  function tenirPosture() {
    const o = group.userData.posture, B = bone('Bip01');
    if (!B) return;
    if (bassin) { if (B.position.distanceToSquared(bassin.pose) < 1e-12) B.position.copy(bassin.avant); if (!o) bassin = null; }
    if (!o || rag.on) return;
    const os = (n) => bone(`Bip01_${n}`);
    const L = [os('L_Thigh'), os('L_Calf'), os('L_Foot')], R = [os('R_Thigh'), os('R_Calf'), os('R_Foot')], dos = os('Spine'), cou = os('Neck'), tete = os('Head');
    if (![...L, ...R, dos, cou, tete].every(Boolean)) return;
    group.updateMatrixWorld(true);
    group.getWorldQuaternion(_qg);
    const avant = B.position.clone();
    B.parent.worldToLocal(group.localToWorld(group.worldToLocal(B.getWorldPosition(_a)).add(_b.set(0, -(o.bas ?? 0), o.recul ?? 0))));
    B.position.copy(_a);
    bassin = { avant, pose: B.position.clone() };
    B.updateWorldMatrix(true, true);
    // (le bassin prend une part de l'inclinaison, le dos le reste : pas de cassure à la taille)
    for (const [b, k] of [[dos, 0.55], [os('Spine1'), 1]]) if (b) aimBone(b, cou, 0, Math.cos((o.dos ?? 0) * k), -Math.sin((o.dos ?? 0) * k));
    aimBone(cou, tete, 0, Math.cos(o.tete ?? 0), -Math.sin(o.tete ?? 0));
    const g = o.genou ?? [0, 0.15, -1], pt = o.pointe ?? [0, -0.5, -1];
    for (const [ch, p, s] of [[L, o.pieds.l, 'L'], [R, o.pieds.r, 'R']]) {
      reach(ch, p[0], p[1], p[2], g[0] * (s === 'L' ? -1 : 1), g[1], g[2]);
      const t = os(`${s}_Toe0`);
      if (t) aimBone(ch[2], t, pt[0], pt[1], pt[2]);
    }
  }
  function tenirMains() {
    const m = group.userData.mains;
    if (!moi || (!m && !tenait)) return;
    if (m) {
      group.updateMatrixWorld(true);
      for (const c of ['l', 'r']) {
        const q = m[c];
        if (!q) continue;
        moi.reachArm(c, q[0], q[1], q[2], m.coude);
        if (q.length >= 9) moi.orientHand(c, q[3], q[4], q[5], q[6], q[7], q[8]);
      }
    }
    if (m?.jambes) moi.ecarter(m.jambes);
    const pr = m?.ouvertes ? 0 : m?.prise ?? 1; // (`prise` : doigts à demi pliés, sur des cordes ou des touches)
    moi.gripHand('l', m?.l ? pr : 0); moi.gripHand('r', m?.r ? pr : 0);
    tenait = !!m;
  }
  // ARME EN MAIN (joueurs distants et bots, voir player/remotes.js) : après
  // l'animation, les deux bras sont ramenés en position de tir — chaque os
  // est tourné pour que son segment pointe dans la direction voulue (aucune
  // hypothèse sur le repère des os). L'arme se pose sur `armR`, un support
  // du groupe recalé sur la main droite, toujours pointé vers l'avant.
  const bone = (n) => model.getObjectByName(n);
  const arm = {
    r: [bone('Bip01_R_UpperArm'), bone('Bip01_R_Forearm'), bone('Bip01_R_Hand')],
    l: [bone('Bip01_L_UpperArm'), bone('Bip01_L_Forearm'), bone('Bip01_L_Hand')],
  };
  const canPose = [...arm.r, ...arm.l].every(Boolean);
  const armR = new THREE.Group();
  armR.position.set(0.16, 1.25, -0.3);
  group.add(armR);
  let armed = false, kick = 0, armKind = 'fusil', armGrips = null;
  const _s = new THREE.Vector3(), _e = new THREE.Vector3(), _h = new THREE.Vector3(), _t = new THREE.Vector3(), _p = new THREE.Vector3();
  const bands = [];
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
  const _Z = new THREE.Vector3(0, 0, 1);
  const _o0 = new THREE.Vector3(), _o1 = new THREE.Vector3(), _o2 = new THREE.Vector3(), _o3 = new THREE.Vector3(), _m0 = new THREE.Matrix4(), _m1 = new THREE.Matrix4();
  const _q = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qg = new THREE.Quaternion();
  function aimBone(b, child, x, y, z) {
    b.updateWorldMatrix(true, true);
    b.getWorldPosition(_a);
    child.getWorldPosition(_b);
    _b.sub(_a).normalize();
    _d.set(x, y, z).normalize().applyQuaternion(_qg); // direction voulue, repère du groupe → monde
    _q.setFromUnitVectors(_b, _d);
    b.getWorldQuaternion(_qw).premultiply(_q);
    b.parent.getWorldQuaternion(_qp).invert();
    b.quaternion.copy(_qp.multiply(_qw));
  }
  // RAGDOLL à la mort : 15 points (bassin, cou, tête, épaules, coudes, mains,
  // hanches, genoux, pieds) reliés par des tiges (intégration de Verlet,
  // gravité, sol, frottement). Le tronc est contreventé (il reste d'un bloc),
  // les membres pendent et se plient. Chaque image, le groupe est tourné et
  // déplacé pour que le tronc suive ses points, puis chaque os de membre est
  // pointé le long de sa tige (même principe que aimBone : aucune hypothèse
  // sur le repère des os). ~0,05 ms par corps, 2,6 s au plus.
  const RAG_BONES = ['Bip01_Pelvis', 'Bip01_Neck', 'Bip01_Head',
    'Bip01_L_UpperArm', 'Bip01_L_Forearm', 'Bip01_L_Hand', 'Bip01_R_UpperArm', 'Bip01_R_Forearm', 'Bip01_R_Hand',
    'Bip01_L_Thigh', 'Bip01_L_Calf', 'Bip01_L_Foot', 'Bip01_R_Thigh', 'Bip01_R_Calf', 'Bip01_R_Foot'].map(bone);
  const RAG_LINKS = [[0, 1], [1, 2], [1, 3], [1, 6], [3, 6], [0, 9], [0, 12], [9, 12], [3, 9], [6, 12], [3, 12], [6, 9],
    [3, 4], [4, 5], [6, 7], [7, 8], [9, 10], [10, 11], [12, 13], [13, 14]];
  const RAG_LIMBS = [[1, 2], [3, 4], [4, 5], [6, 7], [7, 8], [9, 10], [10, 11], [12, 13], [13, 14]]; // os → enfant
  const rag = {
    on: false, ok: RAG_BONES.every(Boolean), p: new Float32Array(45), q: new Float32Array(45), len: new Float32Array(RAG_LINKS.length),
    acc: 0, m0: new THREE.Matrix4(), q0: new THREE.Quaternion(),
  };
  const _rx = new THREE.Vector3(), _ry = new THREE.Vector3(), _rz = new THREE.Vector3(), _rm = new THREE.Matrix4(), _rq = new THREE.Quaternion();
  function torsoBasis(P, out) {
    _ry.set(P[3] - P[0], P[4] - P[1], P[5] - P[2]).normalize();          // bassin → cou
    _rx.set(P[18] - P[9], P[19] - P[10], P[20] - P[11]);                  // épaule G → épaule D
    _rx.addScaledVector(_ry, -_rx.dot(_ry)).normalize();
    _rz.crossVectors(_rx, _ry);
    return out.makeBasis(_rx, _ry, _rz);
  }
  function ragStart(dx, dz) {
    if (!rag.ok) return false;
    if (modelY != null) { model.position.y = modelY; modelY = null; assisK = 0; } // (mort assis par terre)
    if (em?.pose || flipOn) { relacherEmote(); flipOn = false; }
    group.updateWorldMatrix(true, true);
    const P = rag.p, Q = rag.q;
    RAG_BONES.forEach((b, i) => { b.getWorldPosition(_a); P[i * 3] = _a.x; P[i * 3 + 1] = _a.y; P[i * 3 + 2] = _a.z; });
    RAG_LINKS.forEach(([a, b], k) => { rag.len[k] = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]); });
    torsoBasis(P, rag.m0).invert();
    rag.q0.copy(group.quaternion);
    // élan : le haut du corps part dans le sens du tir, les genoux lâchent
    const l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, h = 1 / 60;
    for (let i = 0; i < 15; i++) {
      const k = i === 2 ? 3.4 : i === 1 || i === 3 || i === 6 ? 2.7 : i === 0 ? 1.3 : i === 10 || i === 13 ? -0.9 : 0.5;
      Q[i * 3] = P[i * 3] - (ux * k + (Math.random() - 0.5) * 0.7) * h;
      Q[i * 3 + 1] = P[i * 3 + 1] - (i < 9 ? 0.9 : 0) * h;
      Q[i * 3 + 2] = P[i * 3 + 2] - (uz * k + (Math.random() - 0.5) * 0.7) * h;
    }
    rag.acc = 0;
    rag.on = true;
    return true;
  }
  function ragSim(gy) {
    const P = rag.p, Q = rag.q, h = 1 / 60;
    for (let i = 0; i < 15; i++) {
      const o = i * 3;
      const vx = (P[o] - Q[o]) * 0.985, vy = (P[o + 1] - Q[o + 1]) * 0.985 - 15 * h * h, vz = (P[o + 2] - Q[o + 2]) * 0.985;
      Q[o] = P[o]; Q[o + 1] = P[o + 1]; Q[o + 2] = P[o + 2];
      P[o] += vx; P[o + 1] += vy; P[o + 2] += vz;
    }
    for (let it = 0; it < 7; it++) {
      for (let k = 0; k < RAG_LINKS.length; k++) {
        const a = RAG_LINKS[k][0] * 3, b = RAG_LINKS[k][1] * 3;
        const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-6, f = ((d - rag.len[k]) / d) * 0.5;
        P[a] += dx * f; P[a + 1] += dy * f; P[a + 2] += dz * f;
        P[b] -= dx * f; P[b + 1] -= dy * f; P[b + 2] -= dz * f;
      }
      for (let i = 0; i < 15; i++) {
        const o = i * 3, floor = gy + (i === 2 ? 0.11 : 0.07);
        if (P[o + 1] < floor) {
          P[o + 1] = floor;
          // frottement au sol : le corps ne glisse pas comme sur de la glace
          Q[o] += (P[o] - Q[o]) * 0.35; Q[o + 2] += (P[o + 2] - Q[o + 2]) * 0.35;
        }
      }
    }
  }
  function aimWorld(b, child, x, y, z) {
    b.updateWorldMatrix(true, true);
    b.getWorldPosition(_a);
    child.getWorldPosition(_b);
    _b.sub(_a).normalize();
    _d.set(x, y, z).normalize();
    _q.setFromUnitVectors(_b, _d);
    b.getWorldQuaternion(_qw).premultiply(_q);
    b.parent.getWorldQuaternion(_qp).invert();
    b.quaternion.copy(_qp.multiply(_qw));
  }
  function ragStep(dt, gy) {
    if (!rag.on) return;
    rag.acc = Math.min(0.25, rag.acc + dt); // jusqu'à 15 pas d'un coup : la chute ne ralentit pas à bas débit d'images
    while (rag.acc >= 1 / 60) { ragSim(gy); rag.acc -= 1 / 60; }
    const P = rag.p;
    // tronc : rotation du groupe = (repère actuel) × (repère au départ)⁻¹
    torsoBasis(P, _rm).multiply(rag.m0);
    group.quaternion.setFromRotationMatrix(_rm).multiply(rag.q0);
    group.updateWorldMatrix(true, true);
    RAG_BONES[0].getWorldPosition(_a);
    group.position.x += P[0] - _a.x; group.position.y += P[1] - _a.y; group.position.z += P[2] - _a.z;
    for (const [i, j] of RAG_LIMBS) {
      aimWorld(RAG_BONES[i], RAG_BONES[j], P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2]);
    }
  }
  // GESTE en cours (world/gestesDistants.js) : { p décalage, r rotation de l'arme, g main gauche, lame } ou null
  let geste = null, gesteMis = false, doigtsMis = 0; const _ge = new THREE.Euler(0, 0, 0, 'YXZ'), _gq = new THREE.Quaternion(), _gv = new THREE.Vector3(), _gw = new THREE.Vector3();
  const surArme = (x, y, z) => _gv.set(x, y, z).applyQuaternion(_gq).add(armR.position); // point de l'arme → repère du groupe
  function poseArmed() {
    if (!armed || !canPose || rag.on) return;
    group.getWorldQuaternion(_qg);
    const serre = geste?.lame && armKind === 'melee' ? 1 - 0.7 * (geste.libre ?? 0) : 0; if (serre || doigtsMis) moi?.gripHand('r', (doigtsMis = serre) * 1.35); // (l'animation rouvre les doigts à chaque image)
    const M = geste; if (M || gesteMis) { _ge.set(M?.r[0] ?? 0, M?.r[1] ?? 0, M?.r[2] ?? 0); armR.quaternion.copy(_gq.setFromEuler(_ge)); gesteMis = !!M; } else _gq.identity();
    // (repère du groupe : -z = devant, +x = à droite du personnage)
    // + secousse de recul à chaque coup (kick, retombe en ~0,15 s)
    const k = kick;
    kick = Math.max(0, kick - 0.14);
    // UNE POSE PAR FAMILLE D'ARME (armKind, donné par remotes.js) :
    //  fusil  : crosse à l'épaule, main gauche sous le garde-main
    //  double : un pistolet / une dague par main, bras tendus écartés
    //  melee  : arme au poing droit, en garde ; le bras gauche garde son animation
    //  lance  : lance couchée à la hanche, bouclier porté devant par le bras gauche
    const hand = (b) => { b.updateWorldMatrix(true, false); b.getWorldPosition(_a); return group.worldToLocal(_a); };
    if (armKind === 'double') {
      aimBone(arm.r[0], arm.r[1], 0.05, -0.34 + k * 0.2, -0.94);
      aimBone(arm.r[1], arm.r[2], -0.02, 0.06 + k * 0.4, -1);
      aimBone(arm.l[0], arm.l[1], -0.05, -0.34 + k * 0.2, -0.94);
      aimBone(arm.l[1], arm.l[2], 0.02, 0.06 + k * 0.4, -1);
      // les deux armes du modèle sont à ±16 cm : support au milieu des mains
      const r = hand(arm.r[2]).clone(), l = hand(arm.l[2]);
      armR.position.set((r.x + l.x) / 2, (r.y + l.y) / 2 + 0.05, (r.z + l.z) / 2 + 0.1);
      if (M) { armR.position.x += M.p[0]; armR.position.y += M.p[1]; armR.position.z += M.p[2]; for (const [ch, s] of [[arm.r, 1], [arm.l, -1]]) { surArme(0.16 * s, -0.05, -0.1); reach(ch, _gv.x, _gv.y, _gv.z, 0.6 * s, -1, 0.2); } }
      return;
    }
    if (armKind === 'poing') { // pistolet tenu à deux mains, bras tendus devant la poitrine
      const ep = hand(arm.r[0]); armR.position.set(ep.x - 0.17, ep.y - 0.05 + k * 0.05, ep.z - 0.24 + k * 0.05); const o = armR.position, g = armGrips?.r?.pos ?? [0, -0.052, -0.217];
      if (M) { o.x += M.p[0]; o.y += M.p[1]; o.z += M.p[2]; }
      surArme(0.02, g[1] - 0.02, g[2] + 0.07); reach(arm.r, _gv.x, _gv.y, _gv.z, 0.7, -1, 0.2);
      gauche(M, -0.045, g[1] - 0.045, g[2] + 0.05, -0.7, -1, 0.2);
      return;
    }
    if (armKind === 'melee' && M?.lame) { // la main va où va le poing chez celui qui frappe ; le manche passe dans la paume
      const ep = hand(arm.r[0]).clone(), gp = armGrips?.r?.pos ?? [0, 0, -0.03];
      reach(arm.r, ep.x + 0.06 + M.p[0], ep.y - 0.2 + M.p[1] + k * 0.05, ep.z - 0.36 + M.p[2], 0.8, -1, 0.3);
      const r = hand(arm.r[2]).clone(), c = hand(arm.r[1]).clone(); _gw.copy(r).sub(c).normalize().multiplyScalar(0.075).add(r); // (paume : au bout de l'avant-bras)
      armR.position.copy(_gw).sub(_gv.set(gp[0], gp[1], gp[2]).applyQuaternion(_gq));
      return;
    }
    if (armKind === 'melee') {
      aimBone(arm.r[0], arm.r[1], 0.22, -0.7, -0.68);
      aimBone(arm.r[1], arm.r[2], -0.12, 0.25 + k * 0.5, -0.96);
      const r = hand(arm.r[2]);
      armR.position.set(r.x, r.y + 0.03, r.z - 0.03);
      return;
    }
    if (armKind === 'lance') {
      aimBone(arm.r[0], arm.r[1], 0.25, -0.86, -0.45);
      aimBone(arm.r[1], arm.r[2], 0.0, -0.12, -1);
      aimBone(arm.l[0], arm.l[1], -0.2, -0.62, -0.76);
      aimBone(arm.l[1], arm.l[2], 0.55, 0.3, -0.78);
      const r = hand(arm.r[2]);
      armR.position.set(r.x - 0.1, r.y, r.z);
      if (M) { reach(arm.r, r.x + M.p[0], r.y + M.p[1], r.z + M.p[2], 0.6, -1, 0.3); }
      return;
    }
    // FUSIL ÉPAULÉ : l'arme est posée d'abord (crosse au creux de l'épaule
    // droite, canon devant), puis chaque bras va chercher SA prise par
    // cinématique inverse — poing droit sur la poignée pistolet, main gauche
    // sous le garde-main (prises `GRIPS` de l'arme, relevées sur le modèle).
    const gr = armGrips?.r?.pos && armGrips?.l?.pos && !armGrips.r.on && !armGrips.l.cam ? armGrips : FUSIL_GRIPS;
    const ep = hand(arm.r[0]);
    armR.position.set(ep.x - 0.07, ep.y - 0.05, ep.z - 0.1 + k * 0.035);
    const o = armR.position;
    // (le poignet arrive derrière et sous la prise : la paume l'enveloppe)
    if (M) { o.x += M.p[0]; o.y += M.p[1]; o.z += M.p[2]; }
    surArme(gr.r.pos[0] + 0.015, gr.r.pos[1] - 0.035, gr.r.pos[2] + 0.06); reach(arm.r, _gv.x, _gv.y, _gv.z, 0.55, -1, 0.25);
    // (main gauche : jamais plus de 40 cm devant la poignée, sinon le bras est tendu comme un piquet)
    gauche(M, gr.l.pos[0] + 0.01, gr.l.pos[1] + 0.04, Math.max(gr.l.pos[2], gr.r.pos[2] - 0.31) + 0.04, -0.6, -1, 0.1);
  }
  // main gauche : sur sa prise (x, y, z, repère de l'arme), ou là où le geste l'emmène (chargeur, ceinture)
  function gauche(M, x, y, z, px, py, pz) {
    surArme(x, y, z); const g = M?.g;
    if (g) { _gw.copy(_gv); surArme(g.arme[0], g.arme[1] - 0.02, g.arme[2] + 0.05); const h = armR.position; _gv.x += (h.x - 0.2 - _gv.x) * g.corps; _gv.y += (h.y - 0.42 - _gv.y) * g.corps; _gv.z += (h.z + 0.02 - _gv.z) * g.corps; _gv.lerp(_gw, 1 - g.k); }
    reach(arm.l, _gv.x, _gv.y, _gv.z, px, py, pz);
  }
  const FUSIL_GRIPS = { r: { pos: [0.032, -0.095, -0.075] }, l: { pos: [0, -0.085, -0.46] } };
  // Bras à deux os amené sur une cible (repère du groupe) : le coude part du
  // côté du « pôle » (px, py, pz). Si la cible est hors de portée, le bras se tend vers elle.
  function reach(ch, tx, ty, tz, px, py, pz) {
    const loc = (b, out) => { b.updateWorldMatrix(true, false); b.getWorldPosition(out); return group.worldToLocal(out); };
    loc(ch[0], _s); loc(ch[1], _e); loc(ch[2], _h);
    const la = _e.distanceTo(_s), lb = _h.distanceTo(_e);
    _t.set(tx, ty, tz).sub(_s);
    const d = Math.min(la + lb - 0.004, Math.max(Math.abs(la - lb) + 0.004, _t.length()));
    _t.normalize();
    const ca = Math.min(1, Math.max(-1, (la * la + d * d - lb * lb) / (2 * la * d)));
    _p.set(px, py, pz).addScaledVector(_t, -_t.dot(_p.set(px, py, pz))).normalize(); // pôle rendu perpendiculaire à l'axe épaule → cible
    _e.copy(_t).multiplyScalar(la * ca).addScaledVector(_p, la * Math.sqrt(1 - ca * ca)); // coude, depuis l'épaule
    aimBone(ch[0], ch[1], _e.x, _e.y, _e.z);
    _h.copy(_t).multiplyScalar(d).sub(_e); // coude → poignet
    aimBone(ch[1], ch[2], _h.x, _h.y, _h.z);
  }
  // DOIGTS (24/12/2026) : `forme` = ce que fait chaque doigt, 1 = replié, 0 = tendu,
  // rangés pouce, index, majeur, annulaire, auriculaire. Mêmes os que gripHand.
  function poserDoigts(side, forme, k) {
    const h = (side === 'l' ? arm.l : arm.r)[2];
    const F = (h.userData.phalanges ??= (() => { const l = []; h.traverse((b) => { const m = b !== h && /Finger(\d)(\d?)/i.exec(b.name); if (m) l.push([b, b.quaternion.clone(), +m[1]]); }); return l; })());
    for (const [b, q0, n] of F) {
      _q.setFromAxisAngle(_Z, (n === 0 ? 0.55 : 1.42) * forme[n]);
      b.quaternion.copy(q0).multiply(_q);
    }
  }
  const lieu = (b) => { b.updateWorldMatrix(true, false); b.getWorldPosition(_a); return group.worldToLocal(_a); };
  // (à la 1re personne les bras de son propre corps sont réduits à rien : on n'y touche pas)
  const brasVu = (ch) => { ch[0].getWorldPosition(_a); return _a.distanceTo(ch[1].getWorldPosition(_b)) > 0.08; };
  // de quel côté pointe le coude en ce moment (vecteur unité, perpendiculaire à épaule → poignet)
  const _cd = new THREE.Vector3(), _ax = new THREE.Vector3();
  function coudeVers(ch, ep, po) {
    _ax.copy(po).sub(ep).normalize();
    _cd.copy(lieu(ch[1])).sub(ep);
    _cd.addScaledVector(_ax, -_cd.dot(_ax));
    return _cd.lengthSq() > 1e-6 ? _cd.normalize() : _cd.set(0, -0.3, 1).normalize();
  }
  const MAJEUR = [1, 1, 0, 1, 1], INDEX = [1, 0, 1, 1, 1];
  // DOIGT D'HONNEUR : le bras se lève à côté de la tête (il dépasse du corps, on le voit
  // de face comme de dos), dos de la main vers l'autre, majeur dressé — la main grossit
  // un peu : lisible à 30 m. `k` 0 → 1.
  function doigt(side, k, secousse) {
    const s = side === 'l' ? -1 : 1, ch = side === 'l' ? arm.l : arm.r;
    if (!brasVu(ch)) return;
    group.getWorldQuaternion(_qg);
    const ep = lieu(ch[0]).clone(), haut = ep.y + 0.3 + 0.07 * secousse; // (hauteur d'épaule du personnage)
    const e = k * k * (3 - 2 * k);
    const h0 = lieu(ch[2]).clone(), c0 = coudeVers(ch, ep, h0), q = Math.min(1, e * 2.5);
    // (le coude quitte sa place au repos peu à peu : sinon, bras presque baissé, il
    // s'écartait d'un coup, mains sur les hanches)
    reach(ch, h0.x + (s * 0.4 - h0.x) * e, h0.y + (haut - h0.y) * e, h0.z + (-0.3 - h0.z) * e, c0.x + (s * 0.9 - c0.x) * q, c0.y + (-1 - c0.y) * q, c0.z + (0.1 - c0.z) * q);
    if (e > 0.25) moi?.orientHand(side, 0, 1, 0.06, s, 0, 0);
    poserDoigts(side, MAJEUR, e);
    const g = 1 + 0.42 * e;
    ch[2].scale.setScalar(g);
    const maj = ch[2].userData.maj ??= ch[2].getObjectByName(`Bip01_${side.toUpperCase()}_Finger2`) ?? null;
    maj?.scale.setScalar(1 + 0.22 * e);
  }
  function finDoigt(side) {
    const ch = side === 'l' ? arm.l : arm.r;
    ch[2].scale.setScalar(1);
    ch[2].userData.maj?.scale.setScalar(1);
    poserDoigts(side, [0, 0, 0, 0, 0], 0);
  }
  // Dans l'arène, deux éliminations d'affilée sur le même adversaire : la main gauche seule
  // (la droite garde l'arme), 1,7 s, vu par tous (remotes.js)
  let flipT = 0, flipLast = 0, flipOn = false;
  function poseFlip() {
    if (flipT <= 0 || rag.on) { if (flipOn) { flipOn = false; finDoigt('l'); } return; }
    const now = performance.now();
    flipT -= Math.min(0.1, (now - flipLast) / 1000);
    flipLast = now;
    flipOn = true;
    const t = 1.7 - Math.max(0, flipT);
    doigt('l', Math.min(1, t / 0.22) * Math.min(1, Math.max(0, flipT) / 0.22), secousses(t - 0.3));
  }
  // deux coups de poignet secs
  const secousses = (t) => (t > 0 && t < 0.72 ? Math.max(0, Math.sin((t / 0.36) * Math.PI * 2 - 0.6)) : 0);

  // EMOTES ÉCRITES OS PAR OS (shared/emotes.js `pose`), après l'animation de repos
  const jambe = {
    l: [bone('Bip01_L_Thigh'), bone('Bip01_L_Calf'), bone('Bip01_L_Foot')],
    r: [bone('Bip01_R_Thigh'), bone('Bip01_R_Calf'), bone('Bip01_R_Foot')],
  };
  const canSit = [...jambe.l, ...jambe.r].every(Boolean);
  let assisK = 0, modelY = null;
  function poserEmote(now) {
    const t = (now - emT0) / 1000, dt = Math.min(0.2, (now - (emLast || now)) / 1000);
    emLast = now;
    if (!canPose) return;
    const pose = em?.pose;
    if (pose === 'doigt') {
      // la droite d'abord, puis l'autre : pas de jaloux
      const fin = Math.min(1, Math.max(0, (em.duree - t) / 0.3));
      doigt('r', Math.min(1, t / 0.24) * fin, secousses(t - 0.32));
      if (t > 1.15) doigt('l', Math.min(1, (t - 1.15) / 0.24) * fin, secousses(t - 1.45));
    } else if (pose === 'montrer' && brasVu(arm.r)) {
      group.getWorldQuaternion(_qg);
      const k = Math.min(1, t / 0.28) * Math.min(1, Math.max(0, (em.duree - t) / 0.35)), e = k * k * (3 - 2 * k);
      const ep = lieu(arm.r[0]).clone(), h0 = lieu(arm.r[2]).clone(), v = 0.03 * secousses(t - 0.4);
      reach(arm.r, h0.x + (ep.x + 0.02 - h0.x) * e, h0.y + (ep.y + 0.08 + v - h0.y) * e, h0.z + (ep.z - 0.7 - h0.z) * e, 0.6, -1, 0);
      if (e > 0.25) moi?.orientHand('r', 0.02, 0.1, -1, -0.75, 0.65, 0);
      poserDoigts('r', INDEX, e);
    }
    assisK += ((pose === 'assis' && canSit ? 1 : 0) - assisK) * (1 - Math.exp(-dt * 9));
    if (assisK > 0.01) assis(assisK);
    else if (modelY != null) { model.position.y = modelY; modelY = null; }
    if (!em?.pose && modelY == null) emLast = 0; // tout est relâché
  }
  function relacherEmote() { finDoigt('l'); finDoigt('r'); }
  // Assis en tailleur : le bassin descend, genoux ouverts, chevilles croisées, mains sur les genoux
  function assis(k) {
    if (modelY == null) modelY = model.position.y;
    model.position.y = modelY;
    group.updateMatrixWorld(true);
    const hL = lieu(jambe.l[0]).clone(), hR = lieu(jambe.r[0]).clone();
    const bas = 0.17; // hauteur des hanches, assis
    model.position.y = modelY - (hL.y - bas) * k / Math.max(1e-3, group.scale.y);
    group.updateMatrixWorld(true);
    group.getWorldQuaternion(_qg);
    const e = k * k * (3 - 2 * k);
    for (const [c, s, h, av] of [['l', -1, hL, 0.2], ['r', 1, hR, 0.36]]) {
      const f0 = lieu(jambe[c][2]).clone(); // pied au repos (déjà descendu)
      reach(jambe[c], f0.x + (-s * 0.13 - f0.x) * e, f0.y + (0.09 - f0.y) * e, f0.z + (-av - f0.z) * e, s * 1.0, 0.42, -0.35);
      const g = lieu(jambe[c][1]).clone();
      if (!brasVu(arm[c])) continue;
      const m0 = lieu(arm[c][2]).clone();
      reach(arm[c], m0.x + (g.x - s * 0.02 - m0.x) * e, m0.y + (g.y + 0.09 - m0.y) * e, m0.z + (g.z + 0.05 - m0.z) * e, s * 0.8, -0.5, 0.6);
    }
  }
  // MORT-VIVANT (mode zombies de l'arène) : peau verdâtre et vêtements
  // délavés, crasse et taches de sang (patch du shader des matériaux de
  // l'instance, piloté par un uniform : aucune recompilation au passage),
  // yeux luisants, bras tendus en avant (marcheurs) ou griffes basses qui
  // battent (coureurs), tronc voûté, tête penchée, coup de griffe.
  let zombie = false, zSwipe = 0, zLast = performance.now(), zPhase = Math.random() * 10, zRun = false;
  const zU = { value: 0 };
  let zPatched = false, zEyes = null;
  const zBones = { spine: bone('Bip01_Spine1') ?? bone('Bip01_Spine'), head: bone('Bip01_Head') };
  function patchZombie() {
    if (zPatched) return;
    zPatched = true;
    for (const mesh of meshes) {
      mesh.geometry.computeBoundingBox();
      const bb = mesh.geometry.boundingBox;
      const k = 1.8 / Math.max(1e-3, bb.max.y - bb.min.y, bb.max.z - bb.min.z);
      for (const m of [].concat(mesh.material)) {
        const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m);
        m.onBeforeCompile = (sh, r) => {
          prev?.call(m, sh, r);
          sh.uniforms.uZombie = zU;
          sh.uniforms.uZs = { value: k };
          sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uZs;\nvarying vec3 vZp;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZp = position * uZs;');
          sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
              uniform float uZombie;
              varying vec3 vZp;
              float zh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
              // bruit de valeur lissé (taches aux bords doux, pas des pavés)
              float zn3(vec3 p) {
                vec3 i = floor(p), f = fract(p);
                f = f * f * (3.0 - 2.0 * f);
                return mix(mix(mix(zh(i), zh(i + vec3(1, 0, 0)), f.x), mix(zh(i + vec3(0, 1, 0)), zh(i + vec3(1, 1, 0)), f.x), f.y),
                           mix(mix(zh(i + vec3(0, 0, 1)), zh(i + vec3(1, 0, 1)), f.x), mix(zh(i + vec3(0, 1, 1)), zh(i + vec3(1, 1, 1)), f.x), f.y), f.z);
              }`)
            .replace('#include <map_fragment>', `#include <map_fragment>
              if (uZombie > 0.5) {
                vec3 zc = diffuseColor.rgb;
                float zl = dot(zc, vec3(0.299, 0.587, 0.114));
                // peau = tons chauds (rouge > vert > bleu) : vert-de-gris cadavérique
                float zskin = smoothstep(0.02, 0.09, zc.r - zc.b) * smoothstep(0.01, 0.06, zc.r - zc.g) * step(zl, 0.8);
                vec3 zdead = vec3(0.33, 0.42, 0.27) * (0.5 + 1.1 * zl);
                vec3 zgrim = mix(vec3(zl) * vec3(0.74, 0.76, 0.68), zc * 0.55, 0.35);
                zc = mix(zgrim, zdead, zskin);
                float zn = zn3(vZp * 6.0) * 0.6 + zn3(vZp * 17.0) * 0.4;
                zc *= 0.68 + 0.4 * zn; // crasse
                // sang séché : grandes taches aux bords irréguliers, plus sombres au centre
                float zb = zn3(vZp * 4.5 + 3.7) * 0.7 + zn3(vZp * 13.0) * 0.3;
                float zbl = smoothstep(0.6, 0.68, zb);
                zc = mix(zc, mix(vec3(0.3, 0.035, 0.02), vec3(0.14, 0.01, 0.01), smoothstep(0.68, 0.8, zb)), zbl * 0.9);
                diffuseColor.rgb = zc;
              }`);
        };
        m.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|zombie`;
        m.needsUpdate = true;
      }
    }
  }
  const _ez = new THREE.Vector3();
  function poseZombie() {
    if (!zombie || !canPose || rag.on) { if (zEyes) zEyes.visible = false; return; }
    const now = performance.now();
    const dt = Math.min(0.1, (now - zLast) / 1000);
    zLast = now;
    zPhase += dt * (zRun ? 9 : 3);
    group.getWorldQuaternion(_qg);
    const s = Math.sin(zPhase), c = Math.cos(zPhase * 0.7);
    // voûté, tête lourde penchée sur l'épaule
    if (zBones.spine) turnBone(zBones.spine, 1, 0, 0, zRun ? -0.42 : -0.26);
    if (zBones.head) { turnBone(zBones.head, 0, 0, 1, 0.38 + 0.1 * s); turnBone(zBones.head, 1, 0, 0, -0.22); }
    if (zRun) {
      aimBone(arm.r[0], arm.r[1], 0.2, -0.5 + 0.35 * s, -0.8);
      aimBone(arm.r[1], arm.r[2], 0.06, -0.15 + 0.3 * s, -1);
      aimBone(arm.l[0], arm.l[1], -0.2, -0.5 - 0.35 * s, -0.8);
      aimBone(arm.l[1], arm.l[2], -0.06, -0.15 - 0.3 * s, -1);
    } else {
      aimBone(arm.r[0], arm.r[1], 0.16 + 0.06 * s, -0.1 + 0.07 * c, -1);
      aimBone(arm.r[1], arm.r[2], 0.04, -0.04 + 0.1 * s, -1);
      aimBone(arm.l[0], arm.l[1], -0.16 + 0.06 * c, -0.06 - 0.07 * s, -1);
      aimBone(arm.l[1], arm.l[2], -0.04, 0.03 - 0.1 * c, -1);
    }
    if (zSwipe > 0) {
      // coup de griffe : le bras droit monte, puis s'abat en diagonale
      zSwipe = Math.max(0, zSwipe - dt);
      const t = 1 - zSwipe / 0.5;
      const up = t < 0.4 ? t / 0.4 : 1 - (t - 0.4) / 0.6;
      aimBone(arm.r[0], arm.r[1], 0.35 - 0.5 * (1 - up), -0.6 + 1.3 * up, -0.7);
      aimBone(arm.r[1], arm.r[2], 0.1 - 0.4 * (1 - up), -0.3 + 1.1 * up, -0.9);
    }
    // yeux luisants (deux points additifs devant la tête)
    if (!zEyes) {
      zEyes = new THREE.Group();
      for (const sx of [-1, 1]) {
        const e = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeTex(), color: 0xffa11a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        e.scale.setScalar(0.07);
        e.position.x = sx * 0.034;
        e.userData.noShadow = true;
        zEyes.add(e);
      }
      group.add(zEyes);
    }
    if (zBones.head) {
      zBones.head.updateWorldMatrix(true, false);
      zBones.head.getWorldPosition(_ez);
      group.worldToLocal(_ez);
      zEyes.position.set(_ez.x + 0.03, _ez.y + 0.075, _ez.z - 0.095);
    }
    zEyes.visible = model.visible;
  }
  // Rotation d'un os autour d'un axe exprimé dans le repère du groupe
  function turnBone(b, ax, ay, az, ang) {
    b.updateWorldMatrix(true, false);
    _d.set(ax, ay, az).applyQuaternion(_qg);
    _q.setFromAxisAngle(_d, ang);
    b.getWorldQuaternion(_qw).premultiply(_q);
    b.parent.getWorldQuaternion(_qp).invert();
    b.quaternion.copy(_qp.multiply(_qw));
  }
  const animate0 = animate;
  const emi = new THREE.Color(0);
  const red = new THREE.Color(0xffffff);
  avatarStats.groups.push(group);
  avatarStats.models.push(model);
  // MASQUÉ (hors champ, loin) : ses ~80 os ne sont plus recalculés à chaque rendu
  // (21/12/2026) — seule la racine l'est, cullAvatars lit sa position. Remis à jour
  // d'un coup quand il réapparaît, et par tout appel explicite (tir, prises de main).
  const suivre = model.updateMatrixWorld;
  model.updateMatrixWorld = function (force) {
    if (passe.rendu && !this.visible) {
      if (this.matrixAutoUpdate) this.updateMatrix();
      if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      this.userData.enRetard = true;
      return;
    }
    const f = force || this.userData.enRetard;
    this.userData.enRetard = false;
    suivre.call(this, f);
  };
  return (moi = {
    // upgradeInPlace : le squelette a changé de groupe — bras posés par
    // cinématique inverse (parapluie, guidon) dans le repère du VRAI groupe
    adopt(g) { group = g; adopte = true; },
    armR,
    // ragdoll : start(dx, dz) = sens de la poussée ; step(dt, solY) ; stop()
    ragdollStart: ragStart,
    ragdollStep: ragStep,
    ragdollStop() { rag.on = false; },
    // hauteur monde de la poitrine (sang, cris)
    chestY() { return rag.ok ? RAG_BONES[1].getWorldPosition(_a).y : group.position.y + 1.3; },
    gesteArme(M) { geste = M; },
    setArmed(on, kind = 'fusil', grips = null) { armed = Boolean(on); armKind = kind; armGrips = grips; },
    // BRASSARD D'ÉQUIPE : un anneau de couleur franche autour de chaque bras
    // (null = retiré). Posé sur l'os du bras, orienté le long du segment
    // bras → avant-bras, dimensionné d'après l'échelle monde de l'os.
    setBand(hex) {
      if (hex == null) { for (const b of bands) b.visible = false; return; }
      if (!bands.length && canPose) {
        const mat = new THREE.MeshBasicMaterial({ color: hex });
        const up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3();
        for (const side of [arm.r, arm.l]) {
          const [upper, fore] = side;
          upper.updateWorldMatrix(true, false);
          const k = 1 / (upper.getWorldScale(s).x || 1); // mètres → unités de l'os
          const band = new THREE.Mesh(new THREE.CylinderGeometry(0.062 * k, 0.062 * k, 0.07 * k, 12, 1, true), mat);
          band.material.side = THREE.DoubleSide;
          const dir = fore.position.clone();
          band.position.copy(dir).multiplyScalar(0.45);
          band.quaternion.setFromUnitVectors(up, dir.normalize());
          band.userData.noShadow = true;
          band.frustumCulled = false;
          upper.add(band);
          bands.push(band);
        }
      }
      for (const b of bands) { b.visible = true; b.material.color.setHex(hex); }
    },
    kickShot() { kick = 1; },
    // main posée sur une cible (repère du groupe) : guidon de motoneige
    // (selfBody.js) — à appeler APRÈS animate
    reachArm(side, x, y, z, coude = null) { // (coude : vers où il plie, côté droit)
      if (!canPose || rag.on) return;
      group.getWorldQuaternion(_qg);
      reach(side === 'l' ? arm.l : arm.r, x, y, z, (coude?.[0] ?? 0.7) * (side === 'l' ? -1 : 1), coude?.[1] ?? -1, coude?.[2] ?? 0.35);
    },
    // MAIN ORIENTÉE sur ce qu'elle tient (repère du groupe) : `f` = sens des
    // doigts (poignet → jointures), `s` = sens auriculaire → index. Le repère
    // de la main est relevé sur ses os (base du majeur, de l'index, de
    // l'auriculaire) : aucune hypothèse sur les axes du squelette. Sans cela
    // le poing gardait le roulis de l'avant-bras — pouce en l'air sur un
    // guidon (Polo : « le cylindre devrait être horizontal »). APRÈS reachArm.
    orientHand(side, fx, fy, fz, sx, sy, sz) {
      const hand = (side === 'l' ? arm.l : arm.r)?.[2];
      if (!hand || !canPose || rag.on) return;
      const B = (hand.userData.rep ??= (() => {
        let i, m, p;
        hand.traverse((b) => { if (/Finger1$/i.test(b.name)) i = b; else if (/Finger2$/i.test(b.name)) m = b; else if (/Finger4$/i.test(b.name)) p = b; });
        return i && m && p ? [i, m, p] : 0;
      })());
      if (!B) return;
      hand.updateWorldMatrix(true, true);
      hand.getWorldPosition(_o0);
      const base = (f, s, out) => { // repère orthonormé (f, s', f × s')
        f.normalize(); s.addScaledVector(f, -s.dot(f)).normalize();
        _o3.crossVectors(f, s);
        return out.makeBasis(f, s, _o3);
      };
      B[1].getWorldPosition(_o1).sub(_o0);
      B[0].getWorldPosition(_o2).sub(B[2].getWorldPosition(_o3));
      base(_o1, _o2, _m0);
      group.getWorldQuaternion(_qg);
      base(_o1.set(fx, fy, fz).applyQuaternion(_qg), _o2.set(sx, sy, sz).applyQuaternion(_qg), _m1);
      _q.setFromRotationMatrix(_m1.multiply(_m0.transpose())); // actuel → voulu, en monde
      hand.getWorldQuaternion(_qw).premultiply(_q);
      hand.parent.getWorldQuaternion(_qp).invert();
      hand.quaternion.copy(_qp.multiply(_qw));
    },
    // jambes tendues et écartées (wingsuit) : k = écart en travers pour 1 m de jambe
    ecarter(k) {
      if (rag.on) return;
      group.getWorldQuaternion(_qg);
      for (const [c, s] of [['L', -1], ['R', 1]]) {
        const j = [bone(`Bip01_${c}_Thigh`), bone(`Bip01_${c}_Calf`), bone(`Bip01_${c}_Foot`)];
        if (!j.every(Boolean)) return;
        aimBone(j[0], j[1], s * k, -1, 0.02); aimBone(j[1], j[2], s * k, -1, 0.1);
        const o = bone(`Bip01_${c}_Toe0`);
        if (o) aimBone(j[2], o, s * k * 0.6, -0.9, 0.35); // pointes tendues
      }
    },
    // doigts refermés (0 → 1) sur ce que la main tient : guidon, volant
    gripHand(side, k) {
      const hand = (side === 'l' ? arm.l : arm.r)?.[2];
      if (!hand) return;
      const F = (hand.userData.doigts ??= (() => { const a = []; hand.traverse((b) => { if (b !== hand && b.isBone && /Finger/i.test(b.name)) a.push([b, b.quaternion.clone(), /Finger0/i.test(b.name)]); }); return a; })());
      for (const [b, q0, pouce] of F) { _q.setFromAxisAngle(_Z, (pouce ? 0.3 : 0.95) * k); b.quaternion.copy(q0).multiply(_q); }
    },
    model, bone,
    animateArmed(phase, speed) {
      animate0(phase, speed);
      if (zombie) { zRun = speed / 2.6 > 2.7; poseZombie(); return; }
      poseArmed(); poseFlip();
    },
    setZombie(on) {
      on = Boolean(on);
      if (on === zombie) return;
      zombie = on;
      if (on) patchZombie();
      zU.value = on ? 1 : 0;
      if (!on && zEyes) zEyes.visible = false;
    },
    zombieSwipe() { zSwipe = 0.5; },
    // doigt d'honneur (1,7 s) : vu par tous les joueurs, voir remotes.js
    flipOff() { if (canPose) { flipT = 1.7; flipLast = performance.now(); } },
    group,
    mesh: meshes[0],
    hitMeshes: meshes,
    animate,
    talk(on) { talking = on; },
    // objet tenu dans la main droite (téléphone des passants) : petite boîte
    // sombre posée le long de la main, à l'échelle de l'os
    setProp(kind) {
      if (prop) prop.visible = Boolean(kind);
      if (!kind || prop) return;
      const hand = model.getObjectByName('Bip01_R_Hand'), fin = model.getObjectByName('Bip01_R_Finger2') ?? model.getObjectByName('Bip01_R_Finger1');
      if (!hand || !fin) return;
      const k = 1 / Math.max(1e-6, hand.getWorldScale(new THREE.Vector3()).x);
      prop = new THREE.Mesh(new THREE.BoxGeometry(0.072 * k, 0.15 * k, 0.011 * k), new THREE.MeshLambertMaterial({ color: 0x16181c }));
      const d = fin.position.clone();
      const L = d.length() || 1;
      d.divideScalar(L);
      prop.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      prop.position.copy(d).multiplyScalar(L * 0.9);
      prop.castShadow = false;
      prop.userData.noShadow = true;
      hand.add(prop);
    },
    // flash de dégâts : teinte tous les matériaux de l'instance
    shirtMat: {
      color: { set(c) { red.set(c); for (const m of tintable) m.color.copy(red); }, setHex(h) { red.setHex(h); for (const m of tintable) m.color.copy(red); } },
      // lueur (équipes, néon de nuit) : même écriture que sur un matériau
      emissive: {
        copy(c) { emi.copy(c); return this; },
        multiplyScalar(k) { emi.multiplyScalar(k); for (const m of tintable) m.emissive?.copy(emi); return this; },
      },
    },
    clearTint() { for (const m of tintable) m.color.setHex(0xffffff); },
    // flash blanc de touche (0..1, remotes.js le fait retomber)
    setHitFx(k) { fxHit.value = k; },
    // liseré de silhouette (null = aucun)
    setRim(hex, k = 1) { if (hex == null) fxRim.value.setRGB(0, 0, 0); else fxRim.value.setHex(hex).multiplyScalar(k); },
    isAvatar: true,
  });
}

let _eyeTex = null;
function eyeTex() {
  if (_eyeTex) return _eyeTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,220,1)');
  grad.addColorStop(0.3, 'rgba(255,200,80,0.9)');
  grad.addColorStop(1, 'rgba(255,120,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 32, 32);
  _eyeTex = new THREE.CanvasTexture(c);
  return _eyeTex;
}

// Avatars activés ? Pas au palier Bas (téléphones modestes) ni sans WebGL2
export const avatarsEnabled = () => detail.level !== 'bas';

// REMPLACEMENT SUR PLACE : l'humain sculpté `human` (objet rendu par
// buildHuman) devient un avatar SANS changer de groupe ni d'objet — le code
// qui le déplace, l'anime, le teinte ou lui a accroché une bulle, un
// parapluie ou une étiquette n'y voit que du feu. On retire son maillage,
// on glisse le modèle de l'avatar dans le même groupe et on rebranche
// animate / shirtMat / clearTint / hitMeshes (les réactions aux tirs
// passent sur les nouveaux maillages). speedScale : 2,6 si l'appelant
// passe des m/s à animate (human.js n'en faisait qu'une amplitude).
// selfAnimated : false → animé par la boucle commune des PNJ fixes.
const inPlace = [];
let inPlaceLoop = false, inPlaceQueued = 0;
export function upgradeInPlace(ctx, human, name, { seated = false, talk = false, speedScale = 1, selfAnimated = true } = {}) {
  if (!avatarsEnabled() || !human || human.isAvatar) return;
  if (!inPlaceLoop) {
    inPlaceLoop = true;
    const w = new THREE.Vector3();
    ctx.updatables.push(() => {
      const p = ctx.playerPos?.();
      if (!p) return;
      for (const e of inPlace) {
        const g = e.human.group;
        if (!g.parent) continue;
        g.getWorldPosition(w);
        const d2 = (w.x - p.x) ** 2 + (w.z - p.z) ** 2;
        g.userData.far = d2 > 900;
        if (!e.selfAnimated && g.visible && d2 < 4900) e.human.animate(0, 0);
      }
    });
  }
  // (échelonné après le démarrage : les modèles se chargent en fond)
  const delay = 5000 + inPlaceQueued++ * 180;
  new Promise((r) => setTimeout(r, delay)).then(() => buildAvatar(name, { seated })).then((av) => {
    const g = human.group;
    const old = human.hitMeshes ?? [];
    const proto = old[0]?.userData ?? {};
    g.remove(human.mesh);
    for (const c of [...av.group.children]) g.add(c);
    av.group.userData = g.userData; // far / crouch / baseY lus par l'animation
    av.adopt?.(g);
    for (const m of av.hitMeshes) {
      if (proto.onHit) m.userData.onHit = proto.onHit;
      if (proto.aimPoint) m.userData.aimPoint = proto.aimPoint;
    }
    const sh = ctx.shootables;
    let shot = false;
    for (const m of old) { const i = sh?.indexOf(m) ?? -1; if (i >= 0) { sh.splice(i, 1); shot = true; } }
    if (shot) sh.push(...av.hitMeshes);
    av.talk(talk);
    Object.assign(human, {
      mesh: av.mesh, hitMeshes: av.hitMeshes, shirtMat: av.shirtMat, clearTint: av.clearTint,
      animate: speedScale === 1 ? av.animate : (t, s) => av.animate(t, s * speedScale),
      talk: av.talk, isAvatar: true,
    });
    inPlace.push({ human, selfAnimated });
    // (le vrai groupe est celui de l'humain d'origine)
    const k = avatarStats.groups.indexOf(av.group);
    if (k >= 0) avatarStats.groups[k] = g;
  }).catch(() => {});
}

// PNJ fixes (marchands, patrons, habitués) : remplace un humain sculpté
// déjà posé par un avatar, au même endroit, dans le même parent, dès que
// le modèle est chargé. Animés par UNE boucle commune (rien au-delà de
// 70 m, une image sur trois au-delà de 25 m).
const statics = [];
let staticLoop = false;
// { interieur: true } : dans une salle sans soleil ni vraie lampe (bouchon, café),
// il sortirait presque noir — il reçoit la lumière de la pièce (émissif lu dans sa
// propre texture). `pret(avatar)` : appelé une fois en place.
export function swapForAvatar(ctx, old, name, { seated = false, talk = false, interieur = false, exact = false, pret = null } = {}) {
  if (!avatarsEnabled() || !old) return;
  if (!staticLoop) {
    staticLoop = true;
    const w = new THREE.Vector3();
    ctx.updatables.push(() => {
      const p = ctx.playerPos?.();
      if (!p) return;
      for (const a of statics) {
        if (!a.group.visible || !a.group.parent) continue;
        a.group.getWorldPosition(w);
        const d2 = (w.x - p.x) ** 2 + (w.z - p.z) ** 2;
        if (d2 > 4900) continue;
        a.group.userData.far = d2 > 625;
        a.animate(0, a.group.userData.allure ?? 0); // (`allure` : il marche, world/repas.js)
      }
    });
  }
  buildAvatar(name, { seated, exact }).then((a) => {
    const parent = old.parent;
    if (!parent) return;
    a.group.position.copy(old.position);
    a.group.rotation.copy(old.rotation);
    a.group.userData.baseY = old.position.y;
    a.group.visible = old.visible;
    a.talk(talk);
    parent.remove(old);
    parent.add(a.group);
    // les tirs visent le nouvel avatar
    const sh = ctx.shootables;
    old.traverse((o) => { const i = sh?.indexOf(o) ?? -1; if (i >= 0) sh.splice(i, 1); });
    statics.push(a);
    if (interieur) a.group.traverse((m) => { for (const mat of [m.material].flat()) if (mat?.emissive && mat.map) { mat.emissive.setRGB(0.5, 0.42, 0.33); mat.emissiveMap = mat.map; mat.needsUpdate = true; } });
    old.userData.avatar = a;
    pret?.(a);
  }).catch(() => {});
}
