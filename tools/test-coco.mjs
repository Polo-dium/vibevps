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
    assert.ok(R.chemin(graine, zone).every((s) => s.size < R.COLS || graine));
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
  m.va('a', R.SOCLES[0].u, 1); m.coco.handle('a', { a: 'prendre' }, now);
  for (const p of trajet(graine, 0)) { m.va('a', p.u, p.v); m.coco.tick(now); }
  assert.equal(m.dernier('a').s.coco.par, 'a', 'chemin suivi sans tomber');
  m.va('a', R.SOCLES[1].u, 1); m.coco.handle('a', { a: 'poser', ou: 'relais' }, now); assert.equal(m.dernier('a').s.tour, 1);
  m.coco.handle('a', { a: 'prendre' }, now); assert.equal(m.dernier('a').ev.motif, 'echange');
  m.va('b', R.SOCLES[1].u, -1); m.coco.handle('b', { a: 'prendre' }, now); assert.equal(m.dernier('a').s.coco.par, 'b');
  for (const p of trajet(graine, 1)) { m.va('b', p.u, p.v); m.coco.tick(now); }
  const [serveur, , gobelet] = R.RECEPTACLES;
  m.va('b', serveur.u, serveur.v); m.coco.handle('b', { a: 'poser', ou: 'serveur' }, now); assert.equal(m.dernier('b').ev.ev, 'refus');
  m.va('b', gobelet.u, gobelet.v); m.coco.handle('b', { a: 'poser', ou: 'gobelet' }, now);
  assert.equal(m.dernier('a').s.phase, 'fini');
  m.coco.handle('a', { a: 'rejouer' }, now); assert.equal(m.dernier('b').s.phase, 'sas');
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
