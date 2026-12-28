import { state } from '../state.js';
import { audio } from '../audio.js';
import { poserSilhouette } from './silhouettes.js';

// ROUE DES ARMES (28/12/2026, demande de Polo) : tout l'arsenal en anneau, l'arme choisie prend la place de celle
// qu'on tient (player/paire.js).
//  - tactile : garder le doigt sur le bouton d'armes, glisser vers une arme, relâcher ;
//  - clavier : 2 maintenu + la souris ; manette : Y maintenu + stick droit.
// RELÂCHÉE EN SON CENTRE, elle lance l'inspection de l'arme en main : un appui long, et c'est tout.
const MORT = 30;
export function createRoueArmes({ weapon, libre }) {
  const el = document.createElement('div');
  el.id = 'roue-armes'; el.className = 'hidden'; el.dataset.noi18n = '';
  el.innerHTML = '<div class="ra-anneau"></div><div class="ra-coeur"><canvas></canvas><b></b><span></span></div>';
  document.body.appendChild(el);
  const anneau = el.querySelector('.ra-anneau'), nom = el.querySelector('b'), sous = el.querySelector('span'), grande = el.querySelector('.ra-coeur canvas');
  let ouverte = false, ids = [], btns = [], sel = -1, vx = 0, vy = 0;
  const EN = () => document.documentElement.lang === 'en', T = (f, e) => (EN() ? e : f);
  function montrer(n) {
    if (n === sel && nom.textContent) return; sel = n;
    btns.forEach((b, i) => b.classList.toggle('on', i === n));
    const id = ids[n] ?? weapon.id, w = weapon.inventory.find((x) => x.id === id);
    nom.textContent = w?.nom ?? '';
    sous.textContent = n >= 0 ? T('Relâche pour la prendre', 'Release to take it') : state.weaponEquipped ? T('Relâche : inspecter', 'Release: inspect') : T('Relâche : la sortir', 'Release: draw it');
    poserSilhouette(grande, id);
    if (n >= 0) navigator.vibrate?.(8);
  }
  function viser(x, y, seuil = MORT) {
    if (!ouverte) return; if (Math.hypot(x, y) < seuil || !ids.length) return montrer(-1);
    const N = ids.length; montrer(((Math.round((Math.atan2(x, -y) / (Math.PI * 2)) * N) % N) + N) % N);
  }
  function ouvrir() {
    if (ouverte || !libre()) return false;
    ids = weapon.arsenal; const N = ids.length, paire = weapon.paireIds; if (!N) return false;
    el.style.setProperty('--n', Math.max(8, N));
    anneau.replaceChildren(...ids.map((id, i) => {
      const a = (i / N) * Math.PI * 2, b = document.createElement('button'), c = document.createElement('canvas'), p = paire.indexOf(id);
      b.style.setProperty('--x', Math.sin(a).toFixed(4)); b.style.setProperty('--y', (-Math.cos(a)).toFixed(4)); b.setAttribute('aria-label', id);
      b.append(c); poserSilhouette(c, id); if (p >= 0) { const r = document.createElement('i'); r.textContent = p + 1; b.append(r); }
      { const m = weapon.pierreDe?.(id) ?? -1; if (m >= 0) { const e = document.createElement('em'); e.className = `ra-pierre m${m}`; b.append(e); } } // pierre sertie
      if (id === weapon.id && state.weaponEquipped) b.classList.add('enmain'); b.dataset.n = i; return b;
    }));
    btns = [...anneau.children]; ouverte = true; vx = vy = 0; sel = -2; nom.textContent = ''; montrer(-1);
    el.classList.remove('hidden'); state.roue = api; weapon.setTrigger(false); navigator.vibrate?.(14); audio.geste?.('cartouche', 0.4, 1.3);
    return true;
  }
  function fermer() { if (!ouverte) return; ouverte = false; el.classList.add('hidden'); if (state.roue === api) state.roue = null; }
  function valider(n = sel) {
    if (!ouverte) return; fermer();
    if (n >= 0) weapon.equip(ids[n]); else if (state.weaponEquipped) weapon.inspecter(); else weapon.toggle(true);
  }
  const relacher = () => valider();
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const b = e.target.closest?.('button'); if (b) valider(Number(b.dataset.n)); else fermer(); });
  for (const t of ['touchstart', 'touchmove', 'touchend']) el.addEventListener(t, (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
  window.addEventListener('mousemove', (e) => {
    if (!ouverte || !document.pointerLockElement) return; e.stopImmediatePropagation();
    vx += e.movementX; vy += e.movementY; const d = Math.hypot(vx, vy); if (d > 120) { vx *= 120 / d; vy *= 120 / d; }
    viser(vx, vy);
  }, true);
  window.addEventListener('mousedown', (e) => { if (!ouverte || !document.pointerLockElement) return; e.stopImmediatePropagation(); e.preventDefault(); if (e.button === 0) valider(); else fermer(); }, true);
  window.addEventListener('keydown', (e) => { if (ouverte && e.code === 'Escape') { e.stopImmediatePropagation(); fermer(); } }, true);
  const api = { ouvrir, fermer, valider, relacher, viser, update() { if (ouverte && !libre()) fermer(); }, get ouverte() { return ouverte; }, get choix() { return ids[sel] ?? null; } };
  state.roueArmes = api;
  return api;
}
