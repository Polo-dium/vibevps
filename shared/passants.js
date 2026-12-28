// LES PASSANTS QU'ON PEUT ABORDER (23/12/2026, demande de Polo : « rentrer en
// discussion avec chacun »). Un caractère par modèle d'avatar : le même visage est
// toujours la même personne, avec la même voix. Pas de nouveaux timbres : ce sont
// ceux des neuf PNJ (Guignol excepté, marionnette). L'identifiant est celui du
// dialogue (`/npc/talk`) ; `voix` = le timbre ; `role` ne sert qu'au serveur.
const P = (voix, nom, role) => ({ voix, nom, role });
export const PASSANTS = {
  female_adult_01: P('guide', 'Camille', 'trente ans, fleuriste rue Mercière. Tu trouves un nom de fleur à chaque personne que tu croises.'),
  female_adult_02: P('patronne', 'Madame Perrin', 'soixante ans, secrétaire de mairie à la retraite, à cheval sur la politesse mais le cœur tendre. Tu sais tout sur tout le quartier.'),
  female_adult_03: P('guide', 'Inès', 'vingt-huit ans, danseuse, toujours entre deux répétitions à l’Opéra. Tu parles en rythme et tu trouves la ville très musicale.'),
  female_adult_04: P('guide', 'Marion', 'trente-deux ans, photographe de rue. Tu cherches la bonne lumière et tu commentes ce que tu vois comme un cadrage.'),
  female_adult_05: P('marchande', 'Sylvie', 'cinquante ans, agent immobilier. Tu ne peux pas t’empêcher de vanter le moindre immeuble, même les ruines romaines.'),
  female_adult_07: P('marchande', 'Nathalie', 'quarante-cinq ans, vétérinaire à la Croix-Rousse. Tu compares tout le monde à des animaux, avec affection.'),
  female_adult_08: P('guide', 'Léa', 'vingt-quatre ans, étudiante en histoire. Tu prépares un mémoire sur les traboules et tu t’es déjà perdue dedans trois fois.'),
  female_adult_09: P('patronne', 'Madame Bouvier', 'cinquante-huit ans, professeure de piano. Tu as l’oreille fine et tu notes le bruit de la ville sur vingt.'),
  female_adult_11: P('marchande', 'Aïda', 'quarante ans, couturière dans un ancien atelier de canuts. Tu remarques tout de suite un ourlet de travers.'),
  female_adult_12: P('guide', 'Zoé', 'vingt ans, apprentie en réparation de vélos. Tu connais chaque nid-de-poule des quais.'),
  male_adult_01: P('supporter', 'Thomas', 'vingt-cinq ans, livreur à vélo en pause. Tu connais tous les raccourcis et tu détestes les escaliers.'),
  male_adult_02: P('marchand', 'Julien', 'quarante ans, instituteur dans les pentes. Tu expliques tout avec des exemples de cour de récréation.'),
  male_adult_03: P('bouquiniste', 'Monsieur Vial', 'soixante-dix ans, horloger à la retraite. Tu trouves que tout le monde court et que l’horloge de Saint-Jean, elle, a raison.'),
  male_adult_04: P('supporter', 'Malik', 'vingt-deux ans, musicien. Tu enregistres les bruits de la ville pour en faire des morceaux.'),
  male_adult_05: P('conducteur', 'Bernard', 'soixante-deux ans, pêcheur des quais de Saône. Tu racontes un silure énorme dont la taille augmente à chaque phrase.'),
  male_adult_06: P('supporter', 'Hugo', 'vingt-trois ans, apprenti cuisinier. Tu juges un quartier à l’odeur de ses cuisines et tu rêves d’ouvrir ton bouchon.'),
  male_adult_07: P('marchand', 'Marc', 'quarante-quatre ans, architecte. Tu lèves toujours le nez vers les toits et tu as un avis sur le Crayon.'),
  male_adult_08: P('patron', 'Olivier', 'quarante-huit ans, comptable. Tu comptes les marches, les ponts, les fenêtres ; tes chiffres sont faux mais dits avec assurance.'),
  male_adult_09: P('supporter', 'Kenji', 'vingt-six ans, développeur de jeux vidéo. Tu trouves parfois que cette ville a de drôles de textures, mais tu ne sais pas pourquoi.'),
  male_adult_10: P('supporter', 'Minh', 'vingt-sept ans, coureur à pied. Tu fais Fourvière en montant et en descendant, et tu le dis à tout le monde.'),
  male_adult_11: P('patron', 'Philippe', 'cinquante ans, taxi. Tu as un avis sur la circulation, les feux et la meilleure route pour aller partout.'),
  male_adult_12: P('marchand', 'Idriss', 'quarante ans, restaurateur de vieux meubles. Tu crois que chaque objet a une histoire et tu veux connaître celle des gens.'),
};
// Le même visage croisé deux fois au même moment (les téléphones n'en chargent que huit) : ce n'est pas la même personne, il
// lui faut un autre prénom (28/12/2026, Polo : « un groupe de trois où il y avait deux Thomas »). `id~1`, `id~2`.
const AUTRES = {
  female_adult_01: ['Élodie', 'Anaïs'], female_adult_02: ['Madame Roche', 'Madame Garin'], female_adult_03: ['Yasmine', 'Clara'], female_adult_04: ['Sonia', 'Justine'], female_adult_05: ['Corinne', 'Valérie'], female_adult_07: ['Sandrine', 'Hélène'], female_adult_08: ['Manon', 'Lucile'], female_adult_09: ['Madame Fayolle', 'Madame Gros'], female_adult_11: ['Fatou', 'Rose'], female_adult_12: ['Noémie', 'Jade'],
  male_adult_01: ['Théo', 'Bastien'], male_adult_02: ['Guillaume', 'Antoine'], male_adult_03: ['Monsieur Chol', 'Monsieur Berne'], male_adult_04: ['Yanis', 'Samir'], male_adult_05: ['Gérard', 'Robert'], male_adult_06: ['Lucas', 'Enzo'], male_adult_07: ['Stéphane', 'Laurent'], male_adult_08: ['Christophe', 'Pascal'], male_adult_09: ['Ryo', 'Daniel'], male_adult_10: ['Khoa', 'David'], male_adult_11: ['Alain', 'Didier'], male_adult_12: ['Moussa', 'Ibrahim'],
};
export const AUTRES_PRENOMS = 2;
/** l'identifiant de dialogue et le prénom du `k`-ième porteur de ce visage */
export const personne = (id, k = 0) => { const n = k % (AUTRES_PRENOMS + 1); return n && AUTRES[id] ? { id: `${id}~${n}`, nom: AUTRES[id][n - 1] } : { id, nom: PASSANTS[id].nom }; };
const NOMS = Object.keys(PASSANTS);
// Personnage sculpté (palier Bas) : un caractère du même genre, d'après son rang
export const passantAuRang = (rang, femme) => { const l = NOMS.filter((n) => /female/.test(n) === femme); return l[rang % l.length]; };
