import { state } from '../state.js';
import { EMOTES } from '../../../shared/emotes.js';

// ROUE DES EMOTES (24/12/2026) — un même anneau pour tous :
//  - tactile : garder le doigt sur 😜 et le glisser vers un geste, ou toucher 😜 puis le geste ;
//  - clavier : 3 maintenu + la souris, puis relâcher ; ou 3, puis un chiffre ou un clic ;
//  - manette : croix gauche + stick droit, relâcher (ou A).
// Le regard et le tir sont en pause tant qu'elle est ouverte, pas le déplacement.
const N = EMOTES.length - 1, MORT = 34; // px à parcourir avant de choisir
export function createRoue({ choisir }) {
  const el = document.createElement('div');
  el.id = 'roue';
  el.className = 'hidden';
  el.innerHTML = `<div class="roue-anneau">${EMOTES.slice(1).map((e, i) => {
    const a = (i / N) * Math.PI * 2;
    return `<button data-n="${i + 1}" style="--x:${Math.sin(a).toFixed(4)};--y:${(-Math.cos(a)).toFixed(4)}"><b>${e.emoji}</b><i>${i + 1}</i></button>`;
  }).join('')}<div class="roue-coeur"><b></b><span></span></div></div>`;
  document.body.appendChild(el);
  const btns = [...el.querySelectorAll('button')], nom = el.querySelector('.roue-coeur span'), gros = el.querySelector('.roue-coeur b');
  let ouverte = false, sel = 0, vx = 0, vy = 0;
  function montrer(n) {
    if (n === sel && nom.textContent) return;
    sel = n;
    btns.forEach((b, i) => b.classList.toggle('on', i + 1 === n));
    gros.textContent = n ? EMOTES[n].emoji : '✕';
    nom.textContent = n ? EMOTES[n].nom : 'Choisis un geste';
    if (n) navigator.vibrate?.(8);
  }
  // direction (repère écran) → geste
  function viser(x, y, seuil = MORT) {
    if (Math.hypot(x, y) < seuil) return montrer(0);
    montrer(((Math.round((Math.atan2(x, -y) / (Math.PI * 2)) * N) + N) % N) + 1);
  }
  function ouvrir() { if (ouverte) return; ouverte = true; vx = vy = 0; nom.textContent = ''; montrer(0); el.classList.remove('hidden'); state.roue = api; }
  function fermer() { if (!ouverte) return; ouverte = false; el.classList.add('hidden'); state.roue = null; }
  function valider(n = sel) { fermer(); if (n) choisir(n); }
  // doigt ou touche relâchés : sur un geste → on le fait ; au centre → elle reste ouverte, on touche
  const relacher = () => { if (ouverte && sel) valider(); };
  // (toucher un geste, ou à côté pour fermer)
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    const b = e.target.closest?.('button');
    if (b) valider(Number(b.dataset.n)); else fermer();
  });
  for (const t of ['touchstart', 'touchmove', 'touchend']) el.addEventListener(t, (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
  // souris capturée par le jeu : ses mouvements visent la roue au lieu de tourner la tête
  window.addEventListener('mousemove', (e) => {
    if (!ouverte || !document.pointerLockElement) return;
    e.stopImmediatePropagation();
    vx += e.movementX; vy += e.movementY;
    const d = Math.hypot(vx, vy); if (d > 120) { vx *= 120 / d; vy *= 120 / d; }
    viser(vx, vy);
  }, true);
  window.addEventListener('mousedown', (e) => {
    if (!ouverte || !document.pointerLockElement) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (e.button === 0 && sel) valider(); else fermer();
  }, true);
  window.addEventListener('keydown', (e) => {
    if (!ouverte) return;
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
    if (e.repeat && n) { e.stopImmediatePropagation(); return; } // (la touche 3 tenue)
    if (n && EMOTES[n]) { e.stopImmediatePropagation(); e.preventDefault(); valider(Number(n)); }
    else if (e.code === 'Escape') { e.stopImmediatePropagation(); fermer(); }
  }, true);
  const api = { ouvrir, fermer, valider, relacher, viser, get ouverte() { return ouverte; }, get choix() { return sel; } };
  return api;
}
