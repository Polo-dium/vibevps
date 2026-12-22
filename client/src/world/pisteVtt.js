// LA PISTE DE LA SARRA, DANS LA VRAIE VILLE (22/12/2026, demande de Polo : « au
// lieu d'un mini-jeu, un jeu intégré à la ville, où on voit la ville depuis la
// descente et où les autres nous voient »). Avant : un décor à part, fermé, où
// le vélo suivait un rail. Ici la piste est TERRASSÉE dans le relief de l'IGN :
// elle part de l'esplanade de la Sarra et descend le versant nord (l'ancienne
// piste de ski de Lyon) jusqu'au pied des sentiers. Module PUR : tracé, profil
// en long, virages relevés, bosses ; `sol(x, z, h)` devient la hauteur du sol
// pour tout le monde (marche, vélo, arbres, ombres). Tests : tools/test-vtt.mjs.

const TRACE = [[-1303, -622], [-1300, -634], [-1288, -645], [-1266, -650], [-1240, -655], [-1224, -661], [-1218, -672], [-1229, -682],
  [-1252, -686], [-1273, -691], [-1284, -702], [-1275, -714], [-1251, -717], [-1225, -716], [-1206, -719], [-1195, -730], [-1204, -742],
  [-1225, -746], [-1241, -756], [-1243, -769], [-1230, -779], [-1209, -781], [-1190, -782], [-1179, -792], [-1180, -806], [-1172, -818]];
export const DEMI = 2.3; // demi-largeur roulante
const PLAT = DEMI + 0.9, TALUS = 5.5, PAS = 0.5, CELL = 6;
export const PORTEE = PLAT + TALUS;

const lisse = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

// Courbe de Catmull-Rom échantillonnée tous les ~PAS mètres
export function echantillonner(pts, pas = PAS) {
  const fin = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < 40; k++) {
      const t = k / 40, t2 = t * t, t3 = t2 * t;
      fin.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)));
    }
  }
  fin.push(pts.at(-1).slice());
  const out = [fin[0]];
  let reste = pas;
  for (let i = 0; i + 1 < fin.length; i++) {
    const [ax, az] = fin[i], [bx, bz] = fin[i + 1], L = Math.hypot(bx - ax, bz - az);
    let q = reste;
    for (; q <= L; q += pas) out.push([ax + ((bx - ax) * q) / L, az + ((bz - az) * q) / L]);
    reste = q - L;
  }
  return out;
}

// BOSSES : [fraction du tracé, hauteur, longueur de l'appel, plateau, réception]
const BOSSES = [[0.13, 1.1, 4.2, 3, 7], [0.315, 1.35, 4.5, 4, 8], [0.475, 1.6, 4.8, 5, 9], [0.52, 0.7, 2.6, 0.4, 3.4], [0.655, 1.2, 4.2, 3.5, 7], [0.81, 1.7, 5, 5.5, 10]];

export function planPiste(H) {
  const p = echantillonner(TRACE), n = p.length;
  const tx = new Float32Array(n), tz = new Float32Array(n), k = new Float32Array(n), y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    tx[i] = (b[0] - a[0]) / l; tz[i] = (b[1] - a[1]) / l;
  }
  // courbure signée (> 0 : à droite), sur ±2,5 m
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 5), b = Math.min(n - 1, i + 5);
    k[i] = Math.atan2(tx[a] * tz[b] - tz[a] * tx[b], tx[a] * tx[b] + tz[a] * tz[b]) / ((b - a) * PAS || 1);
  }
  // profil en long : relief lissé sur ±9 m, puis JAMAIS de remontée de plus de 3 %
  const brut = p.map(([x, z]) => H(x, z));
  for (let i = 0; i < n; i++) {
    const w = Math.min(18, i, n - 1 - i);
    let s = 0;
    for (let q = -w; q <= w; q++) s += brut[i + q];
    y[i] = s / (2 * w + 1);
  }
  for (let i = 1; i < n; i++) y[i] = Math.min(y[i], y[i - 1] + 0.03 * PAS);
  const L = (n - 1) * PAS;
  const bosses = BOSSES.map(([f, h, a, pl, r]) => ({ s: f * L, h, a, pl, r }));
  const bosse = (s) => {
    let v = 0;
    for (const b of bosses) {
      const d = s - b.s; // 0 = lèvre
      if (d > -b.a && d <= 0) { const t = (d + b.a) / b.a; v = Math.max(v, b.h * t * t * (1.6 - 0.6 * t)); }
      else if (d > 0 && d <= b.pl) v = Math.max(v, b.h);
      else if (d > b.pl && d < b.pl + b.r) v = Math.max(v, b.h * (1 - lisse((d - b.pl) / b.r)));
    }
    return v;
  };
  // point d'axe le plus proche : index par cases
  const grille = new Map(), cle = (i, j) => i * 100003 + j;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  p.forEach(([x, z], i) => {
    const q = cle(Math.floor(x / CELL), Math.floor(z / CELL));
    if (!grille.has(q)) grille.set(q, []);
    grille.get(q).push(i);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  });
  const M = PORTEE + 2, rect = { x0: x0 - M, x1: x1 + M, z0: z0 - M, z1: z1 + M };
  // → { d: écart latéral signé (> 0 à droite), s: abscisse, i, k } ou null
  function proche(x, z) {
    if (x < rect.x0 || x > rect.x1 || z < rect.z0 || z > rect.z1) return null;
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    let best = -1, bd = M * M;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const i of grille.get(cle(ci + a, cj + b)) ?? []) {
      const d = (p[i][0] - x) ** 2 + (p[i][1] - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) return null;
    const ex = x - p[best][0], ez = z - p[best][1];
    const av = Math.max(-PAS, Math.min(PAS, ex * tx[best] + ez * tz[best]));
    const bout = (best === 0 && ex * tx[0] + ez * tz[0] < -0.3) || (best === n - 1 && ex * tx[best] + ez * tz[best] > 0.3);
    return { d: -ex * tz[best] + ez * tx[best], r: Math.sqrt(bd), s: best * PAS + av, i: best, k: k[best], bout };
  }
  const profil = (s) => { const f = Math.max(0, Math.min(n - 1.001, s / PAS)), i = f | 0; return y[i] + (y[i + 1] - y[i]) * (f - i); };
  // hauteur de la piste au point { s, d } : virage relevé vers l'extérieur + bosse
  function dessus(q) {
    const ext = -Math.sign(q.k) * q.d; // > 0 : extérieur du virage
    const f = lisse((Math.abs(q.k) - 0.025) / 0.06);
    const releve = f * 0.95 * lisse((ext - 0.2) / (DEMI + 0.1)) * (ext > DEMI + 0.5 ? 1 - lisse((ext - DEMI - 0.5) / 1.6) : 1);
    return profil(q.s) + releve + bosse(q.s) * (1 - lisse((Math.abs(q.d) - DEMI + 0.2) / 1.1));
  }
  function sol(x, z, h) {
    const q = proche(x, z);
    if (!q || q.r > PORTEE) return h;
    const w = q.r <= PLAT ? 1 : 1 - lisse((q.r - PLAT) / TALUS);
    return h + (dessus(q) - h) * w;
  }
  const sur = (x, z, marge = 0) => { const q = proche(x, z); return !!q && q.r < DEMI + marge; };
  const point = (s, lat = 0) => {
    const f = Math.max(0, Math.min(n - 1.001, s / PAS)), i = f | 0, t = f - i;
    return [p[i][0] + (p[i + 1][0] - p[i][0]) * t - tz[i] * lat, p[i][1] + (p[i + 1][1] - p[i][1]) * t + tx[i] * lat];
  };
  const cap = (s) => { const i = Math.max(0, Math.min(n - 1, Math.round(s / PAS))); return Math.atan2(-tx[i], -tz[i]); };
  return { L, n, PAS, p, tx, tz, k, y, bosses, bosse, rect, proche, sol, sur, point, cap, profil, axe: p };
}
