// node --test tools/test-micro.mjs — ce que le micro a entendu (shared/micro.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { recoller, corriger, choisir, finie, phraseMicro } from '../shared/micro.js';
import { PHRASES } from '../shared/passants-textes.js';
import { BONJOURS } from '../shared/pnj-textes.js';

test('les morceaux d’Android (toute la phrase à chaque fois) ne se répètent plus', () => {
  assert.equal(recoller(['bonjour', 'bonjour comment', 'bonjour comment ça va']), 'bonjour comment ça va');
  assert.equal(recoller(['tu connais la Croix-Rousse', 'tu connais la Croix-Rousse']), 'tu connais la Croix-Rousse');
  assert.equal(recoller(['je voudrais aller', ' à Bellecour']), 'je voudrais aller à Bellecour'); // espace perdu
  assert.equal(recoller(['tu connais la', 'connais la Croix-Rousse']), 'tu connais la Croix-Rousse');
  assert.equal(recoller(['', ' ', null]), '');
});
test('les noms d’ici, à l’oreille', () => {
  for (const [a, b] of [
    ['on monte à four vierge à pied ?', 'on monte à Fourvière à pied ?'], ['je cherche la place belle cour', 'je cherche la place Bellecour'],
    ['je prends le train à père hache', 'je prends le train à Perrache'], ['salut mon gonne', 'salut mon gone'], ['tu connais les canus', 'tu connais les canuts'],
    ['un tablier de sapeur s’il te plaît', 'un tablier de sapeur s’il te plaît'], ['un verre de beau jolais', 'un verre de Beaujolais'], ['tu sers des kenelles ?', 'tu sers des quenelles ?'],
  ]) assert.equal(corriger(a), b);
  assert.equal(corriger('salut gaspare', ['Gaspard']), 'salut Gaspard');
});
test('ce qui est juste n’est jamais abîmé', () => {
  const justes = [...Object.values(PHRASES).flat().map((l) => l[1]), ...Object.values(BONJOURS).flat().map((l) => l[0]),
    'la fourrière a pris ma voiture', 'il est tard, je rentre', 'tu fais quoi ce soir', 'quelle heure il est', 'mon portable est cassé', 'c’est la zone ici', 'la sonnerie est forte', 'je suis content de te voir'];
  for (const t of justes) assert.equal(corriger(t, ['Dédé', 'Fanchon', 'Lucie', 'Marcel']), t.replace(/\s+/g, ' ').trim());
});
test('parmi plusieurs écoutes, celle qui parle de Lyon ; les autres sont gardées', () => {
  const r = choisir([{ t: 'elle est où la part de Dieu', c: 0.82 }, { t: 'elle est où la Part-Dieu', c: 0.7 }, { t: 'elle est où la part de deux', c: 0 }]);
  assert.equal(r.texte, 'elle est où la Part-Dieu'); assert.equal(r.autres.length, 2);
  assert.equal(choisir([{ t: 'il fait beau', c: 0.9 }, { t: 'il fait beau temps', c: 0.5 }]).texte, 'il fait beau');
  assert.deepEqual(choisir([]), { texte: '', autres: [] });
});
test('une phrase laissée en suspens n’est pas envoyée', () => {
  for (const t of ['je voudrais aller à', 'est-ce que', 'tu peux m’aider à trouver le', 'euh', 'c’est', 'parce que', '']) assert.equal(finie(t), false, t);
  for (const t of ['salut', 'je voudrais aller à Bellecour', 'quelle heure il est ?', 'merci beaucoup', 'non']) assert.equal(finie(t), true, t);
});
test('les autres écoutes partent avec la phrase', () => {
  assert.equal(phraseMicro('salut'), 'salut');
  assert.match(phraseMicro('salut', ['chalut']), /« chalut »/);
});
