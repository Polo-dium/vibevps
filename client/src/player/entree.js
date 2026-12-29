// SOURIS OU DOIGT (29/12/2026, Polo sous Samsung DeX : « quand je clique, le bouton blanchit et ça ne fait rien, et la souris ne
// bouge pas le viseur »). Un appareil qui SAIT toucher était traité comme un téléphone pour toujours : boutons qui n'écoutent
// que le doigt, souris jamais capturée. Pareil pour un PC à écran tactile. Désormais `IS_TOUCH` dit ce qu'on utilise EN CE
// MOMENT (liaison vivante : à lire au moment de s'en servir, jamais à recopier dans une constante) : la première souris qui
// bouge bascule, le premier doigt posé rebascule.
//   TACTILE : l'appareil a un écran tactile (les boutons existent) · MOBILE : téléphone ou tablette (budgets de rendu)
const mm = (q) => !!globalThis.matchMedia?.(q).matches, CLE = 'lyon_souris', lire = () => { try { return localStorage.getItem(CLE) === '1'; } catch { return false; } };
const banc = navigator.webdriver && !new URLSearchParams(location.search).has('souris'); // (les bancs tactiles cliquent à la souris)
/** PUR (tools/test-entree.mjs) */
export function deduire({ grossier, touche, fin, ua, memo }) {
  const tactile = grossier || touche, mobile = grossier || (touche && !/Windows|CrOS|Macintosh/.test(ua));
  return { tactile, mobile, doigt: tactile && !(memo || (!mobile && fin)) };
}
const D = deduire({ grossier: mm('(pointer: coarse)'), touche: 'ontouchstart' in window, fin: mm('(pointer: fine)'), ua: navigator.userAgent, memo: !banc && lire() });
export const TACTILE = D.tactile, MOBILE = D.mobile;
export let IS_TOUCH = banc ? D.tactile : D.doigt;

const marquer = () => document.body?.classList.toggle('souris', TACTILE && !IS_TOUCH);
export function passer(souris) {
  if (!TACTILE || IS_TOUCH === !souris) return;
  IS_TOUCH = !souris; marquer(); try { if (souris) localStorage.setItem(CLE, '1'); else localStorage.removeItem(CLE); } catch { /* navigation privée */ }
}
if (TACTILE) {
  marquer();
  if (!banc) {
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) passer(true); }, { capture: true, passive: true });
    addEventListener('pointerdown', (e) => passer(e.pointerType === 'mouse'), { capture: true, passive: true });
  }
  // LES BOUTONS FAITS POUR LE DOIGT (☰, carte, courses…) reçoivent la souris comme un doigt. S'ils arrêtent le toucher, le clic
  // qui suit est avalé, exactement comme le fait le navigateur.
  let cible = null, avale = false;
  const envoyer = (type, e) => {
    if (typeof TouchEvent !== 'function' || typeof Touch !== 'function') return true;
    const t = new Touch({ identifier: 9001, target: cible, clientX: e.clientX, clientY: e.clientY, pageX: e.pageX, pageY: e.pageY, screenX: e.screenX, screenY: e.screenY }), fin = type === 'touchend';
    return cible.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, composed: true, touches: fin ? [] : [t], targetTouches: fin ? [] : [t], changedTouches: [t] }));
  };
  addEventListener('mousedown', (e) => {
    cible = null; avale = false; const q = e.target; if (IS_TOUCH || e.button || document.pointerLockElement || !(q instanceof Element) || q.closest('canvas, input, textarea, select, iframe')) return;
    cible = q; avale = !envoyer('touchstart', e);
  }, true);
  addEventListener('mousemove', (e) => { if (cible) envoyer('touchmove', e); }, { capture: true, passive: true });
  addEventListener('mouseup', (e) => { if (!cible) return; if (!envoyer('touchend', e)) avale = true; cible = null; }, true);
  addEventListener('click', (e) => { if (!avale || !e.isTrusted) return; avale = false; e.preventDefault(); e.stopImmediatePropagation(); }, true);
}
