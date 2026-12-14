// PLAN DE L'ARÈNE DE BELLECOUR — source unique, lue par le client (décor et
// collisions, world/arena.js) ET par le serveur (navigation et lignes de tir
// des bots, server/src/arena.js). Données pures, aucune dépendance.
// Repère : coordonnées locales de la place (x est-ouest, z nord-sud, centre
// = Louis XIV). Dans la scène, la place est bâtie à x + ARENA.OFFSET.

export const ARENA = {
  OFFSET: 20000,
  W: 156, D: 106,          // la place
  PAD_W: 138, PAD_D: 62,   // la dalle du dépôt
  CL: 6.06, CH: 2.59, CW: 2.44, // conteneur 20 pieds
  GROUND: 0.05,
};

const mirror = (list) => list.flatMap(([x, z, ...rest]) => [[x, z, ...rest], [-x, -z, ...rest]]);

// Conteneurs : [x, z, quart de tour, niveau]. Moitié ouest, l'autre moitié
// est son image par demi-tour autour du Roi (mêmes chances des deux côtés).
export const CANS = mirror([
  [-14, -9, 0, 0], [-14, -9, 0, 1], [-20.4, -9, 0, 0],
  [-11, 13, 1, 0],
  [-29, 3, 1, 0], [-29, 3, 1, 1],
  [-38, -19, 0, 0], [-44.3, -19, 0, 0], [-41, -19, 0, 1],
  [-25, 22, 0, 0], [-31.3, 22, 0, 0],
  [-50, 11, 1, 0], [-52.6, 11, 1, 0], [-51.3, 11, 1, 1],
  [-62, -7, 0, 0], [-62, -7, 0, 1], [-62, -7, 0, 2],
  [-5, -24, 0, 0],
  [-64, 23, 1, 0],
  [-40, 8, 0, 0],
  [-19, -24.5, 1, 0],
]);
// Caisses-marchepieds : [x, z, côté, couleur]
export const CRATES = mirror([
  [-10.4, -9.2, 1.1, 0x8a6a42], [-29, 6.9, 1.1, 0x8a6a42], [-58.2, -6.6, 1.2, 0x8a6a42],
  [-47.6, 14.6, 1.15, 0x8a6a42], [-36, -15.9, 1.0, 0x6d7f4b],
]);
// Glissières béton : [x, z, quart de tour, nombre d'éléments]
export const JERSEYS = mirror([
  [-22, 3, 0, 3], [-8, -15, 1, 2], [-46, -4, 1, 3], [-35, 15, 0, 2], [-58, 5, 1, 2], [-3, 9.5, 1, 2],
]);
// Blocs rayés : [x, z, quart de tour]
export const HAZARDS = mirror([[-17, 6, 0], [-55, -17, 1], [-33, -8, 1]]);
// Fûts : [x, z, couleur]
export const BARRELS = mirror([
  [-24.5, -12.2, 0x2f5f8a], [-25.2, -11.4, 0xa03a2c], [-43, 20, 0x2f5f8a], [-8.6, 20.6, 0xc49a2c],
]);
// FÛTS EXPLOSIFS (rouges, « Beaujolais nouveau — inflammable ») : [x, z].
// Une balle dessus et ça saute (dégâts de zone, réaction en chaîne entre
// fûts voisins) ; un fût neuf revient 30 s plus tard. L'épave garde la même
// boîte de collision : rien ne bouge côté navigation. Arbitrés par le serveur.
export const FUTS = mirror([[-26, -1], [-44, -13], [-8, 16.5], [-56, 9], [-15, -18]]);
export const FUT = { radius: 6.5, damage: 110, back: 30, chain: 5, r: 0.32, h: 1.0 };
// COURSE À L'ARMEMENT : chaque élimination fait passer à l'arme suivante ;
// le premier qui en fait une avec la dernière (le couteau) gagne la manche.
// [identifiant client, code réseau de l'arme]
export const GUN_LADDER = [
  ['mp5', 10], ['famas', 13], ['m4', 12], ['m16', 11], ['ak', 1], ['pompe', 3],
  ['akimbo', 6], ['kar98k', 14], ['sniper', 8], ['dagues', 16], ['couteau', 9],
];
export const PALLETS = mirror([[-16, 21], [-45, -9.5]]);
export const CONES = mirror([
  [-18, 0.5], [-19.2, 9], [-26, -4], [-33.5, -13], [-9, -19], [-42, 4.5], [-56, 14], [-6.5, 6.4], [-12.5, 18], [-48, -14],
]);
// Chariots élévateurs : [x, z, cap]
export const FORKLIFTS = [[-34, -3, 0.5], [27, 9.5, -2.2]];
// Mâts d'éclairage
export const MASTS = [[-66, -29.5], [66, 29.5], [-66, 29.5], [66, -29.5], [-22, -30], [22, 30]];

// Arbres de la place : [x, z, jitter -0,5..0,5] (jitter déterministe)
export const TREES = (() => {
  const out = [];
  const halfW = ARENA.W / 2, halfD = ARENA.D / 2;
  for (const sz of [-halfD + 5.5, -halfD + 13, halfD - 5.5, halfD - 13]) {
    for (let x = -halfW + 12; x <= halfW - 12; x += 9) {
      if (sz > 0 && Math.abs(x) < 8) continue; // l'allée du portail reste dégagée
      const h = Math.sin(x * 12.9898 + sz * 78.233) * 43758.5453;
      const jitter = h - Math.floor(h) - 0.5;
      out.push([x + jitter * 1.6, sz, jitter]);
    }
  }
  return out;
})();

// Bases et drapeaux (équipe 0 = rouge à l'ouest, 1 = bleue à l'est)
export const BASES = [{ x: -70, z: 0 }, { x: 70, z: 0 }];
export const TEAM_SPAWNS = [
  [[-72, -12], [-72, 12], [-66, 14], [-70, -22], [-68, 26], [-77, 1.5]],
  [[72, 12], [72, -12], [66, -14], [70, 22], [68, -26], [77, -1.5]],
];
export const FFA_SPAWNS = [
  [-72, -24], [72, 24], [-72, 26], [72, -26], [0, 28], [0, -28], [-36, 27], [36, -27],
  [-34, -27], [34, 27], [-56, 0], [56, 0], [-18, 16], [18, -16],
];
// PASSERELLES entre conteneurs, à hauteur de toit (niveau 1) : [x0, z0, x1,
// z1], le long de x ou de z, 1,5 m de large. On circule dessous ; les bots
// (au sol) ne les empruntent pas mais elles coupent leur ligne de tir.
const mirror4 = (list) => list.flatMap((w) => [w, w.map((v) => -v)]);
export const WALKS = mirror4([
  [-19, -21.5, -19, -10.2],   // conteneur sud ↔ pile centrale
  [-17.8, -24, -8, -24],      // conteneur sud ↔ conteneur du bord
  [-48.8, 8.5, -43, 8.5],     // pile ouest ↔ conteneur isolé
]);
// ESCALIERS d'accès aux toits : [x, z, dx, dz] = pied du conteneur et sens
// de la descente ; 5 marches de 53 cm (franchies sans sauter), 1,4 m de large
export const STAIRS = mirror4([[-1.97, -24, 1, 0], [-36.97, 8, 1, 0]]);
export const WALK_W = 1.5, WALK_T = 0.18, STEP_D = 0.6, STEP_H = 0.53, STEP_W = 1.4;
// Rosettes de soin (+50 PV, reviennent 25 s après avoir été prises) : dans
// les allées, à égale distance des deux bases
export const MEDS = [[-36, 27], [36, -27], [-18, 16], [18, -16]];
// Caisse du Gros Caillou : l'arme spéciale (minigun pour une vie), au pied
// de Louis XIV — point chaud au centre de la carte
export const CRATE = { x: 0, z: 6.5 };
// DOMINATION : trois points à tenir (A ouest, B au nord de la statue, C est)
export const DOM_POINTS = [[-46, 0], [0, -21], [46, 0]];
export const DOM_R = 5;
// GUNFIGHT 2c2 : arme imposée tirée au sort à chaque manche [id client, code]
export const GF_POOL = [['ak', 1], ['m4', 12], ['m16', 11], ['famas', 13], ['mp5', 10], ['pompe', 3], ['kar98k', 14], ['akimbo', 6]];
// Gunfight : les éliminés regardent la fin de la manche depuis les toits sud
export const PERCH = { x: 0, y: 40.2, z: 64 };
// Console de match et tableau des meilleurs (près du portail, au sud)
export const CONSOLE = { x: 6.5, z: 38.5 };
export const PORTAL = { x: 0, z: ARENA.D / 2 - 12 };

// POSTES DE COMBAT AVANCÉS — un par camp, adossé à la façade derrière sa
// base. Décrit pour le camp OUEST (équipe 0, rouge) ; celui de l'est est son
// image par demi-tour autour du Roi : (x, z) → (−x, −z) — voir `fobXZ`.
// Enceinte de bastions HESCO ouverte vers la place, filet de camouflage,
// mur d'armes au fond, table de commandement (console de match), établi de
// l'armurier (classe), tour de guet à échelle (Kar98k doré en haut) et
// mortier dans son nid de sacs de sable.
export const FOB = {
  x0: -82.4, x1: -73.2, z0: -7.5, z1: 7.5, // enceinte (murs compris)
  wallT: 1.0, wallH: 2.2, door: 3.2,      // épaisseur, hauteur, demi-entrée
  rack: { x: -82.5, z0: -5.4, z1: 5.4 },  // mur d'armes (face à +x)
  table: { x: -80.4, z: -4.2 },           // console de match
  bench: { x: -80.4, z: 4.2 },            // armurier / classe
  tower: { x: -79, z: -11.8, s: 3.4, h: 8, roof: 10.7 },
  ladder: { x: -76.85, z: -11.8, w: 0.9 }, // pied de l'échelle, face est
  mortar: { x: -78.6, z: 11.6, r: 1.7 },
};
export const fobXZ = (team, x, z) => (team ? [-x, -z] : [x, z]);
// MODE ZOMBIES : portes barricadées des immeubles de la place — [x, z, nx,
// nz] = seuil sur la façade et normale vers la place. Les zombies sortent de
// la porte, arrachent les planches (ZPLANKS) puis entrent ; on recloue.
export const ZDOORS = [
  [-43.5, -58, 0, 1], [19.5, -58, 0, 1], [46.5, 58, 0, -1], [-25.5, 58, 0, -1],
  [-83, -31, 1, 0], [-83, 31, 1, 0], [83, 31, -1, 0], [83, -31, -1, 0],
];
export const ZPLANKS = 6;
export const ZBAR = 1.4; // la barricade est posée à 1,4 m devant la porte
// Caisse mystère des zombies (au pied du Roi, à la place de celle du Gros Caillou)
export const ZBOX = { x: 0, z: 6.5, cost: 950 };

// Tous les obstacles pleins, en boîtes alignées sur les axes (repère local)
export function arenaBoxes() {
  const { CL, CH, CW, GROUND } = ARENA;
  const out = [];
  const add = (x0, x1, z0, z1, y0, y1) => out.push({ x0, x1, z0, z1, y0, y1 });
  for (const [x, z, q, lv] of CANS) {
    const hx = (q ? CW : CL) / 2, hz = (q ? CL : CW) / 2;
    add(x - hx, x + hx, z - hz, z + hz, GROUND + lv * CH, GROUND + (lv + 1) * CH);
    out[out.length - 1].metal = true; // tôle : étincelles sous les balles
  }
  for (const [x, z, s] of CRATES) add(x - s / 2, x + s / 2, z - s / 2, z + s / 2, 0, GROUND + s);
  for (const [x, z, q, n] of JERSEYS) {
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 2.46;
      const jx = x + (q ? o : 0), jz = z + (q ? 0 : o);
      const hx = q ? 1.2 : 0.3, hz = q ? 0.3 : 1.2;
      add(jx - hx, jx + hx, jz - hz, jz + hz, 0, 0.89);
    }
  }
  for (const [x, z, q] of HAZARDS) {
    const hx = q ? 0.9 : 0.35, hz = q ? 0.35 : 0.9;
    add(x - hx, x + hx, z - hz, z + hz, 0, 1.15);
  }
  for (const [x, z] of BARRELS) add(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 0, 0.95);
  FUTS.forEach(([x, z], i) => {
    add(x - FUT.r, x + FUT.r, z - FUT.r, z + FUT.r, 0, FUT.h);
    out[out.length - 1].metal = true;
    out[out.length - 1].fut = i; // (une balle dessus le fait sauter)
  });
  for (const [x, z] of FORKLIFTS) add(x - 1.1, x + 1.1, z - 1.1, z + 1.1, 0, 2.3);
  for (const [x, z] of MASTS) add(x - 0.55, x + 0.55, z - 0.55, z + 0.55, 0, 13);
  for (const [x, z] of TREES) add(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 0, 3.4);
  // Passerelles (dalle mince en hauteur) et escaliers (marches pleines)
  const top = GROUND + CH;
  for (const [x0, z0, x1, z1] of WALKS) {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), h = WALK_W / 2;
    if (alongX) add(Math.min(x0, x1), Math.max(x0, x1), z0 - h, z0 + h, top - WALK_T, top);
    else add(x0 - h, x0 + h, Math.min(z0, z1), Math.max(z0, z1), top - WALK_T, top);
    out[out.length - 1].metal = true;
  }
  for (const [x, z, dx, dz] of STAIRS) {
    for (let k = 0; k < 5; k++) {
      // k = 0 : marche la plus haute, contre le conteneur
      const c = STEP_D * (k + 0.5), cx = x + dx * c, cz = z + dz * c;
      const hx = dx ? STEP_D / 2 : STEP_W / 2, hz = dx ? STEP_W / 2 : STEP_D / 2;
      add(cx - hx, cx + hx, cz - hz, cz + hz, 0, Math.min(top, STEP_H * (5 - k)));
      out[out.length - 1].metal = true;
    }
  }
  // Louis XIV : emmarchement, socle, statue
  add(-4.7, 4.7, -3.7, 3.7, 0, 0.5);
  add(-4.3, 4.3, -3.3, 3.3, 0.5, 1.0);
  add(-3.95, 3.95, -2.95, 2.95, 1.0, 4.3);
  add(-2.6, 2.6, -0.9, 0.9, 4.3, 8.6);
  // Postes de combat avancés (les deux camps)
  for (const t of [0, 1]) {
    const box = (xa, xb, za, zb, y0, y1, metal = false) => {
      const [ax, az] = fobXZ(t, xa, za), [bx, bz] = fobXZ(t, xb, zb);
      add(Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz), y0, y1);
      if (metal) out[out.length - 1].metal = true;
    };
    const F = FOB, H = F.wallH;
    box(F.x0, F.x1, F.z0, F.z0 + F.wallT, 0, H);          // mur nord
    box(F.x0, F.x1, F.z1 - F.wallT, F.z1, 0, H);          // mur sud
    box(F.x1 - F.wallT, F.x1, F.z0 + F.wallT, -F.door, 0, H); // front, de part et d'autre de l'entrée
    box(F.x1 - F.wallT, F.x1, F.door, F.z1 - F.wallT, 0, H);
    box(F.rack.x - 0.4, F.rack.x + 0.15, F.rack.z0, F.rack.z1, 0, 2.9); // mur d'armes
    box(F.table.x - 0.45, F.table.x + 0.45, F.table.z - 0.9, F.table.z + 0.9, 0, 0.82);
    box(F.bench.x - 0.45, F.bench.x + 0.45, F.bench.z - 0.9, F.bench.z + 0.9, 0, 0.82);
    // tour de guet : 4 pieds, plancher, garde-corps (ouvert côté échelle), toit
    const T = F.tower, h = T.s / 2;
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      box(T.x + sx * h - 0.16, T.x + sx * h + 0.16, T.z + sz * h - 0.16, T.z + sz * h + 0.16, 0, T.roof, true);
    }
    box(T.x - h, T.x + h, T.z - h, T.z + h, T.h - 0.25, T.h, true);
    box(T.x - h, T.x + h, T.z - h, T.z - h + 0.35, T.h, T.h + 1.05);
    box(T.x - h, T.x + h, T.z + h - 0.35, T.z + h, T.h, T.h + 1.05);
    box(T.x - h, T.x - h + 0.35, T.z - h, T.z + h, T.h, T.h + 1.05);
    box(T.x + h - 0.35, T.x + h, T.z - h, F.ladder.z - 0.6, T.h, T.h + 1.05);
    box(T.x + h - 0.35, T.x + h, F.ladder.z + 0.6, T.z + h, T.h, T.h + 1.05);
    box(T.x - h - 0.3, T.x + h + 0.3, T.z - h - 0.3, T.z + h + 0.3, T.roof, T.roof + 0.15, true);
    // nid du mortier : sacs de sable en fer à cheval, ouvert vers la place
    const M = F.mortar;
    box(M.x - M.r - 0.4, M.x + M.r * 0.4, M.z - M.r - 0.4, M.z - M.r + 0.2, 0, 0.75);
    box(M.x - M.r - 0.4, M.x + M.r * 0.4, M.z + M.r - 0.2, M.z + M.r + 0.4, 0, 0.75);
    box(M.x - M.r - 0.4, M.x - M.r + 0.2, M.z - M.r + 0.2, M.z + M.r - 0.2, 0, 0.75);
    box(M.x - 0.3, M.x + 0.3, M.z - 0.3, M.z + 0.3, 0, 0.9, true); // le tube et sa plaque
  }
  // Console de match
  add(CONSOLE.x - 0.45, CONSOLE.x + 0.45, CONSOLE.z - 0.3, CONSOLE.z + 0.3, 0, 1.5);
  return out;
}

// ZOMBIES — ÉCONOMIE. Armes au mur (panneau adossé à un obstacle, l'arme à
// vie jusqu'à la mort ; la racheter = munitions pleines à moitié prix) et
// POTS (atouts, perdus quand on tombe). Positions relevées à 0,6-1,6 m d'un
// obstacle, à l'écart des portes, des fûts et des rosettes ; symétriques par
// demi-tour comme le reste du dépôt.
export const ZWALL = [
  [-18, -11, 'mp5', 500], [18, 11, 'mp5', 500],
  [-36, 15, 'm16', 900], [36, -15, 'm16', 900],
  [-39, -17, 'pompe', 1200], [39, 17, 'pompe', 1200],
  [-1, 26, 'kar98ks', 1500], [1, -26, 'kar98ks', 1500],
];
// k : clé ; nom, emoji, couleur du néon, effet affiché
export const ZPOTS = [
  { k: 'brouilly', x: -23, z: 8, cost: 2500, nom: 'Pot de Brouilly', emoji: '🍷', color: 0xd0203a, fx: 'encaisse deux fois plus de coups' },
  { k: 'beaujo', x: 23, z: -8, cost: 3000, nom: 'Pot de Beaujolais', emoji: '🍇', color: 0x8a3cff, fx: 'recharge 40 % plus vite' },
  { k: 'macon', x: -48, z: -5, cost: 2000, nom: 'Pot de Mâcon', emoji: '🥂', color: 0xffc23a, fx: 'tire 30 % plus vite' },
  { k: 'stjo', x: 48, z: 5, cost: 1500, nom: 'Pot de Saint-Joseph', emoji: '🍾', color: 0x2fd0ff, fx: 'relève deux fois plus vite — seul, il te relève une fois' },
];
export const ZPERK_BIT = { brouilly: 1, beaujo: 2, macon: 4, stjo: 8 };
// À TERRE : un vivant à zéro tombe (25 s pour être relevé par un coéquipier,
// 3,5 s à moins de 1,9 m) ; seul avec un Saint-Joseph, il se relève en 6 s
export const ZDOWN = { bleed: 25000, revive: 3500, reach: 1.9, self: 6000, reach2: 2.4 };
// LE FOUR DE LA MÈRE BRAZIER : l'arme en main passe au four, elle ressort
// « gratinée » (dégâts ×2 contre les zombies, chargeur ×1,5) jusqu'à la mort
export const ZFOUR = { x: -6, z: -4, cost: 5000 };
// SOIRÉE DU JOUR (une par jour UTC, la même pour tous) : variante des règles
export const ZMODS = [
  { k: 'classique', nom: 'Soirée classique', emoji: '🌙', fx: 'les règles de la maison' },
  { k: 'brouillard', nom: 'Brouillard de Saône', emoji: '🌫️', fx: 'on n’y voit pas à dix mètres — points ×1,25' },
  { k: 'beaujolais', nom: 'Nuit du Beaujolais nouveau', emoji: '🍷', fx: 'des kamikazes dès la vague 2, et trois fois plus' },
  { k: 'traboules', nom: 'Soirée traboules', emoji: '🚪', fx: 'ils sortent deux fois plus vite, mais plus fragiles' },
  { k: 'gnafron', nom: 'Jour du Gnafron', emoji: '👑', fx: 'un boss toutes les 3 vagues' },
  { k: 'quenelles', nom: 'Quenelles à volonté', emoji: '🥖', fx: 'deux fois plus de bonus au sol' },
];
export const zmodOf = (now) => ZMODS[Math.floor(now / 86400000) % ZMODS.length];
// QUÊTE CACHÉE « LE RÉVEIL DU ROI » (mode zombies) : trois petits Guignols
// planqués sur les plus hautes piles de conteneurs — une balle chacun — puis
// tenir 30 s au pied de Louis XIV pendant que la horde se jette sur vous.
// Récompense : l'épée du Roi (gratinée) pour tous, 2 000 pts, un succès.
export const ZEGG = {
  gones: [[-62, 7.82, -7], [51.3, 5.23, -11], [14, 5.23, 9]], // [x, y du dessus, z]
  king: { x: 0, z: 0, r: 7.5 }, // tout autour du socle (9,4 × 7,4 m), au sol ou sur ses marches
  hold: 30000,  // durée de veille au pied de la statue (cumulée, à plusieurs ça va plus vite)
  guards: 10,   // zombies de plus lâchés au début du rituel
  reward: 2000,
};
