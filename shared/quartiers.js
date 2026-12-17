// QUARTIERS DE LYON (guerre des quartiers, 07/12/2026) — données pures lues
// par le client (carte, bandeau, panneau) ET le serveur (territoires).
// Un point appartient au quartier le plus proche SUR SA RIVE : les fleuves
// font frontière (Saint-Georges ne mord pas sur Ainay). Les rives sont
// tranchées par les lignes médianes de la Saône et du Rhône relevées dans
// lyon-osm.json (repère du jeu : x vers l'est, z vers le sud).

// ÉCHELLE DE LA CARTE : doit suivre le champ `scale` de lyon-osm.json
// (1 = 1 unité pour 1 m, ville à l'échelle réelle depuis le 10/12/2026 ;
// tools/rescale-osm.mjs). Les lignes ci-dessous ont été relevées à 0,5.
export const MAP_SCALE = 1;
export const MAP_HSCALE = 1; // champ `hScale` (hauteurs)
const K = MAP_SCALE / 0.5;

const LAT0 = 45.7578, LON0 = 4.8320;
export function lyonXZ(lat, lon, scale = MAP_SCALE) {
  return [
    (lon - LON0) * 111320 * Math.cos((LAT0 * Math.PI) / 180) * scale,
    (LAT0 - lat) * 111132 * scale,
  ];
}

// Lignes médianes [x, z] relevées sur les polygones d'eau de lyon-osm.json,
// dans le SENS DU COURANT (nord → sud). La Saône fait un S à Saint-Paul :
// on tranche la rive par le côté du segment le plus proche, pas par x(z).
const SAONE = [[-886, -1100], [-884, -1000], [-844, -900], [-762, -800], [-728, -700], [-700, -600],
  [-640, -575], [-520, -552], [-380, -548], [-250, -548], [-170, -540], [-136, -520], [-116, -500],
  [-100, -480], [-84, -450], [-66, -410], [-58, -300], [-76, -200], [-124, -100], [-196, 0], [-260, 100],
  [-288, 200], [-338, 300], [-422, 400], [-542, 500], [-624, 600], [-678, 700], [-710, 800], [-726, 900],
  [-736, 1000], [-732, 1100], [-716, 1200], [-702, 1300], [-684, 1400], [-650, 1450], [-560, 1560]];
const RHONE = [[388, -1100], [354, -1000], [320, -900], [294, -800], [288, -700], [290, -600], [294, -500],
  [300, -400], [298, -300], [290, -200], [276, -100], [260, 0], [224, 100], [170, 200], [122, 300], [70, 400],
  [20, 500], [-40, 600], [-102, 700], [-166, 800], [-224, 900], [-284, 1000], [-344, 1100], [-394, 1200],
  [-436, 1300], [-458, 1400], [-472, 1500], [-560, 1560]];
for (const line of [SAONE, RHONE]) for (const p of line) { p[0] *= K; p[1] *= K; }

// > 0 : le point est à DROITE du courant (rive droite = ouest ici)
function side(line, x, z) {
  let best = Infinity, cross = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i];
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
    const px = ax + dx * t - x, pz = az + dz * t - z;
    const d = px * px + pz * pz;
    if (d < best) { best = d; cross = dx * (z - az) - dz * (x - ax); }
  }
  return cross;
}

// Fleuve le plus proche d'un point d'eau : 'saone' ou 'rhone' (la pêche
// n'y trouve pas les mêmes poissons ; en aval de la Confluence c'est le Rhône)
function distLine(line, x, z) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i];
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}
export function fleuveAt(x, z) {
  return distLine(SAONE, x, z) < distLine(RHONE, x, z) ? 'saone' : 'rhone';
}

// 'o' = rive droite de la Saône (Vieux Lyon, Fourvière), 'p' = Presqu'île
// et Croix-Rousse, 'e' = rive gauche du Rhône (et Gerland)
export function rive(x, z) {
  if (side(SAONE, x, z) > 0) return 'o';
  return side(RHONE, x, z) > 0 ? 'p' : 'e';
}

// [id, nom, lat, lon, couleur]
const DEFS = [
  ['vieux-lyon', 'Vieux Lyon', 45.7622, 4.8272, '#ff9f1a'],
  ['saint-paul', 'Saint-Paul', 45.7668, 4.8268, '#f5c542'],
  ['saint-georges', 'Saint-Georges', 45.7545, 4.8230, '#e86f3c'],
  ['fourviere', 'Fourvière', 45.7622, 4.8222, '#f7e9c0'],
  ['saint-just', 'Saint-Just', 45.7568, 4.8175, '#c98a5a'],
  ['bellecour', 'Bellecour', 45.7578, 4.8322, '#ff3df0'],
  ['cordeliers', 'Cordeliers', 45.7628, 4.8355, '#b45cff'],
  ['terreaux', 'Terreaux', 45.7672, 4.8338, '#ff5a7a'],
  ['pentes', 'Pentes de la Croix-Rousse', 45.7712, 4.8318, '#ff2d55'],
  ['croix-rousse', 'Croix-Rousse', 45.7765, 4.8305, '#e0103a'],
  ['ainay', 'Ainay', 45.7525, 4.8285, '#9d7bff'],
  ['perrache', 'Perrache', 45.7480, 4.8262, '#6f8cff'],
  ['confluence', 'Confluence', 45.7410, 4.8195, '#00ffd5'],
  ['guillotiere', 'Guillotière', 45.7545, 4.8430, '#4dff6a'],
  ['jean-mace', 'Jean Macé', 45.7460, 4.8425, '#9dff4d'],
  ['saxe', 'Saxe-Gambetta', 45.7520, 4.8495, '#2ad18c'],
  ['part-dieu', 'Part-Dieu', 45.7608, 4.8555, '#4da6ff'],
  ['brotteaux', 'Brotteaux', 45.7690, 4.8510, '#3ad0ff'],
  ['tete-d-or', 'Tête d’Or', 45.7760, 4.8510, '#7ae0c4'],
  ['gerland', 'Gerland', 45.7350, 4.8360, '#c7ff3a'],
];

export const QUARTIERS = DEFS.map(([id, nom, lat, lon, couleur]) => {
  const [x, z] = lyonXZ(lat, lon);
  return { id, nom, couleur, x, z, rive: rive(x, z) };
});
export const QUARTIER = Object.fromEntries(QUARTIERS.map((q) => [q.id, q]));

// Quartier d'un point du monde (id), ou null hors de la ville (arène, poches)
export function quartierAt(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 3000 * K || Math.abs(z) > 3000 * K) return null;
  const r = rive(x, z);
  let best = null, bd = Infinity;
  for (const q of QUARTIERS) {
    if (q.rive !== r) continue;
    const d = (q.x - x) ** 2 + (q.z - z) ** 2;
    if (d < bd) { bd = d; best = q; }
  }
  return best?.id ?? null;
}
