// KIOSQUES (24/12/2026) : un petit volume ISOLÉ (kiosque, toilettes, local de quai)
// que ni OSM ni les toits de la Métropole ne mesurent recevait la hauteur par défaut
// d'un immeuble : une tour de sept étages plantée sur le quai de la Pêcherie.
// Il garde un niveau. PUR : rend l'ensemble des rangs concernés. `mesure(b)` = vraie
// hauteur connue. Tests : tools/test-quais.mjs.
export const H_KIOSQUE = 3.4;
export function kiosques(batiments, mesure = () => false, { aire = 130, vide = 4 } = {}) {
  const C = 24, cases = new Map(), boites = batiments.map((b) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, a = 0;
    const p = b.p, n = p.length;
    for (let i = 0; i + 1 < n; i += 2) {
      const x = p[i], z = p[i + 1], X = p[(i + 2) % n], Z = p[(i + 3) % n];
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); a += x * Z - X * z;
    }
    return [x0, x1, z0, z1, Math.abs(a) / 2];
  });
  const parcourir = ([x0, x1, z0, z1], f) => {
    for (let i = Math.floor((x0 - vide) / C); i <= Math.floor((x1 + vide) / C); i++) for (let j = Math.floor((z0 - vide) / C); j <= Math.floor((z1 + vide) / C); j++) if (f(i * 100003 + j)) return true;
    return false;
  };
  boites.forEach((B, k) => parcourir(B, (c) => { (cases.get(c) ?? cases.set(c, []).get(c)).push(k); }));
  const out = new Set();
  boites.forEach((B, k) => {
    if (B[4] >= aire || mesure(batiments[k])) return;
    const colle = parcourir(B, (c) => cases.get(c)?.some((q) => {
      const O = boites[q];
      return q !== k && O[0] < B[1] + vide && O[1] > B[0] - vide && O[2] < B[3] + vide && O[3] > B[2] - vide;
    }));
    if (!colle) out.add(k);
  });
  return out;
}
