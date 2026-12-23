import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { enveloppe } from '../client/public/gnm/portrait.js';

test('GNM v4 : cinq poses et indices valides', () => {
  const b = gunzipSync(readFileSync(new URL('../client/public/gnm/tete.bin.gzdata', import.meta.url)));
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
