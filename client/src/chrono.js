// CHRONO DU CHARGEMENT SUR L'APPAREIL (17/12/2026, demande de Polo : « une
// minute de chargement, il faut vraiment vouloir y aller »). Le banc de la
// machine de dev (2 cœurs, rendu LOGICIEL) ne dit pas où passe le temps sur
// un vrai téléphone : compilation des shaders, première image, téléchargement
// y pèsent autrement. Ici, chaque chargement relève ses étapes
// (window.__etapes, posées par main.js et cityReal.js), le téléchargement de
// la carte, la première image et le moment où le jeu devient fluide ; le
// rapport est gardé dans le navigateur (5 derniers, `lyon_chrono`) et
// s'affiche avec `?chrono` ou depuis le menu ☰ → Réglages → Chargement.
// Rien n'est envoyé au serveur.

const KEY = 'lyon_chrono';
const SUIVI_MS = 15000; // images suivies après la première
// repères qui ne sont pas des étapes de construction (l'attente du pseudo…)
const HORS = new Set(['script lancé', 'carte reçue', 'pseudo demandé', 'pseudo validé', 'Première image']);

export function chronoMark(label) {
  (window.__etapes ??= []).push([label, Math.round(performance.now())]);
}

const s1 = (ms) => (Number.isFinite(ms) ? (ms / 1000).toFixed(1) + ' s' : '—');

export function lireChronos() {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; }
}

// À appeler juste après le lancement de la boucle de rendu : suit les images
// pendant 15 s, puis range le rapport.
export function suivreDemarrage({ renderer, quality, gpuName, montrer = false }) {
  const t0 = performance.now(); // « Première image » vient d'être posée
  const dts = [], pics = [];
  let last = t0, first = NaN, jouable = NaN, calmes = 0;
  // onglet passé en arrière-plan pendant le suivi : plus d'images, et au
  // retour une « image » de plusieurs minutes (relevé du 17/12 : 1 392 563 ms)
  // — le temps caché n'est pas compté, le rapport le signale
  let cache = false, caches = 0;
  const vis = () => { if (document.hidden) { cache = true; caches++; } };
  document.addEventListener('visibilitychange', vis);
  // ce que chaque image ajoute au GPU (images lentes : d'où vient l'à-coup)
  const inf = renderer.info;
  let p0 = inf.programs?.length ?? 0, g0 = inf.memory.geometries, x0 = inf.memory.textures;
  const tick = () => {
    // horloge lue ICI : l'horodatage du rAF est le début de l'image, qui peut
    // précéder l'appel (il sortait négatif après une longue première image)
    const now = performance.now();
    const dt = now - last;
    last = now;
    const p1 = inf.programs?.length ?? 0, g1 = inf.memory.geometries, x1 = inf.memory.textures;
    const dp = p1 - p0, dg = g1 - g0, dx = x1 - x0;
    p0 = p1; g0 = g1; x0 = x1;
    if (cache) { cache = false; calmes = 0; } // image qui enjambe le temps caché : ignorée
    else if (!Number.isFinite(first)) first = now - t0;
    else { dts.push(dt); if (dt > 150) pics.push([Math.round(now - t0), Math.round(dt), dp, dg, dx]); }
    // jouable : 10 images d'affilée sous 70 ms (au moins ~14 i/s)
    if (dt < 70) { if (++calmes === 10 && !Number.isFinite(jouable)) jouable = now - t0; }
    else calmes = 0;
    // 15 s ET au moins 30 images (une très longue première image ne doit
    // pas avaler toute la fenêtre), 2 min au plus
    if ((now - t0 < SUIVI_MS || dts.length < 30) && now - t0 < 120000) requestAnimationFrame(tick);
    else finir();
  };
  requestAnimationFrame(tick);

  function finir() {
    document.removeEventListener('visibilitychange', vis);
    const E = window.__etapes ?? [];
    const at = (l) => E.find((e) => e[0] === l)?.[1];
    const durees = E.map(([l, t], i) => [l, (E[i + 1]?.[1] ?? t) - t]);
    const debutVille = at('début de la ville'), finVille = at('Herbe et tuiles');
    const shaders = at('Préparation des shaders'), warm = at('Rendu de préchauffage'), img = at('Première image');
    const sorted = [...dts].sort((a, b) => a - b);
    const r = {
      date: new Date().toISOString().slice(0, 16).replace('T', ' '),
      palier: quality.label,
      gpu: gpuName,
      coeurs: navigator.hardwareConcurrency ?? null,
      memoire: navigator.deviceMemory ?? null,
      ecran: `${renderer.domElement.width}×${renderer.domElement.height}`,
      // temps depuis l'ouverture de la page (ms)
      script: at('script lancé'),
      carte: at('carte reçue'),
      pseudo: at('pseudo validé'),
      ville: debutVille != null && finVille != null ? finVille - debutVille : null,
      finitions: finVille != null && shaders != null ? shaders - finVille : null,
      compil: shaders != null && warm != null ? warm - shaders : null,
      prechauffe: warm != null && img != null ? img - warm : null,
      premiereImage: img != null ? img + first : null,
      imageUne: first,
      jouable: img != null && Number.isFinite(jouable) ? img + jouable : null,
      pire: sorted.length ? sorted[sorted.length - 1] : null,
      saccades: dts.filter((d) => d > 250).length,
      mediane: sorted.length ? sorted[sorted.length >> 1] : null,
      programmes: renderer.info.programs?.length ?? null,
      // préchauffe en fond (render/prechauffe.js) au moment du rapport
      fond: window.__prechauffe ? { mo: Math.round(window.__prechauffe.mo), fini: window.__prechauffe.fin ? Math.round(window.__prechauffe.fin - (img ?? 0)) : null, pire: window.__prechauffe.pire ?? null } : null,
      rendu: window.__warmStats ?? null,
      brume: window.__brume ?? null, // brume du départ (main.js : viewCap)
      caches, // fois où l'onglet est passé en arrière-plan pendant le suivi
      // les 5 pires images des 15 s (repère : ms depuis la première image)
      pires: [...pics].sort((a, b) => b[1] - a[1]).slice(0, 5),
      lentes: durees.filter(([l]) => !HORS.has(l)).sort((a, b) => b[1] - a[1]).slice(0, 8),
      // attente du pseudo (premier lancement) : comptée à part
      attente: at('pseudo validé') != null && at('pseudo demandé') != null ? at('pseudo validé') - at('pseudo demandé') : 0,
    };
    try {
      const all = lireChronos();
      all.unshift(r);
      localStorage.setItem(KEY, JSON.stringify(all.slice(0, 5)));
    } catch { /* stockage plein : tant pis */ }
    console.info('⏱️ Chargement', JSON.stringify(r));
    window.__chrono = r;
    if (montrer) afficherChronos();
  }
}

// « (+3 sh, +120 géo, +4 tex) » : ce que l'image a ajouté au GPU
function gpu(dp, dg, dx) {
  const t = [dp > 0 && `+${dp} sh`, dg > 0 && `+${dg} géo`, dx > 0 && `+${dx} tex`].filter(Boolean);
  return t.length ? ` (${t.join(', ')})` : '';
}

function texte(r) {
  const att = r.attente > 3000 ? ` (dont ${s1(r.attente)} à choisir le pseudo)` : '';
  return [
    `Chargement Lyon Arcade — ${r.date}`,
    `Appareil : ${r.gpu} · ${r.coeurs ?? '?'} cœurs · ${r.memoire ?? '?'} Go · ${r.ecran} · palier ${r.palier}`,
    `Jeu fluide à ${s1(r.jouable)}${att}, première image à ${s1(r.premiereImage)}`,
    `- page et script : ${s1(r.script)}`,
    `- carte reçue à : ${s1(r.carte)}`,
    `- construction de la ville : ${s1(r.ville)}`,
    `- finitions (herbe, tuiles) : ${s1(r.finitions)}`,
    `- compilation des shaders : ${s1(r.compil)} (${r.programmes ?? '?'} programmes au bout de 15 s)`,
    `- rendu de préchauffage : ${s1(r.prechauffe)}${r.rendu ? ` (${r.rendu.programmes} shaders, ${r.rendu.geometries} géométries, ${r.rendu.textures} textures)` : ''}`,
    `- première image : ${s1(r.imageUne)}`,
    r.fond ? `- décor préparé en fond : ${r.fond.mo} Mo, ${r.fond.fini != null ? `fini ${s1(r.fond.fini)} après la première image` : 'encore en cours au bout de 15 s'}${r.fond.pire ? ` (pire tranche ${r.fond.pire.ms} ms, ${r.fond.pire.mo} Mo, ${r.fond.pire.nom})` : ''}` : null,
    r.brume ? `- brume du départ : portée ${r.brume.depart} m, ${r.brume.levee != null ? `levée ${s1(r.brume.levee)} après la première image` : 'pas encore levée au bout de 15 s'}` : null,
    r.pires?.length ? `- images lentes (à t + s : ms) : ${r.pires.map(([t, d, dp, dg, dx]) => `${(t / 1000).toFixed(1)} : ${d}${gpu(dp, dg, dx)}`).join(' · ')}` : null,
    r.caches ? `- ⚠️ onglet passé en arrière-plan pendant la mesure (${r.caches}×) : temps caché non compté` : null,
    `- 15 s suivantes : image médiane ${r.mediane?.toFixed?.(0) ?? '—'} ms, pire ${r.pire?.toFixed?.(0) ?? '—'} ms, ${r.saccades} saccades > 250 ms`,
    `Étapes les plus lentes : ${(r.lentes ?? []).map(([l, d]) => `${l.replace(/…/g, '')} ${s1(d)}`).join(' · ')}`,
  ].filter((l) => l != null).join('\n');
}

export function afficherChronos() {
  const all = lireChronos();
  document.getElementById('chrono-panel')?.remove();
  const el = document.createElement('div');
  el.id = 'chrono-panel';
  el.dataset.noi18n = '';
  el.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:9999;max-height:82vh;overflow:auto;'
    + 'background:rgba(10,14,22,.92);color:#e8f1ff;font:13px/1.45 system-ui,sans-serif;'
    + 'border:1px solid #3b6;border-radius:10px;padding:10px 12px;white-space:pre-wrap;';
  const corps = all.length ? all.map(texte).join('\n\n') : 'Aucun chargement relevé pour l’instant (le rapport se range 15 s après l’arrivée en ville).';
  el.innerHTML = '<b>⏱️ Temps de chargement</b> (5 derniers, gardés sur cet appareil)\n\n';
  const pre = document.createElement('div');
  pre.textContent = corps;
  el.appendChild(pre);
  const bar = document.createElement('div');
  bar.style.cssText = 'margin-top:8px;display:flex;gap:8px;white-space:normal';
  bar.innerHTML = '<button data-c>📋 Copier</button><button data-x>Fermer</button>';
  el.appendChild(bar);
  for (const b of bar.querySelectorAll('button')) b.style.cssText = 'font:inherit;padding:6px 12px;border-radius:8px;border:1px solid #3b6;background:#16202e;color:#e8f1ff';
  bar.querySelector('[data-c]').onclick = async () => {
    try { await navigator.clipboard.writeText(corps); bar.querySelector('[data-c]').textContent = '✓ Copié'; }
    catch { prompt('Copie ce rapport :', corps.replace(/\n/g, ' / ')); }
  };
  bar.querySelector('[data-x]').onclick = () => el.remove();
  for (const ev of ['pointerdown', 'touchstart', 'keydown', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation());
  document.body.appendChild(el);
}
