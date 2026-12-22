// « DÉPENDANCE : coco.png » (22/12/2026) — salles du mini-jeu à deux. Tout est
// ISOLÉ du jeu principal : une salle n'existe que tant qu'on est dedans, les
// joueurs y envoient une position décalée de X0 + 1 000 × n° de salle (net.js
// setWorldOffset, comme Chamonix) : ni Lyon, ni l'arène, ni l'autre duo ne les
// voient. Règles : shared/coco-regles.js.
import * as R from '../../shared/coco-regles.js';

const X0 = 300_000, MAX_SALLES = 40;
const SIGNES = ['avance', 'gauche', 'droite', 'recule', 'stop'];

export function createCoco({ players, sendTo, log = null }) {
  const salles = new Map(); // code → { code, n, partie, vide }
  const de = new Map(); // id du joueur → code
  // Réussite retenue (table des quêtes à étapes) : la récompense viendra
  // quand les logements existeront, sans refaire l'épreuve.
  const noter = (playerId, now) => {
    log?.prepare(`INSERT INTO quests (player_id, quest, step, flags, updated_at) VALUES (?, 'coco', 1, 0, ?)
      ON CONFLICT (player_id, quest) DO UPDATE SET step = 1, updated_at = excluded.updated_at`).run(playerId, now);
  };

  const instant = (s) => {
    const g = s.partie;
    return {
      code: s.code, n: s.n, dx: X0 + s.n * 1000, solo: g.solo, graine: g.graine, phase: g.phase, tour: g.tour,
      coco: g.coco, dernier: g.dernier, chutes: g.chutes, debut: g.debut, fin: g.fin,
      joueurs: g.joueurs.map((id) => [id, players.get(id)?.name ?? '?']),
    };
  };
  const diffuser = (s, ev = null) => {
    for (const id of s.partie.joueurs) sendTo(players.get(id), { t: 'coco', moi: id, s: instant(s), ev });
  };
  const posDe = (s, id) => {
    const p = players.get(id)?.p;
    if (!p) return null;
    const v = p[0] - (X0 + s.n * 1000), u = p[2];
    return Math.abs(v) < 40 && u > -10 && u < R.L + 10 ? { u, v } : null; // pas encore dans la salle
  };
  function creer(solo, now) {
    if (salles.size >= MAX_SALLES) return null;
    let n = 0;
    const pris = new Set([...salles.values()].map((s) => s.n));
    while (pris.has(n)) n++;
    let code;
    do { code = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join(''); } while (salles.has(code));
    const s = { code, n, partie: R.nouvellePartie({ graine: 1 + Math.floor(Math.random() * 1e6), solo, now }), vide: 0 };
    salles.set(code, s);
    return s;
  }
  function quitter(id) {
    const s = salles.get(de.get(id));
    de.delete(id);
    if (!s) return;
    R.sortir(s.partie, id);
    if (!s.partie.joueurs.length) s.vide = Date.now();
    else diffuser(s, { ev: 'depart', par: id });
  }

  function handle(id, msg, now = Date.now()) {
    const a = msg.a;
    if (a === 'entrer') {
      const code = String(msg.code ?? '').toUpperCase().slice(0, 4);
      if (de.has(id)) quitter(id);
      let s = code ? salles.get(code) : null;
      if (code && !s) { sendTo(players.get(id), { t: 'coco', err: 'Ce local n’existe plus. Coco a déménagé.' }); return; }
      // sans code : on rejoint quelqu'un qui attend dans le sas, sinon on ouvre un local
      if (!s && !msg.solo) s = [...salles.values()].find((q) => !q.partie.solo && q.partie.phase === 'sas' && q.partie.joueurs.length === 1);
      s ??= creer(!!msg.solo, now);
      if (!s) { sendTo(players.get(id), { t: 'coco', err: 'Tous les locaux techniques sont occupés.' }); return; }
      if (!R.entrer(s.partie, id)) { sendTo(players.get(id), { t: 'coco', err: 'Ce local est complet : deux personnes maximum, à cause de l’assurance.' }); return; }
      de.set(id, s.code); s.vide = 0;
      diffuser(s, { ev: 'arrivee', par: id });
      return;
    }
    if (a === 'sortir') { quitter(id); return; }
    const s = salles.get(de.get(id));
    if (!s) return;
    const g = s.partie, pos = posDe(s, id);
    if (a === 'signe') { // flèches du guide, vues en grand par le porteur
      if (!SIGNES.includes(msg.k) || now - (s.signeAt ?? 0) < 120) return;
      s.signeAt = now;
      diffuser(s, { ev: 'signe', k: msg.k, par: id });
      return;
    }
    if (a === 'rejouer') {
      if (g.phase !== 'fini') return;
      const neuf = R.nouvellePartie({ graine: 1 + Math.floor(Math.random() * 1e6), solo: g.solo, now });
      neuf.joueurs = g.joueurs;
      s.partie = neuf;
      diffuser(s, { ev: 'rejouer', par: id });
      return;
    }
    if (!pos) return;
    let ev = null;
    if (a === 'bouton') ev = R.bouton(g, id, Number(msg.i), pos, now);
    else if (a === 'prendre') ev = R.prendre(g, id, pos);
    else if (a === 'poser') ev = R.poser(g, id, String(msg.ou ?? ''), pos);
    if (!ev) return;
    if (ev.ev === 'gobelet') {
      R.finir(g, now);
      for (const j of g.joueurs) try { noter(players.get(j)?.playerId ?? j, now); } catch (err) { console.warn('coco.png : réussite non notée', err.message); }
    }
    diffuser(s, ev);
  }
  function tick(now) {
    for (const s of salles.values()) {
      if (s.vide && now - s.vide > 60_000) { salles.delete(s.code); continue; }
      const id = s.partie.coco.par;
      if (!id) continue;
      const pos = posDe(s, id);
      const ev = pos && R.marcher(s.partie, id, pos);
      if (ev) diffuser(s, ev);
    }
  }
  return { handle, tick, leave: quitter, has: (id) => de.has(id), salles };
}
