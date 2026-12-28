// JEAN-MI, LE VIEUX DE LA SALLE (28/12/2026, demande de Polo : « un vieux geek qui sait que c'est un jeu, qui casse le
// troisième mur »). Seule source de ce qu'il dit : affiché (français, anglais), dit en français (client/public/voix/geek/
// <cle>_<rang>.mp3 ; .github/workflows/voix.yml, lot `geek`). Rien ici ne nomme une touche ni un menu précis : ces
// détails-là, exacts, s'affichent à part (shared/aide-jeu.js) et peuvent changer sans refaire une voix.
// Timbre : celui de l'adjudant Mornant, qui sait aussi répondre librement (server/src/timbres.js).
import { VOIX as FORT } from './fort-textes.js';
import { prononcer } from './prononciation.js';

export const GEEK = { id: 'geek', nom: 'Jean-Mi, le vieux de la salle', emoji: '👾', timbre: 'mornant', voix: 'A', avatar: 'male_adult_09' };
// [français, anglais, mine]
export const REPLIQUES = {
  salut: [
    ['Ah, un joueur. Je t’ai vu apparaître. C’est toujours un peu brusque, au début.', 'Ah, a player. I saw you spawn. It’s always a bit sudden at first.', 'malice'],
    ['Attends, je finis ma partie. Voilà. J’ai perdu. Qu’est-ce qu’il te faut ?', 'Hang on, let me finish my game. There. I lost. What do you need?', 'joie'],
    ['Assieds-toi. Enfin non, il n’y a pas d’animation pour ça. Reste debout, et pose ta question.', 'Take a seat. Well no, there’s no animation for that. Stay standing, and ask away.', 'malice'],
    ['Tiens, quelqu’un qui parle aux personnages au lieu de leur tirer dessus. Ça se perd.', 'Well, someone who talks to the characters instead of shooting them. You don’t see that much.', 'tendresse'],
  ],
  passe: [ // il parle tout seul quand on passe près de lui
    ['Encore un qui court partout sans lire les panneaux.', 'Another one running around without reading the signs.', 'malice'],
    ['Si tu cherches de l’aide, je suis là. Je suis toujours là. On m’a posé là.', 'If you need help, I’m here. I’m always here. They placed me here.', 'malice'],
    ['Ne marche pas sur le câble, c’est le seul de tout Lyon.', 'Mind the cable, it’s the only one in all of Lyon.', 'joie'],
    ['Oh, le beau saut. Ici, on peut sauter pour rien, j’adore ça.', 'Oh, nice jump. You can jump for no reason here, I love that.', 'joie'],
  ],
  jeu: [
    ['Bien sûr que c’est un jeu. Tu as déjà vu un silure sauter toutes les quatre minutes, toi ?', 'Of course it’s a game. Have you ever seen a catfish jump every four minutes?', 'malice'],
    ['Je suis un personnage, oui. J’ai une chaise, un écran et trois expressions. Il y a des gens moins bien lotis.', 'I’m a character, yes. I have a chair, a screen and three facial expressions. Some people have less.', 'malice'],
  ],
  ecran: [
    ['Je joue au jeu dans lequel on est. J’en suis au passage où un vieux joue au jeu dans lequel on est.', 'I’m playing the game we’re in. I’ve reached the part where an old man plays the game we’re in.', 'malice'],
    ['Cette machine a trente ans, et elle le fait tourner. Ne pose pas de questions, elle risquerait de réfléchir.', 'This machine is thirty years old, and it runs it. Don’t ask questions, it might start thinking.', 'fierte'],
  ],
  toi: [
    ['Jean-Mi. J’étais là avant les murs. Au début il n’y avait qu’un sol gris et un cube, et le cube, on s’entendait bien.', 'Jean-Mi. I was here before the walls. At first there was only a grey floor and a cube, and the cube and I got along.', 'tendresse'],
  ],
  commandes: [
    ['Alors, les commandes. Je te les écris là, et le reste est dans le menu. Oui, il y a un menu. Personne ne le lit.', 'Right, the controls. I’ll write them down here, and the rest is in the menu. Yes, there’s a menu. Nobody reads it.', 'malice'],
  ],
  carte: [
    ['La ville est à l’échelle un, alors oui, on se perd. Ouvre la carte, touche un endroit, et laisse-toi guider.', 'The city is life-size, so yes, you get lost. Open the map, touch a place, and let it guide you.', 'joie'],
  ],
  fluidite: [
    ['Ça rame ? Baisse la qualité d’image. Ne le prends pas mal, à mon époque on jouait avec douze pixels, et on pleurait à la fin.', 'Laggy? Lower the image quality. Don’t take it badly, in my day we had twelve pixels, and we cried at the end.', 'tendresse'],
  ],
  compte: [
    ['Mets un code secret à ton compte. J’ai perdu une partie de quarante heures, un jour. Je n’en parle jamais.', 'Put a secret code on your account. I once lost a forty-hour save. I never talk about it.', 'tristesse'],
  ],
  quartiers: [
    ['Choisis un quartier, tague-le, et défends-le. C’est comme dans la vraie vie, en plus propre.', 'Choose a district, tag it, and defend it. It’s like real life, only cleaner.', 'malice'],
  ],
  tag: [
    ['La bombe marche sur presque tous les murs. Sauf ceux d’ici. Le mur d’à côté, on le garde pour ceux qui ont aidé.', 'The spray can works on almost every wall. Not on these ones. The wall outside is kept for those who helped.', 'fierte'],
  ],
  courses: [
    ['Les courses, c’est le mur des départs, là-bas. Tu touches une borne, elle t’emmène. J’ai le record, mais il n’est pas enregistré.', 'Races are over there, on the departures wall. Touch a kiosk and it takes you. I hold the record, but it wasn’t saved.', 'malice'],
  ],
  arene: [
    ['Pour se battre, il y a l’arène. Des robots, des vrais gens, des zombies. Dans l’ordre du plus poli au moins poli.', 'If you want a fight, there’s the arena. Bots, real people, zombies. From the most polite to the least.', 'malice'],
  ],
  zombies: [
    ['Les nuits d’invasion, viens ici et barricade la porte. Et accroupis-toi : ils entendent très bien, pour des morts.', 'On invasion nights, come here and barricade the door. And crouch: they hear very well, for dead people.', 'surprise'],
  ],
  boutiques: [
    ['Les boutiques sont autour de la place, et tout est offert. Un jeu sans caisse, à notre époque. Profite.', 'The shops are around the square, and everything is free. A game with no till, these days. Enjoy it.', 'joie'],
  ],
  jetpack: [
    ['Le réacteur dorsal ? Il est près de l’entrée. Dans tous les bons jeux il y en a un, et on le trouve toujours trop tôt.', 'The jetpack? It’s by the entrance. Every good game has one, and you always find it too early.', 'joie'],
  ],
  voyage: [
    ['Des avions à Bron, de la neige à Chamonix, une base sous la montagne. Et moi, trois mètres carrés. Va, va voir.', 'Planes at Bron, snow in Chamonix, a base under the mountain. And me, three square metres. Go on, go and see.', 'tendresse'],
  ],
  voiture: [
    ['Toutes les voitures garées se conduisent, et les clés sont toujours dessus. C’est à ça qu’on reconnaît un jeu.', 'Every parked car can be driven, and the keys are always in. That’s how you can tell it’s a game.', 'malice'],
  ],
  amis: [
    ['Tu peux inviter qui tu veux, il suffit d’un lien. Avant, on portait l’écran dans l’escalier. Deux étages.', 'You can invite anyone, all it takes is a link. We used to carry the monitor up the stairs. Two floors.', 'tendresse'],
  ],
  images: [
    ['Photos, vidéos, danses, tout y est. Filme-moi si tu veux, mais prends mon bon profil. Je n’en ai qu’un, on les a économisés.', 'Photos, videos, dances, it’s all there. Film me if you like, but get my good side. I only have one, they were saving.', 'malice'],
  ],
  musique: [
    ['La musique, ça s’allume et ça se coupe. Moi je laisse tourner, ça couvre le ventilateur.', 'You can switch the music on and off. I leave it running, it covers the fan.', 'joie'],
  ],
  signaler: [
    ['Quelqu’un t’embête ? Signale-le, c’est lu par de vrais humains. Et ne réponds pas, ça les nourrit.', 'Someone bothering you? Report them, real humans read it. And don’t answer, it feeds them.', 'colere'],
  ],
  bug: [
    ['Un bug, ou une idée ? Écris-la, c’est vraiment lu. Et ton nom finit sur le mur, dehors. Le mien n’y est pas, je n’ai rien proposé.', 'A bug, or an idea? Write it down, it really gets read. And your name ends up on the wall outside. Mine isn’t there, I never suggested anything.', 'fierte'],
  ],
  bloque: [
    ['Coincé dans un mur ? Ça arrive aux meilleurs. Un voyage à Bellecour, et on n’en parle plus.', 'Stuck in a wall? Happens to the best of us. One trip to Bellecour, and we’ll say no more about it.', 'joie'],
  ],
  quoifaire: [
    ['Personne ne te dira quoi faire, c’est ça qui est bien. Mais si tu veux une histoire, il y en a une qui t’attend sur les quais.', 'Nobody will tell you what to do, that’s the beauty of it. But if you want a story, there’s one waiting for you on the quays.', 'malice'],
  ],
  merci: [
    ['Pas de quoi. Je n’ai que ça à faire. Littéralement.', 'You’re welcome. I have nothing else to do. Literally.', 'malice'],
  ],
  adieu: [
    ['Allez, va jouer. Moi je reste, je suis sauvegardé ici.', 'Go on, go and play. I’m staying, this is my save point.', 'tendresse'],
  ],
  joker: [
    ['Alors là, ce n’est écrit nulle part dans mes notes. Pose la question sur le panneau, dehors, quelqu’un te répondra.', 'Now that’s nowhere in my notes. Put the question on the board outside, someone will answer you.', 'surprise'],
    ['Je n’ai pas de réponse pour ça. On a dû oublier de me l’écrire. Essaie autrement ?', 'I have no answer for that. They must have forgotten to write me one. Try asking differently?', 'malice'],
  ],
};
export const VOIX = { A: FORT.A };
export const TEXTES = Object.fromEntries(Object.entries(REPLIQUES).flatMap(([k, l]) => l.map(([fr], i) => [`${k}_${i}`, ['A', prononcer(fr)]])));
