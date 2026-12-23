// Mini-jeu coco.png : règles pures et salle côté serveur (deux joueurs simulés)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../shared/coco-regles.js';
import { createCoco } from '../server/src/coco.js';

// marche le long du chemin sûr, un point tous les 20 cm
function* trajet(graine, zone) {
  const ch = R.chemin(graine, zone);
  let v = 0;
  for (let u = R.ZONES[zone] - 1; ;) {
    const k = R.conseil(graine, zone, u, v);
    if (k === 'avance') u += 0.2; else v += k === 'gauche' ? 0.2 : -0.2;
    if (u > R.ZONES[zone] + R.RANGS * R.DU + 0.5) return;
    yield { u, v };
    assert.ok(ch.length === R.RANGS);
  }
}

test('chemins : continus, jamais tout droits, les conseils ne font jamais tomber', () => {
  for (let graine = 1; graine <= 400; graine++) for (const zone of [0, 1]) {
    const g = R.nouvellePartie({ graine, solo: true });
    R.entrer(g, 'a'); g.phase = 'coco'; g.tour = zone; g.coco = { lieu: 'mains', par: 'a' };
    let n = 0;
    for (const p of trajet(graine, zone)) { assert.equal(R.marcher(g, 'a', p), null, `graine ${graine} zone ${zone} ${JSON.stringify(p)}`); assert.ok(++n < 400, 'boucle'); }
    assert.ok(R.chemin(graine, zone).some((s) => s.size > 1));
    // en S : deux traversées en sens inverse, et AUCUNE colonne sûre de bout en bout
    const ch = R.chemin(graine, zone), [a, b, c] = [0, 2, 4].map((k) => [...ch[k]][0]);
    for (let q = 0; q < R.COLS; q++) assert.ok(!ch.every((s) => s.has(q)), 'tout droit');
    assert.ok((a - b) * (b - c) < 0 && Math.abs(a - b) + Math.abs(b - c) >= 5);
  }
});

function monde() {
  const players = new Map(), recu = {};
  const sendTo = (e, o) => { if (e) recu[e.id].push(o); };
  const coco = createCoco({ players, sendTo });
  const arrive = (id) => { players.set(id, { id, name: id.toUpperCase(), p: [0, 0, 0] }); recu[id] = []; };
  const dernier = (id) => recu[id].at(-1);
  const va = (id, u, v) => { players.get(id).p = [dernier(id).s.dx + v, 0, u]; };
  return { players, recu, coco, arrive, dernier, va };
}

test('partie complète à deux : boutons ensemble, échange obligatoire, porte-gobelet', () => {
  const m = monde(); let now = 1000;
  m.arrive('a'); m.arrive('b');
  m.coco.handle('a', { a: 'entrer' }, now); m.coco.handle('b', { a: 'entrer' }, now);
  assert.equal(m.dernier('b').s.joueurs.length, 2);
  m.va('a', R.BOUTONS[0].u, R.BOUTONS[0].v); m.va('b', R.BOUTONS[1].u, R.BOUTONS[1].v);
  m.coco.handle('a', { a: 'bouton', i: 0 }, now); m.coco.handle('b', { a: 'bouton', i: 1 }, now + 4000);
  assert.equal(m.dernier('a').s.phase, 'sas', 'trop tard : la porte reste fermée');
  m.coco.handle('a', { a: 'bouton', i: 0 }, now + 4500);
  assert.equal(m.dernier('a').s.phase, 'coco');
  m.coco.handle('a', { a: 'prendre' }, now); assert.equal(m.dernier('a').s.coco.par, null, 'trop loin');
  m.va('a', R.SOCLES[0].u, 1); m.coco.handle('a', { a: 'prendre' }, now); assert.equal(m.dernier('b').s.coco.par, 'a');
  const graine = m.dernier('a').s.graine;
  // une mauvaise dalle : Coco tombe, retour au socle
  const col = [0, 1, 2, 3, 4].find((c) => !R.dalleSure(graine, 0, 0, c));
  m.va('a', R.ZONES[0] + 1, -R.W / 2 + (col + 0.5) * R.DV); m.coco.tick(now);
  assert.equal(m.dernier('b').ev.ev, 'chute'); assert.equal(m.dernier('b').s.coco.par, null);
  // il est dans la fosse : personne ne reprend Coco avant la corde, que l'AUTRE lance du bord
  assert.equal(m.dernier('b').s.fosse.id, 'a');
  m.va('b', R.SOCLES[0].u, 0); m.coco.handle('b', { a: 'prendre' }, now); assert.equal(m.dernier('b').s.coco.par, null);
  m.coco.handle('b', { a: 'corde' }, now + 5000); assert.ok(m.dernier('b').s.fosse, 'trop loin du trou');
  const trou = R.centreDalle(m.dernier('b').s.fosse); m.va('b', trou.u - 1.6, trou.v);
  m.coco.handle('b', { a: 'corde' }, now + 3000); assert.ok(m.dernier('b').s.fosse, 'il tombe encore');
  m.coco.handle('a', { a: 'corde' }, now + 5000); assert.ok(m.dernier('b').s.fosse, 'pas par celui qui est au fond');
  m.coco.handle('b', { a: 'corde' }, now + 5000); assert.equal(m.dernier('a').ev.ev, 'corde'); assert.equal(m.dernier('a').s.coco.lieu, 'socle');
  m.va('a', R.SOCLES[0].u, 1); m.coco.handle('a', { a: 'prendre' }, now);
  for (const p of trajet(graine, 0)) { m.va('a', p.u, p.v); m.coco.tick(now); }
  assert.equal(m.dernier('a').s.coco.par, 'a', 'chemin suivi sans tomber');
  m.va('a', R.SOCLES[1].u, 1); m.coco.handle('a', { a: 'poser', ou: 'relais' }, now); assert.equal(m.dernier('a').s.tour, 1);
  m.coco.handle('a', { a: 'prendre' }, now); assert.equal(m.dernier('a').ev.motif, 'echange');
  m.va('b', R.SOCLES[1].u, -1); m.coco.handle('b', { a: 'prendre' }, now); assert.equal(m.dernier('a').s.coco.par, 'b');
  // la barrière : seul le porteur connaît le symbole, seul l'autre tire le levier
  const sym = m.dernier('b').s.sym;
  assert.ok(sym >= 0 && sym < 4); assert.equal(m.dernier('a').s.sym, null, 'le guide ne voit pas le symbole');
  m.coco.handle('b', { a: 'signe', k: R.SYMBOLES[sym] }, now + 500); assert.equal(m.dernier('a').ev.k, R.SYMBOLES[sym]);
  m.va('b', R.LEVIERS[sym].u, R.LEVIERS[sym].v); m.coco.handle('b', { a: 'levier', i: sym }, now + 9000); assert.equal(m.dernier('b').s.ouvert, false, 'pas au porteur');
  const faux = (sym + 1) % 4;
  m.va('a', R.LEVIERS[faux].u, 5); m.coco.handle('a', { a: 'levier', i: faux }, now + 10_000);
  assert.equal(m.dernier('a').ev.ev, 'levier'); const sym2 = m.dernier('b').s.sym; assert.notEqual(sym2, sym, 'le symbole change');
  m.va('a', R.LEVIERS[sym2].u, 5); m.coco.handle('a', { a: 'levier', i: sym2 }, now + 12_000); assert.equal(m.dernier('b').s.ouvert, true);
  for (const p of trajet(graine, 1)) { m.va('b', p.u, p.v); m.coco.tick(now); }
  // la porte timide : fermée tant que quelqu'un la regarde
  const regarde = (id, oui) => { m.players.get(id).ry = oui ? Math.PI : 0; };
  m.va('a', 43, 1); m.va('b', 44, -1); regarde('a', true); regarde('b', true); m.coco.tick(now); assert.equal(m.dernier('a').s.timide, false);
  regarde('b', false); m.coco.tick(now); assert.equal(m.dernier('a').s.timide, false, 'il suffit d’un curieux');
  regarde('a', false); m.coco.tick(now); assert.equal(m.dernier('a').s.timide, true);
  regarde('b', true); m.coco.tick(now); assert.equal(m.dernier('a').s.timide, false);
  // mauvais endroits : la pièce réagit
  const [serveur, corbeille, gobelet] = R.RECEPTACLES;
  m.va('b', serveur.u, serveur.v); m.coco.handle('b', { a: 'poser', ou: 'serveur' }, now); assert.equal(m.dernier('b').s.effet, 'negatif');
  m.coco.tick(now + 20_000); assert.equal(m.dernier('b').s.effet, null, 'le négatif passe tout seul');
  m.va('b', corbeille.u, corbeille.v); m.coco.handle('b', { a: 'poser', ou: 'corbeille' }, now); assert.equal(m.dernier('b').s.effet, 'renverse');
  m.va('b', gobelet.u, gobelet.v); m.coco.handle('b', { a: 'poser', ou: 'gobelet' }, now); assert.equal(m.dernier('b').s.phase, 'coco', 'pas la tête en bas');
  m.va('a', R.INTERRUPTEUR.u, R.INTERRUPTEUR.v); m.coco.handle('a', { a: 'interrupteur' }, now); assert.equal(m.dernier('b').s.effet, null);
  m.coco.handle('b', { a: 'poser', ou: 'gobelet' }, now); assert.equal(m.dernier('a').s.phase, 'choix');
  // supprimer : tous les deux, en même temps
  m.va('a', R.FINAUX[0].u, R.FINAUX[0].v); m.va('b', R.FINAUX[1].u, R.FINAUX[1].v);
  m.coco.handle('a', { a: 'bouton', i: 0 }, now); assert.equal(m.dernier('a').s.phase, 'choix');
  m.coco.handle('b', { a: 'bouton', i: 1 }, now + 800); assert.equal(m.dernier('a').s.phase, 'fini'); assert.equal(m.dernier('a').ev.ev, 'supprimer');
  m.coco.handle('a', { a: 'rejouer' }, now); assert.equal(m.dernier('b').s.phase, 'fini', 'il faut l’accord de l’autre'); assert.equal(m.dernier('b').ev.ev, 'vote');
  m.coco.handle('b', { a: 'refuser' }, now); assert.equal(m.dernier('a').ev.ev, 'refusVote');
  m.coco.handle('a', { a: 'rejouer' }, now + 6000); m.coco.handle('b', { a: 'rejouer' }, now + 7000);
  const neuf = m.dernier('a').s; assert.equal(neuf.phase, 'sas'); assert.deepEqual([neuf.tour, neuf.ouvert, neuf.chutes, neuf.joueurs.length], [0, false, [0, 0], 2]);
});

test('départ, retour, troisième joueur, deux duos séparés, salle vide effacée', () => {
  const m = monde(); const t0 = Date.now();
  for (const id of 'abcd') m.arrive(id);
  m.coco.handle('a', { a: 'entrer' }); m.coco.handle('b', { a: 'entrer' });
  const code = m.dernier('a').s.code;
  m.coco.handle('c', { a: 'entrer', code }); assert.match(m.dernier('c').err, /complet/);
  m.coco.handle('c', { a: 'entrer' }); assert.notEqual(m.dernier('c').s.dx, m.dernier('a').s.dx);
  const g = m.coco.salles.get(code).partie; g.phase = 'coco';
  m.va('a', R.SOCLES[0].u, 1); m.coco.handle('a', { a: 'prendre' });
  m.coco.leave('a'); assert.deepEqual(m.dernier('b').s.coco, { lieu: 'socle', par: null });
  m.va('b', R.SOCLES[0].u, 1); m.coco.handle('b', { a: 'prendre' }); assert.equal(m.dernier('b').ev.motif, 'seul');
  m.coco.handle('a', { a: 'entrer', code }); assert.equal(m.dernier('b').s.joueurs.length, 2);
  m.coco.leave('a'); m.coco.leave('b'); m.coco.tick(t0 + 120_000); assert.equal(m.coco.salles.has(code), false);
  m.coco.handle('d', { a: 'entrer', code: 'ZZZZ' }); assert.ok(m.dernier('d').err);
});

test('reconnexion : le porteur précédent reste reconnu malgré son nouveau numéro', () => {
  const m = monde(); m.arrive('a'); m.arrive('b'); m.players.get('a').playerId = 7; m.players.get('b').playerId = 8;
  m.coco.handle('a', { a: 'entrer' }); m.coco.handle('b', { a: 'entrer' });
  const code = m.dernier('a').s.code, g = m.coco.salles.get(code).partie;
  g.phase = 'coco'; g.tour = 1; g.dernier = 'a';
  m.coco.leave('a'); m.players.delete('a'); m.arrive('a2'); m.players.get('a2').playerId = 7;
  m.coco.handle('a2', { a: 'entrer', code });
  m.va('a2', R.SOCLES[1].u, 1); m.coco.handle('a2', { a: 'prendre' }); assert.equal(m.dernier('a2').ev.motif, 'echange');
  m.va('b', R.SOCLES[1].u, 1); m.coco.handle('b', { a: 'prendre' }); assert.equal(m.dernier('b').s.coco.par, 'b');
});

test('seul : on montre le symbole, le Stagiaire tire ; recommencer sans vote ; le Gardien meuble', () => {
  const m = monde(); m.arrive('a'); m.coco.handle('a', { a: 'entrer', solo: 1 });
  const g = m.coco.salles.get(m.dernier('a').s.code).partie; g.phase = 'coco'; g.tour = 1; g.coco = { lieu: 'mains', par: 'a' };
  m.va('a', 28.5, 0);
  m.coco.tick(Date.now() + 60_000); assert.equal(m.dernier('a').ev.ev, 'gardien');
  m.coco.handle('a', { a: 'signe', k: R.SYMBOLES[g.symbole] }); assert.equal(m.dernier('a').s.ouvert, true);
  m.coco.handle('a', { a: 'rejouer' }); assert.equal(m.dernier('a').s.phase, 'sas');
});

test('absurdité : monte avec l’avancée, jamais saturée avant les dalles du fond', () => {
  let avant = 0;
  for (const [tour, a, b] of [[0, 11, 24], [1, 26.5, 41]]) for (let u = a; u <= b; u += 0.5) {
    const k = R.absurdite(tour, u); assert.ok(k >= avant - 0.08 && k <= 1); avant = k;
    if (tour === 0) { assert.ok(k < 0.4); assert.equal(R.absurdite(0, u, 0, false), 0); }
  }
  assert.ok(R.absurdite(0, 11) < 0.05); assert.equal(R.absurdite(1, 41), 1); assert.ok(R.absurdite(1, 41, 5, false) < 0.15);
});

test('fosse : à deux, sans corde on meurt et on repart au début ; seul, elle arrive à temps ; un départ ne bloque rien', () => {
  const m = monde(); m.arrive('a'); m.arrive('b'); m.coco.handle('a', { a: 'entrer' }); m.coco.handle('b', { a: 'entrer' });
  const g = m.coco.salles.get(m.dernier('a').s.code).partie; g.phase = 'coco';
  const tomber = (now) => { g.coco = { lieu: 'mains', par: 'a' }; const c = [0, 1, 2, 3, 4].find((k) => !R.dalleSure(g.graine, 0, 0, k)); const p = R.centreDalle({ zone: 0, rang: 0, col: c }); m.va('a', p.u, p.v); m.va('b', 11, 0); m.coco.tick(now); assert.equal(g.coco.lieu, 'fosse'); };
  tomber(1000); m.coco.tick(1000 + R.FOSSE_MS.solo + 1); assert.ok(g.fosse, 'à deux, elle ne tombe pas toute seule');
  Object.assign(g, { ouvert: true, dernier: 'b' }); m.coco.tick(1000 + R.FOSSE_MS.mort + 1);
  assert.equal(m.dernier('b').ev.ev, 'mort'); assert.deepEqual([g.fosse, g.tour, g.coco.lieu, g.ouvert, g.dernier, g.phase, g.morts], [null, 0, 'socle', false, null, 'coco', 1]);
  g.solo = true; tomber(30_000); m.coco.tick(30_000 + R.FOSSE_MS.solo + 1); assert.equal(m.dernier('a').ev.ev, 'corde'); g.solo = false;
  tomber(40_000); m.coco.leave('b'); m.coco.tick(40_000 + R.FOSSE_MS.solo + 1); assert.equal(g.fosse, null, 'l’autre est parti : la corde tombe'); assert.equal(g.morts, 1); m.coco.handle('b', { a: 'entrer', code: m.dernier('a').s.code });
  tomber(50_000); m.coco.leave('a'); assert.equal(g.fosse, null); assert.equal(g.coco.lieu, 'socle');
});

test('voix : chaque réplique a son fichier, à jour', async () => {
  const { TEXTES } = await import('../shared/coco-textes.js');
  const { existsSync, readFileSync } = await import('node:fs'); const { createHash } = await import('node:crypto');
  const d = new URL('../client/public/voix/coco/', import.meta.url);
  if (!existsSync(new URL('index.json', d))) return; // (pas encore générées : sous-titres seuls)
  const index = JSON.parse(readFileSync(new URL('index.json', d)));
  for (const [id, [, t]] of Object.entries(TEXTES)) { assert.equal(index[id]?.h, createHash('sha1').update(t).digest('hex').slice(0, 12), `voix à régénérer : ${id}`); assert.ok(existsSync(new URL(`${id}.mp3`, d)), id); }
});

// ---- vu de la ville : cabine et porte de service (shared/coco-ville.js) -----
import { sonne, volumeSonnerie, partenaire, PORTE, SONNERIE, APPEL, APPEL_UTILE } from '../shared/coco-ville.js';
import { TEXTES as T_VILLE } from '../shared/coco-textes.js';

test('la cabine sonne quand il faut, et seulement là', () => {
  const ok = { connu: false, resolu: false, appel: false, occupe: false, depuis: SONNERIE.apres + 1, d: 10 };
  assert.ok(sonne(ok));
  for (const x of [{ connu: true }, { resolu: true }, { appel: true }, { occupe: true }, { depuis: 1000 }, { d: SONNERIE.portee + 1 }]) assert.ok(!sonne({ ...ok, ...x }), JSON.stringify(x));
  assert.ok(volumeSonnerie(0) > volumeSonnerie(20)); assert.equal(volumeSonnerie(SONNERIE.portee), 0);
  assert.ok(APPEL.includes(APPEL_UTILE)); for (const id of APPEL) assert.ok(T_VILLE[id]);
});

test('porte de service : deux personnes, deux boutons, en même temps', () => {
  const m = monde(); const now = 50_000;
  for (const id of ['a', 'b', 'c']) m.arrive(id);
  m.players.get('b').p = [5, 0, 0]; m.players.get('c').p = [400, 0, 0];
  const code = (id) => m.recu[id].map((x) => x.porte?.code).find(Boolean);
  m.coco.handle('a', { a: 'porte', b: 0 }, now); m.coco.handle('a', { a: 'porte', b: 1 }, now + 400);
  assert.ok(!code('a'), 'seul, même en courant d’un bouton à l’autre');
  assert.ok(m.recu.b.some((x) => x.porte?.b === 1), 'le voisin voit le bouton');
  assert.equal(m.recu.c.length, 0, 'pas quelqu’un de loin');
  m.coco.handle('c', { a: 'porte', b: 0 }, now + 500); assert.ok(!code('c'), 'trop loin');
  m.coco.handle('b', { a: 'porte', b: 1 }, now + 600); assert.ok(!code('b'), 'même bouton');
  m.coco.handle('b', { a: 'porte', b: 0 }, now + 400 + PORTE.fenetre + 1); assert.ok(!code('b'), 'trop tard');
  m.coco.handle('a', { a: 'porte', b: 1 }, now + 3000);
  assert.ok(code('a')); assert.equal(code('a'), code('b'));
  // le local réservé n'est pas offert à un troisième qui entre sans code
  m.coco.handle('a', { a: 'entrer', code: code('a') }, now + 4000);
  m.coco.handle('c', { a: 'entrer' }, now + 4100);
  assert.notEqual(m.dernier('c').s.code, code('a'));
  m.coco.handle('b', { a: 'entrer', code: code('b') }, now + 4200);
  assert.deepEqual(m.dernier('b').s.joueurs.map((j) => j[0]).sort(), ['a', 'b']);
  assert.equal(partenaire(new Map(), { id: 'a', b: 0, p: [0, 0, 0], t: 0 }), null);
});
