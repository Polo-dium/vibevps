// node --test tools/test-radios.mjs — radios de Vibe Lyon (client/src/radios.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { STATIONS, enOnde, stationVoiture, stationBar, hachage, BLANC, MUS_RADIO, enAntenne, stationApres } from '../client/src/radios.js';

const DIR = new URL('../client/public/radios/', import.meta.url);

test('dix stations, chaque titre a son fichier et aucun fichier ne traîne', () => {
  assert.equal(STATIONS.length, 10);
  const attendus = STATIONS.flatMap((s) => s.titres.map((t) => t[1])).sort();
  assert.equal(new Set(attendus).size, attendus.length);
  assert.deepEqual(fs.readdirSync(DIR).filter((f) => f.endsWith('.mp3')).sort(), attendus);
  STATIONS.forEach((s, i) => { assert.equal(s.n, i + 1); assert.ok(s.titres.length >= 1 || s.id === 'presquile'); });
});

test('la durée annoncée colle au poids du fichier (112 kb/s)', () => {
  for (const s of STATIONS) for (const [, f, d] of s.titres) {
    const vraie = fs.statSync(new URL(f, DIR)).size * 8 / 112000;
    assert.ok(Math.abs(vraie - d) < 1.5, `${f} : ${vraie.toFixed(1)} s pour ${d} s`);
  }
});

test('l’horloge commune avance sans saut et passe tous les titres', () => {
  for (const s of STATIONS.filter((q) => q.titres.length)) {
    const tour = s.titres.reduce((a, t) => a + t[2] + BLANC, 0);
    const vus = new Set();
    let avant = null;
    for (let u = 0; u < tour * 1.2; u += 0.5) {
      const o = enOnde(s.n, 1.7979e12 + u * 1000);
      assert.ok(o.t >= 0 && o.t <= o.duree + BLANC);
      if (avant && avant.titre === o.titre && o.t > avant.t) assert.ok(Math.abs(o.t - avant.t - 0.5) < 1e-3);
      vus.add(o.titre); avant = o;
    }
    assert.equal(vus.size, s.titres.length, s.nom);
  }
  assert.equal(enOnde(0), null);
  assert.equal(enOnde(11), null);
  assert.equal(enOnde(2), null, 'station retirée : silence'); assert.equal(stationApres(1), 3); assert.equal(stationApres(10), 1);
});

test('choix de station : stable, valide, montagne = Route du Mont Blanc', () => {
  for (let i = 0; i < 300; i++) for (const nuit of [false, true]) {
    const v = stationVoiture(hachage(i, 5), { nuit }), b = stationBar(hachage(i, 9), nuit);
    assert.ok(enAntenne(v) && enAntenne(b));
    assert.equal(v, stationVoiture(hachage(i, 5), { nuit }));
  }
  assert.equal(STATIONS[stationVoiture(3, { montagne: true }) - 1].id, 'montblanc');
});

test('le serveur accepte les codes de toutes les stations', () => {
  const ws = fs.readFileSync(new URL('../server/src/ws.js', import.meta.url), 'utf8');
  const max = +ws.match(/me\.mus = Math\.min\((\d+)/)[1];
  assert.equal(max, MUS_RADIO + STATIONS.length);
});
