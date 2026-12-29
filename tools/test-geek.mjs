// Jean-Mi (shared/aide-jeu.js, geek-textes.js) : questions reconnues, fiches exactes, voix à jour.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { createHash } from 'node:crypto';
import { SUJETS, ORDRE, PROPOSES, sujet, fiche, ficheComplete, lieuCite } from '../shared/aide-jeu.js';
import { REPLIQUES, TEXTES } from '../shared/geek-textes.js'; import { EMOTIONS } from '../shared/emotions.js';
const lire = (f) => fs.readFileSync(new URL(`../client/src/${f}`, import.meta.url), 'utf8');

test('les questions courantes, en français et en anglais', () => {
  const Q = {
    commandes: ['Comment on saute ?', 'c’est quoi les touches', 'comment jouer ?', 'how do I crouch?', 'j’ai une manette'],
    fluidite: ['ça rame grave', 'le jeu est lent', 'J’ai un problème de lag', 'my game is choppy', 'comment changer la qualité ?'],
    carte: ['je suis perdu', 'Où est la basilique ?', 'how do I open the map', 'comment aller à Fourvière'],
    boutiques: ['où acheter des vêtements ?', 'il y a des magasins ?', 'c’est gratuit ?', 'where can I buy a guitar'],
    quartiers: ['comment on rejoint un crew', 'how do I join a team?'], courses: ['je veux faire une course', 'où sont les races'],
    bug: ['j’ai trouvé un bug', 'j’ai une idée pour le jeu', 'ça marche pas', 'j’ai un problème'], compte: ['comment garder ma progression', 'I lost my account', 'je change de téléphone, sur un autre téléphone ça marche ?'],
    jeu: ['Tu sais que c’est un jeu ?', 'es-tu une IA ?', 'are you real?', 'on est dans un jeu là'], ecran: ['tu joues à quoi ?'], toi: ['t’es qui toi ?', 'who are you?'],
    bloque: ['je suis bloqué dans un mur'], signaler: ['un joueur m’insulte', 'il y a un tricheur'], zombies: ['pourquoi il y a des zombies'], quoifaire: ['je fais quoi maintenant ?', 'I’m bored'],
    jetpack: ['comment voler ?', 'where is the jetpack'], voiture: ['comment conduire une voiture'], amis: ['comment inviter un ami ?'], musique: ['comment couper la musique'], images: ['comment prendre une photo'],
    voyage: ['comment aller à Chamonix'], tag: ['comment taguer un mur'], arene: ['je veux me battre'], merci: ['ok merci'], adieu: ['au revoir'],
  };
  for (const [id, l] of Object.entries(Q)) for (const q of l) assert.equal(sujet(q), id, q);
  for (const q of ['Quel temps fait-il ?', 'raconte-moi une blague', '', 'le ciel est bleu']) assert.equal(sujet(q), null, q);
});
test('chaque sujet a ses répliques, dans les deux langues, et une fiche par appareil', () => {
  assert.deepEqual([...ORDRE].sort(), Object.keys(SUJETS).sort());
  for (const id of ORDRE) assert.ok(REPLIQUES[id]?.length, id);
  for (const l of Object.values(REPLIQUES)) for (const [fr, en, mine] of l) { assert.ok(fr && en && EMOTIONS.includes(mine), fr); assert.ok(fr.length < 190, `trop long : ${fr}`); assert.doesNotMatch(fr, /☰|→|touche [A-Z]\b/); }
  for (const id of PROPOSES) assert.ok(SUJETS[id].bouton?.length === 2 && SUJETS[id].aide, id);
  for (const id of ORDRE) for (const appareil of ['tactile', 'clavier', 'manette']) for (const en of [false, true]) { const f = fiche(id, { appareil, en }); if (SUJETS[id].aide) assert.ok(f && !/[{}]|undefined/.test(f), `${id} ${appareil}`); }
  assert.equal(fiche('fluidite', { touche: () => '%' }).split('%').length, 3); assert.ok(ficheComplete('tactile').length < 6000);
});
test('les menus et boutons cités existent dans le jeu', () => {
  const T = lire('ui/touch.js'), B = lire('ui/bindings.js'), M = lire('ui/map.js'), tout = T + B + M + lire('world/departs.js') + lire('world/quartiersWar.js');
  for (const m of ['Voyage instantané', 'Bellecour', 'Signaler', 'Idées et bugs', 'Qualité d’image', 'Fluidité', 'Mon compte', 'Guerre des quartiers', 'Créer un tag', 'Aérodrome de Bron', 'Base du Mont Thou', 'Chamonix', 'Où tomber ?', 'Carte', 'Inviter des amis', 'Chat', 'Micro de proximité', 'Photo', 'Clip vidéo', 'Caméra cinéma', 'Radio', 'Poser l’enceinte', 'Musique de la ville', 'Disposition des boutons']) {
    assert.ok(T.toLowerCase().includes(m.toLowerCase()), `menu ☰ : ${m}`); assert.ok(Object.values(SUJETS).some((s) => JSON.stringify(s.aide ?? '').toLowerCase().includes(m.toLowerCase())), `jamais cité : ${m}`);
  }
  for (const m of ['Aller à Chamonix', 'Idées et bugs', 'Mon compte', 'Fluidité', 'Musique de la ville', 'Aérodrome de Bron', 'Base du Mont Thou']) assert.ok(B.includes(m), `menu N : ${m}`);
  for (const m of ['🧭 Guider', '🏴', "titre: 'ARÈNE'", "titre: 'VTT'", "titre: 'VOITURE'", "titre: 'GRAND PRIX'", "titre: 'DÉFIS'"]) assert.ok(tout.includes(m), m);
  for (const s of Object.values(SUJETS)) for (const [, c] of JSON.stringify(s.aide ?? '').matchAll(/\{(\w+)\}/g)) assert.ok(B.includes(`'${c}'`) || c === 'KeyU' && lire('main.js').includes("'KeyU'"), c);
});
test('un lieu cité', () => {
  const P = [{ id: 'basilique', nom: 'Basilique de Fourvière' }, { id: 'arcade', nom: "Salle d'arcade" }, { id: 'a', nom: 'Place des Terreaux' }];
  assert.equal(lieuCite('où est la basilique ?', P).id, 'basilique'); assert.equal(lieuCite('emmène-moi aux Terreaux', P).id, 'a'); assert.equal(lieuCite('où est la place ?', P), null);
});
test('chaque réplique a sa voix, à jour', { skip: !fs.existsSync(new URL('../client/public/voix/geek/index.json', import.meta.url)) }, () => {
  const D = new URL('../client/public/voix/geek/', import.meta.url), I = JSON.parse(fs.readFileSync(new URL('index.json', D)));
  for (const [id, [, t]] of Object.entries(TEXTES)) { assert.equal(I[id]?.h, createHash('sha1').update(t).digest('hex').slice(0, 12), `voix à régénérer : ${id}`); assert.ok(fs.statSync(new URL(`${id}.mp3`, D)).size > 5000, id); }
});
