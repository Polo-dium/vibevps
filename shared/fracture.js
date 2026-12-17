// FRACTURE D'UN MUR (17/12/2026, prototype de destruction) — module PUR
// (ni three.js ni DOM : testé sous Node, tools/test-fracture.mjs ; partagé
// par le serveur pour le mode Démolition de l'arène, shared/arena-demo.js).
//
// Le mur est découpé À L'AVANCE en morceaux de Voronoï (cellules convexes
// dans le plan du mur, extrudées sur l'épaisseur). Tant qu'on n'y touche
// pas, les morceaux sont statiques et forment le mur intact. Une explosion
// libère ceux qui sont dans son rayon ; puis un parcours depuis le sol
// libère tout ce qui ne tient plus à rien (un pan de mur au-dessus d'un
// trou tombe). Reconstruire = remettre chaque morceau à sa place.
//
// Repère du mur : x le long du mur (centré), y vers le haut (0 = pied),
// z dans l'épaisseur (centré).

// générateur à graine fixe (même mur chez tous les joueurs)
export function graine(s) {
  let a = s >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Garde le côté de la demi-droite où se trouve `si` (bissectrice si / sj)
function couper(poly, si, sj) {
  const nx = sj[0] - si[0], ny = sj[1] - si[1];
  const mx = (si[0] + sj[0]) / 2, my = (si[1] + sj[1]) / 2;
  const d = (p) => (p[0] - mx) * nx + (p[1] - my) * ny; // > 0 : côté de sj
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const da = d(a), db = d(b);
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

function aire(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

function centre(poly) {
  let cx = 0, cy = 0, s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const k = a[0] * b[1] - b[0] * a[1];
    s += k; cx += (a[0] + b[0]) * k; cy += (a[1] + b[1]) * k;
  }
  return s ? [cx / (3 * s), cy / (3 * s)] : poly[0].slice();
}

// Découpe un mur de `w` × `h` en morceaux d'environ `taille` m de côté.
// `bas` : les morceaux du pied sont plus gros (×bas) — un mur s'effrite par
// le haut et garde ses grosses pierres d'assise.
// Renvoie { cellules: [{ poly, cx, cy, aire, voisins, sol }] }.
export function fracturerMur({ w, h, taille = 0.5, seed = 1, bas = 1.6 }) {
  const rnd = graine(seed);
  const sites = [];
  // grille jetée : une graine par case, taille croissante vers le pied
  let y = 0;
  while (y < h - 1e-6) {
    const k = 1 + (bas - 1) * Math.max(0, 1 - y / (h * 0.45));
    const dy = Math.min(taille * k, h - y);
    const nx = Math.max(1, Math.round(w / (taille * k)));
    const dx = w / nx;
    for (let i = 0; i < nx; i++) {
      sites.push([-w / 2 + dx * (i + 0.15 + 0.7 * rnd()), y + dy * (0.15 + 0.7 * rnd())]);
    }
    y += dy;
  }
  const rect = [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];
  const portee = taille * bas * 3.2; // au-delà, une graine ne borde plus
  const cellules = sites.map((si, i) => {
    let poly = rect;
    for (let j = 0; j < sites.length && poly.length; j++) {
      if (j === i) continue;
      const sj = sites[j];
      if (Math.abs(sj[0] - si[0]) > portee || Math.abs(sj[1] - si[1]) > portee) continue;
      poly = couper(poly, si, sj);
    }
    // sommets confondus retirés
    poly = poly.filter((p, k) => {
      const q = poly[(k + 1) % poly.length];
      return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-5;
    });
    const [cx, cy] = centre(poly);
    return { poly, cx, cy, aire: aire(poly), voisins: [], sol: poly.some((p) => p[1] < 1e-5), site: si };
  }).filter((c) => c.poly.length >= 3 && c.aire > 1e-4);
  // voisins : au moins deux sommets sur la bissectrice commune (une arête)
  const eps = 1e-6 * Math.max(w, h) * 10;
  for (let i = 0; i < cellules.length; i++) {
    const a = cellules[i];
    for (let j = i + 1; j < cellules.length; j++) {
      const b = cellules[j];
      if (Math.abs(a.site[0] - b.site[0]) > portee || Math.abs(a.site[1] - b.site[1]) > portee) continue;
      const nx = b.site[0] - a.site[0], ny = b.site[1] - a.site[1];
      const L = Math.hypot(nx, ny);
      const mx = (a.site[0] + b.site[0]) / 2, my = (a.site[1] + b.site[1]) / 2;
      const sur = a.poly.filter((p) => Math.abs(((p[0] - mx) * nx + (p[1] - my) * ny) / L) < eps).length;
      if (sur >= 2) { a.voisins.push(j); b.voisins.push(i); }
    }
  }
  for (const c of cellules) delete c.site;
  return { w, h, cellules };
}

// Morceaux qui tiennent encore : parcours depuis le sol à travers les
// morceaux restés en place (`enPlace[i]`). Renvoie les indices des morceaux
// en place qui ne tiennent plus à rien (ils doivent tomber).
export function sansAppui(cellules, enPlace) {
  const tient = new Uint8Array(cellules.length);
  const file = [];
  for (let i = 0; i < cellules.length; i++) if (enPlace[i] && cellules[i].sol) { tient[i] = 1; file.push(i); }
  while (file.length) {
    const i = file.pop();
    for (const j of cellules[i].voisins) if (enPlace[j] && !tient[j]) { tient[j] = 1; file.push(j); }
  }
  const out = [];
  for (let i = 0; i < cellules.length; i++) if (enPlace[i] && !tient[i]) out.push(i);
  return out;
}

// SOLIDITÉ (17/12/2026, retour de Polo : un linteau de 5 m restait droit
// au-dessus d'un trou). Les liens entre morceaux n'ont pas tous la même
// valeur : être posé SUR un morceau qui tient ne coûte rien, tenir par le
// côté (ou pendre dessous) coûte un « pas ». Un morceau tient tant que son
// plus court chemin jusqu'au sol coûte au plus `portee` pas (par panneau :
// ~3 pour un mur de 55 cm, plus pour une dalle posée sur ses murs).
//
// cells : [{ c: [x, y, z] (centre monde), voisins: [j…], sol, portee }].
// Renvoie pour chaque morceau la liste [{ j, w }] (w = coût pour aller de
// lui à j : 0 si j est posé sur lui).
export function typerLiens(cells, dz = 0.2) {
  return cells.map((a) => a.voisins.map((j) => {
    const b = cells[j];
    return { j, w: b.c[1] - a.c[1] > dz ? 0 : 1 };
  }));
}

export function sansAppuiPortee(cells, liens, enPlace) {
  const n = cells.length;
  const cout = new Float64Array(n).fill(Infinity);
  // parcours 0-1 (file à deux bouts) depuis les morceaux posés au sol
  // (un morceau peut repasser plusieurs fois quand son coût baisse : marge large)
  const file = new Int32Array(n * 16 + 16);
  let tete = n * 8 + 8, queue = tete;
  for (let i = 0; i < n; i++) if (enPlace[i] && cells[i].sol) { cout[i] = 0; file[queue++] = i; }
  while (tete < queue) {
    const i = file[tete++];
    for (const { j, w } of liens[i]) {
      if (!enPlace[j]) continue;
      const c = cout[i] + w;
      if (c >= cout[j] || c > cells[j].portee) continue;
      cout[j] = c;
      if (w === 0) file[--tete] = j; else file[queue++] = j;
    }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (enPlace[i] && cout[i] > cells[i].portee) out.push(i);
  return out;
}
