// BONJOURS DES PNJ (23/12/2026) : la première phrase de chacun, dite dès
// l'ouverture du dialogue par une voix ENREGISTRÉE (aucune attente). Seule
// source : ui/talk.js les affiche et les joue, tools/voix/generer.py en fait des
// fichiers (client/public/voix/pnj/<pnj>_<rang>.mp3, français seulement).
// Changer un texte = régénérer sa voix (tools/test-voix-pnj.mjs compare).
import { VOIX as GONE } from './gone-textes.js';
import { prononcer } from './prononciation.js';

// pnj (celui de ctx.talkTo) → [français, anglais, mine]
export const BONJOURS = {
  patron: [
    ['Salut mon gone ! Assieds-toi, qu’est-ce que je te sers ?', 'Hello my gone! Sit down, what can I get you?', 'joie'],
    ['Ah, te voilà ! Entre donc, ça sent bon, hein ?', 'Ah, there you are! Come in, smells good, doesn’t it?', 'joie'],
    ['Tiens, un client ! J’ai justement un pot de côtes qui s’ennuie.', 'Look, a customer! I happen to have a jug of Côtes feeling lonely.', 'malice'],
  ],
  patronne: [
    ['Entre, ma poule ! Un petit pot, des gratons ?', 'Come in, my dear! A little jug, some gratons?', 'joie'],
    ['Ah, mon petit ! Pose-toi là, je suis à toi tout de suite.', 'Ah, my dear! Sit yourself there, I’ll be right with you.', 'tendresse'],
    ['Toi, t’as une tête à vouloir des bugnes. Je me trompe ?', 'You look like someone who wants some bugnes. Am I wrong?', 'malice'],
  ],
  bouquiniste: [
    ['Bonjour. Vous cherchez un livre, ou une histoire de Lyon ?', 'Good day. Are you after a book, or a story about Lyon?', 'tendresse'],
    ['Prenez votre temps. Les livres, eux, ne sont pas pressés.', 'Take your time. Books are never in a hurry.', 'malice'],
    ['Ah, un curieux ! J’en vois de moins en moins, vous savez.', 'Ah, a curious one! I see fewer and fewer of those, you know.', 'joie'],
  ],
  guignol: [
    ['Salut les gones ! Ah, c’est toi ? T’as pas vu Gnafron ? Il me doit un pot !', 'Hey there gones! Oh, it’s you? Seen Gnafron? He owes me a jug!', 'joie'],
    ['Chut ! Si le gendarme demande, tu m’as pas vu !', 'Shh! If the gendarme asks, you haven’t seen me!', 'malice'],
    ['Tiens, du public ! Approche, approche, ça mord pas !', 'Look, an audience! Come closer, I don’t bite!', 'joie'],
  ],
  guide: [
    ['Bonjour ! Bienvenue sur la colline qui prie. Une question sur Lyon ?', 'Hello! Welcome to the hill that prays. Any questions about Lyon?', 'joie'],
    ['Vous tombez bien, je commençais justement une visite !', 'Perfect timing, I was just starting a tour!', 'joie'],
    ['Belle vue, n’est-ce pas ? Je ne m’en lasse jamais.', 'Lovely view, isn’t it? I never get tired of it.', 'tendresse'],
  ],
  conducteur: [
    ['Bonjour ! La ficelle part toutes les deux minutes, montez donc.', 'Hello! The funicular leaves every two minutes, hop on.', 'neutre'],
    ['Tenez bien la barre, hein. Je dis ça, je dis rien.', 'Hold on to the rail, will you. Just saying.', 'malice'],
    ['Trente ans que je fais la montée. Et vous, vous allez où ?', 'Thirty years I’ve been driving up this hill. And where are you off to?', 'fierte'],
  ],
  supporter: [
    ['Wesh gone ! Allez l’OL ! Tu viens au match ce soir ?', 'Hey gone! Go OL! You coming to the match tonight?', 'joie'],
    ['Eh, salut ! T’es pour qui, toi ? Attention à ta réponse, hein !', 'Oh, hi! Who do you support? Careful how you answer!', 'malice'],
    ['Ah, enfin quelqu’un ! Faut que je te parle du dernier match !', 'At last, somebody! I have to tell you about the last match!', 'joie'],
  ],
  marchand: [
    ['Approchez, approchez ! Qu’est-ce qui vous ferait plaisir ?', 'Come closer, come closer! What would you like?', 'joie'],
    ['Elles sont belles, mes tomates, elles sont belles !', 'Lovely tomatoes, get your lovely tomatoes!', 'fierte'],
    ['Allez, goûtez-moi cette poire, c’est la maison qui offre !', 'Go on, taste this pear, it’s on the house!', 'joie'],
  ],
  marchande: [
    ['Bonjour mon petit ! Elles sont du matin, mes salades.', 'Hello my dear! My lettuces were picked this morning.', 'tendresse'],
    ['Alors, qu’est-ce que je vous mets ? Une livre de cardons ?', 'So, what’ll it be? A pound of cardoons?', 'joie'],
    ['Touchez pas, je vous sers ! Allez, qu’est-ce qu’il vous faut ?', 'Hands off, I’ll serve you! Now, what do you need?', 'malice'],
  ],
};

const QUI = { patron: 'D', patronne: 'F', bouquiniste: 'P', guignol: 'N', guide: 'L', conducteur: 'M', supporter: 'K', marchand: 'J', marchande: 'O' };

export const TEXTES = Object.fromEntries(Object.entries(BONJOURS).flatMap(([p, v]) => v.map(([fr], i) => [`${p}_${i}`, [QUI[p], prononcer(fr)]])));

// Timbres INVENTÉS (aucune voix réelle) ; f0 = hauteur attendue, en Hz.
// P, N et F sont ceux de la quête : leurs références viennent de `voix-gone`.
export const VOIX = {
  P: GONE.P, N: GONE.N, F: GONE.F,
  D: { nom: 'Dédé', f0: [80, 150], instruct: 'Voix d’homme français de cinquante-cinq ans, patron de bistrot lyonnais, grave, chaleureuse et bien timbrée, un peu éraillée, jovial et chambreur, sourire dans la voix, débit tranquille, accent français naturel.', ref: 'Ah, mon gone, te voilà enfin ! La quenelle sort du four, le pot est sur la table. Assieds-toi donc, on va causer un peu.' },
  L: { nom: 'Lucie', f0: [175, 270], instruct: 'Voix de femme française de trente ans, guide conférencière, claire, souriante et passionnée, articulation nette, débit vivant, accent français standard.', ref: 'Suivez-moi, je vous emmène voir la plus belle vue de la ville. À gauche la Saône, à droite le Rhône, et au loin, les Alpes !' },
  M: { nom: 'Marcel', f0: [75, 140], instruct: 'Voix d’homme français de soixante ans, conducteur de funiculaire, grave, bourrue, un peu traînante et râleuse mais tendre, débit lent, accent français populaire.', ref: 'Attention à la fermeture des portes. On monte, on descend, c’est toujours la même chose. Mais je m’y suis attaché, à cette colline.' },
  K: { nom: 'Kévin', f0: [110, 200], instruct: 'Voix de jeune homme français de vingt-deux ans, supporter de football, enthousiaste, énergique, décontractée, débit rapide, accent urbain français.', ref: 'Franchement, le stade hier soir, c’était un truc de fou ! Tout le monde debout, ça chantait partout, j’ai plus de voix, mon gars !' },
  J: { nom: 'Jojo', f0: [100, 185], instruct: 'Voix d’homme français de quarante-cinq ans, marchand de fruits et légumes sur un marché, forte, gouailleuse, ensoleillée, qui harangue les clients, débit rapide, accent français populaire.', ref: 'Allez, on se presse, mesdames et messieurs ! Trois barquettes pour le prix de deux, du jamais vu sur le quai Saint-Antoine !' },
  O: { nom: 'Josette', f0: [165, 260], instruct: 'Voix de femme française de cinquante ans, marchande de légumes sur un marché, claire, énergique et directe, bon cœur, débit vif, accent français populaire.', ref: 'Et avec ça, ma petite dame ? J’ai des poireaux magnifiques, et les noix viennent de chez mon frère. Goûtez, vous m’en direz des nouvelles.' },
};
