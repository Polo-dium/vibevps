// Panneau de choix au clavier ou au doigt (style du pédalo, .pedalo-choix) :
// 1, 2, 3… ou toucher un bouton ; Échap (ou E) ferme. Pendant qu'il est
// ouvert, les touches sont prises en capture et `state.overlayOpen` gèle le
// jeu. Utilisé par la course Lyon → Mont Blanc et le voyage (train / route).
import { state } from '../state.js';

let ouvert = null;
export function fermerChoix() {
  if (!ouvert) return;
  ouvert.panneau.remove();
  ouvert.clavier.abort();
  ouvert = null;
  state.overlayOpen = false;
}
// options : [{ label, action }] ; texte : ligne sous le titre (facultative)
// lecture : texte long (panneau du musée), aligné à gauche, paragraphes gardés
export function ouvrirChoix({ titre, texte, options, annuler = 'Échap — Laisser tomber', lecture = false, brut = false }) {
  fermerChoix();
  const panneau = document.createElement('div');
  panneau.className = 'pedalo-choix';
  const t = document.createElement('div');
  t.className = 'pc-titre';
  t.textContent = titre;
  panneau.append(t);
  if (texte) {
    const p = document.createElement('div');
    p.style.cssText = 'color:#d8e3ec;font:500 14px system-ui,sans-serif;text-align:center;margin:-2px 0 4px';
    if (lecture) { p.style.cssText = 'color:#eef3f6;font:500 16px/1.5 system-ui,sans-serif;text-align:left;margin:2px 0 6px;white-space:pre-line;max-height:58vh;overflow:auto;touch-action:pan-y'; panneau.style.maxWidth = 'min(620px, 92vw)'; panneau.style.bottom = '12%'; }
    p.textContent = texte;
    if (brut) p.dataset.noi18n = ''; // (noms et textes des joueurs : jamais traduits)
    panneau.append(p);
  }
  const choisir = (o) => { fermerChoix(); o.action(); };
  options.forEach((o, i) => {
    const b = document.createElement('button');
    b.textContent = `${i + 1} — ${o.label}`;
    b.onclick = (e) => { e.stopPropagation(); choisir(o); };
    panneau.append(b);
  });
  const b = document.createElement('button');
  b.textContent = annuler;
  b.onclick = (e) => { e.stopPropagation(); fermerChoix(); };
  panneau.append(b);
  document.body.append(panneau);
  state.overlayOpen = true;
  const clavier = new AbortController();
  addEventListener('keydown', (e) => {
    const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
    const o = m ? options[Number(m[1]) - 1] : null;
    if (o) { e.preventDefault(); e.stopImmediatePropagation(); choisir(o); }
    else if (e.code === 'Escape' || e.code === 'KeyE') { e.preventDefault(); e.stopImmediatePropagation(); fermerChoix(); }
  }, { capture: true, signal: clavier.signal });
  ouvert = { panneau, clavier };
}
