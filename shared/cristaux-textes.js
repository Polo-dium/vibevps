// CE QUE DIT SÉRAPHINE, cristallière à Chamonix (24/12/2026).
// Personnage inventé ; les faits, eux, sont vérifiés (sources dans docs/CRISTAUX.md).
// Une seule source : world/cristalliere.js les affiche, tools/voix/generer.py en fait
// client/public/voix/cristaux/<clé>_<rang>.mp3 (français, timbre de Josette : aucune
// nouvelle voix). Changer un texte = régénérer sa voix (tools/test-cristaux.mjs compare).
import { VOIX as PNJ } from './pnj-textes.js';
import { prononcer } from './prononciation.js';

// clé → [français, anglais, mine]
export const REPLIQUES = {
  bonjour: [
    ['Entre, entre ! Attention à la marche, et aux cailloux.', 'Come in, come in! Mind the step, and the stones.', 'joie'],
    ['Ah, te revoilà ! Fais voir tes poches. Vides ? On va arranger ça.', 'Ah, you’re back! Show me your pockets. Empty? We’ll fix that.', 'malice'],
    ['Tu tombes bien, la lumière est belle. Ça va briller, là-haut.', 'Good timing, the light is lovely. It’ll be sparkling up there.', 'joie'],
  ],
  // le mode d'emploi, une fois
  lecon: [
    ['Regarde les parois à la jumelle. Un éclat, puis plus rien, puis un éclat : c’est un four. Tu montes, tu l’ouvres, et tu me rapportes ça.', 'Watch the rock faces through the binoculars. A flash, then nothing, then a flash: that’s a crystal pocket. Go up, open it, and bring me what you find.', 'malice'],
  ],
  vide: [
    ['Pas encore de cristaux ? Je t’ai marqué deux coins sur la carte. File, avant que la nuit tombe.', 'No crystals yet? I’ve marked two spots on your map. Off you go, before nightfall.', 'malice'],
  ],
  premier: [
    ['Tes premiers cristaux ! Regarde-moi cette pointe. Personne l’avait jamais vue avant toi.', 'Your first crystals! Look at that point. Nobody had ever seen it before you.', 'fierte'],
  ],
  // une par bijou, dans l'ordre de PIECES
  piece: [
    ['Voilà, ton bracelet ! Trois cristaux, et c’est toi qui es allé les chercher.', 'There, your bracelet! Three crystals, and you went and got them yourself.', 'joie'],
    ['Le cadran, c’est une lame de quartz fumé. Y en a pas deux pareilles.', 'The dial is a slice of smoky quartz. No two are alike.', 'fierte'],
    ['De la fluorite rose. L’or des cristalliers, on l’appelle. Prends-en soin.', 'Pink fluorite. The crystal hunters’ gold, they call it. Take care of it.', 'tendresse'],
    ['Cette cape, je la gardais pour quelqu’un qui la mériterait. Tiens.', 'I was keeping this cape for someone who deserved it. Here.', 'tendresse'],
    ['La couronne du massif. Avec deux gwindels dessus. Là, vraiment, chapeau.', 'The crown of the massif. With two gwindels on it. Now that, truly, hats off.', 'fierte'],
  ],
  musee: [
    ['Oh, celle-là ! Elle va au milieu de la vitrine, avec ton nom dessous.', 'Oh, that one! It goes in the middle of the case, with your name under it.', 'surprise'],
  ],
  // une à la fois, à chaque four rapporté
  savoir: [
    ['Un four, c’est une fissure ouverte dans la roche, tapissée de cristaux. Dans le massif, elle est presque toujours à l’horizontale.', 'A pocket is an open crack in the rock, lined with crystals. In this massif it nearly always runs level.', 'neutre'],
    ['Ils se sont formés à dix kilomètres sous terre, il y a à peu près quinze millions d’années. C’est la montagne qui te les a montés jusqu’ici.', 'They formed ten kilometres underground, about fifteen million years ago. The mountain itself carried them up to you.', 'tendresse'],
    ['Le quartz devient fumé à cause de la radioactivité naturelle du granite. Et plus on monte, plus il est foncé. Retiens ça.', 'Quartz turns smoky because of the granite’s natural radioactivity. And the higher you go, the darker it gets. Remember that.', 'malice'],
    ['Une massette, un burin, une tringle avec un crochet. Rien d’autre. Ni explosifs, ni machines, ni hélicoptère.', 'A club hammer, a chisel, a rod with a hook. Nothing else. No explosives, no machines, no helicopter.', 'neutre'],
    ['Une veine blanche, du quartz, qui court dans le granite : c’est elle que tu suis. Le four est souvent juste à côté.', 'A white vein, quartz, running through the granite: that’s what you follow. The pocket is often right beside it.', 'malice'],
    ['Jacques Balmat, le premier en haut du Mont Blanc avec le docteur Paccard, en 1786. Tu sais ce qu’il faisait dans la vie ? Cristallier.', 'Jacques Balmat, first to the top of Mont Blanc with Doctor Paccard, in 1786. Know what he did for a living? Crystal hunter.', 'fierte'],
    ['Autrefois, nos cristaux partaient par Genève. On en faisait des boutons, des tabatières, des boucles de chaussures.', 'In the old days our crystals left by way of Geneva. They became buttons, snuffboxes, shoe buckles.', 'neutre'],
    ['Un gwindel, c’est un quartz tordu sur lui-même, comme un peigne qu’on aurait vrillé. Et pourquoi il se tord, ça, on se le demande encore.', 'A gwindel is a quartz twisted on itself, like a comb someone wrung. And why it twists, well, we still wonder.', 'surprise'],
    ['Les glaciers baissent, et la roche qui sort de la glace montre des fours que personne avait vus. Je m’en réjouis pas. J’aimais mieux la glace.', 'The glaciers are sinking, and the rock coming out of the ice shows pockets nobody had seen. I’m not glad of it. I liked the ice better.', 'tristesse'],
    ['Les belles pièces, on les propose d’abord au musée de Chamonix. C’est la règle, et elle est bonne.', 'The fine pieces are offered to the Chamonix museum first. That’s the rule, and it’s a good one.', 'neutre'],
    ['On est une centaine à avoir signé avec la mairie. Et chaque année, on déclare ce qu’on a trouvé. Même quand on n’a rien trouvé.', 'About a hundred of us have signed up with the town hall. And every year we declare what we found. Even when we found nothing.', 'malice'],
  ],
};

// Ce que la voix doit DIRE quand l'écrit se lit mal
const DIT = {
  piece_4: 'La couronne du massif. Avec deux gvindels dessus. Là, vraiment, chapeau.',
  savoir_5: 'Jacques Balmat, le premier en haut du Mont Blanc avec le docteur Paccard, en mille sept cent quatre-vingt-six. Tu sais ce qu’il faisait dans la vie ? Cristallier.',
  savoir_7: 'Un gvindel, c’est un quartz tordu sur lui-même, comme un peigne qu’on aurait vrillé. Et pourquoi il se tord, ça, on se le demande encore.',
};
export const TEXTES = Object.fromEntries(Object.entries(REPLIQUES).flatMap(([cle, v]) => v.map(([fr], i) => {
  const id = `${cle}_${i}`;
  return [id, ['O', prononcer(DIT[id] ?? fr)]];
})));
export const VOIX = { O: PNJ.O };
