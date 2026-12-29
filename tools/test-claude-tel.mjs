// Claude dans le téléphone — node --test tools/test-claude-tel.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { GESTES, consigneGestes, lieuxProches, lireGeste, lireLieux, ordre } = await import('../shared/claude-tel.js');
const P = [{ id: 'b', nom: 'Basilique de Fourvière', x: 0, z: 0 }, { id: 'p', nom: 'Place Bellecour', x: 1000, z: 0 }, { id: 'g', nom: 'Bouchon des Gones', x: 300, z: 0 }, { id: 'r', nom: 'Grande Roue', x: 990, z: 10 }, { id: 's', nom: 'Labo secret', x: 5, z: 5, secret: true }];
test('ce qu’on lui demande de faire', () => {
  for (const [t, a] of [['Emmène-moi à la basilique', 'gps'], ['tu peux me guider jusqu’à Bellecour ?', 'gps'], ['lance le GPS vers Fourvière', 'gps'], ['take me to Bellecour', 'gps'],
    ['appelle mon crew', 'crew'], ['Tu peux appeler mes potes ?', 'crew'], ['call my friends', 'crew'], ['coupe le GPS', 'arret'], ['arrête le guidage s’il te plaît', 'arret'],
    ['ouvre la banque', 'banque'], ['je voudrais faire une patrouille', 'banque'], ['prends une photo', 'photo'], ['montre-moi les activités', 'activites'], ['montre les classements', 'classements'], ['je veux sauter en parachute sur la ville', 'tomber'], ['je veux choisir un quartier', 'quartiers']]) assert.equal(ordre(t, P)?.a, a, t);
  assert.equal(ordre('Emmène-moi à la basilique', P).lieu.id, 'b');
  const Q = [...P, { id: 'bassins', nom: 'Bassins de Bellecour', x: 1, z: 1 }, { id: 'roi', nom: 'Statue de Louis XIV', x: 2, z: 2 }]; assert.equal(ordre('emmène-moi à Bellecour', Q).lieu.id, 'roi'); assert.equal(ordre('emmène-moi aux bassins de Bellecour', Q).lieu.id, 'bassins');
});
test('le GPS ne part sans demander que sur un ordre clair', () => {
  const C = [...P, { id: 'cr', nom: 'Place de la Croix-Rousse', x: 0, z: -2000 }];
  for (const t of ['où est le bouchon des gones', 'où est la place de la Croix-Rousse ?', 'je veux aller faire une course de vélo à la Croix-Rousse', 'trouve-moi une course à la Croix-Rousse', 'c’est loin, aller à la Croix-Rousse ?', 'comment aller à la basilique en vélo ?']) assert.equal(ordre(t, C), null, t);
  for (const t of ['emmène-moi à la Croix-Rousse', 'GPS place de la Croix-Rousse', 'je voudrais aller à la Croix-Rousse s’il te plaît', 'tu peux m’emmener à la basilique de Fourvière ?']) assert.equal(ordre(t, C)?.a, 'gps', t);
  assert.equal(ordre('où est le bouchon des gones', P, null, true).lieu.id, 'g'); // (sans modèle de langue)
  const g = { a: 'gps', lieu: C[4] }; for (const t of ['merci', 'super merci', 'parfait']) assert.equal(ordre(t, C, g), null, t); assert.equal(ordre('super, vas-y', C, g), g);
  const L = lieuxProches(C, 0, 0); assert.deepEqual(lireGeste('Je te propose d’ouvrir la liste des activités pour lancer la course de vélo. {{gps:Place de la Croix-Rousse}}', L).geste, { a: 'activites' }); assert.equal(lireGeste('Dans la liste, il y a la Croix-Rousse. {{gps:Place de la Croix-Rousse}}', L).geste.a, 'gps');
});
test('ce qui reste une conversation', () => {
  for (const t of ['elle est belle la basilique', 'raconte-moi Bellecour', 'combien j’ai d’argent ?', 'je fais quoi là ?', 'comment on gagne des patrouilles', 'c’est quoi un quartier', 'n’appelle pas mon crew', 'où est le labo secret ?', 'oui', 'j’ai faim', 'qui a construit la basilique', 'ne m’emmène pas à Bellecour', '']) assert.equal(ordre(t, P), null, t);
});
test('« oui » vaut pour le geste proposé, et pour lui seul', () => {
  const g = { a: 'crew' }; for (const t of ['oui', 'Vas-y !', 'ok go', 'ouais carrément', 'oui s’il te plaît', 'yes please']) assert.equal(ordre(t, P, g), g, t);
  assert.equal(ordre('non merci', P, g), null); assert.equal(ordre('oui mais c’est loin ?', P, g), null); assert.equal(ordre('emmène-moi à Bellecour', P, g).a, 'gps');
});
test('les lieux envoyés : proches d’abord, jamais un secret', () => {
  const L = lieuxProches(P, 0, 0); assert.deepEqual(L.map((l) => l.nom), ['Basilique de Fourvière', 'Bouchon des Gones', 'Grande Roue', 'Place Bellecour']); assert.equal(L[1].m, 300);
  assert.deepEqual(lireLieux([{ nom: 'A {{crew}} b', m: 12 }, { nom: '', m: 1 }, { nom: 'x', m: -3 }, null, { nom: 'y'.repeat(200), m: 5 }]).map((l) => l.nom.length), [8, 60]); assert.deepEqual(lireLieux('non'), []);
});
test('le geste proposé par le modèle', () => {
  const L = lieuxProches(P, 0, 0);
  assert.deepEqual(lireGeste('Le bouchon est tout près, je t’y emmène ? {{gps:Bouchon des Gones}}', L), { texte: 'Le bouchon est tout près, je t’y emmène ?', geste: { a: 'gps', nom: 'Bouchon des Gones' } });
  assert.equal(lireGeste('Viens {{gps:la Basilique de Fourvière}}', L).geste.nom, 'Basilique de Fourvière');
  assert.deepEqual(lireGeste('On les appelle ? {{ crew }}', L).geste, { a: 'crew' });
  assert.equal(lireGeste('Viens {{gps:Tour Eiffel}}', L).geste, null); assert.equal(lireGeste('Viens {{gps:Labo secret}}', L).geste, null); assert.equal(lireGeste('Oh {{constructor}}', L).geste, null);
  assert.equal(lireGeste('Coupé {{gps:Bou', L).texte, 'Coupé'); assert.equal(lireGeste('Un {{crew}} deux {{banque}}.', L).texte, 'Un deux.');
});
test('la consigne cite chaque geste, et chaque geste a son action dans le téléphone', () => {
  const c = consigneGestes(lieuxProches(P, 0, 0)), tel = fs.readFileSync(new URL('../client/src/ui/telephone.js', import.meta.url), 'utf8');
  for (const k of Object.keys(GESTES)) { assert.ok(c.includes(`{{${k}}}`)); if (k !== 'arret') assert.match(tel, new RegExp(`\\b${k}: `), k); }
  assert.ok(c.includes('Place Bellecour (1,0 km)') && !c.includes('Labo secret'));
});
test('ses phrases ont leur voix, à jour, et son timbre existe des deux côtés', async () => {
  const { TEXTES, PHRASES } = await import('../shared/claude-textes.js'), { createHash } = await import('node:crypto'), { VOIX_POCKET } = await import('../server/src/pocket.js'), { VOICES } = await import('../server/src/tts.js'), { EMPREINTES } = await import('../server/src/timbres.js');
  const d = new URL('../client/public/voix/claude/', import.meta.url), index = JSON.parse(fs.readFileSync(new URL('index.json', d)));
  for (const [id, [, t]] of Object.entries(TEXTES)) { assert.equal(index[id]?.h, createHash('sha1').update(t).digest('hex').slice(0, 12), `voix à régénérer : ${id}`); assert.ok(fs.statSync(new URL(`${id}.mp3`, d)).size > 4000, id); }
  for (const v of Object.values(PHRASES).flat()) assert.ok(v[0] && v[1]); assert.ok(VOIX_POCKET.claude && VOICES.claude && EMPREINTES.claude);
});
