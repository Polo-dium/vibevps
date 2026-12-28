// LA CABINE D'ESSAYAGE (28/12/2026) : dans la friperie, la tenue choisie tourne sur l'estrade, devant soi. ◀ ▶ pour
// changer, Porter pour la garder (tenues.js : tout le monde la voit). Flèches et E au clavier, Échap pour partir.
import { state } from '../state.js';
import { TENUES } from '../../../shared/tenues.js';

let ouvert = null;
export function ouvrirEssayage(ctx, O, dire) {
  if (ouvert) return;
  ctx.rangerArme?.(); document.exitPointerLock?.();
  const T = TENUES.filter((t) => t.boutique || ctx.tenues.gagnees.has(t.id)); let i = Math.max(0, T.findIndex((t) => t === ctx.tenues.tenue)); if (!T[i].boutique) i = T.findIndex((t) => t.boutique);
  const el = document.createElement('div'); el.id = 'essayage';
  el.innerHTML = '<button data-a="-1" aria-label="Tenue précédente">◀</button><div class="es-c"><b></b><small></small><button data-a="ok" class="es-ok">Porter</button><button data-a="fin" class="es-fin">Rendre et partir</button></div><button data-a="1" aria-label="Tenue suivante">▶</button>';
  document.body.append(el); state.overlayOpen = true;
  const nom = el.querySelector('b'), sous = el.querySelector('small'), ok = el.querySelector('.es-ok');
  const montrer = () => { const t = T[i]; nom.textContent = `${t.emoji} ${t.nom}`; const sur = t === ctx.tenues.tenue; sous.textContent = sur ? 'Tu la portes en ce moment' : `${i + 1} sur ${T.length}`; ok.disabled = sur; O.essayer(t.avatar); };
  const [ex, ez] = O.estrade, p = ctx.playerPos(); ctx.setLook?.(Math.atan2(-(ex - p.x), -(ez - p.z)), -0.12);
  const fermer = () => { if (!ouvert) return; ouvert = null; el.remove(); clavier.abort(); state.overlayOpen = false; O.essayer(null); };
  const agir = (a) => { if (a === 'fin') return fermer(); if (a === 'ok') { const t = T[i]; if (ok.disabled) return; ctx.tenues.offrir(t.id); ctx.tenues.porter(t.id); dire('porte'); montrer(); return; } i = (i + Number(a) + T.length) % T.length; montrer(); };
  el.addEventListener('click', (e) => { const a = e.target.closest('button')?.dataset.a; if (a) { e.stopPropagation(); agir(a); } });
  const clavier = new AbortController();
  addEventListener('keydown', (e) => { const a = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, Enter: 'ok', KeyE: 'ok', Escape: 'fin' }[e.code]; if (a === undefined) return; e.preventDefault(); e.stopImmediatePropagation(); agir(a); }, { capture: true, signal: clavier.signal });
  ouvert = { fermer }; montrer();
}
export const fermerEssayage = () => ouvert?.fermer();
