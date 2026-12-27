// MISE EN BOÎTE D'UN CARRÉ DE VILLE (module PUR : worker et tools/test-carres.mjs). Les sommets voisins se
// ressemblent, mais leurs octets sont entrelacés : on range la DIFFÉRENCE d'un sommet au suivant, puis tous les
// premiers octets, tous les deuxièmes… Le compresseur (deflate du navigateur) en tire alors deux à quatre fois mieux.
// Tout se fait en entiers : aller-retour exact au bit près.
//   octets : Uint8Array ; mot : 1, 2 ou 4 octets par nombre ; pas : nombres par sommet
export function plier(octets, mot, pas) {
  const n = octets.length / mot, V = mot === 4 ? new Uint32Array(octets.buffer, octets.byteOffset, n) : mot === 2 ? new Uint16Array(octets.buffer, octets.byteOffset, n) : octets, out = new Uint8Array(octets.length);
  for (let i = 0; i < n; i++) {
    const d = (V[i] - (i >= pas ? V[i - pas] : 0)) >>> 0;
    for (let b = 0; b < mot; b++) out[b * n + i] = (d >>> (8 * b)) & 255;
  }
  return out;
}
export function deplier(pli, mot, pas) {
  const n = pli.length / mot, V = mot === 4 ? new Uint32Array(n) : mot === 2 ? new Uint16Array(n) : new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let d = 0;
    for (let b = 0; b < mot; b++) d |= pli[b * n + i] << (8 * b);
    V[i] = d + (i >= pas ? V[i - pas] : 0);
  }
  return V.buffer;
}
