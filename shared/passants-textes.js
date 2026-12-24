// CE QUE DISENT LES PASSANTS (23/12/2026) : petites phrases ENREGISTRÉES, par
// timbre (shared/passants.js dit qui parle avec lequel). Seule source : la bulle les
// affiche, tools/voix/generer.py en fait client/public/voix/passants/<voix>_<rang>.mp3.
// Changer un texte = régénérer sa voix ; en ajouter EN FIN de liste d'un timbre
// (le rang est le nom du fichier). tools/test-voix-passants.mjs compare.
import { VOIX as PNJ } from './pnj-textes.js';
import { prononcer } from './prononciation.js';

// Moment : jour, nuit, pluie, fuite (on l'a touché), abord (tu viens lui parler)
export const PHRASES = {
  patron: [
    ['jour', 'Midi passé et toujours pas à table, c’est pas sérieux.'],
    ['jour', 'Je connais un petit bouchon, tu m’en diras des nouvelles.'],
    ['jour', 'Ça monte, ces rues, ça monte, et jamais ça redescend.'],
    ['jour', 'Encore des travaux ! Quelle gabegie, mon pauvre.'],
    ['nuit', 'Allez, un dernier pot et je rentre.'],
    ['nuit', 'Regarde-moi cette basilique, toute dorée. Ça, c’est chez nous.'],
    ['pluie', 'Quel temps de chien ! Autant rester au comptoir.'],
    ['pluie', 'Et voilà, le parapluie est resté à la maison.'],
    ['fuite', 'Eh ! Mais ça va pas la tête ?'],
    ['abord', 'Oui ? C’est pour moi ?', 'Yes? You want me?', 'surprise'],
    ['abord', 'Je t’écoute, dis-moi tout.', 'I’m listening, tell me everything.', 'joie'],
    ['abord', 'Tu cherches ton chemin, toi.', 'You’re looking for your way, aren’t you.', 'malice'],
  ],
  patronne: [
    ['jour', 'Mon Dieu, mes bugnes sont au four !'],
    ['jour', 'Il marche bien vite, celui-là. Il va rater la vue.'],
    ['jour', 'J’ai vu passer un Vélo’v sans personne dessus. Sans personne !'],
    ['jour', 'Tiens, ils ont encore changé la vitrine.'],
    ['nuit', 'Allez, au lit, tout le monde ! Moi la première.'],
    ['nuit', 'La ville est jolie, le soir. On lui pardonne tout.'],
    ['pluie', 'Ma mise en plis ! Elle était toute fraîche !'],
    ['pluie', 'Couvrez-vous, mes petits, vous allez attraper la mort !'],
    ['fuite', 'Au secours ! Il est devenu fou !'],
    ['abord', 'Oui, mon petit ? Qu’est-ce qui t’arrive ?', 'Yes, my dear? What’s the matter?', 'tendresse'],
    ['abord', 'Ah, enfin quelqu’un de poli.', 'Ah, somebody polite at last.', 'joie'],
    ['abord', 'Vite alors, on m’attend !', 'Quickly then, I’m expected!', 'malice'],
  ],
  bouquiniste: [
    ['jour', 'De mon temps, on prenait celui de regarder.'],
    ['jour', 'Tiens, cette façade. Je ne l’avais jamais remarquée.'],
    ['jour', 'Deux fleuves pour une seule ville, quel luxe.'],
    ['jour', 'Je marche lentement, mais j’arrive toujours.'],
    ['nuit', 'Les pavés sont plus bavards la nuit.'],
    ['nuit', 'Il se fait tard. Même Louis Quatorze a l’air fatigué.'],
    ['pluie', 'Un peu d’eau n’a jamais fait de mal à la pierre.'],
    ['pluie', 'Voilà la Saône qui nous tombe dessus.'],
    ['fuite', 'Mais enfin ! En voilà des manières !'],
    ['abord', 'Plaît-il ?', 'I beg your pardon?', 'surprise'],
    ['abord', 'Bonjour. Je vous en prie, j’ai tout mon temps.', 'Good day. Please, I have all the time in the world.', 'tendresse'],
    ['abord', 'Ah, un peu de conversation ! Volontiers.', 'Ah, a little conversation! Gladly.', 'joie'],
  ],
  guide: [
    ['jour', 'Attends, deux secondes, je prends une photo.'],
    ['jour', 'On dit qu’il y a un passage secret juste derrière.'],
    ['jour', 'Je suis en retard, je suis en retard !'],
    ['jour', 'On se retrouve sous la queue du cheval, comme d’habitude ?'],
    ['nuit', 'Oh, regarde, toutes les fenêtres s’allument !'],
    ['nuit', 'Je rentre à pied, c’est trop beau.'],
    ['pluie', 'Oh non, mes chaussures !'],
    ['pluie', 'Au moins, les flaques font de jolis reflets.'],
    ['fuite', 'Mais arrête ! À l’aide !'],
    ['abord', 'Salut ! On se connaît ?', 'Hi! Do we know each other?', 'surprise'],
    ['abord', 'Oui, bien sûr, qu’est-ce qu’il y a ?', 'Yes, of course, what is it?', 'joie'],
    ['abord', 'Ça tombe bien, j’avais envie de parler.', 'Good timing, I felt like talking.', 'joie'],
  ],
  conducteur: [
    ['jour', 'Il paraît que ça mord, du côté de la passerelle.'],
    ['jour', 'Y a plus de saisons, y a plus de places, y a plus rien.'],
    ['jour', 'Je m’assois cinq minutes. Enfin, une heure.'],
    ['jour', 'Mes genoux connaissent toutes les montées de cette ville.'],
    ['nuit', 'Bon, moi je rentre, la soupe refroidit.'],
    ['nuit', 'C’est calme. J’aime bien quand c’est calme.'],
    ['pluie', 'Il pleut. Évidemment, il pleut.'],
    ['pluie', 'Les poissons, eux, ils se plaignent pas.'],
    ['fuite', 'Oh là, oh là ! Du calme !'],
    ['abord', 'Mouais. C’est à quel sujet ?', 'Hmm. What’s this about?', 'neutre'],
    ['abord', 'Tiens, on me parle, à moi.', 'Well, somebody’s talking to me.', 'surprise'],
    ['abord', 'Vas-y, je t’écoute. J’ai rien d’autre à faire.', 'Go on, I’m listening. I’ve nothing else to do.', 'malice'],
  ],
  supporter: [
    ['jour', 'Attends, t’as vu la voiture qui vient de passer ?'],
    ['jour', 'Je te jure, y avait un mec en jetpack au-dessus des toits.'],
    ['jour', 'Franchement, la meilleure ville du monde.'],
    ['jour', 'J’ai trop faim, on se fait un truc ?'],
    ['nuit', 'On va où, maintenant ? La nuit commence !'],
    ['nuit', 'Trop beau, toutes ces lumières.'],
    ['pluie', 'Vas-y, cours, on est trempés !'],
    ['pluie', 'Et la météo, elle avait dit quoi ? Grand soleil !'],
    ['fuite', 'Wow wow wow ! T’es sérieux, là ?'],
    ['abord', 'Ouais, salut ! Ça va ?', 'Yeah, hi! You all right?', 'joie'],
    ['abord', 'Hein ? Pardon, j’écoutais de la musique.', 'Huh? Sorry, I was listening to music.', 'surprise'],
    ['abord', 'Vas-y, dis-moi, je suis en pause.', 'Go ahead, tell me, I’m on a break.', 'joie'],
  ],
  marchand: [
    ['jour', 'Les quenelles, c’est sauce Nantua, et puis c’est tout !'],
    ['jour', 'Lève un peu la tête, regarde-moi ces toits !'],
    ['jour', 'Je file aux Halles, avant qu’il y ait plus rien !'],
    ['jour', 'Celui qui a dessiné cette rue n’a jamais eu de poussette.'],
    ['nuit', 'Quelle soirée ! On dormira demain.'],
    ['nuit', 'Encore une fenêtre allumée. Un qui travaille tard.'],
    ['pluie', 'Allez, à l’abri, sous le store, vite !'],
    ['pluie', 'Ça mouille, ça mouille, et ça mouille encore !'],
    ['fuite', 'Hé ! Touche pas à ça, malheureux !'],
    ['abord', 'Bonjour bonjour ! Qu’est-ce que je peux faire pour toi ?', 'Hello, hello! What can I do for you?', 'joie'],
    ['abord', 'Ah, un curieux ! J’aime ça.', 'Ah, somebody curious! I like that.', 'malice'],
    ['abord', 'Oui ? Parle un peu plus fort, avec ce bruit !', 'Yes? Speak up a little, with all this noise!', 'surprise'],
  ],
  marchande: [
    ['jour', 'Et ne me dis pas que c’est loin, c’est à deux ponts !'],
    ['jour', 'Oh, il est mignon, ce petit immeuble.'],
    ['jour', 'Trois rendez-vous ce matin, et pas un à l’heure.'],
    ['jour', 'Tu goûteras ma tarte aux pralines, après on reparlera.'],
    ['nuit', 'Allez, on rentre, il y a école demain.'],
    ['nuit', 'Il faudrait que je dorme, un jour.'],
    ['pluie', 'Et mon linge qui sèche au balcon !'],
    ['pluie', 'C’est rien, trois gouttes ! Bon, trois mille.'],
    ['fuite', 'Non mais dis donc ! Police !'],
    ['abord', 'Oui, qu’est-ce qu’il te faut ?', 'Yes, what do you need?', 'neutre'],
    ['abord', 'Toi, tu as quelque chose à me demander.', 'You’ve got something to ask me.', 'malice'],
    ['abord', 'Bonjour ! Marche avec moi, on discute. Ou plutôt non, on s’arrête.', 'Hello! Walk with me, we’ll chat. Actually no, let’s stop.', 'joie'],
  ],
};

export const QUI = { patron: 'D', patronne: 'F', bouquiniste: 'P', guide: 'L', conducteur: 'M', supporter: 'K', marchand: 'J', marchande: 'O' };
export const TEXTES = Object.fromEntries(Object.entries(PHRASES).flatMap(([v, l]) => l.map(([, fr], i) => [`${v}_${i}`, [QUI[v], prononcer(fr)]])));
export const VOIX = Object.fromEntries(Object.values(QUI).map((k) => [k, PNJ[k]]));

// Rang d'une phrase pour ce moment, jamais la même que la dernière… sauf quand
// il n'y en a qu'une (« fuite » : une par timbre).
export function tirer(voix, moment, derniere, hasard = Math.random()) {
  const rangs = PHRASES[voix].map((_, i) => i).filter((i) => PHRASES[voix][i][0] === moment);
  const choix = rangs.length > 1 ? rangs.filter((i) => i !== derniere) : rangs;
  return choix[Math.floor(hasard * choix.length)];
}
