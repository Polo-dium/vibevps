// LYON ↔ MONTS D'OR PAR LES AIRS (25/12/2026) : les deux mondes sont deux morceaux de la même vraie carte.
// Un point de Lyon (origine Bellecour, ville à plat à y = 0) a sa place exacte dans les Monts d'Or (origine
// au Mont Thou, vraies altitudes) : on passe de l'un à l'autre sans que le paysage saute. PUR.
export const DECALAGE = { x: 2559, y: 168, z: 8968 }; // Monts d'Or = Lyon + DECALAGE
// distances au centre de chaque carte, vers l'autre (Lyon : plein nord ; Monts d'Or : plein sud), en mètres
export const AIRS = {
  lyon: { vers: 'montsdor', sens: -1, annonce: 1700, charge: 2300, passe: 4200, x: [-6800, 1700] },
  montsdor: { vers: null, sens: 1, annonce: 1500, charge: 1900, passe: 4750, x: [-800, 5900] },
};
export const versOr = ([x, y, z]) => [x + DECALAGE.x, y + DECALAGE.y, z + DECALAGE.z];
export const versLyon = ([x, y, z]) => [x - DECALAGE.x, y - DECALAGE.y, z - DECALAGE.z];
/** où l'on en est : 0 rien, 1 on approche, 2 préparer l'autre monde, 3 on peut passer */
export function etape(monde, x, z) {
  const A = AIRS[monde], d = z * A.sens; if (x < A.x[0] || x > A.x[1]) return 0;
  return d > A.passe ? 3 : d > A.charge ? 2 : d > A.annonce ? 1 : 0;
}
