// LE VAL DES VEILLEURS (31/12/2026) — plan de la forêt fantastique, d'après le prototype V12 de Polo et GPT
// (PR #163, prototypes/foret/Veilleurs-V12.html). Données et fonctions PURES : relief, eau, grotte, passe noyée,
// lieux. Repère local, 1 unité = 1 m, x vers l'est, z vers le SUD (on part du sud, z = 212, face au nord).
//   sol(x, z)      hauteur du sol (fond de l'eau compris)
//   eau(x, z)      surface de l'eau (0) là où il y en a, sinon null
//   plafond(x, z)  voûte au-dessus de la tête (grotte, passe noyée), sinon Infinity
const { sin, cos, hypot, min, max, abs, PI } = Math;
export const doux = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;

export const RAYON = 246; // bord où l'on s'arrête (parois rocheuses au-delà)
export const DEPART = { x: 0, z: 212, cap: 0 };
export const SEUIL = { x: -6, z: 221 }; // l'arbre aux lanternes
export const COULOIR = 21; // demi-largeur dégagée, de l'arrivée aux chutes
export const riviere = (z) => 6 + 7 * sin((z - 208) * 0.074) + 4 * sin((z - 208) * 0.126);

// LA FENTE : elle coupe la vallée d'est en ouest, trop large à pied, assez courte pour le bond d'un Veilleur
export const FENTE = { demi: 9.5, fond: -3.4, x: 264 };
export const fenteZ = (x) => 40 + 7 * sin(x * 0.045) + 3 * sin(x * 0.11 + 1);
export const GREVES = [-62, 58]; // deux plages côté sud : on en ressort à la nage

// LA GROTTE DES ÉCHOS : l'axe, [x, z, demi-largeur, hauteur du sol]
export const GROTTE = [
  [-20, -97, 4.2, 2.4], [-20, -108, 4.6, 1.8], [-22, -124, 9, 1.4], [-44, -136, 12, 1.4], // le vestibule, la salle des cristaux
  [-66, -128, 4.6, 1.4], [-78, -122, 4.6, 1.4], [-101, -132, 14, 1.4], // le boyau, l'antre
  [-122, -133, 5.2, 1.6], [-134, -133, 5, 7.6], [-139, -133, 5, 8],
];
export const PONTON = { x0: -139, x1: -151, z: -133, y: 8 }; // la langue de pierre au-dessus du lac
export const LAC = { x: -168, z: -133, rx: 27, rz: 21, fond: -7 };
// LA PASSE NOYÉE : du fond du lac à la Source, sous la colline [x, z, demi-largeur, fond, voûte]
export const PASSE = [[-168, -115, 6, -6.4, -1.6], [-172, -103, 4.4, -5.6, -2.1], [-168, -90, 4.2, -5.4, -2.2], [-160, -79, 4.4, -5, -1.8], [-154, -69, 5.4, -3.6, -0.9]];
export const BULLES = { x: -170, z: -96 }; // une poche d'air au milieu
export const SOURCE = { x: -150, z: -58, r: 12.5, fond: -3.2 };
export const MASSIF = 15; // la colline au-dessus de la grotte, comptée depuis son sol

export const ECLATS = [
  { id: 1, x: -150, z: 104, nom: ['La gorge des violettes', 'Violet gorge'] },
  { id: 2, x: 34, z: -196, nom: ['Les dents du ciel', 'The teeth of the sky'] },
  { id: 4, x: 158, z: -34, nom: ['Les chutes jumelles', 'The twin falls'] },
];
export const JARDINS = [[-13, 176, 11, ['Le nid de cuivre', 'The copper nest']], [4, 169, 14, ['La couronne', 'The crown']], [16, 187, 9, ['La source du vent', 'The well of the wind']]];
export const VEILLEURS = [[-30, 104], [96, 128], [-112, 92], [118, -62], [-6, -168]]; // sauvages ; le premier est sur le chemin
export const OREILLES = [[2.5, 203], [-72, 146], [82, 86], [-60, -30], [96, -96], [-138, -44]]; // la première guide
export const PLANTE = { x: -20, z: -103 };
export const CRISTAUX = [[-38, -145, 3.6], [-53.5, -142.5, 4.4], [-46, -125.6, 3.4]]; // à réveiller d’un tir : la salle s’éclaire, les racines s’écartent
export const RACINES = { x: -62, z: -129.6, cap: 1.2 };
export const ANTRE = { x: -112, z: -132 }; // le gardien
export const GRAINE = { x: -119.5, z: -133 };
/** LE CERCLE QUI CHANTE : quatre pierres levées dans une clairière ; elles jouent l'air de Zéphyrin, on le leur rejoue */
export const CLAIRIERE = { x: 46, z: -62 };
export const PIERRES = [0, 1, 2, 3].map((i) => ({ x: 46 + 4.6 * cos(PI / 4 + i * PI / 2), z: -62 + 4.6 * sin(PI / 4 + i * PI / 2) }));
export const ARAIGNEES = [[-24, -128], [-36, -132], [-52, -138], [-46, -128], [-74, -123], [-12, -78], [-44, -84]];

// ---------- distances
const seg = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = min(1, max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return [hypot(x - a[0] - dx * t, z - a[1] - dz * t), t];
};
/** le long d'un boyau : { d : distance au bord (< 0 dedans), y, haut } */
function boyau(L, x, z) {
  let d = Infinity, y = 0, haut = 0;
  for (let i = 1; i < L.length; i++) {
    const a = L[i - 1], b = L[i], [r, t] = seg(x, z, a, b), e = r - mix(a[2], b[2], t);
    if (e < d) { d = e; y = mix(a[3], b[3], t); haut = a.length > 4 ? mix(a[4], b[4], t) : 0; }
  }
  return { d, y, haut };
}
export const grotteD = (x, z) => boyau(GROTTE, x, z);
export const passeD = (x, z) => boyau(PASSE, x, z);
export const ponton = (x, z) => x <= PONTON.x0 && x >= PONTON.x1 && abs(z - PONTON.z) <= (x - PONTON.x1) * 0.34 + 0.35;
const lacD = (x, z) => (hypot((x - LAC.x) / LAC.rx, (z - LAC.z) / LAC.rz) - 1 + 0.03 * sin(x * 0.4 + z * 0.3)) * LAC.rz;
const sourceD = (x, z) => hypot(x - SOURCE.x, z - SOURCE.z) - SOURCE.r;
export const fenteD = (x, z) => (abs(x) > FENTE.x ? Infinity : abs(z - fenteZ(x)) - FENTE.demi * (1 - 0.75 * doux(242, FENTE.x, abs(x))));
const greve = (x, z) => { let k = 0; for (const g of GREVES) k = max(k, (1 - doux(5, 11, abs(x - g))) * doux(-2, 1, z - fenteZ(x))); return k; };

/** le relief naturel, sans la grotte ni les bassins */
export function vallee(x, z) {
  const h = hypot(x, z), nord = doux(6, 22, fenteZ(x) - z); // au nord de la Fente : un plateau, sans rivière
  const d = abs(x - riviere(z)), lit = 1.1 + 0.68 * sin(x * 0.32 + z * 0.13) + 0.58 * cos(z * 0.31 - x * 0.21);
  const mont = 6 + 3 * sin(x * 0.056 + z * 0.027) + 3.6 * cos(z * 0.073 - x * 0.036) + 1.55 * sin(x * 0.149) * cos(z * 0.115);
  const sud = -0.65 + doux(2.4, 6, d) * (0.92 + 0.26 * lit) + doux(7, 39, d) * mont;
  const haut = 5.4 + 0.3 * lit + 1.6 * sin(x * 0.041 + 1) * cos(z * 0.037) + 1.1 * sin(x * 0.09 - z * 0.05);
  return mix(sud, haut, nord) + max(0, h - RAYON + 6) * 0.65;
}
/** la colline qui couvre la grotte et la passe (le couvercle, vu de dehors) */
export function colline(x, z) {
  const g = grotteD(x, z), p = passeD(x, z), e = doux(-104, -118, z) * (1 - doux(-131, -139, x)); // (ouverte à l'entrée et côté lac)
  const k = max((1 - doux(3, 26, g.d)) * e, (1 - doux(3, 15, p.d)) * 0.55);
  return mix(vallee(x, z), MASSIF + 1.4 * sin(x * 0.17) * cos(z * 0.13) + 0.8 * sin(x * 0.31 + z * 0.27), k);
}
export const sol = (x, z) => (ponton(x, z) ? PONTON.y : relief(x, z));
/** le sol sans la langue de pierre (elle a son maillage à elle) */
export function relief(x, z) {
  let y = colline(x, z);
  // combe d'entrée de la grotte
  { const c = 1 - doux(5, 24, hypot(x + 20, (z + 92) * 0.8)); if (z > -106) y = mix(y, 2.4, c); }
  const g = grotteD(x, z); y = mix(g.y, y, doux(0, 1.7, g.d));
  const f = fenteD(x, z); if (f < 4) y = mix(FENTE.fond + 0.5 * sin(x * 0.2), y, max(doux(-3.2, 0.6, f), 0)) ;
  { const b = greve(x, z); if (b > 0 && z > fenteZ(x)) y = mix(y, mix(-2, 4.2, doux(1, 24, z - fenteZ(x))), b * (1 - doux(22, 32, z - fenteZ(x)))); }
  const l = lacD(x, z); y = mix(LAC.fond, y, doux(-13, 0.8, l));
  const s = sourceD(x, z); y = mix(SOURCE.fond, mix(1.1, y, doux(1, 9, s)), doux(-7, 1, s));
  const p = passeD(x, z); if (p.d < 1.6) y = min(y, mix(p.y, y, doux(-0.6, 1.6, p.d)));
  return y;
}
/** surface de l'eau : partout à 0, là où le fond est dessous et où l'on n'est pas dans la grotte */
export const eau = (x, z) => (hypot(x, z) < RAYON + 8 && sol(x, z) < -0.02 ? 0 : null);
export function plafond(x, z) {
  const p = passeD(x, z); // (au débouché, dans la Source et sous le lac ouvert, plus de voûte)
  if (p.d < 1.4 && lacD(x, z) > -1.5 && sourceD(x, z) > -3) return hypot(x - BULLES.x, z - BULLES.z) < 3.2 ? 1.6 : p.haut;
  return Infinity;
}
/** hauteur de la voûte de la grotte à d du bord (d < 0 dedans) */
export const voute = (g, larg = 6) => g.y + 3.1 + 2.4 * Math.sqrt(min(1, max(0, -g.d / larg))) + min(4, larg * 0.26);
export const sousVoute = (x, z) => { const g = grotteD(x, z); return g.d < 0.4 && z < -105 && x > -139; };
/** 0 à l'air libre, 1 au fond de la grotte */
export const noirceur = (x, z) => (sousVoute(x, z) ? doux(-104, -117, z) * doux(-137, -118, x) : 0);

/** bords verticaux (murs) : [ax, az, bx, bz, bas, haut] — grotte, passe, lèvres de la Fente */
export function murs() {
  const M = [];
  const longe = (L, bas, haut, ecart, saute) => { // les deux côtés d'un boyau, par la ligne de niveau
    const cote = (s) => {
      let prev = null;
      for (let i = 1; i < L.length; i++) {
        const a = L[i - 1], b = L[i], n = Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 1.5), dx = b[0] - a[0], dz = b[1] - a[1], l = hypot(dx, dz);
        for (let k = i === 1 ? 0 : 1; k <= n; k++) {
          const t = k / n, w = mix(a[2], b[2], t) + ecart, x = a[0] + dx * t - (dz / l) * w * s, z = a[1] + dz * t + (dx / l) * w * s;
          const dedans = boyau(L, x, z).d < ecart - 0.5; // (à l'intérieur d'un coude : pas de mur au milieu de la salle)
          if (prev && !dedans && !saute?.(x, z) && hypot(x - prev[0], z - prev[1]) < 9) M.push([prev[0], prev[1], x, z, bas(t, a, b), haut(t, a, b)]);
          prev = dedans ? null : [x, z];
        }
      }
    };
    cote(1); cote(-1);
  };
  longe(GROTTE, (t, a, b) => mix(a[3], b[3], t) - 3, (t, a, b) => mix(a[3], b[3], t) + 9, 0.5, (x, z) => z > -98.5);
  return M;
}
/** une falaise trop raide pour qu'on la remonte à pied (rives de la Fente, bords du lac) */
export function tropRaide(x, z, X, Z) {
  const f = fenteD(X, Z); if (f > 4 && lacD(X, Z) > 4) return false;
  return sol(X, Z) - sol(x, z) > 1.15 * max(0.05, hypot(X - x, Z - z)) && sol(x, z) < 6;
}
export const lieu = (x, z) => (sousVoute(x, z) ? 'grotte' : passeD(x, z).d < 1 && plafond(x, z) < 9 ? 'passe' : lacD(x, z) < 4 ? 'lac' : sourceD(x, z) < 5 ? 'source' : z > fenteZ(x) ? 'sud' : 'nord');
export { PI };
