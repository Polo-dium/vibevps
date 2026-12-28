// L'autoroute est-elle sur ce serveur, et par où arrive-t-on à Chamonix ? (28/12/2026) Un seul tube peut occuper le
// tunnel des Chavants : celui de l'autoroute (autoroute.js), ou celui de la course Route des Alpes (tunnelCham.js),
// gardé quand on en arrive.
export async function autorouteDisponible() {
  if (new URLSearchParams(location.search).has('noautoroute')) return false;
  try { const r = await fetch('/autoroute/index.json'); return r.ok && /json/.test(r.headers.get('content-type') ?? ''); } catch { return false; }
}
export function parLeTunnel() {
  if (new URLSearchParams(location.search).get('arrivee') === 'route') return true;
  try { const e = JSON.parse(sessionStorage.getItem('lyon_raccord_alpes')); return e?.ville === 'chamonix' && Date.now() - (e.date ?? 0) < 900000; } catch { return false; }
}
