// node --test tools/test-postures.mjs — posture de ski en chaise, sellette de parapente, fixations dans la pente
import test from 'node:test';
import assert from 'node:assert/strict';
import { chaise, cheville, sellette, JAMBE } from '../client/src/world/postures.js';

const HANCHE = 0.94;
const portee = (o, p) => Math.hypot(p[0] * 0.5, HANCHE - o.bas - p[1], p[2] - o.recul);

test('en chaise : les deux pieds à plat, côte à côte, à portée de jambe et genoux toujours pliés', () => {
  const pieds = { l: cheville(-0.12, 0.12, 0.12), r: cheville(0.12, 0.12, 0.12) };
  assert.equal(pieds.l[1], pieds.r[1]); assert.equal(pieds.l[2], pieds.r[2]); // (plus de genou à terre : un pied n'est jamais derrière l'autre)
  let avant = 9;
  for (const k of [0, 0.3, 0.6, 1]) {
    const o = chaise(k, pieds), d = portee(o, o.pieds.r);
    assert.ok(d < JAMBE * 0.97, `k ${k} : jambe pliée (${d.toFixed(2)})`); assert.ok(d < avant, 'plus on cherche la vitesse, plus on descend'); avant = d;
    assert.ok(HANCHE - o.bas > 0.5, 'le bassin reste au-dessus des genoux'); assert.ok(o.genou[2] < 0, 'les genoux partent devant');
  }
});

test('les chevilles suivent les skis dans la pente et le biais de la planche', () => {
  const p = cheville(0, 0, -1, 0, -0.5, 0); assert.ok(p[1] < -0.4 && p[2] < -0.8); // piqué du nez : l'avant descend
  const q = cheville(0, 0.12, 0.26, Math.PI / 2); assert.ok(Math.abs(Math.abs(q[0]) - 0.26) < 1e-9 && Math.abs(q[2]) < 1e-9); // corps de travers : les pieds sont écartés sur le côté
});

test('sellette : assis, pieds devant et sous le bassin, en vol (pas d’ombre de contact)', () => {
  for (const t of [0, 3, 11]) { const o = sellette(t, 0.4); assert.ok(o.vol); for (const c of ['l', 'r']) { assert.ok(o.pieds[c][2] < -0.4); assert.ok(o.pieds[c][1] > 0.4 && o.pieds[c][1] < HANCHE - o.bas); assert.ok(portee(o, o.pieds[c]) < JAMBE); } }
});
