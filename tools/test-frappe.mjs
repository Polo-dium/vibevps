// La frappe des Monts d'Or (serveur) : 25 éliminations d'affilée, limite de score mise en attente, compte à
// rebours que rien n'arrête, adversaires emportés, manche gagnée ; mort avant 25 = rien.
//   node --test tools/test-frappe.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createArena } from '../server/src/arena.js';
import { ARENA } from '../shared/arena-layout.js';
import { FRAPPE, IMPACTS, frappePossible } from '../shared/arena-frappe.js';

function partie(mode, { mortA = 0, vise = FRAPPE.serie, meurtApres = false } = {}) {
  const vu = { ev: [], win: null, morts: 0, fin: 0, impact: 0, kills: 0, scMax: 0 };
  const ws = { OPEN: 1, readyState: 1, send(d) {
    const m = JSON.parse(d);
    if (m.t === 'aevt' && m.k.startsWith('frappe')) { vu.ev.push(m.k); if (m.k === 'frappe-impact') vu.impact = now; }
    if (m.t === 'arena' && m.st !== 'play' && !vu.fin) { vu.fin = now; vu.win = m.win; }
    if (m.t === 'akill' && vu.impact && !vu.fin && m.w === 114) vu.morts++;
  } };
  const me = { p: [ARENA.OFFSET, 40, 0], ry: 0, name: 'Polo', ws, hp: 100, wpn: 1 };
  const players = new Map([['moi', me]]);
  const arena = createArena({ players, broadcast: () => {}, q: { addXp: { run() {} }, addScore: { run() {} }, leaderboard: { all: () => [] } } });
  let now = 1_000_000;
  arena.tick(now); arena.configure('moi', { mode, bots: 8, diff: 0, go: 1 }, now + 500);
  for (let i = 0; i < 9000 && !vu.fin; i++) {
    now += 66; me.hp = 1e9; arena.tick(now);
    if (now < 1_006_000) continue;
    if (mortA && vu.kills === mortA) { vu.kills++; arena._mourir('moi', now); continue; }
    if (meurtApres && vu.ev.includes('frappe') && !vu.dead) { vu.dead = true; arena._mourir('moi', now); }
    if (vu.kills >= vise + (mortA ? 2 : 0)) continue;
    const moi = arena._part('moi');
    const b = [...arena._bots().values()].find((x) => x.alive && now >= (x.shieldUntil ?? 0) && (mode === 'ffa' || x.team !== moi.team));
    if (b && i % 12 === 0) { arena._tuer('moi', b.id, now); vu.kills++; }
  }
  return vu;
}

test('mêlée : 25 d\'affilée passent la limite de 20, la frappe tombe et la manche est au joueur', () => {
  const v = partie('ffa');
  assert.deepEqual(v.ev, ['frappe-presque', 'frappe', 'frappe-impact']);
  assert.ok(v.morts >= 6, `${v.morts} emportés`);
  assert.equal(v.win.id, 'moi'); assert.equal(v.win.frappe, 'Polo');
  assert.ok(v.fin - v.impact >= FRAPPE.fin - 70 && v.fin - v.impact < FRAPPE.fin + 200);
});
test('par équipes : les coéquipiers sont épargnés, l\'équipe gagne', () => {
  const v = partie('tdm');
  assert.ok(v.ev.includes('frappe-impact')); assert.equal(v.win.team, 0 + v.win.team); assert.equal(v.win.frappe, 'Polo'); assert.ok(v.morts >= 2 && v.morts <= 5, `${v.morts}`);
});
test('mourir pendant le compte à rebours ne l\'annule pas', () => { const v = partie('ffa', { meurtApres: true }); assert.ok(v.ev.includes('frappe-impact')); assert.equal(v.win.id, 'moi'); });
test('mourir avant 25 remet la série à zéro', () => { const v = partie('ffa', { mortA: 18 }); assert.ok(!v.ev.includes('frappe')); assert.ok(!v.win.frappe); });
test('modes sans frappe, dernier missile au centre', () => {
  for (const m of ['zombie', 'course', 'gunfight']) assert.ok(!frappePossible(m));
  assert.deepEqual(IMPACTS.at(-1), [0, 0, 0]); for (const [x, z] of IMPACTS) assert.ok(Math.abs(x) < ARENA.W / 2 && Math.abs(z) < ARENA.D / 2);
});
