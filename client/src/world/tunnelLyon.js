// TUNNEL DE L'EST (19/12/2026, demande de Polo) : la sortie de Lyon vers la
// route des Alpes est un VRAI tunnel où l'on roule — plus d'arche ni de
// touche E. Tête de béton sur une grande rue qui file vers l'est, au bord de
// la carte, puis un tube droit de 3,6 km posé au niveau du sol (au-delà de la
// carte il n'y a que la campagne peinte : le tube long n'est dessiné que
// lorsqu'on regarde dans son axe, de dehors on ne voit que la tête et sa
// galerie de béton). Même gabarit et mêmes textures que les tunnels de la
// route (tunnelDecor.js).
// Dans le cadre `monde.html` (cadre.js) : dès qu'on y entre en voiture, la
// route des Alpes se charge dans une page cachée ; quand elle est prête, on y
// est reposé au même endroit du tube, à la même vitesse — aucun écran. Hors
// cadre (page ouverte directement) : au bout de 420 m, l'ancien changement de
// page derrière la vue du tunnel.
import { tubeDroit, passage } from './tunnelDroit.js';
import { entrerTunnel } from './raccordAlpes.js';
import { voitureArrivee } from './voitureArrivee.js';
import { DRIVE_HELP } from './carModels.js';

const LONG = 3600, GAL = 48;

export function buildTunnelLyon(ctx, { controls, state }) {
  const B = ctx.worldBound;
  if (!B || !ctx.colliders?.nearby) return null;
  const Hsol = ctx.terrainHeight;
  const H = (x, z) => { const s = ctx.solY; ctx.solY = -1e9; const h = Hsol?.(x, z) ?? 0; ctx.solY = s; return h; };
  // obstacle haut (mur, tronc, mobilier) au point donné
  const plein = (x, z) => ctx.colliders.nearby(x, z, 2).some((b) => b.maxY - b.minY > 1.2 &&
    x > b.minX - 0.6 && x < b.maxX + 0.6 && z > b.minZ - 0.6 && z < b.maxZ + 0.6);
  // SITE : une rue carrossable qui file vers l'est à moins de 130 m du bord de
  // la carte (au-delà il n'y a plus ni immeuble ni arbre), couloir dégagé —
  // rien dans le gabarit du tube, rien dans celui de la tête et de la galerie
  const cands = [];
  // (le bâti OSM s'arrête bien avant le bord du terrain : le « bord » est celui des rues)
  let XM = -Infinity;
  for (const r of ctx.streetRoads ?? []) for (let i = 0; i < r.p.length; i += 2) if (r.p[i] > XM) XM = r.p[i];
  for (const r of ctx.streetRoads ?? []) {
    if (r.t || r.m || r.b || r.ps || (r.w ?? 0) < 5.5) continue;
    const p = r.p;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz);
      if (l < 8 || Math.abs(dx) / l < 0.8) continue;
      const x = p[i] + dx / 2, z = p[i + 1] + dz / 2;
      if (x < XM - 320 || Math.abs(z) > B - 200) continue;
      const ux = Math.abs(dx) / l, uz = (Math.sign(dx) || 1) * dz / l;
      const y = H(x, z);
      let obst = 0, tete = 0, relief = 0;
      for (let d = -4; d < 420; d += 3) {
        for (const o of [-4.6, -2, 0, 2, 4.6]) if (plein(x + ux * d + uz * o, z + uz * d - ux * o)) obst++;
        if (d < GAL + 2) for (const o of [-6.6, 6.6]) if (plein(x + ux * d + uz * o, z + uz * d - ux * o)) tete++;
        if (d < 3) for (const o of [-11, -8.5, 8.5, 11]) if (plein(x + ux * d + uz * o, z + uz * d - ux * o)) tete++;
        if (d > 0) relief = Math.max(relief, Math.abs(H(x + ux * d, z + uz * d) - y));
      }
      cands.push({ score: -obst * 40 - tete * 15 - relief * 60 - Math.abs(z) * 0.004 + (r.w ?? 0) * 2 + (x - XM) * 0.03, x, z, y, ux, uz, obst, tete, relief, w: r.w });
    }
  }
  cands.sort((a, b) => b.score - a.score);
  const best = cands[0];
  ctx.tunnelEst = { cands: cands.slice(0, 6), n: cands.length, XM };
  if (!best || best.obst > 0 || best.tete > 3 || best.relief > 0.6) return null;
  const { x: x0, z: z0, y: y0, ux, uz } = best;
  const banlieue = ctx.scene.getObjectByName('banlieue-3d');
  const tube = tubeDroit(ctx, {
    nom: 'tunnel-est', x0, z0, y0, ux, uz, long: LONG,
    tete: { titre: 'TUNNEL DE L’EST', sous: '▲ Route des Alpes · Mont Blanc' },
    surAxe: (axe, dc) => { if (banlieue) banlieue.visible = !(axe && dc > 6); },
  });
  ctx.pois?.push({ id: 'course-mont-blanc', nom: 'Tunnel de l’Est · route des Alpes, Mont Blanc', emoji: '🏁', x: x0, z: z0 });
  // RETOUR DE LA ROUTE (cadre.js) : reposé dans le tube, en route vers Lyon
  const auto = voitureArrivee(ctx);
  ctx.entreeCadre = (e) => {
    if (!auto.entrer(e, tube.arrivee(e, 420))) return;
    ctx.notify?.(`🏙️ Lyon — sortie du tunnel de l’Est. ${DRIVE_HELP}`, 7000);
  };
  passage(ctx, tube, {
    ville: 'route', porte: 'lyon',
    pos: () => controls.position,
    voiture: () => { const v = controls.vehicle; return state.driving && v?.rig && v.kind && !v.bike && !v.plane && !v.remoteControl ? v : null; },
    repli: (v) => { state.overlayOpen = true; entrerTunnel(v.kind); },
  });
  return { x: x0, z: z0, y: y0, ux, uz, tunnel: true, obst: best.obst, relief: best.relief };
}
