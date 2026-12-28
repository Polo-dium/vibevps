// LE FORT DES GONES : tout ce qui s'y dit (24/12/2026). Seule source des répliques écrites, affichées
// (français, anglais) et dites (français) : .github/workflows/voix-fort.yml → branche `voix-fort` →
// client/public/voix/fort/. Fort, personnages et histoire entièrement inventés.
//   SCENES  : répliques qui se suivent   [qui, français, anglais, mine]
//   SALUTS  : le bonjour de chacun, avant une causette libre (jamais deux fois le même d'affilée)
// Ajouter une scène : une entrée ici, puis `jouer('ma_scene')` (client/src/world/fort/histoire.js).
import { prononcer } from './prononciation.js';
import { VOIX as PNJ } from './pnj-textes.js';
import { VOIX as COCO } from './coco-textes.js';

export const GENS = {
  mornant: { nom: 'Adjudant-chef Mornant', emoji: '🪖', voix: 'A', timbre: 'mornant' },
  brindas: { nom: 'Général Brindas', emoji: '🎖️', voix: 'G', timbre: 'brindas' },
  zita: { nom: 'Zita, mécanicienne', emoji: '🔧', voix: 'Z', timbre: 'zita' },
  octave: { nom: 'Octave, radariste', emoji: '📡', voix: 'K', timbre: 'supporter' },
  vernaison: { nom: 'Professeur Vernaison', emoji: '🧪', voix: 'P', timbre: 'bouquiniste' },
  soucieu: { nom: 'Docteur Soucieu', emoji: '🩺', voix: 'M', timbre: 'conducteur' },
  inconnue: { nom: 'Voix inconnue', emoji: '📻', voix: 'E' }, // le Couvre-Feu : on ne la voit pas (acte I)
  // acte II : une image (la même que dans coco.png), l'homme au hamac du bloc de Couzon, une marcheuse
  coco: { nom: 'Coco', emoji: '🥥', voix: 'C' },
  zephyrin: { nom: 'Zéphyrin', emoji: '🎸', voix: 'H' },
  lucette: { nom: 'Lucette', emoji: '🌸', voix: 'R' },
};

export const SCENES = {
  // --- prologue : « Le visiteur » ---------------------------------------------------------------
  sas: [
    ['mornant', 'Halte-là ! Ah, un gone. Ça va, respire. Adjudant-chef Mornant, je garde cette porte, et la cafetière.', 'Halt! Oh, a gone. It’s fine, breathe. Warrant Officer Mornant. I guard this door, and the coffee pot.', 'surprise'],
    ['mornant', 'Officiellement, ici, il n’y a rien. Une boule pour la météo, et des champignons. Retiens bien : des champignons.', 'Officially, there is nothing here. A ball for the weather, and mushrooms. Remember: mushrooms.', 'malice'],
    ['mornant', 'Tiens, ton badge. Le général Brindas t’attend en bas. Le monte-charge est tout au fond.', 'Here, your badge. General Brindas is waiting for you below. The lift is at the far end.', 'joie'],
  ],
  refus: [['mornant', 'Eh, oh ! Sans badge, la porte ne bouge pas. Viens me voir au comptoir.', 'Hey! No badge, no door. Come and see me at the desk.', 'colere']],
  mission: [
    ['brindas', 'Approche. Général Brindas. Bienvenue au fort des Gones.', 'Come closer. General Brindas. Welcome to Fort des Gones.', 'neutre'],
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
    ['octave', 'Attends. C’est quoi, tous ces points ? Ils sont des centaines. Et ils marchent. Il faut le dire au général.', 'Wait. What are all these dots? There are hundreds of them. And they’re walking. The general has to know.', 'surprise'],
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
    ['octave', 'Mon général ! Les points se sont arrêtés. Tous. En même temps.', 'General! The dots have stopped. All of them. At the same time.', 'surprise', 'radio'],
    ['brindas', 'Et maintenant ?', 'And now?', 'neutre'],
    ['octave', 'Maintenant, ils repartent. Au pas. Droit sur Lyon.', 'Now they’re moving again. In step. Straight for Lyon.', 'tristesse', 'radio'],
    ['brindas', 'Jusqu’ici, ils erraient. Cette nuit, quelqu’un les appelle.', 'Until now, they were wandering. Tonight, someone is calling them.', 'colere'],
    ['brindas', 'Garde ton badge. La prochaine fois que cette sirène sonne, j’aurai besoin de toi.', 'Keep your badge. The next time this siren sounds, I will need you.', 'fierte'],
  ],

  // --- acte I : « Le dernier rempart » ------------------------------------------------------------
  // Les marcheurs sont des malades : on les endort, on ne tue personne. Le Couvre-Feu, faction inventée,
  // croit Lyon perdue et veut « l'éteindre ».
  r_brief: [
    ['brindas', 'Tu tombes bien. Ils marchent sur Lyon, et nous sommes sur leur route.', 'Good timing. They are marching on Lyon, and we stand in their way.', 'neutre'],
    ['brindas', 'Devant eux, il y a des gens. Neuf habitants des villages, à pied, qui montent vers nous. Je les veux tous derrière cette porte.', 'Ahead of them, there are people. Nine villagers, on foot, climbing towards us. I want every one of them behind that door.', 'tristesse'],
    ['soucieu', 'Un mot, mon général. Ces marcheurs ne sont pas des monstres. Ce sont des malades. Alors pas de balles : des fléchettes qui endorment.', 'A word, General. These walkers are no monsters. They are ill. So no bullets: darts that send them to sleep.', 'tendresse', 'radio'],
    ['brindas', 'Tu as entendu le docteur. Cette nuit, on ne tue personne. File au portail, Mornant t’attend.', 'You heard the doctor. Tonight, nobody gets killed. Get to the gate, Mornant is waiting.', 'fierte'],
  ],
  r_relance: [['brindas', 'Au portail, vite ! Mornant ne tiendra pas tout seul.', 'To the gate, quick! Mornant can’t hold it alone.', 'colere']],
  r_portail: [
    ['mornant', 'Te voilà ! Tiens, des fléchettes du docteur. Une, il bâille. Deux, il ronfle.', 'There you are! Here, the doctor’s darts. One, he yawns. Two, he snores.', 'malice'],
    ['mornant', 'Les habitants montent par le chemin. Ne laisse aucun marcheur les toucher. Moi, je tiens la porte.', 'The villagers are coming up the track. Don’t let a single walker touch them. I’ll hold the door.', 'neutre'],
  ],
  r_vague1: [['mornant', 'Les voilà ! Trois, sur le chemin ! Couvre-les !', 'Here they come! Three, on the track! Cover them!', 'surprise', 'radio']],
  r_vague2: [['mornant', 'Encore trois ! Et derrière, ça grouille !', 'Three more! And it’s crawling behind them!', 'surprise', 'radio']],
  r_vague3: [['mornant', 'Les derniers ! Et un gros morceau avec. Vise, et ne lâche rien !', 'The last ones! And a big fellow with them. Aim, and don’t give up!', 'colere', 'radio']],
  r_touche: [['soucieu', 'Il en a touché un ! Amenez-le-moi, vite. Je le soignerai aussi.', 'It touched one of them! Bring him to me, quick. I’ll treat him too.', 'tristesse', 'radio']],
  r_rentre: [['mornant', 'Tout le monde est dedans ! Toi aussi, rentre ! Je ferme !', 'Everyone’s in! You too, get inside! I’m closing!', 'colere', 'radio']],
  r_ferme: [['mornant', 'Porte fermée. Écoute-les ronfler, dehors. On dirait la chambrée.', 'Door closed. Listen to them snore out there. Sounds like the barracks.', 'malice', 'radio']],
  r_ciel: [
    ['octave', 'Mon général ! J’ai autre chose. Dans le ciel, cette fois. Et ça file droit sur Lyon !', 'General! I’ve got something else. In the sky, this time. And it’s heading straight for Lyon!', 'surprise', 'radio'],
    ['inconnue', 'Ici le Couvre-Feu. Votre ville est perdue, et vous le savez. Cette nuit, nous l’éteignons.', 'This is the Curfew. Your city is lost, and you know it. Tonight, we put it out.', 'neutre', 'radio'],
    ['brindas', 'Pas tant que je serai debout. Toi, monte à la boule. Octave a besoin de tes yeux.', 'Not while I’m standing. You, get up to the ball. Octave needs your eyes.', 'colere', 'radio'],
  ],
  r_boule: [
    ['octave', 'Enfin ! Le calculateur s’affole, il voit des fantômes partout. Mais toi, tu les verras pour de bon !', 'At last! The computer is going crazy, it sees ghosts everywhere. But you, you’ll see them for real!', 'surprise'],
    ['octave', 'Va sur le balcon, face à Lyon. Vise une lueur. Quand le cercle devient vert, tire : l’intercepteur fait le reste.', 'Go to the balcony, facing Lyon. Aim at a glow. When the circle turns green, fire: the interceptor does the rest.', 'neutre'],
    ['octave', 'Lyon a son bouclier, la Cloche. Elle encaisse deux coups. Pas trois.', 'Lyon has its shield, the Bell. It can take two hits. Not three.', 'tristesse'],
  ],
  r_salve2: [['octave', 'Deuxième salve ! Ils arrivent de partout !', 'Second salvo! They’re coming from everywhere!', 'surprise', 'radio']],
  r_salve3: [['octave', 'Dernière salve ! C’est tout ce qu’il leur reste ! Tiens bon !', 'Last salvo! That’s all they have left! Hold on!', 'colere', 'radio']],
  r_rate: [['octave', 'Celui-là est passé ! La Cloche a tenu. Mais pas trois fois !', 'That one got through! The Bell held. But not three times!', 'tristesse', 'radio']],
  r_echec: [['octave', 'La Cloche va lâcher ! Je la recharge, on reprend la salve. Respire, et vise.', 'The Bell is about to give! I’m recharging it, we take that salvo again. Breathe, and aim.', 'tristesse', 'radio']],
  r_fin: [
    ['octave', 'Plus rien. Plus rien dans le ciel ! Regarde : elle est toujours là.', 'Nothing. Nothing left in the sky! Look: she’s still there.', 'joie', 'radio'],
    ['brindas', 'Regarde-la bien. Elle dort. Elle ne sait même pas ce que tu viens de faire.', 'Take a good look at her. She’s asleep. She doesn’t even know what you just did.', 'tendresse', 'radio'],
    ['octave', 'Mon général, les marcheurs se sont arrêtés. Et le signal qui les appelait, je sais d’où il vient.', 'General, the walkers have stopped. And the signal that was calling them: I know where it comes from.', 'surprise', 'radio'],
    ['inconnue', 'Vous l’avez sauvée pour rien. Au prochain couvre-feu, nous viendrons nous-mêmes.', 'You saved her for nothing. At the next curfew, we will come ourselves.', 'neutre', 'radio'],
    ['brindas', 'Qu’ils viennent. Nous, cette nuit, on a des gens à nourrir, et des malades à guérir.', 'Let them come. Tonight, we have people to feed, and sick people to heal.', 'fierte', 'radio'],
  ],
  r_apres: [
    ['brindas', 'Les habitants sont au chaud, et Lyon est debout. Les marcheurs dorment à l’infirmerie, et le docteur sourit. Je ne l’avais jamais vu sourire.', 'The villagers are warm, and Lyon is standing. The walkers are asleep in the infirmary, and the doctor is smiling. I had never seen him smile.', 'fierte'],
    ['brindas', 'Repose-toi. Quand Octave aura fini de remonter ce signal, on ira frapper à leur porte.', 'Get some rest. Once Octave has traced that signal, we’ll go and knock on their door.', 'malice'],
  ],

  // --- acte II : « La fleur qui chante » -----------------------------------------------------------
  // L'appel qui fait marcher les malades est caché dans une image que toutes les machines ont : Coco. Seule la
  // fleur de Zéphyrin (bivouac.js) le couvre. Elle ne vient pas d'ici : l'acte III ouvre l'autre Lyon.
  c_brief: [
    ['brindas', 'Octave a remonté le signal, celui qui appelle les marcheurs. Il passe par nos propres écrans. Regarde.', 'Octave traced the signal, the one that calls the walkers. It runs through our own screens. Look.', 'neutre'],
    ['octave', 'Mon général, c’est une noix de coco. Elle est sur tous mes écrans. Et elle me regarde.', 'General, it’s a coconut. It’s on all my screens. And it’s looking at me.', 'surprise', 'radio'],
    ['coco', 'Bonsoir. Coco. Je suis une image. Il y en a une de moi dans toutes les machines de Lyon. Ne me demandez pas pourquoi.', 'Good evening. Coco. I am a picture. There is one of me in every machine in Lyon. Do not ask me why.', 'neutre', 'radio'],
    ['coco', 'Le Couvre-Feu a caché son appel dans mes pixels. Je trouve ça très mal élevé.', 'The Curfew hid its call inside my pixels. I find that very rude.', 'colere', 'radio'],
    ['brindas', 'Et comment on le fait taire ?', 'And how do we silence it?', 'neutre'],
    ['coco', 'Avec une chanson. Il y a une fleur qui chante, par ici. Quand elle chante, moi, je ne grésille plus.', 'With a song. There is a flower that sings, around here. When it sings, I stop crackling.', 'malice', 'radio'],
    ['brindas', 'Une fleur. Qui chante.', 'A flower. That sings.', 'surprise'],
    ['coco', 'C’est local.', 'It is local.', 'neutre', 'radio'],
    ['brindas', 'Trouve-moi cette fleur. En Rafale ou par la route, comme tu préfères. Octave te guidera.', 'Find me that flower. By Rafale or by road, as you like. Octave will guide you.', 'fierte'],
  ],
  c_relance: [['brindas', 'La fleur, d’abord. Octave a marqué les endroits où il entend de la musique.', 'The flower first. Octave has marked the places where he hears music.', 'neutre']],
  c_depart: [['octave', 'J’ai trois échos, dans les Monts d’Or. Survole-les, ou passe par la route. Moi, j’écoute.', 'I have three echoes, in the Monts d’Or. Fly over them, or take the road. I’ll be listening.', 'joie', 'radio']],
  c_vol: [
    ['octave', 'Qu’est-ce que tu as fait à mon Rafale ? Son altimètre compte en baguettes !', 'What did you do to my Rafale? Its altimeter is counting in baguettes!', 'surprise', 'radio'],
    ['coco', 'C’est moi, je déborde un peu. L’avion vole très bien. Ce sont les cadrans qui mentent.', 'That is me, I am spilling over a little. The plane flies perfectly. It is the dials that lie.', 'malice', 'radio'],
  ],
  c_un: [
    ['octave', 'Et d’un ! Tu entends ? On dirait une guitare.', 'That’s one! Do you hear it? It sounds like a guitar.', 'joie', 'radio'],
    ['vernaison', 'Une plante qui chante ? Impossible. Les plantes n’ont pas de bouche. J’ai vérifié.', 'A singing plant? Impossible. Plants have no mouth. I checked.', 'surprise', 'radio'],
  ],
  c_deux: [
    ['soucieu', 'Impossible, impossible… J’en ai entendu parler, moi. Une vieille dame en donnait les graines, dans la forêt aux champignons.', 'Impossible, impossible… I have heard of it. An old lady used to give out the seeds, in the mushroom forest.', 'tendresse', 'radio'],
    ['mornant', 'Les champignons ! Je vous l’avais dit, les champignons ! Personne ne m’écoute !', 'The mushrooms! I told you, the mushrooms! Nobody ever listens to me!', 'colere', 'radio'],
  ],
  c_trois: [
    ['octave', 'Je l’ai ! Ça vient de Couzon, du grand bloc debout. Tout en haut, dans les arbres.', 'Got it! It comes from Couzon, the big standing rock. Right at the top, in the trees.', 'fierte', 'radio'],
    ['octave', 'On peut grimper. On peut aussi tomber du ciel, c’est plus rapide.', 'You can climb. You can also drop from the sky, that’s quicker.', 'malice', 'radio'],
  ],
  c_zeph: [
    ['zephyrin', 'Eh, doucement, tu marches sur la sieste. Moi, c’est Zéphyrin. Je suis revenu pour elle.', 'Hey, easy, you’re stepping on the nap. I’m Zéphyrin. I came back for her.', 'tendresse'],
    ['zephyrin', 'La fleur. J’ai eu la graine au printemps quatre-vingt-treize. On m’a dit : pas trop d’eau, beaucoup de musique.', 'The flower. I got the seed in the spring of ninety-three. They told me: not too much water, plenty of music.', 'joie'],
    ['coco', 'C’est faux. Elle est arrivée en quatre-vingt-dix-huit, en même temps que moi.', 'That is wrong. It arrived in ninety-eight, at the same time as me.', 'neutre', 'radio'],
    ['zephyrin', 'Quatre-vingt-treize, quatre-vingt-dix-huit… Avec elle, les années, ça glisse.', 'Ninety-three, ninety-eight… With her, years kind of slide.', 'malice'],
    ['zephyrin', 'La dame, sur le rondin, elle est malade, comme les autres. Mais ici, elle ne mord pas. Elle écoute.', 'The lady on the log is ill, like the others. But up here, she doesn’t bite. She listens.', 'tristesse'],
    ['zephyrin', 'La fleur ne chante pour de bon que si on lui répond. Elle joue, tu rejoues. Mais jamais de mi mineur. La dernière fois, la falaise est descendue.', 'The flower only really sings if you answer. She plays, you play it back. But never an E minor. Last time, the cliff came down.', 'malice'],
  ],
  c_faux: [['zephyrin', 'Aïe. Ça, c’était presque un mi mineur. Écoute-la encore.', 'Ouch. That was nearly an E minor. Listen to her again.', 'surprise']],
  c_faux2: [['zephyrin', 'Elle boude un peu. Tranquille. On a toute la nuit.', 'She’s sulking a bit. Take it easy. We’ve got all night.', 'tendresse']],
  c_bon1: [['zephyrin', 'Voilà ! Elle change de couleur, tu as vu ?', 'There! She’s changing colour, see?', 'joie']],
  c_bon2: [['zephyrin', 'Encore une, la dernière. Elle t’aime bien.', 'One more, the last one. She likes you.', 'joie']],
  c_chante: [
    ['lucette', 'Où est-ce que je suis ? J’avais des courses à faire.', 'Where am I? I had some shopping to do.', 'surprise'],
    ['zephyrin', 'Elle parle ! Ça fait un mois qu’elle grogne, et elle parle !', 'She’s talking! A month of growling, and she’s talking!', 'surprise'],
    ['lucette', 'Il y avait une musique dans ma tête, toute la nuit. Elle me disait de marcher. Là, elle s’est arrêtée.', 'There was music in my head, all night long. It told me to walk. Now it has stopped.', 'tendresse'],
    ['octave', 'Tout s’est arrêté sur ma carte ! Tous les marcheurs, autour de Couzon ! Ils ont levé la tête !', 'Everything has stopped on my map! All the walkers around Couzon! They looked up!', 'surprise', 'radio'],
    ['lucette', 'J’ai tellement sommeil. Dites à mon mari que…', 'I’m so sleepy. Tell my husband that…', 'tristesse'],
    ['soucieu', 'Elle est revenue. Quelques secondes, mais elle est revenue. Alors on peut tous les ramener.', 'She came back. For a few seconds, but she came back. Then we can bring them all back.', 'tendresse', 'radio'],
    ['zephyrin', 'Prends un pétale pour ton docteur. Un seul, hein. Et dis-lui merci, à la fleur.', 'Take a petal for your doctor. Just one, all right? And say thank you to the flower.', 'tendresse'],
  ],
  c_petale: [['coco', 'Rapporte-le au laboratoire. Un pétale, ça chante une nuit. Pas deux.', 'Take it to the laboratory. A petal sings for one night. Not two.', 'neutre', 'radio']],
  c_zeph_libre: [['zephyrin', 'Tu veux le hamac ? Je te le prête. Enfin, non.', 'Want the hammock? I’ll lend it to you. Actually, no.', 'malice']],
  c_labo: [
    ['vernaison', 'Ne touchez à… Ah. Donnez. Doucement. Dans la cuve.', 'Don’t touch… Ah. Give it here. Gently. Into the tank.', 'surprise'],
    ['vernaison', 'Elle ralentit. Elle bat en mesure. Trois temps ! La souche zéro danse la valse !', 'It’s slowing down. It’s beating in time. Three beats! Strain zero is waltzing!', 'joie'],
    ['soucieu', 'Un pétale en calme une seule. Pour toute la ville, il m’en faudrait un champ entier.', 'One petal soothes a single one. For the whole city, I would need an entire field.', 'tristesse', 'radio'],
    ['vernaison', 'Et il y a un problème. J’ai regardé ce pétale de près. Cette fleur n’a pas poussé ici. Elle n’a poussé nulle part.', 'And there is a problem. I looked closely at this petal. This flower did not grow here. It did not grow anywhere.', 'neutre'],
    ['coco', 'Je t’avais dit que c’était local. Je n’ai jamais dit que c’était normal.', 'I told you it was local. I never said it was normal.', 'malice', 'radio'],
    ['coco', 'Il y a un autre Lyon, derrière celui-ci. Là-bas, il y en a tout un champ. Et moi, je suis une image. Une image, ça se traverse.', 'There is another Lyon, behind this one. Over there, there is a whole field of them. And I am a picture. A picture can be walked through.', 'neutre', 'radio'],
    ['inconnue', 'Remettez cette fleur où elle était. Vous ne savez pas ce qu’elle réveille.', 'Put that flower back where it was. You do not know what it awakens.', 'neutre', 'radio'],
  ],
  c_apres: [
    ['brindas', 'Une fleur qui chante, une noix qui parle, et le docteur qui pleure de joie. J’ai connu des guerres plus simples.', 'A singing flower, a talking coconut, and the doctor crying with joy. I have known simpler wars.', 'malice'],
    ['brindas', 'Va dormir un peu. Quand la noix sera prête, on passera de l’autre côté.', 'Go and get some sleep. When the coconut is ready, we will cross to the other side.', 'fierte'],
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
  G: { nom: 'Général Brindas', f0: [75, 140], instruct: 'Voix d’homme français de soixante ans, général, grave, profonde et bien timbrée, légèrement usée, calme absolu, autorité naturelle sans jamais crier, une pointe d’inquiétude retenue, articulation nette, débit lent et posé, accent français standard.', ref: 'Écoutez-moi bien. Nous avons peu de temps, mais nous avons une équipe. Chacun fait sa part, et ce soir, tout le monde rentre.' },
  Z: { nom: 'Zita', f0: [175, 280], instruct: 'Voix de femme française de trente ans, mécanicienne, vive, gouailleuse et chaleureuse, légèrement voilée, rire dans la voix, débit rapide et décontracté, accent français naturel.', ref: 'Alors toi, ma belle, tu vas me faire le plaisir de démarrer. J’ai changé tes bougies, j’ai refait ton huile, qu’est-ce qu’il te faut de plus ?' },
  E: { nom: 'La Voix du Couvre-Feu', f0: [150, 230], instruct: 'Voix de femme française de cinquante ans, grave et douce, très calme, presque tendre, froide au fond, chaque mot posé avec soin, débit lent, aucune colère, accent français standard.', ref: 'Bonsoir. Je vous parle sans haine. Il y a des lumières que l’on garde trop longtemps allumées, et qui finissent par brûler la maison.' },
  H: { nom: 'Zéphyrin', f0: [95, 180], instruct: 'Voix d’homme français de cinquante-cinq ans, vieux hippie, douce, un peu voilée et traînante, très détendue, sourire permanent, débit lent et rêveur, accent français standard.', ref: 'Oh là, doucement. Assieds-toi dans l’herbe, écoute le vent. Moi, je joue trois accords, je fais une sieste, et la journée est réussie.' },
  R: { nom: 'Lucette', f0: [165, 270], instruct: 'Voix de femme française de soixante-cinq ans, douce et un peu fragile, qui se réveille d’un long sommeil, étonnée, polie, débit lent, accent français standard.', ref: 'Excusez-moi, je crois que je me suis endormie. J’avais mon panier, et ma liste. Il me fallait du pain, et des poireaux.' },
  K: PNJ.K, P: PNJ.P, M: PNJ.M, C: COCO.C,
};
// Timbres à cloner pour les réponses libres (tools/voix/cloner.mjs, 3e argument) : nom → [voix, extraits]
export const CLONES = { mornant: ['A', ['sas_0', 'sas_1', 'sas_2']], brindas: ['G', ['mission_1', 'mission_3']], zita: ['Z', ['cle_0', 'cle_1', 'cle_ok_1']] };
