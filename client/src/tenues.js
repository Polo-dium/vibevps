// LA TENUE DU JOUEUR : ce qu'il porte, ce qu'il a gagné, le panneau pour en changer (shared/tenues.js). Le corps
// (world/selfBody.js, killcam.js), les bras de la première personne (player/mains.js) et les autres joueurs
// (`tn`, player/remotes.js) suivent. Gardé avec le compte (shared/sauvegarde.js) : `lyon_tenue`, `lyon_tenues`.
import { TENUES, codeTenue, tenueDe, silence, SILENCE } from '../../shared/tenues.js';
import { state } from './state.js';
import { porterMains } from './player/mains.js';
import { garderVisage } from './world/avatars.js';
import { ouvrirChoix } from './ui/choix.js';

for (const t of TENUES) if (!t.boutique) garderVisage(t.avatar);
const lire = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* navigation privée */ } };
const gagnees = new Set(['soldat', ...lire('lyon_tenues', [])]), suivent = new Set();
state.tenue = gagnees.has(lire('lyon_tenue', 'soldat')) ? codeTenue(lire('lyon_tenue', 'soldat')) : 0;

export const tenue = () => tenueDe(state.tenue);
/** `fn(tenue)` à chaque changement */
export const suivreTenue = (fn) => { suivent.add(fn); };
export const mainsDeLaTenue = () => porterMains(tenue().mains === null ? null : tenue().avatar);

export function createTenues(ctx, { notify, reward = null }) {
  function porter(id) {
    const c = codeTenue(id); if (!gagnees.has(id) || c === state.tenue) return false;
    state.tenue = c; ecrire('lyon_tenue', id); mainsDeLaTenue(); for (const f of suivent) f(tenue()); return true;
  }
  function gagner(id) {
    if (gagnees.has(id)) return false; gagnees.add(id); ecrire('lyon_tenues', [...gagnees]);
    const t = tenueDe(codeTenue(id)); if (!t.sobre) reward?.();
    notify(`${t.gagne} Change de tenue dans le menu, page Sac (ou touche N).`, 9000); return true;
  }
  const offrir = (id) => { if (!gagnees.has(id)) { gagnees.add(id); ecrire('lyon_tenues', [...gagnees]); } }; // (friperie : sans annonce)
  function ouvrir() {
    ouvrirChoix({ titre: 'Ta tenue', texte: TENUES.filter((t) => !t.boutique && !gagnees.has(t.id)).map((t) => `🔒 ${t.nom} : ${t.comment}`).concat(TENUES.some((t) => t.boutique && !gagnees.has(t.id)) ? ['👗 D’autres vêtements à la Friperie des Pentes, tout près de la place Bellecour'] : []).join('\n') || 'Tout le monde te voit dans cette tenue.', annuler: 'Fermer',
      options: TENUES.filter((t) => gagnees.has(t.id)).map((t) => ({ label: `${t.emoji} ${t.nom}${t === tenue() ? ' (sur toi)' : ''}`, action: () => { if (porter(t.id)) notify(`Tenue : ${t.nom}.`); } })) });
  }
  window.addEventListener('lyon:tenue', ouvrir);

  // la minute de silence, île du Souvenir
  let t = 0, px = 0, pz = 0, relu = 0; const mot = document.createElement('div');
  mot.id = 'minute-silence'; mot.style.cssText = 'position:fixed;left:50%;bottom:16%;transform:translateX(-50%);color:#eef3f6;font:500 15px/1.4 system-ui,sans-serif;text-shadow:0 1px 3px #000;opacity:0;transition:opacity 1.2s;pointer-events:none;z-index:20;text-align:center'; document.body.append(mot);
  const tic = (dt) => {
    if (gagnees.has('poilu')) { mot.style.opacity = 0; return; }
    const S = ctx.sentinelles?.find((s) => s.nom === 'poilu'), p = ctx.playerPos?.(); if (!S || !p) return;
    const v = Math.hypot(p.x - px, p.z - pz) / Math.max(dt, 1e-3); px = p.x; pz = p.z;
    const libre = !state.weaponEquipped && !state.driving && !state.emote && !state.boombox;
    t = silence(t, dt, { d: Math.hypot(p.x - S.x, p.z - S.z), v, arme: !libre });
    mot.style.opacity = t > 3 ? 0.9 : 0; if (t > 3 && (relu -= dt) <= 0) { relu = 0.5; mot.textContent = `Minute de silence — ${Math.max(0, Math.ceil(SILENCE.duree - t))} s`; }
    if (t >= SILENCE.duree) { t = 0; gagner('poilu'); }
  };
  if (!gagnees.has('poilu')) ctx.updatables.push(tic);
  ctx.tenues = { porter, gagner, offrir, ouvrir, gagnees, tic, get tenue() { return tenue(); } };
  return ctx.tenues;
}
