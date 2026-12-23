// RÉPLIQUES ÉCRITES de la quête « Le gone de trop » (23/12/2026). Une seule
// source : le jeu les affiche (world/goneQuest.js), tools/voix/generer.py en fait
// des fichiers son (client/public/voix/gone/<clé>_<rang>.mp3, français seulement).
// Changer un texte = régénérer sa voix (tools/test-voix-gone.mjs compare).
import { prononcer } from './prononciation.js';

// [français, anglais]
export const REPLIQUES = {
  gaspard0: [
    ['J’ai deux cartes postales de Lyon. Sur chacune, le même gone à la fenêtre. Tu me diras comment il fait pour habiter à deux endroits ?', 'I’ve got two postcards of Lyon. On each one, the same kid at a window. Tell me, how does he manage to live in two places?'],
    ['Regarde-moi ça : deux cartes, deux murs, et le même gamin en maillot vert à la fenêtre. Il a le don d’ubiquité, ce gone ?', 'Look at this: two cards, two walls, and the same lad in a green shirt at the window. Can that kid be in two places at once?'],
  ],
  gaspardYes: [
    ['Tiens, je te les prête. Va donc les comparer devant les murs : la Fresque des Lyonnais, quai Saint-Vincent, et le Mur des Canuts, à la Croix-Rousse.', 'Here, borrow them. Go and compare them in front of the walls: the Fresque des Lyonnais on quai Saint-Vincent, and the Mur des Canuts up in Croix-Rousse.'],
    ['Prends-les, mais tu me les rends pas écornées ! Une à la Fresque des Lyonnais, quai Saint-Vincent, l’autre au Mur des Canuts, à la Croix-Rousse.', 'Take them, but don’t bring them back dog-eared! One is the Fresque des Lyonnais on quai Saint-Vincent, the other the Mur des Canuts in Croix-Rousse.'],
  ],
  gaspardNo: [
    ['Comme tu veux. Elles vont pas s’envoler, mes cartes.', 'As you like. My postcards aren’t going anywhere.'],
    ['Repasse quand tu veux, gone. Le mystère attendra.', 'Come back whenever, kid. The mystery can wait.'],
  ],
  gaspard1: [
    ['Alors, ces murs ? La Fresque est quai Saint-Vincent, le Mur des Canuts boulevard des Canuts.', 'So, those walls? The Fresque is on quai Saint-Vincent, the Mur des Canuts on boulevard des Canuts.'],
    ['Tu les as comparées, mes cartes ? Regarde bien au dos, des fois…', 'Have you compared my postcards yet? Have a good look at the back, you never know…'],
  ],
  gaspard2: [
    ['Une signature ? Montre-la donc à quelqu’un qui connaît les murs… et les marionnettes.', 'A signature? Show it to someone who knows the walls… and the puppets.'],
    ['« G… NOL » ? Moi je vends des livres, pas des devinettes. Va voir du côté du castelet.', '“G… NOL”? I sell books, not riddles. Try over by the puppet theatre.'],
  ],
  guignol2: [
    ['G. NOL. Ah ben bravo, Sherlock de la Saône ! C’est moi qui les ai dessinés, ces gones. Tu gardes ça pour toi, ou tu vas cancaner au café ?', 'G. NOL. Well done, Sherlock of the Saône! I painted those kids myself. Will you keep it to yourself, or go gossiping at the café?'],
    ['Fais voir… G… NOL. Bon, bon, bon. Oui, c’est moi le peintre ! Un gone sur deux murs, ça fait toujours rire. Tu sais tenir ta langue ?', 'Let’s see… G… NOL. Alright, alright. Yes, I’m the painter! One kid on two walls always gets a laugh. Can you hold your tongue?'],
  ],
  guignolSecret: [
    ['Merci gone. T’es un vrai Lyonnais : tu sais tenir ta langue… et ton pot.', 'Thanks, kid. You’re a true Lyonnais: you can hold your tongue… and your wine.'],
    ['Motus et bouche cousue, comme Gnafron devant un pot vide. Je m’en souviendrai.', 'Mum’s the word, like Gnafron in front of an empty jug. I won’t forget it.'],
  ],
  guignolParle: [
    ['Ah le cafard ! Va donc le dire à la Mère Fanchon, tu verras ce que ça donne.', 'You snitch! Go on, tell Mother Fanchon, and see what comes of it.'],
    ['Bavard comme une pie de la Croix-Rousse ! Va, va, le café en fera des gorges chaudes.', 'Chatty as a Croix-Rousse magpie! Off you go, the café will have a field day.'],
  ],
  guignol3: [
    ['Mes gones peints ? Chut… enfin, ça dépend de toi maintenant.', 'My painted kids? Shh… well, that’s up to you now.'],
    ['Le peintre se repose. Va donc voir la Mère Fanchon, un de ces jours.', 'The painter is resting. Drop in on Mother Fanchon one of these days.'],
  ],
  fanchonParle: [
    ['Ton gone, il a déjà trois appartements et la mairie lui réclame la taxe sur les logements vacants !', 'Your kid already has three flats, and the town hall wants the empty-homes tax off him!'],
    ['Depuis que t’as parlé, tout le quartier cherche le gone aux deux adresses. Y en a même un qui veut lui louer sa cave !', 'Since you talked, the whole neighbourhood is hunting the kid with two addresses. Someone even wants to rent him their cellar!'],
  ],
  fanchonSecret: [
    ['Guignol t’a laissé une enveloppe. Ça fait trente ans que je le connais, c’est la première fois qu’il ferme quelque chose.', 'Guignol left you an envelope. I’ve known him thirty years, it’s the first time he’s ever kept anything shut.'],
    ['Tiens, une enveloppe de Guignol pour toi. Lui qui a toujours la bouche ouverte, voilà qu’il cachette ses lettres !', 'Here, an envelope from Guignol for you. Him with his mouth always open, and now he’s sealing his letters!'],
  ],
};

// Qui parle, d'après le début de la clé
export const PERSONNAGE = { gaspard: 'bouquiniste', guignol: 'guignol', fanchon: 'patronne' };
const QUI = { gaspard: 'P', guignol: 'N', fanchon: 'F' };
const qui = (cle) => Object.keys(QUI).find((k) => cle.startsWith(k));

// La mine de chacun pendant sa réplique (shared/emotions.js)
export const MINES = {
  gaspard0: 'malice', gaspardYes: 'tendresse', gaspardNo: 'neutre', gaspard1: 'malice', gaspard2: 'surprise',
  guignol2: 'malice', guignolSecret: 'joie', guignolParle: 'colere', guignol3: 'malice',
  fanchonParle: 'rire', fanchonSecret: 'surprise',
};

// Ce que la voix doit DIRE quand l'écrit se prononce mal
const DIT = {
  gaspardYes_0: 'Tiens, je te les prête. Va donc les comparer devant les murs : la Fresque des Lyonnais, quai Saint-Vincent, et le Mur des Canu, à la Croix-Rousse.',
  gaspardYes_1: 'Prends-les, mais tu me les rends pas écornées ! Une à la Fresque des Lyonnais, quai Saint-Vincent, l’autre au Mur des Canu, à la Croix-Rousse.',
  gaspard1_0: 'Alors, ces murs ? La Fresque est quai Saint-Vincent, le Mur des Canu, boulevard des Canu.',
  gaspard2_1: 'Gé, nol ? Moi je vends des livres, pas des devinettes. Va voir du côté du castelet.',
  guignol2_0: 'Gé, nol. Ah ben bravo, Cherloque de la Saône ! C’est moi qui les ai dessinés, ces gones. Tu gardes ça pour toi, ou tu vas cancaner au café ?',
  guignol2_1: 'Fais voir. Gé, nol. Bon, bon, bon. Oui, c’est moi le peintre ! Un gone sur deux murs, ça fait toujours rire. Tu sais tenir ta langue ?',
};

export const TEXTES = Object.fromEntries(Object.entries(REPLIQUES).flatMap(([cle, v]) => v.map(([fr], i) => [`${cle}_${i}`, [QUI[qui(cle)], prononcer(DIT[`${cle}_${i}`] ?? fr)]])));

export const VOIX = {
  P: { nom: 'Monsieur Gaspard', f0: [75, 150], instruct: 'Voix d’homme français de soixante-quinze ans, érudit, douce et légèrement chevrotante, grave, articulation soignée d’ancien professeur. Bouquiniste pince-sans-rire et bienveillant, débit posé, sourire en coin.', ref: 'Bonjour. Je vends des livres au bord de la Saône depuis quarante ans. Asseyez-vous donc, j’ai une histoire pour vous.' },
  N: { nom: 'Guignol', f0: [130, 240], instruct: 'Voix d’homme français d’une quarantaine d’années, comédien marionnettiste, timbre clair, nasillard et haut perché, gouailleur, malicieux et très vivant, accent populaire du vieux Lyon, débit rapide, intonations exagérées de théâtre de Guignol.', ref: 'Salut les gones ! C’est moi, Guignol ! Vous avez pas vu Gnafron ? Il me doit encore un pot, ce sacripant !' },
  F: { nom: 'la Mère Fanchon', f0: [165, 260], instruct: 'Voix de femme française de soixante ans, patronne de bistrot, chaleureuse, un peu rauque, énergique et maternelle, franc-parler, rire dans la voix, débit vif, accent français naturel.', ref: 'Entre donc, ma poule ! Le café est chaud, les bugnes sortent de la friture. Assieds-toi, je te raconte tout.' },
};
