// coco.png vu de la ville : réglages et règles PURES (client, serveur, tests).
export const SONNERIE = {
  apres: 45_000, // ms de jeu avant le premier appel : on laisse arriver
  portee: 46, // m
  pas: 4600, coups: 6, pause: 80_000, // 7 coups, puis on laisse le quartier tranquille
};
export function sonne({ connu, resolu, appel, occupe, depuis, d }) {
  return !connu && !resolu && !appel && !occupe && depuis > SONNERIE.apres && d < SONNERIE.portee;
}
export const volumeSonnerie = (d) => 1.5 * Math.max(0, 1 - d / SONNERIE.portee) ** 1.15;
// l'appel, et la réplique qui dit où aller (dite = le rendez-vous est noté)
export const APPEL = ['v_allo', 'v_chauffe', 'v_porte', 'v_ami', 'v_salut'];
export const APPEL_UTILE = 'v_porte';

// LES DEUX BOUTONS : deux personnes DIFFÉRENTES, un bouton chacune, à moins de
// `fenetre` ms et à portée l'une de l'autre. Rend l'autre, ou null.
export const PORTE = { fenetre: 1800, ecart: 14 };
export function partenaire(sonnettes, { id, b, p, t }) {
  for (const s of sonnettes.values()) {
    if (s.id === id || s.b === b || t - s.t > PORTE.fenetre) continue;
    if (Math.hypot(s.p[0] - p[0], s.p[1] - p[1], s.p[2] - p[2]) <= PORTE.ecart) return s;
  }
  return null;
}
