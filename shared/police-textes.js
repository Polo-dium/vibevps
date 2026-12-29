// LA POLICE DE QUARTIER (28/12/2026, demande de Polo : « que les flics de ton quartier te donnent des
// informations s'il y a des ennemis qui viennent taguer ou faire des courses chez toi, ou venir t'aider »).
// Seule source des répliques, affichées (français, anglais) et dites (français) : action voix.yml (lot
// « police ») → branche `voix-police` → client/public/voix/police/, sans les `ref_*`. Changer un texte =
// refaire sa voix (tools/test-police.mjs compare). JAMAIS de pseudo dans la voix : il va dans le sous-titre.
import { prononcer } from './prononciation.js';

// quartier → [« de … », « of … »] : la patrouille s'annonce à la radio, puis dit ce qu'elle voit
export const DE = {
  'vieux-lyon': ['du Vieux Lyon', 'Vieux Lyon'], 'saint-paul': ['de Saint-Paul', 'Saint-Paul'], 'saint-georges': ['de Saint-Georges', 'Saint-Georges'],
  fourviere: ['de Fourvière', 'Fourvière'], 'saint-just': ['de Saint-Just', 'Saint-Just'], bellecour: ['de Bellecour', 'Bellecour'], cordeliers: ['des Cordeliers', 'Cordeliers'],
  terreaux: ['des Terreaux', 'Terreaux'], pentes: ['des Pentes', 'the Pentes'], 'croix-rousse': ['de la Croix-Rousse', 'Croix-Rousse'], ainay: ['d’Ainay', 'Ainay'],
  perrache: ['de Perrache', 'Perrache'], confluence: ['de la Confluence', 'Confluence'], guillotiere: ['de la Guillotière', 'Guillotière'], 'jean-mace': ['de Jean Macé', 'Jean Macé'],
  saxe: ['de Saxe-Gambetta', 'Saxe-Gambetta'], 'part-dieu': ['de la Part-Dieu', 'Part-Dieu'], brotteaux: ['des Brotteaux', 'Brotteaux'], 'tete-d-or': ['de la Tête d’Or', 'Tête d’Or'], gerland: ['de Gerland', 'Gerland'],
};

// moment → [qui, français, anglais, mine]. M = le brigadier Moulin, T = la brigadière Tissot (la radio, c'est toujours elle).
export const POLICE = {
  // --- la radio, après « Ici la patrouille de … »
  radio_entree: [
    ['T', 'On a de la visite. Des gens d’un autre quartier viennent d’entrer chez toi.', 'We’ve got visitors. People from another neighbourhood just came into yours.', 'neutre'],
    ['T', 'Une tête inconnue au coin de la rue. Enfin, inconnue ici.', 'An unknown face at the corner. Well, unknown around here.', 'malice'],
    ['T', 'Ça vient d’ailleurs et ça regarde nos murs. Je te préviens, c’est tout.', 'They’re from elsewhere, and they’re eyeing our walls. Just letting you know.', 'neutre'],
  ],
  radio_tag: [
    ['T', 'On est en train de repeindre ton quartier, et pas à tes couleurs.', 'Someone’s repainting your neighbourhood, and not in your colours.', 'colere'],
    ['T', 'Un tag tout frais, la peinture coule encore. Si tu fais vite, tu les croises.', 'A brand new tag, the paint’s still dripping. Hurry and you’ll catch them.', 'surprise'],
    ['T', 'Ils ont sorti les bombes. De peinture, rassure-toi.', 'They’ve got their cans out. Spray cans, don’t worry.', 'malice'],
  ],
  radio_course: [
    ['T', 'Ça fait la course chez toi, et ils ne sont pas du coin.', 'There’s a race on your turf, and they’re not from around here.', 'colere'],
    ['T', 'J’ai un bolide qui prend nos rues pour un circuit. Il n’est pas d’ici.', 'Someone’s using our streets as a racetrack. Not a local.', 'surprise'],
    ['T', 'Une course vient de partir dans ton quartier, sans invitation.', 'A race just started in your neighbourhood. Uninvited.', 'neutre'],
  ],
  // --- l'agent est là, il te le dit en face
  entree: [
    ['M', 'Dis voir, gone. Il y a du monde d’un autre quartier qui traîne par ici.', 'Hey, kid. There are folks from another neighbourhood hanging around.', 'neutre'],
    ['M', 'On a de la visite. Moi, je dis bonjour, mais je garde un œil.', 'We’ve got visitors. I say hello, but I keep an eye out.', 'malice'],
    ['T', 'Au fait, il y en a un qui n’est pas d’ici et qui vient d’arriver.', 'By the way, someone who’s not from here just turned up.', 'neutre'],
    ['T', 'Ouvre l’œil. On a des touristes, version bombe de peinture.', 'Keep your eyes open. We’ve got tourists, the spray can kind.', 'malice'],
  ],
  tag: [
    ['M', 'Ah ben te voilà ! Ils sont en train de barbouiller ton mur !', 'Ah, there you are! They’re smearing paint all over your wall!', 'colere'],
    ['M', 'Ils viennent de taguer chez toi. Moi, à ta place, j’irais voir.', 'They just tagged your turf. If I were you, I’d go and have a look.', 'neutre'],
    ['T', 'File voir, ils posent leur nom sur ton quartier !', 'Go on, they’re putting their name on your neighbourhood!', 'surprise'],
    ['T', 'Un tag, à l’instant. Et ce n’est pas ta signature.', 'A tag, just now. And that’s not your signature.', 'colere'],
  ],
  course: [
    ['M', 'Tu entends ce boucan ? C’est une course, et ce n’est pas la tienne.', 'Hear that racket? That’s a race, and it isn’t yours.', 'surprise'],
    ['M', 'Ils font la course chez toi, gone, comme si c’était chez eux.', 'They’re racing on your turf, kid, like they own the place.', 'colere'],
    ['T', 'Ça vient de démarrer une course ici. Personne ne t’a prévenu ? Voilà, c’est fait.', 'A race just started here. Nobody told you? Well, now you know.', 'malice'],
    ['T', 'Des pilotes d’un autre quartier, sur tes pavés. Ça secoue, c’est bien fait.', 'Drivers from another neighbourhood, on your cobbles. Bumpy ride, serves them right.', 'malice'],
  ],
  // --- tu croises la ronde, tu leur demandes
  ronde: [
    ['M', 'Salut, gone. Le quartier est calme, et j’aime bien quand c’est calme.', 'Hey, kid. The neighbourhood’s quiet, and I like it quiet.', 'joie'],
    ['M', 'On fait notre tour. Le meilleur moment, c’est devant la boulangerie.', 'Just doing our rounds. The best part is outside the bakery.', 'tendresse'],
    ['M', 'Tiens, quelqu’un de chez nous. Ça fait plaisir.', 'Oh, one of ours. Nice to see you.', 'joie'],
    ['T', 'Bonjour. Si ça bouge dans le coin, je t’appelle.', 'Hello. If anything happens around here, I’ll call you.', 'neutre'],
    ['T', 'Le quartier est à vous, mais les papiers, c’est toujours nous.', 'The neighbourhood’s yours, but the paperwork’s still ours.', 'malice'],
    ['T', 'Quatre heures qu’on marche. Celui qui a inventé la pente, je le verbalise.', 'Four hours we’ve been walking. Whoever invented slopes is getting a fine.', 'malice'],
  ],
  calme: [
    ['M', 'Rien à signaler. Un pigeon qui a mal parlé, mais on s’est expliqués.', 'Nothing to report. A pigeon was rude, but we talked it over.', 'malice'],
    ['M', 'Personne d’ailleurs, pas un tag de travers. Profite.', 'No outsiders, not one tag out of place. Enjoy it.', 'joie'],
    ['T', 'Rien du tout. C’est louche, d’ailleurs.', 'Nothing at all. Which is suspicious, actually.', 'malice'],
    ['T', 'Tout va bien chez toi. Je te préviens si ça change.', 'All quiet on your turf. I’ll let you know if that changes.', 'neutre'],
  ],
  complice: [ // tu tagues chez toi, sous leur nez
    ['M', 'Moi, je regardais les nuages. Je n’ai rien vu.', 'I was watching the clouds. Didn’t see a thing.', 'malice'],
    ['T', 'Officiellement, je n’ai rien vu. Officieusement, les couleurs sont jolies.', 'Officially, I saw nothing. Unofficially, nice colours.', 'malice'],
  ],
  // --- on te tire dessus chez toi : ils arrivent
  arrivee: [
    ['M', 'Tiens bon, gone, on arrive !', 'Hang on, kid, we’re coming!', 'colere'],
    ['T', 'On te couvre ! Mets-toi à l’abri !', 'We’ve got you covered! Take cover!', 'colere'],
  ],
  sommation: [
    ['M', 'Police ! Tu ranges ça et tu rentres dans ton quartier !', 'Police! Put that away and go back to your own neighbourhood!', 'colere'],
    ['M', 'Oh ! On ne tire pas sur les gens d’ici ! Dernier avertissement !', 'Hey! Nobody shoots at our people! Last warning!', 'colere'],
    ['T', 'Police ! Pose cette arme, et on n’en parle plus !', 'Police! Drop that weapon, and we’ll forget about it!', 'colere'],
    ['T', 'Stop ! Encore un tir, et on réplique !', 'Stop! One more shot and we fire back!', 'colere'],
  ],
  riposte: [
    ['M', 'Bon, ben je t’aurai prévenu !', 'Right, well, I did warn you!', 'colere'],
    ['T', 'Il continue ! On réplique !', 'They won’t stop! Returning fire!', 'colere'],
  ],
  fuite: [
    ['M', 'C’est ça, rentre chez toi ! Et doucement dans les virages !', 'That’s it, go home! And mind the corners!', 'malice'],
    ['T', 'Il décampe. Affaire classée.', 'They’re running. Case closed.', 'joie'],
  ],
  apaise: [
    ['M', 'Voilà, on se calme. Tu vois quand tu veux.', 'There, everyone calm down. See, it’s not that hard.', 'neutre'],
    ['T', 'C’est fini, on respire. Ça va, toi ?', 'It’s over, breathe. Are you all right?', 'tendresse'],
  ],
  touche: [
    ['M', 'Eh ! Je suis assermenté, moi !', 'Hey! I’m a sworn officer!', 'surprise'],
    ['T', 'Ça, c’est non. Je viens de repasser cet uniforme.', 'Absolutely not. I just ironed this uniform.', 'colere'],
  ],
};
export const TEXTES = {
  ...Object.fromEntries(Object.entries(DE).map(([q, [de]]) => [`ici_${q}`, ['T', `Ici la patrouille ${de}.`]])),
  ...Object.fromEntries(Object.entries(POLICE).flatMap(([k, v]) => v.map(([qui, fr], i) => [`${k}_${i}`, [qui, prononcer(fr)]]))),
};
export const VOIX = {
  M: { nom: 'Brigadier Moulin', f0: [85, 165], instruct: 'Voix d’homme français de cinquante ans, policier de quartier débonnaire, grave et ronde, un peu bourrue, bienveillante, qui en a vu d’autres, débit posé mais capable de hausser le ton, accent français naturel.', ref: 'Bonjour à tous. Le secteur, je le connais par cœur, chaque porte, chaque boulanger. Alors quand quelque chose bouge, je le vois.' },
  T: { nom: 'Brigadière Tissot', f0: [165, 280], instruct: 'Voix de femme française de trente-cinq ans, policière de terrain, claire, assurée, vive, légèrement ironique, articulation nette comme à la radio, débit rapide, accent français naturel.', ref: 'Central, ici la patrouille. Tout est calme pour le moment, on continue la ronde. Je vous rappelle dès que ça change.' },
};
