// ARRIVÉE À CHAMONIX PAR LA ROUTE (19/12/2026) : on sort d'un VRAI tunnel de
// la Route Blanche (way OSM `tunnel`, côté Chamonix), au volant de la voiture
// partie de Lyon, et l'on descend la vallée jusqu'au bourg. Le tube part du
// portail réel et s'enfonce droit dans la montagne (tunnelDroit.js) ; le sol
// est percé devant la tête tant que le relief ne couvre pas la voûte.
// Dans le cadre (cadre.js), `ctx.entreeCadre` repose la voiture dans le tube
// à la même phase des luminaires que dans le tunnel des Chavants de la route.
import { TUN_HW, TUN_CLE } from './tunnelDecor.js';
import { tubeDroit, passage } from './tunnelDroit.js';
import { DRIVE_HELP } from './carModels.js';
import { voitureArrivee } from './voitureArrivee.js';

export function buildTunnelCham(ctx, data, H, { notify } = {}) {
  // le plus long tunnel routier de la carte, hors tunnel du Mont-Blanc
  let best = null;
  for (const r of data.roads ?? []) {
    if (!r.t || (r.w ?? 0) < 7 || /mont.?blanc|monte bianco/i.test(r.n ?? '')) continue;
    const p = r.p;
    let L = 0;
    for (let i = 2; i < p.length; i += 2) L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    if (L > 250 && (!best || L > best.L)) best = { r, L };
  }
  if (!best) return null;
  const p = best.r.p, n = p.length;
  // bout côté bourg (origine de la carte), sens où l'on s'enfonce
  const fin = Math.hypot(p[n - 2], p[n - 1]) < Math.hypot(p[0], p[1]);
  const x0 = fin ? p[n - 2] : p[0], z0 = fin ? p[n - 1] : p[1];
  let k = 2, ax = 0, az = 0;
  for (; k < n; k += 2) { // direction prise sur ~25 m
    const j = fin ? n - 2 - k : k;
    ax = p[j] - x0; az = p[j + 1] - z0;
    if (Math.hypot(ax, az) > 25) break;
  }
  const l = Math.hypot(ax, az) || 1, ux = ax / l, uz = az / l;
  const y0 = H(x0, z0);
  // où le relief couvre la voûte ; longueur tant qu'il la couvre
  let dC = -1, long = 0;
  for (let d = 4; d <= 3600; d += 4) {
    const couvert = H(x0 + ux * d, z0 + uz * d) > y0 + TUN_CLE + 1.5;
    if (dC < 0) { if (couvert) dC = d; else if (d > 160) return null; continue; }
    if (!couvert || Math.abs(x0 + ux * d) > data.half - 300 || Math.abs(z0 + uz * d) > data.half - 300) break;
    long = d;
  }
  if (dC < 0 || long < 500) return null;
  const tube = tubeDroit(ctx, {
    nom: 'tunnel-cham', x0, z0, y0, ux, uz, long, sens: -1, leve: 0.05,
    tete: { titre: 'TUNNEL DES CHAVANTS', sous: 'Lyon · route des Alpes ▲' },
  });
  // sol percé devant la tête, pas d'épicéas dans la bouche
  const hl = (dC + 14) / 2;
  ctx.montagne.trous?.([{ x: x0 + ux * (hl - 6), z: z0 + uz * (hl - 6), ux, uz, hl, hw: TUN_HW + 0.75 }]);
  const avant = ctx.montagne.sansArbres;
  ctx.montagne.sansArbres = (x, z) => { const [d, t] = tube.rep(x, z); return (d > -40 && d < dC + 20 && Math.abs(t) < 14) || !!avant?.(x, z); };
  ctx.pois?.push({ id: 'tunnel-chavants', nom: 'Tunnel des Chavants · route de Lyon', emoji: '🏁', x: x0, z: z0 });

  // ---------- la voiture arrivée de Lyon : on peut en descendre et y remonter
  const auto = voitureArrivee(ctx, { vmax: 1.2, acc: 1.1 });
  // (cadre.js) reposé dans le tube, en route vers la sortie
  ctx.entreeCadre = (e) => {
    if (!auto.entrer(e, tube.arrivee(e))) return;
    notify?.(`🏔️ Vallée de Chamonix — le bourg est à ${Math.round(Math.hypot(x0, z0) / 100) / 10} km. ${DRIVE_HELP}`, 7000);
  };
  // RETOUR : en s'enfonçant dans le tube au volant, la route des Alpes se
  // charge cachée ; on y ressort par le tunnel des Chavants, vers Lyon
  const retour = passage(ctx, tube, {
    ville: 'route', porte: 'chamonix', seuil: 30, apres: 90,
    pos: () => ctx.playerPos?.(),
    voiture: () => auto.car,
    repli: (v) => {
      try { sessionStorage.setItem('lyon_voyage', '1'); sessionStorage.setItem('lyon_raccord_alpes', JSON.stringify({ ville: 'route', type: v.kind, teinte: v.rig?.paint, date: Date.now() })); } catch { /* grille habituelle */ }
      const q = new URLSearchParams(location.search); q.set('ville', 'route'); q.delete('arrivee');
      location.search = q.toString();
    },
  });
  return { x: x0, z: z0, y: y0, ux, uz, long, couvert: dC, tube, retour };
}
