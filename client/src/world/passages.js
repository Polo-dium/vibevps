// PASSAGES ET AUVENTS (16/12/2026, audit des voies de circulation) : des
// « bâtiments » OSM recouvrent des voies — halles de gare et remises où les
// rails entrent, rue piétonne couverte du pôle de la Confluence, immeubles
// bâtis au-dessus d'une rue (porche). Rendus en immeubles pleins, ils
// faisaient des MURS INVISIBLES vus de l'intérieur (on y entre par la voie,
// les murs regardent dehors) et les trains roulaient dans les murs.
// Audit sur la carte actuelle : 3,1 % des rails et 0,4 % des rues dans des
// emprises bâties.
// Marquage AVANT buildOsmBuildings (aucun rand() : seulement des champs) :
//  - `b.auvent` : halle ouverte — rails sur la moitié de sa longueur, ou rue
//    piétonne sur 60 % de sa longueur — rendue en toit sur poteaux
//    (bandeau de 1,2 m sous le toit, sous-face, poteaux le long du contour) ;
//  - `b.pilotis` : immeuble au-dessus d'une rue carrossable (≥ 6 m de rue
//    dedans) — rez-de-chaussée ouvert sur 4,8 m, étages sur poteaux.

const C = 40;

function ringIn(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

function longueur(p) {
  // grand axe de l'emprise (ACP des sommets)
  const m = p.length / 2;
  let cx = 0, cz = 0;
  for (let i = 0; i < p.length; i += 2) { cx += p[i]; cz += p[i + 1]; }
  cx /= m; cz /= m;
  let sxx = 0, szz = 0, sxz = 0;
  for (let i = 0; i < p.length; i += 2) { const dx = p[i] - cx, dz = p[i + 1] - cz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
  const th = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(th), uz = Math.sin(th);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    const dx = p[i] - cx, dz = p[i + 1] - cz, u = dx * ux + dz * uz, v = -dx * uz + dz * ux;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  return [u1 - u0, v1 - v0];
}

export function markPassages(data) {
  const B = data.buildings ?? [];
  const grid = new Map();
  const info = B.map((b, i) => {
    if (b.monument || b.parc || b.sousSol || (b.p?.length ?? 0) < 6) return null;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let k = 0; k < b.p.length; k += 2) {
      x0 = Math.min(x0, b.p[k]); x1 = Math.max(x1, b.p[k]); z0 = Math.min(z0, b.p[k + 1]); z1 = Math.max(z1, b.p[k + 1]);
    }
    for (let gx = Math.floor(x0 / C); gx <= Math.floor(x1 / C); gx++) for (let gz = Math.floor(z0 / C); gz <= Math.floor(z1 / C); gz++) {
      const key = gx * 100003 + gz;
      let l = grid.get(key);
      if (!l) grid.set(key, (l = []));
      l.push(i);
    }
    return { x0, x1, z0, z1, rail: 0, ped: 0, car: 0 };
  });
  const dans = (x, z) => {
    for (const i of grid.get(Math.floor(x / C) * 100003 + Math.floor(z / C)) ?? []) {
      const o = info[i];
      if (!o || x < o.x0 || x > o.x1 || z < o.z0 || z > o.z1) continue;
      const b = B[i];
      if (ringIn(b.p, x, z) && !(b.holes ?? []).some((h) => ringIn(h, x, z))) return i;
    }
    return -1;
  };
  // parcours d'une voie par pas de 2 m ; `quoi(o, ds, course)` cumule
  const parcourir = (p, quoi) => {
    let prev = -1, run = 0;
    for (let k = 0; k + 3 < p.length; k += 2) {
      const ax = p[k], az = p[k + 1], bx = p[k + 2], bz = p[k + 3];
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 2));
      for (let s = 0; s < n; s++) {
        const t = (s + 0.5) / n, i = dans(ax + (bx - ax) * t, az + (bz - az) * t);
        run = i >= 0 && i === prev ? run + L / n : i >= 0 ? L / n : 0;
        // entrée / sortie de la voie dans l'emprise : on n'y posera pas de poteau
        if (i !== prev) for (const j of [i, prev]) if (j >= 0) (info[j].portes ??= []).push(ax + (bx - ax) * t, az + (bz - az) * t);
        prev = i;
        if (i >= 0) quoi(info[i], L / n, run);
      }
    }
  };
  // rails : une gare est souvent faite de volumes qui se recouvrent
  // (bâtiment voyageurs + halle, Perrache) — chacun compte les voies qui le
  // traversent, sinon le second restait un immeuble plein sur les voies
  const tous = (x, z) => {
    const l = [];
    for (const i of grid.get(Math.floor(x / C) * 100003 + Math.floor(z / C)) ?? []) {
      const o = info[i];
      if (!o || x < o.x0 || x > o.x1 || z < o.z0 || z > o.z1) continue;
      const b = B[i];
      if (ringIn(b.p, x, z) && !(b.holes ?? []).some((h) => ringIn(h, x, z))) l.push(i);
    }
    return l;
  };
  for (const r of data.rails ?? []) {
    if (r.t) continue;
    const p = r.p;
    let prev = [];
    for (let k = 0; k + 3 < p.length; k += 2) {
      const ax = p[k], az = p[k + 1], bx = p[k + 2], bz = p[k + 3];
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 2));
      for (let s = 0; s < n; s++) {
        const t = (s + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, l = tous(x, z);
        for (const i of l) info[i].rail += L / n;
        for (const i of l) if (!prev.includes(i)) (info[i].portes ??= []).push(x, z);
        for (const i of prev) if (!l.includes(i)) (info[i].portes ??= []).push(x, z);
        prev = l;
      }
    }
  }
  for (const r of data.roads ?? []) {
    if (r.t || r.b) continue;
    if (r.w >= 5.5) parcourir(r.p, (o, _ds, run) => { o.car = Math.max(o.car, run); });
    else if (r.w >= 4.5) parcourir(r.p, (o, ds) => { o.ped += ds; });
  }
  const out = { auvents: 0, pilotis: 0 };
  info.forEach((o, i) => {
    if (!o || !(o.rail || o.ped || o.car)) return;
    const b = B[i];
    const [L, W] = longueur(b.p);
    if ((o.rail >= 40 && o.rail >= 0.5 * L) || (o.ped >= 40 && o.ped >= 0.6 * L && W <= 40)) {
      b.auvent = true; out.auvents++;
    } else if (o.car >= 6) {
      b.pilotis = 4.8; out.pilotis++;
    } else return;
    b.portes = o.portes ?? [];
  });
  return out;
}
