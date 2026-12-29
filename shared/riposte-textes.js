// Ce que disent et ce qu'affiche LA RIPOSTE LYONNAISE (shared/riposte.js). Écrites seulement : aucune voix enregistrée
// pour les gones armés (les agents, eux, ont celles de police-textes.js). [français, anglais].
export const RIPOSTE = {
  degaine: [
    ['Oh ! Tu fais quoi, là ? Nous aussi, on sait jouer.', 'Hey! What do you think you’re doing? Two can play.'],
    ['On ne tire pas sur les gens d’ici, gone !', 'Nobody shoots at our people, kid!'],
    ['Ma grand-mère m’avait dit de la garder sur moi.', 'Grandma always told me to keep it on me.'],
    ['Planquez-vous ! Je m’en occupe !', 'Take cover! I’ve got this!'],
    ['Tu t’es trompé de quartier, toi.', 'You picked the wrong neighbourhood.'],
  ],
  couvert: [
    ['Je suis à l’abri ! Enfin, je crois !', 'I’m in cover! I think!'],
    ['Tourne-le ! Tourne-le par la droite !', 'Go round! Round the right side!'],
    ['Il bouge pas ! Continue, il bouge pas !', 'He’s not moving! Keep going!'],
  ],
  lache: [
    ['C’est bon, c’est bon ! Je pose tout !', 'All right, all right! I’m putting it down!'],
    ['J’ai rendez-vous, moi ! Je m’en vais !', 'I’ve got an appointment! I’m off!'],
  ],
  pousse: [
    ['Alors, on fait moins le malin !', 'Not so clever now, are we!'],
    ['Surprise !', 'Surprise!'],
    ['Par terre ! On discute mieux par terre !', 'Down you go! We talk better down there!'],
  ],
  arrache: [
    ['Donne-moi ça !', 'Give me that!'],
    ['Confisqué !', 'Confiscated!'],
    ['C’est pas un jouet, ça !', 'That’s not a toy!'],
  ],
  degage: [['Aïe, mon nez !', 'Ow, my nose!'], ['Il a de la ressource, le gone…', 'This kid’s got some fight…']],
  police: [['Police ! Pose cette arme !', 'Police! Drop the weapon!']],
  gendarme: [
    ['Gendarmerie ! Dernière sommation !', 'Gendarmerie! Final warning!'],
    ['Progression par binôme ! Couvre-moi !', 'Move in pairs! Cover me!'],
  ],
};

// l'annonce de chaque niveau
export const ANNONCE = [null,
  ['👀 Des gones sortent leur arme. Bouge, et surveille ton dos.', '👀 Some locals are pulling out guns. Keep moving, and watch your back.'],
  ['🚓 La police municipale arrive.', '🚓 The local police are on their way.'],
  ['🚐 Les gendarmes montent en ligne, mieux armés.', '🚐 The gendarmes are moving in, better armed.'],
  ['🚁 L’hélicoptère te cherche. Reste sous les toits.', '🚁 The helicopter is looking for you. Stay under cover.'],
  ['🛡️ Ils ont sorti les chars. Oui, les vrais.', '🛡️ They’ve called in the tanks. Yes, real ones.'],
];
export const FIN = {
  seme: ['🤫 Ils ont perdu ta trace. La ville respire.', '🤫 They lost you. The city can breathe.'],
  gagne: ['🏳️ Les chars rentrent au dépôt. Lyon te laisse tranquille… pour aujourd’hui.', '🏳️ The tanks are heading back. Lyon is letting you off… for today.'],
};

// L'ÉCRAN DE MORT : [titre, dessous], français puis anglais
export const MORTS = {
  gone: [
    ['Tombé sous la riposte lyonnaise', 'On ne tire pas sur les gones.', 'Fallen to the Lyon backlash', 'Nobody shoots at the locals.'],
    ['Rappelé à l’ordre par le quartier', 'Le quartier n’a pas attendu la police.', 'Put in your place by the neighbourhood', 'The neighbourhood didn’t wait for the police.'],
    ['Lyon t’a rendu la monnaie', 'Au centime près.', 'Lyon paid you back', 'To the last cent.'],
  ],
  costaud: [
    ['Corrigé à la lyonnaise', 'Il était juste derrière toi.', 'Taught a lesson, Lyon style', 'He was right behind you.'],
    ['La rue a eu le dernier mot', 'La prochaine fois, ne reste pas planté là.', 'The street had the last word', 'Next time, don’t just stand there.'],
    ['Raccompagné par la population', 'Très poliment, au début.', 'Shown out by the locals', 'Very politely, at first.'],
  ],
  police: [
    ['Fin de la cavale', 'La police municipale a noté ton nom.', 'End of the run', 'The local police wrote down your name.'],
    ['Arrêt définitif', 'Et le stationnement était payant.', 'Final stop', 'And the parking wasn’t free.'],
  ],
  gendarme: [['Encerclé', 'Les gendarmes avaient bouclé la rue.', 'Surrounded', 'The gendarmes had sealed off the street.']],
  helico: [['Repéré d’en haut', 'Il fallait passer par les traboules.', 'Spotted from above', 'You should have taken the traboules.']],
  char: [
    ['Un char Leclerc, rien que pour toi', 'Quel honneur, quand même.', 'A Leclerc tank, all for you', 'Quite an honour, really.'],
    ['Lyon a sorti l’artillerie', 'Il fallait lâcher l’affaire au niveau quatre.', 'Lyon brought out the artillery', 'You should have quit at level four.'],
  ],
};
