import { state } from '../state.js';
import { EN, setLang } from '../i18n.js';
import { afficherChronos } from '../chrono.js';
import { toutTelecharger } from './telecharger.js';
import { fovBordH, fovH, setFovBordH, setFovH, fovDefaultH, FOV_BORD_MAX, FOV_MIN, FOV_MAX } from '../player/fov.js';

// COMMANDES RECONFIGURABLES (clavier) + réglages de la manette.
//
// Tout le jeu lit des codes de touches PHYSIQUES en dur (`e.code === 'KeyE'`,
// `keys.has('KeyW')`…). Plutôt que de réécrire chaque lecture, on TRADUIT à
// la source : un écouteur en phase de capture intercepte la touche choisie
// par le joueur et réémet l'événement avec le code d'origine de l'action.
// Aucune autre partie du code n'a à connaître les réglages. La manette
// (player/gamepad.js) passe par la même porte : `press(code, down)`.
const LS_KEY = 'lyon_keys';

export const ACTIONS = [
  ['Déplacements', [
    ['KeyW', 'Avancer'], ['KeyS', 'Reculer'], ['KeyA', 'Gauche'], ['KeyD', 'Droite'],
    ['Space', 'Sauter / frein à main (voiture)'], ['ShiftLeft', 'S\'accroupir / glisser'],
    ['AltLeft', 'Glissade'],
  ]],
  ['Combat', [
    ['Digit1', 'Arme 1 (arène) / sortir-ranger (ville)'], ['Digit2', 'L\'autre arme · maintenu : roue des armes (relâchée au centre : inspecter)'], ['KeyR', 'Recharger / missile guidé (Rafale, Tigre)'], ['KeyI', 'Inspecter l\'arme'],
    ['KeyQ', 'Équipement mortel (arène) / bouteille (nuit des zombies)'], ['KeyZ', 'Équipement tactique (arène) / jumelles'], ['KeyK', 'Classe d\'armes (arène) / klaxon (voiture) / skis (montagne)'],
    ['KeyH', 'Vue à pied 1re / 3e personne · caméra (véhicule) · marquer (arène)'],
    ['KeyX', 'Construire (zombies) / wingsuit (montagne) / rejoindre un joueur en vol'], ['KeyY', 'Singe à cymbales (zombies) / parapente (montagne)'],
    ['Tab', 'Tableau des scores (arène)'],
  ]],
  ['Ville', [
    ['KeyE', 'Interagir'], ['KeyM', 'Carte'], ['KeyJ', 'Jetpack'], ['KeyB', 'Enceinte / station de radio (voiture)'],
    ['KeyF', 'Bombe de peinture / leurres (Rafale, Tigre)'], ['KeyG', 'Poser son tag'], ['KeyT', 'Éditeur de tags'],
    ['KeyC', 'Mode photo'], ['Digit3', 'Roue des emotes'], ['Digit4', 'Refaire la dernière emote'], ['Digit5', 'Doigt d’honneur'], ['Digit6', 'Aller voir l’alerte de la police de quartier'], ['Digit7', 'Téléphone : lever / baisser (maintenu : ranger) · répondre'], ['Digit8', 'Refuser un appel'],
  ]],
  ['Divers', [
    ['Enter', 'Chat'], ['KeyV', 'Micro'], ['KeyL', 'Classements'], ['KeyO', 'Graphismes'],
    ['KeyN', 'Ce menu'],
  ]],
];

const NAMES = {
  Space: 'Espace', ShiftLeft: 'Maj gauche', ShiftRight: 'Maj droite', ControlLeft: 'Ctrl gauche',
  ControlRight: 'Ctrl droite', AltLeft: 'Alt', Mouse1: 'Clic molette', WheelUp: 'Molette ↑', WheelDown: 'Molette ↓', Mouse3: 'Souris latéral 1', Mouse4: 'Souris latéral 2', AltRight: 'Alt Gr', Enter: 'Entrée', Tab: 'Tab',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '²', CapsLock: 'Verr. maj',
};

export function createBindings({ toast } = {}) {
  let user = {}; // code d'origine de l'action → touche choisie
  try { user = JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {}; } catch { /* vierge */ }
  let fromUser = {}; // touche choisie → code d'origine
  const rebuild = () => { fromUser = {}; for (const [def, code] of Object.entries(user)) fromUser[code] = def; };
  rebuild();
  const save = () => { try { localStorage.setItem(LS_KEY, JSON.stringify(user)); } catch { /* plein */ } rebuild(); };
  const keyOf = (def) => user[def] ?? def;

  // Étiquette lisible : la lettre réellement gravée sur le clavier quand le
  // navigateur sait le dire (AZERTY : la touche physique KeyW porte un Z)
  let layout = null;
  navigator.keyboard?.getLayoutMap?.().then((m) => { layout = m; if (open) render(); }).catch(() => {});
  const label = (code) => NAMES[code] ?? layout?.get(code)?.toUpperCase() ??
    code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Pavé ');

  let waiting = null; // action en attente d'une nouvelle touche

  // Réémet une touche sous son code d'origine (clavier remappé, manette)
  function press(code, down) {
    const ev = new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true });
    ev.__remapped = true;
    (document.body ?? window).dispatchEvent(ev);
  }

  const onKey = (e) => {
    if (e.__remapped) return;
    const tag = e.target?.tagName;
    if (waiting) {
      // saisie d'une nouvelle touche pour une action
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type !== 'keydown') return;
      if (e.code !== 'Escape') assign(waiting, e.code);
      waiting = null;
      render();
      return;
    }
    if (tag === 'INPUT' || tag === 'TEXTAREA') return; // on tape du texte
    const def = fromUser[e.code];
    if (def) {
      // touche choisie par le joueur → action d'origine
      e.preventDefault();
      e.stopImmediatePropagation();
      press(def, e.type === 'keydown');
    } else if (user[e.code] && user[e.code] !== e.code) {
      // ancienne touche d'une action déplacée ailleurs : elle ne fait plus rien
      e.stopImmediatePropagation();
    }
  };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
  // Boutons de SOURIS assignables (molette cliquée et boutons latéraux ; les
  // clics gauche et droit restent le tir et la visée) : codes Mouse1/3/4
  const onMouse = (e) => {
    if (e.button !== 1 && e.button !== 3 && e.button !== 4) return;
    const code = `Mouse${e.button}`;
    if (waiting) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type !== 'mousedown') return;
      assign(waiting, code);
      waiting = null;
      render();
      return;
    }
    const def = fromUser[code];
    if (!def) return;
    e.preventDefault();
    press(def, e.type === 'mousedown');
  };
  // MOLETTE assignable (codes WheelUp / WheelDown) : un cran = un appui bref
  // sur l'action choisie (arme suivante, grenade…). Tant qu'aucune action
  // ne lui est donnée, la molette garde ses usages (lunette, couleur du tag).
  window.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) < 1) return;
    const code = e.deltaY < 0 ? 'WheelUp' : 'WheelDown';
    if (waiting) {
      e.stopImmediatePropagation();
      assign(waiting, code);
      waiting = null;
      render();
      return;
    }
    const def = fromUser[code];
    if (!def) return;
    e.stopImmediatePropagation();
    press(def, true);
    setTimeout(() => press(def, false), 40);
  }, { capture: true, passive: true });
  window.addEventListener('mousedown', onMouse, true);
  window.addEventListener('mouseup', onMouse, true);
  // Alt seul ouvre le menu du navigateur sous Windows : jamais en jeu
  window.addEventListener('keydown', (e) => { if (e.code === 'AltLeft' && !e.__remapped) e.preventDefault(); });

  function assign(def, code) {
    // la touche servait déjà à une autre action : les deux échangent
    const other = ACTIONS.flatMap((g) => g[1]).map((a) => a[0]).find((d) => d !== def && keyOf(d) === code);
    const previous = keyOf(def);
    if (other) { if (previous === other) delete user[other]; else user[other] = previous; }
    if (code === def) delete user[def]; else user[def] = code;
    save();
  }

  // --- Réglages de la manette (lus par player/gamepad.js) ---------------------
  const pad = { sens: 1, invertY: false };
  try { Object.assign(pad, JSON.parse(localStorage.getItem('lyon_pad') || '{}')); } catch { /* défauts */ }
  const savePad = () => { try { localStorage.setItem('lyon_pad', JSON.stringify(pad)); } catch { /* plein */ } };

  // --- Menu ----------------------------------------------------------------------
  const overlay = document.createElement('div');
  overlay.className = 'overlay hidden';
  overlay.id = 'keys-overlay';
  document.body.appendChild(overlay);
  let open = false;
  const PAD_HELP = [
    ['Stick gauche', 'Se déplacer'], ['Stick droit', 'Regarder'], ['RT', 'Tirer'], ['LT', 'Viser à l\'épaule'],
    ['A', 'Sauter'], ['B', 'S\'accroupir'], ['X', 'Recharger'], ['Y', 'Arme suivante'],
    ['LB', 'Interagir'], ['RB', 'Sortir / ranger l\'arme'], ['Clic stick droit', 'Grenade'], ['Clic stick gauche', 'Fumigène'], ['Croix ↑', 'Carte'], ['Croix ↓', 'Jetpack'],
    ['Croix ← →', 'Emotes'], ['Select', 'Scores (arène)'], ['Start', 'Ce menu'],
  ];
  function render() {
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    overlay.innerHTML = `
      <div class="panel" id="keys-panel">
        <h2>🎮 Commandes</h2>
        <p class="sub">Clique une touche puis appuie sur la nouvelle (Échap pour annuler). Deux actions sur la même touche échangent leurs places.</p>
        <div class="keys-cols">
          ${ACTIONS.map(([title, list]) => `
            <section><h3>${title}</h3>
              ${list.map(([def, name]) => `
                <div class="key-row"><span>${esc(name)}</span>
                  <button type="button" data-def="${def}" class="${waiting === def ? 'wait' : user[def] ? 'custom' : ''}">
                    ${waiting === def ? '…' : esc(label(keyOf(def)))}</button></div>`).join('')}
            </section>`).join('')}
          <section><h3>Manette</h3>
            <p class="pad-state">${state.gamepadName ? `Connectée : ${esc(state.gamepadName)}` : 'Aucune manette détectée — branche-la et appuie sur un bouton.'}</p>
            ${PAD_HELP.map(([b, a]) => `<div class="key-row"><span>${a}</span><kbd>${b}</kbd></div>`).join('')}
            <label class="pad-opt">Sensibilité du regard <b id="pad-sens-v">${pad.sens.toFixed(1)}</b>
              <input type="range" id="pad-sens" min="0.4" max="2.5" step="0.1" value="${pad.sens}"></label>
            <label class="pad-opt"><input type="checkbox" id="pad-inv" ${pad.invertY ? 'checked' : ''}> Inverser l'axe vertical</label>
          </section>
          <section><h3>Affichage</h3>
            <label class="pad-opt">Champ de vision <b id="fov-v" data-noi18n>${fovH()}°</b>
              <input type="range" id="fov-r" min="${FOV_MIN}" max="${FOV_MAX}" step="1" value="${fovH()}"></label>
            <label class="pad-opt">Champ à bord <b id="fovb-v" data-noi18n>${fovBordH()}°</b>
              <input type="range" id="fovb-r" min="${FOV_MIN}" max="${FOV_BORD_MAX}" step="1" value="${fovBordH()}"></label>
            <p class="pad-state">Comme CoD : 60 à 120 (${fovDefaultH()} par défaut). Plus large = on voit plus sur les côtés ; l'arme garde sa taille.</p>
          </section>
        </div>
        <div class="keys-actions">
          <button type="button" class="ghost" id="keys-reset">Touches par défaut</button>
          <button type="button" class="ghost" id="keys-idees">💡 Idées et bugs</button>
          <button type="button" class="ghost" id="keys-compte">👤 Mon compte</button>
          <button type="button" class="ghost" id="keys-tenue">🪖 Tenue</button>
          <button type="button" class="ghost" id="keys-guitare">🎸 Guitare</button>
          <button type="button" class="ghost" id="keys-radios">🎶 Musique de la ville</button>
          <button type="button" class="ghost" id="keys-cinema">🎥 Caméra cinéma (F9)</button>
          <button type="button" class="ghost" id="keys-perfs">📊 Fluidité</button>
          <button type="button" class="ghost" id="keys-boite">✈️ Boîte noire</button>
          <button type="button" class="ghost" id="keys-tele">⬇️ Tout télécharger</button>
          <button type="button" class="ghost" id="keys-chrono">⏱️ Chargement</button>
          <button type="button" class="ghost" data-voyage="ciel">🪂 Où tomber ?</button>
          <button type="button" class="ghost" data-voyage="bellecour">🏙️ Bellecour</button>
          <button type="button" class="ghost" data-voyage="bron">✈️ Aérodrome de Bron</button>
          <button type="button" class="ghost" data-voyage="fort">🛡️ Base du Mont Thou</button>
          <button type="button" class="ghost" id="keys-exercice">⚔️ Exercice aérien</button>
          <button type="button" class="ghost" id="keys-escorte">🤝 Rejoindre en vol</button>
          <button type="button" class="ghost" id="keys-ville">${/[?&]ville=/.test(location.search) ? '🏙️ Retour à Lyon' : '🏔️ Aller à Chamonix'}</button>
          <button type="button" class="ghost" id="keys-banque">💶 Banque et patrouilles</button>
          ${/[?&]ville=/.test(location.search) ? '' : '<button type="button" class="ghost" id="keys-enquete">🃏 Enquête en cours</button>'}
          ${/[?&]ville=chamonix/.test(location.search) ? '<button type="button" class="ghost" id="keys-cristaux">💎 Carnet des cristaux</button>' : ''}
          ${/[?&]ville=/.test(location.search) ? '' : '<button type="button" class="ghost" id="keys-course">🏁 Course Lyon → Mont Blanc</button><button type="button" class="ghost" id="keys-montsdor">🍇 Course de côte des Monts d’Or</button><button type="button" class="ghost" id="keys-foret">🌳 Forêt des Veilleurs</button>'}
          <button type="button" class="ghost lang-toggle" id="keys-lang" data-noi18n title="${EN ? 'Passer en français' : 'Switch to English'}">${EN ? '🇫🇷 Français' : '🇬🇧 English'}</button>
          ${window.lyonDesktop ? `<button type="button" class="ghost" id="keys-full">⛶ Plein écran (F11)</button>
          <button type="button" class="ghost" id="keys-quit">🚪 Quitter le jeu</button>` : ''}
          <button type="button" id="keys-close">Fermer</button>
        </div>
      </div>`;
    overlay.querySelectorAll('[data-def]').forEach((b) => {
      b.onclick = () => { waiting = b.dataset.def; render(); };
    });
    overlay.querySelector('#keys-reset').onclick = () => { user = {}; save(); render(); toast?.('⌨️ Touches remises par défaut.'); };
    overlay.querySelector('#keys-close').onclick = () => toggle(false);
    overlay.querySelector('#keys-idees').onclick = () => { toggle(false); window.dispatchEvent(new Event('lyon:idees')); };
    overlay.querySelector('#keys-compte').onclick = () => { toggle(false); window.dispatchEvent(new Event('lyon:compte')); };
    overlay.querySelector('#keys-guitare').onclick = () => { toggle(false); window.dispatchEvent(new Event(localStorage.getItem('lyon_guitare') === '1' ? 'lyon:guitare' : 'lyon:sansguitare')); };
    overlay.querySelector('#keys-tenue').onclick = () => { toggle(false); window.dispatchEvent(new Event('lyon:tenue')); };
    overlay.querySelector('#keys-radios').onclick = () => { window.dispatchEvent(new Event('lyon:radios')); };
    overlay.querySelector('#keys-cinema').onclick = () => { toggle(false); window.dispatchEvent(new Event('lyon:cinema')); };
    overlay.querySelector('#keys-perfs').onclick = () => { toggle(false); window.dispatchEvent(new Event('lyon:perfs')); };
    overlay.querySelector('#keys-boite').onclick = () => { toggle(false); window.dispatchEvent(new Event('lyon:boite')); };
    overlay.querySelector('#keys-tele').onclick = () => { toggle(false); toutTelecharger((m) => toast?.(m, 6000)); };
    overlay.querySelector('#keys-chrono').onclick = () => { toggle(false); afficherChronos(); };
    // voyage Lyon ↔ Chamonix (monde de montagne, world/montagne.js)
    overlay.querySelector('#keys-escorte').onclick = () => { toggle(false); window.dispatchEvent(new Event('lyon:escorte')); };
    overlay.querySelector('#keys-exercice').onclick = () => { toggle(false); window.dispatchEvent(new Event('lyon:exercice')); };
    overlay.querySelector('#keys-ville').onclick = () => {
      const q = new URLSearchParams(location.search);
      if (q.has('ville')) q.delete('ville'); else q.set('ville', 'chamonix');
      try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* rien */ } location.search = q.toString();
    };
    overlay.querySelectorAll('[data-voyage]').forEach((b) => { b.onclick = () => { toggle(false); dispatchEvent(new CustomEvent('lyon:voyage', { detail: b.dataset.voyage })); }; }); // world/voyages.js
    overlay.querySelector('#keys-banque')?.addEventListener('click', () => { toggle(false); dispatchEvent(new Event('lyon:banque')); });
    overlay.querySelector('#keys-enquete')?.addEventListener('click', () => { toggle(false); dispatchEvent(new Event('lyon:enquete')); });
    overlay.querySelector('#keys-cristaux')?.addEventListener('click', () => { toggle(false); dispatchEvent(new Event('lyon:cristaux')); });
    overlay.querySelector('#keys-course')?.addEventListener('click', () => {
      const q = new URLSearchParams(location.search);
      q.set('ville', 'route');
      try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* rien */ } location.search = q.toString();
    });
    overlay.querySelector('#keys-montsdor')?.addEventListener('click', () => {
      const q = new URLSearchParams(location.search);
      q.set('ville', 'montsdor'); q.delete('arrivee');
      try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* rien */ } location.search = q.toString();
    });
    overlay.querySelector('#keys-foret')?.addEventListener('click', () => { toggle(false); dispatchEvent(new CustomEvent('lyon:voyage', { detail: 'foret' })); });
    // version de bureau (Steam) : plein écran et sortie du jeu
    overlay.querySelector('#keys-lang')?.addEventListener('click', () => setLang(EN ? 'fr' : 'en'));
    overlay.querySelector('#keys-full')?.addEventListener('click', () => window.lyonDesktop?.toggleFullscreen());
    overlay.querySelector('#keys-quit')?.addEventListener('click', () => window.lyonDesktop?.quit());
    overlay.querySelector('#pad-sens').oninput = (e) => {
      pad.sens = Number(e.target.value);
      overlay.querySelector('#pad-sens-v').textContent = pad.sens.toFixed(1);
      savePad();
    };
    overlay.querySelector('#fov-r').oninput = (e) => {
      overlay.querySelector('#fov-v').textContent = `${setFovH(Number(e.target.value))}°`;
    };
    overlay.querySelector('#fovb-r').oninput = (e) => { overlay.querySelector('#fovb-v').textContent = `${setFovBordH(Number(e.target.value))}°`; };
    overlay.querySelector('#pad-inv').onchange = (e) => { pad.invertY = e.target.checked; savePad(); };
  }
  function toggle(show = !open) {
    if (show === open) return;
    if (show && state.overlayOpen) return; // un autre panneau est déjà ouvert
    open = show;
    waiting = null;
    if (show) {
      render();
      overlay.classList.remove('hidden');
      state.overlayOpen = true;
      document.exitPointerLock?.();
    } else {
      overlay.classList.add('hidden');
      state.overlayOpen = false;
    }
  }
  overlay.addEventListener('click', (e) => { if (e.target === overlay) toggle(false); });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyN' && !open && !state.overlayOpen && e.target?.tagName !== 'INPUT') toggle(true);
    else if (e.code === 'Escape' && open) toggle(false);
  });

  return { press, toggle, pad, label, keyOf, get open() { return open; } };
}
