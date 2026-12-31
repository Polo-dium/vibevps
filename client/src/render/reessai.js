// UN MODÈLE QUI NE VIENT PAS (31/12/2026, Polo : « pourquoi j'ai de nouveau les anciens modèles ? ») : une page ouverte
// pendant une mise à jour du serveur ratait un fichier, et l'échec restait en mémoire — anciens personnages sculptés
// jusqu'au rechargement. Un chargement raté est désormais repris, de plus en plus tard, avant d'abandonner.
export const ATTENTES = [1500, 4000, 9000, 20000, 40000]; // ms
export async function reessayer(fn, attentes = ATTENTES, attendre = (ms) => new Promise((r) => setTimeout(r, ms))) {
  for (let i = 0; ; i++) try { return await fn(i); } catch (e) { if (i >= attentes.length) throw e; await attendre(attentes[i]); }
}
/** promesse gardée par clé ; un échec définitif est oublié : la demande suivante réessaie */
export function garder(carte, cle, fn) {
  if (!carte.has(cle)) { const p = fn(); carte.set(cle, p); p.catch(() => { if (carte.get(cle) === p) carte.delete(cle); }); }
  return carte.get(cle);
}
