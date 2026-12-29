// PETITE FENÊTRE quand on change la qualité d'image À LA MAIN (29/12/2026, demande de Polo) : ce qui aide vraiment, c'est de fermer ses
// onglets et de mettre son navigateur à jour. Elle ne bloque rien, se ferme au doigt ou toute seule. Jamais pour un changement automatique.
import { EN } from '../i18n.js';
const T = (fr, en) => (EN ? en : fr), DUREE = 9000;
let d = null, minuterie = 0;
export function conseilQualite(label) {
  if (window.lyonDesktop) return; // (version Steam : ni onglets ni navigateur)
  const nav = /Edg\//.test(navigator.userAgent) ? 'Edge' : /SamsungBrowser/.test(navigator.userAgent) ? 'Samsung Internet' : /Firefox/.test(navigator.userAgent) ? 'Firefox' : /Chrome|CriOS/.test(navigator.userAgent) ? 'Chrome' : T('de ton navigateur', 'browser');
  fermer(); d = document.createElement('div'); d.id = 'conseil-qualite'; d.dataset.noi18n = ''; d.setAttribute('role', 'status');
  d.style.cssText = 'position:fixed;left:50%;top:max(16px,env(safe-area-inset-top));transform:translateX(-50%);z-index:2000;box-sizing:border-box;width:min(400px,calc(100vw - 24px));padding:14px 52px 14px 16px;border-radius:12px;border:1px solid rgba(127,216,255,.45);background:rgba(8,14,26,.95);color:#e6f1f8;font:500 14px/1.45 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.45)';
  const t = document.createElement('div'), p = document.createElement('div'), b = document.createElement('button'); t.style.cssText = 'font-weight:700;margin-bottom:4px'; t.textContent = T(`🖥️ Qualité : ${label}`, `🖥️ Quality: ${label}`);
  p.textContent = T(`Pour que ce soit plus fluide, pense à fermer tes autres onglets ${nav} et à mettre ton navigateur à jour.`, `For a smoother game, close your other ${nav} tabs and keep your browser up to date.`);
  b.type = 'button'; b.textContent = '✕'; b.setAttribute('aria-label', T('Fermer', 'Close')); b.style.cssText = 'position:absolute;right:4px;top:4px;width:44px;height:44px;border:0;background:none;color:inherit;font-size:16px;cursor:pointer';
  for (const n of ['touchstart', 'pointerdown', 'mousedown']) d.addEventListener(n, (e) => e.stopPropagation(), { passive: true }); // (le doigt posé ici ne tourne pas la caméra)
  b.addEventListener('click', (e) => { e.stopPropagation(); fermer(); }); d.append(t, p, b); document.body.append(d); minuterie = setTimeout(fermer, DUREE);
}
function fermer() { clearTimeout(minuterie); d?.remove(); d = null; }
