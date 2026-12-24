// LE FORT DES GONES (24/12/2026, demande de Polo : « une base incroyable, avec la boule du radar, qui
// permettra de développer l'histoire »). Fort souterrain ENTIÈREMENT INVENTÉ, sous le Mont Thou du jeu :
// aucune disposition, installation ni donnée d'une vraie base. Ce module est le PLAN, et rien d'autre
// (PUR, sans three.js : tools/test-fort.mjs) — coordonnées du monde des Monts d'Or, z > 0 = sud.
//
//   ouest                                                                       est
//   portail ─ sas ─ poste de garde ─ MONTE-CHARGE            boule radar (sommet)
//                                        │ 31 m                   ║ ascenseur de verre, 117 m
//                                     galerie ───── PLACE DU GROS CAILLOU ── couloir ── labo, mess, silo…
//                                        nord : commandement   │ sud : HANGAR ── piste souterraine ── vallée

export const YA = 527.3; // niveau du portail
export const YB = 496; // niveau de la base
export const AX = -195, CZ = -262; // la place centrale (et l'ascenseur de verre)
export const YR = 613.6, SOMMET = 604.3; // chemin de ronde de la boule, sommet aplani
export const RADOME = { x: -179, z: CZ, r: 12.5, y: YR + 9, rSol: 8.6, ronde: 15.2 };
export const PLACE = { r: 19, h: 21 };
export const PORTAIL = { x: -376, z: CZ, hw: 5, h: 6.4 };
export const BOUCHE = { x: AX, z: 104, hw: 9, h: 10.6, fin: -130 }; // sortie de la piste, plein sud

const ZC = CZ;
// Volumes creux : x0..x1, z0..z1, sol (nombre, ou fonction de x, z, état), h sous plafond
export const SALLES = {
  portail: { nom: 'Portail', x0: -376, x1: -342, z0: ZC - 5, z1: ZC + 5, sol: YA, h: 6.4 },
  garde: { nom: 'Poste de garde', x0: -342, x1: -316, z0: ZC - 5, z1: ZC + 11, sol: YA, h: 6.4 },
  acces: { nom: 'Tunnel d’accès', x0: -316, x1: -292, z0: ZC - 5, z1: ZC + 5, sol: YA, h: 6.4 },
  monte: { nom: 'Monte-charge', x0: -292, x1: -276, z0: ZC - 8, z1: ZC + 8, sol: (x, z, e) => e.monte, h: 9, puits: [YB, YA + 9] },
  galerie: { nom: 'Grande galerie', x0: -276, x1: -213, z0: ZC - 6, z1: ZC + 6, sol: YB, h: 7.6 },
  place: { nom: 'Place du Gros Caillou', x0: AX - 19, x1: AX + 19, z0: ZC - 19, z1: ZC + 19, rond: [AX, ZC, 19], sol: YB, h: 21 },
  versCommande: { nom: 'Place du Gros Caillou', x0: AX - 4, x1: AX + 4, z0: ZC - 26, z1: ZC - 18, sol: YB, h: 4.6 },
  commande: { nom: 'Salle de commandement', x0: -219, x1: -171, z0: -328, z1: -288, sol: (x, z) => YB - 0.45 * Math.max(0, Math.min(4, Math.ceil((-297 - z) / 4.5))), h: 12, bas: YB - 1.8 },
  couloir: { nom: 'Couloir des quartiers', x0: -177, x1: -112, z0: ZC - 4, z1: ZC + 4, sol: YB, h: 4.8 },
  labo: { nom: 'Laboratoire', x0: -168, x1: -142, z0: -290, z1: -266, sol: YB, h: 5.4 },
  infirmerie: { nom: 'Infirmerie', x0: -168, x1: -147, z0: -258, z1: -242, sol: YB, h: 4.8 },
  mess: { nom: 'Mess « Le Pot du Fort »', x0: -138, x1: -114, z0: -290, z1: -266, sol: YB, h: 5.4 },
  chambree: { nom: 'Chambrée', x0: -138, x1: -117, z0: -258, z1: -242, sol: YB, h: 4.4 },
  silo: { nom: 'Antichambre du silo', x0: -112, x1: -103, z0: ZC - 6, z1: ZC + 6, sol: YB, h: 6.5 },
  versHangar: { nom: 'Sas du hangar', x0: AX - 6, x1: AX + 6, z0: ZC + 17, z1: -206, sol: YB, h: 7.6 },
  hangar: { nom: 'Grand hangar', x0: -219, x1: -171, z0: -206, z1: -130, sol: YB, h: 18.5 },
  passerelle: { nom: 'Vigie du hangar', x0: -219, x1: -211.5, z0: -196, z1: -160, sol: YB + 5.2, h: 6 },
  escalier: { nom: 'Grand hangar', x0: -219, x1: -216.6, z0: -160, z1: -149, sol: (x, z) => YB + 5.2 * Math.max(0, Math.min(1, (-149.6 - z) / 10.4)), h: 6 },
  piste: { nom: 'Piste souterraine', x0: AX - 9, x1: AX + 9, z0: -130, z1: 104, sol: YB, h: 10.6 },
  verre: { nom: 'Ascenseur de la boule', x0: AX - 2.6, x1: AX + 2.6, z0: ZC - 2.6, z1: ZC + 2.6, sol: (x, z, e) => e.verre, h: 3.4, puits: [YB, YR + 4] },
  ronde: { nom: 'Chemin de ronde', x0: -199, x1: -163, z0: ZC - 15.2, z1: ZC + 15.2, anneau: [RADOME.x, RADOME.z, 15.2], sol: YR, h: 30, dehors: true },
};
const BORNES = Object.values(SALLES).reduce((b, s) => [Math.min(b[0], s.x0), Math.max(b[1], s.x1), Math.min(b[2], s.z0), Math.max(b[3], s.z1)], [1e9, -1e9, 1e9, -1e9]);
const LISTE = Object.entries(SALLES).map(([id, s]) => Object.assign(s, { id }));

export const dansPlan = (s, x, z, m = 0) => x >= s.x0 - m && x <= s.x1 + m && z >= s.z0 - m && z <= s.z1 + m
  && (!s.rond || Math.hypot(x - s.rond[0], z - s.rond[1]) <= s.rond[2] + m) && (!s.anneau || Math.hypot(x - s.anneau[0], z - s.anneau[1]) <= s.anneau[2] + m);
export const solDe = (s, x, z, e) => (typeof s.sol === 'function' ? s.sol(x, z, e) : s.sol);

/** la salle où l'on se tient (pieds à y), ou null */
export function salleA(x, y, z, e) {
  if (x < BORNES[0] || x > BORNES[1] || z < BORNES[2] || z > BORNES[3]) return null;
  let best = null, haut = -1e9;
  for (const s of LISTE) {
    if (!dansPlan(s, x, z)) continue;
    const f = solDe(s, x, z, e), bas = s.puits ? s.puits[0] : f, ht = s.puits ? s.puits[1] : f + s.h;
    if (y < bas - 3 || y > ht) continue;
    // la plus haute marche à portée de pied ; à défaut, la plus basse
    const r = f <= y + 0.75 ? f : -1e6 - f;
    if (r > haut) { haut = r; best = s; }
  }
  return best;
}
/** hauteur du sol du fort sous des pieds à y, ou null hors du fort */
export function solFort(x, y, z, e) {
  const s = salleA(x, y, z, e);
  return s ? solDe(s, x, z, e) : null;
}

// Terrains mis à plat dans le relief (orRelief.js) et volumes où le sol n'est pas dessiné
export const TERRAINS = [
  { x: -384.5, z: ZC, ux: 1, uz: 0, hl: 8.5, hw: 12.5, y: YA - 0.02, talus: 5 }, // parvis du portail
  { x: -183, z: ZC, ux: 1, uz: 0, hl: 18, hw: 16, y: SOMMET, talus: 9 }, // sommet
  { x: AX, z: 114, ux: 0, uz: 1, hl: 13, hw: 13, y: YB - 0.06, talus: 10 }, // lèvre de la piste
];
export const PERCES = [
  { x0: -376.3, x1: -330, z0: ZC - 5.4, z1: ZC + 5.4, y0: YA - 1, y1: YA + 6.9 },
  { x0: AX - 9.5, x1: AX + 9.5, z0: 40, z1: 104.3, y0: YB - 1, y1: YB + 11.2 },
];
/** pas d'arbre : parvis, sommet, bouche de la piste et couloir d'envol */
export const sansArbre = (x, z, m = 0) => (x > -396 - m && x < -368 + m && Math.abs(z - ZC) < 16 + m)
  || Math.hypot(x + 183, z - ZC) < 44 + m || (z > ZC && z < ZC + 135 && Math.abs(x + 175 - (z - ZC) * 0.27) < 26 + (z - ZC) * 0.22) // (la vue sur Lyon)
  || (Math.abs(x - AX) < 15 + m + Math.max(0, z - 120) * 0.12 && z > 74 - m && z < 420);

// Portes : où, sens de passage, largeur × hauteur. `badge` : niveau demandé (0 = ouverte à tous)
export const PORTES = {
  portail: { axe: 'x', x: -372.5, z: ZC, y: YA, l: 10, h: 6.4, badge: 0, genre: 'blindee' },
  sas: { axe: 'x', x: -315, z: ZC, y: YA, l: 10, h: 6.4, badge: 1, genre: 'blindee' },
  monteHaut: { axe: 'x', x: -292, z: ZC, y: YA, l: 10, h: 6.4, badge: 0, genre: 'grille', niveau: 'haut' },
  monteBas: { axe: 'x', x: -276, z: ZC, y: YB, l: 12, h: 7.6, badge: 0, genre: 'grille', niveau: 'bas' },
  commande: { axe: 'z', x: AX, z: -287, y: YB, l: 8, h: 4.6, badge: 1, genre: 'vitree' },
  labo: { axe: 'z', x: -155, z: -266, y: YB, l: 3.2, h: 3, badge: 1, genre: 'vitree' },
  infirmerie: { axe: 'z', x: -155, z: -258, y: YB, l: 3.2, h: 3, badge: 0, genre: 'vitree' },
  mess: { axe: 'z', x: -126, z: -266, y: YB, l: 3.2, h: 3, badge: 0, genre: 'vitree' },
  chambree: { axe: 'z', x: -126, z: -258, y: YB, l: 3.2, h: 3, badge: 0, genre: 'vitree' },
  silo: { axe: 'x', x: -112, z: ZC, y: YB, l: 4, h: 3.6, badge: 2, genre: 'blindee' },
  hangar: { axe: 'z', x: AX, z: -207, y: YB, l: 12, h: 7.6, badge: 0, genre: 'blindee' },
  piste: { axe: 'z', x: AX, z: 99, y: YB, l: 18, h: 10.6, badge: 0, genre: 'roche' },
};

// Repères nommés pour l'histoire : où poser un personnage, un objet, une scène [x, y, z, cap]
const E = Math.PI / 2;
export const LIEUX = {
  parvis: [-386, YA, ZC + 3, -E], garde: [-331.5, YA, ZC + 3.6, 0], monteHaut: [-284, YA, ZC, -E], monteBas: [-270, YB, ZC, -E],
  place: [AX - 11, YB, ZC + 5, -E], caillou: [AX + 9.5, YB, ZC + 9.5, 0],
  estrade: [AX, YB, -292.5, 0], pupitre: [AX - 2.2, YB - 0.45, -299.4, Math.PI], ecran: [AX, YB - 1.8, -325, 0], radariste: [AX + 11.5, YB - 0.9, -303.9, 0],
  labo: [-155, YB, -276, Math.PI], infirmerie: [-158.5, YB, -251.5, 0], mess: [-122, YB, -281.5, Math.PI], chambree: [-127.5, YB, -250.5, 0], silo: [-107, YB, ZC, -E],
  hangar: [AX + 9, YB, -176, E], avion: [AX, YB, -158, Math.PI], vigie: [-214, YB + 5.2, -178, -E], piste: [AX, YB, -120, Math.PI], bouche: [AX, YB, 88, Math.PI],
  ronde: [-190.6, YR, ZC + 7, 0], boule: [-184.5, YR, ZC, -E],
};
