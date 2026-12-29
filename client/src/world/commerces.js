// LES VRAIS COMMERCES (28/12/2026, demande de Polo : « des magasins qui correspondent ») — PUR (tools/test-commerces.mjs).
// public/commerces-v1.json (tools/fetch-commerces.mjs, OpenStreetMap) donne le TYPE et la position de ~8 000 commerces,
// jamais leur nom. Chacun est accroché à la façade sur rue la plus proche, rangé dans un MODULE de devanture ;
// buildOsmBuildings (cityReal.js) lit `murDe(x1, z1, x2, z2)` à la place de l'ancien tirage au hasard.
// RANGS = cases de l'atlas des vitrines (vitrines.js) et des enseignes (enseignes.js) : ajouter en fin.
export const RANGS = ['pain', 'boites', 'presse', 'livres', 'salle', 'fleurs', 'cafe', 'mode', 'homme', 'chaussures', 'bijoux', 'optique',
  'coiffeur', 'parfum', 'deco', 'galerie', 'chocolat', 'cave', 'epicerie', 'banque', 'hotel', 'musique', 'disques', 'couteaux',
  'wagdo', 'pouce', 'trattoria', 'monde', 'jouets', 'sport', 'agence', 'bar'];

const T = {
  pain: 'bakery', boites: 'pharmacy|herbalist|medical_supply|hearing_aids|chemist', presse: 'tobacco|newsagent|kiosk|e-cigarette|lottery|stationery|copyshop',
  livres: 'books|library|anime|comics', fleurs: 'florist|garden_centre', cafe: 'cafe|coffee|tea|ice_cream',
  mode: 'clothes|boutique|fashion|wigs|second_hand|charity|fabric|sewing|department_store|mall', homme: 'tailor|weapons',
  chaussures: 'shoes|shoe_repair|shoemaker|leather|bag|leather_goods', bijoux: 'jewelry|watches|gold_buyer|fashion_accessories|jeweller|watchmaker',
  optique: 'optician|photo|photographer|camera|photographic_laboratory', coiffeur: 'hairdresser|hairdresser_supply|barber|tattoo|piercing',
  parfum: 'cosmetics|perfumery|beauty|massage|erotic|nail_salon|spa', deco: 'interior_decoration|furniture|houseware|household_linen|bed|kitchen|carpet|curtain|tiles|flooring|doityourself|hardware|bathroom_furnishing|pottery|gift|lighting|appliance|paint|variety_store|candles',
  galerie: 'art|antiques|gallery|museum|collector|frame|auction_house|religion|handicraft', chocolat: 'chocolate|confectionery|pastry',
  cave: 'wine|alcohol|beverages|winery|brewery', epicerie: 'convenience|supermarket|deli|greengrocer|cheese|butcher|seafood|frozen_food|farm|spices|health_food|food|caterer|nuts|dairy|pasta|grocery|organic',
  banque: 'bank|bureau_de_change|money_lender|post_office', hotel: 'hotel|hostel', musique: 'musical_instrument|luthier|music_school|piano_tuner',
  disques: 'music|video_games|electronics|mobile_phone|computer|hifi|electronics_repair|video|games|internet_cafe', couteaux: 'knives',
  jouets: 'toys|baby_goods|model|party|pet', sport: 'sports|outdoor|bicycle|motorcycle|fishing|scuba_diving|ski', bar: 'bar|pub|nightclub|casino',
};
const TABLE = new Map(Object.entries(T).flatMap(([k, v]) => v.split('|').map((s) => [s, k])));
/** type relevé (« shop=clothes:men ») → sorte de devanture */
export function sorteDe(t) {
  if (t === 'wagdo') return 'wagdo';
  const [cle, reste] = t.split('='), [v, c = ''] = (reste ?? '').split(':');
  if (v === 'clothes') return /^(men|suits)$/.test(c) ? 'homme' : /^(children|babies)$/.test(c) ? 'jouets' : c === 'sports' || c === 'outdoor' ? 'sport' : 'mode';
  if (v === 'restaurant') return /pizza|italian|pasta/.test(c) ? 'trattoria' : !c || /french|regional|bistro|lyonnais|seafood|crepe|steak|fish|international|european|savoy|local/.test(c) ? 'salle' : /burger|sandwich|kebab|chicken|tacos/.test(c) ? 'pouce' : 'monde';
  if (v === 'fast_food') return /pizza|italian/.test(c) ? 'trattoria' : /asian|chinese|japanese|sushi|indian|thai|vietnamese/.test(c) ? 'monde' : 'pouce';
  if (cle === 'craft' && !TABLE.has(v)) return null; // (plombier, électricien : un atelier, pas une vitrine)
  return TABLE.get(v) ?? 'agence';
}

export const MODULE = 6.4, MODULE_MIN = 3.6; // largeur d'une devanture (m)
const cle = (x1, z1, x2, z2) => (x1 < x2 || (x1 === x2 && z1 < z2) ? `${x1},${z1},${x2},${z2}` : `${x2},${z2},${x1},${z1}`);
const dedans = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const b = p[i + 1], e = p[j + 1]; if ((b > z) !== (e > z) && x < ((p[j] - p[i]) * (z - b)) / (e - b) + p[i]) c = !c; } return c; };
const CASE = 24;

/** `json` { t, p }, bâtiments { p: [x, z…], monument… }, rues { p } → { murDe, stats, modules } */
export function placerCommerces(json, batiments, rues) {
  const murs = new Map(), bat = new Map(), voies = new Map(), aretes = new Map();
  const range = (m, x, z, v) => { const k = Math.floor(x / CASE) * 4096 + Math.floor(z / CASE); const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  const autour = function* (m, x, z, n = 1) { const i = Math.floor(x / CASE), j = Math.floor(z / CASE); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) yield* m.get((i + a) * 4096 + j + b) ?? []; };
  for (const b of batiments) {
    const p = b.p; let a = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    for (let i = Math.floor(x0 / CASE); i <= Math.floor(x1 / CASE); i++) for (let j = Math.floor(z0 / CASE); j <= Math.floor(z1 / CASE); j++) { const k = i * 4096 + j, l = bat.get(k); if (l) l.push(p); else bat.set(k, [p]); }
    for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, n = Math.max(1, Math.ceil(Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1]) / CASE)), e = [p[i], p[i + 1], p[j], p[j + 1]]; for (let t = 0; t <= n; t++) range(aretes, p[i] + ((p[j] - p[i]) * t) / n, p[i + 1] + ((p[j + 1] - p[i + 1]) * t) / n, e); }
    if (b.monument || b.resto || b.canut || b.auvent || b.pilotis || b.sousSol) continue;
    const s = a > 0 ? 1 : -1;
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length, dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], l = Math.hypot(dx, dz);
      if (l < MODULE_MIN) continue;
      const m = { x1: p[i], z1: p[i + 1], dx: dx / l, dz: dz / l, l, nx: (s * dz) / l, nz: (-s * dx) / l, x2: p[j], z2: p[j + 1], liste: [] };
      for (let t = 0, n = Math.ceil(l / CASE); t <= n; t++) range(murs, m.x1 + (dx * t) / n, m.z1 + (dz * t) / n, m);
    }
  }
  for (const r of rues) for (let i = 0; i + 3 < r.p.length; i += 2) {
    const l = Math.hypot(r.p[i + 2] - r.p[i], r.p[i + 3] - r.p[i + 1]), n = Math.max(1, Math.ceil(l / 5));
    for (let t = 0; t < n; t++) range(voies, r.p[i] + ((r.p[i + 2] - r.p[i]) * t) / n, r.p[i + 1] + ((r.p[i + 3] - r.p[i + 1]) * t) / n, [r.p[i] + ((r.p[i + 2] - r.p[i]) * t) / n, r.p[i + 1] + ((r.p[i + 3] - r.p[i + 1]) * t) / n]);
  }
  const bati = (x, z) => { for (const p of bat.get(Math.floor(x / CASE) * 4096 + Math.floor(z / CASE)) ?? []) if (dedans(p, x, z)) return true; return false; };
  // libre devant (ni mitoyen, ni immeuble collé), et une rue à moins de 14 m
  const surRue = (m) => { if (m.rue !== undefined) return m.rue; const x = m.x1 + m.dx * m.l / 2, z = m.z1 + m.dz * m.l / 2; let r = 2;
    if ([0.2, 0.5, 0.8].filter((t) => bati(m.x1 + m.dx * m.l * t + m.nx * 1.2, m.z1 + m.dz * m.l * t + m.nz * 1.2)).length > 1) r = 0; // mitoyen
    else { let d = 1e9; for (const [a, b] of autour(voies, x, z, 1)) { const n = (a - x) * m.nx + (b - z) * m.nz; if (n > 0.5) d = Math.min(d, Math.hypot(Math.max(0, Math.abs((a - x) * m.dx + (b - z) * m.dz) - m.l / 2), n)); } r = d < 14 ? 2 : d < 26 ? 1 : 0.5; }
    return (m.rue = r); };
  const S = json.t.map(sorteDe), TYPE = json.t.map((t) => (/=weapons\b/.test(t) ? 'armes' : null)), touches = new Set(), stats = { total: json.p.length / 3, poses: 0, loin: 0, pleins: 0 };
  for (let i = 0; i < json.p.length; i += 3) {
    const sorte = S[json.p[i + 2]]; if (!sorte) continue;
    const x = json.p[i] / 10, z = json.p[i + 1] / 10; let best = null, bs = 26;
    const vus = new Set();
    for (const m of autour(murs, x, z, 1)) {
      if (vus.has(m)) continue; vus.add(m);
      const t = Math.max(0, Math.min(m.l, (x - m.x1) * m.dx + (z - m.z1) * m.dz)), d = Math.hypot(x - m.x1 - m.dx * t, z - m.z1 - m.dz * t);
      if (d >= bs || !surRue(m)) continue;
      const s = d + (m.rue === 2 ? 0 : m.rue === 1 ? 8 : 16) + (m.liste.length + 1 > m.l / MODULE_MIN ? 7 : 0);
      if (s < bs) { bs = s; best = { m, t }; }
    }
    if (!best) { stats.loin++; continue; }
    if (best.m.liste.length + 1 > best.m.l / MODULE_MIN) { stats.pleins++; continue; }
    best.m.liste.push({ sorte, type: TYPE[json.p[i + 2]], t: best.t, i: i / 3 }); touches.add(best.m); stats.poses++;
  }
  const table = new Map(), modules = [];
  for (const m of touches) {
    const n = Math.max(m.liste.length, Math.max(1, Math.round(m.l / MODULE))), pris = new Array(n).fill(null);
    m.liste.sort((a, b) => a.t - b.t || a.i - b.i);
    m.liste.forEach((c, r) => { // chacun à sa place, dans l'ordre de la rue
      let k = Math.max(r, Math.min(n - (m.liste.length - r), Math.floor((c.t / m.l) * n))); while (pris[k]) k++;
      if (k >= n) { k = n - 1; while (pris[k]) k--; } pris[k] = c.sorte; if (c.type) (m.types ??= {})[k] = c.type;
    });
    const mur = { n, pris, mur: m }; table.set(cle(m.x1, m.z1, m.x2, m.z2), mur);
    pris.forEach((sorte, k) => { if (sorte) { const t = ((k + 0.5) / n) * m.l; modules.push({ sorte, type: m.types?.[k], x: m.x1 + m.dx * t, z: m.z1 + m.dz * t, nx: m.nx, nz: m.nz, w: m.l / n, mur, k }); } });
  }
  const trous = new Map(); // murs percés par une boutique (boutiquesPlan.js)
  return { stats, modules, bati,
    murs: (x, z) => new Set(autour(aretes, x, z, 1)),
    percer(a, trou) { const k = cle(...a), l = trous.get(k); if (l) l.push({ a, ...trou }); else trous.set(k, [{ a, ...trou }]); },
    /** ouvertures de ce mur, dans CE sens, de gauche à droite (null : mur plein) */
    trousDe(x1, z1, x2, z2) { const l = trous.size ? trous.get(cle(x1, z1, x2, z2)) : null; return l ? l.map((t) => (t.a[0] === x1 && t.a[1] === z1 ? t : { ...t, t0: 1 - t.t1, t1: 1 - t.t0 })).sort((p, q) => p.t0 - q.t0) : null; },
    murDe(x1, z1, x2, z2) { // modules dans le sens demandé
    const q = table.get(cle(x1, z1, x2, z2)); if (!q) return null;
    return q.mur.x1 === x1 && q.mur.z1 === z1 ? q : { n: q.n, pris: [...q.pris].reverse(), mur: q.mur, inverse: true };
  } };
}
