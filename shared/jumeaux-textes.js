// LES JUMEAUX DE BELLECOUR (29/12/2026, idée de Polo : des jumeaux « qui répondent un peu ensemble, qu'on leur parle tous
// les deux et qu'ils se répondent », et qui t'emmènent à une activité). FAUX jumeaux : Rodolphe et Solène, dits « le Rhône
// et la Saône » — l'un file, l'autre prend son temps, et ils finissent toujours au même endroit.
// Seule source des répliques, affichées (français, anglais) et dites (français) : action voix.yml (lot « jumeaux ») →
// branche `voix-jumeaux` → client/public/voix/jumeaux/, sans les `ref_*`. R = Rodolphe, S = Solène. Une scène = des
// répliques qui s'enchaînent : [qui, français, anglais, mine].
import { prononcer } from './prononciation.js';
import { VOIX as PNJ } from './pnj-textes.js';

export const NOMS = { R: 'Rodolphe', S: 'Solène' };
export const SCENES = {
  accueil: [
    [['R', 'Salut ! Nous, on est jumeaux !', 'Hi! We’re twins!', 'joie'], ['S', 'Faux jumeaux. Ça se voit.', 'Fraternal twins. You can tell.', 'malice'], ['R', 'Mais non, ça se voit pas !', 'No, you can’t!', 'surprise'], ['S', 'C’est exactement ce que je viens de dire.', 'That’s exactly what I just said.', 'neutre']],
    [['S', 'Moi c’est Solène, lui c’est Rodolphe.', 'I’m Solène, he’s Rodolphe.', 'joie'], ['R', 'On nous appelle la Saône et le Rhône !', 'People call us the Saône and the Rhône!', 'joie'], ['S', 'Parce que lui, il court partout.', 'Because he runs everywhere.', 'malice'], ['R', 'Et parce qu’on finit toujours au même endroit !', 'And because we always end up in the same place!', 'joie']],
    [['R', 'Tu tombes bien, on sait pas quoi faire !', 'Perfect timing, we don’t know what to do!', 'joie'], ['S', 'Moi, je sais.', 'I do.', 'neutre'], ['R', 'Moi aussi, je sais !', 'So do I!', 'surprise'], ['S', 'Voilà. C’est bien ça, le problème.', 'There. That’s the whole problem.', 'malice']],
  ],
  retour: [
    [['R', 'Ah, te revoilà !', 'Ah, you’re back!', 'joie'], ['S', 'J’avais dit qu’on te reverrait.', 'I said we’d see you again.', 'malice'], ['R', 'C’est moi qui l’avais dit !', 'I’m the one who said it!', 'colere']],
    [['S', 'Tiens, notre arbitre préféré.', 'Look, our favourite referee.', 'tendresse'], ['R', 'Allez, tranche ! On va où ?', 'Come on, you decide! Where to?', 'joie']],
  ],
  choixR: [
    [['R', 'Ha ! Tu vois ! Un partout !', 'Ha! See! One all!', 'joie'], ['S', 'Dis plutôt douze à un pour moi. Allez, on te suit.', 'More like twelve to one to me. Go on, we’re coming.', 'malice']],
    [['R', 'J’ai gagné ! Suis-moi !', 'I win! Follow me!', 'joie'], ['S', 'Suis-nous. Et doucement, il oublie toujours d’attendre.', 'Follow us. And easy, he always forgets to wait.', 'tendresse']],
  ],
  choixS: [
    [['S', 'Merci. Enfin quelqu’un de raisonnable.', 'Thank you. Someone sensible at last.', 'joie'], ['R', 'De raisonnable… C’est un gros mot, chez moi. Bon, on y va !', 'Sensible… That’s a swear word to me. Fine, let’s go!', 'malice']],
    [['S', 'Ma pauvre moitié, tu as perdu. Par ici !', 'My poor other half, you lost. This way!', 'malice'], ['R', 'On est faux jumeaux, je suis pas ta moitié !', 'We’re fraternal twins, I’m not your other half!', 'surprise']],
  ],
  hasard: [
    [['R', 'À pile ou face, alors !', 'Heads or tails, then!', 'joie'], ['S', 'Pile, je gagne. Face, tu perds.', 'Heads, I win. Tails, you lose.', 'malice'], ['R', 'Ça marche ! Attends… Quoi ?', 'Deal! Wait… What?', 'surprise']],
  ],
  route: [
    [['S', 'Tu sais qu’on finit les phrases…', 'Did you know we finish each other’s…', 'neutre'], ['R', 'L’un de l’autre !', 'Sentences!', 'joie'], ['S', '… J’allais dire : en retard.', '… I was going to say: late.', 'malice']],
    [['R', 'Je suis né huit minutes avant elle.', 'I was born eight minutes before her.', 'joie'], ['S', 'Et depuis, il m’attend pour savoir quoi faire.', 'And he’s been waiting for me to tell him what to do ever since.', 'malice']],
    [['S', 'Quand il se cogne, moi, je ne sens rien du tout.', 'When he bumps into something, I don’t feel a thing.', 'neutre'], ['R', 'C’est faux, une fois tu as eu mal !', 'Not true, it hurt you once!', 'surprise'], ['S', 'Tu m’étais tombé dessus.', 'You had fallen on me.', 'malice']],
    [['R', 'On a la même tête, les mêmes goûts, la même voix !', 'We have the same face, the same taste, the same voice!', 'joie'], ['S', 'On n’a rien de tout ça.', 'We have none of that.', 'neutre'], ['R', 'On a la même date d’anniversaire !', 'We have the same birthday!', 'joie']],
    [['S', 'Le Rhône arrive des Alpes en courant, la Saône prend son temps.', 'The Rhône rushes down from the Alps, the Saône takes her time.', 'neutre'], ['R', 'Et à la Confluence, qui est-ce qui garde son nom ? Le Rhône !', 'And at the Confluence, who gets to keep his name? The Rhône!', 'joie'], ['S', 'Parce qu’elle est bien élevée.', 'Because she’s well brought up.', 'malice']],
    [['R', 'Un gâteau d’anniversaire pour deux, toute notre vie. Pour deux !', 'One birthday cake for two, our whole lives. For two!', 'tristesse'], ['S', 'Tu soufflais toutes les bougies avant moi.', 'You always blew out all the candles before me.', 'colere'], ['R', 'Elles allaient s’éteindre !', 'They were about to go out!', 'surprise']],
    [['S', 'À l’école, on a essayé d’échanger nos places.', 'At school, we tried swapping seats.', 'malice'], ['R', 'Ça a tenu quatre secondes.', 'It lasted four seconds.', 'tristesse']],
  ],
  attends: [
    [['S', 'Rodolphe, attends ! On nous suit plus !', 'Rodolphe, wait! We’re not being followed any more!', 'surprise'], ['R', 'Mais je marchais lentement !', 'But I was walking slowly!', 'surprise']],
    [['R', 'Alors, tu viens ?', 'So, are you coming?', 'joie'], ['S', 'Laisse-lui le temps. Tout le monde n’est pas un torrent.', 'Give them time. Not everyone’s a torrent.', 'tendresse']],
  ],
  abandon: [
    [['S', 'Bon. On nous a faussé compagnie.', 'Well. We’ve been given the slip.', 'tristesse'], ['R', 'C’est toi, tu parles trop !', 'It’s you, you talk too much!', 'malice']],
  ],
  revoir: [
    [['R', 'Allez, salut !', 'See you!', 'joie'], ['S', 'Au revoir. Tu nous retrouves à Bellecour, comme toujours.', 'Goodbye. You’ll find us at Bellecour, as always.', 'tendresse']],
  ],
};
// activité (id du lieu) → qui la défend, son argument, ce qu'ils disent en arrivant
export const ACTIVITES = {
  arcade: { qui: 'R', dit: ['La salle d’arcade ! Je te mets la pâtée quand tu veux !', 'The arcade! I’ll beat you any time!', 'joie'], la: [['R', 'Et voilà, la salle d’arcade ! Premier arrivé !', 'Here we are, the arcade! First!', 'joie'], ['S', 'On est arrivés ensemble. Entre, les bornes sont au fond.', 'We got here together. Go in, the machines are inside.', 'neutre']] },
  stand: { qui: 'R', dit: ['Le stand de tir ! Tu vises, tu tires, c’est simple !', 'The shooting range! You aim, you shoot, simple!', 'joie'], la: [['R', 'Le stand de tir ! Montre-lui ce que tu sais faire !', 'The shooting range! Show her what you can do!', 'joie'], ['S', 'Moi, je me mets derrière. Très loin derrière.', 'I’ll stand behind. Far behind.', 'surprise']] },
  motos: { qui: 'R', dit: ['Les motos ! Ça va vite, et ça fait du bruit !', 'The motorbikes! They’re fast, and they’re loud!', 'joie'], la: [['R', 'Regarde-moi ces motos ! Prends-en une !', 'Look at those bikes! Take one!', 'joie'], ['S', 'Et le casque ? Non, évidemment.', 'And the helmet? No, of course not.', 'malice']] },
  petanque: { qui: 'R', dit: ['La pétanque ! Dédé attend quelqu’un à plumer !', 'Pétanque! Dédé’s waiting for someone to fleece!', 'malice'], la: [['S', 'Le clos de pétanque. Ici, on ne court pas, Rodolphe.', 'The pétanque court. No running here, Rodolphe.', 'neutre'], ['R', 'Je peux courir après le cochonnet ?', 'Can I run after the jack?', 'joie']] },
  roue: { qui: 'S', dit: ['La grande roue. De là-haut, on voit les deux fleuves.', 'The big wheel. You can see both rivers from up there.', 'tendresse'], la: [['S', 'La grande roue. Monte, c’est le plus beau tour de Lyon.', 'The big wheel. Hop on, it’s the best ride in Lyon.', 'joie'], ['R', 'Un tour entier sans courir… Je t’attends en bas.', 'A whole ride without running… I’ll wait down here.', 'surprise']] },
  saintex: { qui: 'S', dit: ['La statue de Saint-Exupéry. Avec le Petit Prince, juste derrière lui.', 'The Saint-Exupéry statue. With the Little Prince, right behind him.', 'tendresse'], la: [['S', 'Lève les yeux. Il est né ici, tout près de la place.', 'Look up. He was born here, right by the square.', 'tendresse'], ['R', 'Et il est parti en avion ! Tu vois, il aimait aller vite.', 'And he left by plane! See, he liked going fast.', 'malice']] },
  'statue-vivante': { qui: 'S', dit: ['La statue vivante. C’est beau, quelqu’un qui sait ne pas bouger.', 'The living statue. It’s lovely, someone who knows how to stay still.', 'malice'], la: [['S', 'Voilà. Admire. Il n’a pas bougé depuis ce matin.', 'There. Admire. He hasn’t moved since this morning.', 'joie'], ['R', 'Je tiendrais jamais. Regarde, j’ai déjà bougé.', 'I could never do it. Look, I’ve already moved.', 'surprise']] },
  charite: { qui: 'S', dit: ['Le clocher de la Charité. Il est tout seul, on a démoli le reste.', 'The Charité bell tower. It stands alone, they tore down the rest.', 'neutre'], la: [['S', 'Le clocher de la Charité. Il ne reste que lui du vieil hôpital.', 'The Charité bell tower. It’s all that’s left of the old hospital.', 'neutre'], ['R', 'Un jumeau sans son jumeau, quoi. Bon, on s’en va, ça me rend triste.', 'A twin without his twin. Right, let’s go, it’s making me sad.', 'tristesse']] },
  bouquinistes: { qui: 'S', dit: ['Les bouquinistes, au bord de la Saône. Chez moi, en somme.', 'The booksellers, on the banks of the Saône. My place, really.', 'joie'], la: [['S', 'Les bouquinistes. Ouvre un livre au hasard, ça marche toujours.', 'The booksellers. Open a book at random, it always works.', 'joie'], ['R', 'J’ai lu la fin, c’est bon, on peut y aller ?', 'I’ve read the ending, can we go now?', 'malice']] },
};
const plat = [];
for (const [m, L] of Object.entries(SCENES)) L.forEach((s, i) => s.forEach((l, j) => plat.push([`${m}_${i}_${j}`, l])));
for (const [a, A] of Object.entries(ACTIVITES)) { plat.push([`dit_${a}`, [A.qui, ...A.dit]]); A.la.forEach((l, j) => plat.push([`la_${a}_${j}`, l])); }
export const TEXTES = Object.fromEntries(plat.map(([k, [qui, fr]]) => [k, [qui === 'R' ? 'K' : 'L', prononcer(fr)]]));
export const VOIX = { K: PNJ.K, L: PNJ.L }; // les timbres de Kévin et de Lucie, ceux de leurs réponses libres
/** une scène prête à jouer : [{ qui, texte, voix, mine }] */
export const scene = (m, i, en = false) => SCENES[m][i].map((l, j) => ({ qui: l[0], texte: en ? l[2] : l[1], voix: en ? null : `jumeaux/${m}_${i}_${j}`, mine: l[3] }));
export const pitch = (a, en = false) => ({ qui: ACTIVITES[a].qui, texte: ACTIVITES[a].dit[en ? 1 : 0], voix: en ? null : `jumeaux/dit_${a}`, mine: ACTIVITES[a].dit[2] });
export const arrivee = (a, en = false) => ACTIVITES[a].la.map((l, j) => ({ qui: l[0], texte: en ? l[2] : l[1], voix: en ? null : `jumeaux/la_${a}_${j}`, mine: l[3] }));

/** réponse libre du modèle, une réplique par ligne « R: … » / « S: … » → [{ qui, texte }] (quatre au plus) */
export function lireDuo(brut) {
  const L = []; for (const m of String(brut).matchAll(/(?:^|\n|\s)(R|S|Rodolphe|Solène|Solene)\s*:\s*([\s\S]*?)(?=(?:\n|\s)(?:R|S|Rodolphe|Solène|Solene)\s*:|$)/g)) { const texte = m[2].replace(/\s+/g, ' ').trim(); if (texte) L.push({ qui: m[1][0], texte }); }
  return L.length ? L.slice(0, 4) : [{ qui: 'S', texte: String(brut).replace(/\s+/g, ' ').trim() }];
}
