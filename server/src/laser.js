// Guidage laser : qui a posé un point, qui le voit, qui a mis au but. Le serveur
// ne fait que valider et relayer ; la bombe reste jugée par ws.js (`bomb`).
import { LASER } from '../../shared/guidage.js';

const triplet = (p) => {
  const q = Array.isArray(p) && p.length === 3 ? p.map(Number) : null;
  return q && q.every((v) => Number.isFinite(v) && Math.abs(v) < 4000) ? q.map((v) => Math.round(v * 10) / 10) : null;
};

export function creerLasers({ players, crewOf, sendTo }) {
  const lasers = new Map(); // id du poseur → { p, fin, playerId, name }
  const crew = (e) => crewOf(e.playerId);
  /** le poseur et ses alliés (sans crew : lui seul) */
  const allies = function* (id, e) {
    const c = crew(e);
    for (const [pid, o] of players) if (pid === id || (c && crew(o) === c)) yield [pid, o];
  };
  const message = (id, l, now) => ({ t: 'laser', id, name: l.name, p: l.p, ms: Math.max(0, l.fin - now) });

  function retirer(id, extra = {}) {
    const l = lasers.get(id);
    if (!l) return false;
    lasers.delete(id);
    // (le poseur a pu partir : son crew est relu d'après son compte)
    for (const [, o] of allies(id, l)) sendTo(o, { t: 'laserFin', id, ...extra });
    return true;
  }

  return {
    lasers,
    poser(id, me, msg, now = Date.now()) {
      if (msg.off) return retirer(id);
      const p = triplet(msg.p);
      if (!p || now - (me.lastLaserAt ?? 0) < LASER.delai) return false;
      if (Math.abs(me.p[0]) > 4000 || Math.hypot(p[0] - me.p[0], p[1] - me.p[1], p[2] - me.p[2]) > LASER.portee + 60) return false;
      me.lastLaserAt = now;
      const l = { p, fin: now + LASER.duree, playerId: me.playerId, name: me.name };
      lasers.set(id, l);
      const vus = new Set();
      for (const [pid, o] of allies(id, me)) { vus.add(pid); sendTo(o, message(id, l, now)); }
      // ceux qui se tiennent dessous voient danser le point rouge
      for (const [pid, o] of players) if (!vus.has(pid) && Math.hypot(o.p[0] - p[0], o.p[2] - p[2]) < LASER.alerte) sendTo(o, { t: 'laserVu', p });
      return true;
    },
    /** à l'arrivée : les lasers de son crew */
    accueillir(id, me, now = Date.now()) {
      const c = crew(me);
      if (c) for (const [pid, l] of lasers) if (l.fin > now && crew(l) === c) sendTo(me, message(pid, l, now));
    },
    /** bombe larguée : ceux d'en dessous la voient tomber */
    larguer(id, me, msg, now = Date.now()) {
      const p = triplet(msg.p), v = triplet(msg.v), c = msg.c ? triplet(msg.c) : null;
      if (!p || !v || Math.hypot(...v) > 500 || now - (me.lastLargueAt ?? 0) < 2500) return false;
      if (Math.hypot(p[0] - me.p[0], p[2] - me.p[2]) > 400) return false;
      me.lastLargueAt = now;
      for (const [pid, o] of players) if (pid !== id && Math.hypot(o.p[0] - p[0], o.p[2] - p[2]) < 2600) sendTo(o, { t: 'largue', id, p, v, c });
      return true;
    },
    /** impact : le laser visé est consommé ; rend le compte du poseur à récompenser */
    impact(id, me, p, elim = 0, now = Date.now()) {
      let best = null;
      for (const [pid, l] of lasers) {
        const d = Math.hypot(l.p[0] - p[0], l.p[1] - p[1], l.p[2] - p[2]);
        if (l.fin > now && d < LASER.but && (pid === id || (crew(l) && crew(l) === crew(me))) && (!best || d < best.d)) best = { pid, l, d };
      }
      if (!best) return null;
      retirer(best.pid, { but: 1, par: me.name, elim });
      return best.pid === id ? null : best.l.playerId;
    },
    partir(id) { retirer(id); },
    tick(now = Date.now()) { for (const [id, l] of lasers) if (l.fin <= now) retirer(id); },
  };
}
