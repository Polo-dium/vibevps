// Police de quartier : règles (shared/police-quartier.js), serveur (server/src/policeQuartier.js), répliques et voix
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createHash } from 'node:crypto';
import { creerRenforts, creerVeille, etranger, RENFORT, VEILLE } from '../shared/police-quartier.js';
import { DE, POLICE, TEXTES, VOIX } from '../shared/police-textes.js'; import { EMOTIONS } from '../shared/emotions.js'; import { QUARTIERS, QUARTIER } from '../shared/quartiers.js';
const url = (f) => new URL(`../${f}`, import.meta.url);

test('étranger : deux crews, et deux crews différents', () => { assert.ok(etranger('ainay', 'gerland')); for (const [a, b] of [['ainay', 'ainay'], [null, 'ainay'], ['ainay', null], [null, null]]) assert.ok(!etranger(a, b)); });
test('entrer : longer la frontière ne compte pas, et on n’est signalé qu’une fois', () => {
  const v = creerVeille(), C = { q: 'ainay', tenu: 'ainay', crew: 'gerland' }; let n = 0;
  for (let t = 0; t < 60_000; t += 500) if (v.passage('x', t % 3000 < 1500 ? C : { q: 'perrache', tenu: null, crew: 'gerland' }, t)) n++; assert.equal(n, 0);
  for (let t = 60_000; t < 200_000; t += 500) if (v.passage('x', C, t)) n++; assert.equal(n, 1);
  assert.ok(!v.passage('y', { ...C, crew: 'ainay' }, 0) && !v.passage('y', { ...C, crew: 'ainay' }, 9e5) && !v.passage('z', { ...C, crew: null }, 9e5));
});
test('annonces : groupées, la plus grave l’emporte, jamais plus d’une toutes les 11 s pour un crew', () => {
  const v = creerVeille(), S = (g, qui, t, q = 'ainay') => v.signaler({ tenu: 'ainay', q, g, qui, x: 123.4, z: -77.7 }, t);
  S('entree', 'A', 0); S('entree', 'B', 300); S('tag', 'C', 500); assert.equal(v.releve(600).length, 0); const [{ tenu, m }] = v.releve(1000); assert.equal(tenu, 'ainay'); assert.deepEqual(m, { t: 'pol', q: 'ainay', g: 'tag', qui: ['A', 'B', 'C'], n: 3, x: 123, z: -78 });
  S('entree', 'D', 1200, 'perrache'); assert.equal(v.releve(5000).length, 0); const [e] = v.releve(1000 + VEILLE.SILENCE); assert.equal(e.m.g, 'entree'); assert.equal(e.m.x % 50, 0, 'une entrée ne donne pas la place exacte');
  let n = 0; for (let t = 20_000; t < 320_000; t += 250) { S('tag', `T${t}`, t); n += v.releve(t).length; } assert.ok(n >= 12 && n <= 300_000 / VEILLE.CADENCE.tag + 1, String(n));
});
test('renfort : deux touches, chez soi, contre un autre crew ; puis un long repos', () => {
  const r = creerRenforts(), C = { v: 'v', a: 'a', crewV: 'ainay', crewA: 'gerland', tenu: 'ainay', x: 0, z: 0 };
  assert.equal(r.coup(C, 0), null); assert.ok(r.coup(C, 1000)); assert.equal(r.coup(C, 1500), null);
  const s = creerRenforts(); for (const x of [{ tenu: 'gerland' }, { tenu: null }, { crewA: 'ainay' }, { crewA: null }, { crewV: null }]) for (let t = 0; t < 5; t++) assert.equal(s.coup({ ...C, ...x }, t * 100), null);
  for (let t = 0; t < 9; t++) assert.equal(s.coup(C, t * 10_000), null, 'une balle perdue de temps en temps n’appelle personne');
  r.en.clear(); for (let t = 2000; t < RENFORT.REPOS; t += 500) assert.equal(r.coup(C, t), null); assert.ok(r.coup(C, RENFORT.REPOS + 2000));
});
test('riposte : jamais si l’on range son arme, plafonnée si l’on insiste, et l’on peut fuir', () => {
  const C = { v: 'v', a: 'a', crewV: 'ainay', crewA: 'gerland', tenu: 'ainay', x: 0, z: 0 };
  const jouer = (tir, dist = () => 12, pv = 100) => { const r = creerRenforts(); r.coup(C, 0); const i = r.coup(C, 1); let perdu = 0, tirs = 0; for (let t = 1; t < 90_000; t += 66) { const s = r.suite(i, { dist: dist(t), tir: tir(t), pv: pv - perdu }, t, 0); if (!s) continue; if (s.fin) return { fin: s.fin, t, perdu, tirs }; tirs++; if (s.touche) perdu += RENFORT.DEGATS; } return null; };
  const calme = jouer(() => 1); assert.deepEqual([calme.fin, calme.tirs], ['apaise', 0]); assert.ok(calme.t < 9000);
  const dur = jouer((t) => t); assert.ok(dur.tirs > 10 && dur.perdu === RENFORT.MAX && dur.t <= RENFORT.DUREE + 100, JSON.stringify(dur));
  assert.ok(jouer((t) => t, undefined, 32).perdu <= 32 - RENFORT.PLANCHER); const fui = jouer((t) => t, (t) => 12 + t / 100); assert.equal(fui.fin, 'fuite'); assert.ok(fui.tirs <= 1);
});
test('serveur : qui reçoit quoi', async () => {
  process.env.LYON_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'police-')); const { db } = await import('../server/src/db.js'), T = await import('../server/src/territory.js'), { creerPoliceQuartier } = await import('../server/src/policeQuartier.js');
  const J = (id, crew) => { db.prepare('INSERT INTO players (id, name, token, created_at) VALUES (?, ?, ?, ?)').run(id, id, id, Date.now()); if (crew) db.prepare('UPDATE players SET crew = ? WHERE id = ?').run(crew, id); };
  J('polo', 'ainay'); J('fenotte', 'gerland'); J('gnafron', 'ainay'); J('seul', null); const col = db.prepare('PRAGMA table_info(tags)').all(), Q = QUARTIER.ainay, base = Date.now();
  for (let i = 0; i < 3; i++) { const o = { id: `t${i}`, player_id: 'polo', crew: 'ainay', quartier: 'ainay', created_at: base, px: Q.x, py: 2, pz: Q.z, hidden: 0 }; for (const c of col) if (o[c.name] === undefined && c.notnull && c.dflt_value == null) o[c.name] = /INT|REAL/i.test(c.type) ? 0 : 'x'; db.prepare(`INSERT INTO tags (${Object.keys(o).join()}) VALUES (${Object.keys(o).map(() => '?').join()})`).run(...Object.values(o)); }
  T.recompute(true); assert.equal(T.proprietaire('ainay'), 'ainay');
  const e = (playerId, x) => ({ name: playerId, playerId, p: [Q.x + x, 0, Q.z], hp: 100, lastShotAt: 0, lastHitAt: 0, eq: 0, recu: [] }), players = new Map([['1', e('polo', 0)], ['2', e('fenotte', 9)], ['3', e('gnafron', 5000)], ['4', e('seul', 3)]]), autour = [];
  const P = creerPoliceQuartier({ players, sendTo: (x, m) => x.recu.push(m), broadcast: (m) => autour.push(m), broadcastNear: (p, r, m) => autour.push(m) }); let t = Date.now(); const passe = (ms) => { for (const f = t + ms; t < f; t += 66) P.tick(t); };
  passe(9000); const recu = (id) => players.get(id).recu; assert.deepEqual(recu('1').map((m) => [m.t, m.g, m.qui.join()]), [['pol', 'entree', 'fenotte']]); assert.equal(recu('3').length, 1); assert.equal(recu('2').length + recu('4').length, 0);
  P.tag('fenotte', 'ainay', Q.x, Q.z); P.tag('gnafron', 'ainay', Q.x, Q.z); P.tag('seul', 'ainay', Q.x, Q.z); passe(14_000); assert.deepEqual(recu('1').slice(1).map((m) => [m.g, m.qui.join()]), [['tag', 'fenotte']]);
  for (let i = 0; i < 2; i++) P.coup('2', players.get('2'), '1', players.get('1'), t + i); assert.equal(autour[0].t, 'polr'); assert.equal(autour[0].a, '2'); for (let i = 0; i < 100; i++) { players.get('2').lastShotAt = t; passe(200); } const pv = players.get('2').hp; assert.ok(pv < 100 && pv >= 100 - RENFORT.MAX, String(pv)); assert.equal(players.get('1').hp, 100); assert.ok(autour.some((m) => m.t === 'polt') && autour.some((m) => m.t === 'hp' && m.pol && m.by === undefined));
  const n = autour.length; for (const q of [{ eq: 192 }, { course: true }, { veh: 2 }]) { Object.assign(players.get('2'), q); for (let i = 0; i < 4; i++) P.coup('2', players.get('2'), '3', { ...players.get('3'), p: players.get('1').p }, t + 200_000 + i); Object.assign(players.get('2'), { eq: 0, course: false, veh: 0 }); } assert.equal(autour.length, n, 'ni en course, ni en vol');
});
test('répliques : chaque agent a de quoi dire, un quartier = une annonce', () => {
  assert.deepEqual(Object.keys(DE).sort(), QUARTIERS.map((q) => q.id).sort());
  for (const [m, L] of Object.entries(POLICE)) { for (const [qui, fr, en, mine] of L) assert.ok(VOIX[qui] && fr && en && EMOTIONS.includes(mine), `${m} : ${fr}`); if (!m.startsWith('radio')) for (const q of ['M', 'T']) assert.ok(L.some((l) => l[0] === q), `${m} ${q}`); else assert.ok(L.every((l) => l[0] === 'T')); }
});
test('chaque réplique a son fichier, à jour', () => {
  const index = JSON.parse(fs.readFileSync(url('client/public/voix/police/index.json')));
  for (const [id, [, texte]] of Object.entries(TEXTES)) { assert.equal(index[id]?.h, createHash('sha1').update(texte).digest('hex').slice(0, 12), `voix à régénérer : ${id}`); assert.ok(fs.statSync(url(`client/public/voix/police/${id}.mp3`)).size > 3000, id); }
});
