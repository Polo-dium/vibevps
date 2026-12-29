// L'ALERTE ROUGE DU FORT (29/12/2026, demande de Polo : « un collègue a tué des militaires dans la base et il s'est rien
// passé. Il faudra faire passer en alerte rouge, avec les lumières en rouge, une sirène, et plein de fantassins qui sortent
// en armes pour venir te descendre »). Règles et textes PURS (ni three.js, ni DOM, ni horloge) : tools/test-alerte-fort.mjs.
// Le client les joue pour SON joueur (alerte.js) : rien sur le réseau, sauf les dégâts (`ouch`).
import { YA, YB, YR, AX, CZ } from './plan.js';

/** corps à la fois et en tout, selon ce que l'appareil peut animer */
export const EFFECTIFS = { bas: { corps: 5, total: 14 }, moyen: { corps: 7, total: 20 }, eleve: { corps: 10, total: 26 } };
export const PV_SOLDAT = 90, PV_FIGURANT = 90;
// une balle, une rafale, secondes entre deux balles, justesse (mêmes champs que TIR de riposte.js)
export const ARMES = {
  famas: { dmg: 5, rafale: [3, 6], cadence: 0.11, juste: 0.4, portee: 90 },
  mp5: { dmg: 4, rafale: [4, 7], cadence: 0.12, juste: 0.38, portee: 60 },
};
export const armeDeSoldat = (n) => (n % 3 === 2 ? 'mp5' : 'famas');
export const TIREURS = 4; // au plus tant qui tirent à la fois : les autres bougent

const PREMIERE = 2.6; // s : le temps que la sirène parte
const RENFORT = 13; // s entre deux vagues, moins si la précédente est presque à terre
export const SEMEE = 24; // s sans être vu, là où il n'y a pas de caméra
export const SORTIE = 7; // s hors du fort

/** Quand déclencher : un militaire à terre, ou deux balles qui portent en vingt secondes (une seule, perdue, ne fait rien). */
export function creerFautes() {
  let n = 0, t0 = -99;
  return { touche(t, mort = false) { if (t - t0 > 20) n = 0; t0 = t; n++; if (!mort && n < 2) return false; n = 0; return true; }, zero() { n = 0; } };
}

/** l'état de l'alerte ; `tic` rend { arrivent, fin } — fin : 'vaincue' | 'semee' | 'sortie' | null */
export function creerAlerteRouge({ corps, total } = EFFECTIFS.moyen) {
  const A = {
    en: false, t: 0, vague: 0, reste: 0, sortis: 0, abattus: 0, cache: 0, dehors: 0, attente: 0, total, corps,
    lancer() { Object.assign(A, { en: true, t: 0, vague: 0, reste: 0, sortis: 0, abattus: 0, cache: 0, dehors: 0, attente: PREMIERE }); },
    arreter() { A.en = false; A.reste = 0; },
    /** un homme est vraiment entré (pas de place : on réessaiera) */
    entre() { A.sortis++; A.reste = Math.max(0, A.reste - 1); },
    abattu() { A.abattus++; },
    tic(dt, { vivants = 0, vu = true, dedans = true } = {}) {
      if (!A.en) return { arrivent: 0, fin: null };
      A.t += dt; A.attente -= dt; A.cache = vu ? 0 : A.cache + dt; A.dehors = dedans ? 0 : A.dehors + dt;
      if (A.dehors > SORTIE) return { arrivent: 0, fin: 'sortie' };
      if (A.cache > SEMEE) return { arrivent: 0, fin: 'semee' };
      if (A.sortis >= total && vivants === 0) return { arrivent: 0, fin: 'vaincue' };
      if (A.reste <= 0 && A.sortis < total && (A.attente <= 0 || (A.vague > 0 && vivants <= 1 && A.attente < RENFORT - 4))) { // la vague suivante, plus grosse
        A.vague++; A.reste = Math.min(total - A.sortis, 3 + A.vague); A.attente = RENFORT;
      }
      return { arrivent: Math.max(0, Math.min(A.reste, corps - vivants)), fin: null };
    },
  };
  return A;
}

/** Par où ils arrivent : [salle, x, z] par niveau. Salle ≠ la tienne, ou hors de vue : on ne voit personne apparaître. */
export const ARRIVEES = {
  haut: [['acces', -300, CZ + 2.6], ['acces', -304, CZ - 2.6], ['acces', -309, CZ + 1], ['garde', -326, CZ + 8.4], ['garde', -319, CZ - 3], ['portail', -348, CZ + 3.4], ['portail', -352, CZ - 3.4]],
  bas: [
    ['chambree', -126, -249], ['chambree', -129, -247], ['mess', -126, -270], ['mess', -128, -272], ['infirmerie', -155, -254], ['labo', -155, -270], ['couloir', -116, CZ + 2], ['couloir', -168, CZ - 2],
    ['commande', AX - 3, -291.5], ['commande', AX + 4, -291], ['commande', AX + 14, -291], ['galerie', -270, CZ + 3], ['galerie', -268, CZ - 3], ['galerie', -240, CZ + 3.5], ['galerie', -222, CZ - 3.5],
    ['versHangar', AX - 3, -224], ['versHangar', AX + 3, -218], ['hangar', AX - 15, -200], ['hangar', AX + 16, -200], ['hangar', AX - 14, -138], ['hangar', AX + 14, -138], ['piste', AX - 5, -120], ['piste', AX + 5, -112],
  ],
};
/** niveau où l'on peut venir te chercher à pied ('haut' | 'bas'), ou null (dans un ascenseur, là-haut sous la boule) */
export const niveauDe = (y) => (Math.abs(y - YA) < 2.5 ? 'haut' : y > YB - 3 && y < YB + 9 ? 'bas' : null);
export const auSommet = (y) => y > YR - 4;
/** les points d'arrivée, du plus utile au moins utile. joueur { x, z, salle } ; cachee(x, z) : il ne voit pas cet endroit ;
 *  chemin(x, z) : mètres à marcher (Infinity : aucun) ; alea : 0..1 */
export function choisirArrivees(niveau, joueur, { cachee, chemin, alea = Math.random }) {
  const L = [...(ARRIVEES[niveau] ?? [])];
  if (joueur.salle === 'piste') for (const s of [-1, 1]) for (const d of [48, 60]) { const z = joueur.z + s * d; if (z > -126 && z < 92) L.push(['piste', AX + (d === 48 ? 6 : -6), z]); }
  const bons = [];
  for (const [salle, x, z] of L) {
    const d = Math.hypot(x - joueur.x, z - joueur.z); if (d < 9 || d > 75) continue; if (!cachee(x, z)) continue;
    const m = chemin(x, z); if (!(m < 130)) continue; bons.push([m + alea() * 26, x, z, salle]);
  }
  return bons.sort((a, b) => a[0] - b[0]).map(([, x, z, salle]) => ({ x, z, salle }));
}

/** Les caméras te suivent partout, sauf dans les pièces où l'on vit : c'est là qu'on se fait oublier. */
export const SANS_CAMERA = new Set(['mess', 'chambree', 'infirmerie', 'labo']);
/** ce qu'une balle partie du joueur fait à l'alerte ; jamais pendant l'histoire ni dans une tenue où l'on ne tire pas */
export const permise = ({ scene, mission, tournage, photo, sobre, sanctuaire, alerteHistoire }) => !(scene || mission || tournage || photo || sobre || sanctuaire || alerteHistoire);

// ---------- ce qui s'écrit : [français, anglais]. Aucune voix enregistrée.
export const DEBUT = ['🚨 ALERTE ROUGE dans la base. Toute la garde sort en armes.', '🚨 RED ALERT in the base. The whole garrison is coming, armed.'];
export const HAUT_PARLEUR = [
  ['Alerte rouge ! Alerte rouge ! Intrus armé dans la base. Ceci n’est pas un exercice.', 'Red alert! Red alert! Armed intruder in the base. This is not a drill.'],
  ['Deuxième section, en renfort ! Fermez-lui la galerie !', 'Second section, move in! Cut off the gallery!'],
  ['Toutes les sections sur zone. Et que quelqu’un surveille le café.', 'All sections on site. And someone keep an eye on the coffee.'],
];
export const CRIS = [
  ['Contact ! Il est là !', 'Contact! Over there!'], ['Couvre-moi, j’avance !', 'Cover me, moving up!'], ['Pose ton arme, gone !', 'Drop your weapon, kid!'],
  ['Il recule ! Continuez !', 'He’s falling back! Keep going!'], ['Je recharge !', 'Reloading!'], ['Par la gauche ! Par la gauche !', 'On the left! On the left!'],
];
export const FINS = {
  vaincue: ['🏳️ Plus personne pour te barrer la route. Fin d’alerte : la relève arrive, et elle n’a rien vu.', '🏳️ Nobody left to stop you. All clear: the next shift is on its way, and it saw nothing.'],
  semee: ['🤫 Ils ont perdu ta trace. Fin d’alerte dans la base.', '🤫 They lost you. The base stands down.'],
  sortie: ['🛡️ Tu es sorti : la garde referme derrière toi. Fin d’alerte.', '🛡️ You got out: the garrison closes up behind you. All clear.'],
};
export const NOM_GARDE = ['La garde du fort', 'The fort garrison'];
export const MORTS = [
  ['Abattu dans la base', 'On ne tire pas sur la garde. Surtout chez elle.', 'Shot down in the base', 'You don’t shoot at the garrison. Least of all at home.'],
  ['Alerte rouge : fin de visite', 'Ton badge est resté sur la place du Gros Caillou.', 'Red alert: tour over', 'Your badge is still lying on the plaza.'],
  ['Neutralisé par la garde du fort', 'Ils étaient beaucoup. On t’avait prévenu par haut-parleur.', 'Taken out by the fort garrison', 'There were a lot of them. The loudspeaker did warn you.'],
];
