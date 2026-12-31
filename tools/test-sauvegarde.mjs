import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { duJoueur, propre, reunir, regleDe } from '../shared/sauvegarde.js';

const J = (o) => JSON.stringify(o), un = (k, a, b) => { const r = reunir({ [k]: { s: a, t: 1 } }, { [k]: { s: b, t: 2 } })[k].s, i = reunir({ [k]: { s: b, t: 2 } }, { [k]: { s: a, t: 1 } })[k].s; try { assert.deepEqual(new Set(JSON.parse(r)), new Set(JSON.parse(i))); } catch { assert.equal(r, i); } return r; };

test('rien ne se perd : tenues, éliminations, records', () => {
  assert.deepEqual(JSON.parse(un('lyon_tenues', J(['soldat', 'poilu']), J(['soldat', 'garde_royal']))).sort(), ['garde_royal', 'poilu', 'soldat']);
  assert.deepEqual(JSON.parse(reunir({ lyon_wk: { s: J({ ak: 12, m4: 3 }), t: 9 } }, { lyon_wk: { s: J({ ak: 5, epee: 2 }), t: 1 } }).lyon_wk.s), { ak: 12, m4: 3, epee: 2 });
  assert.equal(JSON.parse(un('lyon_vtt_sarra_v2', J({ ms: 61000, inter: [1] }), J({ ms: 58000, inter: [2] }))).ms, 58000);
  assert.equal(un('lyon_route_alpes', 'null', J({ best: 5 })), J({ best: 5 }));
  assert.equal(un('lyon_drift_best', '900', '1200'), '1200');
  assert.equal(JSON.parse(un('lyon_fort', J({ acte: 0, etape: 5 }), J({ acte: 1, etape: 1 }))).acte, 1);
  assert.equal(un('lyon_hill_v1_choulans_drift', '10', '20'), '20'); assert.equal(JSON.parse(un('lyon_hill_v1_choulans', J({ ms: 9, splits: [] }), J({ ms: 7, splits: [] }))).ms, 7);
});
test('un choix : le dernier fait gagne ; un compteur du jour : le même jour se réunit', () => {
  assert.equal(un('lyon_tenue', J('poilu'), J('soldat')), J('soldat'));
  assert.deepEqual(JSON.parse(un('lyon_contrats', J({ day: 5, p: [3, 0, 1] }), J({ day: 5, p: [1, 2, 1] }))).p, [3, 2, 1]);
  assert.equal(JSON.parse(un('lyon_contrats', J({ day: 5, p: [9, 9, 9] }), J({ day: 6, p: [0, 1, 0] }))).day, 6);
});
test('un sac abîmé ou malveillant ne casse rien', () => {
  const p = propre({ lyon_wk: { s: 'x'.repeat(20000), t: 1 }, inconnu: { s: '1', t: 1 }, vibevps_auth: { s: 'jeton', t: 1 }, lyon_tenue: { s: '"poilu"', t: 9e15 }, lyon_gold: 5 }, 1000);
  assert.deepEqual(p, { lyon_tenue: { s: '"poilu"', t: 1000 } });
  assert.equal(un('lyon_wk', '{"__proto__":{"a":1},"ak":1}', 'pas du json'), '{"ak":1}'); assert.equal({}.a, undefined);
  assert.equal(un('lyon_tenues', 'null', '["poilu"]'), '["poilu"]');
});
test('réunir deux fois ne change plus rien', () => {
  const A = { lyon_peche: { s: J({ n: 3, esp: { silure: { n: 1, cm: 150, g: 20000 } } }), t: 1 } }, B = { lyon_peche: { s: J({ n: 2, esp: { brochet: { n: 2, cm: 60, g: 900 } } }), t: 2 } };
  const C = reunir(A, B); assert.deepEqual(reunir(C, B), C); assert.deepEqual(reunir(C, A), C); assert.equal(JSON.parse(C.lyon_peche.s).esp.silure.cm, 150);
});
test('toute clé gardée par le jeu est classée : au joueur, ou à l’appareil', () => {
  // à l'appareil (réglages, mémoire de session, bancs) : une NOUVELLE clé doit être rangée ici ou dans REGLES
  const APPAREIL = new Set(`lyon_quality lyon_quality_manual lyon_pistil_vu lyon_souris lyon_tel_silence lyon_carte_taille lyon_telecharge lyon_definition lyon_fov lyon_fov_bord lyon_keys lyon_pad lyon_touch_layout lyon_lang lyon_bob lyon_gore lyon_clips lyon_race_clips lyon_ambiance lyon_radios_rue
    lyon_talk_voice lyon_talk_compact lyon_age16 lyon_perfs lyon_chrono lyon_diag lyon_boite lyon_boite_vie lyon_carte_taille lyon_avis_voix lyon_vu_course lyon_depart lyon_vu_chamonix lyon_voyage lyon_autoroute lyon_a40_photos lyon_raccord_alpes lyon_goldkar lyon_deux_roues
    lyon_alpes lyon_engin lyon_dit_ lyon_dit_missiles lyon_cadre_maj lyon_airs lyon_train lyon_sauve_de lyon_sauve_t vibevps_auth lyon_vtt_ lyon_hill_v1_ vibevps_gps_v1`.split(/\s+/));
  const vus = new Set(), voir = (d) => { for (const f of readdirSync(d)) { const p = `${d}/${f}`; if (statSync(p).isDirectory()) voir(p); else if (f.endsWith('.js')) for (const m of readFileSync(p, 'utf8').matchAll(/['"`]((?:lyon|vibevps)_[a-z0-9_]+)/g)) vus.add(m[1]); } };
  voir(new URL('../client/src', import.meta.url).pathname);
  assert.deepEqual([...vus].filter((k) => !APPAREIL.has(k) && !regleDe(k)), []); assert.ok(!duJoueur('vibevps_auth'));
});
test('la forêt : la quête la plus avancée gagne, mais une quête refaite l’emporte sur l’ancienne', () => {
  const R = (a, b) => un('lyon_foret', a, b), fini = JSON.stringify({ e: 13, libre: 1, n: 1, r: 0 }), debut = JSON.stringify({ e: 3, n: 0, r: 0 }), refaite = JSON.stringify({ e: 0, n: 1, r: 1 });
  assert.equal(R(debut, fini), fini); assert.equal(R(fini, debut), fini); assert.equal(R(fini, refaite), refaite); assert.equal(R(refaite, fini), refaite);
});
