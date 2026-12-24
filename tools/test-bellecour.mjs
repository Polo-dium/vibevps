// Plan de la place Bellecour (shared/bellecour.js) : rien ne se chevauche, les tags suivent leurs murs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAN, bellePris, demenagerTag, versMonde, versPlace } from '../shared/bellecour.js';

const proche = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const tourner = (q, v) => { // vecteur v tourné par le quaternion
  const [x, y, z] = v, ix = q.qw * x + q.qy * z - q.qz * y, iy = q.qw * y + q.qz * x - q.qx * z, iz = q.qw * z + q.qx * y - q.qy * x, iw = -q.qx * x - q.qy * y - q.qz * z;
  return [ix * q.qw - iw * q.qx - iy * q.qz + iz * q.qy, iy * q.qw - iw * q.qy - iz * q.qx + ix * q.qz, iz * q.qw - iw * q.qz - ix * q.qy + iy * q.qx];
};
const cap = (a) => ({ qx: 0, qy: Math.sin(a / 2), qz: 0, qw: Math.cos(a / 2) });
const YAW = -0.39283679647350467;

test('repère de la place : aller-retour', () => {
  for (const [u, v] of [[0, 0], [101.5, 42], [-112, 54]]) { const [x, z] = versMonde(u, v), [a, b] = versPlace(x, z); proche(a, u, 1e-9); proche(b, v, 1e-9); }
});

test('un tag de la porte de la salle reste à la même place sur la façade', () => {
  // ancienne salle : centre (−96, 6), porte vers +u ; tag à 7 m à droite de la porte, sur le nu du mur
  const [px, pz] = versMonde(-96 + 9.01, 6 - 7), t = demenagerTag({ px, py: 2, pz, ...cap(YAW + Math.PI / 2) });
  const [u, v] = versPlace(t.px, t.pz);
  proche(v, PLAN.arcade.v - 9.01); proche(u, PLAN.arcade.u - 7); proche(t.py, 2);
  // sa normale regarde vers le nord de la place (−v)
  const n = tourner(t, [0, 0, 1]);
  proche(n[0], Math.sin(YAW + Math.PI)); proche(n[2], Math.cos(YAW + Math.PI));
});

test('les tags du mur du stand passent sur le pavillon jumeau, même sens de lecture', () => {
  const [px, pz] = versMonde(30 + 5, -58 + 0.61), t = demenagerTag({ px, py: 3, pz, ...cap(YAW) }), [u, v] = versPlace(t.px, t.pz);
  proche(u, PLAN.jumeau.u + 5); proche(v, PLAN.jumeau.v + PLAN.jumeau.d / 2 + 0.01);
  assert.deepEqual([t.qx, t.qy, t.qz, t.qw], Object.values(cap(YAW)));
});

test('un tag ailleurs ne bouge pas', () => {
  assert.equal(demenagerTag({ px: 40, py: 2, pz: 60, ...cap(0) }), null);
  assert.equal(demenagerTag({ px: 20000, py: 2, pz: 0, ...cap(0) }), null);
});

test('les lieux de la place ne se chevauchent pas', () => {
  const P = PLAN, L = [['arcade', P.arcade, 17, 10], ['jumeau', P.jumeau, 14.5, 8.3], ['roue', P.roue, 8.6, 13.2], ['stand', P.stand, 13.6, 16], ['petanque', P.petanque, 9, 2.8], ['rond', P.rond, 6.4, 6.4], ['saintex', P.saintex, 1.1, 1.1], ['statue', { u: -4, v: 12 }, 9.5, 9.5],
    ['jetpack', { u: P.jetpack[0], v: P.jetpack[1] }, 2, 2], ['navette', { u: P.navette[0], v: P.navette[1] }, 4, 2], ...P.kiosques.map(([u, v], i) => ['kiosque' + i, { u, v }, 3, 2.9])];
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const [a, p, w, h] = L[i], [b, q, x, y] = L[j];
    assert.ok(Math.abs(p.u - q.u) > w + x || Math.abs(p.v - q.v) > h + y, `${a} et ${b}`);
  }
});

test('aucun arbre sur les lieux de jeu ni devant la salle', () => {
  for (const [u, v] of [[101.5, 42], [58, -18], [94, -45], [-4, 12], [101.5, 28], [101.5, 10], [-22, 77.5], [-50.5, 78]]) assert.ok(bellePris(u, v), `${u}, ${v}`);
  for (const [u, v] of [[-60, 59], [30, 43], [128, -8], [-122, 10], [0, -67]]) assert.ok(!bellePris(u, v), `${u}, ${v}`);
});
