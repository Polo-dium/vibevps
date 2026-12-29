// L'argent : règles, livre de comptes, achats, patrouilles (shared/argent.js, server/src/argent.js, patrouilles.js).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import * as R from '../shared/argent.js'; import { Y } from '../shared/bron.js';
process.env.LYON_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lyon-argent-'));
const { db, q } = await import('../server/src/db.js'); const A = await import('../server/src/argent.js'); const { createPatrouilles } = await import('../server/src/patrouilles.js');
let nb = 0; const joueur = (xp = 0) => { const id = `j${++nb}`; q.createPlayer.run(...[id, `Joueur${nb}`, `t${nb}`, Date.now()].slice(0, q.createPlayer.source.split('?').length - 1)); if (xp) q.addXp.run(xp, id); return id; };

test('les primes : usure dans la journée, record, podium, niveau', () => {
  for (const id of Object.keys(R.COURSES)) { let p = Infinity; for (let n = 0; n < 8; n++) { const g = R.primeCourse(id, { n }); assert.ok(g > 0 && g <= p, id); p = g; } assert.ok(R.primeCourse(id, { record: true }) > R.primeCourse(id)); assert.ok(R.primeCourse(id, { record: true, rang: 0 }) > R.primeCourse(id, { record: true })); }
  assert.ok(R.primeCourse('vtt-sarra', { niveau: 10 }) > R.primeCourse('vtt-sarra')); assert.equal(R.primeCourse('tetris'), 0);
  const jeux = db.prepare('SELECT id FROM games').all().map((g) => g.id); for (const id of Object.keys(R.COURSES)) assert.ok(jeux.includes(id), `borne inconnue ${id}`);
});
test('le grade monte avec la découverte ET les vols, et la solde avec lui, jusqu’à 100 000', () => {
  assert.equal(R.gradeDe(0, 100), 0); assert.equal(R.gradeDe(1e6, 0), 0); assert.equal(R.gradeDe(60 * 400, 28), 6);
  for (const t of Object.keys(R.TYPES)) { let p = 0; R.GRADES.forEach((_, g) => { const s = R.soldePatrouille(t, g); assert.ok(s > p); p = s; assert.ok(R.soldePatrouille(t, g, { rdv: true }) > s); }); }
  assert.ok(R.soldePatrouille('chasse', 6) >= 100000);
});
test('les itinéraires : assez de points, jamais deux fois le même ; rendez-vous à l’heure et à la demie', () => {
  for (const [t, T] of Object.entries(R.TYPES)) for (let g = 0; g < 7; g++) for (let s = 1; s < 40; s++) { const L = R.itineraire(t, g, s * 7919); assert.equal(L.length, T.n[g]); assert.equal(new Set(L).size, L.length); assert.ok(L.every((i) => T.lieux[i])); }
  const h = 1_800_000_000_000 - (1_800_000_000_000 % R.RDV.pas); assert.equal(R.rdvEnCours(h + 60_000), h); assert.equal(R.rdvEnCours(h - 60_000), h); assert.equal(R.rdvEnCours(h + 10 * 60_000), null); assert.equal(R.prochainRdv(h), h + R.RDV.pas);
});
test('le livre de comptes : départ, course payée, usure, pause, record', () => {
  const id = joueur(), t = Date.UTC(2026, 11, 29, 10); assert.equal(A.solde(id), R.DEPART); assert.equal(A.solde(id), R.DEPART);
  const a = A.payerCourse(id, 'vtt-sarra', 30000, null, t); assert.ok(a.record && a.gain > R.COURSES['vtt-sarra'].fini); assert.equal(a.solde, R.DEPART + a.gain);
  assert.equal(A.payerCourse(id, 'vtt-sarra', 30000, 30000, t + 5000), null, 'trop vite'); const b = A.payerCourse(id, 'vtt-sarra', 29000, 30000, t + 60000); assert.ok(!b.record && b.gain < a.gain);
  assert.equal(A.payerCourse(id, 'tetris', 5000, null, t), null); assert.equal(A.payerCourse(id, 'vtt-sarra', 0, null, t + 3e6), null);
});
test('l’armurier : rien sans argent, pas d’accessoire sans l’arme, jamais deux fois', () => {
  const id = joueur(); let inv = []; const garder = (i) => { inv = i; };
  assert.match(A.acheter(id, 'weapon:mp5', inv, garder).erreur, /argent/); A.verser(id, 20000, 'essai'); assert.match(A.acheter(id, 'acc:mp5:chargeur', inv, garder).erreur, /arme/); assert.match(A.acheter(id, 'weapon:zz', inv, garder).erreur, /inconnu/);
  const s = A.solde(id), r = A.acheter(id, 'weapon:mp5', inv, garder); assert.equal(r.solde, s - R.ARTICLE['weapon:mp5'].prix); assert.deepEqual(inv, ['weapon:mp5']); assert.match(A.acheter(id, 'weapon:mp5', inv, garder).erreur, /déjà/);
  assert.ok(!A.acheter(id, 'acc:pistolet:auto', inv, garder).erreur, 'le pistolet est à tout le monde'); assert.ok(!A.acheter(id, 'acc:mp5:chargeur', inv, garder).erreur); assert.deepEqual(R.accessoires(inv), { pistolet: { auto: true }, mp5: { chargeur: true } });
  assert.throws(() => A.acheter(id, 'weapon:m4', inv, () => { throw Error('disque plein'); })); assert.equal(A.solde(id), s - 2500 - 3500 - 1200, 'rien de débité si l’arme n’est pas rangée');
});
test('une patrouille : tout le tour, le retour posé, puis la paie ; perdu si l’appareil est perdu', () => {
  for (const type of Object.keys(R.TYPES)) {
    let t = Date.UTC(2026, 11, 29, 10, 12); const dit = [], P = createPatrouilles({ envoyer: (i, m) => dit.push(m), now: () => t }), id = joueur(), T = R.TYPES[type], e = { p: [R.BRON.x, Y, R.BRON.z], veh: 2, vjet: T.vjet };
    const m = P.commencer(id, type, 0); assert.ok(m.ok); assert.match(P.commencer(id, type, 0).erreur, /déjà/); const pas = (s) => { for (let k = 0; k < s * 10; k++) { t += 100; P.etat(id, e); } };
    e.p[1] = Y + 200; pas(1); for (const i of m.L) { e.p = [T.lieux[i].x + 20, 250, T.lieux[i].z]; pas(T.tenir + 1); } assert.equal(dit.at(-1).etat, 'retour'); assert.equal(P.missions.size, 1, 'pas payé avant d’être posé');
    e.p = [R.BRON.x, Y + 1.5, R.BRON.z]; const avant = A.solde(id); pas(4); assert.equal(dit.at(-1).fini, 'gagne'); assert.equal(A.solde(id) - avant, dit.at(-1).gain); assert.equal(dit.at(-1).gain, R.soldePatrouille(type, 0)); assert.equal(A.volsDe(id), 1);
    P.commencer(id, type, 0); e.p = [0, 300, 0]; pas(1); e.veh = 0; pas(10); assert.equal(dit.at(-1).fini, 'perdu'); assert.equal(P.missions.size, 0); const u = A.solde(id); e.veh = 2; pas(5); assert.equal(A.solde(id), u);
  }
});
test('patrouille de police : traverser sans s’arrêter ne suffit pas', () => {
  let t = 1e12; const P = createPatrouilles({ envoyer() {}, now: () => t }), id = joueur(), m = P.commencer(id, 'police', 0), l = R.TYPES.police.lieux[m.L[0]], e = { p: [l.x, 200, l.z], veh: 2, vjet: 3 }; for (let k = 0; k < 30; k++) { t += 100; P.etat(id, e); } assert.equal(P.missions.get(id).i, 0); for (let k = 0; k < 80; k++) { t += 100; P.etat(id, e); } assert.equal(P.missions.get(id).i, 1);
});
