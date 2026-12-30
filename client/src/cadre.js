// PASSAGE D'UN MONDE À L'AUTRE SANS ÉCRAN DE CHARGEMENT (19/12/2026, Polo :
// « un tunnel dans lequel on puisse rouler… pas un chargement qui ressemble à
// un tunnel »). Chaque monde reste une page à part ; la page d'accueil
// `monde.html` (le « cadre ») en tient une visible et, pendant qu'on roule
// dans le tunnel, charge la suivante dans une seconde iframe cachée. Quand
// elle est prête, la voiture y est reposée au même endroit du tube, à la même
// vitesse, et les deux pages sont échangées entre deux images.
//   monde visible  → cadre : precharger { search, session }, passer { etat }, annuler
//   monde en attente → cadre : pret, affiche
//   cadre → monde visible : pret { search } ; cadre → monde en attente : entrer { etat }
//   monde visible → cadre : ici { search, isole } (adresse du monde, pour un rechargement) ; plein { on }
//   cadre → monde visible : isole { ok } = le monde demandé se construit dans son propre processus, sans rien figer ici
const q = new URLSearchParams(location.search);
let dansCadre = false;
// (un monde isolé — voir monde.html — n'a pas le droit de regarder le cadre : on lit d'où il vient)
try { dansCadre = window.parent !== window && q.has('cadre') && (location.ancestorOrigins?.length ? location.ancestorOrigins[0] === location.origin : window.parent.location.origin === location.origin); } catch { dansCadre = false; }
if (q.has('iso')) { q.delete('iso'); try { history.replaceState(null, '', `${location.pathname}?${q}${location.hash}`); } catch { /* rien */ } } // (affaire du cadre : ne doit pas passer dans l'adresse du monde suivant)
// (deux processus : ce que la page d'avant vient de ranger dans sessionStorage n'y est pas toujours arrivé ; elle nous l'envoie avec l'adresse)
if (dansCadre && window.name) { try { for (const [k, v] of Object.entries(JSON.parse(window.name))) sessionStorage.setItem(k, v); } catch { /* rien de rangé */ } window.name = ''; }
const ISOLE = !!window.crossOriginIsolated; let plein = false;
const ecoute = {};
const post = (m) => { try { window.parent.postMessage({ cadre: 1, ...m }, location.origin); } catch { /* cadre parti */ } };
if (dansCadre) {
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== window.parent || e.data?.cadre !== 1) return;
    for (const fn of ecoute[e.data.t] ?? []) fn(e.data);
  });
}

// le plein écran du cadre, demandé par message quand on ne peut pas y toucher
const LOIN = { get fullscreenElement() { return plein ? this : null; }, documentElement: { requestFullscreen: async () => post({ t: 'plein', on: 1 }) }, exitFullscreen: async () => post({ t: 'plein', on: 0 }) };

export const cadre = {
  enCadre: dansCadre,
  // chargé caché, derrière le monde visible : pas de réseau, pas de son, et la
  // boucle s'arrête dès que le monde est prêt
  enAttente: dansCadre && q.get('cadre') === 'attente',
  pause: false,
  suivante: null, // monde demandé, qui se charge derrière (boiteNoire.js)
  precharger: (search) => { cadre.suivante = search || 'Lyon'; let session = {}; try { session = { ...sessionStorage, lyon_voyage: '1' }; } catch { /* privé */ } post({ t: 'precharger', search, session: JSON.stringify(session) }); },
  annuler: () => { cadre.suivante = null; post({ t: 'annuler' }); },
  passer: (etat) => { cadre.avantPasser?.(); post({ t: 'passer', etat }); },
  pret: () => post({ t: 'pret' }),
  affiche: () => post({ t: 'affiche' }),
  sur: (t, fn) => { (ecoute[t] ??= []).push(fn); },
  // document qui porte le plein écran (celui du cadre : une iframe retirée en sortirait)
  doc: () => { try { if (dansCadre) return window.parent.document ?? LOIN; } catch { return LOIN; } return document; },
};
// le cadre retient l'adresse du monde visible (un rechargement y revient)
if (dansCadre && q.get('cadre') !== 'attente') {
  const a = new URLSearchParams(location.search); a.delete('cadre');
  post({ t: 'ici', search: a.toString() ? `?${a}` : '', isole: ISOLE });
} else if (dansCadre) post({ t: 'isole', isole: ISOLE });
// (la page cachée dit où elle en est ; la boîte noire du monde visible le note sur chaque image figée)
if (cadre.enAttente) try { const ch = new BroadcastChannel('lyon-attente'); let dit = null; const h = setInterval(() => { const e = cadre.entre ? '' : cadre.etape?.() ?? (window.__etapes?.at(-1)?.[0] ?? 'début').replace(/…/g, ''); if (e !== dit) ch.postMessage(dit = e); if (cadre.entre) { clearInterval(h); ch.close(); } }, 250); } catch { /* absent */ }
cadre.sur('plein', (m) => { plein = !!m.on; });

// UN VIEUX CADRE (29/12/2026) : le serveur servait monde.html « pour un an » ; les appareils venus entre le 19 et le 29 gardaient leur
// première version, sans rien de ce qui a suivi (mémoire rendue par la page quittée, mondes isolés). Le jeu, lui, est toujours à jour : c'est
// lui qui va chercher le bon cadre et recharge, une fois.
export const CADRE_ATTENDU = 2;
export async function cadreAJour() {
  try {
    if (!dansCadre || q.get('cadre') === 'attente' || ISOLE || window.parent.CADRE >= CADRE_ATTENDU || sessionStorage.getItem('lyon_cadre_maj')) return true;
    sessionStorage.setItem('lyon_cadre_maj', '1'); const t = await (await fetch(window.parent.location.href, { cache: 'reload' })).text(); if (!t.includes(`CADRE = ${CADRE_ATTENDU}`)) return true;
    window.parent.location.reload(); return false;
  } catch { return true; }
}
