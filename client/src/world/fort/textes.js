// LE FORT DES GONES, ce qui s'écrit à l'écran : sous-titres de film, nom du lieu, carton de fin d'acte,
// jauge de verrouillage. Rien d'autre que du DOM, retiré quand il ne sert plus.
import { EN } from '../../i18n.js';

const el = (id, css) => {
  let e = document.getElementById(id);
  if (!e) { e = document.createElement('div'); e.id = id; e.dataset.noi18n = ''; e.style.cssText = `position:fixed;left:0;right:0;pointer-events:none;text-align:center;transition:opacity .35s;opacity:0;font-family:system-ui,sans-serif;${css}`; document.body.append(e); }
  return e;
};
let fin = 0, finLieu = 0;
/** réplique affichée comme au cinéma ; ms = 0 : l'enlever */
export function sousTitre(nom, texte, ms = 0, couleur = '#ffd9a0') {
  const e = el('fort-sous', 'bottom:17%;z-index:38;padding:0 12%;color:#fff;font-size:clamp(15px,2.1vmin + 7px,23px);font-weight:600;line-height:1.35;text-shadow:0 1px 3px #000,0 0 12px #000');
  clearTimeout(fin); if (!ms) { e.style.opacity = 0; return; }
  const b = document.createElement('b'); b.style.color = couleur; b.textContent = `${nom} — `;
  e.replaceChildren(b, texte); e.style.opacity = 1; fin = setTimeout(() => { e.style.opacity = 0; }, ms);
}
export function nomDuLieu(nom) {
  const e = el('fort-lieu', 'top:24%;z-index:30;color:#eef4f2;font-size:clamp(15px,2.2vmin + 6px,24px);font-weight:300;letter-spacing:.28em;text-transform:uppercase;text-shadow:0 1px 6px #000');
  e.textContent = nom; e.style.opacity = 0.92; clearTimeout(finLieu); finLieu = setTimeout(() => { e.style.opacity = 0; }, 2400);
}
/** carton plein écran : « À suivre » */
export function carton(petit, grand, ms = 6500) {
  const e = el('fort-carton', 'top:0;bottom:0;z-index:60;background:#04070a;color:#fff;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:18px;transition:opacity 1.1s');
  const a = document.createElement('div'), b = document.createElement('div');
  a.style.cssText = 'letter-spacing:.42em;font-size:clamp(12px,2vmin,18px);opacity:.75;text-transform:uppercase'; b.style.cssText = 'font-size:clamp(26px,6vmin,58px);font-weight:800;padding:0 6%';
  a.textContent = petit; b.textContent = grand; e.replaceChildren(a, b);
  requestAnimationFrame(() => { e.style.opacity = 1; });
  return new Promise((ok) => setTimeout(() => { e.style.opacity = 0; setTimeout(() => { e.remove(); ok(); }, 1200); }, ms));
}
/** jauge du radar : k de −1 à 1 (0 = dans l'axe), null = la retirer */
export function jauge(k, prises = 0) {
  if (k === null) { document.getElementById('fort-jauge')?.remove(); return; }
  let e = document.getElementById('fort-jauge');
  if (!e) {
    e = document.createElement('div'); e.id = 'fort-jauge';
    e.style.cssText = 'position:fixed;left:50%;bottom:31%;width:min(46vw,340px);margin-left:calc(min(46vw,340px) / -2);height:14px;border-radius:7px;background:rgba(6,16,20,.72);box-shadow:0 0 0 1px rgba(130,220,210,.5);pointer-events:none;z-index:31';
    e.innerHTML = '<i style="position:absolute;left:43%;width:14%;top:0;bottom:0;background:#e2452f;border-radius:4px"></i><i style="position:absolute;top:-5px;bottom:-5px;width:4px;margin-left:-2px;background:#bff7ee;border-radius:2px"></i><span style="position:absolute;top:-24px;left:0;right:0;text-align:center;color:#dff;font:600 13px system-ui"></span>';
    document.body.append(e);
  }
  e.children[1].style.left = `${50 + 50 * k}%`; e.children[2].textContent = `${EN ? 'Lock' : 'Verrouillage'} ${prises}/2`;
}
