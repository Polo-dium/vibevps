// POLICE DE QUARTIER côté serveur (règles : shared/police-quartier.js). Messages : `pol` aux membres du crew qui
// tient le quartier ; `polr` (renfort : agents, victime, agresseur, d'où ils viennent), `polt` (un tir, au but ou
// non), `polf` (fin) à ceux qui sont autour. Les dégâts se décident ici.
import { creerRenforts, creerVeille, etranger, RENFORT, VEILLE } from '../../shared/police-quartier.js';
import { quartierAt } from '../../shared/quartiers.js';
import { crewOf, proprietaire } from './territory.js';

const VU = 170; // m : qui voit la scène
export function creerPoliceQuartier({ players, sendTo, broadcast, broadcastNear, occupe = () => false }) {
  const veille = creerVeille(), renforts = creerRenforts(), crews = new Map();
  const crewDe = (e, now) => { let c = crews.get(e.playerId); if (!c || now - c.t > 5000) crews.set(e.playerId, c = { t: now, crew: crewOf(e.playerId) }); return c.crew; }; // (une lecture en base toutes les 5 s)
  // en ville, au sol, ni dans l'arène, ni dans une salle à part, ni en vol
  const ou = (id, e) => (e.p[1] > VEILLE.PLAFOND || e.p[1] < -30 || e.veh === 2 || occupe(id) ? null : quartierAt(e.p[0], e.p[2]));
  const enCourse = (e) => Boolean(e.course || (e.eq & 192) === 192);
  function signaler(e, g, q, x, z, now) {
    const tenu = proprietaire(q); if (etranger(tenu, crewDe(e, now))) veille.signaler({ tenu, q, g, qui: e.name, x, z }, now);
  }
  let der = 0;
  return {
    renforts,
    tag(playerId, q, x, z) { for (const e of players.values()) if (e.playerId === playerId) { signaler(e, 'tag', q, x, z, Date.now()); return; } },
    course(id, e, on) {
      const now = Date.now(); if (!on) { e.course = false; return; }
      if (e.course || now - (e.courseT ?? 0) < 8000) { e.course = true; return; }
      e.course = true; e.courseT = now; const q = ou(id, e); if (q) signaler(e, 'course', q, e.p[0], e.p[2], now);
    },
    coup(id, e, vid, v, now) {
      const q = ou(vid, v); if (!q || !ou(id, e) || enCourse(e) || enCourse(v) || e.duelWith || v.duelWith) return;
      const i = renforts.coup({ v: vid, a: id, crewV: crewDe(v, now), crewA: crewDe(e, now), tenu: proprietaire(q), x: v.p[0], z: v.p[2] }, now); if (!i) return;
      const dx = v.p[0] - e.p[0], dz = v.p[2] - e.p[2], d = Math.hypot(dx, dz) || 1, r = (n) => Math.round(n * 10) / 10; // (ils arrivent dans le dos de la victime)
      broadcastNear(v.p, VU, { t: 'polr', i: i.id, v: vid, a: id, p: [r(v.p[0] + (dx / d) * 20), r(v.p[1]), r(v.p[2] + (dz / d) * 20)] });
    },
    tick(now) {
      for (const i of [...renforts.en.values()]) {
        const a = players.get(i.a), v = players.get(i.v), p = [i.x, 0, i.z];
        const s = renforts.suite(i, { la: Boolean(a && v), dist: a ? Math.hypot(a.p[0] - i.x, a.p[2] - i.z) : 1e9, tir: a ? Math.max(a.lastShotAt, a.lastHitAt) : 0, pv: a?.hp ?? 0 }, now);
        if (!s) continue;
        if (s.fin) { broadcastNear(p, VU, { t: 'polf', i: i.id, f: s.fin }); continue; }
        broadcastNear(p, VU, { t: 'polt', i: i.id, k: s.tir, a: s.touche ? 1 : undefined });
        if (s.touche) { a.hp -= RENFORT.DEGATS; a.lastDamagedAt = now; broadcast({ t: 'hp', id: i.a, hp: a.hp, pol: 1 }); }
      }
      if (now - der < 500) return; der = now;
      for (const [id, e] of players) {
        const q = ou(id, e), tenu = q && proprietaire(q);
        if (veille.passage(id, { q, tenu, crew: tenu ? crewDe(e, now) : null }, now)) signaler(e, 'entree', q, e.p[0], e.p[2], now);
        const c = (e.eq & 192) === 192; if (c !== Boolean(e.courseVtt)) { e.courseVtt = c; if (c && q && !e.course) signaler(e, 'course', q, e.p[0], e.p[2], now); }
      }
      for (const { tenu, m } of veille.releve(now)) for (const [id, e] of players) if (crewDe(e, now) === tenu && Math.abs(e.p[0]) < 15000 && !occupe(id)) sendTo(e, m);
    },
    partir(id) { veille.oublier(id); renforts.oublier(id); },
  };
}
