// Raccord visuel entre trois pages distinctes. Pas de seconde scène WebGL.
// Franchissement du plan de l'arche entre deux images, dans les deux sens.
export function franchissement(g, a, b) {
  const d = (p) => (p.x - g.x) * g.ux + (p.z - g.z) * g.uz;
  const u = d(a), v = d(b);
  if (u * v > 0 || u === v || Math.hypot(b.x - a.x, b.z - a.z) > 24) return false;
  const t = u / (u - v);
  const x = a.x - g.x + (b.x - a.x) * t;
  const z = a.z - g.z + (b.z - a.z) * t;
  return Math.abs(x * g.uz - z * g.ux) < g.largeur &&
    Math.abs(a.y + (b.y - a.y) * t - g.y) < 3;
}

const CLE = 'lyon_raccord_alpes';
export function lireRaccord(stock, q, now) {
  const raw = stock.getItem(CLE);
  stock.removeItem(CLE);
  if (!raw || stock.getItem('lyon_voyage') !== '1') return null;
  let r;
  try { r = JSON.parse(raw); } catch { return null; }
  if (!Number.isFinite(r?.date) || now < r.date || now - r.date > 90000) return null;
  if (r.ville !== q.get('ville')) return null;
  if (r.ville === 'route' && !q.has('arrivee') && typeof r.type === 'string') return r;
  return r.ville === 'chamonix' && q.get('arrivee') === 'route' ? r : null;
}

// Consommé avant l'accueil qui retire lyon_voyage. Une actualisation reste normale.
export let raccord = null;
export function initialiserRaccord() {
  try { raccord = lireRaccord(sessionStorage, new URLSearchParams(location.search), Date.now()); }
  catch { raccord = null; }
  return raccord;
}

export function entrerTunnel(type = null) {
  if (document.getElementById('voyage-ecran')) return;
  const ville = type ? 'route' : 'chamonix';
  const q = new URLSearchParams(location.search);
  q.set('ville', ville);
  if (type) q.delete('arrivee');
  else q.set('arrivee', 'route');
  const el = document.createElement('div');
  el.id = 'voyage-ecran';
  el.style.cssText = 'position:fixed;inset:0;z-index:200;overflow:hidden';
  document.body.appendChild(el);
  vueTunnel(el, ville);
  el.animate?.([{ opacity: 0 }, { opacity: 1 }], 260);
  setTimeout(() => {
    try {
      sessionStorage.setItem('lyon_voyage', '1');
      sessionStorage.setItem(CLE, JSON.stringify({ ville, type, date: Date.now() }));
    } catch { /* accueil et grille habituels */ }
    location.search = q.toString();
  }, 420);
}

export function vueTunnel(el, ville) {
  const sortie = ville === 'chamonix';
  const bg = document.createElement('div');
  bg.style.cssText = 'position:absolute;inset:0;background:#101621;overflow:hidden;pointer-events:none;color:white';
  bg.innerHTML = `
    <svg viewBox="-600 -350 1200 700" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true">
      <defs>
        <radialGradient id="t-lueur"><stop stop-color="#fff"/><stop offset=".09" stop-color="#97b1cb"/><stop offset=".34" stop-color="#384455"/><stop offset="1" stop-color="#121622"/></radialGradient>
      </defs>
      <rect x="-600" y="-350" width="1200" height="700" fill="url(#t-lueur)"/>
      <path d="M-600 350 L-42 28 H42 L600 350" fill="#222734"/>
      <path d="M-600 320 L-42 28 -600 295 M600 320 L42 28 600 295" fill="#dddac7"/>
      <path d="M-600 -285 L-42 -19 -600 -265 M600 -285 L42 -19 600 -265" fill="#ffc580"/>
      <g fill="#ffdb9a">${Array.from({ length: 10 }, (_, i) =>
        `<g class="t-lampes" opacity="0"><path d="M-40 12h5v2h-5z M35 12h5v2h-5z"/><path fill="#fff" d="M-1 30h2l.5 9h-3z"/></g>`).join('')}</g>
      <path d="M-600 350V300Q0 207 600 300V350" fill="#090d15"/>
    </svg>
    <div style="position:absolute;top:14%;left:50%;transform:translateX(-50%);white-space:nowrap;text-align:center;background:#165443;border:2px solid white;border-radius:6px;padding:8px 18px;font:700 clamp(14px,3vw,26px) system-ui">
      ↑ ${sortie ? 'Chamonix' : 'Route des Alpes'}<br><small>${sortie ? 'Tunnel des Chavants' : 'Lyon Est'}</small>
    </div>`;
  el.appendChild(bg);
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    bg.querySelectorAll('.t-lampes').forEach((lamp, i) => {
      lamp.animate?.([{ transform: 'scale(1)', opacity: 0 }, { transform: 'scale(2)', opacity: 1, offset: .48 },
        { transform: 'scale(14)', opacity: 1 }], { duration: 1800, delay: -180 * i, iterations: Infinity, easing: 'ease-in' });
    });
  }
  return bg;
}
