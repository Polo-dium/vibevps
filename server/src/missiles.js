// MISSILES GUIDÉS : le serveur les fait voler et décide (règles pures : shared/missiles.js). Le tireur ne donne que sa
// cible et la direction du départ ; il signale aussi le mur ou la colline qui l'arrête (le serveur n'a pas la carte).
//   reçus  mlock { c, k } · mtir { c, d } · mleurre · mmur { i }
//   émis   mlock { id, k } au visé · mis { i, by, c, k, p, d, s } · mup { m } · mdev { i } · mleurre { id } · mfin { i, w, p }
import { DEGATS, GENRES, LEURRES, avancerMissile, creerMissile, creerReserve, genreDe, pointChaud, trompe } from '../../shared/missiles.js';

const VU = 7000, C = (v) => Math.round(v * 100) / 100, D3 = (v) => Math.round(v * 1000) / 1000;
const ecart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** blesser(tireurId, cibleId, degats, now) : applique les dégâts (ws.js) */
export function creerMissiles({ players, sendTo, blesser }) {
  const vols = new Map(); let suivant = 1, tour = 0, avant = 0;
  const genre = (e) => (e?.veh === 2 ? genreDe(e.vjet) : null);
  const cible = (id, moi) => { const e = players.get(String(id ?? '')); return e && e !== moi && e.veh > 0 && !((e.eq ?? 0) & 192) ? e : null; }; // (en course de VTT : intouchable)
  const dire = (p, obj) => { for (const e of players.values()) if (Math.abs(e.p[0] - p[0]) < VU && Math.abs(e.p[2] - p[2]) < VU) sendTo(e, obj); };
  const vit = (e) => e.mv ?? [0, 0, 0];
  const fin = (m, w) => { vols.delete(m.i); dire(m.p, { t: 'mfin', i: m.i, w, c: m.c, p: m.p.map(C) }); };
  const devier = (m, e) => { m.leurre = pointChaud(e.p, vit(e)); dire(m.p, { t: 'mdev', i: m.i, p: m.leurre.p.map(C), v: m.leurre.v.map(C) }); };

  return {
    vols,
    /** vitesse d'un joueur au volant ou aux commandes, lissée (appelé à chaque état reçu) */
    suivre(e, p, now) {
      if (!e.veh) { e.mv = null; e.mt = 0; return; }
      const dt = (now - (e.mt || 0)) / 1000;
      if (e.mt && dt > 0.02 && dt < 1.5 && ecart(p, e.mp) < 700 * dt + 60) { const k = 1 - Math.exp(-dt / 0.22); e.mv = [0, 1, 2].map((i) => (e.mv?.[i] ?? 0) + ((p[i] - e.mp[i]) / dt - (e.mv?.[i] ?? 0)) * k); } else if (dt >= 1.5) e.mv = [0, 0, 0];
      if (!e.mt || dt > 0.02) { e.mp = p; e.mt = now; }
    },
    viser(id, me, msg, now = Date.now()) {
      const g = genre(me), e = cible(msg.c, me); if (!g || !e || now - (me.mlAt ?? 0) < 90) return false;
      const k = Math.max(0, Math.min(2, Math.floor(Number(msg.k) || 0))); if (k && ecart(me.p, e.p) > GENRES[g].portee + 500) return false;
      me.mlAt = now; sendTo(e, { t: 'mlock', id, k }); return true;
    },
    tirer(id, me, msg, now = Date.now()) {
      const g = genre(me), e = cible(msg.c, me), d = Array.isArray(msg.d) && msg.d.length === 3 ? msg.d.map(Number) : null;
      if (!g || !e || !d || d.some((x) => !Number.isFinite(x)) || Math.hypot(...d) < 0.5 || ecart(me.p, e.p) > GENRES[g].portee + 400) return false;
      if (now - (me.mtAt ?? 0) < 700 || now < (e.leurreFin ?? 0)) return false;
      if (me.mst?.g !== g) me.mst = { g, r: creerReserve(GENRES[g].stock, GENRES[g].recharge * 0.94) }; // (une horloge de client en avance ne perd pas son tir)
      if (!me.mst.r.prendre(now)) return false;
      me.mtAt = now; const m = Object.assign(creerMissile(g, me.p, d, Math.hypot(...vit(me))), { i: suivant++, by: id, c: String(msg.c) });
      vols.set(m.i, m); dire(m.p, { t: 'mis', i: m.i, by: id, c: m.c, k: g, p: m.p.map(C), d: m.d.map(D3), s: C(m.s) }); return true;
    },
    leurrer(id, me, now = Date.now()) {
      if (!genre(me)) return false; me.lst ??= creerReserve(LEURRES.charges, LEURRES.recharge * 0.94);
      if (!me.lst.prendre(now)) return false;
      me.leurreFin = now + LEURRES.duree * 1000; dire(me.p, { t: 'mleurre', id }); for (const m of vols.values()) if (m.c === id && trompe(m, me.p)) devier(m, me); return true;
    },
    /** le tireur a vu son missile s'écraser */
    mur(id, msg) { const m = vols.get(Number(msg.i)); if (!m || m.by !== id) return false; fin(m, 'mur'); return true; },
    tick(now = Date.now()) {
      const dt = Math.min(0.3, (now - (avant || now)) / 1000); avant = now; if (!vols.size) return; tour++;
      for (const m of [...vols.values()]) {
        const e = players.get(m.c); if (!e || !(e.veh > 0)) { fin(m, 'perdu'); continue; } // (sorti de l'appareil : plus de cible)
        if (now < (e.leurreFin ?? 0) && trompe(m, e.p)) devier(m, e);
        const v = vit(e), age = Math.min(0.35, (now - (e.mt || now)) / 1000), c = { p: e.p.map((x, i) => x + v[i] * age), v };
        let w = null; const n = Math.max(1, Math.ceil(dt / 0.034)); for (let k = 0; k < n && !w; k++) { w = avancerMissile(m, c, dt / n); for (let i = 0; i < 3; i++) { c.p[i] += v[i] * dt / n; if (m.leurre) m.leurre.p[i] += m.leurre.v[i] * dt / n; } }
        if (!w) continue; fin(m, w); if (w === 'but') blesser(m.by, m.c, e.veh === 2 ? DEGATS.avion : DEGATS.sol, now);
      }
      if (tour % 3 === 0 && vols.size) for (const e of players.values()) {
        const l = []; for (const m of vols.values()) if (Math.abs(e.p[0] - m.p[0]) < VU && Math.abs(e.p[2] - m.p[2]) < VU) l.push([m.i, ...m.p.map(C), ...m.d.map(D3), C(m.s)]);
        if (l.length) sendTo(e, { t: 'mup', m: l });
      }
    },
  };
}
