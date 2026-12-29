// LES ARTISTES DE LA RUE (28/12/2026, demande de Polo) : la statue vivante à qui l'on donne des pièces
// et qui finit par filer s'acheter une quille de rouge, le guitariste, le trio. Seule source des
// répliques, affichées (français, anglais) et dites (français) : action voix.yml (lot « artistes »)
// → branche `voix-artistes` → client/public/voix/artistes/, sans les `ref_*`. Changer un texte =
// refaire sa voix (tools/test-artistes.mjs compare).
import { prononcer } from './prononciation.js';

// moment → [qui, français, anglais, mine]
export const ARTISTES = {
  repos: [ // on s'approche de la statue
    ['B', 'Psst. Une petite pièce, et je bouge un sourcil.', 'Psst. One little coin, and I’ll move an eyebrow.', 'malice'],
    ['B', 'Je suis en bronze. Enfin, jusqu’à la douche.', 'I’m made of bronze. Well, until I shower.', 'neutre'],
    ['B', 'Le Roi, en face, il ne bouge même pas quand on paie.', 'The King over there won’t move even if you pay him.', 'fierte'],
  ],
  piece: [ // une réplique par pièce, DANS L'ORDRE : de plus en plus fou (gestes : world/statueVivante.js)
    ['B', 'Merci.', 'Thank you.', 'neutre'],
    ['B', 'Oh ! Encore une ! Attention, je lève le bras.', 'Oh! Another one! Careful, I’m raising my arm.', 'surprise'],
    ['B', 'C’est super, ça ! Regarde bien : mon meilleur profil.', 'That’s great! Look closely: my best side.', 'fierte'],
    ['B', 'Ah, là, on me parle ! Je fais le cheval, maintenant.', 'Now you’re talking! Time to be the horse.', 'joie'],
    ['B', 'Génial ! La statue qui danse, messieurs-dames !', 'Brilliant! The dancing statue, ladies and gentlemen!', 'joie'],
    ['B', 'Je ne sens plus mes jambes ! C’est normal, elles sont en bronze !', 'I can’t feel my legs! Of course not, they’re bronze!', 'surprise'],
    ['B', 'Ne m’arrêtez plus ! La toupie royale !', 'Don’t stop me now! The royal spinning top!', 'joie'],
    ['B', 'Attends, attends. Je recompte.', 'Wait, wait. Let me count again.', 'malice'],
  ],
  depart: [
    ['B', 'C’est bon, je peux aller m’acheter une quille de rouge, ciao !', 'That’s it, I can go and buy myself a bottle of red, ciao!', 'joie'],
  ],
  course: [
    ['B', 'Poussez-vous ! La statue est pressée !', 'Make way! Statue in a hurry!', 'joie'],
    ['B', 'Chaud devant ! C’est du bronze !', 'Coming through! This is solid bronze!', 'joie'],
  ],
  retour: [
    ['B', 'Me revoilà. Il était très bon.', 'I’m back. It was very good.', 'tendresse'],
    ['B', 'Hop, on reprend la pose. Personne n’a rien vu.', 'There, back in position. Nobody saw a thing.', 'malice'],
  ],
  tir: [
    ['B', 'Eh ! On ne tire pas sur les œuvres d’art !', 'Hey! No shooting at works of art!', 'colere'],
  ],
  guitare: [ // une pièce dans l'étui du guitariste
    ['G', 'Merci, c’est gentil. Celle-là, je l’ai écrite sur les quais.', 'Thanks, that’s kind. I wrote this one down by the river.', 'tendresse'],
    ['G', 'Merci à toi. Reste un peu, le meilleur arrive.', 'Thank you. Stay a while, the best bit’s coming.', 'joie'],
  ],
  trio: [
    ['A', 'Merci pour l’orchestre ! On partage en trois.', 'Thanks from the orchestra! We split it three ways.', 'joie'],
    ['A', 'Oh, merci ! Allez, encore un tour de valse !', 'Oh, thank you! Come on, one more waltz!', 'joie'],
  ],
};
export const TEXTES = Object.fromEntries(Object.entries(ARTISTES).flatMap(([k, v]) => v.map(([qui, fr], i) => [`${k}_${i}`, [qui, prononcer(fr)]])));
export const VOIX = {
  B: { nom: 'Fernand, la statue vivante', f0: [95, 200], instruct: 'Voix d’homme français de quarante-cinq ans, comédien de rue, gouailleuse et chaleureuse, un peu éraillée, malicieuse, qui passe du murmure complice à l’enthousiasme débordant, débit vivant, accent français naturel.', ref: 'Approchez, approchez ! Je ne bouge pas, je ne respire pas, et pourtant je vous vois tous. Une petite pièce, et je vous montre.' },
  G: { nom: 'Élio, le guitariste', f0: [95, 180], instruct: 'Voix de jeune homme français de trente ans, douce, posée, un peu timide, souriante et sincère, débit tranquille, accent français naturel.', ref: 'Bonjour. Je joue ici presque tous les jours, quand il ne pleut pas. Les gens s’arrêtent, on discute, c’est bien.' },
  A: { nom: 'Margot, l’accordéoniste', f0: [170, 300], instruct: 'Voix de femme française de trente-cinq ans, joyeuse, franche, pétillante, qui parle fort pour couvrir la musique, débit entraînant, accent français naturel.', ref: 'Allez, on se rapproche ! Lui, c’est la contrebasse, elle, c’est le violon, et moi je fais tout le reste, c’est-à-dire du bruit.' },
};
