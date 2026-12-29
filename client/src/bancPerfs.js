// BANC DE FLUIDITÉ SUR L'APPAREIL (22/12/2026, « je suis passé de 60 à 30 i/s ») :
// la machine de dev n'a pas de carte graphique, elle ne peut pas dire ce qui
// coûte sur la tablette. Ici le jeu se mesure LUI-MÊME, ~30 s à l'endroit où l'on
// est (ou dans trois lieux fixes, ~1 min 40) :
//  1. un tour sur soi-même : i/s réels et pires images ;
//  2. le temps de calcul (processeur) de chaque partie de la boucle ;
//  3. on coupe une chose à la fois (ombres, décor, définition…) et on relève ce
//     que l'image gagne — entre deux relevés de référence, pour que la chauffe
//     de l'appareil ne fausse pas la comparaison.
// L'écran plafonne à 60 ou 120 i/s : une image trop rapide est rendue PLUSIEURS
// fois (`charge`) pour passer sous ce plafond, et les gains sont ramenés à un
// seul rendu. Rien n'est envoyé : le rapport s'affiche, se copie, et les 5
// derniers restent dans le navigateur (`lyon_perfs`).
// main.js : `state.banc` (marques de temps, charge, coupures) lu par la boucle.

const KEY = 'lyon_perfs';
const LIEUX = [ // positions MONDE (vrai Lyon) : la place, une rue encaissée, la colline
  { nom: 'Bellecour', poi: 'roi', dx: 55, dz: 40 },
  { nom: 'Rue Saint-Jean', x: -383, z: -376, yaw: -0.283 },
  { nom: 'Esplanade de Fourvière', poi: 'belvedere-fourviere', dx: 0, dz: 0 },
];
// [nom, définition, reconstruite]
const IMAGES = [['pleine définition, étirée (l’ancienne façon)', 1, false], ['pleine définition, reconstruite', 1, true], ['réduite à 60 %, étirée (l’ancienne façon)', 0.6, false], ['réduite à 60 %, reconstruite', 0.6, true]];
export function quantile(a, q) {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}
// moyenne des 80 % du milieu : une moitié d'images à 16 ms et l'autre à 33 (écran
// synchronisé) doit donner 25, pas l'une ou l'autre comme le ferait la médiane
export function moyenneTaillee(a) {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y), k = Math.floor(s.length * 0.1), m = s.slice(k, s.length - k);
  return m.reduce((x, y) => x + y, 0) / m.length;
}
// gain d'une coupure : référence interpolée entre celle d'avant et celle d'après
export function gainDe(avant, apres, t, mesure, charge) {
  return (avant + (apres - avant) * t - mesure) / charge;
}
// ce que le relevé veut dire, en une phrase
export function verdict({ image, cpu, plafond, gains }) {
  const def = gains.find((g) => g.id === 'definition')?.ms ?? 0;
  if (image <= plafond * 1.12) return 'Fluide ici : l’image tient le rythme de l’écran.';
  if (cpu > image * 0.75) return 'C’est le PROCESSEUR qui limite (calculs du jeu et envoi du décor), pas les pixels.';
  if (def > image * 0.25) return 'C’est la CARTE GRAPHIQUE qui limite, par le nombre de PIXELS : la définition et les effets d’image pèsent le plus.';
  return 'C’est la CARTE GRAPHIQUE qui limite, plutôt par la quantité de DÉCOR que par les pixels.';
}
const r1 = (v) => (Number.isFinite(v) ? v.toFixed(1).replace('.', ',') : '—');
const lire = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };

let ouvert = false;
export function ouvrirBancPerfs(o) {
  if (ouvert) return;
  ouvert = true;
  const { controls, renderer, quality, ctx, scene, post, state, gpuName, reglage, notify } = o;
  const el = document.createElement('div');
  el.id = 'banc-perfs';
  el.dataset.noi18n = '';
  el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:8px;width:min(680px,calc(100vw - 16px));z-index:9999;max-height:86vh;overflow:auto;'
    + 'background:rgba(10,14,22,.93);color:#e8f1ff;font:14px/1.45 system-ui,sans-serif;border:1px solid #3b6;border-radius:12px;padding:12px 14px;pointer-events:auto;touch-action:pan-y;user-select:text';
  for (const ev of ['pointerdown', 'touchstart', 'touchmove', 'keydown', 'wheel', 'mousedown', 'click']) el.addEventListener(ev, (e) => e.stopPropagation());
  document.body.appendChild(el);
  const BT = 'font:inherit;padding:9px 14px;border-radius:9px;border:1px solid #3b6;background:#16202e;color:#e8f1ff;cursor:pointer';
  let fin = false;
  const fermer = () => { fin = true; ouvert = false; el.remove(); state.overlayOpen = false; };
  const page = (html, boutons) => {
    el.innerHTML = `${html}<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">${boutons.map(([t], i) => `<button data-i="${i}" style="${BT}">${t}</button>`).join('')}</div>`;
    for (const b of el.querySelectorAll('button[data-i]')) b.onclick = () => boutons[b.dataset.i][1](b);
  };
  const copier = (txt) => async (b) => {
    try { await navigator.clipboard.writeText(txt); b.textContent = '✓ Copié'; }
    catch { prompt('Copie ce rapport :', txt.replace(/\n/g, ' / ')); }
  };
  function accueil() {
    state.overlayOpen = true;
    const vieux = lire();
    const vraieVille = !ctx.ville && ctx.worldBound && !ctx.inHiFi;
    page('<b>📊 Mesure de fluidité</b><br>Le jeu coupe une chose à la fois et regarde ce que l’image y gagne. Pose l’appareil et ne touche à rien pendant la mesure : l’image va clignoter, c’est normal.', [
      ['▶ Ici (≈ 30 s)', () => lancer([null])],
      ...(vraieVille ? [['▶ Trois lieux (≈ 1 min 40)', () => lancer(LIEUX)]] : []),
      ...(vieux.length ? [['📄 Dernier rapport', () => montrer(vieux[0].texte)]] : []),
      ['Fermer', fermer],
    ]);
  }
  function montrer(txt) {
    page('<b>📊 Mesure de fluidité</b><pre style="white-space:pre-wrap;font:12.5px/1.5 ui-monospace,monospace;margin:8px 0 0"></pre>', [['📋 Copier', copier(txt)], ['↻ Refaire', accueil], ['Fermer', fermer]]);
    el.querySelector('pre').textContent = txt;
  }

  // --- Mesures ---------------------------------------------------------------
  let perdu = false;
  const cache = () => { if (document.hidden) perdu = true; };
  const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
  function mesurer(ms, chaque) {
    return new Promise((ok, non) => {
      const dts = [];
      let last = 0, t0 = 0;
      const pas = () => {
        if (perdu || fin) { non(new Error(fin ? 'fermé' : 'l’onglet est passé en arrière-plan')); return; }
        const now = performance.now();
        if (!t0) t0 = now; else dts.push(now - last);
        last = now;
        chaque?.((now - t0) / ms);
        if (now - t0 < ms || dts.length < 8) requestAnimationFrame(pas); else ok(dts);
      };
      requestAnimationFrame(pas);
    });
  }
  // cacher une famille d'objets sans toucher à `visible` (que le jeu réécrit) :
  // on les passe sur un calque que ni la caméra ni les ombres ne regardent
  function calque(test) {
    const pris = [];
    return (on) => {
      if (on) scene.traverse((m) => { if ((m.isMesh || m.isPoints || m.isLine) && test(m)) { pris.push([m, m.layers.mask]); m.layers.set(31); } });
      else { for (const [m, k] of pris) m.layers.mask = k; pris.length = 0; }
    };
  }
  const B = { coupes: {}, charge: 1, t: {}, n: 0, der: 0, upd: null, marque(nom) { const now = performance.now(); if (nom) B.t[nom] = (B.t[nom] ?? 0) + now - B.der; else B.n++; B.der = now; } };
  const COUPURES = [
    { id: 'definition', nom: 'moitié moins de pixels en largeur et hauteur', faire: (on) => reglage.definition(on ? 0.5 : null) },
    { id: 'ombres', nom: 'ombres portées de près', si: () => renderer.shadowMap.enabled, faire: (on) => { B.coupes.ombres = on; } },
    { id: 'ombresVille', nom: 'ombres de la ville et lumière du ciel', si: () => !!ctx.cityShadows && !ctx.inHiFi, faire: (on) => ctx.cityShadows.setEnabled(!on) },
    { id: 'ao', nom: 'occlusion ambiante (creux assombris)', si: () => post.enabled && post.ao, faire: (on) => post.setAO(!on) },
    { id: 'bloom', nom: 'halo lumineux (bloom)', si: () => post.enabled, faire: (on) => post.setBloom(!on) },
    { id: 'msaa', nom: 'anticrénelage ×2 au lieu de ×4', si: () => post.enabled && post.echantillons > 2, faire: (on) => post.regler({ samples: on ? 2 : 4 }) },
    { id: 'compact', nom: 'couleur compacte de la scène (4 octets au lieu de 8)', si: () => post.enabled, faire: (on) => post.regler({ compact: !on }) },
    { id: 'clips', nom: 'enregistrement des clips (F8)', si: () => ctx.clipsActifs?.(), faire: (on) => { state.clipsCoupes = on; } },
    { id: 'nuages', nom: 'nuages en volume (en vol)', si: () => !!ctx.nuages?.mesh?.visible, faire: calque((m) => m === ctx.nuages.mesh) },
    { id: 'chutes', nom: 'pluie ou neige', si: () => !!ctx.scene?.getObjectByName('precipitations')?.visible, faire: calque((m) => m.name === 'precipitations' || m.name === 'impacts-pluie') },
    { id: 'repete', nom: 'décor répété (arbres, voitures, mobilier, balcons…)', faire: calque((m) => m.isInstancedMesh) },
    { id: 'ordre', nom: 'nouvel ordre de dessin (du plus proche au plus loin)', faire: (on) => ctx.ordreProche?.(!on) },
    { id: 'lots', nom: 'ville envoyée par paquets (un envoi par matériau)', si: () => !!ctx.lotsVivants && !ctx.inHiFi, faire: (on) => ctx.lotsVivants.pause(on) },
    { id: 'gens', nom: 'personnages', faire: calque((m) => m.isSkinnedMesh) },
    { id: 'fixe', nom: 'décor fixe (immeubles, sol, monuments)', faire: calque((m) => !m.isInstancedMesh && !m.isSkinnedMesh && m.renderOrder > -4 && m.name !== 'ciel') },
  ];
  async function unLieu(lieu, etape) {
    const titre = lieu?.nom ?? 'ici';
    const dire = (t) => page(`<b>📊 Mesure de fluidité</b> — ${titre}${etape}<br>${t}`, [['Arrêter', fermer]]);
    if (lieu) {
      dire('Déplacement…');
      let { x, z, yaw = 0 } = lieu;
      if (lieu.poi) {
        const p = ctx.pois.find((q) => q.id === lieu.poi);
        if (!p) return null;
        x = p.x + lieu.dx; z = p.z + lieu.dz;
        yaw = lieu.dx || lieu.dz ? Math.atan2(lieu.dx, lieu.dz) : -Math.PI / 2;
      }
      controls.teleport(x, (ctx.terrainHeight?.(x, z) ?? 0) + 0.1, z, yaw);
      await attendre(5000);
    }
    const cap0 = controls.yaw;
    // 1. un tour sur soi-même, réglages du jeu tels quels
    dire('Un tour sur soi-même…');
    B.t = {}; B.n = 0; B.upd = new Map();
    const tour = await mesurer(6000, (k) => controls.setLook?.(cap0 + Math.min(1, k) * Math.PI * 2, 0));
    controls.setLook?.(cap0, 0);
    const cpu = Object.entries(B.t).map(([nom, ms]) => [nom, ms / Math.max(1, B.n)]);
    const upd = [...B.upd].map(([f, ms]) => [ms / Math.max(1, B.n), f]).sort((a, b) => b[0] - a[0]).slice(0, 6)
      .map(([ms, f]) => [ms, (ctx.updatables.indexOf(f)), String(f).replace(/\s+/g, ' ').slice(0, 90)]);
    B.upd = null;
    // 2. l'écran plafonne ? on rend chaque image plusieurs fois
    dire('Réglage…');
    B.charge = 1;
    let base = moyenneTaillee(await mesurer(1200));
    const seul = base;
    const plafond = Math.min(...[1000 / 60, 1000 / 90, 1000 / 120, 1000 / 144].filter((p) => quantile(tour, 0.05) > p * 0.85));
    while (base < plafond * 1.7 && B.charge < 8) {
      B.charge = Math.min(8, B.charge * 2);
      await attendre(150);
      base = moyenneTaillee(await mesurer(700));
    }
    renderer.info.reset();
    state.benchCalls = true;
    await mesurer(300);
    const nImg = B.n; renderer.info.reset();
    await mesurer(500);
    const appels = renderer.info.render.calls / Math.max(1, (B.n - nImg) * B.charge), tris = renderer.info.render.triangles / Math.max(1, (B.n - nImg) * B.charge);
    state.benchCalls = false;
    // 3. une coupure à la fois, une référence toutes les deux
    const L = COUPURES.filter((c) => !c.si || c.si());
    const refs = [moyenneTaillee(await mesurer(1100))], releves = [];
    for (let i = 0; i < L.length; i++) {
      dire(`Sans : ${L[i].nom} (${i + 1} / ${L.length})`);
      L[i].faire(true);
      try { await attendre(450); releves.push(moyenneTaillee(await mesurer(1100))); }
      finally { L[i].faire(false); }
      await attendre(350);
      if (i % 2 === 1 || i === L.length - 1) refs.push(moyenneTaillee(await mesurer(1000)));
    }
    const gains = L.map((c, i) => {
      const k = Math.floor(i / 2), dernier = i === L.length - 1 && i % 2 === 0;
      return { id: c.id, nom: c.nom, ms: gainDe(refs[k], refs[k + 1], dernier ? 0.5 : i % 2 ? 2 / 3 : 1 / 3, releves[i], B.charge) };
    }).sort((a, b) => b.ms - a.ms);
    const bruit = Math.max(...refs.slice(1).map((r, i) => Math.abs(r - refs[i]))) / B.charge;
    // 4. la même vue, dessinée petite : étirée par le navigateur, ou reconstruite (render/agrandir.js)
    const charge = B.charge, images = [];
    if (post.enabled && reglage.image) {
      try {
        for (const [nom, ...m] of IMAGES) {
          dire(`Image : ${nom}`);
          reglage.image(...m); B.charge = 1; await attendre(500);
          const reel = moyenneTaillee(await mesurer(900));
          B.charge = charge; const t = moyenneTaillee(await mesurer(900));
          images.push({ nom, reel, ms: t / charge, taille: `${renderer.domElement.width}×${renderer.domElement.height}` });
        }
      } finally { reglage.image(null); }
    }
    B.charge = 1;
    const rendu = charge > 1 ? (moyenneTaillee(refs) - (cpu.reduce((s, [n, ms]) => s + (n === 'envoi du rendu' ? 0 : ms), 0))) / charge : null;
    return { titre, tour, cpu, upd, gains, bruit, charge, images, seul, rendu, plafond, appels, tris, refs };
  }
  function texteDe(m) {
    const image = moyenneTaillee(m.tour), cpu = m.cpu.reduce((s, [, v]) => s + v, 0);
    return [
      `■ ${m.titre} : ${Math.round(1000 / image)} i/s en tournant sur soi (image ${r1(image)} ms, 1 sur 20 au-delà de ${r1(quantile(m.tour, 0.95))}, pire ${r1(Math.max(...m.tour))})`,
      `→ ${verdict({ image, cpu, plafond: m.plafond, gains: m.gains })}`,
      `Ce que l’image gagne quand on coupe (à ±${r1(m.bruit)} ms) :`,
      ...m.gains.map((g) => `  ${g.ms > 0 ? '−' : '+'}${r1(Math.abs(g.ms)).padStart(5)} ms  ${g.nom}`),
      ...(m.images?.length ? ['La même vue, dessinée plus ou moins grande :', ...m.images.map((q) => `  ${String(Math.round(1000 / q.reel)).padStart(3)} i/s · ${r1(q.ms).padStart(5)} ms par rendu · ${q.nom} (${q.taille})`)] : []),
      `Processeur : ${r1(cpu)} ms par image — ${m.cpu.sort((a, b) => b[1] - a[1]).map(([n, v]) => `${n} ${r1(v)}`).join(', ')}`,
      `Dessins ${Math.round(m.appels)}, triangles ${(m.tris / 1e6).toFixed(2)} M, rendu répété ×${m.charge}${m.rendu ? ` (${r1(m.rendu)} ms par rendu)` : ''}`,
      `Animations les plus chères : ${m.upd.map(([ms, i, s]) => `#${i} ${r1(ms)} ms [${s}]`).join(' · ')}`,
    ].join('\n');
  }
  async function lancer(lieux) {
    const ou = { x: controls.position.x, y: controls.position.y, z: controls.position.z, yaw: controls.yaw };
    perdu = document.hidden;
    document.addEventListener('visibilitychange', cache);
    let garde = null;
    try { garde = await navigator.wakeLock?.request('screen'); } catch { /* écran : tant pis */ }
    let avant = '';
    const phase = globalThis.__forcePhase;
    state.banc = B;
    let txt = null, err = null;
    try {
      avant = reglage.figer(true);
      const res = [];
      for (let i = 0; i < lieux.length; i++) {
        if (lieux[i]) globalThis.__forcePhase = 0.3; // même lumière à chaque fois
        const m = await unLieu(lieux[i], lieux.length > 1 ? ` (${i + 1} / ${lieux.length})` : '');
        if (m) res.push(m);
      }
      const b = renderer.domElement, q = new URLSearchParams(location.search);
      txt = [
        `Fluidité Lyon Arcade — ${new Date().toISOString().slice(0, 16).replace('T', ' ')}${ctx.ville ? ` · ${ctx.ville}` : ''}`,
        `Appareil : ${gpuName} · ${navigator.hardwareConcurrency ?? '?'} cœurs · ${navigator.deviceMemory ?? '?'} Go`,
        `Palier ${quality.label} · image ${b.width}×${b.height} (écran ${innerWidth}×${innerHeight} × ${devicePixelRatio}) · ${avant}${[...q.keys()].length ? ` · ${[...q.keys()].join(',')}` : ''}`,
        `Mémoire : ${renderer.info.memory.geometries} géométries, ${renderer.info.memory.textures} textures, ${renderer.info.programs?.length ?? '?'} shaders${performance.memory ? `, tas ${Math.round(performance.memory.usedJSHeapSize / 1e6)} Mo` : ''}${ctx.carres ? ((c) => `, ${c.dorment} carrés endormis sur ${c.carres} (${c.brut} Mo rangés dans ${c.serre}), réveil le plus long ${c.pire} ms${c.echec ? `, ÉCHEC ${c.echec}` : ''}`)(ctx.carres.stats()) : ''}`,
        ...res.map(texteDe),
      ].join('\n');
      try { localStorage.setItem(KEY, JSON.stringify([{ texte: txt }, ...lire()].slice(0, 5))); } catch { /* plein */ }
      window.__perfs = res;
    } catch (e) { err = e; }
    state.banc = null;
    state.benchCalls = false;
    globalThis.__forcePhase = phase;
    reglage.figer(false);
    document.removeEventListener('visibilitychange', cache);
    garde?.release?.().catch?.(() => {});
    if (lieux[0]) controls.teleport(ou.x, ou.y, ou.z, ou.yaw);
    if (fin) { notify?.('📊 Mesure arrêtée.'); return; }
    if (err) page(`<b>📊 Mesure de fluidité</b><br>Interrompue : ${err.message}.`, [['↻ Refaire', accueil], ['Fermer', fermer]]);
    else { console.info(txt); montrer(txt); }
  }
  if (o.auto) lancer([null]); else accueil();
}
