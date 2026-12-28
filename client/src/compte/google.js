// BOUTON GOOGLE (Google Identity Services) : dessiné par Google, chargé seulement quand un panneau de compte s'ouvre et
// si le jeu a un identifiant (shared/compte-config.js). Le jeton rendu part au serveur, qui le vérifie (jetonGoogle.js).
import { apiFetch } from '../state.js';
import { EN } from '../i18n.js';

let config = null, script = null, suite = null, pret = false;
const horsNavigateur = () => Boolean(window.lyonDesktop) || new URLSearchParams(location.search).has('steam'); // (Google refuse les fenêtres embarquées)
async function identifiant() { if (horsNavigateur()) return null; config ??= apiFetch('/compte').catch(() => { config = null; return {}; }); return (await config)?.google ?? null; }
const charger = () => (script ??= new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = ok; s.onerror = () => { script = null; s.remove(); ko(new Error('Google injoignable')); }; document.head.append(s); }));

/** pose le bouton dans `hote` ; `surJeton(jeton)` quand le joueur a choisi son compte. Rend faux s'il n'y a pas de bouton. */
export async function boutonGoogle(hote, surJeton, texte = 'continue_with') {
  const id = await identifiant(); if (!id || !hote.isConnected) return false;
  try { await charger(); } catch { return false; }
  const g = window.google?.accounts?.id; if (!g || !hote.isConnected) return false;
  suite = surJeton; if (!pret) { g.initialize({ client_id: id, callback: (r) => suite?.(r.credential), ux_mode: 'popup', auto_select: false }); pret = true; }
  hote.replaceChildren(); g.renderButton(hote, { theme: 'filled_black', size: 'large', shape: 'pill', text: texte, locale: EN ? 'en' : 'fr', width: Math.min(300, hote.clientWidth || 280) }); return true;
}
export const envoyerJeton = (jeton, plus = {}) => apiFetch('/google', { method: 'POST', body: JSON.stringify({ jeton, ...plus }) });
