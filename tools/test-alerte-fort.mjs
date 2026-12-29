// L'alerte rouge du fort : règles pures (client/src/world/fort/alerteRegles.js). node --test tools/test-alerte-fort.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../client/src/world/fort/alerteRegles.js';
import * as P from '../client/src/world/fort/plan.js';
import { chance, creerBourse } from '../shared/riposte.js';

const jouer = (A, s, f, dt = 0.1) => { let fin = null; for (let t = 0; t < s && !fin; t += dt) { const r = A.tic(dt, f.vue(t)); for (let i = 0; i < r.arrivent; i++) { A.entre(); f.vivants++; } f.max = Math.max(f.max ?? 0, f.vivants); f.apres?.(t); fin = r.fin; } return fin; };

test('une balle perdue ne déclenche rien ; deux, ou un mort, oui', () => {
  const F = R.creerFautes(); assert.equal(F.touche(0), false); assert.equal(F.touche(30), false); assert.equal(F.touche(35), true);
  assert.equal(R.creerFautes().touche(0, true), true);
});

test('rien pendant l’histoire, un tournage, une tenue sobre', () => {
  assert.equal(R.permise({}), true); for (const k of ['scene', 'mission', 'tournage', 'photo', 'sobre', 'sanctuaire', 'alerteHistoire']) assert.equal(R.permise({ [k]: true }), false, k);
});

test('des vagues de plus en plus grosses, jamais plus de corps que l’appareil n’en porte', () => {
  for (const [k, E] of Object.entries(R.EFFECTIFS)) {
    const A = R.creerAlerteRouge(E); A.lancer(); const f = { vivants: 0, vue: () => ({ vivants: f.vivants, vu: true }) };
    assert.equal(jouer(A, 90, f), null); assert.equal(f.max, E.corps, k); assert.equal(A.sortis, E.corps, `${k} : personne ne tombe, personne n’arrive de plus`);
  }
});

test('la garde entière à terre : fin de l’alerte, et tout le monde est sorti', () => {
  for (const E of Object.values(R.EFFECTIFS)) {
    const A = R.creerAlerteRouge(E); A.lancer(); const f = { vivants: 0, vue: () => ({ vivants: f.vivants, vu: true }), apres: (t) => { if (f.vivants && Math.round(t * 10) % 25 === 0) { f.vivants--; A.abattu(); } } };
    assert.equal(jouer(A, 400, f), 'vaincue'); assert.equal(A.sortis, E.total); assert.equal(A.abattus, E.total); assert.ok(A.vague >= 3);
  }
});

test('se cacher sans caméra, ou sortir, finit l’alerte ; être vu remet le compteur à zéro', () => {
  const A = R.creerAlerteRouge(); A.lancer(); let f = { vivants: 0, vue: () => ({ vivants: f.vivants, vu: false }) }; assert.equal(jouer(A, 60, f), 'semee'); assert.ok(A.t < R.SEMEE + 1);
  A.lancer(); f = { vivants: 0, vue: (t) => ({ vivants: f.vivants, vu: Math.floor(t) % 20 === 0 }) }; assert.equal(jouer(A, 100, f), null);
  A.lancer(); f = { vivants: 0, vue: () => ({ vivants: f.vivants, vu: true, dedans: false }) }; assert.equal(jouer(A, 60, f), 'sortie');
});

test('ils arrivent dans le fort, au bon niveau, sur un vrai sol', () => {
  const e = { monte: P.YB, verre: P.YB };
  for (const [n, L] of Object.entries(R.ARRIVEES)) for (const [salle, x, z] of L) {
    const y = n === 'haut' ? P.YA : P.YB, s = P.salleA(x, y, z, e); assert.ok(s, `${salle} ${x} ${z}`); assert.equal(s.id, salle, `${x} ${z}`); assert.equal(R.niveauDe(P.solDe(s, x, z, e)), n);
  }
  assert.equal(R.niveauDe(P.YR), null); assert.equal(R.niveauDe((P.YA + P.YB) / 2), null); assert.equal(R.niveauDe(P.YB + 5.2), 'bas');
});

test('jamais sous les yeux du joueur, jamais loin de lui, partout où il peut être', () => {
  const chemin = () => 40; let k = 0; const alea = () => (k = (k * 16807 + 11) % 2147483647) / 2147483647;
  for (const [x, z, salle] of [[P.AX, P.CZ + 8, 'place'], [-250, P.CZ, 'galerie'], [P.AX, -305, 'commande'], [P.AX, -170, 'hangar'], [-140, P.CZ, 'couloir'], [P.AX, -20, 'piste'], [P.AX, 80, 'piste']]) {
    const cachee = (a, b) => Math.hypot(a - x, b - z) > 20, L = R.choisirArrivees('bas', { x, z, salle }, { cachee, chemin, alea });
    assert.ok(L.length >= 1, `personne ne peut venir : ${salle} ${z}`); for (const q of L) assert.ok(cachee(q.x, q.z) && Math.hypot(q.x - x, q.z - z) <= 75);
  }
  assert.ok(R.choisirArrivees('haut', { x: -345, z: P.CZ, salle: 'portail' }, { cachee: () => true, chemin, alea }).length >= 3);
  assert.equal(R.choisirArrivees('bas', { x: P.AX, z: P.CZ, salle: 'place' }, { cachee: () => true, chemin: () => Infinity }).length, 0);
});

test('à découvert devant quatre tireurs, on tient quelques secondes, pas une minute ni une rafale', () => {
  let h = 1; const alea = () => (h = (h * 48271) % 2147483647) / 2147483647; const durees = [];
  for (let n = 0; n < 30; n++) { const B = creerBourse(); let pv = 100, t = 0; const W = R.ARMES.famas; let prochain = [0, 0.4, 0.8, 1.2]; while (pv > 0 && t < 60) { t += 0.05; prochain = prochain.map((q, i) => { if (t < q) return q; for (let b = 0; b < 4; b++) if (alea() < chance(W, 16)) B.prendre(W.dmg, t, 2); return t + 4 * W.cadence + 1 + i * 0.1; }); pv -= B.sortir(t); } durees.push(t); }
  const m = durees.sort((a, b) => a - b)[15]; assert.ok(m > 3 && m < 15, `${m} s`);
});

test('textes : français et anglais partout, rien de vide', () => {
  for (const l of [R.DEBUT, ...R.HAUT_PARLEUR, ...R.CRIS, ...Object.values(R.FINS), R.NOM_GARDE]) { assert.equal(l.length, 2); assert.ok(l[0] && l[1] && l[0] !== l[1]); }
  for (const m of R.MORTS) assert.equal(m.filter(Boolean).length, 4); for (const n of R.NOM_GARDE) assert.ok(n.length <= 32);
});
