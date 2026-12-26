// PANNEAU DU LABO (?labo) : dans le jeu, régler l'heure à la main (curseur ou
// défilement accéléré), imposer une météo, sauter à un lieu. Débogage : rien
// n'est envoyé, l'heure imposée ne vaut que pour soi.
import { setMeteoImposee } from './world/weather.js';

export function startLabo({ ctx, controls }) {
  const d = document.createElement('div');
  d.setAttribute('data-noi18n', '');
  d.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:90;background:rgba(12,14,18,.82);color:#eee;font:13px system-ui;padding:8px 10px;border-radius:10px;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;max-width:720px';
  d.innerHTML = `<b>☀️</b><input id="lb-h" type="range" min="0" max="1" step="0.001" value="0.25" style="flex:1;min-width:160px">
    <span id="lb-t" style="width:92px"></span>
    <button data-v="0">⏸</button><button data-v="0.01">▶ lent</button><button data-v="0.05">▶▶</button><button data-v="-1">horloge du jeu</button>
    <select id="lb-m"><option value="">météo du jour</option><option>clair</option><option>gris</option><option>pluie</option><option>orage</option><option>neige</option><option>brume</option></select>
    <select id="lb-l"><option value="">aller à…</option></select>
    <label title="rayons de soleil dans les bois">🌫️ rayons <input id="lb-r" type="range" min="0" max="3" step="0.05" value="1" style="width:90px;vertical-align:middle"> <span id="lb-rv">×1</span></label>
    <button id="lb-p1">✈️ ronde</button><button id="lb-p2">✈️ passage à fond</button>
    <button id="lb-x">–</button>`;
  document.body.append(d);
  for (const b of d.querySelectorAll('button,select')) b.style.cssText = 'background:#232836;color:#eee;border:1px solid #445;border-radius:7px;padding:5px 8px;font:inherit';
  const h = d.querySelector('#lb-h'), t = d.querySelector('#lb-t');
  let vit = 0, libre = false, der = performance.now();
  globalThis.__forcePhase = +h.value;
  const nom = (p) => (p < 0.5 ? `jour ${(p * 200).toFixed(0)} %` : `nuit ${((p - 0.5) * 200).toFixed(0)} %`);
  h.addEventListener('input', () => { libre = false; vit = 0; globalThis.__forcePhase = +h.value; });
  d.addEventListener('click', (e) => {
    const v = e.target.dataset?.v; if (v == null) return;
    if (+v < 0) { libre = true; globalThis.__forcePhase = null; } else { libre = false; vit = +v; globalThis.__forcePhase = +h.value; }
  });
  d.querySelector('#lb-m').addEventListener('change', (e) => setMeteoImposee(e.target.value || null));
  d.querySelector('#lb-p1').addEventListener('click', () => ctx.patrouille?.ronde()); d.querySelector('#lb-p2').addEventListener('click', () => ctx.patrouille?.repondre());
  d.querySelector('#lb-r').addEventListener('input', (e) => { if (ctx.rayons) ctx.rayons.gain = +e.target.value; d.querySelector('#lb-rv').textContent = '×' + (+e.target.value).toFixed(2); });
  const sel = d.querySelector('#lb-l');
  const remplir = () => { if (sel.options.length > 1 || !(ctx.pois?.length)) return; for (const p of ctx.pois) { const o = document.createElement('option'); o.value = p.id; o.textContent = `${p.emoji ?? ''} ${p.nom ?? p.id}`; sel.append(o); } };
  sel.addEventListener('focus', remplir); sel.addEventListener('pointerdown', remplir);
  sel.addEventListener('change', () => {
    const p = ctx.pois.find((q) => q.id === sel.value); if (!p) return;
    const x = p.x + 6, z = p.z + 6;
    controls.position.set(x, (ctx.terrainHeight?.(x, z) ?? 0) + 30, z); // lâché de 30 m : on retombe sur ce qu'il y a
    for (const f of ctx.abortRides ?? []) f(); sel.value = '';
  });
  let plie = false;
  d.querySelector('#lb-x').addEventListener('click', () => { plie = !plie; for (const c of d.children) if (c.id !== 'lb-x' && c.tagName !== 'B') c.style.display = plie ? 'none' : ''; });
  // ne pas laisser le jeu prendre les doigts posés sur le panneau
  for (const ev of ['touchstart', 'pointerdown', 'mousedown', 'wheel']) d.addEventListener(ev, (e) => e.stopPropagation());
  (function tour() {
    const now = performance.now(), dt = (now - der) / 1000; der = now;
    if (!libre && vit > 0) { h.value = (+h.value + vit * dt) % 1; globalThis.__forcePhase = +h.value; }
    t.textContent = libre ? 'horloge du jeu' : nom(+h.value);
    requestAnimationFrame(tour);
  })();
}
