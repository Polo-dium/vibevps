// Le val des Veilleurs (shared/foret-plan.js, shared/foret-quete.js) et la nage (client/src/player/nagePas.js) :
// chaque étape de la quête est faisable, sans rendu. node --test tools/test-foret.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../shared/foret-plan.js';
import * as Q from '../shared/foret-quete.js';
import { AIR, chercherBerge, pasNage } from '../client/src/player/nagePas.js';

const { E } = Q, M = { eau: P.eau, sol: P.sol, plafond: P.plafond };
test('chaque étape a son texte, et la sauvegarde se relit quoi qu’on y trouve', () => {
  assert.equal(Q.TEXTES.length, E.FINIE + 1); assert.deepEqual(Q.lire(null), Q.neuve()); assert.deepEqual(Q.lire('{"v":1,"e":99}').e, E.FINIE); assert.deepEqual(Q.lire('pas du json'), Q.neuve());
  for (const [, e] of Q.ACTES) assert.ok(Object.values(E).includes(e));
});
test('on revient toujours les pieds au sec, au plat, et du bon côté de la Fente', () => {
  for (let e = 0; e <= E.FINIE; e++) for (const p of [Q.reprise(e), Q.attend(e)]) {
    const y = P.sol(p.x, p.z); assert.ok(y > 0.2, `étape ${e} : ${y}`); assert.ok(Math.hypot(P.sol(p.x + 1, p.z) - y, P.sol(p.x, p.z + 1) - y) < 0.8, `étape ${e} : pente`); assert.ok(P.fenteD(p.x, p.z) > 3);
    assert.equal(p.z > P.fenteZ(p.x), e <= E.BONDIR || (e >= E.RENDRE && p === undefined) || p.z > 60, `étape ${e} : côté`);
  }
});
test('la Fente : trop large à pied, franchie au galop d’un Veilleur', () => {
  const saut = (x, z0, v, vy, h) => { let z = z0, y = P.sol(x, z0), t = 0; for (; t < 4; t += 1 / 60) { z -= v / 60; vy -= Q.GRAVITE / 60; y += vy / 60; if (y <= P.sol(x, z) + (h ?? 0) && vy < 0) return { z, y: P.sol(x, z) }; } return { z, y }; };
  for (const x of [-60, -30, 0, 40, 90]) {
    const bord = P.fenteZ(x) + P.FENTE.demi + 0.6, v = Q.galop(0) * 1.16, a = saut(x, bord, v, Q.BOND);
    assert.ok(a.y > -0.5, `au galop, x = ${x} : retombe à ${a.y.toFixed(1)}`); const b = saut(x, bord, 9, 8); assert.ok(b.y < -0.5, `à pied, x = ${x}, on ne passe pas (${b.y.toFixed(1)})`);
  }
});
test('la grotte se traverse à pied, de la fleur au ponton', () => {
  let y = P.sol(-20, -100), avant = null; for (let i = 1; i < P.GROTTE.length; i++) { const [ax, az] = P.GROTTE[i - 1], [bx, bz] = P.GROTTE[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2); for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, h = P.sol(x, z); if (z < -100) { if (avant != null) assert.ok(h - avant < 0.75, `marche en ${x.toFixed(0)}, ${z.toFixed(0)}`); avant = h; assert.ok(P.voute(P.grotteD(x, z)) - h > 3.5); } y = h; } }
  assert.ok(Math.abs(y - 8) < 0.5);
});
const nager = (S, points, dtMax = 90) => { // un nageur qui vise un point après l'autre
  let t = 0, i = 0, dessous = 0, pire = 0; const dt = 1 / 30; for (; t < dtMax && i < points.length; t += dt) { const [x, y, z] = points[i], dx = x - S.x, dy = y - S.y, dz = z - S.z, h = Math.hypot(dx, dz); pasNage(S, { fwd: 1, lat: 0, haut: false, cap: Math.atan2(-dx, -dz), tangage: Math.atan2(dy, Math.max(0.1, h)) }, dt, M); dessous = S.dessous ? dessous + dt : 0; pire = Math.max(pire, dessous); if (h < 1.6 && Math.abs(dy) < (y > 0 ? 0.35 : 1.4)) i++; } return { ok: i === points.length, t, pire, S };
};
test('la passe noyée : du ponton à la Source, avec de l’air au milieu', () => {
  const S = { x: -158, y: -1.5, z: -133, vx: 0, vy: -5, vz: 0, air: AIR }; const r = nager(S, [[-168, -3.2, -119], [-172, -3.6, -103], [P.BULLES.x, 0.35, P.BULLES.z], [-168, -3.7, -90], [-160, -3.3, -79], [-154, -2.2, -69], [-150, 0.1, -58]]);
  assert.ok(r.ok, JSON.stringify(r.S)); assert.ok(r.pire < AIR * 0.75, `${r.pire.toFixed(0)} s sans respirer`); assert.ok(P.eau(S.x, S.z) != null);
});
test('sans la poche, un nageur qui traîne boit la tasse ; dans la poche il respire', () => {
  const S = { x: P.BULLES.x, y: -1, z: P.BULLES.z, vx: 0, vy: 0, vz: 0, air: 3 }; for (let i = 0; i < 90; i++) pasNage(S, { fwd: 0, lat: 0, haut: true, cap: 0, tangage: 0 }, 1 / 30, M); assert.ok(!S.dessous && S.air > 20, JSON.stringify(S));
  const T = { x: -160, y: -4, z: -79, vx: 0, vy: 0, vz: 0, air: 2 }; for (let i = 0; i < 90; i++) pasNage(T, { fwd: 0, lat: 0, haut: true, cap: 0, tangage: 0 }, 1 / 30, M); assert.ok(T.dessous && T.air === 0);
});
test('tombé dans la Fente, on rejoint une plage à la nage', () => {
  for (const g of P.GREVES) { const S = { x: g + 14, y: 0.1, z: P.fenteZ(g + 14), vx: 0, vy: 0, vz: 0, air: AIR }, z = P.fenteZ(g); const r = nager(S, [[g, 0.1, z]], 40); assert.ok(r.ok); let pied = false; for (let i = 0; i < 600 && !pied; i++) { pasNage(S, { fwd: 1, lat: 0, haut: false, cap: Math.PI, tangage: 0 }, 1 / 30, M); pied = P.eau(S.x, S.z) - P.sol(S.x, S.z) < 1.08; } assert.ok(pied, `plage ${g} : ${JSON.stringify(S)}`); for (let q = S.z, h = P.sol(S.x, q); q < z + 34; q += 0.5) { const n = P.sol(S.x, q + 0.5); assert.ok(n - h < 0.6, 'la plage se remonte à pied'); h = n; } }
});
test('la surface : on flotte, on ne s’envole pas, on ne coule pas', () => { const S = { x: P.LAC.x, y: -3, z: P.LAC.z, vx: 0, vy: 0, vz: 0, air: AIR }; for (let i = 0; i < 600; i++) pasNage(S, { fwd: 0, lat: 0, haut: i < 200, cap: 0, tangage: 0 }, 1 / 60, M); assert.ok(S.y > 0.05 && S.y < 0.3, S.y); });
test('le cercle qui chante : trois tours, une fausse note recommence le tour', () => {
  let S = { tour: 0, note: 0 }, n = 0, fin = null; while (fin !== 'fini' && n++ < 20) { S = Q.chanter(S, Q.AIR[S.note]); fin = S.fait; } assert.equal(n, 12); assert.deepEqual(Q.chanter({ tour: 1, note: 2 }, 3), { tour: 1, note: 0, fait: 'faux' });
});
test('la brume laisse une chance, mais pas de repos', () => {
  let R = Q.BRUME.depart; for (let t = 0; t < 60; t += 0.05) { const d = 20 + Math.min(1, t / 9) * 200; R = Q.avancerBrume(R, 0.05, d, t); if (t < Q.BRUME.sursis) assert.equal(R, Q.BRUME.depart); } assert.ok(R > 150);
  assert.ok(Q.galop(0) > Q.BRUME.vitesse * 1.5); assert.ok(Q.galop(7) > Q.galop(0));
});
test('libéré des zombies : seulement quand la quête est finie, et ils reviennent si on la refait', () => {
  assert.equal(Q.gueri(null), false); assert.equal(Q.gueri(JSON.stringify({ ...Q.neuve(), e: E.PLONGER })), false); assert.equal(Q.gueri(JSON.stringify({ ...Q.neuve(), e: E.FINIE, libre: 1 })), true); assert.equal(Q.gueri(JSON.stringify({ ...Q.neuve(), r: 1 })), false);
});
test('les lucioles mènent toujours quelque part', () => { for (const e of [E.BONDIR, E.CHANTER, E.ENTRER, E.PLONGER, E.PASSE, E.FUIR, E.RENDRE]) { const c = Q.cap(e, -40, -60); assert.ok(c && c.every(Number.isFinite), `étape ${e}`); } assert.equal(Q.cap(E.FINIE, 0, 0), null); });

test('araignées et cristaux : géométries saines (ni NaN, ni normale nulle), taille tenue', async () => {
  const { modeleAraignee } = await import('../client/src/world/foret/araignee.js'), { geoQuartz } = await import('../client/src/world/foret/quartz.js');
  for (const [g, n] of [[modeleAraignee(false), 5200], [modeleAraignee(true), 6600], [geoQuartz(), 40], [geoQuartz(true), 240]]) {
    const p = g.attributes.position.array, q = g.attributes.normal.array; assert.ok(p.length / 9 <= n, `${p.length / 9} triangles`); assert.ok(p.every(Number.isFinite));
    for (let i = 0; i < q.length; i += 3) assert.ok(Math.hypot(q[i], q[i + 1], q[i + 2]) > 0.5);
  }
});

test('le bond : appuyé jusqu’à 18 m trop tôt, au trot ou de biais, on retombe toujours de l’autre côté', () => {
  for (const x of [-120, -60, -30, 0, 40, 90, 140]) for (const biais of [-0.6, -0.3, 0, 0.3, 0.6]) for (const nord of [true, false]) {
    const cap = (nord ? 0 : Math.PI) + biais, sx = -Math.sin(cap), sz = -Math.cos(cap); let z = P.fenteZ(x) + (nord ? 1 : -1) * 13, X = x; for (let i = 0; i < 60 && P.fenteD(X, z) > 1; i++) { X += sx * 0.4; z += sz * 0.4; }
    const D = Q.largeur((d) => P.fenteD(X + sx * d, z + sz * d)); assert.ok(D && D < 46, `x ${x} biais ${biais} : ${D}`); const y0 = P.sol(X, z), v = Math.max(15 * 1.16, Q.elan(D, y0 - P.sol(X + sx * D, z + sz * D)));
    let y = y0, vy = Q.BOND, a = X, b = z; for (let t = 0; t < 4; t += 1 / 60) { vy -= Q.GRAVITE / 60; y += vy / 60; a += sx * v / 60; b += sz * v / 60; if (vy < 0 && y <= P.sol(a, b)) break; } assert.ok(P.sol(a, b) > -0.55 && P.fenteD(a, b) > 0, `x ${x} biais ${biais} nord ${nord} : tombe à ${P.sol(a, b).toFixed(1)}`);
  }
});
test('se hisser : de n’importe où dans la rivière, le lac et la Fente, une berge est à portée en nageant droit devant', () => {
  const N = { ...M, berge: (x, z) => (P.fenteD(x, z) < 9 ? 11 : 3) }; let n = 0, rate = [];
  for (let x = -200; x < 200; x += 9) for (let z = -200; z < 220; z += 9) {
    const e = P.eau(x, z); if (e == null || e - P.sol(x, z) < 1.3 || P.plafond(x, z) < 50) continue; n++; let ok = 0;
    for (let k = 0; k < 8 && !ok; k++) { const cap = k * Math.PI / 4, S = { x, y: e + 0.1, z, vx: 0, vy: 0, vz: 0, air: AIR }; for (let i = 0; i < 900; i++) { const ax = S.x, az = S.z; pasNage(S, { fwd: 1, lat: 0, haut: false, cap, tangage: 0 }, 1 / 30, N); if (Math.hypot(S.x - ax, S.z - az) < 0.03 && i > 20) break; const pied = P.eau(S.x, S.z) - P.sol(S.x, S.z) < 1.08; if (pied) { ok = 1; break; } } if (!ok && chercherBerge(S, cap, N)) ok = 1; }
    if (!ok) rate.push([x, z]);
  }
  assert.ok(n > 60); assert.deepEqual(rate, []);
});
