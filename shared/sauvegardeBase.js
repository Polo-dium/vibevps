// Noms et tri des copies de la base (PUR, tools/test-sauvegarde-base.mjs). Une copie : base-2026-12-29T10-58.db.gz (heure UTC).
export const JOURS = 14, SEMAINES = 8; const J = 86_400_000, FORME = /^base-(\d{4})-(\d\d)-(\d\d)T(\d\d)-(\d\d)\.db\.gz$/;
export const nomDe = (t) => `base-${new Date(t).toISOString().slice(0, 16).replace(':', '-')}.db.gz`;
export const dateDe = (nom) => { const m = FORME.exec(nom); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : null; };
/** instant de la copie la plus récente, 0 s'il n'y en a pas */
export const dernier = (noms) => noms.reduce((a, n) => Math.max(a, dateDe(n) ?? 0), 0);
/** ce qu'on garde : la plus récente de chacun des JOURS derniers jours où il y en a eu une, puis de chacune des SEMAINES
 *  dernières semaines. On compte les copies, pas le calendrier : un serveur resté éteint un mois ne perd rien. */
export function aGarder(noms) {
  const L = noms.map((n) => [dateDe(n), n]).filter(([t]) => t != null).sort((a, b) => b[0] - a[0]), S = new Set();
  for (const [pas, max, dec] of [[J, JOURS, 0], [7 * J, SEMAINES, 3 * J]]) { const vus = new Set(); for (const [t, n] of L) { const k = Math.floor((t + dec) / pas); if (vus.has(k)) continue; if (vus.size >= max) break; vus.add(k); S.add(n); } }
  return S;
}
