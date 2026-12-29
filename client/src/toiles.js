// LES IMAGES PEINTES PAR LE JEU SURVIVENT À LA CARTE GRAPHIQUE (29/12/2026, capture de Polo : murs blancs, toits et sol noirs).
// Quand l'onglet passe derrière une autre appli, Android peut tuer la carte graphique du navigateur. Three renvoie alors toutes ses textures…
// mais les toiles 2D dessinées PAR cette carte (façades, toits, sols, enseignes : ~450) ont été effacées avec elle : il renvoyait du vide.
// Ici, toute toile HORS de la page est peinte en mémoire centrale (`willReadFrequently`) : rien à perdre, et l'envoi en texture ne passe plus
// par une relecture. Restent à la carte graphique : les toiles affichées dans la page et celles qui recopient l'image du jeu à chaque image,
// qui le demandent en toutes lettres (`{ willReadFrequently: false }`). À importer AVANT tout le reste. Banc : banc-vues.mjs --perte.
const demander = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (genre, options) {
  if (genre === '2d' && !this.isConnected && options?.willReadFrequently === undefined) options = { ...options, willReadFrequently: true };
  return demander.call(this, genre, options);
};
