// LES ALPES ENTRE LYON ET CHAMONIX (27/12/2026, Polo : « connecter Chamonix et les Alpes ») : repères et lecture des
// données de tools/alpes/alpes.py (branche `alpes-data`). Module PUR (serveur, client, tools/test-alpes.mjs).
// Tout est rangé dans le repère de Lyon : x vers l'est, z vers le sud, mètres depuis Bellecour, altitudes NGF.
export const LYON = { lat: 45.7578, lon: 4.8320, kx: 111320 * Math.cos((45.7578 * Math.PI) / 180), kz: 111132, alt: 168 }; // alt : altitude du y = 0 du jeu
export const CHAMONIX = { lat: 45.9237, lon: 6.8694, kx: 111320 * Math.cos((45.9237 * Math.PI) / 180), kz: 111132, alt: 0, demi: 11500 };
export const TUILE = 8192, NX = 35, NZ = 21, X0 = -81920, Z0 = -81920; // carreaux
export const X1 = X0 + NX * TUILE, Z1 = Z0 + NZ * TUILE;
export const TROU = 16384; // le pays de Lyon (world/couronne.js) occupe ce carré

/** passage repère de Lyon → repère d'un monde : x' = x·sx + tx, z' = z·sz + tz, y' = altitude + ty */
export function repere(ville) {
  const M = ville === 'chamonix' ? CHAMONIX : LYON;
  return { sx: M.kx / LYON.kx, sz: M.kz / LYON.kz, tx: (LYON.lon - M.lon) * M.kx, tz: (M.lat - LYON.lat) * M.kz, ty: -M.alt };
}
export const versMonde = (R, x, z) => [x * R.sx + R.tx, z * R.sz + R.tz];
export const versLyon = (R, x, z) => [(x - R.tx) / R.sx, (z - R.tz) / R.sz];
/** point d'un monde vers un autre (position d'un avion qui change de page) */
export function passer(de, a, [x, y, z]) { const D = repere(de), A = repere(a), [lx, lz] = versLyon(D, x, z), [nx, nz] = versMonde(A, lx, lz); return [nx, y - D.ty + A.ty, nz]; }
export const lieu = (lat, lon) => [(lon - LYON.lon) * LYON.kx, (LYON.lat - lat) * LYON.kz];

/** l'avion est ramené avant le bout du relief (repère de Lyon) */
export const BORNES = { x0: -62000, x1: 186000, z0: -64000, z1: 72000 };
/** cap (rad, 0 = nord, vers l'ouest positif, comme les véhicules) à reprendre si l'on sort, sinon null */
export function retour(x, z, b = BORNES) { return x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1 ? Math.atan2(x - (b.x0 + b.x1) / 2, z - (b.z0 + b.z1) / 2) : null; }
export const presDuBord = (x, z, m = 7000) => x < BORNES.x0 + m || x > BORNES.x1 - m || z < BORNES.z0 + m || z > BORNES.z1 - m;

/** hauteurs codées par alpes.py : octets bas puis hauts, écarts à gauche puis au-dessus, (h + 1000) × 10 */
export function decoder(a, w) {
  const n = a.length >> 1, h = new Float32Array(n), rangs = n / w; let haut = 0;
  for (let j = 0; j < rangs; j++) {
    let v = 0;
    for (let i = 0; i < w; i++) { const k = j * w + i, d = a[k] | (a[k + n] << 8); if (i === 0) { haut = (haut + d) & 65535; v = haut; } else v = (v + d) & 65535; h[k] = v / 10 - 1000; }
  }
  return h;
}
/** index d'un paquet alpes.pak → { …, debut } (positions relatives à `debut`) */
export function lireEntete(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), s = String.fromCharCode(buf[0], buf[1], buf[2], buf[3]); if (s !== 'ALP1') throw new Error('paquet des Alpes illisible');
  const n = v.getUint32(4, true), J = JSON.parse(new TextDecoder().decode(buf.subarray(8, 8 + n))); return Object.assign(J, { debut: 8 + n });
}

/** étapes d'un vol d'un monde à l'autre : 1 = préparer l'autre page, 2 = on peut y passer (repère de Lyon) */
export function etapeVol(monde, x, z, vx) {
  const [cx, cz] = MONT, d = Math.hypot(x - cx, z - cz), dl = Math.hypot(x, z);
  if (monde === 'lyon') return d < 34000 ? 2 : x > 34000 && vx > 20 && d < 125000 ? 1 : 0;
  return dl < 118000 && vx < 0 ? 2 : d > 17000 && vx < -20 ? 1 : 0;
}
/** QUEL MONDE ENSUITE ? Lyon (1,5 Go) et Chamonix (1 Go) ne tiennent pas ensemble dans la mémoire d'un onglet : entre les
 *  deux on vole dans une page légère, « ciel », qui n'a que les Alpes et l'avion. Chaque page prépare donc la suivante
 *  seulement quand la précédente est partie. x, z, vx, vz : repère de Lyon. → { vers, passer } ou null */
export function prochain(monde, x, z, vx, vz) {
  const f = (cx, cz) => { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) || 1; return { d, v: (dx * vx + dz * vz) / d }; }; // v > 0 : on s'éloigne
  const L = f(0, 0), C = f(MONT[0], MONT[1]);
  if (monde === 'lyon') return L.d > 23000 && L.v > 20 ? { vers: 'ciel', passer: L.d > 29000 } : null;
  if (monde === 'chamonix') return C.d > 14000 && C.v > 20 ? { vers: 'ciel', passer: C.d > 17500 } : null;
  const l = L.v < -20 && L.d < 125000 ? { vers: 'lyon', passer: L.d < 105000 } : null, c = C.v < -20 && C.d < 105000 ? { vers: 'chamonix', passer: C.d < 33000 } : null;
  return l && c ? (L.v < C.v ? l : c) : l ?? c;
}
export const MONT = lieu(CHAMONIX.lat, CHAMONIX.lon);
