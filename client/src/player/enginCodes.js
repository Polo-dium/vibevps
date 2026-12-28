// Codes réseau de ce qu'un joueur utilise (champs optionnels de l'état `s`,
// relayés par le serveur dans `states`) — lus par controls.netState et par
// les joueurs distants (remotes.js → world/equipement.js).
// `eq` : bits d'équipement visible des autres
export const EQ_JETPACK = 1; // jetpack en vol (dos + flammes)
export const EQ_PARACHUTE = 2; // voile ouverte
export const EQ_PEDALO = 4; // pédalo à tête de canard (cap = `vry`)
export const EQ_ASSIS = 8; // assis dans un TER (cap = `vry`, terRide.js)
export const EQ_CANNE = 16; // canne à pêche en main (fishing.js)
export const EQ_MOTONEIGE = 32; // motoneige (cap = `vry`, position de la selle = `state.engin.p` ; motoneige.js)
export const EQ_VTT = 64; // VTT (cap = `vry`, position du vélo = `state.engin.p` ; vtt.js)
export const EQ_COURSE = 128; // en course chronométrée à VTT : personne ne peut le blesser (ws.js)
export const EQ_WINGSUIT = 256; // en wingsuit (cap = `vry`, position = le ventre `state.engin.p` ; wingsuit.js)
export const EQ_PARAPENTE = 512; // avec EQ_PARACHUTE : voile de parapente, assis dans la sellette (cap = `vry` ; glisse.js)
export const EQ_TELEPHONE = 1024; // téléphone en main (ui/telephone.js) ; `state.telEq`
// `vt` : modèle de la voiture conduite (rang dans cette liste, ne jamais
// réordonner : les anciens clients liraient un autre modèle)
export const CAR_KINDS = ['cabrio', 'citadine', 'berline', 'coupe', 'suv', 'utilitaire', 'sport', 'moto', 'hyper', 'gt', 'char', 'f1'];
