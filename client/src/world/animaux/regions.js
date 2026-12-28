// CE QUE CHAQUE RÉGION DIT AUX BÊTES : bois, prés, villages, pente, altitude, neige (voir regles.js, `milieu`).
import { creerAnimaux } from './index.js';
import { hache } from './regles.js';
import { NEIGE_U } from '../../render/air.js';
import { CARRE } from '../../../../shared/airs.js';

const pente = (H, x, z) => Math.hypot(H(x + 6, z) - H(x - 6, z), H(x, z + 6) - H(x, z - 6)) / 12;
const autour = (f, x, z, r) => f(x + r, z) || f(x - r, z) || f(x, z + r) || f(x, z - r);
const essai = (nom, f) => { try { return f(); } catch (e) { console.warn(`[animaux ${nom}]`, e); return null; } };
/** jamais sur une route : cases de 40 m */
function horsRoute(roads, marge) {
  const G = new Map(), c = 40;
  for (const r of roads ?? []) { if (r.t) continue; const m = marge + (r.w ?? 5) / 2; for (let i = 0; i + 3 < r.p.length; i += 2) { const [ax, az, bx, bz] = [r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3]], s = [ax, az, bx, bz, m]; for (let a = Math.floor((Math.min(ax, bx) - m) / c); a <= Math.floor((Math.max(ax, bx) + m) / c); a++) for (let b = Math.floor((Math.min(az, bz) - m) / c); b <= Math.floor((Math.max(az, bz) + m) / c); b++) { const k = a * 65536 + b; let L = G.get(k); if (!L) G.set(k, (L = [])); L.push(s); } } }
  return (x, z) => { const L = G.get(Math.floor(x / c) * 65536 + Math.floor(z / c)); if (L) for (const [ax, az, bx, bz, m] of L) { const ux = bx - ax, uz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1))); if (Math.hypot(ax + ux * t - x, az + uz * t - z) < m) return false; } return true; };
}

/** Chamonix et la route des Alpes (montagne.js) */
export const animauxMontagne = (ctx, { H, landAt, season, data }) => essai('montagne', () => {
  const route = data.ville === 'route' || !!data.course, loin = horsRoute(data.roads, 2), v = (x, z) => (landAt(x, z)?.town ?? 0) > 0.2, b = (x, z) => (landAt(x, z)?.forest ?? 0) > 0.4;
  const milieu = (x, z) => { const L = landAt(x, z); if (!L) return null; const alt = H(x, z); return { foret: L.forest, pre: Math.max(0, 1 - L.forest - L.rock - L.town * 2 - L.glacier - L.water), ville: L.town, eau: L.water, vigne: 0, roche: L.rock, glacier: L.glacier > 0.15, neige: ctx.montagne.neigeAt?.(x, z) ?? 0, pente: pente(H, x, z), alt, pres_ville: !!autour(v, x, z, 80), pres_bois: !!autour(b, x, z, 60) }; };
  const fixes = []; for (const c of data.course?.vaches ?? []) { if ((ctx.montagne.neigeAt?.(c.x, c.z) ?? 0) > 0.12) continue; // (l'hiver, à l'étable)
    let g = fixes.find((f) => Math.hypot(f.x - c.x, f.z - c.z) < 60); if (!g) fixes.push((g = { x: c.x, z: c.z, r: 13, betes: [] })); g.betes.push({ nom: 'vache', robe: Math.floor(hache(Math.floor(c.x), Math.floor(c.z)) * 2.4) }); }
  return creerAnimaux(ctx, { region: 'alpes', H, milieu, saison: season, libre: loin, rues: route ? [] : (data.roads ?? []).filter((r) => !r.s && !r.t && (r.w ?? 0) >= 4), ville: (x, z) => (landAt(x, z)?.town ?? 0) > 0.3, fixes });
});

/** les Monts d'Or, seuls ou à leur place dans la carte de Lyon (montsdor.js) */
export const animauxOr = (ctx, { H, landAt, season, data, libre, D }) => essai('Monts d’Or', () => {
  const loin = horsRoute(data.roads, 2), v = (x, z) => (landAt(x, z)?.ville ?? 0) > 0.3, b = (x, z) => (landAt(x, z)?.bois ?? 0) > 0.5;
  const milieu = (x, z) => { const L = landAt(x, z); if (!L) return null; return { foret: L.bois, pre: L.roche > 0.2 || L.vigne > 0.3 || L.fruit > 0.4 || L.bois > 0.3 || L.ville > 0.2 ? 0 : Math.max(L.pre, 0.6), ville: L.ville, eau: 0, vigne: L.vigne, roche: L.roche, neige: NEIGE_U.uNeige.value.x, pente: pente(H, x, z), alt: H(x, z), chevres: true, pres_ville: !!autour(v, x, z, 80), pres_bois: !!autour(b, x, z, 60) }; }; // (chèvres : le fromage du Mont d'Or)
  return creerAnimaux(ctx, { region: 'plaine', H, milieu, saison: season, libre: (x, z) => loin(x, z) && (libre?.(x, z, 1) ?? true), rues: (data.roads ?? []).filter((r) => !r.s && !r.t && (r.w ?? 0) >= 4), ville: v, laisses: false, dedans: (p) => !!landAt(p.x, p.z), dx: D?.x ?? 0, dy: D?.y ?? 0, dz: D?.z ?? 0 });
});

/** Lyon : chats des rues calmes, chiens en laisse, renards des balmes la nuit */
export const animauxLyon = (ctx, data) => essai('Lyon', () => {
  const H = (x, z) => { const s = ctx.solY; ctx.solY = -1e9; const y = ctx.terrainHeight?.(x, z) ?? 0; ctx.solY = s; return y; }, B = ctx.worldBound ?? 3400, rues = (data.roads ?? []).filter((r) => !r.t && !r.b && !r.m && r.w >= 3), loin = horsRoute(rues, -0.6);
  const milieu = (x, z) => (Math.abs(x) > B || Math.abs(z) > B ? null : { foret: ctx.foretAt?.(x, z) ?? 0, pre: 0, ville: 0, eau: (ctx.waterDistance?.(x, z) ?? 99) < 3 ? 1 : 0, vigne: 0, roche: 0, neige: 0, pente: 0, alt: 170 + H(x, z) });
  return creerAnimaux(ctx, { region: 'ville', H, milieu, genres: ['renard'], rues, libre: loin, dedans: (p) => Math.abs(p.x) < B && Math.abs(p.z) < B });
});

/** le pays autour de Lyon (couronne.js) et les prés au bord de l'autoroute (autoroute.js) */
export const animauxPays = (ctx) => essai('pays', () => {
  const B = ctx.worldBound ?? 3400, C = ctx.couronne, H = (x, z) => ctx.terrainHeight(x, z), O = {}, loinDe = (p) => Math.max(Math.abs(p.x), Math.abs(p.z)), or = (x, z) => ctx.carteContinue && x > CARRE.x0 - 60 && x < CARRE.x1 + 60 && z > CARRE.z0 - 60 && z < CARRE.z1 + 60;
  if (!C && !ctx.autoroute) return null;
  const route = (x, z) => { const A = ctx.autoroute; if (A?.etat !== 'pret' || !A.T.pres(x, z)) return null; const o = A.T.projeter(x, z, 205, null, O); return o ? { d: Math.abs(o.d), de: o.p.de, s: o.s, bord: Math.max(o.p.ga ?? 0, o.p.dr ?? 0) } : null; };
  const pays = (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < 15800 ? C?.pays?.(x, z) : null);
  const milieu = (x, z) => {
    if (Math.max(Math.abs(x), Math.abs(z)) < B + 60 || or(x, z)) return null;
    const r = route(x, z), P = pays(x, z); if (r && r.d < r.bord + 34) return null; if (!P && (!r || r.d > r.de - 14)) return null;
    const bois = P ? P.bois : ctx.autoroute.boise?.(x, z, r.s) ?? false; if (P?.bati) return null;
    return { foret: bois ? 1 : 0, pre: bois ? 0 : P ? (P.vert ? 1 : 0) : 1, ville: 0, eau: 0, vigne: 0, roche: 0, neige: NEIGE_U.uNeige.value.x, pente: pente(H, x, z), alt: 168 + H(x, z), pres_ville: !!P && hache(Math.floor(x / 300), Math.floor(z / 300), 8) < 0.3, pres_bois: bois || hache(Math.floor(x / 300), Math.floor(z / 300), 9) < 0.4 };
  };
  return creerAnimaux(ctx, { region: 'plaine', H, milieu, laisses: false, libre: (x, z) => { const r = route(x, z); return !r || r.d > r.bord + 24; }, dedans: (p) => loinDe(p) > B - 100 && !or(p.x, p.z) && p.y < 3000, pret: (p) => (C && loinDe(p) < 15800 ? C.etat === 'pret' : ctx.autoroute?.etat === 'pret') });
});
