// LYON VU DE LOIN (26/12/2026, captures de Polo en Rafale : « l'affichage lointain qui se transforme de manière un
// peu bizarre par carré ») : au-delà de la portée de vue, rues, sol et immeubles disparaissaient par tuiles et l'on
// voyait la couleur du ciel par le trou. Désormais, là où la vraie ville s'arrête, une version légère la remplace :
//  - le sol = photo aérienne de la couronne (couronne.js) posée sur le vrai relief ; la coupure avec les vraies rues
//    est un cercle fondu autour de l'œil (atmosphere.js, setFarCut avec un rayon négatif) ;
//  - les immeubles = les mêmes, réduits à un ou plusieurs pavés (même place, hauteur, couleurs), un seul dessin
//    par kilomètre carré. Une tuile de la vraie ville masquée allume ses pavés (texture `masque`), et inversement.
// Partie pure : découpe des emprises et rangement (tools/test-lyon-loin.mjs).

const aire = (P) => { let s = 0; for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/** cours intérieures : un seul contour, relié à chaque cour par son point le plus proche */
export function couture(contour, cours) {
  let P = aire(contour) < 0 ? [...contour].reverse() : [...contour];
  for (const c0 of cours ?? []) {
    const c = aire(c0) > 0 ? [...c0].reverse() : c0; let bi = 0, bj = 0, d = 1e18;
    for (let i = 0; i < P.length; i++) for (let j = 0; j < c.length; j++) { const e = (P[i][0] - c[j][0]) ** 2 + (P[i][1] - c[j][1]) ** 2; if (e < d) { d = e; bi = i; bj = j; } }
    P = [...P.slice(0, bi + 1), ...c.slice(bj), ...c.slice(0, bj + 1), ...P.slice(bi)];
  }
  return P;
}
/** plus petit rectangle le long d'un des murs : { x, z, a (long), b, c, s, plein } */
export function boite(P) {
  let R = null; const n = P.length, pas = Math.max(1, Math.floor(n / 40));
  for (let i = 0; i < n; i += pas) {
    const q = P[(i + 1) % n], dx = q[0] - P[i][0], dz = q[1] - P[i][1], l = Math.hypot(dx, dz); if (l < 1) continue;
    const c = dx / l, s = dz / l; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const p of P) { const u = p[0] * c + p[1] * s, v = p[1] * c - p[0] * s; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    const S = (u1 - u0) * (v1 - v0); if (!R || S < R.S - 1e-6) R = { S, c, s, u0, u1, v0, v1 };
  }
  if (!R) return null;
  let { c, s, u0, u1, v0, v1 } = R; if (v1 - v0 > u1 - u0) [c, s, u0, u1, v0, v1] = [-s, c, v0, v1, -u1, -u0]; // (le long côté d'abord)
  const u = (u0 + u1) / 2, v = (v0 + v1) / 2;
  return { x: u * c - v * s, z: u * s + v * c, a: u1 - u0, b: v1 - v0, c, s, plein: Math.abs(aire(P)) / Math.max(1e-6, R.S) };
}
const moitie = (P, nx, nz, d) => { const o = []; for (let i = 0, n = P.length; i < n; i++) { const p = P[i], q = P[(i + 1) % n], a = p[0] * nx + p[1] * nz - d, b = q[0] * nx + q[1] * nz - d; if (a >= 0) o.push(p); if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return o; };
/** emprise → pavés : on coupe en deux dans le sens de la longueur tant que le pavé déborde trop */
export function pavesDe(P, prof = 0, out = []) {
  if (P.length < 3 || Math.abs(aire(P)) < 14) return out;
  const R = boite(P); if (!R) return out;
  if ((R.plein < 0.76 && prof < 4 && R.a * R.b > 110) || ((R.a > 250 || R.b > 124) && prof < 6)) { const d = R.x * R.c + R.z * R.s; pavesDe(moitie(P, R.c, R.s, d), prof + 1, out); pavesDe(moitie(P, -R.c, -R.s, -d), prof + 1, out); return out; }
  const k = R.plein < 0.76 ? Math.max(0.5, R.plein) : 1; // (reste biscornu : le pavé garde l'aire, pas l'encombrement)
  out.push([R.x, R.z, R.a, R.b * k, Math.atan2(R.s, R.c)]); return out;
}

/** carnet rempli par cityReal.js pendant la construction, à plat et sans objets */
export const TUILE_VILLE = 200, MASQUE = 64;
export const caseDe = (x, z) => [Math.floor(x / TUILE_VILLE) + MASQUE / 2, Math.floor(z / TUILE_VILLE) + MASQUE / 2];
export function creerCarnet() {
  const L = [], masque = new Uint8Array(MASQUE * MASQUE);
  return {
    L, masque, sale: true,
    /** une tuile de la vraie ville (centre) est dessinée ou non */
    tuile(cx, cz, vue) { const [i, j] = caseDe(cx, cz), k = j * MASQUE + i; if (i < 0 || j < 0 || i >= MASQUE || j >= MASQUE) return; const v = vue ? 255 : 0; if (masque[k] !== v) { masque[k] = v; this.sale = true; } },
    /** genre : 0-1 à fenêtres, 2-3 bandeaux vitrés, + 4 toit en pente ; toit, mur : [r, g, b] 0..1 en sRGB */
    noter(cx, cz, contour, cours, y, h, genre, toit, mur) {
      const [i, j] = caseDe(cx, cz), o = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
      for (const [x, z, a, b, an] of pavesDe(couture(contour, cours))) L.push(x, z, a, b, an, y, h, genre, o(toit[0]) * 65536 + o(toit[1]) * 256 + o(toit[2]), o(mur[0]) * 65536 + o(mur[1]) * 256 + o(mur[2]), j * MASQUE + i);
    },
  };
}
export const CHAMPS = 11;
