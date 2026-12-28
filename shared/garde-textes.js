// LA GARDE ROYALE DE BELLECOUR (28/12/2026, demande de Polo : « mettre des trucs avec un peu d'humour,
// mais quand même régicide quoi ») : tirer sur la statue de Louis XIV est un crime de lèse-majesté…
// sur du bronze. Seule source des répliques, affichées (français, anglais) et dites (français) :
// action voix.yml (lot « garde ») → branche `voix-garde` → client/public/voix/garde/, sans les `ref_*`.
// Deux hommes : le sergent La Tulipe (S), qui y croit très fort ; le garde La Violette (V), qui fait
// ce qu'il peut. Changer un texte = refaire sa voix (tools/test-garde.mjs compare).
import { prononcer } from './prononciation.js';

// moment → [qui, français, anglais, mine]
export const GARDE = {
  repos: [ // en faction au pied du Roi, quand on s'approche
    ['S', 'Circulez, gone. Le Roi, on le regarde, on ne le touche pas.', 'Move along, gone. The King is for looking, not touching.', 'fierte'],
    ['V', 'Psst ! Vous n’auriez pas une praline ? Moi, j’ai pas le droit de bouger.', 'Psst! You wouldn’t have a praline? I’m not allowed to move.', 'malice'],
    ['V', 'Sergent, j’ai une crampe. Depuis dix-huit cent vingt-cinq.', 'Sergeant, I’ve got a cramp. Since eighteen twenty-five.', 'tristesse'],
    ['S', 'Ni selle, ni étriers : à la romaine ! Et il n’est jamais tombé, lui.', 'No saddle, no stirrups: Roman style! And he has never once fallen off.', 'fierte'],
    ['S', 'Garde-à-vous, La Violette ! On nous prend en photo.', 'Attention, La Violette! Someone’s taking our picture.', 'neutre'],
  ],
  alerte: [ // le coup de trop vient de partir
    ['S', 'Régicide ! On a tiré sur le Roi ! Enfin, sur sa statue. Mais c’est l’intention qui compte !', 'Regicide! Someone shot the King! Well, his statue. But it’s the thought that counts!', 'colere'],
    ['S', 'Crime de lèse-majesté sur bronze d’art ! À la garde !', 'High treason against a work of bronze! Guards!', 'colere'],
    ['V', 'Sergent ! Il a touché le cheval ! Le cheval, sergent !', 'Sergeant! He hit the horse! The horse, Sergeant!', 'surprise'],
  ],
  vive: [
    ['S', 'Vive le Roi !', 'Long live the King!', 'fierte'],
    ['V', 'Vive le Roi !', 'Long live the King!', 'joie'],
  ],
  course: [ // à tes trousses
    ['S', 'Halte ! Au nom de Louis le quatorzième !', 'Halt! In the name of Louis the Fourteenth!', 'colere'],
    ['S', 'L’État, c’est lui ! Et toi, t’es cuit !', 'The State is him! And you are toast!', 'colere'],
    ['V', 'Reviens ! C’est juste pour te passer au fil de l’épée !', 'Come back! We only want to run you through!', 'malice'],
    ['V', 'Attends-moi ! Les souliers à boucle, ça glisse !', 'Wait for me! Buckled shoes are slippery!', 'surprise'],
    ['S', 'Deux siècles qu’on l’astique, et toi tu tires dedans !', 'Two centuries we’ve been polishing him, and you go and shoot him!', 'colere'],
    ['V', 'Moi je dis rien, sergent, mais c’est du bronze.', 'I’m not saying anything, Sergeant, but it is bronze.', 'neutre'],
    ['S', 'Cours, régicide ! Versailles est prévenu !', 'Run, regicide! Versailles has been told!', 'colere'],
    ['V', 'Il court vite, sergent. On peut pas prendre le métro ?', 'He’s fast, Sergeant. Can’t we take the metro?', 'tristesse'],
  ],
  touche: [ // l'épée a porté
    ['S', 'Et voilà un coup de soleil ! De la part du Roi !', 'There’s a sunburn for you! From the Sun King!', 'malice'],
    ['V', 'Touché ! Oh, pardon. Non, pas pardon.', 'Got you! Oh, sorry. No, not sorry.', 'surprise'],
    ['S', 'Prends ça, gredin !', 'Take that, scoundrel!', 'colere'],
  ],
  blesse: [ // on leur tire dessus
    ['V', 'Aïe ! Mon beau tricorne !', 'Ouch! My lovely tricorne!', 'surprise'],
    ['S', 'La garde, maintenant ! De mieux en mieux !', 'Now the guard! Better and better!', 'colere'],
    ['V', 'Ouille ! C’est pas prévu dans la solde, ça !', 'Ow! My pay doesn’t cover that!', 'tristesse'],
  ],
  tombe: [
    ['S', 'Je tombe pour une statue. Ma mère m’avait prévenu.', 'I fall for a statue. My mother warned me.', 'tristesse'],
    ['V', 'Dites au Roi que j’avais fini mon service.', 'Tell the King my shift was over.', 'tristesse'],
  ],
  seme: [ // tu t'es échappé
    ['S', 'Il a filé. On dira au Roi qu’il s’est excusé.', 'He got away. We’ll tell the King he apologised.', 'neutre'],
    ['V', 'Ouf ! Bon, sergent, on va au bouchon ?', 'Phew! So, Sergeant, shall we go to the bouchon?', 'joie'],
  ],
  vengee: [ // tu y es resté
    ['S', 'Justice est faite ! Le Roi peut remonter à cheval. Ah non : il y est déjà.', 'Justice is done! The King may ride again. Oh wait: he already is.', 'fierte'],
    ['V', 'C’est fini ? Et qui est-ce qui nettoie ?', 'Is it over? And who’s cleaning up?', 'malice'],
  ],
};
export const TEXTES = Object.fromEntries(Object.entries(GARDE).flatMap(([k, v]) => v.map(([qui, fr], i) => [`${k}_${i}`, [qui, prononcer(fr)]])));
export const VOIX = {
  S: { nom: 'le sergent La Tulipe', f0: [85, 170], instruct: 'Voix d’homme français de cinquante ans, sergent de la garde royale, grave, puissante et théâtrale, roulante et pompeuse, articulation d’acteur de cape et d’épée, indigné avec délectation, débit énergique, accent français naturel.', ref: 'Garde-à-vous ! Au nom du Roi, que personne ne bouge ! Et toi, là-bas, retire ton chapeau quand je te parle.' },
  V: { nom: 'le garde La Violette', f0: [120, 230], instruct: 'Voix de jeune homme français de vingt-cinq ans, garde maladroit et essoufflé, timbre clair, un peu haut perché, ton plaintif et naïf de comédie, sincère et attachant, débit vif, accent français naturel.', ref: 'Oui, sergent ! Tout de suite, sergent ! C’est que mes souliers me font mal, et puis il fait froid, sur cette place.' },
};
