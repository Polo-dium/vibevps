// TENUES DU JOUEUR (28/12/2026, demande de Polo : le soldat d'office, « après on pourra choisir le garde royal
// ou le poilu, débloquable en jouant ») — PUR. Le RANG est un code réseau (champ `tn`, en FIN de ligne de
// `states`) : ajouter en fin, ne jamais réordonner. `avatar` : public/avatars/<nom>.glb, et ses mains de la
// première personne mains_<nom>.glb. `sobre` : ni doigt d'honneur, ni danse, ni gag — on ne plaisante pas avec lui.
export const TENUES = [
  { id: 'soldat', avatar: 'soldat', emoji: '🪖', nom: 'Soldat', comment: 'La tenue de tous les jours.' },
  { id: 'garde_royal', avatar: 'garde_royal', emoji: '⚜️', nom: 'Garde royal', comment: 'Mets hors de combat les quatre gardes de Louis XIV, place Bellecour.',
    gagne: '⚜️ Tenue du garde royal gagnée. Les quatre ont abandonné leurs effets.' },
  { id: 'poilu', avatar: 'poilu', emoji: '🎖️', nom: 'Poilu', sobre: true, comment: 'Île du Souvenir, parc de la Tête d’Or : une minute de silence près du soldat, sans arme et sans bouger.',
    gagne: 'Tu peux porter la tenue du poilu.' },
  // LA FRIPERIE (28/12/2026, world/boutiques.js) : tenues de ville, offertes à la cabine d'essayage. `boutique` : pas de
  // défi à remplir ; `mains: null` : bras sculptés, dans la manche de la tenue (player/arms.js)
  ...[['ville_chemise', 'male_adult_08', '👔', 'Chemise bleue, manches retroussées'],
    ['ville_denim', 'male_adult_12', '🧢', 'Veste en jean'],
    ['ville_rouge', 'male_adult_06', '❤️', 'Maillot rouge et jean'],
    ['ville_ancien', 'male_adult_07', '🧥', 'Veste de travail'],
    ['ville_tweed', 'male_adult_03', '🎩', 'Veste de tweed'],
    ['ville_blouson', 'male_adult_04', '🎧', 'Blouson noir et baskets'],
    ['ville_survet', 'male_adult_10', '🏃', 'Survêtement rouge'],
    ['ville_tshirt', 'male_adult_09', '🎮', 'Tee-shirt noir et jean'],
    ['ville_noire', 'male_adult_11', '🖤', 'Chemise noire et jean'],
    ['ville_pull', 'male_adult_02', '🧶', 'Pull beige'],
    ['ville_polo', 'male_adult_01', '👕', 'Polo rayé et bermuda'],
    ['ville_gilet', 'male_adult_05', '🎣', 'Gilet de baroudeur'],
    ['ville_cuir', 'female_adult_04', '🏍️', 'Blouson de cuir et bottes'],
    ['ville_capuche', 'female_adult_12', '🛹', 'Sweat à capuche et bermuda'],
    ['ville_concert', 'female_adult_08', '🎸', 'Tee-shirt gris et jean troué'],
    ['ville_chemisier', 'female_adult_01', '👚', 'Chemisier rose et jean'],
    ['ville_blazer', 'female_adult_05', '🌸', 'Blazer rose et jean'],
    ['ville_cavaliere', 'female_adult_07', '🐎', 'Veste cintrée et bottes'],
    ['ville_tunique', 'female_adult_03', '💜', 'Tunique violette'],
    ['ville_maille', 'female_adult_02', '🤍', 'Pull clair et jupe en jean'],
    ['ville_gilet_long', 'female_adult_09', '🍂', 'Long gilet de laine'],
    ['ville_robe', 'female_adult_11', '👗', 'Robe en maille et bottes'],
    ['ville_tailleur', 'business_female_01', '💼', 'Tailleur noir']].map(([id, avatar, emoji, nom]) => ({ id, avatar, emoji, nom, boutique: true, mains: null })),
];
export const tenueDe = (code) => TENUES[code] ?? TENUES[0];
export const codeTenue = (id) => Math.max(0, TENUES.findIndex((t) => t.id === id));
/** valeur reçue du réseau, bornée */
export const tnValide = (v) => { const n = Math.floor(Number(v) || 0); return n > 0 && n < TENUES.length ? n : 0; };

export const SILENCE = { duree: 60, rayon: 9, vitesse: 0.35 }; // s, m, m/s
/** minute de silence : `t` s écoulées ; un pas ou une arme en main et elle reprend du début */
export function silence(t, dt, { d, v, arme }) { return d < SILENCE.rayon && v < SILENCE.vitesse && !arme ? t + dt : 0; }
