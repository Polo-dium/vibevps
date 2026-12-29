// Vrais commerces (client/src/world/commerces.js) et boutiques où l'on entre (boutiquesPlan.js) — PUR
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { RANGS, placerCommerces, sorteDe } from '../client/src/world/commerces.js';
import { HAUT, choisirBoutiques, decouper, morceaux } from '../client/src/world/boutiquesPlan.js';
import { DEVANTURES } from '../client/src/world/vitrinesPeintes.js';
import { REPLIQUES, TEXTES, VENDEURS } from '../shared/boutiques-textes.js';
import { TENUES, codeTenue, tnValide } from '../shared/tenues.js';
import { rescaleOsm } from '../shared/osmScale.js';

const J = JSON.parse(fs.readFileSync(new URL('../client/public/commerces-v1.json', import.meta.url)));
test('le fichier ne contient que des types et des positions, jamais un nom', () => {
  assert.ok(J.p.length % 3 === 0 && J.p.length / 3 > 6000);
  for (const t of J.t) assert.match(t, /^(wagdo|(shop|amenity|craft|tourism)=[^=]+)$/);
  assert.ok(!/mc ?do|starbucks|zara/i.test(JSON.stringify(J.t)));
});
test('chaque sorte a sa case dans l’atlas, dans l’ordre', () => {
  assert.equal(RANGS.length, 32); assert.deepEqual(DEVANTURES.map((d) => d.kind), RANGS.slice(8));
  for (const t of J.t) { const s = sorteDe(t); assert.ok(s === null || RANGS.includes(s), t); }
  assert.equal(sorteDe('shop=knives'), 'couteaux'); assert.equal(sorteDe('shop=musical_instrument'), 'musique'); assert.equal(sorteDe('craft=luthier'), 'musique'); assert.equal(sorteDe('shop=clothes:men'), 'homme'); assert.equal(sorteDe('craft=plumber'), null); assert.equal(sorteDe('amenity=restaurant:pizza'), 'trattoria');
});
const carre = (x, z, l, p) => ({ p: [x, z, x + l, z, x + l, z + p, x, z + p] });
test('un commerce va sur la façade côté rue, pas sur le mur mitoyen ni sur la cour', () => {
  const bat = [carre(0, 0, 20, 14), carre(20, 0, 20, 14)], rues = [{ p: [-20, -7, 60, -7] }];
  const C = placerCommerces({ t: ['shop=bakery', 'shop=knives'], p: [190, 40, 0, 60, 60, 1] }, bat, rues);
  assert.equal(C.stats.poses, 2); for (const m of C.modules) assert.ok(m.nz < -0.99, 'vers la rue');
  const mur = C.murDe(0, 0, 20, 0), inv = C.murDe(20, 0, 0, 0); assert.equal(mur.n, 3); assert.deepEqual(mur.pris, [...inv.pris].reverse()); assert.ok(mur.pris.includes('pain') && mur.pris.includes('couteaux')); assert.equal(C.murDe(20, 0, 20, 14), null);
});
test('le trou dans le mur : la surface retirée est celle de la porte et des vitrines, les textures suivent', () => {
  const T = [{ t0: 0.4, t1: 0.7, y0: 0, y1: HAUT }], q = []; assert.deepEqual(morceaux(T, -2, 18), [[0, 0.4, -2, 18], [0.4, 0.7, HAUT, 18], [0.7, 1, -2, 18]]); assert.equal(decouper(T, (...a) => q.push(a), 0, 1, -2, 18, 0, 10, -1, 6), true);
  const aire = q.reduce((s, [a, b, c, d]) => s + (b - a) * (d - c), 0); assert.ok(Math.abs(aire - (20 - 0.3 * HAUT)) < 0.01);
  for (const [a, b, c, d, ua, ub, va, vb] of q) { assert.ok(Math.abs(ua - a * 10) < 1e-6 && Math.abs(ub - b * 10) < 1e-6); assert.ok(Math.abs(va - (-1 + (c + 2) * 7 / 20)) < 1e-6 && Math.abs(vb - (-1 + (d + 2) * 7 / 20)) < 1e-6); assert.equal(decouper(T, () => assert.fail(), a, b, c, d, ua, ub, va, vb), false); }
});
const carte = new URL('../client/public/lyon-osm.json', import.meta.url);
test('vraie carte : 9 commerces sur 10 sur une façade, cinq boutiques où entrer près de Bellecour', { skip: !fs.existsSync(carte) }, () => {
  const D = JSON.parse(fs.readFileSync(carte)); rescaleOsm(D); const C = placerCommerces(J, D.buildings, D.roads); assert.ok(C.stats.poses / C.stats.total > 0.9, JSON.stringify(C.stats));
  const B = choisirBoutiques(C, () => 0); assert.deepEqual(B.map((b) => b.id).sort(), ['armes', 'couteaux', 'mode', 'musique', 'wagdo']);
  for (const b of B) { assert.ok(Math.hypot(b.x, b.z) < 900 && b.prof >= 6.5 && b.a1 - b.a0 >= 5.8, b.id); for (let a = b.a0 + 0.2; a < b.a1; a += 0.8) for (let p = 0.6; p < b.prof; p += 0.8) if (Math.abs(a) < b.w / 2 || p > 0.4) assert.ok(C.bati(b.x + b.nz * a - b.nx * p, b.z - b.nx * a - b.nz * p), `${b.id} : la salle reste sous les immeubles`); }
});
test('vendeurs : une voix par réplique, un avatar qui existe ; tenues : codes réseau stables', () => {
  for (const [k, v] of Object.entries(VENDEURS)) { assert.ok(REPLIQUES[`${k}_salut`].length > 1); assert.ok(fs.existsSync(new URL(`../client/public/avatars/${v.avatar}.glb`, import.meta.url))); }
  const voix = new URL('../client/public/voix/boutiques/', import.meta.url); if (fs.existsSync(voix)) for (const k in TEXTES) assert.ok(fs.existsSync(new URL(`${k}.mp3`, voix)), k);
  assert.deepEqual(TENUES.slice(0, 4).map((t) => t.id), ['soldat', 'garde_royal', 'poilu', 'ville_chemise']); assert.equal(tnValide(codeTenue('ville_tailleur')), 25); assert.equal(tnValide(99), 0);
  for (const t of TENUES) assert.ok(fs.existsSync(new URL(`../client/public/avatars/${t.avatar}.glb`, import.meta.url)), t.avatar);
});
test('instruments : une corde et une touche sonnent à la bonne hauteur, sans claquer', async () => {
  const src = fs.readFileSync(new URL('../client/src/instruments.js', import.meta.url), 'utf8').replace(/import .*audio\.js';/, 'const getAudioGraph = () => ({});'), M = await import('data:text/javascript,' + encodeURIComponent(src));
  for (const f of [M.corde, M.touche]) for (const hz of [110, 220, 329.63]) { const a = f(hz, 22050, 1.2), P = 22050 / hz; let best = 0, bl = 0; for (let l = Math.floor(P * 0.85); l < P * 1.15; l++) { let s = 0; for (let i = 3000; i < 9000; i++) s += a[i] * a[i + l]; if (s > best) { best = s; bl = l; } } assert.ok(Math.abs(bl / P - 1) < 0.02, `${hz} : ${22050 / bl}`); assert.ok(Math.abs(a[0]) < 0.02 && Math.abs(a.at(-1)) < 0.02); assert.ok(a.every(Number.isFinite)); }
  assert.equal(M.ACCORDS.length, 8);
});
