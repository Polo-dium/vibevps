// TOUT TÉLÉCHARGER (28/12/2026, demande de Polo : « qu'on puisse installer plus de la map ») : les fichiers que le jeu va
// chercher au fil de la partie (personnages, voix, véhicules, musiques) pris d'avance. Ils sont déjà servis « à garder un
// an » : il suffit de les demander une fois, le navigateur les range et le jeu les y trouve sans rien changer. Liste et
// poids : /fichiers.json, écrit à la compilation (vite.config.js). Rien ne part sans qu'on l'ait demandé.
import { ouvrirChoix } from './choix.js';
import { EN } from '../i18n.js';

const CLE = 'lyon_telecharge', T = (fr, en) => (EN ? en : fr), Mo = (o) => Math.max(1, Math.round(o / 1048576));
/** les musiques à part : c'est la moitié du poids */
export const estMusique = (f) => /^\/(radios|music)\//.test(f);
/** ce qu'il reste à prendre, le plus utile d'abord (petits fichiers et ville avant les gros) */
export function resteAPrendre(liste, pris, musique) {
  return liste.filter(([f]) => !pris.has(f) && (musique || !estMusique(f))).sort((a, b) => (estMusique(a[0]) - estMusique(b[0])) || a[1] - b[1]);
}
const lire = () => { try { return new Set(JSON.parse(localStorage.getItem(CLE) ?? '[]')); } catch { return new Set(); } };
const ranger = (s, liste) => { const la = new Set(liste.map(([f]) => f)); try { localStorage.setItem(CLE, JSON.stringify([...s].filter((f) => la.has(f)))); } catch { /* navigation privée */ } };

let enCours = null;
async function prendre(liste, musique) {
  const pris = lire(), file = resteAPrendre(liste, pris, musique), total = file.reduce((n, [, o]) => n + o, 0); let fait = 0, rates = 0, n = 0; const stop = new AbortController(); enCours = stop;
  const el = document.createElement('div'); el.id = 'telecharge'; el.innerHTML = '<span></span><i><b></b></i><button aria-label="Arrêter">✕</button>'; el.lastChild.onclick = () => stop.abort(); document.body.append(el);
  const dire = () => { el.firstChild.textContent = `⬇️ ${Mo(fait)} / ${Mo(total)} Mo`; el.querySelector('b').style.width = `${total ? (100 * fait) / total : 100}%`; }; dire();
  const ouvrier = async () => {
    while (file.length && !stop.signal.aborted) {
      const [f, o] = file.shift(); let recu = 0;
      try {
        const r = await fetch(f, { signal: stop.signal, priority: 'low' }); if (!r.ok) throw new Error(r.status); const flux = r.body?.getReader();
        if (flux) for (;;) { const { done, value } = await flux.read(); if (done) break; const k = Math.min(value.length, o - recu); if (k > 0) { recu += k; fait += k; dire(); } } else await r.arrayBuffer();
        fait += o - recu; pris.add(f); if (++n % 12 === 0) ranger(pris, liste); // (un fichier compressé en route est plus court que son poids)
      } catch { fait -= recu; if (!stop.signal.aborted) rates++; } dire();
    }
  };
  await Promise.all([ouvrier(), ouvrier(), ouvrier()]); ranger(pris, liste); enCours = null; el.remove();
  return { arret: stop.signal.aborted, rates };
}
export async function toutTelecharger(dire = () => {}) {
  if (enCours) return dire(T('Le téléchargement est déjà en route.', 'The download is already running.'));
  let liste = null; try { const r = await fetch('/fichiers.json', { cache: 'no-cache' }); if (r.ok) liste = await r.json(); } catch { /* dit juste après */ }
  if (!Array.isArray(liste)) return dire(T('La liste des fichiers n’est pas joignable, réessaie plus tard.', 'The file list can’t be reached, try again later.'));
  const pris = lire(), poids = (m) => resteAPrendre(liste, pris, m).reduce((n, [, o]) => n + o, 0), ville = poids(false), tout = poids(true);
  if (!tout) return dire(T('✅ Tout est déjà sur ton appareil.', '✅ Everything is already on your device.'));
  const lancer = async (m) => { const r = await prendre(liste, m); dire(r.arret ? T('Téléchargement arrêté : ce qui est pris est gardé.', 'Download stopped: what you have is kept.') : r.rates ? T(`Presque tout est là : ${r.rates} fichiers à reprendre, relance quand tu veux.`, `Almost done: ${r.rates} files left, run it again any time.`) : T('✅ C’est sur ton appareil : moins d’attente en jeu.', '✅ It’s on your device: less waiting in game.')); };
  const mobile = navigator.connection?.type === 'cellular' ? T('\n⚠️ Tu es en données mobiles.', '\n⚠️ You are on mobile data.') : '';
  ouvrirChoix({
    titre: T('⬇️ Tout télécharger', '⬇️ Download everything'), texte: T('Personnages, voix, véhicules : pris d’avance, ils n’arrivent plus au compte-gouttes pendant que tu joues. Ça continue en fond, tu peux jouer. La première image et la construction de la ville, elles, dépendent de ton appareil.', 'Characters, voices, vehicles: taken in advance, they no longer trickle in while you play. It runs in the background, keep playing. The first frame and building the city still depend on your device.') + mobile,
    options: [ville && { label: T(`Le jeu sans la musique (${Mo(ville)} Mo)`, `The game without music (${Mo(ville)} MB)`), action: () => lancer(false) }, { label: ville ? T(`Tout, radios comprises (${Mo(tout)} Mo)`, `Everything, radios included (${Mo(tout)} MB)`) : T(`Les radios et l’album (${Mo(tout)} Mo)`, `Radios and the album (${Mo(tout)} MB)`), action: () => lancer(true) }].filter(Boolean),
  });
}
