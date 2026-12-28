// LA PROGRESSION SUIT LE COMPTE (shared/sauvegarde.js dit quoi et comment réunir). Le jeu continue de lire et d'écrire
// localStorage ; ici on le réunit avec le compte : AVANT de charger le jeu (demarrage.js), puis toutes les 20 s et en
// quittant. Hors ligne ou serveur muet : on joue avec ce qu'il y a sur l'appareil, rien n'est perdu.
import { duJoueur, propre } from '../../../shared/sauvegarde.js';

const A_QUI = 'lyon_sauve_de', DATES = 'lyon_sauve_t';
const lire = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, poser = (k, v) => { try { localStorage.setItem(k, v); } catch { /* navigation privée ou plein */ } };
export const authGardee = () => lire('vibevps_auth', null);

let envoye = {}; // clé → dernière valeur connue du compte
/** le sac de l'appareil ; une valeur changée depuis le dernier envoi est datée de maintenant */
function sacLocal() {
  const T = lire(DATES, {}), sac = {}, t = Date.now(), vierge = !Object.keys(T).length; let neuf = false;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i); if (!duJoueur(k)) continue; const s = localStorage.getItem(k);
      if (T[k]?.[0] !== s.length || T[k]?.[1] !== hache(s)) { T[k] = [s.length, hache(s), vierge ? 1 : t]; neuf = true; } // (premier relevé : date inconnue, le choix du compte l'emporte)
      sac[k] = { s, t: T[k][2] };
    }
  } catch { return {}; }
  if (neuf) poser(DATES, JSON.stringify(T)); return propre(sac);
}
function hache(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
function vider() { try { for (const k of Object.keys(localStorage)) if (duJoueur(k)) localStorage.removeItem(k); localStorage.removeItem(DATES); } catch { /* rien */ } envoye = {}; }
/** pose le sac du compte sur l'appareil → vrai si quelque chose a changé */
function appliquer(sac) {
  let change = false; const T = lire(DATES, {});
  for (const [k, { s, t }] of Object.entries(propre(sac))) { if (localStorage.getItem(k) !== s) { poser(k, s); change = true; } T[k] = [s.length, hache(s), t]; envoye[k] = s; }
  poser(DATES, JSON.stringify(T)); return change;
}
const envoyer = (auth, sac, plus = {}) => fetch('/api/me/save', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` }, body: JSON.stringify({ sac }), ...plus });

/** réunit l'appareil et le compte → vrai si l'appareil a reçu du neuf. Un AUTRE joueur sur le même appareil repart de son
 *  compte à lui, sauf `apporter` : le joueur d'avant n'avait ni code ni Google, sa progression serait perdue. */
export async function reunirAvecLeCompte(auth, { delai = 2500, apporter = false } = {}) {
  if (!auth?.token) return false;
  const de = localStorage.getItem(A_QUI), autre = Boolean(de && de !== auth.id) && !apporter, avait = autre && Object.keys(sacLocal()).length > 0;
  if (autre) vider();
  poser(A_QUI, auth.id);
  try {
    const r = await envoyer(auth, sacLocal(), { signal: AbortSignal.timeout(delai) }); if (!r.ok) return avait;
    return appliquer((await r.json()).sac) || avait;
  } catch { return avait; }
}
/** envoie ce qui a changé (`partir` : la page se ferme) */
export async function pousser(auth = authGardee(), partir = false) {
  if (!auth?.token || localStorage.getItem(A_QUI) !== auth.id) return;
  const sac = sacLocal(), diff = Object.fromEntries(Object.entries(sac).filter(([k, v]) => envoye[k] !== v.s)); if (!Object.keys(diff).length) return;
  try { const r = await envoyer(auth, diff, partir ? { keepalive: true } : { signal: AbortSignal.timeout(8000) }); if (r.ok) for (const [k, v] of Object.entries(diff)) envoye[k] = v.s; } catch { /* au prochain tour */ }
}
export function tenirAJour() {
  setInterval(() => { if (!document.hidden) pousser(); }, 20_000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pousser(undefined, true); });
  addEventListener('pagehide', () => pousser(undefined, true));
}
