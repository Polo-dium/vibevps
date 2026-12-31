// LA SAUVEGARDE DU COMPTE (28/12/2026, demande de Polo : « mettre ça sur les comptes des joueurs… harmoniser ») — PUR,
// lu par le client (compte/sauvegarde.js) ET le serveur (comptes.js). Le jeu garde sa progression dans localStorage ;
// ici, pour chaque clé qui appartient au JOUEUR, la façon de réunir deux versions sans rien perdre. Ce qui dépend de
// l'APPAREIL (qualité, champ de vision, touches, disposition tactile, langue…) n'y est pas : ça reste où c'est.
// UNE NOUVELLE PROGRESSION gardée dans localStorage = une ligne dans REGLES (tools/test-sauvegarde.mjs le vérifie).
//   sac = { clé: { s: valeur telle que dans localStorage, t: date du dernier changement } }
const lire = (s) => { try { return JSON.parse(s); } catch { return null; } }, obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
const INTERDITS = new Set(['__proto__', 'constructor', 'prototype']), nb = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const cles = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !INTERDITS.has(k)).slice(0, 400);

const union = (a, b) => JSON.stringify([...new Set([...[lire(a)].flat(), ...[lire(b)].flat()].filter((x) => typeof x === 'string' || typeof x === 'number'))].slice(0, 600));
const max = (a, b) => (nb(b) > nb(a) ? b : a);
const parCle = (f) => (a, b) => { const A = obj(lire(a)), B = obj(lire(b)); return JSON.stringify(Object.fromEntries(cles(A, B).map((k) => [k, !(k in A) ? B[k] : !(k in B) ? A[k] : f(A[k], B[k])]))); };
const plusHaut = parCle((x, y) => (nb(y) > nb(x) ? y : x)), plusBas = parCle((x, y) => (nb(y) < nb(x) ? y : x));
/** le meilleur record entier, d'après un champ ; sens 1 = le plus grand, −1 = le plus petit (chronos) */
const record = (champ, sens) => (a, b) => { const x = Number(lire(a)?.[champ]), y = Number(lire(b)?.[champ]); return !(x > 0) ? (y > 0 ? b : a) : !(y > 0) ? a : (y - x) * sens > 0 ? b : a; };
/** histoire : la plus avancée, champ après champ */
const avancee = (...champs) => (a, b) => { const A = obj(lire(a)), B = obj(lire(b)); for (const c of champs) { const d = nb(B[c]) - nb(A[c]); if (d) return d > 0 ? b : a; } return a; };
/** compteur du jour : jour le plus récent ; le même jour, on réunit */
const duJour = (jour, reunir) => (a, b) => { const A = lire(a), B = lire(b); if (!A?.[jour]) return B?.[jour] ? b : a; if (!B?.[jour]) return a; return A[jour] === B[jour] ? JSON.stringify(reunir(A, B)) : B[jour] > A[jour] ? b : a; };
const listeMax = (x, y) => Array.from({ length: Math.min(20, Math.max(x?.length ?? 0, y?.length ?? 0)) }, (_, i) => Math.max(nb(x?.[i]), nb(y?.[i])));
const peche = (a, b) => {
  const A = obj(lire(a)), B = obj(lire(b)), x = obj(A.esp), y = obj(B.esp), esp = {};
  for (const k of cles(x, y)) esp[k] = Object.fromEntries(['n', 'cm', 'g'].map((c) => [c, Math.max(nb(x[k]?.[c]), nb(y[k]?.[c]))]));
  return JSON.stringify({ ...A, ...B, n: Math.max(nb(A.n), nb(B.n)), dechets: Math.max(nb(A.dechets), nb(B.dechets)), esp });
};
const gps = (a, b) => { const A = obj(lire(a)), B = obj(lire(b)); return JSON.stringify({ ids: [...new Set([...(A.ids ?? []), ...(B.ids ?? [])])].slice(0, 40), glasses: Boolean(A.glasses || B.glasses) }); };
const recent = null; // un choix : le dernier fait gagne

export const REGLES = [
  [/^lyon_(tenues|gold|musee_midi)$/, union], [/^vibevps_(achievements|pois)$/, union],
  [/^lyon_(guitare|mb_gravi|fleur_couzon|cristaux_lecon|pedalo_canard|drift_best|coco_appel|entracte_v1|arcade_tutorial_v1|hill_v1_[\w-]+_drift)$/, max],
  [/^lyon_(wk|zrec|descentes)$/, plusHaut], [/^lyon_grimpe$/, plusBas],
  [/^lyon_vtt_vue$/, recent], [/^lyon_vtt_[\w-]+$/, record('ms', -1)], [/^lyon_hill_v1_[\w-]+$/, record('ms', -1)],
  [/^lyon_(route_alpes|cote_verdun)(_moto)?$/, record('best', -1)], [/^lyon_bellecour_chamonix(_f1|_moto)?$/, record('best', -1)], [/^lyon_wingsuit$/, record('pts', 1)],
  [/^lyon_foret$/, avancee('r', 'e', 'n')], [/^lyon_fort$/, avancee('acte', 'etape', 'r', 'c')], [/^lyon_peche$/, peche], [/^vibevps_gps_v1:[\w%.-]+$/, gps],
  [/^lyon_contrats$/, duJour('day', (A, B) => ({ ...A, p: listeMax(A.p, B.p) }))],
  [/^lyon_reperes$/, duJour('jour', (A, B) => ({ ...A, l: [...new Set([...(A.l ?? []), ...(B.l ?? [])])].slice(0, 600) }))],
  [/^lyon_rouge$/, duJour('j', (A, B) => ({ ...A, n: Math.max(nb(A.n), nb(B.n)) }))],
  [/^lyon_(tenue|paire|kit|class|mission|radio|radio_avant|route_voiture|moto_vue|wing_vue)$/, recent],
];
export const VALEUR_MAX = 12000, SAC_MAX = 56000; // (octets : un envoi « keepalive » est plafonné à 64 Ko)
export const regleDe = (cle) => REGLES.find(([r]) => r.test(cle)) ?? null;
export const duJoueur = (cle) => typeof cle === 'string' && cle.length <= 80 && Boolean(regleDe(cle));

/** ne garde d'un sac que ce qui se tient : clés connues, textes bornés, dates jamais dans l'avenir */
export function propre(sac, maintenant = Date.now()) {
  const out = {}; let total = 0;
  for (const [k, v] of Object.entries(obj(sac)).slice(0, 200)) {
    if (!duJoueur(k) || typeof v?.s !== 'string' || v.s.length > VALEUR_MAX || (total += k.length + v.s.length + 30) > SAC_MAX) continue;
    out[k] = { s: v.s, t: Math.min(maintenant, Math.max(0, nb(v.t))) };
  }
  return out;
}
/** réunit deux sacs : personne ne perd rien */
export function reunir(A, B) {
  const out = {};
  for (const k of cles(A, B)) {
    const a = A[k], b = B[k]; if (!a || !b) { out[k] = a ?? b; continue; }
    if (a.s === b.s) { out[k] = { s: a.s, t: Math.max(a.t, b.t) }; continue; }
    const f = regleDe(k)?.[1], s = f ? f(a.s, b.s) : b.t > a.t ? b.s : a.s; out[k] = { s, t: Math.max(a.t, b.t) };
  }
  return out;
}
