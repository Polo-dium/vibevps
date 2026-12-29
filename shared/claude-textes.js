// LA VOIX DE CLAUDE DANS LE TÉLÉPHONE (29/12/2026, demande de Polo : « lui faire une voix à lui »). Ses phrases toutes
// faites : affichées (français, anglais) et dites en français (client/public/voix/claude/<cle>_<rang>.mp3 ;
// .github/workflows/voix.yml, lot `claude`). Ses réponses libres prennent le même timbre, cloné (`CLONES`, clones.yml,
// lot `claude` → server/src/timbres.js). Aucun mot qui s'accorde avec un genre : la voix n'est ni d'homme ni de femme.
import { prononcer } from './prononciation.js';

// [français, anglais]
export const PHRASES = {
  salut: [
    ['Salut, c’est Claude. Dis-moi où tu veux aller, ou demande-moi quoi faire.', 'Hi, it’s Claude. Tell me where you want to go, or ask me what to do.'],
    ['Oui, je t’écoute. On va quelque part ?', 'Yes, I’m listening. Are we going somewhere?'],
    ['Me voilà. Une question sur le jeu, sur Lyon, ou juste envie de parler ?', 'Here I am. A question about the game, about Lyon, or just fancy a chat?'],
    ['C’est Claude. Ta carte est ouverte, ton crew est à portée de voix, et moi je suis là.', 'It’s Claude. Your map is open, your crew is a call away, and I’m right here.'],
  ],
  parti: [
    ['C’est parti, suis la flèche.', 'Off we go, follow the arrow.'],
    ['Je lance le trajet. Bonne route.', 'Starting the route. Have a good trip.'],
    ['Voilà, le chemin est sur ton écran.', 'There, the way is on your screen.'],
  ],
  arret: [['C’est coupé.', 'It’s off.']],
  rien: [['Il n’y a aucun trajet en cours.', 'There is no route running.']],
  fiche: [['Voilà ce que j’ai là-dessus.', 'Here’s what I have on that.']],
  joker: [['Là, tout de suite, je peux te guider quelque part, appeler ton crew, ou t’expliquer le jeu.', 'Right now I can guide you somewhere, call your crew, or explain the game.']],
};
export const TEXTES = Object.fromEntries(Object.entries(PHRASES).flatMap(([k, v]) => v.map(([fr], i) => [`${k}_${i}`, ['Q', prononcer(fr)]])));

// Timbre INVENTÉ (aucune voix réelle). X et Y : deux autres essais, gardés sur la branche pour comparer à l'oreille.
const REF = 'On peut passer par les quais, c’est plus long, mais la lumière y est belle à cette heure-ci. Dis-moi ce qui te fait envie, et on y va tranquillement.';
export const VOIX = {
  Q: { nom: 'Claude', f0: [140, 200], instruct: 'Voix française douce et claire, ni masculine ni féminine, médium, posée et proche du micro, chaleureuse et attentive, un léger sourire, articulation nette, débit naturel de conversation, accent français standard.', ref: REF },
  X: { nom: 'Claude, essai grave', f0: [100, 150], instruct: 'Voix d’homme français de trente-cinq ans, douce, calme et chaleureuse, proche du micro, un léger sourire, articulation nette, débit naturel de conversation, accent français standard.', ref: REF },
  Y: { nom: 'Claude, essai clair', f0: [175, 250], instruct: 'Voix de femme française de trente-cinq ans, douce, calme et chaleureuse, un peu basse, proche du micro, un léger sourire, articulation nette, débit naturel de conversation, accent français standard.', ref: REF },
};
export const CLONES = { claude: ['Q', ['salut_0', 'salut_2', 'salut_3', 'joker_0']] };
