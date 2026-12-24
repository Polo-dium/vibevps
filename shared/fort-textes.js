// LE FORT DES GONES : tout ce qui s'y dit (24/12/2026). Seule source des répliques écrites, affichées
// (français, anglais) et dites (français) : .github/workflows/voix-fort.yml → branche `voix-fort` →
// client/public/voix/fort/. Fort, personnages et histoire entièrement inventés.
//   SCENES  : répliques qui se suivent   [qui, français, anglais, mine]
//   SALUTS  : le bonjour de chacun, avant une causette libre (jamais deux fois le même d'affilée)
// Ajouter une scène : une entrée ici, puis `jouer('ma_scene')` (client/src/world/fort/histoire.js).
import { prononcer } from './prononciation.js';
import { VOIX as PNJ } from './pnj-textes.js';

export const GENS = {
  mornant: { nom: 'Adjudant-chef Mornant', emoji: '🪖', voix: 'A', timbre: 'mornant' },
  brindas: { nom: 'Commandante Brindas', emoji: '🎖️', voix: 'I', timbre: 'brindas' },
  zita: { nom: 'Zita, mécanicienne', emoji: '🔧', voix: 'Z', timbre: 'zita' },
  octave: { nom: 'Octave, radariste', emoji: '📡', voix: 'K', timbre: 'supporter' },
  vernaison: { nom: 'Professeur Vernaison', emoji: '🧪', voix: 'P', timbre: 'bouquiniste' },
  soucieu: { nom: 'Docteur Soucieu', emoji: '🩺', voix: 'M', timbre: 'conducteur' },
};

export const SCENES = {
  // --- prologue : « Le visiteur » ---------------------------------------------------------------
  sas: [
    ['mornant', 'Halte-là ! Ah, un gone. Ça va, respire. Adjudant-chef Mornant, je garde cette porte, et la cafetière.', 'Halt! Oh, a gone. It’s fine, breathe. Warrant Officer Mornant. I guard this door, and the coffee pot.', 'surprise'],
    ['mornant', 'Officiellement, ici, il n’y a rien. Une boule pour la météo, et des champignons. Retiens bien : des champignons.', 'Officially, there is nothing here. A ball for the weather, and mushrooms. Remember: mushrooms.', 'malice'],
    ['mornant', 'Tiens, ton badge. La commandante Brindas t’attend en bas. Le monte-charge est tout au fond.', 'Here, your badge. Commander Brindas is waiting for you below. The lift is at the far end.', 'joie'],
  ],
  refus: [['mornant', 'Eh, oh ! Sans badge, la porte ne bouge pas. Viens me voir au comptoir.', 'Hey! No badge, no door. Come and see me at the desk.', 'colere']],
  mission: [
    ['brindas', 'Approche. Commandante Irène Brindas. Bienvenue au fort des Gones.', 'Come closer. Commander Irène Brindas. Welcome to Fort des Gones.', 'neutre'],
    ['brindas', 'Tu as vu ce qui sort dans les rues de Lyon, certaines nuits. Nous, on les compte, avec la boule, là-haut.', 'You’ve seen what comes out in the streets of Lyon, some nights. We count them, with the ball up there.', 'neutre'],
    ['brindas', 'Et depuis trois nuits, ils sont de plus en plus nombreux. Avant ce soir, je veux un fort en ordre de marche.', 'And for three nights now, there have been more and more. Before tonight, I want this fort ready.', 'tristesse'],
    ['brindas', 'Trois choses à vérifier. La boule, avec Octave. Le hangar, avec Zita. Et le laboratoire du professeur Vernaison. Dans l’ordre que tu veux.', 'Three things to check. The ball, with Octave. The hangar, with Zita. And Professor Vernaison’s laboratory. In any order you like.', 'fierte'],
  ],
  relance: [['brindas', 'Il reste du travail. La boule, le hangar, le laboratoire. Reviens quand tout est au vert.', 'There is work left. The ball, the hangar, the laboratory. Come back when everything is green.', 'neutre']],
  // la boule
  radar: [
    ['octave', 'Oh, un visiteur ! Octave Charly, radariste. Personne ne monte jamais ici. Enfin si : les pigeons.', 'Oh, a visitor! Octave Charly, radar operator. Nobody ever comes up here. Well, pigeons do.', 'joie'],
    ['octave', 'L’antenne a perdu le nord. Quand elle passe devant la balise rouge, tu verrouilles. Deux fois de suite, et c’est bon.', 'The antenna has lost its north. When it sweeps past the red beacon, lock it. Twice in a row, and we’re good.', 'neutre'],
  ],
  radar_tot: [['octave', 'Trop tôt ! Laisse-la venir.', 'Too early! Let it come round.', 'surprise']],
  radar_tard: [['octave', 'Trop tard ! On l’aura au prochain tour.', 'Too late! We’ll get it next time round.', 'malice']],
  radar_un: [['octave', 'Et d’une ! Encore une.', 'That’s one! One more.', 'joie']],
  radar_ok: [
    ['octave', 'Verrouillée ! Regarde-moi ce signal, c’est propre.', 'Locked! Look at that signal, so clean.', 'fierte'],
    ['octave', 'Attends. C’est quoi, tous ces points ? Ils sont des centaines. Et ils marchent. Il faut le dire à la commandante.', 'Wait. What are all these dots? There are hundreds of them. And they’re walking. The commander has to know.', 'surprise'],
  ],
  // le hangar
  cle: [
    ['zita', 'Attention où tu marches, j’ai renversé de l’huile. Zita. Je soigne tout ce qui a un moteur.', 'Watch your step, I spilled some oil. Zita. I look after everything with an engine.', 'joie'],
    ['zita', 'Le Rafale est prêt. Enfin, presque : j’ai perdu ma clé. Sans elle, je ne serre rien. Et sans serrer, rien ne décolle.', 'The Rafale is ready. Well, almost: I lost my wrench. Without it I can’t tighten anything. And nothing flies loose.', 'tristesse'],
    ['zita', 'Je crois que je l’ai laissée là-haut, dans la vigie. L’escalier jaune. Tu me la rapportes ?', 'I think I left it up there, in the lookout. The yellow stairs. Can you bring it back?', 'malice'],
  ],
  cle_attente: [['zita', 'Toujours pas de clé ? Monte à la vigie, par l’escalier jaune.', 'Still no wrench? Go up to the lookout, the yellow stairs.', 'neutre']],
  cle_ok: [
    ['zita', 'Ma clé ! Tu es un ange. Un quart de tour, et voilà.', 'My wrench! You’re an angel. A quarter turn, and there.', 'joie'],
    ['zita', 'S’il te tente, monte dedans. La piste passe sous la montagne et sort au grand jour. Mets les gaz, et ne ferme pas les yeux.', 'If you fancy it, climb in. The runway goes under the mountain and out into daylight. Full throttle, and keep your eyes open.', 'malice'],
  ],
  // le laboratoire
  souche: [
    ['vernaison', 'Ne touchez à rien ! Ah, c’est vous. Professeur Anselme Vernaison. Vous tombez à pic.', 'Touch nothing! Ah, it’s you. Professor Anselme Vernaison. Perfect timing.', 'surprise'],
    ['vernaison', 'Dans cette cuve, la souche zéro. Elle bat, comme un cœur. Et depuis trois nuits, elle bat plus vite.', 'In this tank, strain zero. It beats, like a heart. And for three nights, it has been beating faster.', 'neutre'],
    ['vernaison', 'Portez cet échantillon au docteur Soucieu, à l’infirmerie, juste en face. Et ne le secouez pas. J’insiste.', 'Take this sample to Doctor Soucieu, in the infirmary, just across. And do not shake it. I insist.', 'malice'],
  ],
  souche_attente: [['vernaison', 'L’échantillon ! À l’infirmerie, la porte d’en face. Doucement !', 'The sample! The infirmary, the door across. Gently!', 'surprise']],
  souche_ok: [
    ['soucieu', 'Posez ça là, doucement. Docteur Basile Soucieu. On ne m’apporte jamais de chocolats.', 'Put it there, gently. Doctor Basile Soucieu. Nobody ever brings me chocolates.', 'malice'],
    ['soucieu', 'Voyons voir. Ce n’est pas un poison. C’est une maladie. Et une maladie, mon petit, ça se soigne.', 'Let’s see. This is no poison. It’s an illness. And an illness, my friend, can be cured.', 'tendresse'],
  ],
  // la fin du prologue
  alerte: [
    ['brindas', 'Tout est au vert. Beau travail. Maintenant, regarde le mur.', 'Everything is green. Good work. Now, look at the wall.', 'fierte'],
    ['octave', 'Commandante ! Les points se sont arrêtés. Tous. En même temps.', 'Commander! The dots have stopped. All of them. At the same time.', 'surprise', 'radio'],
    ['brindas', 'Et maintenant ?', 'And now?', 'neutre'],
    ['octave', 'Maintenant, ils repartent. Au pas. Droit sur Lyon.', 'Now they’re moving again. In step. Straight for Lyon.', 'tristesse', 'radio'],
    ['brindas', 'Jusqu’ici, ils erraient. Cette nuit, quelqu’un les appelle.', 'Until now, they were wandering. Tonight, someone is calling them.', 'colere'],
    ['brindas', 'Garde ton badge. La prochaine fois que cette sirène sonne, j’aurai besoin de toi.', 'Keep your badge. The next time this siren sounds, I will need you.', 'fierte'],
  ],
};

export const SALUTS = {
  mornant: [
    ['Te revoilà ! La cafetière est chaude, et la porte est gardée.', 'There you are again! The coffee’s hot, and the door’s guarded.', 'joie'],
    ['Badge, sourire, et tu passes. Dans cet ordre.', 'Badge, smile, and through you go. In that order.', 'malice'],
  ],
  brindas: [
    ['Je t’écoute. Fais court, j’ai une ville à surveiller.', 'I’m listening. Keep it short, I have a city to watch over.', 'neutre'],
    ['Le fort tient bon. Et toi ?', 'The fort is holding. And you?', 'fierte'],
  ],
  zita: [
    ['Passe-moi le chiffon. Non, l’autre.', 'Hand me the rag. No, the other one.', 'malice'],
    ['Elle est belle, ma bête, hein ? Et elle décolle sous la montagne.', 'Beautiful beast, isn’t she? And she takes off from under the mountain.', 'fierte'],
  ],
  octave: [
    ['Chut, j’écoute le ciel. Non, c’est bon, c’était un pigeon.', 'Shh, I’m listening to the sky. No, it’s fine, it was a pigeon.', 'malice'],
    ['Tu as vu la vue, dehors ? Par temps clair, on voit jusqu’à Lyon.', 'Have you seen the view outside? On a clear day you can see all the way to Lyon.', 'joie'],
  ],
  vernaison: [
    ['Chuchotez ! Elle dort. Enfin, je crois.', 'Whisper! It’s asleep. I think.', 'surprise'],
    ['La science avance, jeune gone. Surtout la nuit.', 'Science moves forward, young gone. Mostly at night.', 'malice'],
  ],
  soucieu: [
    ['Assieds-toi. Où as-tu mal ? Nulle part ? Quelle chance.', 'Sit down. Where does it hurt? Nowhere? Lucky you.', 'tendresse'],
    ['Ici, on soigne tout le monde. Même ceux d’en face.', 'Here, we treat everyone. Even the other side.', 'neutre'],
  ],
};

export const TEXTES = Object.fromEntries([
  ...Object.entries(SCENES).flatMap(([cle, l]) => l.map(([qui, fr], i) => [`${cle}_${i}`, [GENS[qui].voix, prononcer(fr)]])),
  ...Object.entries(SALUTS).flatMap(([qui, l]) => l.map(([fr], i) => [`${qui}_${i}`, [GENS[qui].voix, prononcer(fr)]])),
]);
export const VOIX = {
  A: { nom: 'Mornant', f0: [80, 150], instruct: 'Voix d’homme français de cinquante-huit ans, adjudant-chef à l’ancienne, grave, rocailleuse et bien posée, autoritaire mais débonnaire, sourire sous la moustache, débit franc, accent français naturel.', ref: 'Allez, on se tient droit, on respire, et on avance. Moi, trente ans que je garde des portes, et pas une ne s’est jamais plainte.' },
  I: { nom: 'Brindas', f0: [160, 245], instruct: 'Voix de femme française de quarante-cinq ans, commandante, medium et ferme, calme, précise, autorité naturelle sans jamais crier, une pointe d’inquiétude retenue, articulation nette, débit posé, accent français standard.', ref: 'Écoutez-moi bien. Nous avons peu de temps, mais nous avons une équipe. Chacun fait sa part, et ce soir, tout le monde rentre.' },
  Z: { nom: 'Zita', f0: [175, 280], instruct: 'Voix de femme française de trente ans, mécanicienne, vive, gouailleuse et chaleureuse, légèrement voilée, rire dans la voix, débit rapide et décontracté, accent français naturel.', ref: 'Alors toi, ma belle, tu vas me faire le plaisir de démarrer. J’ai changé tes bougies, j’ai refait ton huile, qu’est-ce qu’il te faut de plus ?' },
  K: PNJ.K, P: PNJ.P, M: PNJ.M,
};
// Timbres à cloner pour les réponses libres (tools/voix/cloner.mjs, 3e argument) : nom → [voix, extraits]
export const CLONES = { mornant: ['A', ['sas_0', 'sas_1', 'sas_2']], brindas: ['I', ['mission_1', 'mission_3']], zita: ['Z', ['cle_0', 'cle_1', 'cle_ok_1']] };
