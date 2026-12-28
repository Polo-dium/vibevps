// PATROUILLE À PLUSIEURS (28/12/2026, demande de Polo : « rejoindre une personne en vol, que le pilotage
// automatique accélère jusqu'à le rejoindre, qu'on se mette derrière lui en position de patrouille et qu'on
// le suive ») — PUR (tools/test-escorte.mjs). À chaque image : la vitesse à prendre (vecteur) et l'assiette.
//  - loin : route d'interception à pleine vitesse ; s'il va plus vite que nous on met le cap sur lui, sans mentir ;
//  - près : on épouse SA vitesse, plus de quoi combler l'écart à sa place (derrière, d'un côté, un peu plus bas).
const borne = (v, a, b) => Math.max(a, Math.min(b, v)), long = (v) => Math.hypot(v[0], v[1], v[2]);
export const ARRIERE = 30, COTE = 20, ETAGE = 3; // m : place dans la formation
const FREIN = 24, NERF = 95; // m/s² : de quoi se freiner en arrivant ; ce que la cellule encaisse (échelle du jeu)

export const creerEscorte = (cote = 1) => ({ cote, phase: 'route', acc: [0, 0, 0], v0: null, haut: [0, 1, 0] });

/** place dans la formation : derrière la route du meneur, de côté ; au ras du sol, plutôt au-dessus que dessous */
export function place(lui, cote, hauteur = 999) {
  const h = Math.hypot(lui.v[0], lui.v[2]), fx = h > 4 ? lui.v[0] / h : -Math.sin(lui.cap), fz = h > 4 ? lui.v[2] / h : -Math.cos(lui.cap);
  const dy = hauteur < 120 ? ETAGE : -ETAGE;
  return [lui.p[0] - fx * ARRIERE - fz * COTE * cote, lui.p[1] + dy, lui.p[2] - fz * ARRIERE + fx * COTE * cote];
}

/** moi { p, v }, lui { p, v, cap, haut } ; o : { max, min, plafond, sol(x, z) } → { v, haut, d, phase, tropVite, tropLent } */
export function pasEscorte(S, moi, lui, dt, o) {
  const solLui = o.sol(lui.p[0], lui.p[2]), but = place(lui, S.cote, lui.p[1] - solLui), vl = long(lui.v), tropLent = vl < o.min * 0.92;
  const e = [0, 1, 2].map((i) => but[i] - moi.p[i]), d = long(e), u = e.map((x) => x / (d || 1));
  // sa vitesse, avancée de ce que la mesure a de retard (virages)
  if (S.v0 && dt > 0) for (let i = 0; i < 3; i++) S.acc[i] += (borne((lui.v[i] - S.v0[i]) / dt, -90, 90) - S.acc[i]) * (1 - Math.exp(-3 * dt));
  S.v0 = [...lui.v];
  const pres = d < 160, L = lui.v.map((x, i) => x + (pres ? S.acc[i] * 0.15 : 0));
  // rattrapage : vif de loin, doux à l'arrivée ; borné par la vitesse maximale (équation du second degré)
  let s = Math.min(1.3 * d, Math.sqrt(2 * FREIN * d));
  const pl = L[0] * u[0] + L[1] * u[1] + L[2] * u[2], q = long(L) ** 2 - o.max ** 2, D = pl * pl - q;
  const sMax = D > 0 ? -pl + Math.sqrt(D) : -1; let tropVite = false, V;
  if (sMax <= 1 && d > 25) { tropVite = true; V = u.map((x) => x * o.max); } // il file : on lui court après, au cap
  else { s = Math.min(s, Math.max(0, sMax)); V = L.map((x, i) => x + u[i] * s); }
  if (tropLent && d < 600) { // trop lent pour nous (hélicoptère, atterrissage) : on tourne autour de lui, à 260 m
    const x = lui.p[0] - moi.p[0], z = lui.p[2] - moi.p[2], D2 = Math.hypot(x, z) || 1, k = borne((D2 - 260) / 160, -0.7, 0.7), c = Math.sqrt(1 - k * k) * S.cote;
    V = [(x / D2) * k - (z / D2) * c, borne((lui.p[1] + 40 - moi.p[1]) / 200, -0.3, 0.3), (z / D2) * k + (x / D2) * c].map((w) => w * o.min * 1.05);
  }
  let n = long(V);
  if (n > o.max) { V = V.map((x) => (x * o.max) / n); n = o.max; }
  if (n < o.min) { const f = n > 1 ? V.map((x) => x / n) : [-Math.sin(lui.cap), 0, -Math.cos(lui.cap)]; V = f.map((x) => x * o.min); }
  // le relief devant : on passe au-dessus, plus large tant qu'on n'est pas en place
  const marge = pres ? 14 : 70, hv = Math.hypot(V[0], V[2]);
  for (const t of [0.8, 1.8, 3.5, 6, 9]) { const y = o.sol(moi.p[0] + V[0] * t, moi.p[2] + V[2] * t) + marge; if (moi.p[1] + V[1] * t < y) V[1] = Math.max(V[1], (y - moi.p[1]) / t); }
  if (o.plafond) V[1] = Math.min(V[1], (o.plafond - 5 - moi.p[1]) / 1.5);
  V[1] = borne(V[1], -0.72 * Math.max(hv, 30), 1.6 * Math.max(hv, 30)); n = long(V); if (n > o.max) V = V.map((x) => (x * o.max) / n);
  // on n'y va pas d'un coup : accélération bornée
  const dv = V.map((x, i) => x - moi.v[i]), a = long(dv), k = a > NERF * dt ? (NERF * dt) / a : 1; let v = moi.v.map((x, i) => x + dv[i] * k); const nm = long(v); if (nm < o.min && nm > 1) v = v.map((x) => (x * o.min) / nm); // (jamais sous la vitesse de vol, même en faisant demi-tour)
  // assiette : penché dans le virage ; en place, on prend la sienne
  const pese = [0, 0, 0].map((_, i) => (dt > 0 ? (v[i] - moi.v[i]) / dt : 0)), nv = long(v) || 1, le = pese[0] * v[0] + pese[1] * v[1] + pese[2] * v[2];
  let h = [0, 1, 2].map((i) => pese[i] - (le * v[i]) / (nv * nv) + (i === 1 ? 38 : 0)); const lh = long(h) || 1; h = h.map((x) => x / lh);
  const w = borne((90 - d) / 60, 0, 1), k2 = 1 - Math.exp(-(2 + 3 * w) * dt); // (part de SON inclinaison)
  for (let i = 0; i < 3; i++) S.haut[i] += (h[i] * (1 - w) + (lui.haut?.[i] ?? h[i]) * w - S.haut[i]) * k2;
  S.phase = d < 14 ? 'patrouille' : S.phase === 'patrouille' && d < 45 ? 'patrouille' : d < 500 ? 'approche' : 'route';
  return { v, haut: S.haut, d, phase: S.phase, tropVite, tropLent };
}

/** horloge de l'expéditeur (ms, modulo 1 000 000) → instants locaux réguliers : sans elle, un avion lointain à
 *  Mach 1 tressaute de plusieurs mètres au gré du réseau */
export function creerHorloge() { let off = null, der = -1e9; return (ms, now) => { let o = now - ms / 1000; if (off == null || Math.abs(o - off) > 3) off = o; else if (o < off) off = o; else off += (o - off) * 0.01; const t = Math.max(der + 0.001, ms / 1000 + off); der = t; return t; }; }
