// DANS LES NUAGES (29/12/2026, boîte noire de Polo : Lyon se construisait derrière le vol, deux mondes en mémoire, l'avion figé plus d'une
// minute). Sur un appareil tactile, le retour des Alpes traverse la couche : une seule page vit à la fois, et pendant qu'elle se bâtit
// l'écran montre le vol dans les nuages. Tout bouge en CSS (transform) : c'est la carte graphique qui l'anime, même quand le jeu travaille.
const CLE = 'lyon_alpes';
/** le vol en cours, laissé par la page d'avant (versChamonix.js), ou null */
export function volEnCours() {
  const q = new URLSearchParams(location.search); if (q.get('arrivee') !== 'alpes' || q.get('cadre') === 'attente') return null;
  try { const e = JSON.parse(sessionStorage.getItem(CLE)); return e && Date.now() - e.date < 600000 ? e : null; } catch { return null; }
}
/** où en est l'avion : il a continué tout droit pendant le chargement (repère du monde d'arrivée) */
export function avancer(e, maintenant = Date.now(), pres = 15000) {
  const s = Math.max(0, Math.min(60, (maintenant - e.date) / 1000)), [x, y, z] = e.p, v = e.v ?? 250, c = e.cap ?? 0, d0 = Math.hypot(x, z), dx = -Math.sin(c), dz = -Math.cos(c); let L = s * v;
  if (d0 > pres) while (L > 0 && Math.hypot(x + dx * L, z + dz * L) < pres) L -= 200; else L = 0; // (jamais au-dessus des toits)
  return [x + dx * Math.max(0, L), y, z + dz * Math.max(0, L)];
}
const CSS = `
.vn{position:absolute;inset:0;overflow:hidden;background:linear-gradient(#b9c9da,#dfe7ef 45%,#eef2f6 60%,#c9d4df);contain:strict}
.vn i{position:absolute;left:50%;top:52%;width:70vmax;height:44vmax;margin:-22vmax 0 0 -35vmax;border-radius:50%;opacity:0;will-change:transform,opacity;background:radial-gradient(closest-side,rgba(255,255,255,.95),rgba(236,242,248,.62) 45%,rgba(214,225,236,0) 100%);animation:vn 2.6s linear infinite}
@keyframes vn{0%{transform:translate(0,0) scale(.05);opacity:0}25%{opacity:.75}80%{opacity:.6}100%{transform:translate(var(--x),var(--y)) scale(2.6);opacity:0}}
.vn b{position:absolute;inset:-3%;background:radial-gradient(120% 90% at 50% 45%,rgba(255,255,255,0) 40%,rgba(40,60,84,.42));animation:vnb 1.7s ease-in-out infinite alternate}
@keyframes vnb{from{transform:translate(-.5%,.4%) rotate(-.35deg)}to{transform:translate(.5%,-.5%) rotate(.4deg)}}
.vn p{position:absolute;left:0;right:0;bottom:max(7vh,env(safe-area-inset-bottom));margin:0;text-align:center;font:600 15px/1.6 ui-monospace,Menlo,monospace;color:#20384d;letter-spacing:.04em}
.vn p u{display:block;width:min(300px,60vw);height:3px;margin:10px auto 0;background:rgba(32,56,77,.18);text-decoration:none;overflow:hidden}
.vn p u s{display:block;height:100%;width:100%;background:#2b6f8f;transform-origin:0 0;transform:scaleX(.03);transition:transform .5s;text-decoration:none}
@media (prefers-reduced-motion:reduce){.vn i{animation-duration:7s}.vn b{animation:none}}`;
export function vueNuages(parent, e) {
  const d = document.createElement('div'); d.className = 'vn'; const st = document.createElement('style'); st.textContent = CSS; d.append(st);
  for (let k = 0; k < 11; k++) { const i = document.createElement('i'), a = k * 2.399, r = 62 + (k % 4) * 16; i.style.cssText = `--x:${(Math.cos(a) * r).toFixed(0)}vmax;--y:${(Math.sin(a) * r * 0.75).toFixed(0)}vmax;animation-delay:${(-k * 0.236).toFixed(2)}s`; d.append(i); }
  d.append(document.createElement('b')); const p = document.createElement('p'), t = document.createElement('span'), u = document.createElement('u'), s = document.createElement('s'); u.append(s); p.append(t, u); d.append(p); parent.append(d);
  const maj = () => { const [x, , z] = avancer(e); t.textContent = `Dans la couche · ${Math.round((e.v ?? 250) * 3.6)} km/h · Lyon à ${Math.round(Math.hypot(x, z) / 1000)} km`; }; maj(); const h = setInterval(maj, 400);
  return { avance: (k) => { s.style.transform = `scaleX(${Math.max(0.03, Math.min(1, k / 100)).toFixed(3)})`; }, remove() { clearInterval(h); d.remove(); } };
}
