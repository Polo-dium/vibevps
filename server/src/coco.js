// « DÉPENDANCE : coco.png » (22/12/2026) — salles du mini-jeu à deux. Tout est
// ISOLÉ du jeu principal : une salle n'existe que tant qu'on est dedans, les
// joueurs y envoient une position décalée de X0 + 1 000 × n° de salle (net.js
// setWorldOffset, comme Chamonix) : ni Lyon, ni l'arène, ni l'autre duo ne les
// voient. Règles : shared/coco-regles.js.
import * as R from '../../shared/coco-regles.js';
import { partenaire, PORTE } from '../../shared/coco-ville.js';

const X0 = 300_000, MAX_SALLES = 40;
const SIGNES = ['avance', 'gauche', 'droite', 'recule', 'stop'];

export function createCoco({ players, sendTo, log = null }) {
  const salles = new Map(); // code → { code, n, partie, vide }
  const de = new Map(); // id du joueur → code
  const sonnettes = new Map(); // porte de service en ville : id → { id, b, p, t }
  // Réussite retenue (table des quêtes à étapes) : la récompense viendra
  // quand les logements existeront, sans refaire l'épreuve.
  const noter = (playerId, now) => {
    log?.prepare(`INSERT INTO quests (player_id, quest, step, flags, updated_at) VALUES (?, 'coco', 1, 0, ?)
      ON CONFLICT (player_id, quest) DO UPDATE SET step = 1, updated_at = excluded.updated_at`).run(playerId, now);
  };

  const CALME = 15_000; // ms sans rien : le Gardien meuble
  const instant = (s, pour) => {
    const g = s.partie;
    return {
      code: s.code, n: s.n, dx: X0 + s.n * 1000, solo: g.solo, graine: g.graine, phase: g.phase, tour: g.tour,
      coco: g.coco, dernier: g.dernier, ouvert: g.ouvert, fosse: g.fosse, timide: g.timide, effet: g.effet?.k ?? null, sym: g.coco.par === pour && !g.ouvert ? g.symbole : null, chutes: g.chutes, morts: g.morts, debut: g.debut, fin: g.fin,
      joueurs: g.joueurs.map((id) => [id, players.get(id)?.name ?? '?']),
    };
  };
  const diffuser = (s, ev = null) => {
    if (ev && ev.ev !== 'signe') s.bougeA = Date.now();
    for (const id of s.partie.joueurs) sendTo(players.get(id), { t: 'coco', moi: id, s: instant(s, id), ev });
  };
  const posDe = (s, id) => {
    const p = players.get(id)?.p;
    if (!p) return null;
    const v = p[0] - (X0 + s.n * 1000), u = p[2];
    return Math.abs(v) < 40 && u > -10 && u < R.L + 10 ? { u, v, avant: -Math.cos(players.get(id).ry ?? 0) } : null; // pas encore dans la salle
  };
  function creer(solo, now) {
    if (salles.size >= MAX_SALLES) return null;
    let n = 0;
    const pris = new Set([...salles.values()].map((s) => s.n));
    while (pris.has(n)) n++;
    let code;
    do { code = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join(''); } while (salles.has(code));
    const s = { code, n, partie: R.nouvellePartie({ graine: 1 + Math.floor(Math.random() * 1e6), solo, now }), vide: 0, cles: new Map(), bougeA: now, mots: 0 };
    salles.set(code, s);
    return s;
  }
  function quitter(id) {
    sonnettes.delete(id);
    const s = salles.get(de.get(id));
    de.delete(id);
    if (!s) return;
    R.sortir(s.partie, id);
    if (s.partie.vote?.id === id) s.partie.vote = null;
    if (!s.partie.joueurs.length) s.vide = Date.now();
    else diffuser(s, { ev: 'depart', par: id });
  }

  function handle(id, msg, now = Date.now()) {
    const a = msg.a;
    // EN VILLE, porte de service : deux boutons, deux personnes (cocoVille.js).
    // Un local leur est réservé, chacun y entre avec le code ; seul, les
    // voisins voient juste le bouton s'allumer.
    if (a === 'porte') {
      const p = players.get(id)?.p, avant = sonnettes.get(id);
      if (!p || de.has(id) || (avant && now - avant.t < 250)) return;
      const moi = { id, b: msg.b === 1 ? 1 : 0, p: [...p], t: now };
      const autre = partenaire(sonnettes, moi);
      if (autre && !de.has(autre.id) && players.has(autre.id)) {
        sonnettes.delete(id); sonnettes.delete(autre.id);
        const s = creer(false, now);
        if (!s) { for (const j of [id, autre.id]) sendTo(players.get(j), { t: 'coco', porte: {}, err: 'Tous les locaux techniques sont occupés.' }); return; }
        s.vide = now; s.reserve = now + 30_000;
        for (const j of [id, autre.id]) sendTo(players.get(j), { t: 'coco', porte: { code: s.code } });
        return;
      }
      sonnettes.set(id, moi);
      for (const [j, q] of players) if (j !== id && q.p && Math.hypot(q.p[0] - p[0], q.p[2] - p[2]) < PORTE.ecart * 2) sendTo(q, { t: 'coco', porte: { b: moi.b } });
      return;
    }
    if (a === 'entrer') {
      const code = String(msg.code ?? '').toUpperCase().slice(0, 4);
      if (de.has(id)) quitter(id);
      let s = code ? salles.get(code) : null;
      if (code && !s) { sendTo(players.get(id), { t: 'coco', err: 'Ce local n’existe plus. Coco a déménagé.' }); return; }
      // sans code : on rejoint quelqu'un qui attend dans le sas, sinon on ouvre un local
      if (!s && !msg.solo) s = [...salles.values()].find((q) => !q.partie.solo && q.partie.phase === 'sas' && q.partie.joueurs.length === 1 && !(q.reserve > now));
      s ??= creer(!!msg.solo, now);
      if (!s) { sendTo(players.get(id), { t: 'coco', err: 'Tous les locaux techniques sont occupés.' }); return; }
      if (!R.entrer(s.partie, id)) { sendTo(players.get(id), { t: 'coco', err: 'Ce local est complet : deux personnes maximum, à cause de l’assurance.' }); return; }
      de.set(id, s.code); s.vide = 0;
      // Reconnexion : le même joueur revient avec un AUTRE numéro — « le
      // porteur précédent ne peut pas reprendre Coco » doit le suivre.
      const cle = players.get(id)?.playerId;
      if (cle != null) {
        const ancien = s.cles.get(cle);
        if (ancien && ancien !== id && s.partie.dernier === ancien) s.partie.dernier = id;
        s.cles.set(cle, id);
      }
      diffuser(s, { ev: 'arrivee', par: id });
      return;
    }
    if (a === 'sortir') { quitter(id); return; }
    const s = salles.get(de.get(id));
    if (!s) return;
    const g = s.partie, pos = posDe(s, id);
    if (a === 'signe') { // flèches du guide, vues en grand par le porteur
      // le porteur montre un SYMBOLE à l'autre ; seul, le Stagiaire tire le levier
      const sym = R.SYMBOLES.indexOf(msg.k);
      if (sym >= 0 && (id !== g.coco.par || g.tour !== 1 || g.ouvert)) return;
      if (sym >= 0 && g.solo) { const ev = R.levier(g, id, sym, pos ?? { u: 0, v: 0 }, now); if (ev) diffuser(s, ev); return; }
      if (sym < 0 && (!SIGNES.includes(msg.k) || id === g.coco.par)) return;
      if (now - (s.signeAt ?? 0) < 120) return;
      s.signeAt = now;
      diffuser(s, { ev: 'signe', k: msg.k, par: id });
      return;
    }
    if (a === 'rejouer') {
      const avis = R.voter(g, id, now);
      if (avis === 'demande') diffuser(s, { ev: 'vote', par: id });
      if (avis !== 'oui') return;
      const neuf = R.nouvellePartie({ graine: 1 + Math.floor(Math.random() * 1e6), solo: g.solo, now });
      neuf.joueurs = g.joueurs;
      s.partie = neuf;
      diffuser(s, { ev: 'rejouer', par: id });
      return;
    }
    if (a === 'refuser') { if (g.vote && g.vote.id !== id) { g.vote = null; diffuser(s, { ev: 'refusVote', par: id }); } return; }
    if (!pos) return;
    let ev = null;
    if (a === 'bouton') ev = R.bouton(g, id, Number(msg.i), pos, now);
    else if (a === 'levier') ev = R.levier(g, id, Number(msg.i), pos, now);
    else if (a === 'prendre') ev = R.prendre(g, id, pos);
    else if (a === 'poser') ev = R.poser(g, id, String(msg.ou ?? ''), pos, now);
    else if (a === 'corde') ev = R.corde(g, id, pos, now);
    else if (a === 'interrupteur') ev = R.interrupteur(g, id, pos);
    if (!ev) return;
    if (ev.ev === 'supprimer') {
      for (const j of g.joueurs) try { noter(players.get(j)?.playerId ?? j, now); } catch (err) { console.warn('coco.png : réussite non notée', err.message); }
    }
    diffuser(s, ev);
  }
  function tick(now) {
    for (const s of salles.values()) {
      if (s.vide && now - s.vide > 60_000) { salles.delete(s.code); continue; }
      const g = s.partie, id = g.coco.par;
      // Le Gardien meuble les silences : la MÊME réplique chez les deux
      if (g.phase === 'coco' && R.complet(g) && now - s.bougeA > CALME) diffuser(s, { ev: 'gardien', n: s.mots++ });
      const lache = R.corde(g, null, null, now) ?? R.mourir(g, now); // seul : elle tombe ; à deux : trop tard
      if (lache) diffuser(s, lache);
      if (g.effet && now > g.effet.fin) { const k = g.effet.k; g.effet = null; diffuser(s, { ev: 'endroit', k }); }
      if (g.phase === 'coco' && g.tour === 1 && g.ouvert) {
        const ose = R.oser(g.joueurs.map((j) => posDe(s, j)).filter(Boolean));
        if (ose !== g.timide) { g.timide = ose; diffuser(s, { ev: 'timide' }); }
      }
      if (!id) continue;
      // l'autre marche sur une dalle instable sans tomber : remarqué une fois
      if (!g.insouciant) {
        for (const j of g.joueurs) {
          const q = j !== id && posDe(s, j), d = q && R.dalleEn(q.u, q.v);
          if (d && d.bord > 0.4 && !R.dalleSure(g.graine, d.zone, d.rang, d.col)) { g.insouciant = true; diffuser(s, { ev: 'insouciant', par: j }); break; }
        }
      }
      const pos = posDe(s, id);
      const ev = pos && R.marcher(s.partie, id, pos, now);
      if (ev) diffuser(s, ev);
    }
  }
  return { handle, tick, leave: quitter, has: (id) => de.has(id), salles };
}
