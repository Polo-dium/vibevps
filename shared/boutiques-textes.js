// LES BOUTIQUES (28/12/2026) : ce que disent les vendeurs. Seule source, affichée (français, anglais) et dite
// (français, client/public/voix/boutiques/<cle>_<rang>.mp3 ; .github/workflows/voix.yml, lot `boutiques`).
// Personnages et enseignes inventés. [français, anglais, mine]
import { VOIX as PNJ } from './pnj-textes.js';
import { prononcer } from './prononciation.js';

export const VENDEURS = {
  mode: { nom: 'Colette, de la Friperie des Pentes', emoji: '👗', timbre: 'marchande', voix: 'O', avatar: 'female_adult_02' },
  wagdo: { nom: 'Kevin-Édouard, équipier du Wagdo', emoji: '🍔', timbre: 'supporter', voix: 'K', avatar: 'male_adult_02' },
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
};
export const VOIX = Object.fromEntries(['O', 'K', 'P', 'M'].map((k) => [k, PNJ[k]]));
const cle = (k) => VENDEURS[k.split('_')[0]].voix;
export const TEXTES = Object.fromEntries(Object.entries(REPLIQUES).flatMap(([k, l]) => l.map(([fr], i) => [`${k}_${i}`, [cle(k), prononcer(fr)]])));
