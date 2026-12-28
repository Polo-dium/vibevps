// RÈGLES DES BÊTES (PUR : ni three.js, ni réseau ; tools/test-animaux.mjs) : qui vit où, combien, comment ça se
// déplace. Les troupes sont tirées par hachage de cases de `CASE` mètres et leurs journées par tranches de Date.now() :
// les mêmes bêtes aux mêmes endroits chez tous les joueurs, sans un octet de réseau. La FUITE est locale (devant qui
// s'approche), puis chacune revient à sa place commune.
//
// milieu = { foret, pre, ville, eau, vigne, roche, neige (0..1), pente (tangente), alt (m, vraie altitude) }
export const CASE = 240, PORTEE = 340;
export const hache = (a, b, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647 - 1640531527); h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 2246822519); return ((h ^ (h >>> 14)) >>> 0) / 4294967296; };

// robes : `teinte` multiplie la couleur du modèle, `teinte2` est celle du motif (linéaires)
export const ROBES = {
  vache: [{}, { teinte: [0.8, 0.52, 0.46], teinte2: [0.7, 0.66, 0.59], motif: 'pie' }, { teinte: [0.55, 0.36, 0.33], teinte2: [0.75, 0.71, 0.64], motif: 'ventre' }], // tarine, montbéliarde, abondance
  charolaise: [{ teinte: [0.94, 0.86, 0.74] }, { teinte: [0.98, 0.93, 0.84] }],
  mouton: [{}, { teinte: [0.94, 0.9, 0.84] }, { teinte: [0.13, 0.11, 0.1] }],
  chevre: [{}, { teinte: [1.9, 2.5, 3.2] }, { teinte: [0.16, 0.2, 0.26] }, { teinte: [0.9, 0.85, 0.85], teinte2: [0.72, 0.68, 0.6], motif: 'ventre' }],
  cochon: [{}, { teinte2: [0.045, 0.035, 0.032], motif: 'pie' }, { teinte: [0.9, 0.86, 0.84] }],
  sanglier: [{}, { teinte: [0.8, 0.78, 0.76] }, { teinte: [1.3, 1.22, 1.1] }], marcassin: [{ teinte: [1.9, 1.5, 1.05], teinte2: [0.4, 0.29, 0.17], motif: 'marcassin' }],
  biche: [{}, { teinte: [0.88, 0.86, 0.86] }], cerf: [{}], chevreuil: [{}], chamois: [{}, { teinte: [1.35, 1.25, 1.12] }], bouquetin: [{}], renard: [{}], marmotte: [{}],
  chat: [{ teinte: [0.5, 0.44, 0.37], teinte2: [0.035, 0.03, 0.026], motif: 'tigre' }, { teinte: [0.86, 0.5, 0.27], teinte2: [0.34, 0.15, 0.06], motif: 'tigre' }, { teinte: [0.035, 0.033, 0.035] }, { teinte: [0.04, 0.038, 0.04], teinte2: [0.8, 0.77, 0.72], motif: 'ventre' },
    { teinte: [0.82, 0.48, 0.27], teinte2: [0.82, 0.78, 0.72], motif: 'pie' }, { teinte: [1.15, 1.0, 0.8], teinte2: [0.07, 0.045, 0.035], motif: 'masque' }, { teinte: [0.2, 0.22, 0.25] }],
  chien: [{ teinte: [1.15, 0.72, 0.36] }, { teinte: [0.04, 0.036, 0.034] }, { teinte: [0.05, 0.045, 0.04], teinte2: [0.5, 0.24, 0.08], motif: 'feu' }, { teinte: [0.05, 0.045, 0.042], teinte2: [0.8, 0.77, 0.72], motif: 'ventre' }, { teinte: [0.42, 0.2, 0.1], teinte2: [0.78, 0.74, 0.68], motif: 'pie' }],
  teckel: [{ teinte: [0.62, 0.28, 0.12] }, { teinte: [0.045, 0.04, 0.038], teinte2: [0.5, 0.22, 0.08], motif: 'feu' }],
  bouledogue: [{ teinte: [0.06, 0.055, 0.055] }, { teinte: [1.05, 0.72, 0.42] }, { teinte: [1.2, 1.15, 1.05], teinte2: [0.05, 0.045, 0.045], motif: 'pie' }],
};
// fuite : distance à laquelle elle détale (à pied, en marchant) ; pas / course en m/s ; repos, broute : part du temps ; doux : on la caresse
export const ESPECES = {
  vache: { fuite: 2.6, pas: 0.75, course: 4, broute: 0.55, repos: 0.25, tranche: 46, doux: true, vue: 340 }, charolaise: { comme: 'vache' },
  mouton: { fuite: 6, pas: 0.7, course: 5, broute: 0.7, repos: 0.12, tranche: 30, doux: true, vue: 300 },
  chevre: { fuite: 2.4, pas: 0.8, course: 5, broute: 0.55, repos: 0.15, tranche: 24, doux: true, vue: 260 },
  cochon: { fuite: 2, pas: 0.7, course: 4, broute: 0.5, repos: 0.3, tranche: 26, doux: true, vue: 220 },
  sanglier: { fuite: 24, pas: 0.9, course: 9, broute: 0.65, repos: 0.1, tranche: 24, vue: 260 },
  biche: { fuite: 38, pas: 0.9, course: 12, broute: 0.5, repos: 0.18, tranche: 34, vue: 320 }, cerf: { comme: 'biche', broute: 0.35 },
  chevreuil: { fuite: 34, pas: 0.8, course: 11, broute: 0.55, repos: 0.12, tranche: 30, vue: 260 },
  chamois: { fuite: 30, pas: 0.9, course: 9, broute: 0.45, repos: 0.25, tranche: 38, vue: 340 }, bouquetin: { fuite: 12, pas: 0.7, course: 6, broute: 0.4, repos: 0.35, tranche: 44, vue: 340 },
  renard: { fuite: 26, pas: 1.3, course: 9, broute: 0.25, repos: 0.05, assis: 0.15, tranche: 14, vue: 170 }, marmotte: { fuite: 14, pas: 0.6, course: 4, broute: 0.4, repos: 0.05, assis: 0.4, tranche: 16, vue: 130 },
  chat: { fuite: 5, pas: 0.7, course: 7, broute: 0, repos: 0.22, assis: 0.5, tranche: 34, doux: true, vue: 90, calme: true }, chien: { fuite: 0, pas: 1.2, course: 6, broute: 0.1, repos: 0.2, assis: 0.35, tranche: 22, doux: true, vue: 140 }, teckel: { comme: 'chien' }, bouledogue: { comme: 'chien' },
};
for (const k in ESPECES) if (ESPECES[k].comme) ESPECES[k] = { ...ESPECES[ESPECES[k].comme], ...ESPECES[k] };

const h2 = (h, i) => (((h * 7 + i * 0.37) % 1) > 0.5 ? 1 : 0);
const mil = (v, a, b) => v >= a && v <= b;
// une troupe : où (0 = jamais, 1 = très courant), combien, dans quel rayon, et de qui elle est faite (i = rang, h = hachage 0..1)
export const TROUPES = {
  vaches: { couche: 'pre', n: [4, 11], r: 26, ou: (m) => (m.pre > 0.5 && m.pente < 0.35 && m.alt < 2150 && m.neige < 0.12 ? 0.42 : 0), qui: (i, h, reg) => (reg === 'alpes' ? ['vache', h] : ['charolaise', h2(h, i)]) },
  moutons: { couche: 'pre', n: [8, 22], r: 17, ou: (m) => (m.pre > 0.5 && m.pente < 0.6 && m.alt < 2300 && m.neige < 0.12 ? 0.24 : 0), qui: (i, h) => ['mouton', h > 0.94 ? 2 : h > 0.5 ? 1 : 0], chien: 0.5 },
  cochons: { couche: 'pre', n: [4, 7], r: 7, parc: true, ou: (m) => (m.pre > 0.4 && m.pente < 0.13 && m.alt < 1200 && m.neige < 0.12 && m.pres_ville ? 0.55 : 0), qui: (i, h) => ['cochon', h * 3] },
  chevres: { couche: 'pre', n: [6, 14], r: 13, ou: (m) => (m.pre > 0.5 && m.pente > 0.08 && m.pente < 0.8 && m.neige < 0.12 && m.chevres ? 0.4 : 0), qui: (i, h) => ['chevre', h * 4] },
  chevreuils: { couche: 'pre', n: [1, 3], r: 12, ou: (m) => ((m.pre > 0.4 || m.vigne > 0.4) && m.pres_bois && m.alt < 1700 && m.ville < 0.1 ? 0.3 : 0), qui: () => ['chevreuil', 0] },
  sangliers: { couche: 'bois', n: [3, 7], r: 9, ou: (m) => (m.foret > 0.55 && m.alt < 1700 && m.pente < 0.8 ? 0.34 : 0), qui: (i, h) => ['sanglier', h * 3], petits: ['printemps', 'ete'] },
  biches: { couche: 'bois', n: [2, 6], r: 15, ou: (m) => (m.foret > 0.4 && m.alt < 1950 && m.pente < 0.8 ? 0.34 : 0), qui: (i, h) => (i === 0 && h > 0.45 ? ['cerf', 0] : ['biche', h * 2]) },
  renard: { couche: 'bois', n: [1, 1], r: 24, ou: (m, s, nuit) => (m.foret > 0.3 || m.pre > 0.4 ? (nuit ? 0.24 : 0.07) : 0), qui: () => ['renard', 0] },
  chamois: { couche: 'haut', n: [4, 12], r: 24, ou: (m, s) => (mil(m.alt, s === 'hiver' ? 1050 : 1350, s === 'hiver' ? 2350 : 2800) && mil(m.pente, 0.3, 1.25) && m.foret < 0.75 && m.ville < 0.03 && !m.glacier ? 0.5 : 0), qui: (i, h, r, s) => ['chamois', s === 'ete' ? 1 : 0] },
  bouquetins: { couche: 'haut', n: [3, 7], r: 16, ou: (m) => (mil(m.alt, 1750, 2950) && mil(m.pente, 0.35, 1.3) && m.foret < 0.2 && m.ville < 0.03 && !m.glacier ? 0.28 : 0), qui: () => ['bouquetin', 0] },
  marmottes: { couche: 'haut', n: [2, 5], r: 11, ou: (m, s) => ((s === 'ete' || s === 'printemps') && mil(m.alt, 1450, 2500) && m.pente < 0.7 && m.foret < 0.1 && m.neige < 0.3 && m.ville < 0.03 && !m.glacier ? 0.42 : 0), qui: () => ['marmotte', 0] },
};
const COUCHES = ['pre', 'bois', 'haut'];

/** troupes d'une case : [{ id, genre, x, z, r, betes: [{ nom, robe, ech, graine, k }] }]. milieu(x, z) → milieu ou null ; libre(x, z) */
export function troupesDe(ci, cj, { milieu, libre = () => true, saison = 'ete', nuit = false, region = 'plaine', genres = null }) {
  const out = [];
  COUCHES.forEach((couche, c) => {
    for (let e = 0; e < 7; e++) {
      const x = (ci + 0.08 + 0.84 * hache(ci, cj, 11 + c * 40 + e * 2)) * CASE, z = (cj + 0.08 + 0.84 * hache(ci, cj, 12 + c * 40 + e * 2)) * CASE, m = milieu(x, z); if (!m || m.eau > 0.05 || !libre(x, z)) continue;
      const P = Object.keys(TROUPES).filter((g) => TROUPES[g].couche === couche && (!genres || genres.includes(g))).map((g) => [g, TROUPES[g].ou(m, saison, nuit)]).filter((p) => p[1] > 0), tot = P.reduce((s, p) => s + p[1], 0);
      if (!tot) continue;
      // (le lieu convient : on ne retire pas au sort ailleurs, sinon toutes les cases seraient pleines)
      let v = hache(ci, cj, 70 + c) * Math.max(1, tot); const g = P.find((p) => (v -= p[1]) < 0)?.[0]; if (!g) return;
      const T = TROUPES[g], n = T.n[0] + Math.floor(hache(ci, cj, 80 + c) * (T.n[1] - T.n[0] + 0.999)), race = hache(ci, cj, 90 + c) * 3, betes = [];
      for (let k = 0; k < n; k++) { const h = hache(ci * 57 + k, cj, 100 + c), [nom, rb] = T.qui(k, g === 'vaches' ? race : h, region, saison); betes.push({ nom, robe: Math.floor(rb) % (ROBES[nom]?.length ?? 1), ech: 0.92 + hache(ci, cj * 57 + k, 110 + c) * 0.16, graine: hache(ci + k * 7, cj, 120 + c), k }); }
      if (T.petits?.includes(saison)) for (let k = 0; k < 4; k++) betes.push({ nom: 'sanglier', petit: true, robe: 0, ech: 0.36 + 0.05 * hache(ci, cj, 130 + k), graine: hache(ci, cj, 140 + k), k: n + k });
      if (T.chien && hache(ci, cj, 150) < T.chien) betes.push({ nom: 'chien', robe: 3, ech: 0.95, graine: hache(ci, cj, 151), k: betes.length });
      out.push({ id: `${ci},${cj},${couche}`, genre: g, x, z, r: T.r, parc: !!T.parc, betes }); return;
    }
  });
  return out;
}

/** où est la bête et ce qu'elle fait, d'après l'heure (la même pour tous) : { x, z, fait: 'debout' | 'broute' | 'couche' | 'assis', cap } */
export function emploi(t, b, ms, nuit = false) {
  const E = ESPECES[b.nom], T = E.tranche * 1000, a = Math.floor(ms / T + b.graine * 7), g = Math.floor(b.graine * 1e6), p = Math.floor(ms / 210000 + hache(g, 5)), s = Math.floor(t.x * 3) ^ Math.floor(t.z * 5);
  // la troupe glisse lentement dans son pré ; chacune y a sa place, qui change une tranche sur trois
  const da = hache(p, s, 1) * 6.283, dr = t.parc ? 0 : t.r * 0.55 * hache(p, s, 2), q = Math.floor(a / 3), ang = hache(g, q, 3) * 6.283, r = t.r * Math.sqrt(hache(g, q, 4)), h = hache(g, a, 5), couche = nuit ? Math.max(E.repos, E.repos ? 0.6 : 0) : E.repos;
  return { x: t.x + Math.cos(da) * dr + Math.cos(ang) * r, z: t.z + Math.sin(da) * dr + Math.sin(ang) * r, cap: hache(g, a, 6) * 6.283, fait: h < couche ? 'couche' : h < couche + (E.assis ?? 0) ? 'assis' : h < couche + (E.assis ?? 0) + E.broute ? 'broute' : 'debout' };
}

/** distance de fuite d'après ce qu'on fait : à couvert on approche, en courant ou en engin on fait tout détaler */
export const distanceFuite = (E, { vitesse = 0, accroupi = false, engin = false }) => (E.calme ? (vitesse > 3.2 || engin ? E.fuite : 0) : E.fuite * (engin && E.fuite > 0 ? 1.5 : accroupi ? (E.doux ? 0.12 : 0.35) : vitesse > 3.2 ? 1.5 : vitesse < 0.3 ? (E.doux ? 0.3 : 0.75) : 1));
/** un pas dans la direction voulue, en contournant : cap libre le plus proche, ou null */
export function capLibre(x, z, cap, d, libre) { for (const e of [0, 0.45, -0.45, 0.95, -0.95, 1.5, -1.5, 2.2, -2.2]) { const c = cap + e; if (libre(x - Math.sin(c) * d, z - Math.cos(c) * d)) return c; } return null; }
/** cadence des pattes (cycles par seconde) pour qu'elles ne glissent pas */
export const cadence = (v, hanche, galop) => v / (hanche * (galop > 0.5 ? 5.4 : 1.6));
