// CE QUE DIT LE PÈRE JOANNÈS, maître canut de la rue Dumenge (24/12/2026).
// Personnage inventé ; les faits, eux, sont vérifiés (sources dans docs/CANUTS.md).
// Une seule source : world/canutAtelier.js les affiche, tools/voix/generer.py en fait
// client/public/voix/canuts/<clé>_<rang>.mp3 (français, timbre de Marcel : aucune
// nouvelle voix). Changer un texte = régénérer sa voix (tools/test-canuts.mjs compare).
import { VOIX as PNJ } from './pnj-textes.js';
import { prononcer } from './prononciation.js';

// clé → [français, anglais, mine]
export const REPLIQUES = {
  bonjour: [
    ['Entre, entre, gone ! Fais pas attention au bruit, c’est mon bistanclaque.', 'Come in, come in, gone! Never mind the noise, that’s my bistanclaque.', 'joie'],
    ['Ah, de la visite ! Touche avec les yeux, hein, c’est de la soie.', 'Ah, a visitor! Touch with your eyes only, mind, it’s silk.', 'malice'],
    ['Te voilà ! Mon deuxième métier s’ennuie, si tu veux essayer.', 'There you are! My second loom is bored, if you’d like a go.', 'joie'],
  ],
  lecon: [
    ['Quatre temps, pas un de plus. Bis, la pédale. Tan, tu repousses le battant. Claque, la navette. Et pan, tu tasses !', 'Four beats, not one more. Bis, the pedal. Tan, push the batten back. Claque, the shuttle. And pan, beat it in!', 'fierte'],
  ],
  bravo: [
    ['Voilà ! Tu l’as, le rythme !', 'There! You’ve got the rhythm!', 'joie'],
    ['Écoute-moi ça. On dirait un vrai canut.', 'Listen to that. You’d think it was a real canut.', 'fierte'],
  ],
  doucement: [
    ['Doucement ! La soie, ça se brusque pas.', 'Easy! You don’t rush silk.', 'tendresse'],
  ],
  palier: [
    ['Ton premier mètre ! Tiens, ce foulard, c’est toi qui l’as tissé. Porte-le.', 'Your first metre! Here, you wove this scarf yourself. Wear it.', 'fierte'],
    ['Regarde-moi ce tissu. Dis donc, t’es plus un apprenti, toi.', 'Look at that cloth. Say, you’re no apprentice any more.', 'joie'],
    ['Là, gone, j’ai plus rien à t’apprendre. Maître canut !', 'There, gone, I’ve nothing left to teach you. Master canut!', 'tendresse'],
  ],
  // une par mètre tissé, dans l'ordre
  histoire: [
    ['Tu sais pourquoi c’est si haut, chez nous ? Avec sa mécanique au-dessus, le métier fait presque quatre mètres. Alors on a bâti la maison autour.', 'Know why our ceilings are so high? With its machine on top, the loom stands almost four metres. So they built the house around it.', 'malice'],
    ['Les grandes fenêtres, c’est pas pour faire joli. Il fallait de la lumière, du matin jusqu’au soir.', 'The tall windows aren’t for show. We needed light, from morning till night.', 'neutre'],
    ['Là-haut, c’est la soupente. On dormait là, juste à côté du travail.', 'Up there is the soupente, the loft. We slept there, right next to our work.', 'tendresse'],
    ['Tu vois les cartons ? Un trou, le fil se lève. Pas de trou, il reste en bas. Tout le dessin est écrit là-dedans.', 'See the cards? A hole, the thread goes up. No hole, it stays down. The whole pattern is written in there.', 'fierte'],
    ['Jacquard a mis sa mécanique au point vers 1804. Avant lui, il fallait un aide, rien que pour tirer les fils.', 'Jacquard perfected his machine around 1804. Before him, you needed a helper just to pull the threads.', 'neutre'],
    ['Des cartons à trous, ça a donné des idées à un Anglais, Babbage, pour sa machine à calculer. Ton jeu, gone, c’est un peu notre petit-fils.', 'Cards with holes gave ideas to an Englishman, Babbage, for his calculating engine. Your game, gone, is a bit like our grandson.', 'malice'],
    ['En 1831, on voulait un tarif : un prix juste pour notre travail. Des fabricants ont refusé de le payer. Le 21 novembre, la Croix-Rousse est descendue sur la ville.', 'In 1831 we wanted a tariff: a fair price for our work. Some merchants refused to pay it. On 21 November, Croix-Rousse marched down on the city.', 'colere'],
    ['Leur devise, c’était : vivre en travaillant, ou mourir en combattant. Ils ont tenu Lyon quelques jours. Et puis le tarif a été annulé.', 'Their motto was: live working, or die fighting. They held Lyon for a few days. And then the tariff was scrapped.', 'tristesse'],
    ['En avril 1834, ça a recommencé. On a appelé ça la Sanglante semaine. Chez nous, on en parle encore tout bas.', 'In April 1834 it started again. They called it the Bloody Week. Here, we still speak of it in a whisper.', 'tristesse'],
    ['On faisait des journées de quatorze heures, dix-huit des fois. Et le lendemain, pareil.', 'We worked fourteen-hour days, sometimes eighteen. And the same again the next day.', 'neutre'],
    ['Pour un brocart de Versailles, un canut d’ici avançait de trois centimètres par jour. Trois ! Toi, tu triches un peu.', 'For a Versailles brocade, a canut from here did three centimetres a day. Three! You’re cheating a little.', 'malice'],
    ['Canut, personne sait trop d’où ça vient. Peut-être de la canette, la petite bobine qui dort dans la navette.', 'Canut: nobody quite knows where the word comes from. Maybe from the canette, the little bobbin asleep in the shuttle.', 'tendresse'],
  ],
};

// Ce que la voix doit DIRE quand l'écrit se lit mal
const DIT = {
  lecon_0: 'Quatre temps, pas un de plus. Biss, la pédale. Tann, tu repousses le battant. Claque, la navette. Et pan, tu tasses !',
  histoire_4: 'Jacquard a mis sa mécanique au point vers mille huit cent quatre. Avant lui, il fallait un aide, rien que pour tirer les fils.',
  histoire_6: 'En mille huit cent trente et un, on voulait un tarif : un prix juste pour notre travail. Des fabricants ont refusé de le payer. Le vingt et un novembre, la Croix-Rousse est descendue sur la ville.',
  histoire_8: 'En avril mille huit cent trente-quatre, ça a recommencé. On a appelé ça la Sanglante semaine. Chez nous, on en parle encore tout bas.',
};
export const TEXTES = Object.fromEntries(Object.entries(REPLIQUES).flatMap(([cle, v]) => v.map(([fr], i) => {
  const id = `${cle}_${i}`;
  return [id, ['M', prononcer(DIT[id] ?? fr)]];
})));
export const VOIX = { M: PNJ.M };
