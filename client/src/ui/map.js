import { state } from '../state.js';
import { tr } from '../i18n.js';
import { riverCx, riverHalf } from '../world/layout.js';
import { audio } from '../audio.js';
import { QUARTIERS } from '../../../shared/quartiers.js';
import { ROAD_M, streetIndex } from './mapGeo.js';
import { createGpsProgress, listActivities, mapSize, GPS_NOTICE, GPS_UNLOCK } from './phoneGps.js';
import './phoneGps.css';
import { creerCarteAlpes, LARGE, CREDIT, km } from './carteAlpes.js';

// CARTE DE LYON (touche M) — refaite le 17/12/2026 (Polo : « comme un Google
// Maps ») : plein écran, on la DÉPLACE au doigt / à la souris et on ZOOME
// partout (molette centrée sous le curseur, pincement, +/−), vraies emprises
// des immeubles, rues à leur largeur, parcs, eau du masque du jeu (la Saône
// ne s'arrête plus au milieu), NOMS DES RUES le long des rues, ponts et
// montées, arrêts de tram. RECHERCHE (lieux, quartiers, rues, ponts,
// arrêts ; un lieu pas encore découvert n'est montré qu'à peu près),
// GUIDAGE à pied le long des rues (world/guide.js), point de RENDEZ-VOUS
// partagé avec son crew (ou avec tout le monde sans crew).
// Les POI se révèlent toujours en s'en approchant (localStorage).
// Géométrie : ctx.mapGeo (ui/mapGeo.js) ; ville procédurale = repli sur les
// colliders. Couche fixe (sol, eau, rues, immeubles, noms) dessinée dans un
// canevas à part, refaite quand la vue change (déformée en attendant si elle
// coûte cher) ; repères et joueurs par-dessus à chaque image.

const LS_KEY = 'vibevps_pois';
const DISCOVER_R = 26; // distance de découverte (mètres)
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-'’·_]/g, ' ').replace(/\s+/g, ' ').trim();
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

export function createPoiMap(ctx, { getPlayer, getOthers, onToast, onPing }) {
  let found = new Set();
  try { found = new Set(JSON.parse(localStorage.getItem(LS_KEY) || '[]')); } catch { /* stockage vierge */ }
  const save = () => { try { localStorage.setItem(LS_KEY, JSON.stringify([...found])); } catch { /* plein */ } };

  const store = { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) };
  const gps = createGpsProgress(store, () => state.auth?.id);
  const taille = mapSize(store); // plein écran ou téléphone : le dernier choix est retenu
  const overlay = document.createElement('div');
  overlay.id = 'map-overlay';
  overlay.className = 'hidden';
  overlay.innerHTML = `
    <div id="map-frame">
      <div id="map-title"><b>🗺️ ${{ montsdor: 'MONTS D’OR', chamonix: 'CHAMONIX', route: 'ROUTE DES ALPES', ciel: 'LES ALPES', foret: 'LE VAL' }[ctx.ville] ?? 'LYON'}</b> <span id="map-count"></span>
        <div id="map-search"><input id="map-q" type="search" placeholder="Rechercher un lieu, une rue, un quartier…" autocomplete="off"><div id="map-res" class="hidden"></div></div>
        <span id="map-zoom-btns"><button id="map-me" title="Recentrer sur moi">◎</button><button id="map-qz" title="Guerre des quartiers">🏴</button><button id="map-zo">−</button><button id="map-zi">+</button><button id="map-x" title="Fermer (M)">✕</button></span>
      </div>
      <div id="phone-nav"><button id="phone-size">Agrandir</button><button id="phone-act" aria-expanded="false">Activités</button><button id="phone-glasses"></button></div>
      <div id="map-wrap"><canvas id="map-canvas"></canvas><section id="phone-activities" class="hidden" aria-label="Activités"></section>
        <button id="map-lyon" class="hidden">🦁 Cap sur Lyon</button>
        <div id="map-sel" class="hidden"><span id="map-sel-t"></span><button id="map-go">🧭 Guider</button><button id="map-rdv">📍 RDV</button><button id="map-sel-x">✕</button></div>
      </div>
      <div id="map-hint">Glisse pour te déplacer · pince ou molette pour zoomer · touche un endroit pour le guidage ou un rendez-vous · M ou Échap pour fermer</div>
    </div>`;
  document.body.appendChild(overlay);
  const canvas = overlay.querySelector('#map-canvas');
  const wrap = overlay.querySelector('#map-wrap');
  const countEl = overlay.querySelector('#map-count');
  const qEl = overlay.querySelector('#map-q'), resEl = overlay.querySelector('#map-res');
  const selEl = overlay.querySelector('#map-sel'), selT = overlay.querySelector('#map-sel-t');
  const rdvBtn = overlay.querySelector('#map-rdv');
  const frameEl = overlay.querySelector('#map-frame');
  const activities = overlay.querySelector('#phone-activities');
  const actBtn = overlay.querySelector('#phone-act');
  const glassesBtn = overlay.querySelector('#phone-glasses');
  const sizeBtn = overlay.querySelector('#phone-size');
  function refreshPhone() {
    const p = gps.snapshot();
    glassesBtn.disabled = !p.unlocked;
    glassesBtn.textContent = p.unlocked ? (p.glasses ? 'Lunettes : ON' : 'Lunettes : OFF') : `Lunettes : ${p.count}/${GPS_UNLOCK}`;
  }
  function showActivities(show) {
    activities.classList.toggle('hidden', !show);
    actBtn.setAttribute('aria-expanded', String(show));
    if (!show) return;
    activities.replaceChildren();
    const p = getPlayer();
    const montre = (poi) => {
      const h = hash(poi.id), a = (h % 628) / 100, d = found.has(poi.id) ? 0 : 25 + (h % 50);
      return { x: poi.x + Math.cos(a) * d, z: poi.z + Math.sin(a) * d };
    };
    const groups = listActivities(ctx.pois ?? [], p, montre);
    for (const [category, pois] of groups) {
      const h = document.createElement('h3'); h.textContent = category; activities.append(h);
      for (const poi of pois) {
        const known = found.has(poi.id) || poi.connu, { x, z } = montre(poi);
        const b = document.createElement('button');
        b.textContent = `${poi.emoji ?? '📍'} ${tr(poi.nom)}${known ? '' : ' · à découvrir'}`;
        if (p) {
          const m = Math.hypot(x - p.x, z - p.z), s = document.createElement('b');
          s.textContent = m > 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`;
          b.append(s);
        }
        b.addEventListener('click', () => {
          showActivities(false); centerOn(x,z,known ? .6 : 1.4);
          select({ x,z,label: tr(poi.nom),r:known ? 0 : 110, gpsId: 'poi:'+poi.id });
        });
        activities.append(b);
      }
    }
    if (!groups.size) activities.textContent = 'Aucune activité répertoriée ici.';
  }
  sizeBtn.addEventListener('click', () => { // plein écran ⇄ téléphone pliable
    const tel = hote != null; toggle(false); taille.set(!tel); toggle(true);
  });
  actBtn.addEventListener('click', () => showActivities(activities.classList.contains('hidden')));
  glassesBtn.addEventListener('click', () => {
    const on = gps.setGlasses(!gps.snapshot().glasses);
    ctx.guide?.setGlasses(on);
    refreshPhone();
  });
  overlay.addEventListener('click', (e) => { if (e.target === overlay) toggle(false); });
  for (const ev of ['keydown', 'keyup', 'keypress']) qEl.addEventListener(ev, (e) => { if (e.code !== 'Escape') e.stopPropagation(); });

  // --- Vue : centre (m) et mètres par pixel CSS -----------------------------------
  const B = () => (ctx.mapGeo?.bound ?? ctx.worldBound ?? 140) + 10;
  let W = 600, H = 400, dpr = 1;
  const v = { cx: 0, cz: 0, mpp: 2 };
  const alpes = creerCarteAlpes(ctx); // (au-delà de la ville : photo aérienne et grands noms)
  const bords = () => alpes.etendue() ?? { x0: -B(), z0: -B(), x1: B(), z1: B() };
  const maxMpp = () => { const e = bords(); return Math.max((e.x1 - e.x0) / W, (e.z1 - e.z0) / H) * 1.05; };
  const loinDeTout = (p) => ctx.ville === 'ciel' || (!!alpes.etendue() && Math.max(Math.abs(p.x), Math.abs(p.z)) > B() * 1.15);
  function clampView() {
    v.mpp = Math.max(0.12, Math.min(maxMpp(), v.mpp));
    const e = bords();
    const borner = (c, a, b, d) => (b - a < 2 * d ? (a + b) / 2 : Math.max(a + d, Math.min(b - d, c))), large = !!alpes.etendue(); // (la grande carte ne montre pas de vide au-delà de ses bords)
    v.cx = borner(v.cx, e.x0, e.x1, large ? (W / 2) * v.mpp : 0);
    v.cz = borner(v.cz, e.z0, e.z1, large ? (H / 2) * v.mpp : 0);
  }
  const sx = (x) => W / 2 + (x - v.cx) / v.mpp;
  const sz = (z) => H / 2 + (z - v.cz) / v.mpp;
  const wx = (px) => v.cx + (px - W / 2) * v.mpp;
  const wz = (py) => v.cz + (py - H / 2) * v.mpp;
  function zoomAt(f, px = W / 2, py = H / 2) {
    const x = wx(px), z = wz(py);
    v.mpp /= f;
    clampView();
    v.cx = x - (px - W / 2) * v.mpp;
    v.cz = z - (py - H / 2) * v.mpp;
    clampView();
    changed();
  }
  function centerOn(x, z, mpp) {
    v.cx = x; v.cz = z;
    if (mpp) v.mpp = mpp;
    clampView();
    changed();
  }

  // --- Entrées : glisser, pincer, molette, toucher --------------------------------
  const ptrs = new Map(), ici = (e) => ({ x: e.offsetX, y: e.offsetY }); // (repère de la page, juste même inclinée dans le téléphone)
  let drag = null, pinch = null, tapStart = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, ici(e));
    if (ptrs.size === 1) {
      drag = { ...ici(e), cx: v.cx, cz: v.cz };
      tapStart = { ...ici(e), t: performance.now() };
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mpp: v.mpp, x: wx(mx), z: wz(my) };
      drag = null; tapStart = null;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    const q = ici(e); ptrs.set(e.pointerId, q);
    if (pinch && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      v.mpp = pinch.mpp * pinch.d / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
      clampView();
      v.cx = pinch.x - (mx - W / 2) * v.mpp;
      v.cz = pinch.z - (my - H / 2) * v.mpp;
      clampView();
      changed();
    } else if (drag) {
      v.cx = drag.cx - (q.x - drag.x) * v.mpp;
      v.cz = drag.cz - (q.y - drag.y) * v.mpp;
      clampView();
      changed();
    }
  });
  const up = (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    const q = ici(e);
    if (tapStart && ptrs.size === 0 && Math.hypot(q.x - tapStart.x, q.y - tapStart.y) < 8 && performance.now() - tapStart.t < 600) tap(q.x, q.y);
    if (ptrs.size < 2) pinch = null;
    if (ptrs.size === 1) { const [p] = [...ptrs.values()]; drag = { x: p.x, y: p.y, cx: v.cx, cz: v.cz }; } else drag = null;
    tapStart = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomAt(e.deltaY < 0 ? 1.25 : 1 / 1.25, e.offsetX, e.offsetY);
  }, { passive: false });
  frameEl.querySelector('#map-zi').addEventListener('click', () => zoomAt(1.6));
  frameEl.querySelector('#map-zo').addEventListener('click', () => zoomAt(1 / 1.6));
  frameEl.querySelector('#map-x').addEventListener('click', () => toggle(false));
  frameEl.querySelector('#map-me').addEventListener('click', () => { const p = getPlayer(); if (p) centerOn(p.x, p.z, loinDeTout(p) ? Math.min(v.mpp, 60) : Math.min(v.mpp, 1.2)); });
  const lyonBtn = overlay.querySelector('#map-lyon');
  lyonBtn.addEventListener('click', () => { const l = alpes.lieux().find((q) => q.nom === 'Lyon'); if (!l) return; ctx.guide?.go({ x: l.x, z: l.z, label: 'Lyon', phone: true, glasses: gps.snapshot().glasses }); onToast?.('🧭 Cap sur Lyon : suis le repère doré de la boussole'); toggle(false); });
  frameEl.querySelector('#map-qz').addEventListener('click', () => { toggle(false); ctx.quartiers?.open(); });

  // --- Sélection : lieu touché ou trouvé ------------------------------------------
  let sel = null; // { x, z, label, r (cercle approximatif) }
  function select(s) {
    sel = s;
    selEl.classList.toggle('hidden', !s);
    if (s) {
      const p = getPlayer();
      const d = p ? Math.hypot(s.x - p.x, s.z - p.z) : 0;
      selT.textContent = `${s.label}${s.r ? ' (à peu près)' : ''} · ${km(d)}`;
      frameEl.querySelector('#map-go').textContent = ctx.voyages?.vers(s.x, s.z) ? '⚡ Y aller' : '🧭 Guider'; // (trop loin à pied : voyages.js)
      rdvBtn.textContent = ctx.myCrew?.() ? '📍 RDV crew' : '📍 RDV';
    }
    draw();
  }
  function tap(px, py) {
    // un lieu découvert sous le doigt ?
    for (const poi of ctx.pois ?? []) {
      if (!found.has(poi.id)) continue;
      if (Math.hypot(sx(poi.x) - px, sz(poi.z) - py) < 16) { select({ x: poi.x, z: poi.z, label: `${poi.emoji} ${tr(poi.nom)}` }); return; }
    }
    const l = alpes.sous(px, py, sx, sz, v.mpp); if (l) { select({ x: l.x, z: l.z, label: `${l.im ?? (l.mont ? '⛰️' : '🏘️')} ${l.nom}` }); return; }
    const x = wx(px), z = wz(py);
    select({ x, z, label: streetNear(x, z) ?? 'Point choisi' });
  }
  frameEl.querySelector('#map-sel-x').addEventListener('click', () => select(null));
  frameEl.querySelector('#map-go').addEventListener('click', () => {
    if (!sel) return;
    const loin = ctx.voyages?.vers(sel.x, sel.z); if (loin) { toggle(false); ctx.voyages.aller(loin); return; }
    if (!ctx.guide) return;
    ctx.guide.go({ x: sel.x, z: sel.z, label: sel.label.replace(/ \(à peu près\)$/, ''), phone: true, glasses: gps.snapshot().glasses });
    const unlocked = gps.record(sel.gpsId);
    refreshPhone();
    onToast?.(unlocked ? GPS_NOTICE : `🧭 Guidage : ${sel.label}`);
    toggle(false);
  });
  rdvBtn.addEventListener('click', () => {
    if (!sel || !onPing) return;
    onPing(sel.x, sel.z, { crew: Boolean(ctx.myCrew?.()) });
    select(null);
  });

  // --- Recherche --------------------------------------------------------------------
  let streets = null;
  function results(q) {
    const n = norm(q);
    if (n.length < 2) return [];
    streets ??= ctx.mapGeo ? streetIndex(ctx.mapGeo) : [];
    const out = [];
    const score = (nom, extra = '') => {
      const s = norm(nom + ' ' + extra);
      if (s.startsWith(n)) return 3;
      if (s.includes(' ' + n)) return 2;
      return s.includes(n) ? 1 : 0;
    };
    for (const poi of ctx.pois ?? []) {
      const sc = score(poi.nom, poi.id + (/sarra|velo|race|course/i.test(poi.id) ? ' course depart' : ''));
      if (!sc) continue;
      const known = found.has(poi.id) || poi.connu;
      // pas encore découvert : seulement « par ici » (décalé, cercle de 110 m)
      const h = hash(poi.id), a = (h % 628) / 100, d = known ? 0 : 25 + (h % 50);
      out.push({ sc: sc + 0.5, label: `${poi.emoji} ${tr(poi.nom)}`, gpsId: 'poi:'+poi.id, kind: known ? 'lieu' : 'à découvrir', x: poi.x + Math.cos(a) * d, z: poi.z + Math.sin(a) * d, r: known ? 0 : 110 });
    }
    if (!ctx.ville) for (const q2 of QUARTIERS) {
      const sc = score(q2.nom);
      if (sc) out.push({ sc: sc + 0.3, label: `🏘️ ${q2.nom}`, gpsId: 'quartier:'+q2.nom, kind: 'quartier', x: q2.x, z: q2.z, mpp: 2.2 });
    }
    for (const l of [...alpes.locaux(), ...alpes.lieux()]) { const sc = score(l.nom); if (sc) out.push({ sc: sc + 0.4, label: `${l.mont ? '⛰️' : '🏘️'} ${l.nom}`, kind: l.mont ? `${Math.round(l.alt)} m` : 'ville', x: l.x, z: l.z, mpp: Math.hypot(l.x, l.z) > B() ? 60 : 4 }); }
    const KIND = { rue: '🛣️', pont: '🌉', 'montée': '🪜', tram: '🚋' };
    for (const s of streets) {
      const sc = score(s.nom);
      if (sc) out.push({ sc, label: `${KIND[s.kind]} ${s.kind === 'tram' ? `Arrêt ${s.nom}` : s.nom}`, gpsId: s.kind+':'+s.nom, kind: s.kind, x: s.x, z: s.z });
    }
    out.sort((a, b) => b.sc - a.sc || a.label.localeCompare(b.label));
    const seen = new Set();
    return out.filter((r) => !seen.has(r.label) && seen.add(r.label)).slice(0, 8);
  }
  let res = [];
  qEl.addEventListener('input', () => {
    res = results(qEl.value);
    resEl.innerHTML = res.map((r, i) => `<button data-i="${i}">${r.label}<small>${r.kind}</small></button>`).join('') ||
      (norm(qEl.value).length >= 2 ? '<p>Rien trouvé.</p>' : '');
    resEl.classList.toggle('hidden', !resEl.innerHTML);
  });
  resEl.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    const r = res[Number(b.dataset.i)];
    resEl.classList.add('hidden');
    qEl.blur();
    showActivities(false);
    centerOn(r.x, r.z, r.mpp ?? (r.r ? 1.4 : 0.6));
    select({ x: r.x, z: r.z, label: r.label, r: r.r, gpsId: r.gpsId });
  });
  qEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && res[0]) resEl.querySelector('button')?.click();
  });

  // nom de la rue la plus proche d'un point (sélection)
  function streetNear(x, z) {
    const R = ctx.mapGeo?.roads;
    if (!R) return null;
    let best = null, bd = 30;
    for (let i = 0; i < R.n; i++) {
      if (!R.names[i]) continue;
      const b = R.box;
      if (x < b[i * 4] - bd || x > b[i * 4 + 2] + bd || z < b[i * 4 + 1] - bd || z > b[i * 4 + 3] + bd) continue;
      for (let k = R.st[i]; k + 3 < R.st[i + 1]; k += 2) {
        const ax = R.xy[k], az = R.xy[k + 1], dx = R.xy[k + 2] - ax, dz = R.xy[k + 3] - az;
        const l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
        if (d < bd) { bd = d; best = R.names[i]; }
      }
    }
    return best;
  }

  // --- Ouverture ------------------------------------------------------------------
  let open = false, hote = null, vol = 0, cadrer = false; // hote : la page du téléphone pliable (ui/telephone.js) ; null : plein écran
  ctx.closeMap = () => toggle(false);
  function toggle(force) {
    if (ctx.pasDeCarte && !open) { ctx.notify?.(ctx.pasDeCarte, 3500); return; } // (le val des Veilleurs)
    const T = ctx.telephone; if (T && (hote || (taille.get() && !open))) return T.carte(force);
    ouvrir(force ?? !open);
  }
  function ouvrir(show, dans = null) {
    if (show === open && dans === hote) return;
    open = show; if (show) hote = dans; vol++;
    frameEl.classList.toggle('dans-tel', !!hote); sizeBtn.textContent = hote ? '⛶ Plein écran' : '📱 Téléphone';
    if (open) (hote ?? overlay).append(frameEl);
    overlay.classList.toggle('hidden', !open || !!hote);
    if (!hote) state.overlayOpen = open;
    if (open) {
      { const p = getPlayer(), l = alpes.lieux().find((q) => q.nom === 'Lyon'); lyonBtn.classList.toggle('hidden', !(p && l && Math.hypot(p.x - l.x, p.z - l.z) > 9000)); }
      refreshPhone();
      showActivities(false);
      if (!hote) document.exitPointerLock?.();
      resize();
      const p = getPlayer();
      // à l'ouverture : centrée sur soi, le quartier autour (≈ 1,3 km)
      if (p && !sel) { v.cx = p.x; v.cz = p.z; v.mpp = largeur(p) / Math.min(W, H); clampView(); cadrer = !!hote && !wrap.clientWidth; } // (téléphone encore plié : cadrée quand la page a sa taille)
      changed(true);
      loop();
    } else { resEl.classList.add('hidden'); hote = null; }
  }
  /** ce qu'on voit à l'ouverture (m) : le quartier, la vallée, ou le pays entier quand on est en l'air au milieu des Alpes */
  const largeur = (p) => (p && loinDeTout(p) ? 70000 : ctx.montagne && ctx.ville !== 'montsdor' ? 4000 : hote ? 900 : 1300);
  /** la carte glisse toute seule jusqu'à un endroit (un passant le montre sur ton téléphone) et y pose l'épingle */
  function voler(s, ms = 1900) {
    const a = { ...v }, moi = ++vol, t0 = performance.now(), loin = Math.max(v.mpp, Math.hypot(s.x - v.cx, s.z - v.cz) / Math.min(W, H) * 1.3); select(null);
    return new Promise((ok) => { const pas = () => {
      if (moi !== vol || !open) return ok(false); const u = Math.min(1, (performance.now() - t0) / ms), k = u * u * (3 - 2 * u), m = Math.sin(Math.PI * u);
      v.cx = a.cx + (s.x - a.cx) * k; v.cz = a.cz + (s.z - a.cz) * k; v.mpp = Math.exp(Math.log(a.mpp) * (1 - k) + Math.log(0.8) * k) * (1 - m) + loin * m; clampView(); changed();
      if (u < 1) requestAnimationFrame(pas); else { changed(true); select(s); audio.click?.(); ok(true); } }; pas(); });
  }
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM' && !state.chatOpen && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '')) {
      if (open) toggle(hote && !state.overlayOpen ? true : false); // (téléphone tenu bas : on le lève)
      else if (!state.overlayOpen) toggle(true);
    }
    if (e.code === 'Escape' && open && state.overlayOpen) toggle(false);
  });
  window.addEventListener('resize', () => { if (open) { resize(); changed(true); } });
  function resize() {
    W = Math.max(200, wrap.clientWidth);
    H = Math.max(200, wrap.clientHeight);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
    base.width = W * dpr; base.height = H * dpr;
  }

  // --- Couche fixe ------------------------------------------------------------------
  const base = document.createElement('canvas');
  window.addEventListener('lyon:gpu-rendu', () => { baseView = null; if (open) renderBase(); });
  let baseView = null, baseCost = 0, baseTimer = 0, fallbackBld = null;
  function changed(now) {
    if (!open) return;
    clearTimeout(baseTimer);
    if (now || baseCost < 14) renderBase();
    else baseTimer = setTimeout(renderBase, 120);
    draw();
  }
  // EAU en vecteur, tracée UNE fois depuis le masque du jeu (le même que dans
  // le monde) par carrés marchants (coins à 45°), en coordonnées monde :
  // nette à tous les zooms (le dessin en image floutait les berges)
  function* waterSteps(out) {
    const M = ctx.waterMask ?? ctx.mapGeo?.eau; // (Monts d'Or : masque pour la carte seule)
    if (!M?.grid || typeof Path2D === 'undefined') return;
    const { n, res, bound, grid } = M;
    const at = (r, c) => (r >= 0 && c >= 0 && r < n && c < n && grid[r * n + c] === 1 ? 1 : 0);
    const path = new Path2D();
    const X = (c) => -bound + (c + 0.5) * res, Z = (r) => -bound + (r + 0.5) * res;
    const P = [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]]; // TL T TR R BR B BL L
    const CASES = { 1: [7, 5, 6], 2: [5, 3, 4], 3: [7, 3, 4, 6], 4: [1, 2, 3], 5: [7, 1, 2, 3, 5, 6], 6: [1, 2, 4, 5], 7: [7, 1, 2, 4, 6],
      8: [0, 1, 7], 9: [0, 1, 5, 6], 10: [0, 1, 3, 4, 5, 7], 11: [0, 1, 3, 4, 6], 12: [0, 2, 3, 7], 13: [0, 2, 3, 5, 6], 14: [0, 2, 4, 5, 7] };
    for (let r = -1; r < n; r++) {
      let run = -2;
      for (let c = -1; c <= n; c++) {
        const k = c < n ? (at(r, c) << 3) | (at(r, c + 1) << 2) | (at(r + 1, c + 1) << 1) | at(r + 1, c) : 0;
        if (k === 15) { if (run < -1) run = c; continue; }
        if (run >= -1) { path.rect(X(run), Z(r), (c - run) * res, res); run = -2; }
        const poly = CASES[k];
        if (!poly) continue;
        poly.forEach((i, j) => {
          const x = X(c) + P[i][0] * res, z = Z(r) + P[i][1] * res;
          j ? path.lineTo(x, z) : path.moveTo(x, z);
        });
        path.closePath();
      }
      if (r % 40 === 0) yield;
    }
    out.water = { path };
  }
  // VUE D'ENSEMBLE des immeubles : une image de toute la ville (2 048 px),
  // dessinée par tranches pendant le jeu — dézoomée, la carte la pose au lieu
  // de 20 000 polygones (3 s par image en rendu logiciel)
  function* overviewSteps(out) {
    const G = ctx.mapGeo;
    const S = 2048, b = G.bound + 10, k = S / (2 * b);
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, S / 2, S / 2);
    g.fillStyle = '#2f3a48';
    const P = G.bld;
    for (let i0 = 0; i0 < P.n; i0 += 600) {
      g.beginPath();
      for (let i = i0; i < Math.min(P.n, i0 + 600); i++) {
        const a = P.st[i], e = P.st[i + 1];
        g.moveTo(P.xy[a], P.xy[a + 1]);
        for (let q = a + 2; q < e; q += 2) g.lineTo(P.xy[q], P.xy[q + 1]);
        g.closePath();
      }
      g.fill();
      yield;
    }
    out.overview = { c, b };
  }
  const prep = {};
  let prepIt = null;
  function prepare(deadline) {
    if (!ctx.mapGeo && !ctx.waterMask) return false;
    prepIt ??= (function* () { yield* alpes.cuireRelief(); yield* waterSteps(prep); if (ctx.mapGeo) yield* overviewSteps(prep); })();
    const end = performance.now() + deadline;
    while (performance.now() < end) {
      if (prepIt.next().done) { prepIt = 'fini'; return true; }
    }
    return false;
  }
  // préparation en tâche de fond, 30 s après l'arrivée, par tranches de 6 ms
  const idle = window.requestIdleCallback ?? ((f) => setTimeout(() => f({ timeRemaining: () => 8 }), 50));
  setTimeout(function step() {
    if (prepIt === 'fini') return;
    if ((!ctx.mapGeo && !ctx.waterMask) || ctx.allureRapide) { setTimeout(step, 3000); return; } // (jamais en roulant vite)
    idle(() => { if (prepIt !== 'fini' && !prepare(6)) setTimeout(step, 30); }, { timeout: 500 });
  }, 30000);
  // trace un tracé du paquet en chemin (polyligne ou polygone)
  function pathOf(g, P, i, close) {
    const a = P.st[i], b = P.st[i + 1];
    g.moveTo(sx(P.xy[a]), sz(P.xy[a + 1]));
    for (let k = a + 2; k < b; k += 2) g.lineTo(sx(P.xy[k]), sz(P.xy[k + 1]));
    if (close) g.closePath();
  }
  const inView = (P, i, m = 0) => {
    const bx = P.box, h2 = (W / 2) * v.mpp + m, v2 = (H / 2) * v.mpp + m;
    return !(bx[i * 4 + 2] < v.cx - h2 || bx[i * 4] > v.cx + h2 || bx[i * 4 + 3] < v.cz - v2 || bx[i * 4 + 1] > v.cz + v2);
  };
  /** ce que la carte des rues couvre VRAIMENT (31/12/2026, Polo : « la carte est noire » près de l'autoroute) : le monde est un carré, le relevé des rues
   *  un rectangle plus petit ; autour, la photo aérienne au lieu d'un aplat noir */
  let empr = null; function emprise() {
    if (empr) return empr; const P = ctx.mapGeo?.bld, b = B(); if (!P?.n || ctx.ville) return (empr = { x0: -b, z0: -b, x1: b, z1: b });
    const q = (k, f) => { const L = new Float32Array(P.n); for (let i = 0; i < P.n; i++) L[i] = P.box[i * 4 + k]; L.sort(); return L[Math.floor(f * (P.n - 1))]; };
    return (empr = { x0: Math.max(-b, q(0, 0.002) - 40), z0: Math.max(-b, q(1, 0.002) - 40), x1: Math.min(b, q(2, 0.998) + 40), z1: Math.min(b, q(3, 0.998) + 40) });
  }
  function renderBase() {
    const t0 = performance.now();
    const g = base.getContext('2d', { willReadFrequently: false }); // (redessiné sans cesse ; perdu avec la carte graphique : `lyon:gpu-rendu`)
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#18202a';
    g.fillRect(0, 0, W, H);
    const G = ctx.mapGeo;
    const mpp = v.mpp;
    // au-delà de la ville : les Alpes, vues du ciel ; de très loin, rien d'autre
    const E = emprise(), deborde = !!alpes.etendue() && (!ctx.mapGeo || v.cx - (W / 2) * mpp < E.x0 || v.cx + (W / 2) * mpp > E.x1 || v.cz - (H / 2) * mpp < E.z0 || v.cz + (H / 2) * mpp > E.z1);
    if (deborde && alpes.demander(() => changed(true))) { alpes.dessinerPhoto(g, sx, sz); alpes.dessinerPays(g, sx, sz, mpp, () => changed(true)); }
    const tresLoin = deborde && (mpp > LARGE || ctx.ville === 'ciel');
    if (tresLoin) {
      const T = ctx.autoroute?.T; if (T) { g.strokeStyle = '#e9a04c'; g.lineWidth = 2.2; g.lineJoin = 'round'; g.beginPath(); const s = Math.max(1, Math.round((mpp * 3) / T.pas)); for (let i = 0; i < T.n; i += s) { const a = sx(T.xz[i * 2]), b = sz(T.xz[i * 2 + 1]); i ? g.lineTo(a, b) : g.moveTo(a, b); } g.stroke(); }
      alpes.noms(g, sx, sz, W, H, mpp); baseView = { cx: v.cx, cz: v.cz, mpp }; baseCost = performance.now() - t0; ctx.mapCost = baseCost; return;
    }
    if (deborde) { g.fillStyle = '#18202a'; g.fillRect(sx(E.x0), sz(E.z0), (E.x1 - E.x0) / mpp, (E.z1 - E.z0) / mpp); }
    if (ctx.montagne && G && !alpes.relief && prepIt !== 'fini') while (!alpes.relief && !prepare(40)) { /* carte ouverte tout de suite : on finit le relief */ }
    if (alpes.relief) { const o = alpes.relief; g.imageSmoothingEnabled = true; g.drawImage(o.c, sx(-o.b), sz(-o.b), (2 * o.b) / mpp, (2 * o.b) / mpp); }
    // territoires (guerre des quartiers) sous tout le reste
    const view = { size: Math.min(W, H), cx0: v.cx, cz0: v.cz, half: (Math.min(W, H) / 2) * mpp, W, H, mpp };
    for (const f of ctx.mapUnderlays ?? []) f(g, sx, sz, view);
    if (G) {
      // espaces verts
      const GC = ['#1f3a29', '#1b3423', '#24412f', '#263328', '#2a3a26', '#2b3d30', '#8fb4c8', '#2a6ea6'];
      for (let k = 0; k < 8; k++) {
        g.fillStyle = GC[k]; g.globalAlpha = alpes.relief && k < 7 ? 0.42 : 1;
        g.beginPath();
        for (let i = 0; i < G.greens.n; i++) if (G.greens.k[i] === k && inView(G.greens, i)) pathOf(g, G.greens, i, true);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    // eau (masque du jeu : la même que dans le monde)
    if (G?.plazas) {
      g.fillStyle = '#2b2f35';
      g.beginPath();
      for (let i = 0; i < G.plazas.n; i++) if (inView(G.plazas, i)) pathOf(g, G.plazas, i, true);
      g.fill();
    }
    const T = [performance.now()];
    // carte ouverte avant la fin de la préparation : on la termine (une fois)
    if ((ctx.mapGeo || ctx.waterMask) && prepIt !== 'fini') while (prepIt !== 'fini' && !prep.water) if (prepare(50)) break;
    const waterImg = prep.water;
    T.push(performance.now());
    if (waterImg) {
      g.save();
      g.setTransform(dpr / mpp, 0, 0, dpr / mpp, dpr * (W / 2 - v.cx / mpp), dpr * (H / 2 - v.cz / mpp));
      g.fillStyle = '#2a6ea6';
      g.fill(waterImg.path);
      g.restore();
    } else {
      // ville procédurale : bandes des fleuves
      g.fillStyle = '#2a70a8';
      for (const band of [...(ctx.waterBands ?? []), ...(ctx.waterExtensions ?? [])]) {
        const b = B(), zLo = Math.max(band.zMin ?? -b, -b), zHi = Math.min(band.zMax ?? b, b), half = riverHalf(band);
        g.beginPath();
        for (let z = zLo; z <= zHi; z += 10) { const px = sx(riverCx(band, z) - half); z === zLo ? g.moveTo(px, sz(z)) : g.lineTo(px, sz(z)); }
        for (let z = zHi; z >= zLo; z -= 10) g.lineTo(sx(riverCx(band, z) + half), sz(z));
        g.closePath(); g.fill();
      }
    }
    T.push(performance.now());
    if (G) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      // allées des parcs et escaliers (de près)
      if (mpp < 1.6) {
        g.strokeStyle = 'rgba(150, 140, 110, 0.55)';
        g.lineWidth = Math.max(0.8, 2.2 / mpp);
        g.setLineDash(mpp < 0.6 ? [] : [3, 2]);
        g.beginPath();
        for (let i = 0; i < G.lines.n; i++) if (G.lines.k[i] >= 2 && G.lines.k[i] < 4 && inView(G.lines, i)) pathOf(g, G.lines, i);
        g.stroke();
        g.setLineDash([]);
      }
      // montagne : torrents, pistes de ski, remontées
      if (alpes.relief) for (const [k, col, l, tirets] of [[6, '#3f86bd', 4, []], [5, 'rgba(120, 190, 255, 0.55)', 14, []], [4, '#ffcf5e', 2, [7, 4]]]) {
        g.strokeStyle = col; g.lineWidth = Math.max(k === 4 ? 1.6 : 1, l / mpp); g.setLineDash(tirets); g.beginPath();
        for (let i = 0; i < G.lines.n; i++) if (G.lines.k[i] === k && inView(G.lines, i)) pathOf(g, G.lines, i);
        g.stroke(); g.setLineDash([]);
      }
      // rues, par classe (les petites d'abord), voies rapides et ponts au-dessus
      const classes = [[3, '#323c49', 2.2], [4.5, '#3c4757', 1.4], [5.5, '#4b5768', 0.9], [7, '#63707f', 0.6], [8, '#7b8797', 0.45]];
      for (const [w, col, minMpp] of classes) {
        if (mpp > minMpp * 6) continue;
        g.strokeStyle = col;
        g.lineWidth = Math.max(w >= 7 ? 1.6 : 0.8, ROAD_M[w] / mpp);
        g.beginPath();
        for (let i = 0; i < G.roads.n; i++) {
          const rw = G.roads.w[i];
          if ((rw >= 8 ? 8 : rw >= 7 ? 7 : rw >= 5.5 ? 5.5 : rw >= 4.5 ? 4.5 : 3) !== w || (G.roads.f[i] & 1) || !inView(G.roads, i, 20)) continue;
          pathOf(g, G.roads, i);
        }
        g.stroke();
      }
      g.strokeStyle = '#b7874a';
      g.lineWidth = Math.max(2, ROAD_M[8] / mpp);
      g.beginPath();
      for (let i = 0; i < G.roads.n; i++) if ((G.roads.f[i] & 1) && inView(G.roads, i, 20)) pathOf(g, G.roads, i);
      g.stroke();
      // voies ferrées et tram
      g.lineWidth = Math.max(1, 2.5 / mpp);
      g.strokeStyle = 'rgba(170, 170, 185, 0.6)';
      g.setLineDash([4, 3]);
      g.beginPath();
      for (let i = 0; i < G.lines.n; i++) if (G.lines.k[i] === 0 && inView(G.lines, i)) pathOf(g, G.lines, i);
      g.stroke();
      g.setLineDash([]);
      g.strokeStyle = 'rgba(200, 120, 255, 0.65)';
      g.lineWidth = Math.max(1, 1.6 / mpp);
      g.beginPath();
      for (let i = 0; i < G.lines.n; i++) if (G.lines.k[i] === 1 && inView(G.lines, i)) pathOf(g, G.lines, i);
      g.stroke();
      T.push(performance.now());
      // immeubles : de loin l'image d'ensemble (finie au besoin), de près les
      // vrais contours (les trop petits pour l'écran sautent)
      if (mpp > 2.2 && prepIt !== 'fini') while (!prepare(50)) { /* finir l'image */ }
      if (mpp > 2.2 && prep.overview) {
        const o = prep.overview;
        g.imageSmoothingEnabled = true;
        g.drawImage(o.c, sx(-o.b), sz(-o.b), (2 * o.b) / mpp, (2 * o.b) / mpp);
      } else {
        g.fillStyle = '#2f3a48';
        g.beginPath();
        const minW = mpp * 1.2;
        for (let i = 0; i < G.bld.n; i++) {
          const bx = G.bld.box;
          if (bx[i * 4 + 2] - bx[i * 4] < minW && bx[i * 4 + 3] - bx[i * 4 + 1] < minW) continue;
          if (inView(G.bld, i)) pathOf(g, G.bld, i, true);
        }
        g.fill();
        if (mpp < 0.7) { g.strokeStyle = '#3d4a5b'; g.lineWidth = 0.8; g.stroke(); }
      }
      T.push(performance.now());
      labels(g, G);
      T.push(performance.now());
    } else {
      // ville procédurale : boîtes des colliders
      if (!fallbackBld) {
        fallbackBld = [];
        for (const b of ctx.colliders ?? []) if (b.maxY - b.minY >= 2.5 && (b.maxX - b.minX) * (b.maxZ - b.minZ) >= 2) fallbackBld.push(b);
      }
      g.fillStyle = 'rgba(150, 170, 195, 0.22)';
      for (const b of fallbackBld) {
        const x0 = sx(b.minX), z0 = sz(b.minZ);
        if (x0 > W || z0 > H || sx(b.maxX) < 0 || sz(b.maxZ) < 0) continue;
        g.fillRect(x0, z0, Math.max(1, sx(b.maxX) - x0), Math.max(1, sz(b.maxZ) - z0));
      }
    }
    // noms des quartiers (de loin seulement)
    if (alpes.relief || mpp > 9) alpes.noms(g, sx, sz, W, H, mpp);
    if (mpp > 0.9 && mpp < 14) { const pris = alpes.placesGrands(g, sx, sz, W, mpp); for (const f of ctx.mapOverlays ?? []) f(g, sx, sz, view, pris); }
    baseView = { cx: v.cx, cz: v.cz, mpp };
    baseCost = performance.now() - t0;
    ctx.mapCost = baseCost; // (bancs)
    ctx.mapCostParts = T.map((t, i) => (i ? Math.round(t - T[i - 1]) : Math.round(t - t0)));
  }

  // NOMS le long des rues, ponts et montées ; arrêts de tram
  function labels(g, G) {
    const mpp = v.mpp;
    if (mpp > 2.2) return;
    const boxes = [];
    const lastAt = new Map(); // nom → positions déjà écrites
    const fs = mpp < 0.5 ? 12 : 11;
    g.font = `600 ${fs}px system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const tryLabel = (P, i, name, col, minClass) => {
      if (!name || !inView(P, i)) return;
      const tw = g.measureText(name).width + 12;
      const spacing = Math.max(260, tw * 2.5);
      for (let k = P.st[i]; k + 3 < P.st[i + 1]; k += 2) {
        const ax = sx(P.xy[k]), ay = sz(P.xy[k + 1]), bx = sx(P.xy[k + 2]), by = sz(P.xy[k + 3]);
        const L = Math.hypot(bx - ax, by - ay);
        if (L < tw) continue;
        const mx = (ax + bx) / 2, my = (ay + by) / 2;
        if (mx < 20 || my < 20 || mx > W - 20 || my > H - 20) continue;
        const prev = lastAt.get(name) ?? [];
        if (prev.some(([x, y]) => Math.hypot(x - mx, y - my) < spacing)) continue;
        let ang = Math.atan2(by - ay, bx - ax);
        if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
        const c = Math.abs(Math.cos(ang)), s = Math.abs(Math.sin(ang));
        const hw = (tw * c + fs * s) / 2, hh = (tw * s + fs * c) / 2;
        const box = [mx - hw, my - hh, mx + hw, my + hh];
        if (boxes.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;
        boxes.push(box);
        prev.push([mx, my]); lastAt.set(name, prev);
        g.save();
        g.translate(mx, my); g.rotate(ang);
        g.lineWidth = 3; g.strokeStyle = 'rgba(12, 17, 24, 0.9)';
        g.strokeText(name, 0, 0);
        g.fillStyle = col;
        g.fillText(name, 0, 0);
        g.restore();
        if (boxes.length > 160) return;
      }
    };
    // grandes rues d'abord
    const order = [];
    for (let i = 0; i < G.roads.n; i++) if (G.roads.names[i]) order.push(i);
    order.sort((a, b) => G.roads.w[b] - G.roads.w[a]);
    for (const i of order) {
      if (G.roads.w[i] < 5.5 && mpp > 1.1) continue;
      tryLabel(G.roads, i, G.roads.names[i], '#e4ecf5');
    }
    for (let i = 0; i < G.bridges.n; i++) tryLabel(G.bridges, i, G.bridges.names[i], '#9fd6ff');
    if (mpp < 1.2) for (let i = 0; i < G.lines.n; i++) if (G.lines.k[i] === 3) tryLabel(G.lines, i, G.lines.names[i], '#e6d5a8');
    if (mpp < 0.8) {
      g.font = '600 10px system-ui, sans-serif';
      for (const [x, z, nom] of G.tram) {
        const px = sx(x), pz = sz(z);
        if (px < 0 || pz < 0 || px > W || pz > H) continue;
        g.fillStyle = '#c878ff';
        g.beginPath(); g.arc(px, pz, 3.5, 0, Math.PI * 2); g.fill();
        const tw = g.measureText(nom).width;
        const box = [px + 5, pz - 6, px + 9 + tw, pz + 6];
        if (boxes.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;
        boxes.push(box);
        g.textAlign = 'left';
        g.lineWidth = 3; g.strokeStyle = 'rgba(12, 17, 24, 0.9)';
        g.strokeText(nom, px + 7, pz);
        g.fillStyle = '#e2c4ff';
        g.fillText(nom, px + 7, pz);
        g.textAlign = 'center';
      }
    }
  }

  // --- Image : couche fixe + repères ------------------------------------------------
  function draw() {
    if (!open) return;
    const g = canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#18202a';
    g.fillRect(0, 0, canvas.width, canvas.height);
    if (baseView) {
      // couche fixe déplacée / agrandie en attendant d'être refaite
      const s = baseView.mpp / v.mpp;
      const ox = (W / 2 + (baseView.cx - v.cx) / v.mpp - (W / 2) * s) * dpr;
      const oy = (H / 2 + (baseView.cz - v.cz) / v.mpp - (H / 2) * s) * dpr;
      g.drawImage(base, ox, oy, base.width * s, base.height * s);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.lineCap = 'round'; g.lineJoin = 'round';

    // itinéraire du guidage
    const route = ctx.guideRoute;
    if (route?.length > 1) {
      g.strokeStyle = 'rgba(255, 194, 61, 0.9)';
      g.lineWidth = Math.max(3, 5 / v.mpp);
      g.beginPath();
      route.forEach(([x, z], i) => (i ? g.lineTo(sx(x), sz(z)) : g.moveTo(sx(x), sz(z))));
      g.stroke();
    }

    // POI découverts : pastille + emoji, noms placés sans se chevaucher
    let n = 0;
    const placed = [];
    const free = (r) => r[0] >= 2 && r[1] >= 2 && r[2] <= W - 2 && r[3] <= H - 2 &&
      !placed.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    const shown = [];
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (const poi of ctx.pois ?? []) {
      if (!found.has(poi.id)) continue;
      n++; if (v.mpp > LARGE) continue; // (de très loin : un tas d'images illisible)
      const px = sx(poi.x), pz = sz(poi.z);
      if (px < -12 || pz < -12 || px > W + 12 || pz > H + 12) continue;
      g.fillStyle = 'rgba(10, 16, 22, 0.8)';
      g.beginPath(); g.arc(px, pz, 11, 0, Math.PI * 2); g.fill();
      g.font = '13px system-ui, sans-serif';
      g.fillText(poi.emoji, px, pz + 4.5);
      placed.push([px - 10, pz - 10, px + 10, pz + 10]);
      shown.push([poi, px, pz]);
    }
    if (v.mpp >= 3.5) { alpes.nomsGrands(g, sx, sz, W, H, v.mpp, placed); g.textAlign = 'center'; }
    if (v.mpp < 3.5) {
      g.font = '600 10px system-ui, sans-serif';
      g.lineWidth = 3; g.strokeStyle = 'rgba(10, 16, 22, 0.9)'; g.fillStyle = '#ffe3a3';
      for (const [poi, px, pz] of shown) {
        const name = tr(poi.nom), w = g.measureText(name).width;
        const spots = [
          ['center', px, pz - 15, [px - w / 2 - 2, pz - 25, px + w / 2 + 2, pz - 12]],
          ['center', px, pz + 23, [px - w / 2 - 2, pz + 13, px + w / 2 + 2, pz + 26]],
          ['left', px + 14, pz + 4, [px + 12, pz - 6, px + 16 + w, pz + 7]],
          ['right', px - 14, pz + 4, [px - 16 - w, pz - 6, px - 12, pz + 7]],
        ];
        const spot = spots.find((sp) => free(sp[3]));
        if (!spot) continue;
        placed.push(spot[3]);
        g.textAlign = spot[0];
        g.strokeText(name, spot[1], spot[2]);
        g.fillText(name, spot[1], spot[2]);
      }
      g.textAlign = 'center';
    }
    countEl.textContent = !(ctx.pois ?? []).length ? '' : `${n} / ${(ctx.pois ?? []).length} lieux découverts`;

    // repères (mission, rendez-vous, destination du guidage…)
    for (const m of ctx.mapMarks ?? []) {
      if (m.hidden || m.x == null) continue;
      const px = sx(m.x), pz = sz(m.z);
      g.strokeStyle = m.color ?? '#ffd34d';
      g.lineWidth = 2.5;
      g.fillStyle = 'rgba(10, 16, 22, 0.85)';
      g.beginPath(); g.arc(px, pz, 13, 0, Math.PI * 2); g.fill(); g.stroke();
      g.font = '15px system-ui, sans-serif';
      g.fillText(m.emoji ?? '📍', px, pz + 5);
      if (m.label) { g.font = '700 11px system-ui, sans-serif'; g.fillStyle = m.color ?? '#ffd34d'; g.fillText(m.label, px, pz - 18); }
    }
    // sélection : épingle (+ cercle si « à peu près »)
    if (sel) {
      const px = sx(sel.x), pz = sz(sel.z);
      if (sel.r) {
        g.fillStyle = 'rgba(255, 194, 61, 0.12)'; g.strokeStyle = 'rgba(255, 194, 61, 0.8)';
        g.setLineDash([6, 4]); g.lineWidth = 2;
        g.beginPath(); g.arc(px, pz, sel.r / v.mpp, 0, Math.PI * 2); g.fill(); g.stroke();
        g.setLineDash([]);
      }
      g.fillStyle = '#ffc23d'; g.strokeStyle = '#0a1016'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(px, pz); g.arc(px, pz - 18, 8, Math.PI * 0.8, Math.PI * 2.2); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#0a1016'; g.beginPath(); g.arc(px, pz - 18, 3, 0, Math.PI * 2); g.fill();
    }
    // autres joueurs
    g.font = '600 10px system-ui, sans-serif';
    for (const o of getOthers?.() ?? []) {
      const px = sx(o.x), pz = sz(o.z);
      if (px < -10 || pz < -10 || px > W + 10 || pz > H + 10) continue;
      g.fillStyle = o.color; g.strokeStyle = '#0a1016'; g.lineWidth = 2;
      g.beginPath(); g.arc(px, pz, 5, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#ffffff'; g.fillText(o.name, px, pz - 9);
    }
    // soi : flèche orientée selon le regard (yaw 0 = nord = haut)
    const p = getPlayer();
    if (p) {
      const px = sx(p.x), pz = sz(p.z);
      g.save();
      g.translate(px, pz);
      g.fillStyle = 'rgba(255, 61, 240, 0.18)';
      g.beginPath(); g.arc(0, 0, 16, 0, Math.PI * 2); g.fill();
      g.rotate(-(p.yaw ?? 0));
      g.fillStyle = '#ff3df0'; g.strokeStyle = '#fff'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, -10); g.lineTo(-7, 8); g.lineTo(0, 3.5); g.lineTo(7, 8); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    // échelle
    const target = 100 * v.mpp, steps = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
    const m = steps.find((s) => s >= target) ?? 50000, px = m / v.mpp;
    g.fillStyle = 'rgba(10,16,22,0.7)'; g.fillRect(10, H - 28, px + 16, 20);
    g.strokeStyle = '#dfe9f3'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(18, H - 14); g.lineTo(18 + px, H - 14); g.stroke();
    g.font = '600 10px system-ui, sans-serif'; g.fillStyle = '#dfe9f3'; g.textAlign = 'left';
    g.fillText(m >= 1000 ? `${m / 1000} km` : `${m} m`, 22, H - 18);
    // crédits des données (OSM : ODbL ; arbres : LiDAR 2023, Licence Ouverte)
    g.font = '500 9px system-ui, sans-serif'; g.textAlign = 'right'; g.fillStyle = 'rgba(223,233,243,0.75)';
    g.fillText(`${ctx.ville === 'ciel' ? CREDIT : '© OpenStreetMap'}${alpes.photo && ctx.ville !== 'ciel' ? ` · ${CREDIT}` : ''}${ctx.fort ? ' · fort : objets NVIDIA SimReady, CC BY 4.0' : ''}${ctx.arbresLidarStats ? ' · arbres : LiDAR Métropole de Lyon — CRAIG' : ''}${ctx.toitsStats?.trouves ? ' · toits : Métropole de Lyon' + (ctx.toitsStats.couleurs ? ', couleurs IGN' : '') : ''}${ctx.couronne ? ' · pays autour : IGN' : ''}`, W - 10, H - 10);
    g.textAlign = 'center';
  }
  let rafOn = false, lastDraw = 0;
  function loop() {
    if (rafOn) return;
    rafOn = true;
    const step = (t) => {
      if (!open) { rafOn = false; return; }
      if (t - lastDraw > 60) { lastDraw = t; draw(); }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // --- Découverte par proximité (1 image sur 10) --------------------------------------
  let frame = 0;
  ctx.updatables.push(() => {
    if (frame++ % 10) return;
    const p = getPlayer();
    if (!p) return;
    for (const poi of ctx.pois ?? []) {
      if (found.has(poi.id)) continue;
      if (Math.abs(p.x - poi.x) > DISCOVER_R || Math.abs(p.z - poi.z) > DISCOVER_R) continue;
      found.add(poi.id);
      save();
      audio.reward();
      onToast?.(`📍 ${poi.emoji} ${poi.nom} — ajouté à ta carte ! (M)`);
    }
  });

  return { toggle, ouvrir, voler, resize: () => { if (!open) return; resize(); if (cadrer) { cadrer = false; const p = getPlayer(); v.mpp = largeur(p) / Math.min(W, H); if (p) { v.cx = p.x; v.cz = p.z; } clampView(); } changed(true); }, activites: () => showActivities(true), centerOn, select, get open() { return open; }, get found() { return found; } };
}
