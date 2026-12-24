// Textes de la salle d'exposition de l'aiguille du Midi — écrits pour le jeu,
// jamais recopiés. Sources de chaque fait : docs/AIGUILLE-DU-MIDI.md. PUR.
// `an` : grand chiffre du panneau ; `court` : texte peint sur le panneau ;
// `long` : ce qu'on lit de près (E). `dessin` : nom du dessin (musee.js).
export const PANNEAUX = [
  {
    id: 'balmat-paccard', an: '1786', titre: 'Balmat et Paccard', dessin: 'premiere',
    court: 'Un chercheur de cristaux et le médecin du village arrivent les premiers en haut du Mont Blanc.',
    long: 'Le 8 août 1786, deux hommes de Chamonix sortent au sommet du Mont Blanc : Jacques Balmat, qui court la montagne pour ses cristaux, et Michel-Gabriel Paccard, le médecin de la vallée.\n\nPersonne n’y était monté avant eux. Balmat racontera l’affaire à son avantage et le docteur passera longtemps au second plan.\n\nUn an plus tard, le 3 août 1787, Balmat y conduit Horace-Bénédict de Saussure, le savant genevois qui avait promis une récompense à qui trouverait le chemin.',
  },
  {
    id: 'marie-paradis', an: '1808', titre: 'Marie Paradis', dessin: 'marie',
    court: 'Servante à Chamonix, elle est la première femme au sommet du Mont Blanc.',
    long: 'Le 14 juillet 1808, Marie Paradis, servante à Chamonix, suit Jacques Balmat et sa cordée. On dort aux Grands Mulets, puis l’altitude la rattrape : à bout de souffle, elle finit soutenue par ses compagnons — mais elle finit.\n\nPremière femme en haut du Mont Blanc, elle y gagne un surnom, « Marie du Mont Blanc », et prend l’habitude, dit-on, d’offrir à boire et à manger aux grimpeurs de passage.',
  },
  {
    id: 'compagnie', an: '1821', titre: 'La Compagnie des guides', dessin: 'cordee',
    court: 'Les guides de la vallée s’unissent : c’est la plus ancienne compagnie de guides du monde.',
    long: 'Depuis l’exploit de 1786, tout le monde veut voir les glaciers, et il faut quelqu’un pour y mener. En 1821, les guides de Chamonix se regroupent : leur compagnie est la plus ancienne au monde.\n\nLongtemps, il a fallu être né dans la vallée pour en être. Et il faudra attendre 1985 pour qu’une femme, Sylviane Tavernier, y soit admise.',
  },
  {
    id: 'henriette', an: '1838', titre: 'Henriette d’Angeville', dessin: 'henriette',
    court: 'On lui propose de suivre les messieurs. Elle préfère mener sa propre expédition.',
    long: 'Le 4 septembre 1838, Henriette d’Angeville quitte le bivouac à 2 heures du matin. À 13 h 15 elle est au sommet.\n\nOn lui avait suggéré de se joindre à des cordées d’hommes : elle a refusé et monté la sienne, avec Joseph-Marie Couttet, cinq autres guides et six porteurs. Au retour, Marie Paradis, invitée par ses soins, vient la féliciter.\n\nElle grimpera longtemps : sa dernière course, elle la fait à 65 ans.',
  },
  {
    id: 'straton-charlet', an: '1876', titre: 'Isabella et Jean', dessin: 'hiver',
    court: 'Janvier 1876 : première ascension hivernale du Mont Blanc. Elle est anglaise, il est guide.',
    long: 'En janvier 1876, l’Anglaise Isabella Straton réussit la première ascension du Mont Blanc en plein hiver, avec les guides Jean Charlet et Sylvain Couttet. Les journaux en parlent jusqu’à l’étranger.\n\nEn novembre, Isabella et Jean se marient. Ils prennent tous les deux le nom de Charlet-Straton, s’installent à Argentière, au bout de la vallée, et grimpent ensemble une vingtaine d’années.',
  },
  {
    id: 'vallot', an: '1890', titre: 'La cabane de Vallot', dessin: 'vallot',
    court: 'Un observatoire à 4 362 m, monté à dos d’homme par cent dix guides et porteurs.',
    long: 'Joseph Vallot veut étudier la haute montagne sans avoir à en redescendre. En 1887, il passe trois jours et trois nuits sous la tente au sommet du Mont Blanc.\n\nEn 1890, environ cent dix guides et porteurs lui montent, en huit jours, une cabane en pièces détachées à 4 362 mètres. On y étudie la météo, l’air raréfié et les glaciers.\n\nIl retourne au sommet pour la trente-quatrième et dernière fois en 1920, à 66 ans.',
  },
  {
    id: 'grands-guides', an: '1950', titre: 'Les grands guides', dessin: 'annapurna',
    court: 'De l’aiguille Verte à l’Annapurna : la vallée part grimper le reste du monde.',
    long: 'Armand Charlet, né à Argentière en 1900, a gravi cent fois l’aiguille Verte, par quatorze itinéraires dont sept nouveaux. Il a aussi formé des générations de guides à l’école de Chamonix.\n\nEn 1950, trois guides de la vallée, Louis Lachenal, Lionel Terray et Gaston Rébuffat, sont de l’expédition française à l’Annapurna : le premier sommet de plus de 8 000 mètres jamais gravi.',
  },
  {
    id: 'aiguille', an: '1955', titre: 'L’aiguille et son câble', dessin: 'cable',
    court: 'Près de 3 km de câble sans un pylône, et l’ascenseur dans le rocher pour finir.',
    long: 'L’aiguille du Midi est gravie dès le 4 août 1818. Il faudra ensuite s’y reprendre : un premier téléphérique commencé en 1909 n’arrivera jamais en haut.\n\nCelui que tu viens de prendre est construit de 1951 à 1955. Son second tronçon franchit près de 3 km d’un seul jet, sans pylône, et il reste le plus haut du monde pendant une vingtaine d’années.\n\nPour finir, un ascenseur monte de 65 mètres dans le piton central, jusqu’à la terrasse, à 3 842 mètres.',
  },
];
export const VITRINES = [
  { id: 'cristaux', titre: '💎 La vitrine du cristallier', long: 'Des quartz fumés de la vallée, un baromètre et un thermomètre.\n\nAvant de mener des voyageurs, beaucoup de guides cherchaient des cristaux dans les fours, ces poches qui s’ouvrent dans le granite. Et avant les satellites, on mesurait l’altitude au baromètre : plus on monte, moins l’air pèse.' },
  { id: 'materiel', titre: '🪢 Le matériel d’autrefois', long: 'Une corde de chanvre, un piolet à manche de bois, des crampons forgés, une lanterne à bougie et des chaussures à clous.\n\nMouillée puis gelée, la corde devenait raide comme un bâton. Tout cela se portait en plus du reste… et du casse-croûte.' },
  { id: 'maquette', titre: '🗺️ Le massif en miniature', long: 'Onze kilomètres de montagne sur une table, au vrai relief : Chamonix d’un côté, le Mont Blanc de l’autre.\n\nLe fil rouge suit, à peu près, le chemin de 1786 : la montagne de la Côte entre deux glaciers, les Grands Mulets, le Grand Plateau, puis le sommet. L’épingle jaune, c’est toi.' },
];
