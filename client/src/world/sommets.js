// SOMMETS ET POINTS DE DÉPART (18/12/2026, Polo : « une fois arrivé en haut
// du Mont Blanc, un point de spawn automatique, bravo vous avez gravi le
// Mont Blanc, même si on y arrive avec le jetpack, et pouvoir remonter au
// Mont Blanc pour refaire des descentes ») — monde de Chamonix.
//   - Arriver au sommet d'un 3 000 nommé (à pied, à ski, en parapente, au
//     jetpack) : son nom et son altitude s'affichent ; au MONT BLANC, bravo,
//     confettis, et le sommet devient un point de départ (`lyon_mb_gravi`).
//   - Bouton ⛰️ (sous les jumelles) : points de départ — Chamonix, Aiguille du
//     Midi, Brévent, Flégère, et le Mont Blanc une fois gravi.
import { state } from '../state.js';
import { ouvrirChoix } from '../ui/choix.js';

const propre = (n) => String(n).split(' / ')[0];
const CLE = 'lyon_mb_gravi';

export function createSommets(ctx, { controls, notify, audio, confetti }) {
  if (ctx.ville !== 'chamonix') return null;
  const data = ctx.montagne?.data;
  const H = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  const peaks = (data?.peaks ?? []).filter((p) => p[3] && p[2] >= 2400).map(([x, z, alt, n]) => ({ x, z, alt, nom: propre(n) }));
  const mb = peaks.find((p) => p.nom === 'Mont Blanc');
  let gravi = false;
  try { gravi = localStorage.getItem(CLE) === '1'; } catch { /* rien */ }
  const vus = new Set();

  // sommet atteint : à 70 m du point, pas plus de 30 m sous le sommet du relief
  let t = 0;
  ctx.updatables.push((dt) => {
    if ((t -= dt) > 0) return;
    t = 0.5;
    const p = ctx.playerPos?.();
    if (!p) return;
    for (const pk of peaks) {
      if (vus.has(pk.nom) || pk.alt < 3000) continue;
      if (Math.hypot(p.x - pk.x, p.z - pk.z) > 70) continue;
      if (p.y < H(pk.x, pk.z) - 30) continue;
      vus.add(pk.nom);
      if (pk === mb) {
        notify?.('🏔️ BRAVO ! Vous avez gravi le MONT BLANC — 4 807 m, le toit des Alpes ! Le sommet devient un point de départ (bouton ⛰️).', 9000);
        confetti?.(60);
        audio?.trophy?.();
        if (!gravi) { gravi = true; try { localStorage.setItem(CLE, '1'); } catch { /* rien */ } }
      } else {
        const d = mb ? Math.hypot(mb.x - p.x, mb.z - p.z) : 0;
        notify?.(`⛰️ Sommet : ${pk.nom} — ${pk.alt.toLocaleString('fr-FR')} m${mb && d > 300 ? ` (le Mont Blanc, 4 807 m, est à ${(d / 1000).toFixed(1).replace('.', ',')} km)` : ''}`, 6000);
        audio?.ping?.();
      }
    }
  });

  // points de départ
  const gareHaute = (re) => {
    const l = ctx.remontees?.lines?.find((x) => re.test(x.n ?? ''));
    if (!l) return null;
    const a = l.a0, b = l.a1, haut = H(b[0], b[2]) > H(a[0], a[2]) ? b : a;
    return { x: haut[0] + 14, z: haut[2] + 14 };
  };
  const pk = (re) => peaks.find((p) => re.test(p.nom));
  const departs = () => {
    const out = [{ label: '🏘️ Chamonix (centre)', p: ctx.villeSpawn }];
    const midi = pk(/^Aiguille du Midi$/);
    if (midi) out.push({ label: '🗼 Aiguille du Midi · terrasse, 3 842 m (wingsuit)', p: ctx.aiguille?.terrasse ?? { x: midi.x, z: midi.z } });
    if (ctx.aiguille) out.push({ label: '🎿 Aiguille du Midi · départ à ski', p: ctx.aiguille.sortieSki });
    for (const [re, nom] of [[/Brévent/, 'Le Brévent'], [/Flégère/, 'La Flégère'], [/Grands Montets|Bochard/, 'Grands Montets (Bochard)']]) {
      const g = gareHaute(re);
      if (g) out.push({ label: `🚠 ${nom} · ${Math.round(H(g.x, g.z)).toLocaleString('fr-FR')} m`, p: g });
    }
    if (mb) out.push(gravi ? { label: '🏔️ Sommet du Mont Blanc · 4 807 m', p: { x: mb.x, z: mb.z } } : { label: '🔒 Mont Blanc — gravis-le une fois pour le débloquer', p: null });
    return out;
  };
  function aller(p) {
    if (!p) { notify?.('🔒 Monte une première fois au sommet du Mont Blanc (à pied, à ski, en parapente, au jetpack…) : il deviendra un point de départ.', 7000); return; }
    const y = (p.y ?? H(p.x, p.z)) + (p.ry != null && p.y != null ? 0.05 : 0.6); // (terrasse : au-dessus du relief)
    if (ctx.glisse?.etat?.mode === 'vol') ctx.glisse.decoller(); // voile repliée
    const perche = p.y != null && p.y - H(p.x, p.z) > 1.5;
    if (perche) ctx.glisse?.retirer?.();
    const ski = ctx.glisse?.etat?.mode;
    controls.teleport(p.x, y, p.z, p.ry);
    if (ski) ctx.glisse.placer?.(p.x, p.z);
    notify?.(perche ? '⛰️ 3 842 m ! E ou X au portillon jaune : wingsuit. Y : parapente. L’ascenseur descend au musée.' : '⛰️ Te voilà ! K : skis / snowboard, Y : parapente, X : wingsuit.', 5500);
  }
  const ouvrir = () => ouvrirChoix({
    titre: '⛰️ Points de départ',
    texte: 'Où veux-tu commencer ta descente ?',
    options: departs().map((d) => ({ label: d.label, action: () => aller(d.p) })),
  });
  const b = document.createElement('button');
  b.id = 'bt-departs';
  b.textContent = '⛰️';
  b.title = 'Points de départ';
  b.style.cssText = 'position:fixed;right:max(14px,env(safe-area-inset-right));top:calc(env(safe-area-inset-top) + 158px);z-index:27;width:54px;height:54px;border-radius:50%;border:2px solid #3fae9a;background:rgba(20,26,34,.72);font-size:26px;line-height:1;cursor:pointer;touch-action:manipulation';
  b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (!state.overlayOpen) ouvrir(); });
  b.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  document.body.appendChild(b);
  ctx.sommets = { ouvrir, aller, get gravi() { return gravi; }, departs };
  return ctx.sommets;
}
