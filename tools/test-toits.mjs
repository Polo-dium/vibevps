// VRAIS TOITS (world/toitsReels.js) : lecture de client/public/toits.bin,
// correspondance avec les immeubles de la carte, hauteur sur les pans,
// pignons le long d'un mur mitoyen.  node --test tools/test-toits.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { lireToits, cleBatiment, toitReel, hauteurToit } from '../client/src/world/toitsReels.js';
import { rescaleOsm } from '../shared/osmScale.js';

const lire = (f) => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };

test('toits.bin : lecture et bornes', () => {
  const map = lireToits(lire('client/public/toits.bin'));
  assert.ok(map && map.size > 15000, 'au moins 15 000 immeubles');
  assert.ok(map.stats.pentes > 8000);
  // couleurs relevées sur l'orthophoto (TOI4)
  let rgb = 0;
  for (const r of map.values()) if (r.rgb) rgb++;
  assert.ok(rgb / map.size > 0.9, `couleurs : ${rgb} / ${map.size}`);
  let n = 0;
  for (const r of map.values()) {
    assert.ok(r.h >= 2.5 && r.h < 230, 'façade ' + r.h);
    if (!r.pente) continue;
    for (let k = 0; k < r.y.length; k++) assert.ok(r.y[k] >= 0 && r.y[k] <= r.c + 0.04, 'hauteur de sommet ≤ toit');
    for (let k = 0; k < r.fi.length; k++) assert.ok(r.fi[k] < r.x.length);
    if (++n > 3000) break;
  }
});

test('correspondance avec la carte (si présente)', { skip: !fs.existsSync('client/public/lyon-osm.json') }, () => {
  const map = lireToits(lire('client/public/toits.bin'));
  // la carte telle que le jeu la lit (fichier généré à l'échelle 0,5 : clés à l'échelle réelle)
  const osm = JSON.parse(fs.readFileSync('client/public/lyon-osm.json', 'utf8'));
  rescaleOsm(osm);
  let ok = 0;
  for (const b of osm.buildings) if (map.has(cleBatiment(b))) ok++;
  assert.ok(ok / map.size > 0.98, `immeubles retrouvés : ${ok} / ${map.size}`);
});

// deux pans d'un toit à deux versants 10 × 8, faîtage à 2 m au milieu (z = 4),
// mur de gauche (x = 0) mitoyen : pignon
const deuxPans = () => {
  const x = new Float32Array([0, 10, 10, 0, 0, 10]);
  const z = new Float32Array([0, 0, 4, 4, 8, 8]);
  const y = new Float32Array([0, 0, 2, 2, 0, 0]);
  return { x, z, y, fi: new Uint16Array([0, 1, 2, 3, 3, 2, 5, 4]), fo: new Uint16Array([0, 4, 8]), c: 2, h: 12, pente: true };
};

test('hauteur sur les pans', () => {
  const r = deuxPans();
  assert.ok(Math.abs(hauteurToit(r, 5, 2) - 1) < 1e-5);
  assert.ok(Math.abs(hauteurToit(r, 5, 6) - 1) < 1e-5);
  assert.ok(Math.abs(hauteurToit(r, 3, 4) - 2) < 1e-4);
  assert.equal(hauteurToit(r, 12, 2), null);
});

test('pignon sur le mur mitoyen, rien sous les gouttières', () => {
  const r = deuxPans();
  const tile = { sp: [], suv: [], sc: [], sa: [], wp: [], wuv: [], wc: [] };
  const ring = [[0, 0], [0, 8], [10, 8], [10, 0]];
  const c = new THREE.Color(0.6, 0.3, 0.2);
  const res = toitReel(tile, r, [ring], 20, { roofColor: c, wallColor: c, zinc: false });
  assert.ok(Math.abs(res.yTop - 22) < 1e-5);
  assert.equal(tile.sp.length / 3, 12, '4 triangles de toit');
  // pignons : murs x = 0 et x = 10 (2 triangles de chaque côté du faîtage)
  assert.equal(tile.wp.length / 18, 4);
  for (let i = 0; i < tile.wp.length; i += 3) assert.ok(tile.wp[i] === 0 || tile.wp[i] === 10);
});
