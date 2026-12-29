// La riposte lyonnaise : règles pures (shared/riposte.js) et textes. node --test tools/test-riposte.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { armeDe, chance, choisirAbri, creerBourse, creerLutte, creerRecherche, creerSurplace, degatsObus, effectifs, NIVEAUX, OUBLI, PV, SEUIL, TIR } from '../shared/riposte.js';
import { ANNONCE, FIN, MORTS, RIPOSTE } from '../shared/riposte-textes.js';

const passer = (R, s, o) => { const L = []; for (let t = 0; t < s; t += 0.1) { const r = R.tic(0.1, o); if (r) L.push([Math.round(R.age), r, R.niveau]); } return L; };

test('une balle perdue ne réveille personne, deux oui', () => {
  const R = creerRecherche(); R.delit('passant'); assert.equal(passer(R, 15, { vu: true }).length, 0); passer(R, 8, {}); assert.equal(R.chaleur, 0);
  R.delit('passant'); R.delit('passant'); assert.deepEqual(passer(R, 1, { vu: true })[0].slice(1), ['monte', 1]);
});
test('en attendant les flics : ils arrivent même si on ne gagne pas', () => {
  const R = creerRecherche(); R.delit('passant', 2); const L = passer(R, 60, { vu: true }); assert.deepEqual(L.map((l) => l[2]), [1, 2]); assert.ok(L[1][0] >= 36 && L[1][0] <= 42);
});
test('les niveaux montent un par un, jamais plus vite que leur délai', () => {
  const R = creerRecherche(); R.delit('police', 40); const L = passer(R, 90, { vu: true }); assert.deepEqual(L.map((l) => l[2]), [1, 2, 3, 4, 5]); for (let i = 1; i < L.length; i++) assert.ok(L[i][0] - L[i - 1][0] >= 13);
});
test('caché, ça redescend niveau par niveau ; loin, deux fois plus vite ; vu, jamais', () => {
  const chaud = () => { const R = creerRecherche(); R.delit('char', 9); passer(R, 80, { vu: true }); assert.equal(R.niveau, 5); return R; };
  const R = chaud(); passer(R, 120, { vu: true }); assert.equal(R.niveau, 5);
  const t = (dist) => { const Q = chaud(), a = Q.age; let n = 0; while (Q.niveau && n++ < 5000) Q.tic(0.1, { dist }); return Q.age - a; };
  const pres = t(20), loin = t(400); assert.ok(pres > 60 && pres < 130, `${pres}`); assert.ok(loin < pres * 0.6, `${loin}`); assert.equal(chaud().oubli, 0);
  assert.ok(pres <= OUBLI.reduce((a, b) => a + b) + 10);
});
test('effectifs : bornés par l’appareil, chars seulement au dernier niveau', () => {
  for (const c of [5, 7, 9]) for (let n = 0; n <= NIVEAUX; n++) { const q = effectifs(n, c); assert.ok(q.gone + q.police + q.gendarme <= c, `${n}/${c}`); assert.equal(q.char > 0, n === 5); assert.equal(q.helico > 0, n >= 4); if (n) assert.ok(q.gone >= 1); }
});
test('la kalachnikov est rare et tardive', () => {
  for (const n of [1, 2]) for (let a = 0; a < 1; a += 0.05) assert.equal(armeDe('gone', n, a), 'poing');
  let k = 0; for (let i = 0; i < 100; i++) if (armeDe('gone', 3, i / 100) === 'ak') k++; assert.ok(k > 10 && k < 30); assert.equal(armeDe('police', 5, 0), 'poing');
  for (const w of ['poing', 'mp5', 'ak', 'bord']) assert.ok(TIR[w].dmg <= 7);
});
test('justesse : baisse avec la distance et la course, nulle hors de portée', () => {
  assert.ok(chance('poing', 8) > chance('poing', 40)); assert.ok(chance('poing', 15) > chance('poing', 15, { vitesse: 7 }) * 1.8); assert.equal(chance('poing', 80), 0);
});
test('dix tireurs qui touchent toujours ne tuent pas en moins de quatre secondes', () => {
  for (let n = 1; n <= NIVEAUX; n++) { const B = creerBourse(); let hp = 100, t = 0, der = -1; while (hp > 0 && t < 60) { t += 0.05; for (let i = 0; i < 10; i++) B.prendre(7, t, n); const d = B.sortir(t); if (d) { assert.ok(d <= 25 && t - der >= 0.35, 'cadence du serveur'); der = t; hp -= d; } } assert.ok(t > 3.2, `niveau ${n} : ${t.toFixed(1)} s`); }
});
test('rester planté là appelle le costaud, bouger non', () => {
  const S = creerSurplace(); let vu = false; for (let t = 0; t < 12; t += 0.1) vu = S.tic(0.1, Math.sin(t) * 3, 0); assert.ok(vu);
  const T = creerSurplace(); let non = false; for (let t = 0; t < 40; t += 0.1) non ||= T.tic(0.1, t * 1.5, 0); assert.ok(!non);
});
test('se dégager : cinq appuis par seconde suffisent, un par seconde non, une touche tenue non', () => {
  const essai = (dt, dur = 1) => { const L = creerLutte(dur); let p = 0; for (let t = 0; t < 4; t += 0.02) { if (t >= p) { L.appui(t); p += dt; } if (L.tic(0.02)) return t; } return null; };
  assert.ok(essai(0.2) < 3.4); assert.equal(essai(1), null); assert.ok(essai(0.001) > 0.7, 'pas plus de neuf appuis par seconde'); assert.ok(essai(0.15, 1.5) < 4);
});
test('abri : caché accroupi, visible debout ou d’un pas de côté, jamais collé au joueur ni à un autre', () => {
  // une voiture de x = −1 à 1 en z = 0 ; le joueur en z = 15
  const cache = ([x, z]) => z < 0 && Math.abs(x) < 1, depuis = (p) => p, P = [[0, -1.2], [5, -1], [0, 9], [0.4, -1.4]];
  assert.deepEqual(choisirAbri(P, [0, -4], [0, 15], { cache, depuis }), { x: 0.4, z: -1.4, tx: 0.4, tz: -1.4, bas: true });
  assert.equal(choisirAbri(P, [0, -4], [0, 15], { cache, depuis: () => null }), null);
  assert.equal(choisirAbri(P.slice(0, 1), [0, -4], [0, 15], { cache, depuis, pris: [[0, -1]] })?.x, 0); assert.equal(choisirAbri([[0, -1.2]], [30, -4], [0, 3], { cache, depuis }), null);
});
test('obus : 25 au plus (borne du serveur), rien au-delà de 6,5 m', () => { assert.equal(degatsObus(0), 25); assert.equal(degatsObus(7), 0); assert.ok(degatsObus(4) > 8 && degatsObus(4) < 20); });
test('textes : français et anglais partout, un titre par adversaire, noms courts', () => {
  for (const L of Object.values(RIPOSTE)) for (const l of L) { assert.equal(l.length, 2); assert.ok(l[0] && l[1]); }
  assert.equal(ANNONCE.length, NIVEAUX + 1); for (const a of ANNONCE.slice(1)) assert.equal(a.length, 2); for (const f of Object.values(FIN)) assert.equal(f.length, 2);
  for (const k of Object.keys(PV)) assert.ok(MORTS[k]?.length, k); for (const L of Object.values(MORTS)) for (const m of L) { assert.equal(m.length, 4); assert.ok(m[0].length <= 44, m[0]); }
  assert.equal(SEUIL.length, NIVEAUX + 1);
});
