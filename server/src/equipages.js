// Les places à bord des hélicoptères (shared/equipage.js). Le serveur seul dit qui est assis où : deux joueurs qui montent
// au même instant n'ont pas la même place. Messages : `bord { h, s }` (monter chez le pilote h, place s ; ou changer de place),
// `bord {}` (descendre) → `equip { h, l: [id | null, …] }` à tous, `l: []` quand l'appareil n'a plus personne ou plus de pilote.
import { MONTER, SIEGES, roleDe } from '../../shared/equipage.js';

export function creerEquipages({ players, broadcast, sendTo }) {
  const E = new Map(); // id du pilote → { vjet, l }
  const dire = (h) => { const e = E.get(h); broadcast({ t: 'equip', h, l: e && e.l.some(Boolean) ? e.l : [] }); if (e && !e.l.some(Boolean)) E.delete(h); };
  function descendre(id) {
    const p = players.get(id); if (p) p.bord = null;
    for (const [h, e] of E) { const s = e.l.indexOf(id); if (s < 0) continue; e.l[s] = null; dire(h); }
  }
  function vider(h) { const e = E.get(h); if (!e) return; for (const id of e.l) { const p = id && players.get(id); if (p) p.bord = null; } E.delete(h); broadcast({ t: 'equip', h, l: [] }); }
  return {
    recevoir(id, me, msg) {
      const h = String(msg.h ?? ''); if (!h) { descendre(id); return; }
      const P = players.get(h), s = Math.floor(Number(msg.s)), places = P?.veh === 2 ? SIEGES[P.vjet] : null, refus = () => sendTo(me, { t: 'equip', h, l: E.get(h)?.l ?? [], non: 1 });
      if (!places?.[s] || h === id || me.veh) { refus(); return; }
      const dedans = me.bord?.h === h;
      if (!dedans && Math.hypot(P.p[0] - me.p[0], P.p[1] - me.p[1], P.p[2] - me.p[2]) > MONTER) { refus(); return; }
      let e = E.get(h); if (e && e.vjet !== P.vjet) { vider(h); e = null; }
      if (e?.l[s]) { if (e.l[s] !== id) refus(); return; }
      if (me.bord && !dedans) descendre(id);
      e = E.get(h) ?? { vjet: P.vjet, l: places.map(() => null) }; E.set(h, e);
      const avant = e.l.indexOf(id); if (avant >= 0) e.l[avant] = null; e.l[s] = id; me.bord = { h, s, role: roleDe(P.vjet, s) }; dire(h);
    },
    /** après chaque état reçu : le pilote a posé ou quitté l'appareil, le passager a pris un autre véhicule */
    suivre(id, me) { const e = E.get(id); if (e && (me.veh !== 2 || me.vjet !== e.vjet)) vider(id); if (me.bord && me.veh) descendre(id); },
    partir(id) { vider(id); descendre(id); },
    accueillir(entry) { for (const [h, e] of E) sendTo(entry, { t: 'equip', h, l: e.l }); },
    /** même appareil : on ne se blesse pas entre soi */
    ensemble: (a, b) => { const h = (x) => players.get(x)?.bord?.h ?? x; return h(a) === h(b); },
    liste: () => E,
  };
}
