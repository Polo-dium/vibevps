import * as THREE from 'three';

// PRÉCHAUFFE PROGRESSIVE (17/12/2026, chrono du téléphone de Polo : le
// « rendu de préchauffage » de TOUTE la ville prenait 11 à 17 s sur une
// Adreno 840 — envoi au GPU de ~500 Mo de géométrie et compilation des
// variantes d'ombre, d'un bloc, avant la première image).
//
// Au chargement on ne prépare plus que ce qui est AUTOUR du joueur
// (`compilerProches` + un vrai rendu, culling normal). Le reste se prépare
// PENDANT le jeu, par tranches, sans qu'on le voie : à chaque image, une
// tranche d'objets pas encore dessinés est rendue dans UN pixel (ciseau
// 1 × 1) de la cible où la scène est vraiment rendue (mêmes variantes de
// shader : sortie, ton, lumières, brume), ombres comprises — tampons et
// textures partent au GPU, programmes et variantes d'ombre se compilent.
// L'image normale efface ce pixel juste après. Tranches pilotées par le
// TEMPS mesuré (≈ 6 ms par image au plus, hors très gros objets).

const BUDGET_MS = 6;

// Octets encore à envoyer pour un objet (géométrie pas encore vue)
function octets(o, vus) {
  let n = 0;
  o.traverse((m) => {
    const g = m.geometry;
    if (!g || vus.has(g)) return;
    for (const a of Object.values(g.attributes)) n += a.array?.byteLength ?? 0;
    n += g.index?.array?.byteLength ?? 0;
  });
  return n;
}

// Feuilles dessinables (maillages, points, traits, sprites)
function feuilles(o, out) {
  o.traverse((m) => { if ((m.isMesh || m.isPoints || m.isLine || m.isSprite) && m.material) out.push(m); });
  return out;
}

// Un seul objet par variante de shader : même matériau et même forme d'objet donnent le même programme. Sur Lyon, ~7 000 feuilles → ~1 500.
const genre = (m) => { const g = m.geometry, a = g?.attributes ?? {}; return (m.isInstancedMesh ? 1 : 0) | (m.instanceColor ? 2 : 0) | (m.isSkinnedMesh ? 4 : 0) | (m.isBatchedMesh ? 8 : 0) | (m.receiveShadow ? 16 : 0) | (a.uv1 ? 32 : 0) | (a.tangent ? 64 : 0) | (a.color?.itemSize === 4 ? 128 : 0) | (g?.morphAttributes?.position ? 256 : 0) | (m.isPoints ? 512 : 0) | (m.isLine ? 1024 : 0) | (m.isSprite ? 2048 : 0) | (m.isBatchedMesh && m._colorsTexture ? 4096 : 0); };
const cleDe = (m) => `${Array.isArray(m.material) ? m.material.map((x) => x.uuid).join() : m.material.uuid}|${genre(m)}`;
export function variantes(objs, vues = new Set()) {
  return objs.filter((m) => { const k = cleDe(m); if (vues.has(k)) return false; vues.add(k); return true; });
}

// Compile (en parallèle chez le pilote) les objets donnés et attend qu'ils
// soient prêts sans bloquer l'onglet. `objs` : objets de la scène.
// Sans KHR_parallel_shader_compile, rien à attendre : le premier dessin
// bloquera de toute façon (three ne sait pas lire l'état sans l'extension).
// `cible` : la cible où la scène est vraiment rendue (null = l'écran). Au
// palier Élevé c'est la cible HDR du composeur : sortie linéaire sans ton,
// une AUTRE variante que l'écran — compiler sans elle ne servait à rien.
// `souffler` : page cachée derrière un vol — par petits paquets, chacun fini avant le suivant : la carte graphique est la MÊME pour les deux
// pages, et des centaines de shaders d'un bloc arrêtaient les images du monde visible (boîte noire du 30/12/2026).
const pause = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const nomDe = (o) => o.name || o.material?.name || o.userData?.tileOf?.name || (Array.isArray(o.material) ? o.material[0] : o.material)?.type || o.type;
/** attend que la carte graphique ait vraiment fini ces programmes (la page cachée est dans son processus : seule elle patiente) */
async function programmesFinis(renderer, progs) {
  const gl = renderer.getContext(); if (gl.isContextLost()) return; gl.flush();
  if (renderer.extensions.has('KHR_parallel_shader_compile')) await attendrePrets(renderer, progs, 15000); else for (const p of progs) if (p.program) gl.getProgramParameter(p.program, gl.LINK_STATUS);
  const f = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!f) return; gl.flush();
  for (const t0 = performance.now(); performance.now() - t0 < 15000 && gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED;) await pause(8); gl.deleteSync(f);
}
export async function compilerObjets(renderer, objs, camera, scene, maxMs = 30000, cible = null, souffler = null, suivi = null) {
  const progs = new Set(); objs = variantes(objs);
  if (souffler) {
    // UN programme à la fois, FINI avant le suivant (31/12/2026, boîte noire de Polo : encore 10,3 s figées). Six à la fois, et sans l'extension
    // KHR_parallel_shader_compile on n'attendait rien du tout : tout s'empilait chez la carte graphique, que le vol partage.
    for (let i = 0; i < objs.length; i++) {
      const n0 = renderer.info.programs.length, t0 = performance.now(), prev = renderer.getRenderTarget(); renderer.setRenderTarget(cible);
      try { compilerLot(renderer, [objs[i]], camera, scene, progs); } finally { renderer.setRenderTarget(prev); }
      if (renderer.info.programs.length > n0) { await programmesFinis(renderer, progs); const ms = performance.now() - t0; suivi?.(i + 1, objs.length, ms, nomDe(objs[i])); await pause(Math.min(1200, 34 + ms * 1.5)); } // (puis le tour de l'autre page)
      progs.clear(); await souffler();
    }
    return;
  }
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(cible);
  try {
    for (let i = 0; i < objs.length; i += LOT) compilerLot(renderer, objs.slice(i, i + LOT), camera, scene, progs);
  } finally { renderer.setRenderTarget(prev); }
  return attendrePrets(renderer, progs, maxMs);
}

// renderer.compile(objet, caméra, scène) PARCOURT TOUTE LA SCÈNE à chaque
// appel (pour y relever les lumières) : appelé objet par objet sur ~7 000
// feuilles, c'était 7 000 parcours de la ville (~1 s ici, plus sur un
// téléphone, pour des programmes déjà prêts). Une « boîte » qui présente un
// LOT de feuilles comme une scène : un seul relevé des lumières par lot, le
// reste est identique (prepareMaterial par objet). `progs` reçoit les
// programmes obtenus.
const LOT = 400;
export function compilerLot(renderer, feuilles, camera, scene, progs = null) {
  const boite = {
    traverse(cb) { for (const o of feuilles) cb(o); },
    traverseVisible(cb) { for (const o of feuilles) cb(o); },
  };
  let mats;
  try { mats = renderer.compile(boite, camera, scene); } catch { return; /* le rendu compilera lui-même */ }
  if (progs) for (const m of mats) {
    const p = renderer.properties.get(m)?.currentProgram;
    if (p) progs.add(p);
  }
}

export function attendrePrets(renderer, progs, maxMs = 30000) {
  if (!renderer.extensions.has('KHR_parallel_shader_compile')) return Promise.resolve();
  return new Promise((ok) => {
    const t0 = performance.now();
    const voir = () => {
      for (const p of progs) if (p.isReady()) progs.delete(p);
      if (!progs.size || performance.now() - t0 > maxMs) ok();
      else setTimeout(voir, 20);
    };
    voir();
  });
}

// Objets à portée du joueur (feuilles visibles ou cachées par la portée de
// vue, sphère englobante à moins de `portee`) : ceux qu'il faut prêts dès la
// première image.
export function objetsProches(scene, centre, portee) {
  const out = [], sph = new THREE.Sphere();
  scene.traverse((m) => {
    if (!(m.isMesh || m.isPoints || m.isLine || m.isSprite) || !m.material) return;
    const g = m.geometry;
    if (g && !m.isInstancedMesh && !m.isBatchedMesh && !m.isSkinnedMesh) {
      if (!g.boundingSphere) g.computeBoundingSphere();
      sph.copy(g.boundingSphere).applyMatrix4(m.matrixWorld);
      if (sph.center.distanceTo(centre) - sph.radius > portee) return;
    }
    out.push(m);
  });
  return out;
}

export function createPrechauffeFond({ renderer, scene, camera, cible, loin = null }) {
  const vus = new WeakSet(); // géométries déjà dessinées une fois
  let file = null; // enfants de la scène à préparer, du plus proche au plus loin
  let compile = null; // compilation en fond (avant les tranches) : { q, progs, att, ok }
  const compiles = new Set(); // variantes déjà compilées
  // L'ARRIVÉE D'ABORD (29/12/2026, Polo : « des freezes entre le menu et le saut ») : tout était compilé, puis attendu, avant le
  // premier envoi ; qui sautait vite recevait la ville pendant sa chute. Désormais deux tours : ce qu'il y a AUTOUR du point
  // choisi (compilé, attendu, envoyé), puis le reste.
  let but = null, reste = null; // but : { x, z, r } ; reste : enfants plus lointains, mis de côté le temps du 1er tour
  const distances = new Map();
  let fini = false;
  const stats = { tranches: 0, objets: 0, mo: 0, ms: 0, debut: performance.now(), fin: 0 };
  let total = 0, fait = 0; // octets de la file (avancement, pour la brume du départ)
  let viser = BUDGET_MS, budget = 1.5e6, combien = 16; // octets et objets par tranche, ajustés au temps mesuré

  // lumières (et groupes qui en portent) et caméra : jamais masquées, les
  // variantes de shader dépendent du nombre de lumières
  let gardes = null;
  const garde = (o) => gardes.has(o);

  function preparer(pos) {
    gardes = new Set();
    for (const o of scene.children) {
      let l = o.isLight || o.isCamera;
      if (!l) o.traverse((c) => { if (c.isLight) l = true; });
      if (l) gardes.add(o);
    }
    const enfants = scene.children.filter((o) => !garde(o) && !loin?.(o) && feuilles(o, []).length); // (loin : carrés qui vont s'endormir, carres.js)
    const sph = new THREE.Sphere(), p = new THREE.Vector3();
    const dist = distances; dist.clear();
    for (const o of enfants) {
      const g = o.geometry; if (o.isInstancedMesh || o.isBatchedMesh) { dist.set(o, 0); continue; } // (recopiés autour du joueur : partout chez eux)
      if (g?.attributes?.position && !o.isInstancedMesh && !o.isBatchedMesh) {
        if (!g.boundingSphere) g.computeBoundingSphere();
        sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
        dist.set(o, Math.max(0, sph.center.distanceTo(pos) - sph.radius));
      } else {
        o.getWorldPosition(p);
        dist.set(o, p.x || p.z ? p.distanceTo(pos) : 0); // (groupe posé à l'origine : ses pièces sont en coordonnées de la ville, peut-être ici)
      }
    }
    file = enfants.sort((a, b) => dist.get(a) - dist.get(b));
    total = fait = 0;
    for (const o of file) total += octets(o, vus);
    reste = null;
    if (but) { reste = file.filter((o) => dist.get(o) > but.r); file = file.filter((o) => dist.get(o) <= but.r); }
  }

  function tranche() {
    // prochaine tranche : objets pas encore vus, jusqu'au budget d'octets
    const lot = [];
    let n = 0;
    while (file.length && (n < budget || !lot.length) && lot.length < combien) {
      const o = file.shift();
      const b = octets(o, vus);
      if (!b) continue;
      lot.push(o);
      n += b;
    }
    if (!lot.length) return false;
    const t0 = performance.now();
    const cache = [], montre = [], dedans = new Set(lot);
    for (const o of scene.children) {
      if (dedans.has(o) || garde(o)) continue;
      if (o.visible) { o.visible = false; cache.push(o); }
    }
    for (const o of lot) {
      o.traverse((m) => {
        if (!m.visible || m.frustumCulled) { montre.push([m, m.visible, m.frustumCulled]); m.visible = true; m.frustumCulled = false; }
      });
    }
    const t = cible?.() ?? null;
    const prevRT = renderer.getRenderTarget(), prevSc = renderer.getScissorTest();
    const sc = new THREE.Vector4();
    renderer.getScissor(sc);
    const sm = renderer.shadowMap, needs = sm.needsUpdate;
    try {
      if (sm.enabled) sm.needsUpdate = true; // variantes d'ombre de la tranche
      if (t) { t.scissor.set(0, 0, 1, 1); t.scissorTest = true; }
      renderer.setRenderTarget(t);
      if (!t) { renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true); }
      renderer.render(scene, camera);
    } catch (e) {
      console.warn('Préchauffe : tranche ignorée', e);
    } finally {
      if (t) { t.scissorTest = false; t.scissor.set(0, 0, t.width, t.height); }
      else { renderer.setScissorTest(prevSc); renderer.setScissor(sc); }
      renderer.setRenderTarget(prevRT);
      // la carte d'ombre ne contient plus que la tranche : l'image normale
      // la redessine entière
      if (sm.enabled) sm.needsUpdate = true;
      else sm.needsUpdate = needs;
      for (const o of cache) o.visible = true;
      for (const [m, v, f] of montre) { m.visible = v; m.frustumCulled = f; }
    }
    for (const o of lot) o.traverse((m) => { if (m.geometry) vus.add(m.geometry); });
    const ms = performance.now() - t0;
    stats.tranches++; stats.objets += lot.length; stats.mo += n / 1e6; stats.ms += ms;
    fait += n;
    if (ms > (stats.pire?.ms ?? 0)) stats.pire = { ms: Math.round(ms), objets: lot.length, mo: Math.round(n / 1e5) / 10, nom: lot[0].name || lot[0].userData?.tileOf?.name || lot[0].type };
    // budget suivant : viser BUDGET_MS par image
    combien = Math.min(40, Math.max(6, Math.round(combien * Math.min(1.5, Math.max(0.5, viser / Math.max(0.5, ms)))))); // (beaucoup de petits objets à textures coûtent plus que leurs octets)
    budget = Math.min(16e6, Math.max(2e5, budget * Math.min(2, Math.max(0.4, viser / Math.max(0.5, ms)))));
    return true;
  }

  return {
    stats,
    get fini() { return fini; },
    // part des octets déjà passés (0 → 1), du plus proche au plus loin
    get avancement() { return fini ? 1 : total > 0 ? Math.min(1, fait / total) : 0; },
    /** on va arriver là : ce qui est à moins de `r` mètres passe devant tout le reste */
    viser(pos, r = 700) {
      if (fini || (but && Math.hypot(but.x - pos.x, but.z - pos.z) < 60)) return;
      but = { x: pos.x, z: pos.z, r }; if (file) { preparer(pos); compile = null; }
    },
    /** tout ce qui entoure le point visé est à la carte graphique */
    get prochePret() { return fini || (!!but && !!file && reste === null); },
    // à appeler une fois par image, AVANT le rendu normal
    // presse : quelque chose couvre l'écran (carte d'arrivée) — on prend bien plus de temps par image, personne ne le voit
    /** `doux` : page cachée derrière un vol — un seul programme neuf ou une petite tranche par appel (l'appelant attend la carte graphique entre deux) */
    step(pos, presse = false, doux = false) {
      viser = presse ? 14 : doux ? 2.5 : BUDGET_MS; if (doux) { combien = Math.min(combien, 4); budget = Math.min(budget, 1.2e6); }
      if (fini) return;
      if (!file) preparer(pos);
      if (!compile) {
        // d'abord compiler tout le reste (le pilote compile en parallèle),
        // par paquets de ~4 ms par image, puis attendre qu'il ait fini
        compile = { q: [], progs: new Set(), att: null };
        for (const o of file) feuilles(o, compile.q); compile.q = variantes(compile.q, new Set(compiles));
        return;
      }
      if (compile.q.length) {
        const t0 = performance.now();
        const prev = renderer.getRenderTarget();
        renderer.setRenderTarget(cible?.() ?? null); // même variante que le vrai rendu
        try {
          // par petits lots (un seul relevé des lumières par lot, voir
          // compilerLot), tant qu'il reste du temps dans les ~4 ms
          // (et pas plus de quelques programmes NEUFS par image : la carte graphique les fabrique entre deux images, au prix de celles-ci)
          const n0 = renderer.info.programs.length, trop = presse ? 24 : doux ? 1 : 3;
          while (compile.q.length && performance.now() - t0 < (presse ? 10 : 4) && renderer.info.programs.length - n0 < trop) { const lot = compile.q.splice(0, presse ? 24 : doux ? 1 : 6); compilerLot(renderer, lot, camera, scene, compile.progs); for (const m of lot) compiles.add(cleDe(m)); }
        } finally { renderer.setRenderTarget(prev); }
        stats.ms += performance.now() - t0;
        return;
      }
      if (!compile.att) { const moi = compile; compile.att = attendrePrets(renderer, compile.progs, reste ? 12000 : 60000).then(() => { moi.ok = true; }); return; }
      if (!compile.ok) return;
      if (tranche()) return;
      if (reste) { file = reste; reste = null; compile = null; return; } // (deuxième tour : le reste de la ville)
      { fini = true; stats.fin = performance.now(); console.info('🔥 Préchauffe en fond', JSON.stringify(stats)); }
    },
  };
}
