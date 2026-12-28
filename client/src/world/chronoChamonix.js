// CHRONO BELLECOUR – CHAMONIX (28/12/2026, Polo : « j'ai posé mon Bellecour Chamonix en tant de temps, est-ce que tu peux
// faire mieux ? ») : du quai Jules-Courmont, à deux pas de la place, à l'entrée de Chamonix, par la vraie autoroute —
// 221 km. Temps intermédiaires aux beaux passages, une photo à chacun, et le résumé à l'arrivée. Record par catégorie
// (F1, voiture, moto) dans le navigateur et sur le compte, classement `bellecour-chamonix…`. Le chrono suit d'une page à
// l'autre (autoroutePassage.js). La course « Route des Alpes » (routeAlpes.js) est une autre course, elle n'y touche pas.
import { ouvrirChoix } from '../ui/choix.js';
import { cadre } from '../cadre.js';
import { audio } from '../audio.js';
import { state } from '../state.js';
import { TEINTE_MOTO } from './machine.js';
import { EN } from '../i18n.js';

const T_ = (fr, en) => (EN ? en : fr);
export const CLES = { auto: 'lyon_bellecour_chamonix', f1: 'lyon_bellecour_chamonix_f1', moto: 'lyon_bellecour_chamonix_moto' };
export const JEUX = { auto: 'bellecour-chamonix', f1: 'bellecour-chamonix-f1', moto: 'bellecour-chamonix-moto' };
export const categorie = (type) => (type === 'moto' ? 'moto' : type === 'f1' ? 'f1' : 'auto');
export const bareme = (ms) => Math.max(1, 72000 - Math.round(ms / 100)); // (deux heures : la route demande ~40 min en F1, 1 h 20 en voiture)
export const fmt = (ms) => { const t = Math.max(0, Math.floor(ms / 100)), h = Math.floor(t / 36000), m = Math.floor(t / 600) % 60, s = Math.floor(t / 10) % 60; return `${h ? `${h} h ` : ''}${h ? String(m).padStart(2, '0') : m}:${String(s).padStart(2, '0')},${t % 10}`; };
const ecart = (d) => `${d < 0 ? '−' : '+'}${fmt(Math.abs(d))}`;
const DEPART = 60;
const MACHINES = [['f1', '🏎️ La monoplace', 0xd3141f], ['hyper', '🏎️ L’hypersportive', 0xf2f2ee], ['gt', '🚗 La GT', 0x265c7a], ['coupe', '🚗 Le coupé', 0xc8102e], ['moto', '🏍️ La moto', TEINTE_MOTO]];

/** beaux passages : [nom, abscisse, décalage de la photo], d'après les ouvrages relevés (index.json) */
export function passages(J, fin) {
  const tun = (min, a, b) => J.tunnels.find((t) => t[1] - t[0] > min && t[0] > a && t[0] < b), pont = (min, a, b) => J.ponts.filter((p) => p[0] > a && p[0] < b && p[1] - p[0] > min).sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0], L = [];
  const mettre = (nom, s, photo = 0) => { if (s != null && s < fin) L.push({ nom, s, photo: s + photo }); };
  mettre(T_('Entrée de l’A42', 'Joining the A42'), J.numeros.find((n) => n[1] === 'A42')?.[0], 1500);
  mettre(T_('Titans : l’A40 commence', 'The A40 begins'), J.numeros.find((n) => n[1] === 'A40')?.[0], 6700);
  mettre(T_('Tunnel de Chamoise', 'Chamoise tunnel'), tun(3000, 70000, 100000)?.[1], 20);
  mettre(T_('Viaduc de Nantua', 'Nantua viaduct'), pont(1500, 80000, 95000)?.[1], -900);
  mettre(T_('Viaduc de Bellegarde', 'Bellegarde viaduct'), pont(700, 100000, 116000)?.[1], -600);
  mettre(T_('Tunnel du Vuache', 'Vuache tunnel'), tun(1000, 116000, 130000)?.[1], 60);
  mettre(T_('Porte des Alpes', 'Gateway to the Alps'), 176000, 0); mettre(T_('Cluse de l’Arve', 'Arve gorge'), 191500, 0);
  mettre(T_('Viaduc des Égratz', 'Égratz viaduct'), pont(1200, 200000, 215000)?.[1], -700);
  return L.sort((a, b) => a.s - b.s);
}
export const arriveeDe = (J, fin) => { const i = J.numeros.findIndex((n) => n[1] === 'N205'); return Math.min(fin - 200, J.numeros[i + 1]?.[0] ?? fin - 2600); };

export function createChronoChamonix(ctx, { controls, submitScore }) {
  const A = ctx.autoroute, monde = A.monde; let P = null, FIN = 0, rec = null, hud = null, el = null, tHud = 0, avantS = null, aPhoto = null, entree = 0;
  const C = { phase: 'repos', ms: 0, next: 0, splits: [], type: null, cat: 'auto', photos: [] };
  const charger = async () => { await A.charger(); if (!P && A.J) { P = passages(A.J, A.T.fin); FIN = arriveeDe(A.J, A.T.fin) - 60; } return !!P; };
  const lireRec = () => { try { rec = JSON.parse(localStorage.getItem(CLES[C.cat]) || 'null'); } catch { rec = null; } };
  const garderPhotos = () => { try { sessionStorage.setItem('lyon_a40_photos', JSON.stringify(C.photos)); } catch { /* sans photos */ } };

  function afficher(on) {
    document.body.classList.toggle('chrono-a40', on); if (!on) { hud?.remove(); hud = null; return; } if (hud) return; hud = document.createElement('div'); hud.id = 'chrono-a40';
    hud.style.cssText = 'position:fixed;left:50%;top:max(42px,calc(env(safe-area-inset-top) + 34px));transform:translateX(-50%);z-index:24;padding:6px 14px;border-radius:12px;background:rgba(10,18,30,.72);color:#fff;font:600 13px system-ui,sans-serif;text-align:center;display:flex;gap:12px;align-items:center;white-space:nowrap;pointer-events:none';
    hud.innerHTML = '<span data-noi18n style="font:800 22px ui-monospace,monospace"></span><span style="display:flex;flex-direction:column;line-height:1.25;text-align:left"><span></span><span style="opacity:.75;font-size:12px"></span></span><button title="Abandonner" style="pointer-events:auto;border:0;border-radius:8px;background:#ffffff22;color:#fff;font:700 14px system-ui;padding:4px 9px">✕</button>';
    if (!document.getElementById('style-a40')) document.head.append(Object.assign(document.createElement('style'), { id: 'style-a40', textContent: 'body.chrono-a40 #intro-mission{display:none!important}' }));
    document.body.append(hud); const s = hud.querySelectorAll('span'); el = { t: s[0], a: s[2], b: s[3] }; hud.querySelector('button').onclick = (e) => { e.stopPropagation(); abandonner(); };
  }
  function abandonner(texte) { if (C.phase === 'repos') return; C.phase = 'repos'; afficher(false); ctx.guide?.stop?.(); ctx.notify?.(texte ?? T_('Chrono abandonné. La route, elle, continue !', 'Run abandoned. The road goes on!'), 4000); }

  /** sur la ligne, moteur en route : le chrono part au premier mètre */
  async function partir(i = 0) {
    if (!(await charger())) return ctx.notify?.(T_('L’autoroute n’est pas encore arrivée sur ce serveur.', 'The motorway is not on this server yet.'));
    const [type, nom, teinte] = MACHINES[i] ?? MACHINES[0], q = A.T.a(DEPART, {}), y = ctx.terrainHeight(q.x, q.z); ctx.guide?.stop?.(); ctx.abortRides?.forEach((f) => { try { f(); } catch { /* rien */ } });
    A.passage.V.entrer({ type, teinte, tp: true }, { x: q.x, y, z: q.z, yaw: Math.atan2(-q.tx, -q.tz), vx: 0, vz: 0, vF: 0 }); Object.assign(C, { phase: 'grille', ms: 0, next: 0, splits: [], photos: [], type, cat: categorie(type), x0: q.x, z0: q.z }); garderPhotos(); lireRec(); afficher(true); entree = A.debut; avantS = null;
    const e = A.T.a(A.debut + 25, {}); ctx.guide?.go?.({ x: e.x, z: e.z, label: T_('L’autoroute (A42)', 'The motorway (A42)') });
    ctx.notify?.(`${nom} — ${T_('direction Chamonix, 221 km. Le chrono part dès que tu roules. D’abord les quais, puis l’autoroute : suis le GPS.', 'to Chamonix, 221 km. The clock starts when you move. Follow the GPS along the quays to the motorway.')}`, 9000);
  }
  function choisir() { let r = null; const L = MACHINES.map(([t, n], i) => { try { r = JSON.parse(localStorage.getItem(CLES[categorie(t)]) || 'null'); } catch { r = null; } return { label: `${n}${r?.best ? ` · record ${fmt(r.best)}` : ''}`, action: () => partir(i) }; }); ouvrirChoix({ titre: T_('🏁 Bellecour – Chamonix par l’autoroute', '🏁 Bellecour – Chamonix by motorway'), texte: T_('La vraie route : A42, A40 des Titans, Route Blanche. 221 km, une quarantaine de minutes à fond en monoplace.', 'The real road: A42, A40 “of the Titans”, Route Blanche. 221 km, about forty minutes flat out in the single-seater.'), options: L }); }

  function franchir(p) {
    const k = C.next++, d = rec?.splits?.[k] != null ? C.ms - rec.splits[k] : null; C.splits.push(Math.round(C.ms)); audio.reward?.(); ctx.notify?.(`📍 ${p.nom} — ${fmt(C.ms)}${d == null ? '' : ` (${ecart(d)})`}`, 5000);
  }
  function arriver() {
    C.phase = 'fini'; const ms = Math.round(C.ms), avant = rec?.best, record = !avant || ms < avant, vieux = rec; if (record) { rec = { best: ms, splits: C.splits.slice(), type: C.type, date: Date.now() }; try { localStorage.setItem(CLES[C.cat], JSON.stringify(rec)); } catch { /* rien */ } }
    submitScore?.(JEUX[C.cat], bareme(ms)); (audio.trophy ?? audio.reward)?.call(audio); afficher(false); setTimeout(() => resumer(ms, record, vieux), 1200);
  }
  /** résumé : une vignette par beau passage, le temps et l'écart au record d'avant */
  function resumer(ms, record, vieux) {
    const d = document.createElement('div'); d.id = 'resume-a40'; d.style.cssText = 'position:fixed;inset:0;z-index:60;background:rgba(6,12,22,.86);color:#fff;font:500 14px system-ui,sans-serif;overflow:auto;padding:max(18px,env(safe-area-inset-top)) 16px 24px;touch-action:pan-y'; state.overlayOpen = true;
    const t = document.createElement('div'); t.style.cssText = 'max-width:920px;margin:0 auto'; const h = document.createElement('div'); h.style.cssText = 'text-align:center;font-weight:800;font-size:22px;margin-bottom:4px'; h.textContent = '🏔️ Bellecour – Chamonix'; const g = document.createElement('div'); g.dataset.noi18n = ''; g.style.cssText = 'text-align:center;font:800 40px ui-monospace,monospace;color:#ffd166'; g.textContent = fmt(ms); const s = document.createElement('div'); s.style.cssText = 'text-align:center;margin:2px 0 16px;opacity:.9'; s.textContent = record ? (vieux?.best ? `${T_('NOUVEAU RECORD', 'NEW RECORD')} (${ecart(ms - vieux.best)})` : T_('Premier chrono posé : à battre !', 'First time set: now beat it!')) : `${T_('Record', 'Record')} : ${fmt(vieux.best)} (${ecart(ms - vieux.best)})`; t.append(h, g, s);
    const G = document.createElement('div'); G.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px'; P.forEach((p, k) => { const c = document.createElement('div'); c.style.cssText = 'background:#ffffff12;border-radius:12px;overflow:hidden'; const im = C.photos[k]; if (im) { const i = document.createElement('img'); i.src = im; i.alt = p.nom; i.style.cssText = 'display:block;width:100%;aspect-ratio:16/9;object-fit:cover'; c.append(i); } const b = document.createElement('div'); b.style.cssText = 'padding:8px 10px'; const n = document.createElement('div'); n.style.fontWeight = 700; n.textContent = p.nom; const q = document.createElement('div'); q.dataset.noi18n = ''; q.style.opacity = 0.85; const e = vieux?.splits?.[k] != null && C.splits[k] != null ? ` (${ecart(C.splits[k] - vieux.splits[k])})` : ''; q.textContent = `${C.splits[k] != null ? fmt(C.splits[k]) : '—'}${e}`; b.append(n, q); c.append(b); G.append(c); }); t.append(G);
    const f = document.createElement('button'); f.textContent = T_('Continuer vers Chamonix', 'On to Chamonix'); f.style.cssText = 'display:block;position:sticky;bottom:max(4px,env(safe-area-inset-bottom));z-index:1;box-shadow:0 6px 24px #000a;margin:20px auto 0;border:0;border-radius:12px;background:#ffd166;color:#1a1a1a;font:800 16px system-ui;padding:12px 22px'; f.onclick = () => { d.remove(); state.overlayOpen = false; }; t.append(f); d.append(t); document.body.append(d); C.resume = d;
  }

  // ---------- d'une page à l'autre
  C.transmettre = () => (C.phase === 'course' ? { ms: C.ms, next: C.next, splits: C.splits, type: C.type, date: Date.now() } : null);
  C.reprendre = async (e) => { if (!(await charger())) return; Object.assign(C, { phase: 'course', ms: e.ms + Math.min(60000, Math.max(0, Date.now() - e.date)), next: e.next ?? 0, splits: e.splits ?? [], type: e.type, cat: categorie(e.type) }); try { C.photos = JSON.parse(sessionStorage.getItem('lyon_a40_photos')) ?? []; } catch { C.photos = []; } lireRec(); avantS = null; afficher(true); };
  // photo : lue juste après le rendu, tant que l'image est dans le canevas
  C.apresRendu = (toile) => { if (aPhoto == null) return; const k = aPhoto; aPhoto = null; try { const c = document.createElement('canvas'); c.width = 384; c.height = 216; const g = c.getContext('2d'), w = toile.width, h = toile.height, r = Math.min(w / 16, h / 9); g.drawImage(toile, (w - r * 16) / 2, (h - r * 9) / 2, r * 16, r * 9, 0, 0, 384, 216); C.photos[k] = c.toDataURL('image/jpeg', 0.72); garderPhotos(); } catch { /* sans photo */ } };

  let horloge = 0;
  ctx.updatables.push((dt) => {
    const n = performance.now(), reel = horloge ? Math.min(1000, n - horloge) : 0; horloge = n; if (C.phase === 'repos' || C.phase === 'fini' || !P || cadre.pause) return; const v = controls.vehicle, p = controls.position;
    if (C.phase === 'grille') { if (!v) { if (Math.hypot(p.x - C.x0, p.z - C.z0) > 25) abandonner(); } else if (Math.hypot(p.x - C.x0, p.z - C.z0) > 2) C.phase = 'course'; el.t.textContent = fmt(0); el.a.textContent = T_('🏁 Dès que tu roules', '🏁 As soon as you move'); el.b.textContent = rec?.best ? `record ${fmt(rec.best)}` : ''; return; }
    C.ms += reel; if (v?.plane || controls.flying || controls.skydiving) return abandonner(T_('En l’air, ça ne compte plus : chrono abandonné.', 'Flying does not count: run abandoned.'));
    if (A.sur) {
      if (entree) { entree = 0; ctx.guide?.stop?.(); } const s = A.s; if (avantS != null && Math.abs(s - avantS) > 900 && !globalThis.__chronoLibre) return abandonner(T_('Téléporté : chrono abandonné.', 'Teleported: run abandoned.'));
      if (avantS != null) { P.forEach((q, k) => { if (avantS < q.photo && s >= q.photo && !C.photos[k]) aPhoto = k; }); while (C.next < P.length && s >= P[C.next].s) franchir(P[C.next]); if (s >= FIN && C.next >= P.length) return arriver(); } avantS = s;
    }
    if ((tHud -= dt) <= 0) { tHud = 0.1; const q = P[C.next], s = A.sur ? A.s : null, but = q?.s ?? FIN; el.t.textContent = fmt(C.ms); el.a.textContent = s == null ? T_('Rejoins l’autoroute', 'Get to the motorway') : `${q?.nom ?? 'Chamonix'} · ${((but - s) / 1000).toFixed(1).replace('.', ',')} km`; el.b.textContent = `${s == null ? '' : `Chamonix ${Math.max(0, Math.round((FIN - s) / 1000))} km`}${rec?.best ? ` · record ${fmt(rec.best)}` : ''}`; }
  });

  // ---------- à Lyon : la ligne de départ
  if (monde === 'lyon') {
    const [x, z] = [385, 62], y = () => ctx.terrainHeight(x, z);
    ctx.interactables.push({ x, z, r: 5, label: T_('E — 🏁 Bellecour – Chamonix par l’autoroute, contre la montre', 'E — 🏁 Bellecour – Chamonix by motorway, against the clock'), when: () => C.phase === 'repos' && !ctx.isDriving?.() && !controls.flying, action: choisir }); void y;
    ctx.pois?.push({ id: 'course-a40', nom: T_('Bellecour – Chamonix (course)', 'Bellecour – Chamonix (race)'), emoji: '🏁', x, z });
    (ctx.courses ??= {}).a40 = { x, z, choisir, partir, };
  }
  Object.assign(C, { choisir, partir, abandonner, charger, resumer, get fin() { return FIN; }, get passages() { return P; } });
  return C;
}
