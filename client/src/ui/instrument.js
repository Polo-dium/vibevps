// JOUER D'UN INSTRUMENT (28/12/2026, demande de Polo : « pour jouer de chez soi ou de n'importe où ») : le piano chez le
// luthier, la guitare partout une fois prise (menu ☰ → Sac, menu Commandes N). Pavés au doigt, touches au clavier ; à la
// guitare on continue de marcher. Les autres joueurs entendent, de là où l'on est (message `zik`, ws.js).
import { state } from '../state.js';
import { ACCORDS, gratter, jouerNote } from '../instruments.js';

const BLANCHES = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79], NOIRES = { 61: 0, 63: 1, 66: 3, 68: 4, 70: 5, 73: 7, 75: 8, 78: 10 };
const CLAVIER = { KeyA: 60, KeyS: 62, KeyD: 64, KeyF: 65, KeyG: 67, KeyH: 69, KeyJ: 71, KeyK: 72, KeyL: 74, Semicolon: 76, KeyW: 61, KeyE: 63, KeyT: 66, KeyY: 68, KeyU: 70, KeyO: 73, KeyP: 75 };
const NOMS = ['do', 'ré', 'mi', 'fa', 'sol', 'la', 'si'];

export function createInstrument(ctx, { net, remotes, camera, notify }) {
  let ouvert = null; const possede = () => { try { return localStorage.getItem('lyon_guitare') === '1'; } catch { return false; } };
  const envoyer = (i, n) => net.send({ t: 'zik', i, n });
  const accord = (k, haut = false) => { gratter(k, { vol: 0.34 }, haut); envoyer(0, k + (haut ? 8 : 0)); ouvert?.vibrer(k); ctx.guitareEnMain?.gratter(k); };
  const note = (m) => { jouerNote('piano', m, { vol: 0.5, pan: (m - 68) / 40 }); envoyer(1, m); ouvert?.vibrer(m); };
  function fermer() { if (!ouvert) return; ouvert.el.remove(); ouvert.touches.abort(); if (ouvert.quoi === 'piano') state.overlayOpen = false; ouvert = null; state.instrument = null; ctx.guitareEnMain?.montrer(false); }
  function jouer(quoi) {
    if (ouvert) { const q = ouvert.quoi; fermer(); if (q === quoi) return; }
    if (quoi === 'guitare' && !possede()) { try { localStorage.setItem('lyon_guitare', '1'); } catch { /* navigation privée */ } notify('🎸 La guitare est à toi. Tu la retrouves dans le menu, page Sac, et tu peux en jouer partout.', 7000); }
    ctx.rangerArme?.();
    const el = document.createElement('div'); el.id = 'instrument'; el.className = quoi;
    el.innerHTML = quoi === 'guitare' ? `<div class="in-pads">${ACCORDS.map(([n], k) => `<button data-k="${k}">${n}<i>${k + 1}</i></button>`).join('')}</div><button class="in-fin">Ranger</button>`
      : `<div class="in-clavier">${BLANCHES.map((m, i) => `<button class="bl" data-m="${m}"><i>${NOMS[i % 7]}</i></button>`).join('')}${Object.entries(NOIRES).map(([m, i]) => `<button class="no" data-m="${m}" style="left:${((i + 1) / 12) * 100}%"></button>`).join('')}</div><button class="in-fin">Se lever</button>`;
    document.body.append(el); if (quoi === 'piano') { state.overlayOpen = true; document.exitPointerLock?.(); }
    const touches = new AbortController(), S = { signal: touches.signal, capture: true, passive: false };
    // au doigt : chaque pavé touché sonne, on peut glisser de l'un à l'autre ; à la guitare, haut du pavé = vers le bas
    const doigts = new Map();
    const frapper = (e) => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('#instrument [data-k], #instrument [data-m]'); if (b === doigts.get(e.pointerId)) return; doigts.set(e.pointerId, b); if (!b) return; if (b.dataset.k) { const r = b.getBoundingClientRect(); accord(+b.dataset.k, e.clientY > r.top + r.height * 0.62); } else note(+b.dataset.m); };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (e.target.closest('.in-fin')) return; e.target.releasePointerCapture?.(e.pointerId); frapper(e); }, S);
    el.addEventListener('pointermove', (e) => { if (doigts.has(e.pointerId)) { e.stopPropagation(); frapper(e); } }, S);
    for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, (e) => doigts.delete(e.pointerId), S);
    for (const t of ['touchstart', 'touchmove']) el.addEventListener(t, (e) => { e.stopPropagation(); if (!e.target.closest('.in-fin')) e.preventDefault(); }, S);
    el.querySelector('.in-fin').addEventListener('click', (e) => { e.stopPropagation(); fermer(); });
    addEventListener('keydown', (e) => {
      if (e.target?.closest?.('input, textarea')) return; if (e.code === 'Escape') { e.stopImmediatePropagation(); return fermer(); }
      const k = /^(?:Digit|Numpad)([1-8])$/.exec(e.code), m = quoi === 'piano' ? CLAVIER[e.code] : null; if (quoi === 'guitare' ? !k : m == null) return;
      e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (m != null) note(m); else accord(+k[1] - 1, e.shiftKey);
    }, S);
    const vibrer = (id) => { const b = el.querySelector(quoi === 'guitare' ? `[data-k="${id}"]` : `[data-m="${id}"]`); if (!b) return; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); };
    ouvert = { quoi, el, touches, vibrer }; state.instrument = quoi; if (quoi === 'guitare') ctx.guitareEnMain?.montrer(true);
  }
  // sortir une arme, prendre le volant, un panneau : on range
  ctx.updatables.push(() => { if (ouvert?.quoi === 'guitare' && (state.weaponEquipped || state.driving || ctx.inHiFi)) fermer(); else if (ouvert?.quoi === 'piano') { const p = ctx.playerPos(), o = ctx.boutiquesVille?.musique; if (o && Math.hypot(p.x - o.x, p.z - o.z) > 16) fermer(); } });
  net.on('zik', (msg) => { // un autre joue : volume et côté d'après sa place
    const p = remotes.getPos(msg.id); if (!p) return; const c = camera.position, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d > 55) return;
    const v = (1 - d / 55) ** 2, e = camera.matrixWorld.elements, o = { vol: 0.34 * v, pan: d > 0.5 ? Math.max(-0.8, Math.min(0.8, (dx * e[0] + dz * e[2]) / d)) : 0, flou: d > 22 ? 5200 - d * 60 : 0 };
    if (msg.i === 1) jouerNote('piano', msg.n, { ...o, vol: 0.5 * v }); else { gratter(msg.n % 8, o, msg.n > 7); ctx.guitareEnMain?.autre(msg.id, msg.n % 8); }
  });
  addEventListener('lyon:guitare', () => jouer('guitare'));
  ctx.jouerInstrument = jouer; ctx.instrument = { jouer, fermer, possede, accord, note, get ouvert() { return ouvert?.quoi ?? null; } };
  return ctx.instrument;
}
export const aLaGuitare = () => { try { return localStorage.getItem('lyon_guitare') === '1'; } catch { return false; } };
