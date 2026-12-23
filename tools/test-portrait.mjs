import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { enveloppe, lisser, retardAudio } from '../client/src/gnm/portrait.js';

test('GNM v4 : cinq poses et indices valides', () => {
  const b = gunzipSync(readFileSync(new URL('../client/public/gnm/tete-v4.bin.gzdata', import.meta.url)));
  const n = b.readUInt32LE(4), indices = b.readUInt32LE(8);
  assert.equal(b.readUInt32LE(0), 4);
  assert.ok(n > 0 && indices > 0 && indices % 3 === 0);
  assert.equal(b.length, 12 + 22*n + 2*indices);
  for (let i=0; i<5; i++) {
    const debut = 12+(7+3*i)*n;
    assert.ok(b.subarray(debut, debut+3*n).some(v => v !== 0));
  }
  for (let i=12+22*n; i<b.length; i+=2) assert.ok(b.readUInt16LE(i)<n);
});

test('la mâchoire suit le signal et se ferme après le dernier échantillon', () => {
  const signal = new Float32Array(100);
  signal.fill(1,25,50);
  let t=0;
  const niveau=enveloppe({sampleRate:1000, getChannelData:()=>signal},()=>t);
  assert.equal(niveau(),0);
  t=.025;
  assert.equal(niveau(),.85);
  t=.1;
  assert.equal(niveau(),0);
});

test('la bouche suit pareil une voix basse et une voix forte', () => {
  const voix = (gain) => Float32Array.from({ length: 1000 }, (_, i) => gain * Math.sin(i) * (i % 200 < 120 ? (i % 400 < 200 ? 1 : .5) : 0));
  const suite = (gain) => {
    let t = 0;
    const f = enveloppe({ sampleRate: 1000, getChannelData: () => voix(gain) }, () => t);
    return Array.from({ length: 40 }, (_, i) => { t = i * .025; return f(); });
  };
  const basse = suite(.05), forte = suite(.9);
  basse.forEach((v, i) => assert.ok(Math.abs(v - forte[i]) < 1e-3));
  assert.ok(Math.max(...basse) > .7 && Math.min(...basse) === 0);
  // une syllabe moins forte ouvre moins la bouche
  assert.ok(basse[10] < basse[2] * .7);
});

test('avant le départ du son (retard de la sortie audio) la bouche reste fermée', () => {
  const f = enveloppe({ sampleRate: 1000, getChannelData: () => new Float32Array(500).fill(1) }, () => -.1);
  assert.equal(f(), 0);
  assert.equal(retardAudio({ outputLatency: .18 }), .18);
  assert.equal(retardAudio({ baseLatency: .01 }), .01);
  assert.equal(retardAudio({}), 0);
});

test('le mouvement ne dépend pas de la cadence d’affichage', () => {
  let a = 0, b = 0;
  for (let i = 0; i < 20; i++) a = lisser(a, 1, .01, .06);
  for (let i = 0; i < 4; i++) b = lisser(b, 1, .05, .06);
  assert.ok(Math.abs(a - b) < 1e-9);
});
