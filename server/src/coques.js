// COQUE DES APPAREILS : le serveur compte (règles pures : shared/coque.js). Aux commandes, tout ce qu'on reçoit va à
// l'appareil. Messages : `coque { id, k (0..100), e (étage), by }` au pilote et au tireur ; `mabat` à tous quand il est perdu
// (c'est le client du pilote qui s'éjecte, puis dit où tombe l'épave : `epave`, relayé aux alentours). L'étage est aussi dans
// les états (`et`, dernier champ) : tout le monde voit la fumée et le feu.
import { COQUES, PEINE, creerCoque, frapper, part, vieillir } from '../../shared/coque.js';
import { AIR } from './etats.js';

const CREDIT = 45_000, PORTEE = 1300, pct = (c) => Math.ceil(part(c) * 100);
const nombres = (l, n, max) => Array.isArray(l) && l.length === n && l.every((x) => Number.isFinite(x) && Math.abs(x) <= max);

export function creerCoques({ players, sendTo, pres, crediter }) {
  const dire = (id, e, by) => { const m = { t: 'coque', id, k: pct(e.coq), e: e.coq.e }; if (by) m.by = by; sendTo(e, m); if (by && by !== id) sendTo(players.get(by), m); };
  function perdre(id, e, now) { const par = e.coq.par && now - e.coq.parT < CREDIT ? e.coq.par : null; dire(id, e, par); crediter(par, id, e.coq.vjet); }
  function appliquer(id, e, points, by, now) {
    const c = e.coq; if (!c || c.n <= 0) return; if (by) { c.par = by; c.parT = now; }
    const w = frapper(c, points); e.et = c.e; if (w >= 0) e.dirty = true; if (w === 3) perdre(id, e, now); else dire(id, e, by);
  }
  return {
    /** à chaque état reçu : une coque neuve par vol */
    suivre(e, msg, now = Date.now()) {
      if (e.veh !== 2) { e.coq = null; e.et = 0; return; }
      if (e.coq?.vjet !== e.vjet) { e.coq = creerCoque(e.vjet); e.et = 0; } e.volAt = now; e.pose = msg.ps === 1;
    },
    /** un joueur déclare une touche ; true : la cible est aux commandes, c'est réglé ici */
    tirer(id, me, cibleId, cible, msg, now = Date.now()) {
      if (cible.veh !== 2 || !cible.coq) return false;
      if (Math.hypot(me.p[0] - cible.p[0], me.p[1] - cible.p[1], me.p[2] - cible.p[2]) > PORTEE) return true;
      const char = me.veh === 1 && me.vt === 10, lourd = msg.r && (char || (me.veh === 2 && me.vjet === 2) || (!me.veh && me.wpn === 5)); // roquettes du Tigre, bazooka, obus
      if (lourd) { if (now - (me.lourdAt ?? 0) < 350) return true; me.lourdAt = now; }
      const dmg = Math.max(1, Math.floor(Number(msg.dmg) || 1)); if (!lourd && dmg > 55) { if (now - (me.lastBigHitAt ?? 0) < 900) return true; me.lastBigHitAt = now; }
      const bord = me.veh === 2 && me.vjet !== 3 || me.bord?.role === 'tireur';
      appliquer(cibleId, cible, lourd ? (char ? PEINE.obus : PEINE.roquette) : bord ? (me.veh === 2 && !me.vjet ? PEINE.helice : PEINE.canon) : PEINE.balle(dmg), id, now); return true;
    },
    missile(by, cibleId, now = Date.now()) { const e = players.get(cibleId); if (e?.coq) appliquer(cibleId, e, PEINE.missile, by, now); },
    /** une fois par seconde : le feu, la réparation au sol */
    tick(dt, now = Date.now()) {
      for (const [id, e] of players) { const c = e.coq; if (!c || c.n <= 0 || (c.n >= c.max && !c.e) || (!e.pose && c.e !== 2)) continue;
        const w = vieillir(c, dt, e.pose); e.et = c.e; if (w >= 0) e.dirty = true; if (w === 3) perdre(id, e, now); else dire(id, e); }
    },
    /** le pilote a quitté l'appareil en l'air : sa chute, vue de tous */
    epave(id, me, msg, now = Date.now()) {
      if (now - (me.volAt ?? 0) > 4000 || now - (me.epAt ?? 0) < 2500 || !COQUES[msg.g]) return false;
      if (!nombres(msg.v, 3, 900)) return false; // (pas de position : chacun part de l'appareil qu'il voit)
      me.epAt = now; pres(me.p, AIR, { t: 'epave', id, g: msg.g, v: msg.v, f: msg.f ? 1 : 0 }, id); return true;
    },
  };
}
