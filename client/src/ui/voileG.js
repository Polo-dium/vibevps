// VOILE DU PILOTE (player/chargeG.js) : les couleurs s'en vont, la vue se resserre en
// tunnel, puis le noir ; rouge quand la charge est négative. Un calque posé sur
// l'image, sous le HUD et les boutons ; retiré de l'affichage dès qu'il ne sert plus.
import { voile } from '../player/chargeG.js';

let gris = null, noir = null, dernier = '';
function creer() {
  const calque = (z, css) => { const d = document.createElement('div'); d.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:${z};display:none;${css}`; document.body.append(d); return d; };
  gris = calque(4, 'background:#808080;mix-blend-mode:saturation');
  noir = calque(5, ''); noir.id = 'voile-g';
}
/** p : le pilote (creerPilote), ou null pour tout retirer */
export function voileG(p) {
  if (!p && !noir) return;
  const v = p && voile(p);
  if (!v || (v.gris < 0.02 && v.rouge < 0.02 && v.noir < 0.01)) { if (dernier) { gris.style.display = noir.style.display = 'none'; dernier = ''; } return; }
  if (!noir) creer();
  const r0 = Math.round(v.rayon * 78 - 14), a = Math.min(1, v.gris * 0.5 + v.noir + (1 - v.rayon) * 0.75), k = (n) => n.toFixed(2);
  const fond = [`radial-gradient(ellipse 72% 78% at 50% 48%, rgba(0,0,0,${k(v.noir)}) ${Math.max(0, r0)}%, rgba(0,0,0,${k(Math.max(v.noir, a * 0.8))}) ${r0 + 32}%, rgba(0,0,0,${k(a)}) ${r0 + 58}%)`];
  if (v.rouge > 0.02) fond.push(`radial-gradient(ellipse 80% 85% at 50% 50%, rgba(150,8,4,${k(v.rouge * 0.35)}) 20%, rgba(120,4,2,${k(v.rouge * 0.8)}) 100%)`);
  const css = fond.join(',');
  if (css === dernier) return;
  dernier = css; noir.style.background = css; noir.style.display = 'block';
  gris.style.display = v.gris > 0.02 ? 'block' : 'none'; gris.style.opacity = k(v.gris * 0.9);
}
