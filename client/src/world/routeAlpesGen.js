// ROUTE DES ALPES — monde généré (18/12/2026, demande de Polo : « une route
// stylisée qui serpente un peu entre les petits monts qui commencent avant
// Chamonix », une course chronométrée « pas trop longue », le Mont Blanc au
// bout). Module PUR (ni three.js ni DOM) : il fabrique les données d'un monde
// de montagne au format de tools/fetch-ville.mjs, déjà décodées, que
// world/montagne.js bâtit comme Chamonix (relief en carreaux, sol peint,
// chalets à colliders, épicéas, lac, étiquettes des sommets), plus le tracé
// de la course (`data.course`) pour world/routeAlpes.js.
//   - RELIEF : grille de 20 m sur 7 km (le monde praticable) et grille de
//     150 m sur 54 km (l'horizon). Vallée qui monte de 790 m (départ) à
//     1 035 m (arrivée), « petits monts » de part et d'autre (ridges
//     fractals, plus hauts vers l'est), massifs des Préalpes au loin et le
//     MASSIF DU MONT BLANC dans l'axe de la vallée, à ~14 km de l'arrivée :
//     sommets aux altitudes réelles (Mont Blanc 4 807 m en dôme, aiguilles en
//     pointes), arêtes entre eux. Positions stylisées, pas cartographiques.
//   - ROUTE : points de contrôle dessinés à la main (courbes rapides, S
//     serrés dans la montée, bord de lac), courbe de Catmull-Rom échantillonnée
//     tous les 2 m, profil en long lissé (≤ ~12 %). Le relief est ARASÉ sur
//     ±17 m autour de l'axe (au moins la diagonale d'une maille : la route ne
//     passe jamais sous le sol interpolé), puis raccordé au relief naturel par
//     un talus de pente ≤ 0,6.
//   - LAC au bord de la route, HAMEAUX de chalets le long du tracé et VILLAGE
//     d'arrivée, forêts, vaches dans les prés.
// Déterministe : graine fixe, même monde chez tous (les joueurs s'y voient).

export const ROUTE_HALF = 3500; // demi-côté du monde praticable (m)
const RES = 20, N = (2 * ROUTE_HALF) / RES + 1;
const FAR_HALF = 27000, FAR_RES = 150, FN = (2 * FAR_HALF) / FAR_RES + 1;
export const ROAD_W = 7; // largeur de chaussée (m)
const FLAT = 17; // demi-largeur arasée autour de l'axe

// ------------------------------------------------------------ hasard / bruit
function makeRand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const h2 = (i, j, s) => {
  let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(s | 0, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function vnoise(x, z, s) {
  const i = Math.floor(x), j = Math.floor(z);
  let u = x - i, v = z - j;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = h2(i, j, s), b = h2(i + 1, j, s), c = h2(i, j + 1, s), d = h2(i + 1, j + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z, s, oct = 4) {
  let v = 0, a = 0.5, f = 1, t = 0;
  for (let o = 0; o < oct; o++) { v += vnoise(x * f, z * f, s + o * 31) * a; t += a; a *= 0.5; f *= 2.03; }
  return v / t;
}
// crêtes : 1 − |2n − 1|, aiguisées, chaque octave pondérée par la précédente
function ridged(x, z, s, oct = 5) {
  let v = 0, a = 0.5, f = 1, w = 1, t = 0;
  for (let o = 0; o < oct; o++) {
    let n = 1 - Math.abs(vnoise(x * f, z * f, s + o * 17) * 2 - 1);
    n *= n;
    v += n * a * w; t += a;
    w = Math.min(1, n * 1.6);
    a *= 0.5; f *= 2.1;
  }
  return v / t;
}
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------ massif du Mont Blanc
// (positions stylisées autour du sommet, altitudes réelles)
const MB = [16000, 4500];
export const SOMMETS = [
  [0, 0, 4807, 'Mont Blanc', 'dome'],
  [1100, -1000, 4465, 'Mont Maudit'],
  [2300, -2100, 4248, 'Mont Blanc du Tacul'],
  [3300, -3900, 3842, 'Aiguille du Midi'],
  [-1300, -800, 4304, 'Dôme du Goûter', 'dome'],
  [-2300, -1500, 3863, 'Aiguille du Goûter'],
  [-3500, -200, 4052, 'Aiguille de Bionnassay'],
  [5600, 700, 4013, 'Dent du Géant'],
  [8000, 1500, 4208, 'Grandes Jorasses'],
  [8600, -3600, 4122, 'Aiguille Verte'],
  [9700, -2700, 4000, 'Les Droites'],
  [-900, -8200, 2525, 'Le Brévent', 'dome'],
  [3800, -8800, 2965, 'Aiguille du Belvédère'],
].map(([dx, dz, alt, nom, f]) => ({ x: MB[0] + dx, z: MB[1] + dz, alt, nom, dome: f === 'dome' }));
// arêtes : suites de sommets reliés (col à ~280 m sous le plus bas)
const ARETES = [[6, 5, 4, 0, 1, 2, 3], [2, 7, 8], [7, 9, 10], [11, 12]];

function massif(x, z) {
  let v = -1e9;
  for (const p of SOMMETS) {
    const d = Math.hypot(x - p.x, z - p.z);
    // dôme : calotte de neige sur ~1 km puis flancs raides
    const drop = p.dome
      ? (d < 1100 ? 0.00024 * d * d : 290 + (d - 1100) * 0.53)
      : 0.95 * Math.pow(d, 0.93);
    v = Math.max(v, p.alt - drop);
  }
  for (const ch of ARETES) {
    for (let k = 0; k + 1 < ch.length; k++) {
      const a = SOMMETS[ch[k]], b = SOMMETS[ch[k + 1]];
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
      // arête qui plonge au col (milieu), flancs à ~60 %
      const top = a.alt + (b.alt - a.alt) * t - 280 * Math.sin(Math.PI * t) * (1 - Math.abs(a.alt - b.alt) / 2000);
      v = Math.max(v, top - 0.62 * Math.pow(d, 0.97));
    }
  }
  // éperons et couloirs : le massif n'est pas un cône lisse
  // plus le massif est haut, plus il est découpé (calotte sommitale épargnée)
  const k = 160 + 0.16 * Math.max(0, v - 1800);
  return v + k * (ridged(x / 650, z / 650, 77, 5) - 0.45) * (v > 4500 ? 0.4 : 1);
}

// axe de la vallée HORS du monde praticable : plaine de Lyon → entrée (sud-ouest) ;
// sortie (est) → pied du massif. Dans le monde, la vallée suit la route.
const AXES = [[[-40000, 1500], [-3600, 2350]], [[3400, 480], [9000, 1800], [14500, 2600]]];
function distPoly(P, x, z) {
  let best = Infinity;
  for (let k = 0; k + 1 < P.length; k++) {
    const [ax, az] = P[k], [bx, bz] = P[k + 1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}
const distAxe = (x, z) => Math.min(distPoly(AXES[0], x, z), distPoly(AXES[1], x, z));

// LA BARRE (19/12/2026, Polo : « découvrir le Mont Blanc au dernier moment ») :
// chaînon nord-sud qui ferme la vue vers l'est pendant les deux premiers tiers
// de la course ; la route le traverse par le tunnel du Châtelard, braqué sur
// le Mont Blanc : il apparaît d'un coup à la sortie.
const BARRE = [[700, 4700], [700, 900], [450, -600], [450, -2600], [700, -4700]];
function barre(x, z) {
  // versant ouest long (37°), versant est plus court ; crête dentelée
  const t = Math.max(0, 1 - distPoly(BARRE, x, z) / (1075 - 425 * Math.tanh((x - 580) / 150)));
  return t <= 0 ? 0 : 1150 * Math.pow(t, 1.15) * (0.86 + 0.14 * fbm(x / 900, z / 900, 23, 3) + 0.16 * ridged(x / 420, z / 420, 29, 3) * t);
}
// buttes que percent les tunnels de départ et d'arrivée
const BUTTES = [[-3330, 2350, 240, 520]];
const BUTTE_FIN = [3420, 330, 170, 340]; // au nord-est de la tête : hors de l'azimut du Mont Blanc
// altitude de fond : interpolation douce entre quelques repères le long du tracé
const FONDS = [[-16000, 1000, 430], [-3300, 2350, 690], [-1500, 2100, 715], [-760, 1800, 760], [-650, 200, 930], [-650, -1750, 1115],
  [1000, -1600, 1140], [1900, -600, 1090], [2900, 480, 1035], [15000, 2600, 1120]];
function fond(x, z) {
  let a = 0, w = 0;
  for (const [fx, fz, fy] of FONDS) { const k = 1 / (((x - fx) ** 2 + (z - fz) ** 2) / 1e6 + 0.15) ** 1.5; a += fy * k; w += k; }
  return a / w;
}

// relief naturel, sans la route (dRoad = distance à la chaussée À CIEL OUVERT)
function naturel(x, z, dRoad) {
  const base = fond(x, z);
  // vallée : la route dans le monde praticable, l'axe au-delà
  const dv = Math.min(dRoad, distAxe(x, z));
  const amp = (260 + 380 * sstep(-3500, 3500, x) + 900 * sstep(3000, 12000, Math.abs(x) + Math.abs(z) * 0.6)) * sstep(90, 1100, dv);
  let h = base + amp * ridged(x / 1500, z / 1500, 11) + 30 * fbm(x / 260, z / 260, 5, 3) * sstep(30, 200, dv);
  // barre et buttes : elles s'effacent près de la chaussée (vallons d'approche des tunnels)
  let m = barre(x, z);
  for (const [bx, bz, bh, br] of BUTTES) m += bh * Math.exp(-((x - bx) ** 2 + (z - bz) ** 2) / (br * br));
  h += m * sstep(60, 500, dRoad);
  // plaine vers Lyon : à l'ouest, collines basses
  h -= 260 * sstep(-6000, -16000, x) * sstep(0, 1, amp / 400);
  // COULOIR DE VUE : de la sortie du Châtelard vers le Mont Blanc, les monts
  // restent sous la ligne de visée (on doit voir le massif de la sortie du
  // tunnel jusqu'à l'arrivée), leur excès au-dessus du plan est tassé
  {
    const ax = x - 1013, az = z + 1591, al = ax * 0.926 + az * 0.376, lat = Math.abs(az * 0.926 - ax * 0.376);
    const k = sstep(-100, 500, al) * sstep(3600 + 0.3 * Math.max(0, al), 2200 + 0.2 * Math.max(0, al), lat);
    const cap = 1045 + 0.1 * Math.hypot(x - 2700, z - 450);
    if (k > 0 && h > cap) h = cap + (h - cap) * (1 - 0.92 * k);
  }
  h += BUTTE_FIN[2] * Math.exp(-((x - BUTTE_FIN[0]) ** 2 + (z - BUTTE_FIN[1]) ** 2) / (BUTTE_FIN[3] ** 2)) * sstep(60, 300, dRoad);
  return Math.max(h, massif(x, z));
}

// ------------------------------------------------------------ tracé
// points de contrôle (x = est, z = sud), du départ (ouest) à l'arrivée (est)
// (19/12/2026 : ~10 km — on part de plus loin ; gorge et lac à l'ouest, montée
// en lacets le long de la barre, tunnel du Châtelard, descente sur Chamonix)
const CTRL = [
  [-3300, 2350], [-3130, 2350], [-2960, 2350], [-2800, 2345], // tunnel du Vuache (départ)
  [-2560, 2290], [-2300, 2150], [-2020, 2040], [-1740, 2090], [-1460, 2190], [-1180, 2150], [-960, 2010],
  [-800, 1800], [-740, 1560], [-800, 1320], [-900, 1090], [-880, 850], [-760, 640], [-640, 430],
  [-640, 190], [-740, -30], [-860, -250], [-850, -500], [-740, -710], [-640, -930], [-660, -1170],
  [-740, -1400], [-700, -1650], [-560, -1900], [-360, -2060],
  [-147, -2082], [0, -2020], [506, -1806], [1013, -1591], [1160, -1529], // tunnel du Châtelard, braqué sur le Mont Blanc
  [1400, -1400], [1620, -1220], [1820, -1000], [1950, -740], [1960, -470], [1850, -230], [1820, 20],
  [1930, 240], [2150, 380], [2420, 420], [2680, 450], [2820, 478],
  [2950, 480], [3085, 480], [3220, 480], // tunnel des Chavants (vers Chamonix)
];
// tunnels : d'un point du tracé à un autre (le relief n'y est pas arasé : la route passe DESSOUS)
export const TUNNELS = [
  { nom: 'Tunnel du Vuache', a: [-3300, 2350], b: [-2960, 2350] },
  { nom: 'Tunnel du Châtelard', a: [0, -2020], b: [1013, -1591] },
  { nom: 'Tunnel des Chavants', a: [2950, 480], b: [3220, 480] },
];
export const COUVERT = 14; // épaisseur minimale de terrain au-dessus de la chaussée d'un tunnel (m)

function catmull(P, step) {
  // Catmull-Rom centripète, échantillonné finement puis rééchantillonné à `step`
  const pts = [];
  const Q = [P[0].map((v, i) => 2 * v - P[1][i]), ...P, P.at(-1).map((v, i) => 2 * v - P.at(-2)[i])];
  for (let k = 1; k + 2 < Q.length; k++) {
    const p0 = Q[k - 1], p1 = Q[k], p2 = Q[k + 1], p3 = Q[k + 2];
    const d = (a, b) => Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5) || 1e-4;
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    for (let u = 0; u < 40; u++) {
      const t = t1 + (t2 - t1) * (u / 40);
      const L = (a, b, ta, tb) => [0, 1].map((i) => ((tb - t) * a[i] + (t - ta) * b[i]) / (tb - ta));
      const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
      const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
      pts.push(L(B1, B2, t1, t2));
    }
  }
  pts.push(P.at(-1));
  // rééchantillonnage à pas constant
  const out = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    let [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    let seg = Math.hypot(bx - ax, bz - az);
    while (acc + seg >= step) {
      const t = (step - acc) / seg;
      ax += (bx - ax) * t; az += (bz - az) * t;
      out.push([ax, az]);
      seg = Math.hypot(bx - ax, bz - az); acc = 0;
    }
    acc += seg;
  }
  return out;
}

// index spatial des échantillons (cases de 40 m)
function sampleIndex(xs, zs) {
  const C = 40, m = new Map();
  for (let i = 0; i < xs.length; i++) {
    const k = Math.floor(xs[i] / C) * 4096 + Math.floor(zs[i] / C);
    let a = m.get(k);
    if (!a) m.set(k, (a = []));
    a.push(i);
  }
  // plus proche échantillon dans un rayon (m), -1 sinon
  return (x, z, r) => {
    let best = -1, bd = r * r;
    const i0 = Math.floor((x - r) / C), i1 = Math.floor((x + r) / C), j0 = Math.floor((z - r) / C), j1 = Math.floor((z + r) / C);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = m.get(i * 4096 + j);
      if (!a) continue;
      for (const s of a) { const d = (xs[s] - x) ** 2 + (zs[s] - z) ** 2; if (d < bd) { bd = d; best = s; } }
    }
    return best;
  };
}

// ------------------------------------------------------------ le monde
export function genRouteData() {
  const rand = makeRand(1035);
  const STEP = 2;
  const pts = catmull(CTRL, STEP);
  const n = pts.length;
  const xs = new Float32Array(n), zs = new Float32Array(n), ys = new Float32Array(n);
  for (let i = 0; i < n; i++) { xs[i] = pts[i][0]; zs[i] = pts[i][1]; }
  const L = (n - 1) * STEP;
  // tunnels en indices d'échantillons
  const idxOf = ([x, z]) => { let b = 0, bd = Infinity; for (let i = 0; i < n; i++) { const d = (xs[i] - x) ** 2 + (zs[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
  const tunnels = TUNNELS.map((t) => ({ nom: t.nom, i0: idxOf(t.a), i1: idxOf(t.b) }));
  const inTun = new Uint8Array(n), cov = new Uint8Array(n);
  // `cov` : là où le relief couvre le tube — pas sur les 30 premiers mètres
  // derrière une tête (le sol y reste arasé : la tête sort du versant en galerie)
  for (const t of tunnels) for (let i = t.i0; i <= t.i1; i++) {
    inTun[i] = 1;
    cov[i] = (t.i0 === 0 || i >= t.i0 + 15) && (t.i1 === n - 1 || i <= t.i1 - 15) ? 1 : 0;
  }
  // profil en long : 695 m (départ) → plat au lac → montée le long de la barre
  // → 1 135 m au tunnel du Châtelard → descente à 1 035 m (arrivée)
  {
    const iA = idxOf([-800, 1800]), iB = tunnels[1].i0, iC = tunnels[1].i1;
    const iLac = idxOf([-1740, 2090]);
    for (let i = 0; i < n; i++) {
      ys[i] = i <= iA ? 695 + 27 * sstep(0, iLac - 260, i) + 38 * sstep(iLac + 260, iA, i) /* plat au bord du lac */ : i <= iB ? 760 + 375 * ((i - iA) / (iB - iA)) : i <= iC ? 1135 + 8 * ((i - iB) / (iC - iB)) : 1143 - 108 * sstep(iC, n - 1 - 150, i);
    }
  }
  // lissage du profil (moyenne glissante sur ±120 m)
  {
    const t = Float32Array.from(ys), W = 60;
    for (let i = 0; i < n; i++) {
      let a = 0, c = 0;
      for (let k = Math.max(0, i - W); k <= Math.min(n - 1, i + W); k++) { a += t[k]; c++; }
      ys[i] = a / c;
    }
  }
  const near = sampleIndex(xs, zs);
  // plus proche échantillon, sans limite : index fin, sinon un sur 20 puis affiné
  const nearAny = (x, z) => {
    const s = near(x, z, 60);
    if (s >= 0) return s;
    let b = 0, bd = Infinity;
    for (let i = 0; i < n; i += 20) { const d = (xs[i] - x) ** 2 + (zs[i] - z) ** 2; if (d < bd) { bd = d; b = i; } }
    for (let i = Math.max(0, b - 12); i <= Math.min(n - 1, b + 12); i++) { const d = (xs[i] - x) ** 2 + (zs[i] - z) ** 2; if (d < bd) { bd = d; b = i; } }
    return b;
  };

  // chaussée à ciel ouvert : c'est elle qui creuse les vallées
  const oi = [];
  for (let i = 0; i < n; i++) if (!inTun[i]) oi.push(i);
  const oxs = Float32Array.from(oi, (i) => xs[i]), ozs = Float32Array.from(oi, (i) => zs[i]);
  const nearO = sampleIndex(oxs, ozs);
  const dOpen = (x, z) => {
    let k = nearO(x, z, 520);
    if (k >= 0) return Math.hypot(oxs[k] - x, ozs[k] - z);
    let bd = Infinity;
    for (k = 0; k < oxs.length; k += 20) bd = Math.min(bd, (oxs[k] - x) ** 2 + (ozs[k] - z) ** 2);
    return Math.sqrt(bd);
  };

  // lac : au sud de la route, vers le premier cinquième
  const iL = idxOf([-1740, 2090]);
  const lake = (() => {
    const tx = xs[iL + 1] - xs[iL - 1], tz = zs[iL + 1] - zs[iL - 1], l = Math.hypot(tx, tz);
    const ux = tx / l, uz = tz / l, rx = -uz, rz = ux; // côté droit (sud au départ)
    const ax = 260, az = 120;
    // centre écarté jusqu'à 28 m de rive libre entre lac et chaussée
    let off = az + 20;
    const inside = (cx, cz, k) => {
      for (let a = 0; a < 64; a++) {
        const th = (a / 64) * Math.PI * 2;
        const ex = cx + Math.cos(th) * ax * k * ux + Math.sin(th) * az * k * rx;
        const ez = cz + Math.cos(th) * ax * k * uz + Math.sin(th) * az * k * rz;
        if (near(ex, ez, 28) >= 0) return true;
      }
      return false;
    };
    while (inside(xs[iL] + rx * off, zs[iL] + rz * off, 1) && off < 600) off += 6;
    return { x: xs[iL] + rx * off, z: zs[iL] + rz * off, ux, uz, rx, rz, ax, az, level: ys[iL] - 2.2 };
  })();
  const lakeQ = (x, z) => {
    const dx = x - lake.x, dz = z - lake.z;
    const u = (dx * lake.ux + dz * lake.uz) / lake.ax, v = (dx * lake.rx + dz * lake.rz) / lake.az;
    return Math.hypot(u, v);
  };

  // ---- relief fin : naturel + route arasée + lac
  const h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -ROUTE_HALF + i * RES, z = -ROUTE_HALF + j * RES;
    const s = nearAny(x, z);
    const d = Math.hypot(x - xs[s], z - zs[s]);
    let v = naturel(x, z, cov[s] ? dOpen(x, z) : d);
    if (cov[s]) {
      // tunnel : le relief passe AU-DESSUS (au moins COUVERT m au droit du tube)
      v = Math.max(v, ys[s] + (COUVERT + 6) * (1 - sstep(40, 85, d)));
    } else {
      const yr = ys[s] - 0.05, dy = v - yr;
      // talus ≤ 0,6 près de la chaussée ; au-delà de 250 m le relief est le sien
      // (sans cette borne, la barre était rabotée jusqu'à la route la plus proche)
      const w = Math.max(25, Math.min(250, Math.abs(dy) / 0.6));
      v = yr + dy * sstep(FLAT, FLAT + w, d);
    }
    // lac : cuvette douce, rives en pente qui remontent sans fin vers le
    // relief (pas de bord net : une coupure faisait une falaise de 100 m)
    const q = lakeQ(x, z), m = Math.min(lake.ax, lake.az);
    const wq = sstep(FLAT, FLAT + 12, d); // la chaussée n'est jamais touchée
    if (q < 1) v += (lake.level - 0.4 - 5 * (1 - q * q) - v) * wq;
    else {
      const cap = lake.level + 0.14 * (q - 1) * m + 0.6 * Math.max(0, q - 1.4) * m;
      let w = Math.min(v, cap);
      // jamais sous l'eau près du lac ; plus loin, on rejoint doucement le relief
      w = Math.max(w, lake.level + 0.05 + (Math.min(v, lake.level) - lake.level - 0.05) * sstep(1.4, 2.6, q));
      v += (w - v) * wq;
    }
    h[j * N + i] = v;
  }
  // ---- horizon (la grille fine recouvre le centre)
  const hf = new Float32Array(FN * FN);
  for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) {
    const x = -FAR_HALF + i * FAR_RES, z = -FAR_HALF + j * FAR_RES;
    hf[j * FN + i] = naturel(x, z, Infinity);
  }
  const Hn = (x, z) => {
    const fx = (x + ROUTE_HALF) / RES, fz = (z + ROUTE_HALF) / RES;
    let i = Math.floor(fx), j = Math.floor(fz);
    i = Math.max(0, Math.min(N - 2, i)); j = Math.max(0, Math.min(N - 2, j));
    const u = Math.min(1, Math.max(0, fx - i)), v = Math.min(1, Math.max(0, fz - j)), k = j * N + i;
    const a = h[k], b = h[k + 1], c = h[k + N], e = h[k + N + 1];
    return u >= v ? a + (b - a) * u + (e - b) * v : a + (e - c) * u + (c - a) * v;
  };
  // hauteur de route = sol arasé sous l'axe (en tunnel : le profil en long)
  for (let i = 0; i < n; i++) if (!inTun[i]) ys[i] = Hn(xs[i], zs[i]);
  for (const t of tunnels) {
    // raccord sans marche aux deux têtes
    const a = t.i0 > 0 ? ys[t.i0 - 1] - ys[t.i0] : 0, b = t.i1 < n - 1 ? ys[t.i1 + 1] - ys[t.i1] : 0;
    for (let i = t.i0; i <= t.i1; i++) { const u = (i - t.i0) / Math.max(1, t.i1 - t.i0); ys[i] += a * (1 - u) + b * u; }
  }
  for (let i = 0; i < n; i++) if (inTun[i] && !cov[i]) { /* galerie : sol arasé, on garde le profil raccordé */ }

  // ---- route (rubans de montagne.js : points tous les 4 m)
  // (une route par tronçon à ciel ouvert : rien n'est peint au-dessus des tunnels)
  const roads = [];
  for (let i = 0; i < n;) {
    if (inTun[i]) { i++; continue; }
    let j = i;
    while (j + 1 < n && !inTun[j + 1]) j++;
    const p = [];
    for (let k = i; k <= j; k += 2) p.push(+xs[k].toFixed(2), +zs[k].toFixed(2));
    if ((j - i) % 2) p.push(+xs[j].toFixed(2), +zs[j].toFixed(2));
    if (p.length >= 4) roads.push({ p, w: ROAD_W, n: 'Route des Alpes' });
    i = j + 1;
  }

  // ---- hameaux de chalets le long du tracé
  const buildings = [], chalets = [];
  const roadDist = (x, z) => { const s = near(x, z, 60); return s < 0 ? 60 : Math.hypot(x - xs[s], z - zs[s]); };
  const HAMEAUX = [
    { s: 0.085, n: 6, span: 130, off: [16, 46], nom: 'Les Granges' },
    { s: 0.27, n: 7, span: 130, off: [16, 50], nom: 'Le Chaffard' },
    { s: 0.47, n: 6, span: 120, off: [16, 50], nom: 'La Giettaz' },
    { s: 0.8, n: 7, span: 140, off: [16, 55], nom: 'Les Praz-Hauts' },
    { s: 0.93, n: 18, span: 190, off: [15, 75], nom: 'Chamonix — les Bossons', village: true },
  ];
  for (const H0 of HAMEAUX) {
    let tries = 0, made = 0;
    while (made < H0.n && tries++ < H0.n * 40) {
      const i = Math.max(2, Math.min(n - 3, Math.round(H0.s * (n - 1) + (rand() * 2 - 1) * H0.span / STEP)));
      const tx = xs[i + 1] - xs[i - 1], tz = zs[i + 1] - zs[i - 1], l = Math.hypot(tx, tz), ux = tx / l, uz = tz / l;
      const side = rand() < 0.5 ? -1 : 1;
      const off = H0.off[0] + rand() * (H0.off[1] - H0.off[0]);
      const w = 9 + rand() * 5, dd = 8 + rand() * 4; // le long de la route × en travers
      const cx = xs[i] - uz * side * off, cz = zs[i] + ux * side * off;
      const corners = [[-w / 2, -dd / 2], [w / 2, -dd / 2], [w / 2, dd / 2], [-w / 2, dd / 2]]
        .map(([a, b]) => [cx + ux * a - uz * b, cz + uz * a + ux * b]);
      if (inTun[i] || corners.some(([x, z]) => roadDist(x, z) < 7)) continue;
      if (roadDist(cx, cz) < 10) continue;
      if (lakeQ(cx, cz) < 1.25) continue;
      if (chalets.some((c) => Math.hypot(c.x - cx, c.z - cz) < (c.r + Math.hypot(w, dd) / 2) * 0.85 + 5)) continue;
      // pente : pas de chalet sur un talus raide
      const ys0 = corners.map(([x, z]) => Hn(x, z));
      if (Math.max(...ys0) - Math.min(...ys0) > 4.5) continue;
      const p = [];
      for (const [x, z] of corners) p.push(+x.toFixed(2), +z.toFixed(2));
      buildings.push({ p, h: +(6.5 + rand() * 3.5).toFixed(1) });
      chalets.push({ x: cx, z: cz, r: Math.hypot(w, dd) / 2, yaw: Math.atan2(ux, uz) });
      made++;
    }
  }
  // église du village (clocher à bulbe) : rebâtie par routeAlpes.js
  const village = HAMEAUX.at(-1);
  let eglise = null;
  for (let tries = 0; tries < 300 && !eglise; tries++) {
    const i = Math.round((village.s - 0.02 + rand() * 0.035) * (n - 1));
    const tx = xs[i + 1] - xs[i - 1], tz = zs[i + 1] - zs[i - 1], l = Math.hypot(tx, tz), ux = tx / l, uz = tz / l;
    const side = tries % 2 ? 1 : -1, off = 34 + rand() * 20;
    const cx = xs[i] - uz * side * off, cz = zs[i] + ux * side * off;
    if (roadDist(cx, cz) < 22) continue;
    if (chalets.some((c) => Math.hypot(c.x - cx, c.z - cz) < c.r + 18)) continue;
    eglise = { x: cx, z: cz, yaw: Math.atan2(-side * uz, side * ux), y: Hn(cx, cz) }; // −z local (clocher) vers la route
  }

  // ---- sols : forêts sur les versants, bourg autour des chalets
  const land = [], foretCells = new Set();
  const FC = 90;
  for (let z = -ROUTE_HALF + FC; z < ROUTE_HALF - FC; z += FC) for (let x = -ROUTE_HALF + FC; x < ROUTE_HALF - FC; x += FC) {
    if (fbm(x / 700, z / 700, 41, 3) < 0.5) continue;
    if (roadDist(x, z) < 34 || lakeQ(x, z) < 1.3) continue;
    // pas d'arbre dans la bouche d'un tunnel (les taches débordent de ~100 m)
    if (tunnels.some((t) => [t.i0, t.i1].some((i) => i > 0 && i < n - 1 && Math.hypot(xs[i] - x, zs[i] - z) < 190))) continue;
    if (chalets.some((c) => Math.hypot(c.x - x, c.z - z) < 50)) continue;
    const y = Hn(x, z);
    if (y > 1900) continue;
    const g = Math.hypot(Hn(x + 20, z) - Hn(x - 20, z), Hn(x, z + 20) - Hn(x, z - 20)) / 40;
    if (g > 0.95) continue;
    // tache irrégulière (pas de carrés : les lisières se voient d'en haut)
    const p = [], r0 = FC * (0.62 + 0.25 * h2(x, z, 9)), cx = x + (h2(x, z, 3) - 0.5) * 30, cz = z + (h2(x, z, 4) - 0.5) * 30;
    for (let a = 0; a < 10; a++) {
      const th = (a / 10) * Math.PI * 2, r = r0 * (0.75 + 0.5 * h2(x + a, z, 13));
      p.push(+(cx + Math.cos(th) * r).toFixed(1), +(cz + Math.sin(th) * r).toFixed(1));
    }
    land.push({ k: 'forest', p });
    foretCells.add(Math.round(x / FC) * 1000 + Math.round(z / FC));
  }
  for (const c of chalets) {
    const r = c.r + 7;
    land.push({ k: 'town', p: [c.x - r, c.z - r, c.x + r, c.z - r, c.x + r, c.z + r, c.x - r, c.z + r] });
  }
  const inForet = (x, z) => foretCells.has(Math.round(x / FC) * 1000 + Math.round(z / FC));

  // ---- vaches (tarines) dans les prés près des hameaux
  const vaches = [];
  for (const H0 of HAMEAUX) {
    let tries = 0, made = 0;
    while (made < 8 && tries++ < 200) {
      const i = Math.max(2, Math.min(n - 3, Math.round(H0.s * (n - 1) + (rand() * 2 - 1) * (H0.span + 120) / STEP)));
      const side = rand() < 0.5 ? -1 : 1, off = 28 + rand() * 110;
      const tx = xs[i + 1] - xs[i - 1], tz = zs[i + 1] - zs[i - 1], l = Math.hypot(tx, tz);
      const x = xs[i] - tz / l * side * off, z = zs[i] + tx / l * side * off;
      if (roadDist(x, z) < 22 || lakeQ(x, z) < 1.15 || inForet(x, z)) continue;
      if (chalets.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 6)) continue;
      const g = Math.hypot(Hn(x + 4, z) - Hn(x - 4, z), Hn(x, z + 4) - Hn(x, z - 4)) / 8;
      if (g > 0.35) continue;
      vaches.push({ x, z, yaw: rand() * Math.PI * 2 });
      made++;
    }
  }

  // ---- lac (contour posé au niveau de l'eau)
  const water = [{ p: [] }];
  for (let a = 0; a < 72; a++) {
    const th = (a / 72) * Math.PI * 2, c = Math.cos(th) * lake.ax, sn = Math.sin(th) * lake.az;
    water[0].p.push(+(lake.x + c * lake.ux + sn * lake.rx).toFixed(2), +(lake.z + c * lake.uz + sn * lake.rz).toFixed(2));
  }

  // ---- course : départ, portes, arrivée (abscisses curvilignes)
  // (on part DANS le tunnel du Vuache : la grille y est, le chrono se lance à
  // l'arche, juste après la sortie ; l'arrivée est avant le tunnel des Chavants)
  const tun = tunnels.map((t) => ({ nom: t.nom, s0: t.i0 * STEP, s1: t.i1 * STEP }));
  const sGrille = tun[0].s1 - 90, sDepart = tun[0].s1 + 110, sArrivee = tun[2].s0 - 260;
  const NP = 5;
  const portes = [];
  for (let k = 1; k <= NP; k++) {
    let s = Math.round(sDepart + ((sArrivee - sDepart) * k) / (NP + 1));
    for (const t of tun) if (s > t.s0 - 80 && s < t.s1 + 80) s = t.s0 - 140; // pas d'arche dans un tunnel
    portes.push(s);
  }

  return {
    ville: 'route', nom: 'la Route des Alpes', bound: ROUTE_HALF,
    relief: { n: N, res: RES, half: ROUTE_HALF, h },
    far: { n: FN, res: FAR_RES, half: FAR_HALF, h: hf },
    buildings, roads, land, water,
    rivers: [], rails: [], pistes: [], aerialways: [],
    peaks: SOMMETS.map((p) => [p.x, p.z, p.alt, p.nom]),
    course: {
      xs, zs, ys, step: STEP, L, sGrille, sDepart, sArrivee, portes, tunnels: tun, lake, eglise, vaches, chalets,
      hameaux: HAMEAUX.map((h0) => ({ nom: h0.nom, s: h0.s * L, village: !!h0.village })),
    },
  };
}
