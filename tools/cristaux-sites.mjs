// LES FOURS À CRISTAUX DE CHAMONIX : cherche sur le vrai relief où un four peut
// s'ouvrir, et écrit shared/cristaux-sites.js (lu par le client ET le serveur, qui
// n'a pas le relief). À relancer si chamonix.json change :
//   node tools/cristaux-sites.mjs client/public/villes/chamonix.json
// Un bon endroit : haut (≥ 1 900 m), raide mais où l'on tient debout (28 à 42°),
// ni forêt, ni piste, ni bâti, plus bas qu'un point où l'on monte sans marcher
// (gare haute, sommet de départ) — on le trouve en descendant. Jamais près du
// sommet du Mont Blanc (« il doit rester pur », Polo) ni sur l'aiguille du Midi.
import fs from 'node:fs';

const data = JSON.parse(fs.readFileSync(process.argv[2] ?? 'client/public/villes/chamonix.json', 'utf8'));
const G = data.relief, u8 = Buffer.from(G.data, 'base64');
const h = new Float32Array(G.n * G.n);
for (let i = 0; i < h.length; i++) h[i] = u8.readUInt16LE(i * 2) / G.scale + G.base;
const H = (x, z) => {
  const fx = (x + G.half) / G.res, fz = (z + G.half) / G.res;
  const i = Math.min(G.n - 2, Math.max(0, Math.floor(fx))), j = Math.min(G.n - 2, Math.max(0, Math.floor(fz))), u = fx - i, v = fz - j, k = j * G.n + i;
  const a = h[k], b = h[k + 1], c = h[k + G.n], d = h[k + G.n + 1];
  return u >= v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v;
};
const alea = (a, b) => { let s = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; s = Math.imul(s ^ (s >>> 13), 1274126177); return ((s ^ (s >>> 16)) >>> 0) / 4294967296; };
const dedans = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const land = data.land.map((l) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < l.p.length; i += 2) { a = Math.min(a, l.p[i]); b = Math.max(b, l.p[i]); c = Math.min(c, l.p[i + 1]); d = Math.max(d, l.p[i + 1]); } return { ...l, a, b, c, d }; });
const sol = (x, z) => { const s = new Set(); for (const l of land) if (x > l.a && x < l.b && z > l.c && z < l.d && dedans(l.p, x, z) && !(l.holes ?? []).some((t) => dedans(t, x, z))) s.add(l.k); return s; };
const distLigne = (L, x, z) => { let m = 1e9; for (let i = 0; i + 3 < L.length; i += 2) { const dx = L[i + 2] - L[i], dz = L[i + 3] - L[i + 1], t = Math.max(0, Math.min(1, ((x - L[i]) * dx + (z - L[i + 1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(L[i] + dx * t - x, L[i + 1] + dz * t - z)); } return m; };

// d'où l'on part : gares hautes et cols connus (nom, x, z, combien de fours)
const pic = (n) => { const p = data.peaks.find((q) => String(q[3]).startsWith(n)); if (!p) throw new Error('sommet introuvable : ' + n); return [p[0], p[1]]; };
const DEPARTS = [
  ['Brévent', [-2437, -1071], 16], ['Planpraz', [-1301, -1350], 8], ['Flégère', [1366, -4071], 10], ['Index', [266, -4976], 14],
  ['Grands Montets', [5858, -2705], 22], ['Aiguille du Midi', pic('Aiguille du Midi'), 26], ['Plan de l’Aiguille', [1198, 2471], 16],
  ['Pointe Helbronner', [4820, 8634], 18], ['Le Tour', [7834, -10764], 8], ['Mer de Glace', pic('Aiguille du Tacul'), 16],
  ['Aiguille Verte', pic('Aiguille Verte'), 14], ['Mont Blanc du Tacul', pic('Mont Blanc du Tacul'), 12],
];
const MB = pic('Mont Blanc'), MIDI = pic('Aiguille du Midi');
const sommets = data.peaks.filter((p) => p[3] && p[2] >= 2100).map(([x, z, a, n]) => ({ x, z, a, n: String(n).split(' / ')[0] }));
const VERSANTS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
const libre = (x, z) => {
  if (Math.hypot(x - MB[0], z - MB[1]) < 700 || Math.hypot(x - MIDI[0], z - MIDI[1]) < 260) return false;
  for (const l of data.aerialways) if (distLigne(l.p, x, z) < 45) return false;
  for (const l of data.pistes) if (distLigne(l.p, x, z) < 40) return false;
  for (const l of data.roads) if (Math.abs(l.p[0] - x) < 4000 && distLigne(l.p, x, z) < 14) return false;
  for (const b of data.buildings) if (Math.hypot(b.p[0] - x, b.p[1] - z) < 60) return false;
  return true;
};
const pris = [];
for (const [nom, [sx, sz], quota] of DEPARTS) {
  const y0 = H(sx, sz), cand = [];
  for (let i = -130; i <= 130; i++) for (let j = -130; j <= 130; j++) {
    const x = Math.round(sx + i * 20 + (alea(i * 7 + quota, j) - 0.5) * 16), z = Math.round(sz + j * 20 + (alea(j * 5, i + quota) - 0.5) * 16);
    const d = Math.hypot(x - sx, z - sz);
    if (d < 170 || d > 2600 || Math.abs(x) > 10900 || Math.abs(z) > 10900) continue;
    const y = H(x, z), drop = y0 - y;
    if (y < 1900 || drop < 40 || drop > 1500 || drop < d * 0.12) continue; // (on y descend)
    const gx = (H(x + 6, z) - H(x - 6, z)) / 12, gz = (H(x, z + 6) - H(x, z - 6)) / 12, pente = Math.hypot(gx, gz);
    if (pente < 0.53 || pente > 0.9) continue;
    // la pente doit tenir autour : ni ravin devant, ni mur derrière
    const ux = -gx / pente, uz = -gz / pente; // vers l'aval
    const av = (y - H(x + ux * 14, z + uz * 14)) / 14, am = (H(x - ux * 14, z - uz * 14) - y) / 14;
    if (av < 0.3 || av > 1.05 || am < 0.35 || am > 1.7) continue;
    cand.push({ x, z, y, ux, uz, d, v: alea(x, z) - d / 6000 + Math.min(0.3, am - pente) });
  }
  cand.sort((a, b) => b.v - a.v);
  let n = 0;
  for (const c of cand) {
    if (n >= quota) break;
    if (pris.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 170)) continue;
    const s = sol(c.x, c.z);
    if (s.has('forest') || s.has('town') || s.has('meadow') || s.has('scrub')) continue;
    if (!libre(c.x, c.z)) continue;
    n++;
    const S = sommets.reduce((a, b) => (Math.hypot(a.x - c.x, a.z - c.z) < Math.hypot(b.x - c.x, b.z - c.z) ? a : b));
    // cap de la bouche du four : vers l'aval ; versant = là où il regarde (z > 0 = sud)
    const cap = Math.atan2(c.ux, c.uz), az = ((Math.atan2(c.ux, -c.uz) * 180) / Math.PI + 360) % 360;
    // rive droite de l'Arve (Aiguilles Rouges) : gneiss, du cristal clair seulement
    const rouges = ['Brévent', 'Planpraz', 'Flégère', 'Index'].includes(nom);
    pris.push({ x: c.x, z: c.z, y: Math.round(c.y), cap: +cap.toFixed(2), pres: S.n, versant: VERSANTS[Math.round(az / 45) % 8], de: nom, glace: s.has('glacier') ? 1 : 0, rouges });
  }
  console.error(`${nom} : ${n}/${quota} (${cand.length} candidats)`);
}
const L = pris.map((p) => `  [${p.x}, ${p.z}, ${p.y}, ${p.cap}, ${JSON.stringify(p.pres)}, '${p.versant}', ${JSON.stringify(p.de)}, ${p.rouges ? 0 : 1}],`);
fs.writeFileSync(new URL('../shared/cristaux-sites.js', import.meta.url), `// GÉNÉRÉ par tools/cristaux-sites.mjs d'après le relief de Chamonix : ne pas éditer.
// L'ORDRE EST UN CODE (base du serveur) : si l'on régénère, les trouvailles déjà
// notées gardent leur lieu en toutes lettres (server/src/cristaux.js).
// [x, z, altitude, cap de la bouche, sommet le plus proche, versant, départ conseillé, granite 1 / gneiss 0]
export const SITES = [
${L.join('\n')}
];
`);
console.error(pris.length, 'emplacements ; altitudes', Math.min(...pris.map((p) => p.y)), '→', Math.max(...pris.map((p) => p.y)));
const t = {}; for (const p of pris) { const k = p.rouges ? 'gneiss' : p.y < 2700 ? '<2700' : p.y < 3000 ? '<3000' : p.y < 3300 ? '<3300' : '≥3300'; t[k] = (t[k] ?? 0) + 1; } console.error(t);
