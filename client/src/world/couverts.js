// VOIES COUVERTES (16/12/2026, Perrache) : OSM range sous `tunnel` aussi
// bien un vrai tunnel sous la colline que `covered=yes` / `tunnel=
// building_passage` — une voie qui passe AU NIVEAU DU SOL sous un bâtiment.
// fetch-osm.mjs les confond (`t`), et le client retirait tout : l'autoroute
// s'arrêtait net contre les deux façades du centre d'échanges de Perrache,
// les voies de la gare avaient un trou de 110 m sous la halle (les TER ne
// traversaient plus).
// Ici, sans toucher aux données (aucun rand()) : une voie « tunnel » dont
// presque tout le tracé est DANS une emprise bâtie est une voie couverte —
// elle perd `t` et reçoit `couv`. Ensuite passages.js fait le reste
// (immeuble sur pilotis au-dessus d'une rue, halle sur des rails). Un vrai
// tunnel passe sous la colline, des rues et beaucoup d'immeubles : il n'est
// presque jamais à 85 % sous UN SEUL bâtiment.
// Les passerelles piétonnes (`b`, ≤ 4,5 m) presque entièrement dans un
// bâtiment sont des galeries d'étage (dalle du centre d'échanges) : posées au
// sol, elles traversaient l'autoroute à niveau — retirées.

const C = 40;

function ringIn(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

function aire(p) {
  let a = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1];
  return Math.abs(a) / 2;
}

function grandAxe(p) {
  // longueur de l'emprise sur son grand axe (ACP des sommets)
  const m = p.length / 2;
  let cx = 0, cz = 0;
  for (let i = 0; i < p.length; i += 2) { cx += p[i]; cz += p[i + 1]; }
  cx /= m; cz /= m;
  let sxx = 0, szz = 0, sxz = 0;
  for (let i = 0; i < p.length; i += 2) { const dx = p[i] - cx, dz = p[i + 1] - cz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
  const th = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(th), uz = Math.sin(th);
  let u0 = Infinity, u1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) { const u = (p[i] - cx) * ux + (p[i + 1] - cz) * uz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
  return u1 - u0;
}

export function markCouverts(data) {
  const B = data.buildings ?? [];
  const grid = new Map();
  const box = B.map((b, i) => {
    if (b.sousSol || (b.p?.length ?? 0) < 6) return null;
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
    return [x0, x1, z0, z1];
  });
  const dans = (x, z) => {
    for (const i of grid.get(Math.floor(x / C) * 100003 + Math.floor(z / C)) ?? []) {
      const o = box[i];
      if (!o || x < o[0] || x > o[1] || z < o[2] || z > o[3]) continue;
      const b = B[i];
      if (ringIn(b.p, x, z) && !(b.holes ?? []).some((h) => ringIn(h, x, z))) return i;
    }
    return -1;
  };
  // part du tracé dans le bâti, et dans le bâtiment le plus couvrant
  const mesure = (p) => {
    let L = 0, dansBati = 0;
    const par = new Map();
    for (let k = 0; k + 3 < p.length; k += 2) {
      const l = Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]), n = Math.max(1, Math.ceil(l / 2));
      for (let s = 0; s < n; s++) {
        const t = (s + 0.5) / n, i = dans(p[k] + (p[k + 2] - p[k]) * t, p[k + 1] + (p[k + 3] - p[k + 1]) * t);
        L += l / n;
        if (i < 0) continue;
        dansBati += l / n;
        par.set(i, (par.get(i) ?? 0) + l / n);
      }
    }
    let un = 0, iUn = -1;
    for (const [i, v] of par) if (v > un) { un = v; iUn = i; }
    return { L, bati: L > 0 ? dansBati / L : 0, un: L > 0 ? un / L : 0, i: iUn };
  };
  const out = { routes: 0, rails: 0, galeries: 0 };
  // routes : seulement une chaussée qui TRAVERSE le bâtiment de bout en bout
  // (centre d'échanges de Perrache : l'autoroute passe dessous). Une rue qui
  // ne fait qu'entrer sous un grand volume (galerie marchande) reste retirée
  // — le bâtiment entier sur pilotis serait faux. Porches piétons : retirés
  // aussi (cachés dans le bâti, ils fabriquaient des halles).
  for (const r of data.roads ?? []) {
    if (!r.t || r.w < 5.5) continue;
    const m = mesure(r.p);
    if (m.L >= 500 || m.un < 0.7 || m.i < 0) continue;
    if (m.un * m.L < 0.6 * grandAxe(B[m.i].p)) continue;
    delete r.t; r.couv = 1; out.routes++;
    // une voie rapide qui passe sous un bâtiment : dalle de béton des années
    // 1970 (centre d'échanges de Perrache, 1976), pas un immeuble de rapport
    if ((r.m || r.w >= 8) && B[m.i].y == null) B[m.i].y = 1976;
    // grande emprise sur une voie rapide : la dalle est rebâtie à la main
    // (dalle.js) — l'immeuble générique consomme ses rand() puis est sauté
    if ((r.m || r.w >= 8) && aire(B[m.i].p) > 8000) { B[m.i].dalle = true; B[m.i].monument = true; out.dalles = (out.dalles ?? 0) + (B[m.i].dalleVu ? 0 : 1); B[m.i].dalleVu = true; }
  }
  data.roads = (data.roads ?? []).filter((r) => {
    if (!r.b || r.w > 4.5) return true;
    const m = mesure(r.p);
    if (m.un < 0.8) return true;
    out.galeries++;
    return false;
  });
  // rails : une gare est souvent faite de plusieurs volumes qui se
  // recouvrent (bâtiment voyageurs, halle) — le bâti dans son ensemble compte
  for (const r of data.rails ?? []) {
    if (!r.t) continue;
    const m = mesure(r.p);
    if (m.L < 400 && m.bati >= 0.9) { delete r.t; r.couv = 1; out.rails++; }
  }
  return out;
}
