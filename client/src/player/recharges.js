// RECHARGEMENTS, UNE IDENTITÉ PAR ARME (23/12/2026, demande de Polo : « très
// rapide, à la CS, mais bien identifiable ») — module PUR : chaque geste est
// une petite partition écrite en SECONDES, lue par weapon.js (l'arme, les
// chargeurs, le levier, les cartouches) et arms.js (la main gauche).
//
// Une SCÈNE = {
//   duree,                       s ; la vraie durée peut être plus courte (atouts) : tout s'étire
//   pose:   [t, rz, ry, rx, px, py, pz]   l'arme (roulis < 0 : le flanc GAUCHE vers l'œil)
//   neuf:   [t, dx, dy, dz, rx, rz]       l'objet apporté (chargeur, cartouche), écart à sa place
//   vu, cale:                    il est visible de `vu` à `cale` (ensuite il est en place)
//   vieux:  mêmes clés que neuf  l'ancien chargeur tant qu'il n'est pas parti
//   saut:   { t, v, tour }       il s'en va : vitesse et rotation (repère de l'arme)
//   levier: [t, 0..1], course    levier d'armement ramené en arrière
//   main:   [t, ancre, dx, dy, dz, roulis]
//   sons:   [t, nom, volume, hauteur]
// } — dernier élément d'une clé, facultatif : 'v' arrive vite (choc), 'r' part
// vite et se pose, 'd' régulier ; sinon départ et arrivée adoucis.
// ANCRES de la main : 'prise' (garde-main ; suit la pompe), 'neuf' / 'vieux'
// (elle tient l'objet), 'mag' (le chargeur en place), 'lev' (le levier),
// 'abs' (point du repère de l'arme).

const doux = (k) => k * k * (3 - 2 * k);
const COURBES = { v: (k) => k * k * k, r: (k) => 1 - (1 - k) ** 3, d: (k) => k };
// Rang de la clé d'arrivée et avancement entre les deux
function situer(cles, t) {
  let i = 1;
  while (i < cles.length - 1 && t > cles[i][0]) i++;
  const a = cles[i - 1], b = cles[i], dern = b[b.length - 1];
  const k = Math.min(1, Math.max(0, (t - a[0]) / Math.max(1e-6, b[0] - a[0])));
  return { a, b, k: (typeof dern === 'string' && COURBES[dern] ? COURBES[dern] : doux)(k) };
}
const nombre = (c, i) => (typeof c[i] === 'number' ? c[i] : 0);
export function lire(cles, t, n) { // n valeurs interpolées
  const { a, b, k } = situer(cles, t), out = [];
  for (let i = 1; i <= n; i++) out.push(nombre(a, i) + (nombre(b, i) - nombre(a, i)) * k);
  return out;
}

const ZERO = [0, 0, 0, 0, 0, 0];
const FLANC = 1.65; // roulis de la main qui tient un chargeur : la paume contre son flanc gauche
const decale = (cles, d) => cles.map((c) => [c[0] + d, ...c.slice(1)]);

// ---- AK : le chargeur PLEIN frappe l'arrêtoir et chasse le vide vers l'avant,
// s'accroche par son bec, bascule en place ; à sec, l'arme se retourne sur
// l'autre flanc et la main vient tirer le levier d'armement.
const AK = {
  neuf: [
    [0.1, -0.16, -0.3, 0.1, -0.1, 0], [0.24, -0.035, -0.115, 0.08, -0.32, 0], [0.32, -0.004, -0.06, 0.03, -0.3, 0, 'v'],
    [0.4, 0, -0.085, -0.02, 0.2, 0], [0.49, 0, -0.012, 0, 0.55, 0], [0.58, 0, 0, 0, 0, 0, 'v'],
  ],
  vu: 0.1, cale: 0.58, saut: { t: 0.32, v: [-0.5, -0.5, -2.1], tour: [9, 1, 2] },
};
const AK_POSE = [
  [0, ...ZERO], [0.15, -0.95, 0.34, 0.14, -0.1, 0.1, -0.02], [0.3, -0.98, 0.36, 0.16, -0.1, 0.1, -0.02],
  [0.35, -1.12, 0.42, 0.26, -0.11, 0.09, -0.04, 'v'], [0.46, -0.95, 0.36, 0.16, -0.1, 0.1, -0.02],
  [0.56, -0.93, 0.36, 0.14, -0.1, 0.095, -0.02], [0.61, -0.84, 0.3, 0.05, -0.09, 0.125, -0.01, 'v'],
];

// ---- M4 : bouche levée, le chargeur vide TOMBE TOUT SEUL (bouton d'arrêtoir
// sous l'index), le plein monte droit ; à sec, une claque sur l'arrêtoir de culasse
const M4 = {
  neuf: [[0.12, -0.14, -0.32, 0.1, 0.12, 0], [0.3, -0.004, -0.115, 0.008, 0.06, 0], [0.42, 0, 0, 0, 0, 0, 'v']],
  vu: 0.12, cale: 0.42, saut: { t: 0.1, v: [-0.05, -1.5, 0.1], tour: [1.5, 0.4, 1] },
};
const M4_POSE = [
  [0, ...ZERO], [0.12, -0.5, 0.26, 0.36, -0.1, 0.1, -0.03], [0.32, -0.52, 0.28, 0.38, -0.1, 0.095, -0.03],
  [0.45, -0.46, 0.24, 0.28, -0.1, 0.135, -0.02, 'v'], [0.54, -0.48, 0.25, 0.3, -0.1, 0.11, -0.02],
];

// ---- M16 : COUP DE POIGNET, l'arme fouette et le chargeur vide part sur le côté ;
// à sec, la poignée en T tirée à l'arrière
const M16 = {
  neuf: [[0.2, -0.15, -0.32, 0.1, 0.1, 0], [0.38, -0.004, -0.115, 0.008, 0.06, 0], [0.52, 0, 0, 0, 0, 0, 'v']],
  vu: 0.2, cale: 0.52, saut: { t: 0.21, v: [-0.3, -2.7, -0.5], tour: [2, 1, 9] },
};
const M16_POSE = [
  [0, ...ZERO], [0.09, 0.32, -0.12, 0.05, -0.05, 0.06, 0], [0.23, -1.05, 0.36, 0.2, -0.12, 0.11, -0.02, 'v'],
  [0.32, -0.8, 0.3, 0.16, -0.1, 0.095, -0.02], [0.44, -0.78, 0.3, 0.16, -0.1, 0.09, -0.02], [0.55, -0.7, 0.27, 0.08, -0.1, 0.125, -0.01, 'v'],
];

// ---- MP5 : le chargeur se retire à la main ; à sec, le « HK slap » : levier tiré
// et bloqué en haut D'ABORD, chargeur, puis la main s'abat sur le levier
const MP5 = {
  vieux: [[0.1, 0, 0, 0, 0, 0], [0.2, -0.015, -0.19, -0.03, 0.35, 0, 'v']],
  neuf: [[0.28, -0.14, -0.32, 0.1, 0.2, 0], [0.42, -0.004, -0.13, 0.0, 0.22, 0], [0.54, 0, 0, 0, 0, 0, 'v']],
  vu: 0.28, cale: 0.54, saut: { t: 0.2, v: [-1.3, -1.2, -0.3], tour: [3, 1, 5] },
};
const MP5_POSE = [
  [0, ...ZERO], [0.1, -0.7, 0.32, 0.16, -0.1, 0.1, -0.04], [0.2, -0.82, 0.36, 0.08, -0.1, 0.085, -0.04, 'v'],
  [0.42, -0.72, 0.32, 0.16, -0.1, 0.1, -0.04], [0.57, -0.66, 0.3, 0.08, -0.1, 0.13, -0.03, 'v'],
];
const HK = 0.2; // le levier d'abord : tout le chargeur est décalé d'autant

// ---- FAMAS : chargeur DERRIÈRE la poignée, l'arme monte et s'éloigne pour que la
// crosse entre dans le champ ; à sec, le levier sous la poignée de transport
const FAMAS = {
  vieux: [[0.14, 0, 0, 0, 0, 0], [0.25, -0.02, -0.19, 0.02, -0.2, 0, 'v']],
  neuf: [[0.33, -0.15, -0.3, 0.08, -0.1, 0], [0.48, -0.004, -0.12, 0.0, -0.05, 0], [0.61, 0, 0, 0, 0, 0, 'v']],
  vu: 0.33, cale: 0.61, saut: { t: 0.25, v: [-1.2, -1.2, 0.2], tour: [3, 1, 5] },
};
const FAMAS_POSE = [
  [0, ...ZERO], [0.16, -0.6, 0.45, 0.22, -0.12, 0.17, -0.18], [0.26, -0.68, 0.48, 0.16, -0.12, 0.155, -0.18, 'v'],
  [0.5, -0.6, 0.45, 0.22, -0.12, 0.17, -0.18], [0.64, -0.55, 0.42, 0.14, -0.12, 0.2, -0.17, 'v'],
];

// ---- PRÉCISION : chargeur-boîte lâché, le plein poussé d'un geste posé, puis le
// verrou manœuvré par-dessus la carcasse
const SNIPER = {
  neuf: [[0.2, -0.15, -0.3, 0.1, 0.1, 0], [0.5, -0.004, -0.11, 0.01, 0.12, 0], [0.7, 0, 0, 0, 0, 0, 'v']],
  vu: 0.2, cale: 0.7, saut: { t: 0.18, v: [-0.1, -1.4, 0.1], tour: [2, 0.5, 1] },
};
const SNIPER_POSE = [
  [0, ...ZERO], [0.18, -0.7, 0.3, 0.2, -0.1, 0.1, -0.02], [0.55, -0.72, 0.32, 0.22, -0.1, 0.095, -0.02],
  [0.73, -0.64, 0.28, 0.13, -0.1, 0.125, -0.01, 'v'], [0.85, -0.66, 0.28, 0.16, -0.1, 0.11, -0.01],
];

// ---- PISTOLET : le chargeur vide tombe tout seul, l'arme se couche vers l'œil, le plein remonte dans la poignée d'un
// coup de paume ; à sec, la culasse est restée ouverte et repart en avant toute seule (l'arrêtoir, sous le pouce)
const POING = {
  neuf: [[0.14, -0.12, -0.26, 0.09, 0.05, 0], [0.34, -0.016, -0.125, 0.012, 0, 0], [0.47, 0, 0, 0, 0, 0, 'v']],
  vu: 0.14, cale: 0.47, saut: { t: 0.09, v: [-0.05, -1.7, 0.25], tour: [1.2, 0.5, 1.5] },
};
const POING_POSE = [
  [0, ...ZERO], [0.12, -0.42, 0.24, 0.3, -0.07, 0.085, 0.05], [0.36, -0.45, 0.26, 0.32, -0.07, 0.08, 0.05],
  [0.5, -0.38, 0.22, 0.2, -0.07, 0.112, 0.045, 'v'], [0.58, -0.4, 0.22, 0.24, -0.065, 0.09, 0.04],
];

// ---- DOUBLES PISTOLETS : chacun se recharge seul. Le tambour vide est jeté, le
// pistolet plonge sous l'écran (`bas`), le plein s'enclenche hors champ (`plein`),
// il remonte couché, tambour vers l'œil (`montre`), et se redresse. p = 0 → 1.
export const TAMBOUR = { plein: 0.46 };
const sm = (a, b, x) => doux(Math.min(1, Math.max(0, (x - a) / (b - a))));
export function tambour(p) {
  return { bas: p >= 1 ? 0 : sm(0.03, 0.2, p) * (1 - sm(0.48, 0.66, p)), montre: sm(0.5, 0.64, p) * (1 - sm(0.8, 0.97, p)) };
}

// ---- FUSIL À POMPE, cartouche par cartouche (l'objet est posé en coordonnées de
// l'arme : pivot nul). Vide : pompe ramenée, la première dans la fenêtre
// d'éjection, pompe repoussée ; puis le tube, par en dessous.
export const TUBE = 0.36, CHAMBRE = 0.94;
const SOUS = [-0.72, 0.32, 0.3, -0.13, 0.12, -0.02];       // le ventre de l'arme vers l'œil
const PORT = [0, -0.075, -0.178];                           // la main, cartouche poussée à fond
const tube = (depart) => ({
  duree: TUBE, grab: [0, -0.043, 0.02],
  pose: [[0, ...SOUS], [0.28, ...SOUS], [0.33, -0.7, 0.32, 0.26, -0.13, 0.135, -0.02, 'v'], [TUBE, ...SOUS]],
  neuf: [[0.08, -0.13, -0.19, -0.05, 0.35, 0], [0.22, -0.004, -0.085, -0.135, 0.3, 0], [0.27, 0, -0.054, -0.15, 0.1, 0], [0.34, 0, -0.032, -0.198, 0, 0, 'v']],
  vu: 0.08, cale: 0.35,
  main: [[0, ...depart], [0.1, 'neuf'], [TUBE, 'neuf']],
  sons: [[0.17, 'cartouche', 0.8]],
});

export const RECHARGES = {
  ak: {
    vide: {
      duree: 1.5, ...AK, course: 0.082, poignee: [0.034, 0.014, -0.288],
      pose: [...AK_POSE, [0.67, -0.8, 0.28, 0.08, -0.09, 0.11, -0.01], [0.85, 0.78, -0.32, 0.03, -0.17, 0.05, 0.05],
        [0.97, 0.88, -0.28, 0.1, -0.17, 0.04, 0.1], [1.02, 0.68, -0.35, -0.02, -0.17, 0.06, 0.02, 'v'], [1.12, 0.72, -0.32, 0.03, -0.16, 0.055, 0.05], [1.48, ...ZERO]],
      levier: [[0, 0], [0.87, 0], [0.97, 1], [1.005, 0, 'v']],
      main: [[0, 'prise'], [0.12, 'neuf', 0, 0, 0, FLANC], [0.64, 'neuf', 0, 0, 0, FLANC], [0.84, 'lev', -0.03, 0.028, 0.04, 0.5], [0.97, 'lev', -0.03, 0.028, 0.04, 0.5],
        [1.07, 'lev', -0.06, 0.06, 0.14, 0.7, 'r'], [1.44, 'prise']],
      sons: [[0.13, 'ak-sort', 0.75], [0.34, 'ak-entre', 0.8, 1.1], [0.76, 'ak-culasse', 0.8, 1.25]],
    },
    entame: {
      duree: 1.05, ...AK,
      pose: [...AK_POSE, [0.7, -0.78, 0.28, 0.1, -0.09, 0.1, -0.01], [1.03, ...ZERO]],
      main: [[0, 'prise'], [0.12, 'neuf', 0, 0, 0, FLANC], [0.65, 'neuf', 0, 0, 0, FLANC], [1.0, 'prise']],
      sons: [[0.13, 'ak-sort', 0.75], [0.34, 'ak-entre', 0.8, 1.1]],
    },
  },
  m4: {
    vide: {
      duree: 1.3, ...M4,
      pose: [...M4_POSE, [0.68, -0.6, 0.34, 0.16, -0.1, 0.1, -0.03], [0.75, -0.36, 0.2, 0.14, -0.06, 0.09, -0.02, 'v'], [0.86, -0.42, 0.22, 0.14, -0.07, 0.09, -0.02], [1.28, ...ZERO]],
      main: [[0, 'prise'], [0.13, 'neuf', 0, 0, 0, FLANC], [0.5, 'neuf', 0, 0, 0, FLANC], [0.66, 'abs', -0.15, 0.015, -0.17, 1.6], [0.73, 'abs', -0.05, -0.002, -0.2, 1.6, 'v'], [0.8, 'abs', -0.05, -0.002, -0.2, 1.6], [1.22, 'prise']],
      sons: [[0.06, 'sort', 0.6], [0.22, 'entre', 0.8, 1.1], [0.72, 'culasse', 0.8]],
    },
    entame: {
      duree: 0.95, ...M4, pose: [...M4_POSE, [0.93, ...ZERO]],
      main: [[0, 'prise'], [0.13, 'neuf', 0, 0, 0, FLANC], [0.5, 'neuf', 0, 0, 0, FLANC], [0.9, 'prise']],
      sons: [[0.06, 'sort', 0.6], [0.22, 'entre', 0.8, 1.1]],
    },
  },
  m16: {
    vide: {
      duree: 1.45, ...M16, course: 0.075, poignee: [-0.02, 0.026, 0.008],
      pose: [...M16_POSE, [0.78, -0.3, 0.2, 0.0, -0.12, 0.07, -0.14], [0.91, -0.34, 0.22, 0.08, -0.12, 0.06, -0.08], [0.96, -0.24, 0.16, -0.04, -0.12, 0.07, -0.15, 'v'], [1.05, -0.26, 0.17, 0, -0.1, 0.06, -0.1], [1.43, ...ZERO]],
      levier: [[0, 0], [0.8, 0], [0.91, 1], [0.95, 0, 'v']],
      main: [[0, 'prise'], [0.2, 'neuf', 0, 0, 0, FLANC], [0.6, 'neuf', 0, 0, 0, FLANC], [0.79, 'lev', -0.02, 0.02, 0.01, 0.8], [0.91, 'lev', -0.02, 0.02, 0.01, 0.8], [1.0, 'lev', -0.05, 0.05, 0.11, 0.9, 'r'], [1.38, 'prise']],
      sons: [[0.15, 'sort', 0.6], [0.34, 'entre', 0.8, 1.1], [0.72, 'culasse-ar', 0.8, 1.15]],
    },
    entame: {
      duree: 1.05, ...M16, pose: [...M16_POSE, [0.66, -0.7, 0.27, 0.12, -0.1, 0.1, -0.01], [1.03, ...ZERO]],
      main: [[0, 'prise'], [0.2, 'neuf', 0, 0, 0, FLANC], [0.6, 'neuf', 0, 0, 0, FLANC], [1.0, 'prise']],
      sons: [[0.15, 'sort', 0.6], [0.34, 'entre', 0.8, 1.1]],
    },
  },
  pistolet: {
    vide: {
      duree: 1.15, ...POING, course: 0.036, poignee: [0, 0.03, -0.21],
      levier: [[0, 1], [0.64, 1], [0.69, 0, 'v']],
      pose: [...POING_POSE, [0.64, -0.3, 0.18, 0.2, -0.05, 0.07, 0.03], [0.7, -0.24, 0.14, 0.08, -0.04, 0.055, 0.0, 'v'], [1.12, ...ZERO]],
      main: [[0, 'prise'], [0.14, 'neuf', 0, 0, 0, FLANC], [0.5, 'neuf', 0, 0, 0, FLANC], [0.62, 'neuf', 0, -0.01, 0.01, FLANC], [1.08, 'prise']],
      sons: [[0.08, 'sort', 0.5, 1.35], [0.45, 'entre', 0.75, 1.3], [0.67, 'culasse', 0.85, 1.3]],
    },
    entame: {
      duree: 0.85, ...POING, pose: [...POING_POSE, [0.83, ...ZERO]],
      main: [[0, 'prise'], [0.14, 'neuf', 0, 0, 0, FLANC], [0.52, 'neuf', 0, 0, 0, FLANC], [0.8, 'prise']],
      sons: [[0.08, 'sort', 0.5, 1.35], [0.45, 'entre', 0.75, 1.3]],
    },
  },
  mp5: {
    vide: {
      duree: 1.4, vu: MP5.vu + HK, cale: MP5.cale + HK, saut: { ...MP5.saut, t: MP5.saut.t + HK }, course: 0.085, poignee: [-0.044, 0.043, -0.47],
      vieux: decale(MP5.vieux, HK), neuf: decale(MP5.neuf, HK),
      pose: [[0, ...ZERO], [0.1, -0.3, 0.2, 0.05, -0.1, 0.07, -0.02], [0.2, -0.34, 0.22, 0.12, -0.1, 0.06, 0.03], ...decale(MP5_POSE.slice(1), HK),
        [0.92, -0.25, 0.2, 0.05, -0.1, 0.08, -0.02], [0.99, -0.12, 0.16, -0.14, -0.1, 0.045, -0.05, 'v'], [1.08, -0.16, 0.16, -0.04, -0.09, 0.06, -0.03], [1.38, ...ZERO]],
      levier: [[0, 0], [0.1, 0], [0.2, 1], [0.965, 1], [1.0, 0, 'v']],
      main: [[0, 'prise'], [0.1, 'lev', -0.02, 0.012, -0.01, 1.3], [0.2, 'lev', -0.02, 0.012, -0.01, 1.3], [0.3, 'vieux', 0, 0, 0, FLANC], [0.4, 'vieux', 0, 0, 0, FLANC], [0.49, 'neuf', 0, 0, 0, FLANC], [0.8, 'neuf', 0, 0, 0, FLANC],
        [0.92, 'abs', -0.09, 0.15, -0.38, 0.9], [0.98, 'abs', -0.055, 0.055, -0.4, 0.7, 'v'], [1.05, 'abs', -0.06, 0.03, -0.41, 0.8], [1.33, 'prise']],
      sons: [[0.02, 'culasse-ar', 0.5, 1.3], [0.36, 'sort', 0.6], [0.55, 'entre', 0.8, 1.1], [0.97, 'culasse', 0.9]],
    },
    entame: {
      duree: 0.95, ...MP5, pose: [...MP5_POSE, [0.93, ...ZERO]],
      main: [[0, 'prise'], [0.1, 'vieux', 0, 0, 0, FLANC], [0.2, 'vieux', 0, 0, 0, FLANC], [0.29, 'neuf', 0, 0, 0, FLANC], [0.6, 'neuf', 0, 0, 0, FLANC], [0.9, 'prise']],
      sons: [[0.13, 'sort', 0.6], [0.35, 'entre', 0.8, 1.1]],
    },
  },
  famas: {
    vide: {
      duree: 1.45, ...FAMAS, course: 0.07, poignee: [-0.012, 0.04, -0.16],
      pose: [...FAMAS_POSE, [0.84, -0.38, 0.36, 0.06, -0.14, 0.06, -0.14], [0.96, -0.42, 0.38, 0.14, -0.14, 0.05, -0.08], [1.01, -0.32, 0.32, 0.02, -0.14, 0.06, -0.15, 'v'], [1.1, -0.34, 0.32, 0.05, -0.12, 0.05, -0.1], [1.43, ...ZERO]],
      levier: [[0, 0], [0.86, 0], [0.96, 1], [1.0, 0, 'v']],
      main: [[0, 'prise'], [0.14, 'vieux', 0, 0, 0, FLANC], [0.25, 'vieux', 0, 0, 0, FLANC], [0.35, 'neuf', 0, 0, 0, FLANC], [0.67, 'neuf', 0, 0, 0, FLANC], [0.85, 'lev', -0.02, 0.0, 0, 1.4], [0.96, 'lev', -0.02, 0.0, 0, 1.4], [1.06, 'lev', -0.07, 0.02, 0.1, 1.4, 'r'], [1.4, 'prise']],
      sons: [[0.18, 'sort', 0.6], [0.42, 'entre', 0.8, 1.05], [0.78, 'culasse-ar', 0.8, 1.2]],
    },
    entame: {
      duree: 1.05, ...FAMAS, pose: [...FAMAS_POSE, [1.03, ...ZERO]],
      main: [[0, 'prise'], [0.14, 'vieux', 0, 0, 0, FLANC], [0.25, 'vieux', 0, 0, 0, FLANC], [0.35, 'neuf', 0, 0, 0, FLANC], [0.67, 'neuf', 0, 0, 0, FLANC], [1.0, 'prise']],
      sons: [[0.18, 'sort', 0.6], [0.42, 'entre', 0.8, 1.05]],
    },
  },
  sniper: {
    vide: {
      duree: 2.3, ...SNIPER, course: 0.085, poignee: [0.07, 0.04, -0.06],
      pose: [...SNIPER_POSE, [1.18, 0.5, -0.26, 0.04, -0.19, 0.02, -0.08], [1.4, 0.58, -0.23, 0.09, -0.19, 0.015, -0.03], [1.6, 0.45, -0.28, 0, -0.19, 0.025, -0.1], [1.75, 0.45, -0.26, 0.03, -0.18, 0.02, -0.07], [2.28, ...ZERO]],
      levier: [[0, 0], [1.22, 0], [1.4, 1], [1.46, 1], [1.6, 0]],
      main: [[0, 'prise'], [0.2, 'neuf', 0, 0, 0, FLANC], [0.85, 'neuf', 0, 0, 0, FLANC], [1.17, 'lev', -0.03, 0.028, 0.04, 0.5], [1.62, 'lev', -0.03, 0.028, 0.04, 0.5], [2.2, 'prise']],
      sons: [[0.12, 'sort', 0.6, 0.9], [0.48, 'entre', 0.8, 0.95], [1.31, 'culasse-ar', 0.8, 0.95]],
    },
    entame: {
      duree: 1.5, ...SNIPER, pose: [...SNIPER_POSE, [1.48, ...ZERO]],
      main: [[0, 'prise'], [0.2, 'neuf', 0, 0, 0, FLANC], [0.85, 'neuf', 0, 0, 0, FLANC], [1.42, 'prise']],
      sons: [[0.12, 'sort', 0.6, 0.9], [0.48, 'entre', 0.8, 0.95]],
    },
  },
  // Kar98k : verrou ouvert, LAME-CHARGEUR de cinq poussée par le dessus, verrou refermé
  kar98k: {
    vide: {
      duree: 1.65, course: 0.075, poignee: [0.045, 0.0, 0.03], grab: [-0.012, 0.075, 0.02],
      neuf: [[0.4, -0.2, -0.14, -0.02, 0, 0.5], [0.66, 0, 0.07, -0.07, 0, 0], [0.76, 0, 0.035, -0.07, 0, 0], [0.9, 0, -0.045, -0.07, 0, 0, 'v']],
      vu: 0.4, cale: 0.92,
      pose: [[0, ...ZERO], [0.16, 0.42, 0.1, 0.04, -0.15, 0.07, -0.1], [0.3, 0.5, 0.12, 0.1, -0.15, 0.06, -0.04], [0.56, 0.16, 0.12, 0.1, -0.15, 0.05, -0.1], [0.8, 0.14, 0.12, 0.08, -0.15, 0.05, -0.1],
        [0.92, 0.12, 0.12, -0.02, -0.15, 0.02, -0.1, 'v'], [1.08, 0.45, 0.1, 0.04, -0.15, 0.06, -0.07], [1.2, 0.4, 0.08, -0.03, -0.15, 0.065, -0.11, 'v'], [1.3, 0.36, 0.08, 0, -0.13, 0.06, -0.07], [1.63, ...ZERO]],
      levier: [[0, 0], [0.18, 0], [0.3, 1], [1.08, 1], [1.19, 0]],
      main: [[0, 'prise'], [0.17, 'lev', -0.03, 0.03, 0.04, 0.5], [0.3, 'lev', -0.03, 0.03, 0.04, 0.5], [0.44, 'neuf', 0, 0, 0, 0.8], [0.93, 'neuf', 0, 0, 0, 0.8], [1.07, 'lev', -0.03, 0.03, 0.04, 0.5], [1.22, 'lev', -0.03, 0.03, 0.04, 0.5], [1.58, 'prise']],
      sons: [[0.06, 'culasse-ar', 0.5, 1.1], [0.72, 'cartouche', 0.8, 0.8], [1.12, 'culasse', 0.8]],
    },
  },
  pompe: {
    chambre: {
      duree: CHAMBRE, douille: 0.3, grab: [-0.03, 0.026, 0.052],
      pompe: [[0, 0], [0.2, 0], [0.31, 1], [0.8, 1], [0.88, 0, 'v']],
      pose: [[0, ...ZERO], [0.2, ...ZERO], [0.32, 0.1, 0, 0.1, -0.05, 0.03, 0.03], [0.46, 0.7, -0.4, 0.04, -0.2, 0.05, -0.04], [0.62, 0.72, -0.4, 0.03, -0.2, 0.05, -0.04], [0.69, 0.66, -0.4, -0.03, -0.2, 0.035, -0.04, 'v'],
        [0.8, 0.3, -0.12, 0.06, -0.16, 0.06, -0.04], [0.88, 0.05, 0, 0.0, -0.14, 0.08, -0.07, 'v'], [CHAMBRE, -0.1, 0.06, 0.04, -0.13, 0.09, -0.05]],
      neuf: [[0.38, -0.2, -0.12, 0.0, 0, 0.4], [0.56, 0.03, 0.09, -0.1, 0, -0.2], [0.67, 0.026, 0.017, -0.1, 0, 0, 'v'], [0.71, 0.012, 0.014, -0.11, 0, 0]],
      vu: 0.38, cale: 0.71,
      main: [[0, 'prise'], [0.32, 'prise'], [0.42, 'neuf', 0, 0, 0, 0.6], [0.7, 'neuf', 0, 0, 0, 0.5], [0.8, 'prise'], [CHAMBRE, 'prise']],
      sons: [[0.2, 'pompe-recule', 0.7], [0.56, 'cartouche', 0.7, 1.15], [0.75, 'pompe-avance', 0.8]],
    },
    premiere: tube(['prise']),
    suite: tube(['abs', ...PORT]),
  },
};

// Où est la main ? `rep` = { prise, roulis, grab, pivot, lev, course, pompe }
const _p = [0, 0, 0], _q = [0, 0, 0];
// point de l'objet (repère de l'arme) une fois l'objet déplacé : rotation rx
// puis rz autour du pivot, plus l'écart
export function transforme(point, pivot, v, out) {
  const x = point[0] - pivot[0], y = point[1] - pivot[1], z = point[2] - pivot[2];
  const cx = Math.cos(v[3]), sx = Math.sin(v[3]), cz = Math.cos(v[4]), sz = Math.sin(v[4]);
  const y1 = y * cx - z * sx, z1 = y * sx + z * cx;
  out[0] = pivot[0] + x * cz - y1 * sz + v[0];
  out[1] = pivot[1] + x * sz + y1 * cz + v[1];
  out[2] = pivot[2] + z1 + v[2];
  return out;
}
function ancre(cle, g, rep, out) {
  const [, nom, dx = 0, dy = 0, dz = 0] = cle;
  if (nom === 'neuf' && g.neuf) transforme(rep.grab, rep.pivot, g.neuf, out);
  else if (nom === 'vieux' && g.vieux) transforme(rep.grab, rep.pivot, g.vieux, out);
  else {
    const o = nom === 'prise' ? rep.prise : nom === 'lev' ? rep.lev : nom === 'abs' ? null : rep.grab;
    for (let j = 0; j < 3; j++) out[j] = o ? o[j] : 0;
    if (nom === 'lev') out[2] += (rep.course ?? 0) * g.levier;
    if (nom === 'prise') out[2] += rep.pompe ?? 0;
  }
  out[0] += dx; out[1] += dy; out[2] += dz;
}
const roulisDe = (cle, rep) => (typeof cle[5] === 'number' ? cle[5] : rep.roulis);
const surPrise = (cle) => (cle[1] === 'prise' ? 0 : 1);

// Tout le geste à l'instant t (s de la partition)
export function geste(sc, t, rep) {
  const g = {
    pose: lire(sc.pose, t, 6),
    neuf: sc.neuf ? lire(sc.neuf, t, 5) : null,
    vieux: sc.vieux ? lire(sc.vieux, t, 5) : null,
    levier: sc.levier ? lire(sc.levier, t, 1)[0] : 0,
    pompe: sc.pompe ? lire(sc.pompe, t, 1)[0] : null,
    vu: sc.neuf ? t >= sc.vu && t < sc.cale : false,
    parti: sc.saut ? t >= sc.saut.t && t < sc.cale : false,
    main: null,
  };
  const { a, b, k } = situer(sc.main, t);
  ancre(a, g, rep, _p); ancre(b, g, rep, _q);
  const ra = roulisDe(a, rep), rb = roulisDe(b, rep);
  g.main = {
    pos: [0, 1, 2].map((j) => _p[j] + (_q[j] - _p[j]) * k),
    roulis: ra + (rb - ra) * k,
    // part de l'avant-bras qui vient de l'épaule (0 = la prise de repos)
    bras: surPrise(a) + (surPrise(b) - surPrise(a)) * k,
  };
  return g;
}
