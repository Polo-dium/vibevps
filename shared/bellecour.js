// PLACE BELLECOUR : LE PLAN (23/12/2026, demande de Polo : l'Office du tourisme à sa vraie place,
// les fontaines et les arbres comme en vrai). Module PUR, lu par le client (décor) et par le
// serveur (tags qui suivent leurs murs). Repère de la place : u vers l'est, v vers le sud, en
// mètres, tourné de `yaw` autour du pivot (ctx.belleRot côté client).
//
// D'où viennent les cotes : pavillons, kiosques et bandes de pelouse = emprises OSM ; arbres =
// LiDAR 2023 (posés par buildGreenery) ; bassins = projet de 2008 (un rond au sud-ouest, un
// triangulaire au sud-est, ceints de massifs) placés dans les vides laissés par les rangées d'arbres
// relevées — leur position exacte est donc DÉDUITE. Inventés pour le jeu : stand, pétanque, jetpack.
export const REPERE = { yaw: -0.39283679647350467, cx: -26, cz: 6 };

export const PLAN = {
  arcade: { u: 101.5, v: 42, tour: Math.PI },         // pavillon sud-est, ancien Office du tourisme ; porte au nord
  jumeau: { u: -80, v: 43.5, w: 28, d: 15.5, tour: Math.PI }, // pavillon sud-ouest, « Le Rectangle »
  roue: { u: 58, v: -18 },
  stand: { u: 94, v: -45 },                           // centre du stand, tir vers le nord
  petanque: { u: -22, v: 77.5 },
  rond: { u: -50.5, v: 78, r: 4.4 },
  triangle: [[38.5, 71.6], [54, 71.6], [40, 79.4]],
  saintex: { u: -112, v: 54 },
  kiosques: [[43.5, 48.8], [60, 48.8], [-22.5, 49.5]],
  velov: [[-50, -55], [28, 23]],
  navette: [-52, 23],                                 // station Vélo'v de la navette VTT
  jetpack: [-112.5, 80],
  traboule: [83.2, 45.5],                             // porte de la traboule du stand, flanc ouest du pavillon
  // 44 candélabres : bords nord (12), sud (12), est (6), ouest (3), bassins (7), allée du mail (4)
  lampes: [
    ...[-105.7, -86.2, -66.7, -47.2, -27.7, -8.2, 11.3, 30.8, 50.3, 69.8, 89.3, 108.8].map((u) => [u, -61.3]),
    ...[-108, -90, -70, -47, -33, -14, 2, 18, 34, 50, 66, 77].map((u) => [u, 29.4]),
    ...[-58, -42, -26, -10, 6, 22].map((v) => [122.2, v]), ...[-40, -14, 12].map((v) => [-114.2, v]),
    ...[58.6, 118.6, 238.6, 298.6].map((a) => [-50.5 + Math.cos((a * Math.PI) / 180) * 8, 78 + Math.sin((a * Math.PI) / 180) * 8]),
    [35.6, 69.6], [56.8, 69.4], [37.6, 82.4], [5, 40], [5, 57], [5, 74], [5, 90],
  ],
  // esplanade de gorrhe rouge ; autour, promenades plantées en stabilisé clair
  esplanade: { u0: -113, u1: 121, v0: -60.5, v1: 28.5 },
};

// Rien ne pousse là (arbres du LiDAR) : `r` = marge autour du tronc, `houppier` = rayon de la
// couronne (elle entrait dans la salle à travers les murs)
export function bellePris(u, v, r = 1.2, houppier = 0) {
  const dans = (c, hu, hv) => Math.abs(u - c.u) < hu + r && Math.abs(v - c.v) < hv + r;
  const P = PLAN;
  const h = Math.max(0, houppier - r);
  if (dans(P.arcade, 16.4 + h, 9.4 + h) || dans(P.jumeau, 14.4, 8.2) || dans(P.stand, 13.5, 16)) return true;
  if (dans(P.roue, 9, 14.5) || dans({ u: P.petanque.u - 0.8, v: P.petanque.v }, 9, 3)) return true;
  if (dans({ u: P.jetpack[0], v: P.jetpack[1] }, 3.2, 3.2) || Math.hypot(u - P.saintex.u, v - P.saintex.v) < 3 + r) return true;
  if (Math.hypot(u - P.rond.u, v - P.rond.v) < P.rond.r + 1.6 + r) return true;
  if (dans({ u: P.traboule[0] - 1, v: P.traboule[1] }, 1.2, 1)) return true;
  if (P.kiosques.some(([a, b]) => dans({ u: a, v: b }, 3.4, 2.6))) return true;
  // l'esplanade est vide en vrai : ce que le LiDAR y voit (statue, manèges de l'hiver) n'est pas un arbre
  const E = P.esplanade;
  return u > E.u0 + 4 && u < E.u1 - 2 && v > E.v0 + 2 && v < E.v1 + 1;
}

export const versMonde = (u, v, R = REPERE) => {
  const c = Math.cos(R.yaw), s = Math.sin(R.yaw), dx = u - R.cx, dz = v - R.cz;
  return [R.cx + dx * c + dz * s, R.cz - dx * s + dz * c];
};
export const versPlace = (x, z, R = REPERE) => {
  const c = Math.cos(R.yaw), s = Math.sin(R.yaw), dx = x - R.cx, dz = z - R.cz;
  return [R.cx + dx * c - dz * s, R.cz + dx * s + dz * c];
};

// LES TAGS SUIVENT LEURS MURS (une seule fois, server/src/db.js) : la salle d'arcade a gardé ses
// dimensions (32 × 18 m), ses murs se retrouvent donc au centimètre ; le mur pare-balles du stand
// n'existe plus, ses tags passent sur le pavillon jumeau (face sud, sans fenêtres, ou façade nord).
const AVANT = { arcade: { u: -96, v: 6, w: 32, d: 18 }, mur: { u: 30, v: -58, w: 26, d: 1.2 } };
export function demenagerTag({ px, py, pz, qx, qy, qz, qw }) {
  if (py < -1 || py > 15) return null;
  const [u, v] = versPlace(px, pz), A = AVANT.arcade, M = AVANT.mur, J = PLAN.jumeau;
  const du = u - A.u, dv = v - A.v;
  // (porte vers l'est avant, vers le nord maintenant : un quart de tour)
  if (Math.abs(du) < A.d / 2 + 0.8 && Math.abs(dv) < A.w / 2 + 0.8) {
    const [x, z] = versMonde(PLAN.arcade.u + dv, PLAN.arcade.v - du), h = Math.SQRT1_2;
    // rotation de +90° autour de la verticale, appliquée AVANT celle du tag
    return { px: x, py, pz: z, qx: h * qx + h * qz, qy: h * qy + h * qw, qz: h * qz - h * qx, qw: h * qw - h * qy };
  }
  if (Math.abs(u - M.u) < M.w / 2 + 0.6 && Math.abs(v - M.v) < M.d / 2 + 0.5) {
    const sud = v > M.v, e = Math.abs(v - M.v) - M.d / 2;
    const [x, z] = versMonde(J.u + (u - M.u), J.v + (sud ? 1 : -1) * (J.d / 2 + e));
    return { px: x, py, pz: z, qx, qy, qz, qw };
  }
  return null;
}
