// LE REPAS CHEZ DÉDÉ (24/12/2026, demande de Polo) : ce qu'il dit quand on
// s'assied à une de ses tables (world/repas.js). Seule source : le jeu les affiche,
// l'action voix.yml (lot `repas`) en fait des fichiers client/public/voix/repas/.
// Changer un texte = régénérer sa voix (tools/test-repas.mjs compare).
import { VOIX as PNJ } from './pnj-textes.js';
import { prononcer } from './prononciation.js';

// [français, anglais, mine]
export const REPAS = {
  assis: [ // on vient de s'asseoir
    ['Installe-toi, gone, mets-toi à l’aise. Je t’apporte la quenelle.', 'Sit down, make yourself comfortable. I’ll bring you the quenelle.', 'joie'],
    ['Bouge pas, j’en ai une qui sort du four.', 'Don’t move, I’ve got one just coming out of the oven.', 'malice'],
    ['Ah, voilà une belle fourchette ! J’arrive.', 'Ah, here’s a proper eater! Coming right up.', 'joie'],
  ],
  apporte: [ // le plat arrive
    ['Et voilà ! Quenelle de brochet, sauce Nantua. Attention, c’est brûlant.', 'There you go! Pike quenelle, Nantua sauce. Careful, it’s piping hot.', 'fierte'],
    ['Tiens, gone. Faite de ce matin. Souffle dessus avant, hein.', 'Here, my gone. Made this morning. Blow on it first, eh.', 'tendresse'],
    ['Chaud devant ! Et tu me laisses pas la sauce, il y a du pain pour ça.', 'Hot plate! And don’t leave me the sauce, that’s what the bread is for.', 'joie'],
  ],
  propose: [ // il propose du rouge
    ['Un petit coup de rouge, avec ça ?', 'A drop of red to go with it?', 'malice'],
    ['Tu vas pas manger ça à l’eau, quand même. Un rouge ?', 'You’re not having that with water, are you? A glass of red?', 'malice'],
    ['Ton verre est vide, gone. Je te remets la petite sœur ?', 'Your glass is empty, my gone. Shall I pour its little sister?', 'joie'],
  ],
  sert: [ // il verse
    ['Et un Côtes-du-Rhône, un ! À la tienne.', 'One Côtes-du-Rhône, coming up! Cheers.', 'joie'],
    ['Tiens, un petit Beaujolais. Ça se boit tout seul.', 'Here, a little Beaujolais. Goes down on its own.', 'malice'],
    ['Je te ressers. Va doucement, celui-là il cause.', 'Here’s another. Go easy, that one’s got a lot to say.', 'malice'],
    ['Bon. C’est le dernier, hein.', 'Right. That’s the last one, eh.', 'neutre'],
  ],
  assez: [ // la limite du jour
    ['Bon, gone, je crois que t’as assez bu pour aujourd’hui.', 'Right, my gone, I think you’ve had enough for today.', 'tendresse'],
    ['Non, non. Maintenant c’est de l’eau. Et ta voiture, tu la laisses où elle est.', 'No, no. It’s water from now on. And your car stays right where it is.', 'neutre'],
  ],
  sirop: [ // moins de 16 ans
    ['Pour toi, ce sera un sirop de grenadine. C’est rouge aussi.', 'For you, it’ll be a grenadine cordial. It’s red too.', 'tendresse'],
  ],
  cause: [ // il reste un moment à côté de la table
    ['Une vraie quenelle, ça gonfle. Si ça gonfle pas, c’est du mastic.', 'A real quenelle puffs up. If it doesn’t puff up, it’s putty.', 'fierte'],
    ['Le pot lyonnais, c’est quarante-six centilitres. Pas cinquante. Cherche pas, c’est comme ça.', 'The Lyon jug is forty-six centilitres. Not fifty. Don’t ask, that’s how it is.', 'malice'],
    ['Guignol, il mangeait là, à ta table. Enfin, c’est ce que je raconte aux touristes.', 'Guignol used to eat right here, at your table. Well, that’s what I tell the tourists.', 'malice'],
    ['Un bouchon sans nappe à carreaux, moi j’appelle ça une cantine.', 'A bouchon without a checked tablecloth, I call that a canteen.', 'fierte'],
    ['Mange, mange. Ça refroidit, et j’aime pas ça.', 'Eat, eat. It’s getting cold, and I don’t like that.', 'tendresse'],
    ['La recette ? Elle est dans ma tête, et elle y reste.', 'The recipe? It’s in my head, and that’s where it stays.', 'malice'],
  ],
  fini: [ // l'assiette est vide
    ['Alors ? T’as rien laissé ! Ça, c’est un bon gone.', 'Well? Not a crumb left! Now that’s a good gone.', 'joie'],
    ['Assiette propre, patron content. Une autre ?', 'Clean plate, happy landlord. Another one?', 'joie'],
  ],
  depart: [ // on se lève
    ['À la revoyure, gone. Et digère bien.', 'See you around, my gone. Digest well.', 'tendresse'],
    ['Tu files déjà ? Allez, bonne marche.', 'Off already? Go on, enjoy your walk.', 'joie'],
  ],
};
export const TEXTES = Object.fromEntries(Object.entries(REPAS).flatMap(([k, v]) => v.map(([fr], i) => [`${k}_${i}`, ['D', prononcer(fr)]])));
export const VOIX = { D: PNJ.D }; // la voix de ses bonjours (référence reprise de `voix-pnj`)
