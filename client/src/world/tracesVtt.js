// TRACÉS URBAINS DES COURSES DE VTT (données pures) : lus par world/vtt.js (la
// course), et par ceux qui plantent (arbres du LiDAR, jardins, sous-bois) pour
// garder le passage libre et lisible.
export const URBAINES = [
  // (22/12/2026, Polo : « la course commence dans une texture » : le départ était
  // coincé entre la tour de la basilique et le mur de l'esplanade. Il est
  // descendu sur la terrasse de la crypte, au grand air.)
  { id: 'fourviere', version: 2, nom: 'Fourvière → Saint-Jean', texte: 'escaliers et ruelles', large: 3.4,
    pts: [[-694, -494], [-690, -499], [-684, -508], [-677, -520], [-671, -529], [-656, -529], [-642, -527], [-647, -499], [-637, -491], [-631, -492], [-615, -497], [-600, -497], [-585, -500], [-560, -518], [-554, -511], [-540, -523], [-524, -544], [-517, -546], [-479, -512], [-468, -495], [-452, -479], [-446, -474], [-450, -467], [-439, -456], [-416, -445], [-419, -435], [-426, -406], [-429, -384]] },
  { id: 'pentes', nom: 'Les Pentes → Terreaux', texte: 'montée de la Grande-Côte', large: 3.4,
    pts: [[-13, -1637], [-14, -1626], [-15, -1619], [-18, -1596], [-22, -1570], [-25, -1553], [-29, -1508], [-30, -1497], [-32, -1450], [-33, -1383], [-29, -1343], [-24, -1322], [-16, -1303], [1, -1271], [14, -1244], [26, -1244], [33, -1217], [49, -1218], [52, -1201], [56, -1154], [59, -1108]] },
];
const segs = URBAINES.flatMap((u) => u.pts.slice(1).map((b, i) => [...u.pts[i], ...b]));
// point à moins de `r` m d'un tracé ?
export function presTrace(x, z, r) {
  for (const [ax, az, bx, bz] of segs) {
    if (x < Math.min(ax, bx) - r || x > Math.max(ax, bx) + r || z < Math.min(az, bz) - r || z > Math.max(az, bz) + r) continue;
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < r * r) return true;
  }
  return false;
}
