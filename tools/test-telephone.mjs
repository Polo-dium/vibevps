// Appels entre membres d'un crew — node --test tools/test-telephone.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
const { creerTelephone, SONNE_MS } = await import('../server/src/telephone.js');
function monde(crews) {
  let t = 1e6; const players = new Map(), recu = {}; for (const [id, c] of Object.entries(crews)) { players.set(id, { id, name: id.toUpperCase(), playerId: c + id, c }); recu[id] = []; }
  const tel = creerTelephone({ players, crewOf: (p) => [...players.values()].find((e) => e.playerId === p)?.c || null, sendTo: (e, o) => recu[e.id].push(o), now: () => t });
  return { players, recu, tel, passe: (ms) => { t += ms; }, der: (id) => recu[id].at(-1), dit: (id, o) => { t += 2000; tel.recevoir(id, o); } };
}
test('on ne voit et on n’appelle que son crew', () => {
  const m = monde({ a: 'x', b: 'x', c: 'y', d: '' }); m.dit('a', { a: 'liste' }); assert.deepEqual(m.der('a').l, [['b', 'B', 0]]);
  m.dit('a', { a: 'appel', to: 'c' }); assert.equal(m.der('a').m, 'absent'); assert.equal(m.recu.c.length, 0); m.dit('d', { a: 'appel', to: 'a' }); assert.equal(m.der('d').m, 'sanscrew');
});
test('appel, réponse, raccroché', () => {
  const m = monde({ a: 'x', b: 'x' }); m.dit('a', { a: 'appel', to: 'b' }); assert.equal(m.der('b').a, 'sonne'); assert.equal(m.der('a').sonne.length, 1);
  m.dit('b', { a: 'ok' }); assert.equal(m.der('a').dans.length, 2); m.dit('b', { a: 'rejoint', to: 'a' }); assert.deepEqual([m.der('a').a, m.der('a').nom], ['rejoint', 'B']);
  m.dit('a', { a: 'fin' }); assert.equal(m.der('b').a, 'fini'); assert.equal(m.tel.appels.size, 0); assert.ok(!m.tel.enAppel('a') && !m.tel.enAppel('b'));
});
test('refus, sans réponse, l’appelant renonce', () => {
  const m = monde({ a: 'x', b: 'x' }); m.dit('a', { a: 'appel', to: 'b' }); m.dit('b', { a: 'non' }); assert.deepEqual([m.der('a').a, m.der('a').m], ['fini', 'refuse']);
  m.dit('a', { a: 'appel', to: 'b' }); m.passe(SONNE_MS); m.tel.tick(); assert.equal(m.der('b').m, 'manque'); assert.equal(m.der('a').m, 'absent');
  m.dit('a', { a: 'appel', to: 'b' }); m.dit('a', { a: 'fin' }); assert.deepEqual([m.der('b').a, m.der('b').m], ['fini', 'raccroche']); assert.equal(m.tel.appels.size, 0);
});
test('tout le crew, occupé, et quelqu’un qui se déconnecte', () => {
  const m = monde({ a: 'x', b: 'x', c: 'x', d: 'x' }); m.dit('a', { a: 'appel', to: 'crew' }); m.dit('b', { a: 'ok' }); m.dit('c', { a: 'ok' }); assert.equal(m.der('a').dans.length, 3);
  m.dit('d', { a: 'non' }); m.dit('d', { a: 'appel', to: 'b' }); assert.deepEqual([m.der('d').m, m.der('d').nom], ['occupe', 'B']);
  m.tel.parti('a'); m.players.delete('a'); assert.equal(m.der('b').dans.length, 2); m.tel.parti('b'); assert.equal(m.der('c').a, 'fini'); assert.equal(m.tel.appels.size, 0);
});
const { lieuDemande, memeMonde, metres, duree } = await import('../shared/telephone.js');
test('le lieu demandé à un passant', () => {
  const P = [{ id: 'basilique', nom: 'Basilique de Fourvière' }, { id: 'teted', nom: 'Parc de la Tête d’Or' }, { id: 'x', nom: 'Labo secret', secret: true }];
  assert.equal(lieuDemande('Pardon, où est la basilique ?', P)?.id, 'basilique'); assert.equal(lieuDemande('je cherche Fourvière', P)?.id, 'basilique');
  assert.equal(lieuDemande('elle est jolie la basilique', P), null); assert.equal(lieuDemande('où est le labo secret ?', P), null); assert.equal(lieuDemande('ça va ?', P), null);
});
test('textes', () => { assert.ok(memeMonde({ x: 8000, z: 3000 }) && !memeMonde({ x: 60000, z: 0 }) && !memeMonde(null)); assert.equal(metres(1240), '1,2 km'); assert.equal(metres(643), '640 m'); assert.equal(duree(65000), '1:05'); });
const { matriceQuad } = await import('../client/src/player/pliable.js').catch(() => ({}));
test('la page tombe sur les quatre coins du verre', { skip: !matriceQuad }, () => {
  const Q = [[10, 20], [300, 40], [340, 260], [-5, 240]], m = matriceQuad(480, 400, Q).slice(9, -1).split(',').map(Number);
  for (const [i, [x, y]] of [[0, 0], [480, 0], [480, 400], [0, 400]].entries()) { const w = m[3] * x + m[7] * y + m[15]; assert.ok(Math.abs((m[0] * x + m[4] * y + m[12]) / w - Q[i][0]) < 0.1 && Math.abs((m[1] * x + m[5] * y + m[13]) / w - Q[i][1]) < 0.1); }
});
