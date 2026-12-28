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
];
export const tenueDe = (code) => TENUES[code] ?? TENUES[0];
export const codeTenue = (id) => Math.max(0, TENUES.findIndex((t) => t.id === id));
/** valeur reçue du réseau, bornée */
export const tnValide = (v) => { const n = Math.floor(Number(v) || 0); return n > 0 && n < TENUES.length ? n : 0; };

export const SILENCE = { duree: 60, rayon: 9, vitesse: 0.35 }; // s, m, m/s
/** minute de silence : `t` s écoulées ; un pas ou une arme en main et elle reprend du début */
export function silence(t, dt, { d, v, arme }) { return d < SILENCE.rayon && v < SILENCE.vitesse && !arme ? t + dt : 0; }
