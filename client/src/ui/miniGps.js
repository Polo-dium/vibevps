// ÉCRAN DU TÉLÉPHONE PENDANT LE GUIDAGE (22/12/2026, retour de Polo : « ça met
// pas en face, le personnage est de travers »). La carte était au nord fixe et
// le joueur tournait dedans. Ici elle TOURNE avec le regard : devant soi = en
// haut, la flèche du joueur ne bouge jamais (au tiers bas : on voit surtout ce
// qui vient), et l'échelle s'ajuste pour garder la suite du trajet à l'écran.

// Point du monde → repère de l'écran : [à droite de soi, devant soi] en mètres.
// yaw 0 = nord (−z), sens trigonométrique, comme les contrôles.
export function versEcran(x, z, p, yaw) {
  const dx = x - p.x, dz = z - p.z, c = Math.cos(yaw), s = Math.sin(yaw);
  return [dx * c - dz * s, -dx * s - dz * c];
}

// Échelle (pixels par mètre) qui fait tenir les points [droite, devant] dans
// l'écran, bornée : ni loupe sur un carrefour, ni ville entière.
export function echelle(pts, W, H, { min = 0.09, max = 0.9, bas = 0.7 } = {}) {
  let k = max;
  for (const [r, f] of pts) {
    if (Math.abs(r) > 1) k = Math.min(k, (W * 0.42) / Math.abs(r));
    if (f > 1) k = Math.min(k, (H * (bas - 0.1)) / f);
    else if (f < -1) k = Math.min(k, (H * (1 - bas - 0.06)) / -f);
  }
  return Math.max(min, k);
}

const COUL = { fond: '#16222e', vert: '#22402f', eau: '#24506b', rue: '#41586d', grande: '#6b849b', allee: '#4e6a55', rail: '#4a4350', bati: '#223243' };

export function creerMiniGps(canvas, ctx) {
  const g = canvas.getContext('2d');
  let k = 0.5, pris = null, vert = [], rues = [], traits = [];
  // tracés à moins de 700 m, repris tous les 120 m parcourus
  function relever(p) {
    if (pris && Math.hypot(p.x - pris[0], p.z - pris[1]) < 120) return;
    const geo = ctx.mapGeo;
    if (!geo) return;
    pris = [p.x, p.z];
    const R = 700;
    const pres = (pack) => {
      const l = [];
      for (let i = 0; i < (pack?.n ?? 0); i++) {
        const b = pack.box, o = i * 4;
        if (b[o] < p.x + R && b[o + 2] > p.x - R && b[o + 1] < p.z + R && b[o + 3] > p.z - R) l.push(i);
      }
      return l;
    };
    vert = pres(geo.greens); rues = pres(geo.roads); traits = pres(geo.lines);
  }
  function dessiner(p, yaw, route, idx, but, dt) {
    const W = canvas.width, H = canvas.height, ox = W / 2, oy = H * 0.7;
    relever(p);
    // la suite du trajet (200 m) et, en approche ou en vol, le but lui-même
    const suite = [];
    let l = 0;
    for (let i = idx; i < route.length && l < 200; i++) {
      if (i > idx) l += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
      suite.push(versEcran(route[i][0], route[i][1], p, yaw));
    }
    if (l > 200 && suite.length > 1) { // dernier tronçon trop long : on n'en garde que la part utile
      const a = suite.at(-2), b = suite.at(-1), d = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.max(0, 1 - (l - 200) / (d || 1));
      suite[suite.length - 1] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    const vise = echelle(suite, W, H);
    k += (vise - k) * Math.min(1, dt * 2.5);
    const X = (x, z) => { const [r, f] = versEcran(x, z, p, yaw); return [ox + r * k, oy - f * k]; };
    const tracer = (pack, i) => {
      for (let q = pack.st[i], n = 0; q < pack.st[i + 1]; q += 2) { const [a, b] = X(pack.xy[q], pack.xy[q + 1]); if (n++) g.lineTo(a, b); else g.moveTo(a, b); }
    };
    g.fillStyle = COUL.fond; g.fillRect(0, 0, W, H);
    g.lineJoin = g.lineCap = 'round';
    const geo = ctx.mapGeo;
    if (geo) {
      g.fillStyle = COUL.vert; g.beginPath();
      for (const i of vert) tracer(geo.greens, i);
      g.fill();
      // eau : cases du masque autour de soi (tourne avec le reste)
      const M = ctx.waterMask;
      if (M?.isWater) {
        const pas = Math.max(10, 7 / k), R = Math.hypot(W, H) * 0.75 / k, n = Math.ceil(R / pas);
        g.fillStyle = COUL.eau; g.beginPath();
        const cx = Math.round(p.x / pas), cz = Math.round(p.z / pas), r = pas * k * 0.75;
        for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
          const x = (cx + i) * pas, z = (cz + j) * pas;
          if (!M.isWater(x, z)) continue;
          const [a, b] = X(x, z);
          if (a > -r && a < W + r && b > -r && b < H + r) { g.moveTo(a + r, b); g.arc(a, b, r, 0, 7); }
        }
        g.fill();
      }
      g.strokeStyle = COUL.allee; g.lineWidth = Math.max(1, 2 * k); g.beginPath();
      for (const i of traits) if (geo.lines.k[i] >= 2) tracer(geo.lines, i);
      g.stroke();
      for (const grand of [false, true]) {
        g.strokeStyle = grand ? COUL.grande : COUL.rue; g.lineWidth = Math.max(grand ? 3 : 1.6, (grand ? 11 : 6) * k); g.beginPath();
        for (const i of rues) if ((geo.roads.w[i] >= 7) === grand) tracer(geo.roads, i);
        g.stroke();
      }
    }
    // trajet : liseré sombre puis or
    const ligne = () => { g.beginPath(); g.moveTo(ox, oy); for (let i = Math.min(idx + 1, route.length - 1); i < Math.min(route.length, idx + 160); i++) g.lineTo(...X(route[i][0], route[i][1])); g.stroke(); };
    g.strokeStyle = 'rgba(8,14,20,.75)'; g.lineWidth = 11; ligne();
    g.strokeStyle = '#ffc23d'; g.lineWidth = 6; ligne();
    // but : drapeau, ou pastille sur le bord de l'écran s'il est plus loin
    if (but) {
      let [a, b] = X(but.x, but.z);
      const m = 14, dehors = a < m || a > W - m || b < m || b > H - m;
      if (dehors) {
        const dx = a - ox, dy = b - oy;
        const t = Math.min(dx > 0 ? (W - m - ox) / dx : dx < 0 ? (m - ox) / dx : 9, dy > 0 ? (H - m - oy) / dy : dy < 0 ? (m - oy) / dy : 9);
        a = ox + dx * t; b = oy + dy * t;
      }
      g.fillStyle = '#ffc23d'; g.strokeStyle = '#0d1620'; g.lineWidth = 3;
      g.beginPath(); g.arc(a, b, dehors ? 7 : 10, 0, 7); g.fill(); g.stroke();
    }
    // soi : toujours au même endroit, toujours vers le haut
    g.fillStyle = '#fff'; g.strokeStyle = '#0d1620'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(ox, oy - 17); g.lineTo(ox + 12, oy + 12); g.lineTo(ox, oy + 5); g.lineTo(ox - 12, oy + 12); g.closePath(); g.stroke(); g.fill();
    // nord
    const nx = W - 20, ny = 20, a = yaw; // le nord est à +yaw vers la droite quand on regarde à gauche
    g.fillStyle = 'rgba(10,18,26,.8)'; g.beginPath(); g.arc(nx, ny, 14, 0, 7); g.fill();
    g.fillStyle = '#ff6b5e'; g.beginPath();
    g.moveTo(nx + Math.sin(a) * 11, ny - Math.cos(a) * 11);
    g.lineTo(nx + Math.sin(a + 2.6) * 8, ny - Math.cos(a + 2.6) * 8);
    g.lineTo(nx + Math.sin(a - 2.6) * 8, ny - Math.cos(a - 2.6) * 8);
    g.closePath(); g.fill();
  }
  return { dessiner, get k() { return k; } };
}
