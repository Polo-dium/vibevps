// VOYAGES INSTANTANÉS (26/12/2026, Polo : « faudra ajouter un voyage instantané vers la base et l'aérodrome via le
// menu ») : Bellecour, l'aérodrome de Bron, le fort du Mont Thou. Menu ☰ → Jouer, menu Commandes (N), carte (M).
// Le pays se charge en jouant : si le sol n'est pas prêt, on le dit et on part dès qu'il tient.
//   ctx.voyages = { aller(id), vers(x, z) } — ids : 'bellecour' | 'bron' | 'fort'
import { state } from '../state.js';
import { EN } from '../i18n.js';
import { CAP, PLACES, Y } from '../../../shared/bron.js';

const T = (fr, en) => (EN ? en : fr), attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const page = (ville, arrivee) => { const q = new URLSearchParams(location.search); if (ville) q.set('ville', ville); else q.delete('ville'); if (arrivee) q.set('arrivee', arrivee); else q.delete('arrivee'); try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* rien */ } location.search = q.toString(); };

export function createVoyages(ctx, { controls, depart, jetpackOff }) {
  let encours = null;
  /** descend de tout ce qui porte le joueur (avion en vol compris : il rentre à sa place) */
  function libre() {
    if (ctx.inHiFi || ctx.dansCoco || ctx.course || ctx.trainVoyage) { ctx.notify?.(T('Pas maintenant : sors d’abord d’ici.', 'Not now: leave this place first.')); return false; }
    ctx.abortRides?.forEach?.((f) => { try { f(); } catch { /* le suivant */ } });
    jetpackOff?.(); ctx.guide?.stop?.(); return true;
  }
  const poser = (x, y, z, cap, mot) => { if (!libre()) return false; ctx.teleport(x, y, z, cap); ctx.setLook?.(cap, 0); ctx.notify?.(mot, 6000); return true; };
  async function patienter(test, s, mot) { // dit pourquoi on attend, une fois
    for (let k = 0, dit = false; k < s * 10; k++) { const r = test(); if (r) return r; if (r === null) return false; if (!dit && k > 3) { dit = true; ctx.notify?.(mot, 8000); } await attendre(100); }
    return false;
  }
  const DEST = {
    /** la carte vue du ciel : on choisit, on y est jeté (ui/arrivee.js) */
    async ciel() { if (ctx.ville) { page(null, null); return true; } if (!libre()) return false; return ctx.arrivee?.ouvrir() ?? false; },
    bellecour() {
      if (ctx.ville) { page(null, null); return true; }
      return poser(depart.x, (ctx.terrainHeight?.(depart.x, depart.z) ?? 0) + 0.2, depart.z, depart.ry, T('🏙️ Place Bellecour.', '🏙️ Place Bellecour.'));
    },
    async bron() {
      if (ctx.ville) { page(null, 'bron'); return true; }
      const B = ctx.bron; if (!B) { const a = ctx.airport; return a ? poser(a.x - 12, (ctx.terrainHeight?.(a.x, a.z) ?? 0) + 0.3, a.z, 0, '✈️') : false; }
      B.charger();
      const pret = await patienter(() => (B.etat === 'echec' ? null : B.etat === 'pret' && !B.restant()), 90, T('✈️ En route pour Bron : le paysage se charge, tu peux continuer à jouer.', '✈️ Off to Bron: the landscape is loading, keep playing.'));
      if (!pret) { ctx.notify?.(T('✈️ Bron n’a pas pu se charger. Réessaie dans un moment.', '✈️ Bron could not load. Try again in a moment.')); return false; }
      const [x, z] = PLACES.arrivee; return poser(x, Y + 0.1, z, CAP.est, T('✈️ Aérodrome de Lyon-Bron. Les avions sont devant toi, le Rafale tout à droite. Retour : la navette, derrière toi.', '✈️ Lyon-Bron airfield. The planes are in front of you, the Rafale far right. Way back: the shuttle behind you.'));
    },
    /** le val des Veilleurs (world/foret) : une page à lui */
    foret() { page('foret', null); return true; },
    /** retour du val : au pied de la fleur de Zéphyrin, sur le bloc de Couzon */
    async couzon() {
      if (ctx.ville) { page(null, 'couzon'); return true; } const K = ctx.carteContinue; if (!K || K.etat === 'echec') return false; K.charger();
      const avant = globalThis.__orBudget; globalThis.__orBudget = Math.max(avant ?? 0, 9); // (on l'attend : des tranches deux fois plus longues)
      const B = await patienter(() => (K.etat === 'echec' ? null : K.etat === 'pret' && K.O?.bivouacCouzon), 240, T('🌸 Le bivouac de Couzon revient, tu peux continuer à jouer.', '🌸 Couzon is coming back, keep playing.')); globalThis.__orBudget = avant;
      if (!B || !libre()) return false; const f = B.fleur; K.O.teleport(f.x + 1.1, f.y + 0.4, f.z + 0.8, 0.9); ctx.setLook?.(0.9, -0.1); ctx.notify?.(T('🌸 Le bivouac de Couzon. La fleur te reconnaît.', '🌸 Couzon. The flower knows you.'), 6000); return true;
    },
    async fort() {
      const O = ctx.ville === 'montsdor' ? ctx : ctx.carteContinue?.O ?? null, K = ctx.carteContinue;
      if (ctx.ville === 'montsdor' ? !ctx.fort : !K || K.etat === 'echec') { page('montsdor', 'fort'); return true; } // (appareil à peu de mémoire : l'autre page)
      if (ctx.ville !== 'montsdor') {
        K.charger();
        const pret = await patienter(() => (K.etat === 'echec' ? null : (K.etat === 'sol' || K.etat === 'pret') && !!K.O?.fort), 120, T('🛡️ En route pour le fort : les Monts d’Or se chargent, tu peux continuer à jouer.', '🛡️ Off to the fort: the Monts d’Or are loading, keep playing.'));
        if (!pret) { ctx.notify?.(T('🛡️ Les Monts d’Or n’ont pas pu se charger. Réessaie dans un moment.', '🛡️ The Monts d’Or could not load. Try again in a moment.')); return false; }
      }
      if (!libre()) return false;
      const F = (ctx.ville === 'montsdor' ? O : K.O).fort, hangar = F.badge >= 1; F.aller(hangar ? 'hangar' : 'parvis');
      ctx.notify?.(hangar ? T('🛡️ Le fort des Gones, grand hangar.', '🛡️ Fort des Gones, main hangar.') : T('🛡️ Le fort des Gones : le portail est devant toi.', '🛡️ Fort des Gones: the gate is ahead.'), 6000); return true;
    },
  };
  const V = {
    async aller(id) { if (!DEST[id] || encours) return false; if (id === 'ciel') return DEST.ciel(); encours = id; try { return await DEST[id](); } finally { encours = null; } },
    /** le voyage qui mène à un point de la carte trop loin pour y aller à pied */
    vers: (x, z) => (ctx.ville || !ctx.worldBound ? null : Math.hypot(x - PLACES.arrivee[0], z - PLACES.arrivee[1]) < 900 ? 'bron' : ctx.carteContinue?.O?.fort && Math.hypot(x + 2945, z + 9100) < 700 ? 'fort' : null),
    get encours() { return encours; },
  };
  addEventListener('lyon:voyage', (e) => { state.overlayOpen = false; V.aller(e.detail); });
  // arrivée d'une autre page (?arrivee=bron|fort)
  const a = new URLSearchParams(location.search).get('arrivee');
  if (a === 'bron' || a === 'fort' || a === 'couzon') {
    const q = new URLSearchParams(location.search); q.delete('arrivee'); history.replaceState(null, '', `${location.pathname}${q.toString() ? `?${q}` : ''}${location.hash}`);
    let fait = false, t = 0; ctx.updatables.push((dt) => { if (!fait && (t += dt) > 1) { fait = true; V.aller(a); } });
  }
  return V;
}
