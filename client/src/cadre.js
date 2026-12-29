// PASSAGE D'UN MONDE À L'AUTRE SANS ÉCRAN DE CHARGEMENT (19/12/2026, Polo :
// « un tunnel dans lequel on puisse rouler… pas un chargement qui ressemble à
// un tunnel »). Chaque monde reste une page à part ; la page d'accueil
// `monde.html` (le « cadre ») en tient une visible et, pendant qu'on roule
// dans le tunnel, charge la suivante dans une seconde iframe cachée. Quand
// elle est prête, la voiture y est reposée au même endroit du tube, à la même
// vitesse, et les deux pages sont échangées entre deux images.
//   monde visible  → cadre : precharger { search }, passer { etat }, annuler
//   monde en attente → cadre : pret, affiche
//   cadre → monde visible : pret { search } ; cadre → monde en attente : entrer { etat }
//   monde visible → cadre : ici { search } (adresse du monde, pour un rechargement)
const q = new URLSearchParams(location.search);
let dansCadre = false;
try { dansCadre = window.parent !== window && q.has('cadre') && window.parent.location.origin === location.origin; } catch { dansCadre = false; }
const ecoute = {};
const post = (m) => { try { window.parent.postMessage({ cadre: 1, ...m }, location.origin); } catch { /* cadre parti */ } };
if (dansCadre) {
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== window.parent || e.data?.cadre !== 1) return;
    for (const fn of ecoute[e.data.t] ?? []) fn(e.data);
  });
}

export const cadre = {
  enCadre: dansCadre,
  // chargé caché, derrière le monde visible : pas de réseau, pas de son, et la
  // boucle s'arrête dès que le monde est prêt
  enAttente: dansCadre && q.get('cadre') === 'attente',
  pause: false,
  suivante: null, // monde demandé, qui se charge derrière (boiteNoire.js)
  precharger: (search) => { cadre.suivante = search || 'Lyon'; post({ t: 'precharger', search }); },
  annuler: () => { cadre.suivante = null; post({ t: 'annuler' }); },
  passer: (etat) => { cadre.avantPasser?.(); post({ t: 'passer', etat }); },
  pret: () => post({ t: 'pret' }),
  affiche: () => post({ t: 'affiche' }),
  sur: (t, fn) => { (ecoute[t] ??= []).push(fn); },
  // document qui porte le plein écran (celui du cadre : une iframe retirée en sortirait)
  doc: () => { try { return dansCadre ? window.parent.document : document; } catch { return document; } },
};
// le cadre retient l'adresse du monde visible (un rechargement y revient)
if (dansCadre && q.get('cadre') !== 'attente') {
  const a = new URLSearchParams(location.search); a.delete('cadre');
  post({ t: 'ici', search: a.toString() ? `?${a}` : '' });
}

// UN VIEUX CADRE (29/12/2026) : le serveur servait monde.html « pour un an » ; les appareils venus entre le 19 et le 29 gardaient leur
// première version, sans rien de ce qui a suivi (mémoire rendue par la page quittée, vol à part). Le jeu, lui, est toujours à jour : c'est
// lui qui va chercher le bon cadre et recharge, une fois.
export const CADRE_ATTENDU = 2;
export async function cadreAJour() {
  try {
    if (!dansCadre || q.get('cadre') === 'attente' || window.parent.CADRE >= CADRE_ATTENDU || sessionStorage.getItem('lyon_cadre_maj')) return true;
    sessionStorage.setItem('lyon_cadre_maj', '1'); const t = await (await fetch(window.parent.location.href, { cache: 'reload' })).text(); if (!t.includes(`CADRE = ${CADRE_ATTENDU}`)) return true;
    window.parent.location.reload(); return false;
  } catch { return true; }
}
