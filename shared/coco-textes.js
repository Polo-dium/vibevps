// RÉPLIQUES ÉCRITES de « coco.png » (V3, 22/12/2026). Une seule source : le jeu
// les affiche en sous-titres, tools/voix/generer.py en fait des fichiers son
// (client/public/voix/coco/<id>.mp3). Aucun nom de joueur dedans : une réplique
// enregistrée ne peut pas le dire. Changer un texte = régénérer sa voix
// (tools/test-coco.mjs compare avec client/public/voix/coco/index.json).
// G = le Gardien, C = Coco, S = le Stagiaire.
export const TEXTES = {
  // entrée
  g_bonsoir: ['G', 'Bonsoir. Deux opérateurs, c’est le règlement. Posez vos affaires, ou pas.'],
  g_seul: ['G', 'Laboratoire municipal, bonsoir. Il faut être deux. Envoyez l’invitation à quelqu’un de confiance. Ou à quelqu’un.'],
  g_entrez: ['G', 'Un bouton chacun, en même temps. C’est écrit de ne pas appuyer, mais c’est pour les autres.'],
  g_presque: ['G', 'Presque. Les deux, en même temps. Comptez jusqu’à trois.'],
  g_revoila: ['G', 'Vous revoilà. On ne s’était pas inquiétés.'],
  g_depart: ['G', 'Il manque un opérateur. Elle a l’habitude des départs.'],
  s_bonjour: ['S', 'Bonjour ! C’est mon premier jour ! Appuyez, je tiens l’autre bouton !'],
  // révélation
  g_voila: ['G', 'Voilà. C’est elle.'],
  g_test: ['G', 'Une image de test. Posée là en quatre-vingt-dix-huit. Depuis, tout Lyon s’appuie dessus.'],
  g_supprimer: ['G', 'Si on la supprime, tout s’arrête. Enfin, c’est ce qu’on dit. Personne n’a jamais essayé.'],
  c_fruit: ['C', 'Je ne suis pas un fruit de production. Je suis un fruit critique.'],
  g_froid: ['G', 'Son socle chauffe. Il faut la mettre au froid, tout au fond. L’un la porte. L’autre regarde où il marche.'],
  c_bonsoir: ['C', 'Bonsoir. Vous allez me voir un peu partout. C’est normal.'],
  s_derriere: ['S', 'Passez devant ! Moi, je marche exactement dans vos pas !'],
  g_arme: ['G', 'Voilà, les dalles sont réveillées. Le porteur passe en premier. C’est lui qu’elles surveillent.'],
  g_guidez: ['G', 'Votre collègue ne voit plus le sol. Vous, si. Dites-lui où marcher.'],
  c_seule: ['C', 'Pas toute seule avec vous. Je ne vous connais pas.'],
  // chutes
  g_tombe1: ['G', 'Ah. Il a trouvé la fosse. Penchez-vous, et lancez la corde.'],
  g_tombe2: ['G', 'Encore ? Ils vont finir par s’attacher.'],
  g_tombe3: ['G', 'Bon. Je souligne un peu les bonnes dalles. Ne le dites pas à la direction.'],
  c_pardon: ['C', 'C’est moi. Pardon.'],
  c_mardi: ['C', 'Je crois que vous avez déplacé le mardi.'],
  c_serpents: ['C', 'Ne bougez pas. Ils n’aiment pas les nouveaux.'],
  c_tigre: ['C', 'La porte, là. Elle n’était pas ouverte, avant.'],
  s_corde: ['S', 'Tenez ! La corde ! Je crois que c’est une corde !'],
  s_bout: ['S', 'Ah. Il fallait garder un bout.'],
  g_vite: ['G', 'La corde. Maintenant. Il n’a pas mangé depuis mardi.'],
  g_mort: ['G', 'Bon. On reprend au début. C’était un bon opérateur.'],
  g_corde: ['G', 'Rien de cassé. Un mardi, à tout casser. Reprenez-la doucement.'],
  // relais et contrôle visuel
  g_relais: ['G', 'Relais. On change de porteur.'],
  c_suivant: ['C', 'J’ai adoré. Au suivant.'],
  c_encore: ['C', 'Encore vous ? Non. J’ai droit à l’autre.'],
  s_pause: ['S', 'Je prendrais bien le relais, mais je suis en pause. C’est dans ma convention.'],
  s_leger: ['S', 'Je m’occupe des leviers ! Moi, je ne pèse rien, c’est dans mon contrat !'],
  c_loin: ['C', 'Il ira loin.'],
  c_montrer: ['C', 'Regardez-moi bien. J’aurai quelque chose à vous montrer.'],
  g_leviers: ['G', 'Les leviers sont sur le mur de gauche. Votre collègue sait lequel. Pas vous.'],
  g_faux1: ['G', 'Ça, c’était le levier du jeudi.'],
  g_faux2: ['G', 'Vous venez d’éteindre une quenelle. Le symbole a changé.'],
  g_valide: ['G', 'Contrôle visuel validé. Vous voyez, quand on se parle.'],
  g_insouciant: ['G', 'Vous, vous pouvez marcher dessus. Vous ne dépendez de rien. C’est un peu triste, d’ailleurs.'],
  // la porte timide
  g_timide: ['G', 'La porte suivante est timide. Dès qu’on la regarde, elle se ferme.'],
  c_timide: ['C', 'Je la comprends.'],
  g_timide2: ['G', 'Tournez-lui le dos. Tous les deux. Et reculez, l’air de rien.'],
  g_timide3: ['G', 'Très naturel. Bravo.'],
  // où la ranger
  g_ranger: ['G', 'Bien. Trouvez-lui un endroit froid. Ne vous trompez pas, la pièce est susceptible.'],
  c_serveur: ['C', 'Il fait quarante et un degrés là-dedans. Je suis une noix, pas une tarte.'],
  g_negatif: ['G', 'Vous l’avez surchauffée. Maintenant, tout est en négatif. Ça passe.'],
  c_corbeille: ['C', 'La corbeille ? J’ai un CDI.'],
  g_renverse: ['G', 'Vous avez jeté le bas. Il ne reste que le haut. Cherchez l’interrupteur, il est par terre. Enfin, au plafond.'],
  g_endroit: ['G', 'Voilà. Le sol est revenu. On ne l’avait pas prévenu non plus.'],
  c_cafe: ['C', 'Du café froid. Enfin quelqu’un qui réfléchit.'],
  // la fin
  g_ecran: ['G', 'Non, non, non. L’ordinateur l’a avalée. Il demande s’il faut la supprimer.'],
  g_boutons: ['G', 'N’appuyez pas. Surtout pas tous les deux. Surtout pas en même temps.'],
  g_bon: ['G', 'Bon. Bon, bon, bon.'],
  g_rien: ['G', 'Eh bien, rien. Lyon tient. Vingt-huit ans que je la garde, et elle ne servait à rien.'],
  g_indis: ['G', 'Heureusement que moi, je suis indispens…'],
  c_jamais: ['C', 'On n’a jamais osé lui dire.'],
  c_lui: ['C', 'L’image de test, c’était lui.'],
  c_venez: ['C', 'Venez. Je vous montre ce qui tient debout sans nous.'],
  c_lyon: ['C', 'Lyon. Elle tient toute seule. Elle a toujours tenu toute seule.'],
  c_petits: ['C', 'Les deux petits, dans la maquette, c’est vous. Bougez, vous verrez.'],
  c_tete: ['C', 'Ne levez pas la tête.'],
  g_croispas: ['G', 'J’y crois pas. Vingt-huit ans qu’on me fait croire que l’image de test, c’était elle.'],
  g_charge: ['G', 'Et vous, là, derrière l’écran. Vous êtes sûrs d’être chargés ?'],
  c_bien: ['C', 'Il le prend très bien. Pour une image.'],
  c_poste: ['C', 'Il me faut un nouveau gardien. Vous commencez mardi.'],
  // à côté
  g_png: ['G', 'Oui, c’est une image. Elle a plus de responsabilités que moi.'],
  g_gif: ['G', 'Avant elle, il y avait un GIF. Il bougeait trop. La Saône débordait.'],
  g_mots: ['G', 'Prenez votre temps. Moi, je fais les mots croisés. Nécessaire et poilue, en onze lettres.'],
  g_chaise: ['G', 'La chaise au plafond ? Elle est en pause.'],
  g_plat: ['G', 'Si votre collègue vous paraît plat, c’est normal. Il n’est pas chargé.'],
  c_copie: ['C', 'C’est une copie. Elle n’a pas de CDI.'],
  c_copie2: ['C', 'Encore une copie. Bientôt, on sera un service.'],
  g_copie: ['G', 'Vous venez d’inventer la dépendance circulaire. Arrêtez.'],
  // EN VILLE (world/cocoVille.js) : la cabine téléphonique, puis l'interphone de
  // la porte de service. Ton parfaitement administratif : rien d'absurde dehors.
  v_allo: ['G', 'Allô ? Ne raccrochez pas. C’est le Laboratoire municipal.'],
  v_chauffe: ['G', 'J’ai une dépendance qui chauffe. Trente et un degrés. Il me faut deux opérateurs, et un peu de discrétion.'],
  v_porte: ['G', 'La porte de service, derrière la salle d’arcade. Un bouton chacun, en même temps.'],
  v_ami: ['G', 'Venez avec quelqu’un. Quelqu’un qui sait marcher. Pas tout droit, non. Juste marcher.'],
  v_salut: ['G', 'Je vous laisse. Officiellement, il n’y a pas de téléphone ici.'],
  v_rappel: ['G', 'Oui ? Derrière la salle d’arcade. La porte de service. Je ne bouge pas, de toute façon.'],
  v_apres: ['G', 'Allô ? C’est moi. Enfin, c’est une image de moi. Tout va bien. Je m’habitue.'],
  i_seul: ['G', 'Vous êtes seul. Le règlement dit deux. J’ai bien un stagiaire, mais je préfère prévenir.'],
  i_inconnu: ['G', 'Service fermé au public. À moins que vous ne veniez pour la dépendance.'],
  i_deux: ['G', 'Deux. Enfin. Entrez, et essuyez vos pieds.'],
  i_apres: ['G', 'Elle n’est plus là. Mais si ça vous manque, on peut recommencer.'],
  g_recommence: ['G', 'On recommence ? Très bien. Bonsoir. Je ne vous ai jamais vus.'],
};
// Voix : description donnée au modèle, puis la phrase qui fixe le timbre
// (f0 : hauteur voulue en Hz ; on retire tant que le timbre n'y est pas)
export const VOIX = {
  G: { nom: 'Gardien', instruct: 'Voix d’homme français de soixante ans, grave, un peu éraillée, fatiguée et placide. Gardien de nuit municipal blasé, pince-sans-rire, débit lent et posé, aucune emphase, ton parfaitement ordinaire.', ref: 'Bonsoir. Laboratoire municipal. Je suis de garde cette nuit, comme toutes les nuits. Asseyez-vous, ou pas.' },
  C: { nom: 'Coco', f0: [160, 245], accent: true, instruct: 'Adult female voice, 45 years old, clearly a woman, medium pitch (around 200 Hz). Native French speaker from Paris with a pure standard Parisian accent: French uvular r, crisp pure vowels, no trace of any English or American accent. Calm, elegant, slightly haughty, dry deadpan humour, slow relaxed pace, close to the microphone.', ref: 'Bonsoir. Je suis une noix de coco. J’ai trente ans de service, beaucoup de responsabilités, et très peu de vacances.' },
  S: { nom: 'Le Stagiaire', f0: [95, 185], instruct: 'Adult male voice, 25 years old, low-to-medium pitched masculine chest voice (around 130 Hz), native French speaker. Eager, friendly office trainee, slightly out of breath, smiling, fast but clear. Definitely not a child, not a woman, not high-pitched.', ref: 'Bonjour. Je suis le stagiaire. C’est mon premier jour ici, et franchement, je suis très content d’être là.' },
};
