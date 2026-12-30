// ORDRE DE DESSIN DES OPAQUES (22/12/2026, relevé de la tablette de Polo : la carte
// graphique limite partout, par les pixels). three.js trie par MATÉRIAU d'abord : une
// façade du fond peut être calculée en entier puis recouverte par l'immeuble de devant.
// Ici, du plus proche au plus loin par tranches de distance (la carte graphique saute
// alors les pixels déjà cachés), et par matériau DANS une tranche (peu de changements
// d'état). L'image est la même : seul l'ordre change. Le ciel passe en dernier
// (renderOrder, sky.js). `?ancienordre` pour comparer.
const PAS = [14, 32, 70, 150, 320, 700, 1500, 3000, 6000, 12000, 25000, 50000, 90000]; // (les longues : montagnes vues d'avion, chacune a son matériau)
export function tranche(z) { let i = 0; while (i < PAS.length && z > PAS[i]) i++; return i; }
export function ordreOpaque(a, b) {
  if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
  if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
  const t = tranche(a.z) - tranche(b.z);
  if (t) return t;
  if (a.material.id !== b.material.id) return a.material.id - b.material.id;
  return a.z - b.z || a.id - b.id;
}
