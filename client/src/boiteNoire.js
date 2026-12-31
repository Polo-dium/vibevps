// BOÎTE NOIRE (27/12/2026, Polo : « j'ai encore eu des lags, il faut peut-être un rapport avec les véhicules »). La
// mesure de fluidité (bancPerfs.js) se fait à l'arrêt ; les à-coups arrivent en vol. Ici le jeu s'enregistre tout seul,
// tout le temps : toutes les 10 s, la fluidité avec le lieu, l'engin, la vitesse et la hauteur ; et chaque image FIGÉE
// avec ce que faisait le jeu à cet instant (partie de la boucle, animation fautive, envois à la carte graphique, morceau
// de monde qui arrivait, page cachée qui se chargeait). Le trajet passe d'une page à l'autre : tout est rangé dans le
// navigateur (`lyon_boite`), rien n'est envoyé ; ☰ → Réglages → ✈️ Boîte noire, ou menu N, pour lire et copier.
// Une page qui meurt sans prévenir (mémoire) laisse son drapeau levé : la suivante le signale.
// Coût : une vingtaine de lectures d'horloge et quelques comparaisons par image.
const CLE = 'lyon_boite', VIE = 'lyon_boite_vie', TRANCHE = 10000, GARDE = 90; // 90 tranches = 15 min de jeu
const r0 = (v) => Math.round(v), virg = (v, n = 1) => v.toFixed(n).replace('.', ',');
const lire = (k, d) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d; } catch { return d; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* plein */ } };

// ---------- partie pure (tools/test-boite.mjs)
export const seuilFige = (mediane) => Math.max(70, mediane * 2.6);
/** une image figée → d'où ça vient, en clair. i : { ms, js, parts, upd, gpu, page, evts, tas } */
export function causeDe(i) {
  if (i.page) return 'page suivante qui se charge derrière';
  const dehors = i.ms - i.js, g = i.gpu ?? [0, 0, 0];
  if (i.js > i.ms * 0.55) {
    const [nom, t] = Object.entries(i.parts ?? {}).sort((a, b) => b[1] - a[1])[0] ?? ['?', 0];
    if (nom === 'envoi du rendu') return g[0] > 0 ? 'shaders compilés pendant le dessin' : g[1] + g[2] > 3 ? 'décor envoyé à la carte graphique' : 'dessin du décor (processeur)';
    if (nom === 'animations du monde' && i.upd?.length && i.upd[0][1] > t * 0.4) return `calcul du jeu : ${i.upd[0][0]}`;
    return `calcul du jeu : ${nom}`;
  }
  if ((i.tas ?? 0) < -40) return 'ménage de la mémoire par le navigateur';
  if (g[0] > 0) return 'shaders compilés par la carte graphique';
  if (g[1] + g[2] > 3) return 'carte graphique qui avale du décor';
  return dehors > 0 ? 'hors du jeu : carte graphique ou navigateur' : 'inconnu';
}
export function resumer(D) {
  const T = D.tranches ?? [], F = D.figees ?? [], L = [], par = {};
  if (!T.length) return ['Rien d’enregistré pour l’instant : joue une minute et reviens.'];
  for (const t of T) { const k = `${t.e} · ${t.m}`, p = (par[k] ??= { s: 0, n: 0, f: 0, p95: [], js: [], pire: 0 }); p.s += t.s; p.n += t.n; p.f += t.f; p.p95.push(t.p); p.js.push(t.j); p.pire = Math.max(p.pire, t.x); }
  const moy = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  L.push('Par engin et par monde :');
  for (const [k, p] of Object.entries(par).sort((a, b) => b[1].s - a[1].s)) L.push(`  ${k} : ${r0(p.n / p.s)} i/s sur ${r0(p.s)} s, 1 image sur 20 au-delà de ${r0(moy(p.p95))} ms, calculs ${r0(moy(p.js))} ms, ${p.f} image${p.f > 1 ? 's' : ''} figée${p.f > 1 ? 's' : ''}, pire ${r0(p.pire)} ms`);
  if (F.length) {
    const c = {}; for (const f of F) { const k = causeDe(f), q = (c[k] ??= [0, 0]); q[0]++; q[1] += f.ms; }
    L.push('', 'Images figées, par cause :', ...Object.entries(c).sort((a, b) => b[1][1] - a[1][1]).map(([k, [n, ms]]) => `  ${n} × ${k} (${virg(ms / 1000)} s perdues)`));
    L.push('', 'Les pires :');
    for (const f of [...F].sort((a, b) => b.ms - a.ms).slice(0, 14)) {
      const parts = Object.entries(f.parts ?? {}).filter((p) => p[1] > 4).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, v]) => `${n} ${r0(v)}`);
      const g = f.gpu ?? [0, 0, 0], env = [g[0] > 0 && `+${g[0]} shaders`, g[1] > 0 && `+${g[1]} géométries`, g[2] > 0 && `+${g[2]} textures`].filter(Boolean);
      L.push(`  ${f.h} ${r0(f.ms)} ms · ${f.e}, ${f.m} (${f.x} ; ${f.z}) ${f.v} km/h à ${f.a} m → ${causeDe(f)}${parts.length ? ` | ${parts.join(', ')}` : ''}${env.length ? ` | ${env.join(', ')}` : ''}${f.upd?.length ? ` | ${f.upd.map(([n, v]) => `${n} ${r0(v)}`).join(', ')}` : ''}${f.scripts?.length ? ` | ${f.scripts.join(', ')}` : ''}${f.evts?.length ? ` | ${f.evts.join(', ')}` : ''}${f.dr ? ` | derrière : ${f.dr}` : ''}`);
    }
  }
  // passages lents : ce qui se passait pendant CETTE tranche-là (les images figées les plus anciennes finissent effacées)
  const lents = T.filter((t) => t.d && t.n / t.s < 30).sort((a, b) => a.n / a.s - b.n / b.s).slice(0, 14);
  if (lents.length) {
    L.push('', 'Passages lents (10 s sous 30 images par seconde) :');
    for (const t of lents) { const d = t.d, u = [d.gpu != null && `carte graphique ${r0(d.gpu)} ms`, `calculs ${r0(t.j)} ms`, `${d.ap} dessins`, d.tri != null && `${virg(d.tri / 1e6)} M triangles`, d.sh > 0 && `+${d.sh} shaders`, d.ge > 0 && `+${d.ge} géométries`, d.te > 0 && `+${d.te} textures`, d.def && `définition ×${virg(d.def, 2)}`, d.tas && `tas ${d.tas} Mo`, d.sv && `page suivante : ${d.sv}`, d.dr && `derrière : ${d.dr}`, d.c && `surtout : ${d.c}`].filter(Boolean); L.push(`  ${t.h} ${r0(t.n / t.s)} i/s · ${t.e}, ${t.m} (${t.x0 ?? '?'} ; ${t.z}) ${t.v} km/h à ${t.a} m → ${u.join(', ')}`); }
  }
  if (D.coupures?.length) L.push('', '⚠️ Page arrêtée sans prévenir (mémoire ?) :', ...D.coupures.map((c) => `  ${c.h} · ${c.e}, ${c.m} (${c.x} ; ${c.z})${c.tas ? `, tas ${c.tas} Mo` : ''}`));
  if (D.notes?.length) L.push('', 'Incidents :', ...D.notes.map((c) => `  ${c.h} · ${c.e}, ${c.m} (${c.x} ; ${c.z}) : ${c.texte}`));
  L.push('', 'Déroulé (10 s par case, images par seconde ; * = image figée) :');
  let avant = ''; for (const t of T) { const k = `${t.e} · ${t.m}`; if (k !== avant) { L.push(`  ${t.h} ${k} : `); avant = k; } L[L.length - 1] += `${r0(t.n / t.s)}${'*'.repeat(Math.min(3, t.f))} `; }
  return L;
}

// ---------- enregistreur
export function createBoiteNoire({ ctx, controls, renderer, quality, state, gpu, definition, monde, enAttente, suivante }) {
  const D = lire(CLE, { tranches: [], figees: [], coupures: [] }), info = renderer.info, B = { coupes: {} };
  const vie = lire(VIE, null); if (vie && !vie.fini && Date.now() - vie.t < 20 * 60000 && !enAttente?.()) { D.coupures = [...(D.coupures ?? []), vie].slice(-5); }
  const heure = () => new Date().toTimeString().slice(0, 8);
  const engin = () => { const v = controls.vehicle; return v ? (v.helico ? 'hélicoptère' : v.jet ? 'Rafale' : v.plane ? 'avion' : v.moto ? 'moto' : v.bike ? 'vélo' : 'voiture') : ctx.wingsuit?.vole ? 'wingsuit' : ctx.glisse?.etat?.mode === 'vol' ? 'parapente' : ctx.glisse?.etat?.mode ? 'ski' : ctx.motoneige?.enSelle ? 'motoneige' : ctx.remontees?.ride?.l ? 'téléphérique' : controls.flying ? 'jetpack' : controls.skydiving ? 'chute libre' : 'à pied'; };
  const ou = () => { const p = ctx.camera.position, v = controls.vehicle, w = controls.vitesse, y = ctx.terrainHeight?.(p.x, p.z) ?? 0; return { h: heure(), e: engin(), m: monde, x: r0(p.x), z: r0(p.z), v: r0((v ? Math.max(v.speed ?? 0, Math.hypot(w?.x ?? 0, w?.y ?? 0, w?.z ?? 0)) : Math.hypot(w?.x ?? 0, w?.z ?? 0)) * 3.6), a: r0(p.y - y) }; };
  let der = 0, deb = 0, dts = [], jss = [], t0 = 0, nf = 0, med = 17, parts = {}, gros = [], gp = [0, 0, 0], tas = 0, sauve = 0, dejaVu = null, evts = [], page = 0, scripts = [], cache = false;
  // ce que le navigateur sait des longues tâches, page cachée comprise
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.attribution?.[0]?.containerType === 'iframe' || e.name === 'same-origin-descendant' || e.name === 'same-origin-ancestor' || e.name === 'same-origin') page = Math.max(page, e.duration); }).observe({ type: 'longtask' }); } catch { /* absent */ }
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (e.duration < 90) continue; const s = [...(e.scripts ?? [])].sort((a, b) => b.duration - a.duration).filter((q) => q.duration > 25).slice(0, 2).map((q) => `${(q.sourceURL ?? '').split('/').pop().split('?')[0] || q.invokerType}:${q.sourceCharPosition ?? ''} ${r0(q.duration)}${q.windowAttribution && q.windowAttribution !== 'self' ? ' (autre page)' : ''}`); const f = D.figees.at(-1); if (f && s.length && Math.abs(f.fin - (e.startTime + e.duration)) < 400) f.scripts = s; } }).observe({ type: 'long-animation-frame' }); } catch { /* absent */ }
  // CE QUE FAIT LA PAGE CACHÉE : elle le dit à chaque étape (cadre.js ; elle vit parfois dans un autre processus) ; noté sur chaque image figée du monde visible
  let derriere = null; try { new BroadcastChannel('lyon-attente').onmessage = (m) => { derriere = m.data || null; }; } catch { /* absent */ }
  document.addEventListener('visibilitychange', () => { cache = true; });
  addEventListener('pagehide', () => { ranger(); ecrire(VIE, { fini: 1, t: Date.now() }); });
  const sondes = () => ({ alpes: ctx.alpes?.etat, 'carreaux des Alpes': ctx.alpes?.stats ? ctx.alpes.prets : 0, 'pays de Lyon': ctx.couronne?.etat, 'Monts d’Or': ctx.orDansLyon?.etat, définition: definition?.(), palier: quality.label, 'monde suivant isolé': ctx.versChamonix?.isole, 'page suivante': suivante?.() ?? null });
  function ranger() { if (enAttente?.()) return; D.tranches = D.tranches.slice(-GARDE); D.figees = D.figees.slice(-120); ecrire(CLE, D); }
  // temps passé par la carte graphique, une image sur vingt (l'extension manque sur certains navigateurs : la ligne n'y est pas)
  const gl = renderer.getContext?.(), chrono = gl?.getExtension?.('EXT_disjoint_timer_query_webgl2'); let question = null, posee = false, tics = 0, gpus = [], sommes = [0, 0, 0], ap = 0, tri = 0, causes = {};
  let nap = 0, ntri = 0; const compter = info.update; if (compter) info.update = (n, mode, inst) => { nap++; if (mode === 4) ntri += (n / 3) * inst; compter(n, mode, inst); };
  const demander = () => { if (!chrono || question || ++tics % 20 || gl.isContextLost()) return; question = gl.createQuery(); if (!question) return; gl.beginQuery(chrono.TIME_ELAPSED_EXT, question); posee = true; };
  const repondre = () => { if (posee) { gl.endQuery(chrono.TIME_ELAPSED_EXT); posee = false; return; } if (!question) return; if (gl.isContextLost()) { question = null; return; } if (!gl.getQueryParameter(question, gl.QUERY_RESULT_AVAILABLE)) return; if (!gl.getParameter(chrono.GPU_DISJOINT_EXT)) gpus.push(gl.getQueryParameter(question, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(question); question = null; };
  const noms = new WeakMap(); // animation → étape de construction où elle est née + sa place
  const nommer = (f) => noms.get(f) ?? (noms.set(f, `#${ctx.updatables.indexOf(f)} ${f.nomBoite ?? ''}[${String(f).replace(/\s+/g, ' ').slice(0, 46)}]`), noms.get(f));
  B.animer = (dt) => { for (const f of ctx.updatables) { const a = performance.now(); f(dt); const d = performance.now() - a; if (d > 3) gros.push([f, d]); } };
  B.marque = (nom) => {
    const t = performance.now(); if (nom) { parts[nom] = (parts[nom] ?? 0) + t - der; der = t; if (nom === 'envoi du rendu') { B.js = t - deb; repondre(); } return; }
    // nouvelle image : celle d'avant est finie
    if (deb && !cache && !enAttente?.()) {
      const ms = t - deb, js = B.js ?? 0; dts.push(ms); jss.push(js);
      repondre(); ap = Math.max(ap, nap); tri = Math.max(tri, ntri); nap = ntri = 0;
      const P = info.programs?.length ?? 0, G = info.memory.geometries, X = info.memory.textures;
      const S = sondes(); if (dejaVu) for (const k in S) if (S[k] !== dejaVu[k]) evts.push([t, `${k} : ${S[k] ?? 'non'}`]); dejaVu = S; while (evts.length && t - evts[0][0] > 1500) evts.shift();
      if (ms > seuilFige(med) && t > 12000) {
        nf++; const m = performance.memory ? performance.memory.usedJSHeapSize / 1e6 : 0;
        const f = { ...ou(), ms, js, fin: t, parts, upd: gros.sort((a, b) => b[1] - a[1]).slice(0, 3).map(([q, v]) => [nommer(q), v]), gpu: [P - gp[0], G - gp[1], X - gp[2]], evts: evts.map((e) => e[1]).slice(-4), dr: derriere, page: page > ms * 0.5 && js < ms * 0.4 ? r0(page) : 0, tas: tas ? r0(m - tas) : 0 };
        const c0 = causeDe(f); causes[c0] = (causes[c0] ?? 0) + ms;
        // la tâche longue d'une autre page n'est connue qu'après coup
        page = 0; setTimeout(() => { if (page > f.ms * 0.4 && f.js < f.ms * 0.5) f.page = r0(page); }, 120);
        D.figees.push(f); if (D.figees.length > 150) { const s = [...D.figees].sort((a, b) => b.ms - a.ms).slice(0, 110); D.figees = D.figees.filter((q) => s.includes(q)); }
      }
      for (const [i, v] of [P, G, X].entries()) if (v > gp[i]) sommes[i] += v - gp[i];
      gp = [P, G, X]; if (dts.length % 30 === 0) tas = performance.memory ? performance.memory.usedJSHeapSize / 1e6 : 0;
      if (t - t0 > TRANCHE && dts.length) {
        const s = [...dts].sort((a, b) => a - b); med = s[s.length >> 1];
        const lent = (dts.length / (t - t0)) * 1000 < 30, tg = [...gpus].sort((a, b) => a - b); // (le détail n'est gardé que pour les passages lents)
        const d = lent ? { ap, tri: tri || null, gpu: tg.length ? tg[tg.length >> 1] : null, sh: sommes[0], ge: sommes[1], te: sommes[2], tas: performance.memory ? r0(performance.memory.usedJSHeapSize / 1e6) : 0, def: definition?.(), sv: suivante?.() ?? null, dr: derriere, c: Object.entries(causes).sort((a, b) => b[1] - a[1])[0]?.[0] } : undefined, O = ou();
        gpus = []; sommes = [0, 0, 0]; ap = tri = 0; causes = {};
        if (t0) D.tranches.push({ ...O, x0: O.x, d, s: (t - t0) / 1000, n: dts.length, p: s[Math.floor(s.length * 0.95)], x: s.at(-1), j: jss.reduce((a, b) => a + b, 0) / jss.length, f: nf });
        dts = []; jss = []; nf = 0; t0 = t; if (D.tranches.length > GARDE + 10) D.tranches.splice(0, 10);
        if (t - sauve > 15000) { sauve = t; ranger(); ecrire(VIE, { ...ou(), t: Date.now(), tas: r0(tas) }); }
      }
      t0 ||= t;
    } else if (cache && !document.hidden) { cache = false; t0 = t; dts = []; jss = []; }
    deb = der = t; parts = {}; gros = []; B.js = 0; demander();
  };
  B.entrer = () => { Object.assign(D, lire(CLE, D)); deb = 0; t0 = 0; gp = [renderer?.info.programs?.length ?? 0, renderer?.info.memory.geometries ?? 0, renderer?.info.memory.textures ?? 0]; }; // (page chargée cachée : le trajet a continué sans elle)
  B.ranger = ranger; B.donnees = D;
  B.texte = () => {
    const b = renderer.domElement; return [`Boîte noire Lyon Arcade — ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`, `Appareil : ${gpu?.()} · ${navigator.hardwareConcurrency ?? '?'} cœurs · ${navigator.deviceMemory ?? '?'} Go · palier ${quality.label} · image ${b.width}×${b.height} · définition ×${virg(definition?.() ?? 1, 2)}${performance.memory ? ` · tas ${r0(performance.memory.usedJSHeapSize / 1e6)} Mo` : ''}`, ...resumer(D)].join('\n');
  };
  /** un incident à garder dans le rapport, même sans image figée (10 au plus) */
  B.noter = (texte) => { D.notes = [...(D.notes ?? []), { ...ou(), texte }].slice(-10); ranger(); };
  B.effacer = () => { D.tranches = []; D.figees = []; D.coupures = []; D.notes = []; ranger(); };
  B.ouvrir = () => {
    document.getElementById('boite-noire')?.remove(); ranger(); state.overlayOpen = true;
    const el = document.createElement('div'); el.id = 'boite-noire'; el.dataset.noi18n = '';
    el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:8px;width:min(760px,calc(100vw - 16px));z-index:9999;max-height:88vh;overflow:auto;background:rgba(10,14,22,.95);color:#e8f1ff;font:14px/1.45 system-ui,sans-serif;border:1px solid #3b6;border-radius:12px;padding:12px 14px;pointer-events:auto;touch-action:pan-y;user-select:text';
    for (const e of ['pointerdown', 'touchstart', 'touchmove', 'keydown', 'wheel', 'mousedown', 'click']) el.addEventListener(e, (q) => q.stopPropagation());
    const txt = B.texte(), fermer = () => { el.remove(); state.overlayOpen = false; };
    el.innerHTML = '<b>✈️ Boîte noire</b> — les 15 dernières minutes, gardées sur cet appareil<div class="bn" style="display:flex;flex-wrap:wrap;gap:8px;margin:10px 0"></div><pre style="white-space:pre-wrap;font:12px/1.5 ui-monospace,monospace;margin:0"></pre>';
    el.querySelector('pre').textContent = txt;
    for (const [n, f] of [['📋 Copier', async (b) => { try { await navigator.clipboard.writeText(txt); b.textContent = '✓ Copié'; } catch { prompt('Copie ce rapport :', txt.replace(/\n/g, ' / ')); } }], ['🗑️ Repartir de zéro', () => { B.effacer(); fermer(); }], ['Fermer', fermer]]) {
      const b = document.createElement('button'); b.textContent = n; b.style.cssText = 'font:inherit;padding:9px 14px;border-radius:9px;border:1px solid #3b6;background:#16202e;color:#e8f1ff;cursor:pointer'; b.onclick = () => f(b); el.querySelector('.bn').append(b);
    }
    document.body.appendChild(el);
  };
  addEventListener('lyon:boite', B.ouvrir);
  return B;
}
