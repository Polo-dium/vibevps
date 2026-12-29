// LES BOUTIQUES (28/12/2026) : ce que disent les vendeurs. Seule source, affichée (français, anglais) et dite
// (français, client/public/voix/boutiques/<cle>_<rang>.mp3 ; .github/workflows/voix.yml, lot `boutiques`).
// Personnages et enseignes inventés. [français, anglais, mine]
import { VOIX as PNJ } from './pnj-textes.js';
import { prononcer } from './prononciation.js';

export const VENDEURS = {
  mode: { nom: 'Colette, de la Friperie des Pentes', emoji: '👗', timbre: 'marchande', voix: 'O', avatar: 'female_adult_02' },
  wagdo: { nom: 'Kevin-Édouard, équipier du Wagdo', emoji: '🍔', timbre: 'supporter', voix: 'K', avatar: 'male_adult_06' },
  couteaux: { nom: 'Monsieur Fillon, coutelier', emoji: '🔪', timbre: 'bouquiniste', voix: 'P', avatar: 'male_adult_03' },
  musique: { nom: 'Gratien, luthier', emoji: '🎸', timbre: 'conducteur', voix: 'M', avatar: 'male_adult_05' },
};
export const REPLIQUES = {
  mode_salut: [
    ['Entrez, entrez ! Regardez, touchez, essayez, ici on ne mord pas.', 'Come in, come in! Look, touch, try things on, nobody bites here.', 'joie'],
    ['Oh, vous, il vous faut quelque chose. Je ne dis pas quoi, mais il vous faut quelque chose.', 'Oh, you need something. I won’t say what, but you need something.', 'malice'],
    ['Bonjour mon petit ! La cabine est au fond, le miroir est honnête.', 'Hello my dear! The fitting room is at the back, and the mirror is honest.', 'tendresse'],
  ],
  mode_porte: [
    ['Ah, là, tout de suite, on respire !', 'Ah, now that’s better already!', 'joie'],
    ['Ça vous fait une allure folle. Gardez-la, c’est la maison qui offre.', 'That looks fantastic on you. Keep it, it’s on the house.', 'joie'],
    ['Avec ça, même les pigeons de Bellecour vont se retourner.', 'With that, even the Bellecour pigeons will turn around.', 'malice'],
  ],
  wagdo_salut: [
    ['Bienvenue chez Wagdo, je peux prendre votre commande ? Dites oui, c’est mon premier jour.', 'Welcome to Wagdo, may I take your order? Say yes, it’s my first day.', 'joie'],
    ['Bonjour ! Alors, le doubleu, c’est pour dire waouh. Enfin, c’est ce qu’on nous a dit en formation.', 'Hello! So, the W stands for wow. Well, that’s what they told us in training.', 'malice'],
    ['Bonjour bonjour ! Un menu Grand Gone, comme tout le monde ?', 'Hello hello! One Big Gone meal, like everybody?', 'joie'],
  ],
  wagdo_pret: [
    ['Commande prête ! Attention, c’est chaud. Enfin, c’était chaud.', 'Order ready! Careful, it’s hot. Well, it was hot.', 'joie'],
    ['Et voilà ! La sauce est secrète. Même nous, on ne sait pas.', 'Here you go! The sauce is a secret. Even we don’t know.', 'malice'],
    ['Votre plateau ! Le patron dit que ce n’est pas une copie. Il le dit beaucoup.', 'Your tray! The boss says it’s not a copy. He says it a lot.', 'malice'],
  ],
  couteaux_salut: [
    ['Bonjour. Prenez votre temps. Un couteau, on le choisit pour la vie.', 'Good day. Take your time. You choose a knife for life.', 'tendresse'],
    ['Ah, un amateur. Regardez avec les yeux, d’abord. Avec les doigts, ensuite. Vous avez bien dix doigts ? Bon.', 'Ah, an enthusiast. Look with your eyes first. Then with your fingers. You do have ten fingers? Good.', 'malice'],
  ],
  couteaux_pris: [
    ['Belle lame. Doucement avec les pouces.', 'Fine blade. Mind your thumbs.', 'fierte'],
    ['Celui-là, il tourne tout seul dans la main. Entraînez-vous loin de la vaisselle.', 'That one spins by itself in your hand. Practise away from the crockery.', 'malice'],
  ],
  musique_salut: [
    ['Bonjour ! Ne faites pas attention à la sciure. Vous jouez, ou vous rêvez de jouer ?', 'Hello! Never mind the sawdust. Do you play, or do you dream of playing?', 'joie'],
    ['Entrez ! Le piano est accordé, le voisin est prévenu.', 'Come in! The piano is tuned, and the neighbour has been warned.', 'malice'],
  ],
  musique_pris: [
    ['Prenez-la. Une guitare au mur, c’est une guitare qui s’ennuie.', 'Take it. A guitar on the wall is a bored guitar.', 'tendresse'],
    ['Et si on vous demande un morceau connu, dites que vous improvisez.', 'And if they ask for a famous tune, say you’re improvising.', 'malice'],
  ],
  // DEMANDES RECONNUES (boutiques-demandes.js) : il répond et montre l'endroit
  couteaux_voir: [
    ['Les lames sont au mur, des deux côtés. Et les plus belles, dans la vitrine, juste là.', 'The blades are on the wall, both sides. And the finest ones are in the case, right there.', 'fierte'],
    ['Regardez la vitrine du milieu. Il y en a une qui vous attend, je le sens.', 'Look at the case in the middle. One of them is waiting for you, I can feel it.', 'malice'],
  ],
  couteaux_sertir: [
    ['Des cristaux ? Posez tout ça au comptoir, on va faire du joli.', 'Crystals? Put them on the counter, we’ll make something lovely.', 'joie'],
    ['Ah, du cristal de Chamonix ! Venez au comptoir. Une lame, une pierre, et ne me pressez pas.', 'Ah, Chamonix crystal! Come to the counter. One blade, one stone, and don’t rush me.', 'fierte'],
  ],
  couteaux_vide: [
    ['Vos poches sont vides. Les cristaux, ça se cherche là-haut, à Chamonix, dans les fentes de la roche.', 'Your pockets are empty. Crystals are found up there, in Chamonix, in the cracks of the rock.', 'tendresse'],
    ['Sans pierre, je ne sertis que du vent. Montez à Chamonix, et revenez me voir.', 'With no stone, I can only set thin air. Go up to Chamonix, then come back to me.', 'malice'],
  ],
  couteaux_prise: [
    ['Donnez-moi ça. Je passe derrière, j’en ai pour une minute.', 'Give me that. I’m going to the back, it’ll take a minute.', 'fierte'],
    ['Belle pierre. Ne touchez à rien, je reviens.', 'Fine stone. Don’t touch anything, I’ll be back.', 'malice'],
    ['Bien. Si vous entendez un juron, c’est que ça avance.', 'Good. If you hear me swear, it means it’s coming along.', 'malice'],
  ],
  couteaux_rendu: [
    ['Et voilà. Elle ne coupera pas mieux, mais on vous regardera autrement.', 'There you go. It won’t cut any better, but people will look at you differently.', 'fierte'],
    ['Sertie à la main. Si la pierre tombe, c’est que vous avez tapé trop fort.', 'Set by hand. If the stone falls out, you hit something too hard.', 'malice'],
    ['Tenez. Faites-la tourner à la lumière, vous m’en direz des nouvelles.', 'Here. Turn it in the light, and tell me what you think.', 'joie'],
  ],
  couteaux_adieu: [
    ['Au revoir. Et rangez-moi ça dans une poche, on n’est pas au cirque.', 'Goodbye. And put that away in a pocket, this isn’t the circus.', 'malice'],
    ['Bonne route. Une lame, ça s’essuie avant de se ranger.', 'Safe travels. Always wipe a blade before you put it away.', 'tendresse'],
  ],
  mode_voir: [
    ['Tout au fond, l’estrade et le miroir ! Montez, je vous trouve quelque chose.', 'Right at the back, the platform and the mirror! Step up, I’ll find you something.', 'joie'],
    ['Allez vers le miroir, mon petit. Il ne ment jamais, le pauvre.', 'Go to the mirror, my dear. It never lies, poor thing.', 'malice'],
  ],
  mode_adieu: [
    ['Au revoir mon petit ! Et tenez-vous droit, ça ne coûte rien.', 'Goodbye my dear! And stand up straight, it’s free.', 'tendresse'],
  ],
  wagdo_voir: [
    ['Pour commander, c’est la borne, là ! Moi je n’ai pas encore le droit de toucher à la caisse.', 'To order, use the kiosk, over there! I’m not allowed to touch the till yet.', 'joie'],
    ['La borne, juste là. Appuyez fort, elle est un peu susceptible.', 'The kiosk, right there. Press hard, it’s a bit touchy.', 'malice'],
  ],
  wagdo_adieu: [
    ['Au revoir, et merci d’avoir choisi Wagdo ! J’ai bien dit la phrase ?', 'Goodbye, and thank you for choosing Wagdo! Did I get the line right?', 'joie'],
  ],
  musique_voir: [
    ['Les guitares sont au mur. Décrochez, elles n’attendent que ça.', 'The guitars are on the wall. Take one down, that’s all they want.', 'joie'],
    ['Là, au mur. Prenez celle qui vous regarde.', 'There, on the wall. Take the one that’s looking at you.', 'malice'],
  ],
  musique_piano: [
    ['Le piano, là. Doucement sur les graves, le voisin dort.', 'The piano, over there. Easy on the low notes, the neighbour is asleep.', 'malice'],
  ],
  musique_adieu: [
    ['Au revoir ! Et jouez fort, c’est comme ça qu’on se fait des amis.', 'Goodbye! And play loud, that’s how you make friends.', 'joie'],
  ],
};
export const VOIX = Object.fromEntries(['O', 'K', 'P', 'M'].map((k) => [k, PNJ[k]]));
const cle = (k) => VENDEURS[k.split('_')[0]].voix;
export const TEXTES = Object.fromEntries(Object.entries(REPLIQUES).flatMap(([k, l]) => l.map(([fr], i) => [`${k}_${i}`, [cle(k), prononcer(fr)]])));
