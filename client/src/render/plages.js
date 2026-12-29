// PLAGES D'UN GRAND TAMPON (module PUR, tools/test-lots-vivants.mjs) : des morceaux vont et viennent, les trous voisins se
// recollent. Le plus petit trou suffisant est pris. `prendre` rend −1 quand rien ne convient (l'appelant agrandit).
export function createPlages(taille) {
  let trous = taille > 0 ? [[0, taille]] : [], total = taille;
  return {
    get taille() { return total; }, get libre() { return trous.reduce((n, t) => n + t[1], 0); }, get trous() { return trous.length; },
    prendre(n) {
      if (n <= 0) return 0; let m = -1; for (let i = 0; i < trous.length; i++) if (trous[i][1] >= n && (m < 0 || trous[i][1] < trous[m][1])) m = i;
      if (m < 0) return -1; const t = trous[m], o = t[0]; if (t[1] === n) trous.splice(m, 1); else { t[0] += n; t[1] -= n; } return o;
    },
    rendre(o, n) {
      if (n <= 0) return; let i = 0; while (i < trous.length && trous[i][0] < o) i++; trous.splice(i, 0, [o, n]);
      if (trous[i + 1] && o + n === trous[i + 1][0]) { trous[i][1] += trous[i + 1][1]; trous.splice(i + 1, 1); }
      if (i && trous[i - 1][0] + trous[i - 1][1] === o) { trous[i - 1][1] += trous[i][1]; trous.splice(i, 1); }
    },
    agrandir(n) { if (n > total) { this.rendre(total, n - total); total = n; } },
  };
}
