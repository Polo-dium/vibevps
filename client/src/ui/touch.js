import { conseilQualite } from './conseilQualite.js';
import { poserSilhouette } from './silhouettes.js';
import { tenue } from '../tenues.js';
import { aLaGuitare } from './instrument.js';
import { cadre } from '../cadre.js';
import { state } from '../state.js';
import { cadrans } from '../world/fort/fleurRegles.js';
import { fovBordH, fovH, setFovBordH, setFovH } from '../player/fov.js';
import { afficherChronos } from '../chrono.js';
import { placeLibre } from './places.js';
import { toutTelecharger } from './telecharger.js';
import { PAINT_COLORS, COLOR_MIN_LEVEL } from '../tags/spray.js';

// Contrôles tactiles : joystick gauche (déplacement), glisser à droite (regard),
// boutons d'action. Activé uniquement sur écran tactile.
export function createTouchControls({
  controls, weapon, spray, tagEditor, ui, voice, capture, emotes,
  jetpack, jetpackGuns, rcPlane, interact, map, telephone, radio, radioAuto, radiosRue, placeBoombox,
  admin, report, idees, quartiers, crewInfo, clip, enquete, invite, quality, throwNade, inArena, toggleWalkView, cinema,
}) {
  const root = document.createElement('div');
  root.id = 'touch-ui';
  root.innerHTML = `
    <div id="joy-base"><div id="joy-knob"></div></div>
    <div class="plane-stick" id="plane-stick-left">
      <span class="plane-stick-label plane-stick-top">GAZ +</span>
      <span class="plane-stick-label plane-stick-bottom">GAZ −</span>
      <span class="plane-stick-label plane-stick-left-label">LACET</span>
      <div class="plane-stick-knob"></div>
    </div>
    <div class="plane-stick" id="plane-stick-right">
      <span class="plane-stick-label plane-stick-top">PIQUÉ</span>
      <span class="plane-stick-label plane-stick-bottom">CABRÉ</span>
      <span class="plane-stick-label plane-stick-right-label">ROULIS</span>
      <div class="plane-stick-knob"></div>
    </div>
    <div id="plane-look"></div>
    <div id="plane-instruments">GAZ 0% · 0 km/h · ALT 0 m</div>
    <button class="tbtn tbtn-fire plane-fire plane-fire-left" id="tb-fire-left">TIR</button>
    <button class="tbtn tbtn-fire" id="tb-fire2">TIR</button>
    <button class="tbtn" id="tb-zoom">×6</button>
    <button class="tbtn plane-bomb" id="tb-bomb">BOMBE</button>
    <button class="tbtn plane-exit" id="tb-exit-plane">SAUTER</button>
    <button class="tbtn plane-camera" id="tb-camera">CAM</button>
    <div class="car-pedals" id="car-pedals">
      <button class="tbtn car-pedal" id="tb-horn">📯</button>
      <button class="tbtn car-pedal" id="tb-autoradio" aria-label="Radio : appui bref, station suivante ; maintenu, couper ou remettre">📻</button>
      <button class="tbtn car-pedal" id="tb-hbrake">DRIFT</button>
      <button class="tbtn car-pedal" id="tb-brake">FREIN<small>arrière</small></button>
      <button class="tbtn car-pedal" id="tb-gas">GAZ</button>
    </div>
    <div class="touch-top" id="touch-top">
      <button class="tbtn tbtn-small" id="tb-cine" aria-label="Caméra cinéma">🎥</button>
      <button class="tbtn tbtn-small" id="tb-menu">☰</button>
      <button class="tbtn tbtn-small" id="tb-tel" aria-label="Téléphone : carte, crew, appels">📱</button>
      <div id="touch-menu" class="hidden">
        <div class="touch-menu-shell">
          <header class="touch-menu-head">
            <div><strong>LYON ARCADE</strong><span id="menu-player"></span></div>
            <button id="tb-menu-close" aria-label="Fermer le menu">×</button>
          </header>
          <nav class="touch-menu-tabs" aria-label="Pages du menu">
            <button class="menu-tab active" data-menu-tab="play"><b>🎮</b>JOUER</button>
            <button class="menu-tab" data-menu-tab="social"><b>👥</b>SOCIAL</button>
            <button class="menu-tab" data-menu-tab="inventory"><b>🎒</b>SAC</button>
            <button class="menu-tab" data-menu-tab="settings"><b>⚙️</b>RÉGLAGES</button>
          </nav>
          <div class="touch-menu-content">
            <section class="menu-page" data-menu-page="play">
              <div class="menu-group">
                <h4>EXPLORER</h4>
                <div class="menu-action-grid">
                  <button id="tb-map"><b>🗺️</b><span>Carte</span></button>
                  <button id="tb-telephone"><b>📱</b><span>Téléphone</span></button>
                  <button id="tb-walk-view"><b>📷</b><span>Vue à pied</span></button>
                  <button id="tb-cinema"><b>🎥</b><span>Caméra cinéma</span></button>
                  <button id="tb-photo"><b>📸</b><span>Photo</span></button>
                  <button id="tb-clip"><b>🎬</b><span>Clip vidéo</span></button>
                  ${/[?&]ville=/.test(location.search) ? '' : '<button id="tb-enquete"><b>🃏</b><span>Enquête</span></button>'}
                  <button id="tb-banque"><b>💶</b><span>Banque et patrouilles</span></button>
                  <button id="tb-jumelles"><b>🔭</b><span>Jumelles</span></button>
                  ${/[?&]ville=(chamonix|route)/.test(location.search) ? '<button id="tb-ski"><b>🎿</b><span>Skis / snow</span></button><button id="tb-vol"><b>🪂</b><span>Parapente</span></button><button id="tb-wing"><b>🦅</b><span>Wingsuit</span></button>' : ''}
                  ${/[?&]ville=chamonix/.test(location.search) ? '<button id="tb-cristaux"><b>💎</b><span>Cristaux</span></button>' : ''}
                </div>
              </div>
              <div class="menu-group">
                <h4>VOYAGE INSTANTANÉ</h4>
                <div class="menu-action-grid">
                  <button id="tb-v-ciel"><b>🪂</b><span>Où tomber ?</span></button>
                  <button id="tb-v-bellecour"><b>🏙️</b><span>Bellecour</span></button>
                  <button id="tb-v-bron"><b>✈️</b><span>Aérodrome de Bron</span></button>
                  <button id="tb-v-fort"><b>🛡️</b><span>Base du Mont Thou</span></button>
                  <button id="tb-exercice"><b>⚔️</b><span>Exercice aérien</span></button>
                  <button id="tb-escorte"><b>🤝</b><span>Rejoindre en vol</span></button>
                  <button id="tb-ville"><b>${/[?&]ville=/.test(location.search) ? '🏙️' : '🏔️'}</b><span>${/[?&]ville=/.test(location.search) ? 'Retour à Lyon' : 'Chamonix'}</span></button>
                  ${/[?&]ville=/.test(location.search) ? '' : '<button id="tb-course"><b>🏁</b><span>Course Mont Blanc</span></button><button id="tb-montsdor"><b>🍇</b><span>Monts d’Or</span></button><button id="tb-foret"><b>🌳</b><span>Forêt des Veilleurs</span></button>'}
                </div>
              </div>
              <div class="menu-group">
                <h4>ARMES</h4>
                <div class="menu-action-grid">
                  <button id="tb-gun"><b>🔫</b><span>Sortir / ranger</span></button>
                  <button id="tb-arme"><b>🔁</b><span>Arme suivante</span></button>
                </div>
              </div>
              <div class="menu-group">
                <h4>TAG &amp; BOMBE</h4>
                <div class="menu-action-grid">
                  <button id="tb-tag"><b>🎨</b><span>Créer un tag</span></button>
                  <button id="tb-color" aria-expanded="false" aria-controls="spray-palette"><b>🌈</b><span>Couleur du spray</span></button>
                </div>
                <div id="spray-palette" class="spray-palette hidden">
                  <div class="spray-palette-head">
                    <strong>COULEUR DU SPRAY</strong>
                    <span>Touche une teinte pour l’équiper</span>
                  </div>
                  <div id="spray-color-grid" class="spray-color-grid" role="listbox" aria-label="Couleurs du spray"></div>
                </div>
              </div>
              <div class="menu-group">
                <h4>MUSIQUE</h4>
                <div class="menu-action-grid">
                  <button id="tb-radio"><b>📻</b><span>Radio</span></button>
                  <button id="tb-boombox-pose"><b>🔊</b><span>Poser l’enceinte</span></button>
                  <button id="tb-radios-rue"><b>🎶</b><span>Musique de la ville</span></button>
                </div>
              </div>
            </section>
            <section class="menu-page hidden" data-menu-page="social">
              <button id="tb-crew" class="crew-card"></button>
              <div class="menu-group">
                <h4>PARLER</h4>
                <div class="menu-action-grid">
                  <button id="tb-chat"><b>💬</b><span>Chat</span></button>
                  <button id="tb-mic"><b>🎤</b><span>Micro de proximité</span></button>
                  <button id="tb-invite"><b>📨</b><span>Inviter des amis</span></button>
                </div>
              </div>
              <div class="menu-group">
                <h4>COMPÉTITION</h4>
                <div class="menu-action-grid">
                  <button id="tb-qz"><b>🏴</b><span>Guerre des quartiers</span></button>
                  <button id="tb-lb"><b>🏆</b><span>Classements</span></button>
                </div>
              </div>
              <div class="menu-group">
                <h4>AMÉLIORER LE JEU</h4>
                <div class="menu-action-grid">
                  <button id="tb-idees"><b>💡</b><span>Idées et bugs</span></button>
                </div>
              </div>
              <div class="menu-group">
                <h4>SÉCURITÉ</h4>
                <div class="menu-action-grid">
                  <button id="tb-report"><b>⚑</b><span>Signaler</span></button>
                </div>
              </div>
            </section>
            <section class="menu-page hidden" data-menu-page="inventory">
              <div class="menu-page-title"><strong>ÉQUIPEMENT TROUVÉ</strong><span>Choisis un objet pour l’utiliser</span></div>
              <div id="menu-inventory" class="inventory-grid"></div>
            </section>
            <section class="menu-page hidden" data-menu-page="settings">
              <div class="settings-list">
                <div class="setting-row">
                  <div><b>👤 Mon compte</b><small>Retrouver tenues, records et objets sur tous tes appareils</small></div>
                  <button id="tb-compte">OUVRIR</button>
                </div>
                <div class="setting-row setting-resolution">
                  <div><b>🖥️ Qualité d’image</b><small>Plus bas = plus fluide, plus haut = plus beau</small></div>
                  <div class="quality-choices">
                    <button data-quality="bas">BAS</button>
                    <button data-quality="moyen">MOYEN</button>
                    <button data-quality="eleve">ÉLEVÉ</button>
                  </div>
                </div>
                <div class="setting-row setting-fov">
                  <div><b>🔭 Champ de vision <span id="tb-fov-v" data-noi18n></span></b><small>Plus large = on voit plus sur les côtés (comme CoD, 60 à 120)</small></div>
                  <input type="range" id="tb-fov" min="60" max="120" step="1">
                </div>
                <div class="setting-row setting-fov">
                  <div><b>🧑‍✈️ Champ à bord <span id="tb-fovb-v" data-noi18n></span></b><small>Cockpits et voitures vus de l’intérieur, 60 à 170. Au-delà de 150, tout devient minuscule au milieu</small></div>
                  <input type="range" id="tb-fovb" min="60" max="170" step="1">
                </div>
                <div class="setting-row">
                  <div><b>🎛️ Disposition des boutons</b><small>Déplace et redimensionne TIR, SAUT, VISER…</small></div>
                  <button id="tb-layout">MODIFIER</button>
                </div>
                <div class="setting-row">
                  <div><b>⛶ Plein écran</b><small>Verrouille aussi l’affichage en paysage</small></div>
                  <button id="tb-fs">BASCULER</button>
                </div>
                <div class="setting-row">
                  <div><b>📊 Fluidité</b><small>30 s de mesure : ce qui ralentit l’image sur cet appareil</small></div>
                  <button id="tb-perfs">MESURER</button>
                </div>
                <div class="setting-row">
                  <div><b>✈️ Boîte noire</b><small>Tes 15 dernières minutes, en vol ou en voiture : où ça a figé, et pourquoi</small></div>
                  <button id="tb-boite">LIRE</button>
                </div>
                <div class="setting-row">
                  <div><b>⬇️ Tout télécharger</b><small>Personnages, voix, musiques pris d’avance : moins d’attente en jeu</small></div>
                  <button id="tb-tele">CHOISIR</button>
                </div>
                <div class="setting-row">
                  <div><b>⏱️ Temps de chargement</b><small>Où passe le temps sur cet appareil (5 derniers)</small></div>
                  <button id="tb-chrono">VOIR</button>
                </div>
                <div class="setting-row">
                  <div><b>🛡️ Administration</b><small>Réservé aux modérateurs</small></div>
                  <button id="tb-admin">OUVRIR</button>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
    <div class="touch-actions" id="touch-actions">
      <button class="tbtn tbtn-nade" id="tb-holster" aria-label="Ranger l'arme">✋</button>
      <button class="tbtn tbtn-nade" id="tb-swap" aria-label="Armes : touche pour changer, garde appuyé pour la roue"><canvas></canvas></button>
      <button class="tbtn tbtn-nade" id="tb-ping">📍</button>
      <button class="tbtn tbtn-nade" id="tb-smoke">💨</button>
      <button class="tbtn tbtn-nade" id="tb-nade">💣</button>
      <button class="tbtn" id="tb-aim">VISER</button>
      <button class="tbtn" id="tb-crouch">BAS</button>
      <button class="tbtn" id="tb-emote" aria-label="Emotes : glisse vers un geste, ou touche">😜</button>
      <button class="tbtn" id="tb-bas" aria-label="S'accroupir, se relever">BAS</button>
      <button class="tbtn" id="tb-stamp">🖼</button>
      <button class="tbtn" id="tb-spray">TAG</button>
      <button class="tbtn" id="tb-use">E</button>
      <button class="tbtn" id="tb-jump">SAUT</button>
      <button class="tbtn" id="tb-hold">HOLD</button>
      <button class="tbtn tbtn-fire" id="tb-fire">TIR</button>
    </div>`;
  document.body.appendChild(root);

  const joyBase = root.querySelector('#joy-base');
  const joyKnob = root.querySelector('#joy-knob');
  const JOY_R = 55;
  const planeLeft = root.querySelector('#plane-stick-left');
  const planeRight = root.querySelector('#plane-stick-right');
  const planeLeftKnob = planeLeft.querySelector('.plane-stick-knob');
  const planeRightKnob = planeRight.querySelector('.plane-stick-knob');
  const planeInstruments = root.querySelector('#plane-instruments');

  let joyTouchId = null;
  let joyOrigin = null;
  let lookTouchId = null;
  let lookLast = null;
  // Le doigt posé sur TIR sert aussi à viser : glisser tout en tirant
  let fireTouchId = null;
  let fireLast = null;
  let planeLeftId = null;
  let planeRightId = null;
  let planeLook = null, dernierAppui = -1e9; // doigt qui tourne la caméra de l'avion
  const planeAxes = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };

  function planeMode() { return Boolean(controls.vehicle?.plane); }

  function stickOrigin(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function movePlaneStick(t, el, knob, side) {
    const o = stickOrigin(el);
    let dx = t.clientX - o.x, dy = t.clientY - o.y;
    const len = Math.hypot(dx, dy);
    if (len > JOY_R) { dx = dx / len * JOY_R; dy = dy / len * JOY_R; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    if (side === 'left') {
      planeAxes.throttle = -dy / JOY_R;
      planeAxes.yaw = dx / JOY_R;
    } else {
      // Sur l'écran, dy est positif vers le bas. Le moteur Three.js utilise
      // un tangage positif pour lever le nez : tirer le manche vers soi
      // (vers CABRÉ) doit donc envoyer une valeur positive, sans inversion.
      planeAxes.pitch = dy / JOY_R;
      planeAxes.roll = dx / JOY_R;
    }
    controls.setTouchPlane(planeAxes.throttle, planeAxes.yaw, planeAxes.pitch, planeAxes.roll);
  }

  function resetPlaneStick(side) {
    if (side === 'left') {
      planeLeftId = null;
      planeAxes.throttle = planeAxes.yaw = 0;
      planeLeftKnob.style.transform = 'translate(0px, 0px)';
    } else {
      planeRightId = null;
      planeAxes.pitch = planeAxes.roll = 0;
      planeRightKnob.style.transform = 'translate(0px, 0px)';
    }
    controls.setTouchPlane(planeAxes.throttle, planeAxes.yaw, planeAxes.pitch, planeAxes.roll);
  }

  function isButton(target) {
    return target.closest?.('.tbtn');
  }

  document.addEventListener('touchstart', (e) => {
    if (state.overlayOpen) return;
    for (const t of e.changedTouches) {
      if (isButton(t.target)) continue;
      if (planeMode()) {
        // Le haut de l'écran et la colonne du milieu tournent la CAMÉRA (tête du pilote, ou
        // tour de l'avion en poursuite), sans jamais toucher aux manches (24/12/2026, Polo :
        // regarder autour de soi faisait plonger l'avion). Double appui = vue de départ.
        const fx = t.clientX / window.innerWidth;
        if (t.clientY < window.innerHeight * 0.46 || (fx > 0.36 && fx < 0.64)) {
          if (planeLook) continue;
          planeLook = { id: t.identifier, x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, t: performance.now() };
          continue;
        }
        if (fx < 0.5 && planeLeftId === null) {
          planeLeftId = t.identifier;
          movePlaneStick(t, planeLeft, planeLeftKnob, 'left');
        } else if (fx >= 0.5 && planeRightId === null) {
          planeRightId = t.identifier;
          movePlaneStick(t, planeRight, planeRightKnob, 'right');
        }
        continue;
      }
      // Le joystick ne naît que dans la partie BASSE de l'écran : un toucher
      // qui démarre en haut (là où on oriente la caméra) devient un regard,
      // jamais un joystick. Un joystick né en bas reste actif même si le
      // doigt remonte ensuite (le test ne porte que sur le départ).
      if (t.clientX < window.innerWidth * 0.45 &&
          t.clientY > window.innerHeight * 0.42 && joyTouchId === null) {
        joyTouchId = t.identifier;
        joyOrigin = { x: t.clientX, y: t.clientY };
        joyBase.style.left = `${t.clientX - 65}px`;
        joyBase.style.top = `${t.clientY - 65}px`;
        joyBase.style.display = 'block';
        joyKnob.style.transform = 'translate(0px, 0px)';
      } else if (lookTouchId === null) {
        lookTouchId = t.identifier;
        lookLast = { x: t.clientX, y: t.clientY };
      }
    }
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (planeLook && t.identifier === planeLook.id) {
        controls.planeLook((t.clientX - planeLook.x) * 2.6, (t.clientY - planeLook.y) * 2.6);
        planeLook.x = t.clientX; planeLook.y = t.clientY;
      } else if (t.identifier === planeLeftId) {
        movePlaneStick(t, planeLeft, planeLeftKnob, 'left');
      } else if (t.identifier === planeRightId) {
        movePlaneStick(t, planeRight, planeRightKnob, 'right');
      } else if (t.identifier === joyTouchId && joyOrigin) {
        let dx = t.clientX - joyOrigin.x;
        let dy = t.clientY - joyOrigin.y;
        const len = Math.hypot(dx, dy);
        if (len > JOY_R) {
          dx = (dx / len) * JOY_R;
          dy = (dy / len) * JOY_R;
        }
        joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        // au volant (pédales tactiles) le joystick ne fait que DIRIGER : les
        // demi-tours serrés ne partent plus en marche arrière par mégarde
        if (carMode() || state.pedalsOnly) controls.setTouchMove(state.pedalsAir ? -dy / JOY_R : 0, dx / JOY_R); // (en l'air en motoneige : avant / arrière = saltos) // (motoneige : pareil, ses pédales sont dans motoneige.js)
        else controls.setTouchMove(-dy / JOY_R, dx / JOY_R);
      } else if (t.identifier === lookTouchId && lookLast) {
        controls.addLook((t.clientX - lookLast.x) * 2.4, (t.clientY - lookLast.y) * 2.4);
        lookLast = { x: t.clientX, y: t.clientY };
      } else if (t.identifier === fireTouchId && fireLast) {
        // Visée pendant le tir : le glisser du pouce déplace la caméra
        if (!planeMode()) {
          controls.addLook((t.clientX - fireLast.x) * 2.4, (t.clientY - fireLast.y) * 2.4);
        }
        fireLast = { x: t.clientX, y: t.clientY };
      }
    }
  }, { passive: true });

  function endTouch(e) {
    for (const t of e.changedTouches) {
      if (planeLook && t.identifier === planeLook.id) {
        const bref = performance.now() - planeLook.t < 260 && Math.hypot(t.clientX - planeLook.x0, t.clientY - planeLook.y0) < 16;
        if (bref && planeLook.t - dernierAppui < 420) { controls.recentrerVue(); dernierAppui = -1e9; } else dernierAppui = bref ? planeLook.t : -1e9;
        planeLook = null;
      }
      if (t.identifier === planeLeftId) resetPlaneStick('left');
      if (t.identifier === planeRightId) resetPlaneStick('right');
      if (t.identifier === joyTouchId) {
        joyTouchId = null;
        joyOrigin = null;
        joyBase.style.display = 'none';
        controls.setTouchMove(0, 0);
      }
      if (t.identifier === lookTouchId) {
        lookTouchId = null;
        lookLast = null;
      }
    }
  }
  document.addEventListener('touchend', endTouch, { passive: true });
  document.addEventListener('touchcancel', endTouch, { passive: true });

  // Le cockpit tactile apparaît/disparaît automatiquement à l'entrée/sortie
  // de l'avion. Dans ce mode, tous les gros boutons d'action sauf TIR sont
  // masqués pour libérer les deux pouces.
  let wasPlane = false;
  let editing = false, selected = null; // éditeur de disposition des boutons (plus bas)
  const carMode = () => Boolean(controls.vehicle && !controls.vehicle.plane && !controls.vehicle.bike);
  // PÉDALES (voiture) : GAZ, FREIN / marche arrière, DRIFT = frein à main,
  // klaxon. Plusieurs doigts à la fois : chaque bouton suit son propre appui.
  const pedalDown = { gas: false, brake: false };
  const pushPedals = () => controls.setPedals(pedalDown.gas ? 1 : 0, pedalDown.brake ? 1 : 0);
  for (const [id, k] of [['#tb-gas', 'gas'], ['#tb-brake', 'brake']]) {
    const el = root.querySelector(id);
    el.addEventListener('touchstart', (e) => { e.preventDefault(); pedalDown[k] = true; el.classList.add('on'); pushPedals(); }, { passive: false });
    const up = (e) => { e.preventDefault?.(); pedalDown[k] = false; el.classList.remove('on'); pushPedals(); };
    el.addEventListener('touchend', up, { passive: false });
    el.addEventListener('touchcancel', up, { passive: true });
  }
  {
    const hb = root.querySelector('#tb-hbrake');
    hb.addEventListener('touchstart', (e) => { e.preventDefault(); hb.classList.add('on'); controls.setHandbrake(true); }, { passive: false });
    const up = (e) => { e.preventDefault?.(); hb.classList.remove('on'); controls.setHandbrake(false); };
    hb.addEventListener('touchend', up, { passive: false });
    hb.addEventListener('touchcancel', up, { passive: true });
    const ar = root.querySelector('#tb-autoradio'); // appui bref : station suivante ; maintenu : couper / remettre
    ar.addEventListener('touchstart', (e) => { e.preventDefault(); radioAuto?.(true); }, { passive: false });
    for (const t of ['touchend', 'touchcancel']) ar.addEventListener(t, (e) => { e.preventDefault?.(); radioAuto?.(false); }, { passive: false });
    root.querySelector('#tb-horn').addEventListener('touchstart', (e) => { e.preventDefault(); controls.horn(); }, { passive: false });
  }
  let wasCar = false;
  function syncPlaneUi() {
    const isPlane = planeMode();
    const isJet = Boolean(controls.vehicle?.jet || controls.vehicle?.helico); // (Tigre : même bouton, des roquettes)
    const bb = root.querySelector('#tb-bomb'), tb = controls.vehicle?.police ? 'PHARE' : controls.vehicle?.helico ? 'ROQ.' : 'BOMBE'; if (bb.textContent !== tb) bb.textContent = tb;
    const isRc = Boolean(controls.vehicle?.rcPlane);
    root.classList.toggle('plane-mode', isPlane);
    // au volant d'une voiture : le bouton CAM bascule poursuite / intérieur
    const isCar = carMode();
    root.classList.toggle('car-mode', isCar);
    if (wasCar && !isCar) {
      // sortie de voiture : pédales relâchées
      pedalDown.gas = pedalDown.brake = false;
      root.querySelectorAll('.car-pedal.on').forEach((el) => el.classList.remove('on'));
      controls.setPedals(0, 0);
      controls.setHandbrake(false);
    }
    wasCar = isCar;
    root.classList.toggle('jet-mode', isJet);
    root.classList.toggle('rc-mode', isRc);
    // Le grand prompt HUD est remplacé par le petit bouton SAUTER du cockpit.
    document.body.classList.toggle('aircraft-touch-mode', isPlane);
    if (wasPlane && !isPlane) {
      resetPlaneStick('left');
      resetPlaneStick('right');
      planeLook = null;
    }
    wasPlane = isPlane;
    if (isPlane) {
      const f = controls.flightTelemetry;
      if (f) {
        const rcCamLabels = { sol: 'PILOTE SOL', poursuite: 'POURSUITE', fpv: 'FPV' };
        const cameraMode = isRc ? ` · ${rcCamLabels[controls.vehicle?.camMode ?? 'sol']}` : '';
        const fou = state.cadransFous == null || isRc ? null : cadrans(state.cadransFous, f.altitude, f.speed); // (acte II du fort)
        planeInstruments.textContent = fou ? `GAZ ${Math.round(f.throttle * 100)}% · ${fou.vit} ${fou.uVit} · ALT ${fou.alt} ${fou.uAlt}` :
          `GAZ ${Math.round(f.throttle * 100)}% · ${Math.round(f.speed * 3.6)} km/h · ALT ${Math.round(f.altitude)} m${f.G == null ? '' : ` · ${f.G.toFixed(1).replace('.', ',')} G`}${f.mach >= 0.8 ? ` · MACH ${f.mach.toFixed(2).replace('.', ',')}` : ''}${f.pc ? ' · PC' : ''}${cameraMode}`;
      }
    }
    // Armes spéciales : TIR miroir de l'akimbo, bouton de zoom du sniper
    root.classList.toggle('akimbo-mode', Boolean(state.weaponEquipped && weapon.spec?.akimbo && !isPlane));
    root.classList.toggle('sniper-mode', Boolean(state.weaponEquipped && weapon.spec?.sniper && !isPlane));
    // Jetpack : bouton HOLD visible en vol, allumé quand l'altitude est tenue
    // Arme en main : VISER et BAS prennent la place des emotes et du tampon
    root.classList.toggle('armed-mode', Boolean(editing || (state.weaponEquipped && !isPlane && !controls.flying)));
    // rien en main, rien à commander : pas de bouton TIR (28/12/2026, Polo) — sa place reste vide
    root.classList.toggle('sans-tir', Boolean(!editing && !state.weaponEquipped && !state.tagMode && !controls.vehicle && !controls.flying && !isPlane && !state.tirAppui && !state.tirTenu && !state.peche && !inArena?.()));
    root.classList.toggle('swap-mode', Boolean(!state.weaponEquipped && !isPlane && !controls.flying && !controls.vehicle && !state.sansArme && !state.tagMode));
    poserSilhouette(root.querySelector('#tb-swap canvas'), weapon.autreId ?? weapon.id);
    root.classList.toggle('no-ads', !weapon.canAds);
    root.classList.toggle('arena-mode', Boolean(editing || inArena?.()));
    root.querySelector('#tb-aim')?.classList.toggle('active', weapon.ads > 0.5);
    root.querySelector('#tb-crouch')?.classList.toggle('active', Boolean(controls.crouched));
    root.querySelector('#tb-bas')?.classList.toggle('active', Boolean(controls.crouched));
    root.classList.toggle('fly-mode', Boolean(controls.flying));
    root.querySelector('#tb-hold')?.classList.toggle('active', Boolean(controls.hovering));
    requestAnimationFrame(syncPlaneUi);
  }
  syncPlaneUi();

  // DISPOSITION PERSONNALISÉE DES BOUTONS (menu ☰ → Réglages → Modifier) :
  // comme dans les jeux de tir mobiles, chaque bouton se fait glisser où
  // l'on veut et se redimensionne. On mémorise par EMPLACEMENT le centre du
  // bouton (en fraction de l'écran : survit à la rotation et au Fold) et son
  // échelle. VISER/emote et BAS/tampon se partagent un emplacement (ils ne
  // sont jamais visibles ensemble).
  const LAYOUT_KEY = 'lyon_touch_layout';
  const SLOTS = {
    aim: ['#tb-aim', '#tb-emote'], crouch: ['#tb-crouch', '#tb-stamp'], spray: ['#tb-spray'],
    use: ['#tb-use'], jump: ['#tb-jump'], fire: ['#tb-fire'], menu: ['#tb-menu'], tel: ['#tb-tel'], cine: ['#tb-cine'],
    bas: ['#tb-bas'], nade: ['#tb-nade'], smoke: ['#tb-smoke'], ping: ['#tb-ping'], swap: ['#tb-swap'], holster: ['#tb-holster'],
  };
  let layout = null;
  try { layout = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null'); } catch { /* défaut */ }
  function applyLayout() {
    for (const [slot, sels] of Object.entries(SLOTS)) {
      const L = layout?.[slot];
      for (const sel of sels) {
        const el = root.querySelector(sel);
        if (!el) continue;
        if (!L) {
          for (const k of ['position', 'left', 'top', 'right', 'bottom', 'width', 'height', 'zIndex']) el.style[k] = '';
          continue;
        }
        const size = (L[3] ?? 72) * L[2];
        Object.assign(el.style, {
          position: 'fixed', right: 'auto', bottom: 'auto', zIndex: 23,
          left: `${Math.round(L[0] * window.innerWidth - size / 2)}px`,
          top: `${Math.round(L[1] * window.innerHeight - size / 2)}px`,
          width: `${size}px`, height: `${size}px`,
        });
        el.classList.toggle('sel', editing && selected === slot);
      }
    }
    if (layout && !editing) degager();
    // BAS jamais déplacé alors que SAUT l'a été : il se range à sa gauche au lieu de passer dessous
    if (layout?.jump && !layout.bas) {
      const b = root.querySelector('#tb-bas'), J = layout.jump, d = (J[3] ?? 72) * J[2], x = J[0] * window.innerWidth, y = J[1] * window.innerHeight, X = window.innerWidth - 190 - 27, Y = window.innerHeight - 14 - 27;
      if (Math.hypot(x - X, y - Y) < d / 2 + 31) Object.assign(b.style, { position: 'fixed', right: 'auto', bottom: 'auto', left: `${Math.round(Math.max(8, x - d / 2 - 62))}px`, top: `${Math.round(Math.min(window.innerHeight - 62, y + d / 2 - 54))}px` });
    }
  }
  // UN BOUTON ARRIVÉ APRÈS LA DISPOSITION DU JOUEUR (📱, 🔁, ✋…) garde sa place d'origine, où un bouton déplacé peut le
  // recouvrir (29/12/2026, Polo : le téléphone était sous ☰, impossible à ouvrir) : il glisse à côté, à la place libre la plus proche
  function degager() {
    const nus = Object.entries(SLOTS).filter(([k]) => k !== 'bas' && !layout[k]), W = window.innerWidth, H = window.innerHeight; if (!nus.length) return;
    const boite = (e) => { const r = e.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, d: r.width } : null; };
    const poses = Object.keys(SLOTS).filter((k) => layout[k]).map((k) => ({ x: layout[k][0] * W, y: layout[k][1] * H, d: (layout[k][3] ?? 72) * layout[k][2] }));
    for (const [, sels] of nus) for (const s of sels) {
      const e = root.querySelector(s), b = e && boite(e); if (!b) continue;
      const q = placeLibre(b, poses, W, H); poses.push({ ...b, ...q });
      if (q.x !== b.x || q.y !== b.y) Object.assign(e.style, { position: 'fixed', right: 'auto', bottom: 'auto', zIndex: 23, left: `${Math.round(q.x - b.d / 2)}px`, top: `${Math.round(q.y - b.d / 2)}px` });
    }
  }
  const slotOf = (el) => Object.keys(SLOTS).find((s) => SLOTS[s].some((sel) => el?.closest?.(sel)));
  const layoutBar = document.createElement('div');
  layoutBar.id = 'layout-bar';
  layoutBar.className = 'hidden';
  layoutBar.innerHTML = `
    <b>Fais glisser les boutons où tu veux</b>
    <span>Taille du bouton touché :</span>
    <button data-a="minus">−</button><button data-a="plus">+</button>
    <button data-a="reset">Par défaut</button><button data-a="done" class="ok">Terminer</button>`;
  document.body.appendChild(layoutBar);
  function openLayoutEditor() {
    setMenuOpen(false);
    editing = true;
    selected = null;
    root.classList.add('layout-edit', 'armed-mode');
    state.overlayOpen = true; // gèle le jeu pendant qu'on déplace les boutons
    layoutBar.classList.remove('hidden');
    // première fois : on part des positions actuelles à l'écran (lecture
    // immédiate : la classe armed-mode vient d'afficher VISER et BAS) ; la
    // taille d'origine du bouton est mémorisée avec (elle dépend de l'écran)
    layout ??= {};
    for (const [slot, sels] of Object.entries(SLOTS)) {
      if (layout[slot]) continue;
      const el = sels.map((s) => root.querySelector(s)).find((e) => e && e.getBoundingClientRect().width > 0);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      layout[slot] = [(r.left + r.width / 2) / window.innerWidth, (r.top + r.height / 2) / window.innerHeight, 1, Math.round(r.width)];
    }
    applyLayout();
  }
  function closeLayoutEditor() {
    editing = false;
    selected = null;
    root.classList.remove('layout-edit');
    layoutBar.classList.add('hidden');
    state.overlayOpen = false;
    try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout)); } catch { /* plein */ }
    applyLayout();
    ui.toast('🎛️ Disposition enregistrée sur cet appareil.');
  }
  layoutBar.addEventListener('click', (e) => {
    const a = e.target?.dataset?.a;
    if (a === 'done') closeLayoutEditor();
    else if (a === 'reset') {
      layout = null;
      try { localStorage.removeItem(LAYOUT_KEY); } catch { /* rien */ }
      applyLayout();
      openLayoutEditor();
    } else if ((a === 'plus' || a === 'minus') && selected && layout?.[selected]) {
      layout[selected][2] = Math.max(0.6, Math.min(1.8, layout[selected][2] + (a === 'plus' ? 0.1 : -0.1)));
      applyLayout();
    }
  });
  // En mode édition, on intercepte les doigts AVANT les boutons (capture)
  let drag = null;
  const editStart = (e) => {
    if (!editing) return;
    const slot = slotOf(e.target);
    e.stopPropagation();
    e.preventDefault();
    if (!slot || !layout?.[slot]) return;
    const t = e.changedTouches[0];
    selected = slot;
    drag = { slot, id: t.identifier, dx: layout[slot][0] * window.innerWidth - t.clientX, dy: layout[slot][1] * window.innerHeight - t.clientY };
    applyLayout();
  };
  const editMove = (e) => {
    if (!editing) return;
    e.stopPropagation();
    e.preventDefault();
    if (!drag) return;
    for (const t of e.changedTouches) {
      if (t.identifier !== drag.id) continue;
      layout[drag.slot][0] = Math.max(0.04, Math.min(0.96, (t.clientX + drag.dx) / window.innerWidth));
      layout[drag.slot][1] = Math.max(0.06, Math.min(0.94, (t.clientY + drag.dy) / window.innerHeight));
      applyLayout();
    }
  };
  const editEnd = (e) => { if (!editing) return; e.stopPropagation(); drag = null; };
  root.addEventListener('touchstart', editStart, { capture: true, passive: false });
  root.addEventListener('touchmove', editMove, { capture: true, passive: false });
  root.addEventListener('touchend', editEnd, { capture: true });
  root.addEventListener('touchcancel', editEnd, { capture: true });
  window.addEventListener('resize', () => applyLayout());
  new MutationObserver(() => { if (layout && !editing && root.className !== vuClasse) { vuClasse = root.className; applyLayout(); } }).observe(root, { attributes: true, attributeFilter: ['class'] }); // (🔁 et ✋ apparaissent avec l'arme)
  let vuClasse = '';
  applyLayout();

  // Boutons
  // Boutons du menu ☰ : au CLIC (un toucher qui ne glisse pas). Avec
  // touchstart + preventDefault, un doigt posé sur un bouton ne pouvait plus
  // faire défiler la page : les dernières actions restaient hors d'atteinte.
  const tap = (id, fn) => root.querySelector(id)?.addEventListener('click', (e) => { e.preventDefault(); fn(); });
  const bind = (id, onDown, onUp) => {
    const el = root.querySelector(id);
    if (!el) return;
    el.addEventListener('touchstart', (e) => { e.preventDefault(); onDown(); }, { passive: false });
    if (onUp) {
      el.addEventListener('touchend', (e) => { e.preventDefault(); onUp(); }, { passive: false });
      el.addEventListener('touchcancel', () => onUp(), { passive: true });
    }
  };

  // Menu ☰ : panneau semi-transparent à pages. Tant qu'il est ouvert, les
  // gestes de pilotage sont bloqués par state.overlayOpen.
  const menu = root.querySelector('#touch-menu');
  const inventoryGrid = root.querySelector('#menu-inventory');
  const sprayPalette = root.querySelector('#spray-palette');
  const sprayColorGrid = root.querySelector('#spray-color-grid');
  const sprayColorButton = root.querySelector('#tb-color');

  function renderSprayPalette() {
    const level = state.level ?? 1;
    sprayColorGrid.innerHTML = PAINT_COLORS.map((paintColor, index) => {
      const locked = COLOR_MIN_LEVEL[index] > level;
      const active = spray.colorIndex === index;
      const label = locked ? `NIV ${COLOR_MIN_LEVEL[index]}` : active ? 'ÉQUIPÉE' : 'CHOISIR';
      return `<button class="spray-color-swatch${active ? ' active' : ''}${locked ? ' locked' : ''}"
        data-spray-color="${index}" style="--spray-color:${paintColor}"
        role="option" aria-selected="${active}" aria-label="Couleur ${index + 1}${locked ? `, niveau ${COLOR_MIN_LEVEL[index]} requis` : ''}"
        ${locked ? 'disabled' : ''}>
          <span></span><small>${label}</small>
        </button>`;
    }).join('');
  }

  function setSprayPaletteOpen(open) {
    sprayPalette.classList.toggle('hidden', !open);
    sprayColorButton.classList.toggle('active', open);
    sprayColorButton.setAttribute('aria-expanded', String(open));
    if (open) {
      renderSprayPalette();
      requestAnimationFrame(() => sprayPalette.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    }
  }

  function renderInventory() {
    const specialItems = [
      { id: 'tenue', emoji: tenue().emoji, title: `Tenue : ${tenue().nom}`, found: true, active: false, hint: 'Soldat, garde royal, poilu, tenues de ville', action: 'CHANGER' },
      { id: 'guitare', emoji: '🎸', title: 'Guitare', found: aLaGuitare(), active: state.instrument === 'guitare', hint: 'À prendre chez le luthier, au sud de Bellecour', action: state.instrument === 'guitare' ? 'RANGER' : 'JOUER' },
      {
        id: 'jetpack', emoji: '🚀', title: 'Jetpack',
        found: state.hasJetpack, active: controls.flying,
        hint: 'À trouver à la pointe de la Confluence',
        action: controls.flying ? 'RANGER' : 'UTILISER',
      },
      {
        id: 'rc-plane', emoji: '📡', title: 'Avion RC',
        found: state.hasRcPlane, active: Boolean(controls.vehicle?.rcPlane),
        hint: 'À trouver sur le tarmac de l’aéroport',
        action: controls.vehicle?.rcPlane ? 'RANGER' : 'PILOTER',
      },
      {
        id: 'radio', emoji: '📻', title: 'Radio portable',
        found: state.hasRadio, active: state.boombox > 0,
        hint: 'À récupérer devant la salle d’arcade',
        action: state.boombox > 0 ? 'CHANGER' : 'UTILISER',
      },
      {
        id: 'brevet-rc', emoji: '🎓', title: 'Brevet d’aéromodélisme',
        found: state.inventory.includes('brevet-rc'), active: false,
        hint: 'Décolle l’avion RC et essaie toutes les commandes',
        action: '',
      },
      {
        id: 'carte-gone', emoji: '🎴', title: 'Carte dédicacée de Guignol',
        found: state.inventory.includes('carte-gone'), active: false,
        hint: 'Monsieur Gaspard, le bouquiniste, a une drôle d’histoire de cartes postales',
        action: '',
      },
      {
        id: 'brevet-avion', emoji: '🛩️', title: 'Brevet de pilote',
        found: state.inventory.includes('brevet-avion'), active: false,
        hint: 'Décolle un avion à hélice (il ouvre le Rafale)',
        action: '',
      },
    ];
    const weapons = weapon.inventory.map((item) => ({
      id: `weapon:${item.id}`, emoji: item.emoji, title: item.nom,
      found: true, active: item.equipped,
      hint: ['ak', 'couteau', 'papillon', 'karambit'].includes(item.id) ? 'Équipement de départ' : 'Ramassée dans la ville',
      action: item.equipped ? 'ÉQUIPÉE' : 'ÉQUIPER',
    }));
    inventoryGrid.innerHTML = [...specialItems, ...weapons].map((item) => `
      <article class="inventory-card${item.found ? '' : ' locked'}${item.active ? ' active' : ''}">
        <span class="inventory-icon">${item.found ? item.emoji : '🔒'}</span>
        <div class="inventory-copy">
          <b>${item.title}</b>
          <small>${item.active ? 'En cours d’utilisation' : item.hint}</small>
        </div>
        ${item.found
          ? (item.action ? `<button data-inventory-action="${item.id}">${item.action}</button>` : '')
          : '<span class="inventory-locked">NON TROUVÉ</span>'}
      </article>
    `).join('');
  }

  function renderSettings() {
    root.querySelector('#menu-player').textContent = state.auth?.name ? `JOUEUR · ${state.auth.name}` : '';
    const mic = root.querySelector('#tb-mic');
    const micOn = Boolean(voice?.isOn?.());
    mic.querySelector('span').textContent = micOn ? 'Micro : ACTIF' : 'Micro de proximité';
    mic.classList.toggle('active', micOn);
    for (const btn of root.querySelectorAll('[data-quality]')) {
      btn.classList.toggle('active', btn.dataset.quality === quality?.level);
    }
    // carte du crew (Guerre des quartiers) : bien visible tant qu'on n'en a pas
    const crew = crewInfo?.();
    const card = root.querySelector('#tb-crew');
    card.classList.toggle('none', !crew);
    card.style.setProperty('--crew', crew?.couleur ?? 'var(--neon)');
    card.innerHTML = crew
      ? `<b>🏴</b><span><small>MON CREW</small>${crew.nom}</span><i>VOIR LA GUERRE ›</i>`
      : '<b>🏴</b><span><small>GUERRE DES QUARTIERS</small>Rejoins un crew : tes tags feront gagner ton quartier</span><i>CHOISIR ›</i>';
  }

  let lastPage = 'play'; // le menu rouvre sur la dernière page vue
  function showMenuPage(name) {
    lastPage = name;
    for (const tab of root.querySelectorAll('[data-menu-tab]')) {
      tab.classList.toggle('active', tab.dataset.menuTab === name);
    }
    for (const page of root.querySelectorAll('[data-menu-page]')) {
      page.classList.toggle('hidden', page.dataset.menuPage !== name);
    }
    if (name === 'inventory') renderInventory();
    renderSettings();
    if (name !== 'play') setSprayPaletteOpen(false);
    root.querySelector('.touch-menu-content').scrollTop = 0;
  }

  function setMenuOpen(open) {
    if (open && state.overlayOpen) return;
    menu.classList.toggle('hidden', !open);
    state.overlayOpen = open;
    if (open) {
      document.exitPointerLock?.();
      setSprayPaletteOpen(false);
      showMenuPage(lastPage);
    }
  }
  const closeMenu = () => setMenuOpen(false);
  const closeThen = (fn) => () => { closeMenu(); fn?.(); };

  bind('#tb-menu', () => setMenuOpen(true));
  bind('#tb-tel', () => telephone?.());
  bind('#tb-cine', () => window.dispatchEvent(new Event('lyon:cinema'))); // (aux commandes : à côté du téléphone, 30/12/2026)
  addEventListener('lyon:menu', (e) => { setMenuOpen(true); if (e.detail && !menu.classList.contains('hidden')) showMenuPage(e.detail); }); // (world/geek.js : « ouvre les réglages »)
  tap('#tb-menu-close', closeMenu);
  menu.addEventListener('touchstart', (e) => {
    if (e.target === menu) { e.preventDefault(); closeMenu(); }
  }, { passive: false });
  for (const tab of root.querySelectorAll('[data-menu-tab]')) {
    tab.addEventListener('click', () => showMenuPage(tab.dataset.menuTab));
  }
  inventoryGrid.addEventListener('click', (e) => {
    const button = e.target.closest?.('[data-inventory-action]');
    if (!button) return;
    e.preventDefault();
    const id = button.dataset.inventoryAction;
    closeMenu();
    if (id === 'tenue') window.dispatchEvent(new Event('lyon:tenue'));
    else if (id === 'guitare') window.dispatchEvent(new Event('lyon:guitare'));
    else if (id === 'jetpack') jetpack?.();
    else if (id === 'rc-plane') rcPlane?.();
    else if (id === 'radio') radio?.();
    else if (id.startsWith('weapon:')) weapon.equip(id.slice(7));
  });
  sprayColorGrid.addEventListener('click', (e) => {
    const button = e.target.closest?.('[data-spray-color]');
    if (!button || button.disabled) return;
    e.preventDefault();
    if (spray.setColor(Number(button.dataset.sprayColor))) renderSprayPalette();
  });

  { // ROUE DES EMOTES (ui/roue.js) : garder le doigt et glisser vers un geste, ou toucher deux fois
    const b = root.querySelector('#tb-emote');
    let doigt = null;
    b.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      doigt = { id: t.identifier, x: t.clientX, y: t.clientY };
      emotes?.roue.ouvrir();
    }, { passive: false });
    b.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) if (doigt && t.identifier === doigt.id) emotes?.roue.viser(t.clientX - doigt.x, t.clientY - doigt.y);
      e.preventDefault();
    }, { passive: false });
    const fin = (e) => { for (const t of e.changedTouches) if (doigt && t.identifier === doigt.id) { doigt = null; emotes?.roue.relacher(); } };
    b.addEventListener('touchend', (e) => { e.preventDefault(); fin(e); }, { passive: false });
    b.addEventListener('touchcancel', fin, { passive: true });
  }
  // SAUT : en vol (jetpack ou avion) le maintien = poussée, sinon saut
  // simple. En jetpack, GLISSER le doigt vers le haut depuis ce bouton
  // enclenche HOLD : l'altitude est maintenue, on circule librement.
  const jumpBtn = root.querySelector('#tb-jump');
  const holdBtn = root.querySelector('#tb-hold');
  let jumpTouch = null;
  jumpBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    jumpTouch = { id: t.identifier, y: t.clientY, held: false, at: performance.now() };
    if (controls.flying || controls.vehicle?.plane) controls.setTouchThrust(true);
    // au volant : maintenu = frein à main (drift), touché bref = klaxon
    else if (controls.vehicle) controls.setHandbrake(true);
    else { controls.jump(); controls.setJumpHeld?.(true); } // (maintenu : saut chargé à ski, glisse.js)
  }, { passive: false });
  jumpBtn.addEventListener('touchmove', (e) => {
    if (!jumpTouch || !controls.flying) return;
    for (const t of e.changedTouches) {
      if (t.identifier !== jumpTouch.id || jumpTouch.held) continue;
      if (jumpTouch.y - t.clientY > 60) {
        jumpTouch.held = true;
        controls.setTouchThrust(false);
        controls.setHover(true);
        ui.toast('🚁 HOLD : altitude maintenue — SAUT ou re-toucher HOLD pour libérer.');
        navigator.vibrate?.(18);
      }
    }
    e.preventDefault();
  }, { passive: false });
  const jumpEnd = (e) => {
    if (!jumpTouch) return;
    for (const t of e.changedTouches) {
      if (t.identifier !== jumpTouch.id) continue;
      controls.setJumpHeld?.(false);
      if (!jumpTouch.held) controls.setTouchThrust(false);
      if (controls.vehicle && !controls.vehicle.plane) {
        controls.setHandbrake(false);
        if (performance.now() - jumpTouch.at < 180) controls.horn();
      }
      jumpTouch = null;
    }
  };
  jumpBtn.addEventListener('touchend', (e) => { e.preventDefault(); jumpEnd(e); }, { passive: false });
  jumpBtn.addEventListener('touchcancel', jumpEnd, { passive: true });
  bind('#tb-hold', () => controls.setHover(!controls.hovering));
  bind('#tb-use', () => interact());
  tap('#tb-layout', () => openLayoutEditor());
  tap('#tb-compte', closeThen(() => window.dispatchEvent(new Event('lyon:compte'))));
  { // champ de vision (player/fov.js)
    const r = root.querySelector('#tb-fov'), v = root.querySelector('#tb-fov-v');
    const show = () => { r.value = fovH(); v.textContent = `${fovH()}°`; };
    show();
    r.addEventListener('input', () => { setFovH(Number(r.value)); show(); });
    for (const ev of ['touchstart', 'touchmove']) r.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    const rb = root.querySelector('#tb-fovb'), vb = root.querySelector('#tb-fovb-v'), showB = () => { rb.value = fovBordH(); vb.textContent = `${fovBordH()}°`; };
    showB(); rb.addEventListener('input', () => { setFovBordH(Number(rb.value)); showB(); });
    for (const ev of ['touchstart', 'touchmove']) rb.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  }
  // arme suivante, toujours à portée de pouce l'arme en main (17/12/2026,
  // Polo : sans clavier on ne pouvait pas prendre le bazooka de la démolition)
  // BOUTON D'ARMES (28/12/2026, demande de Polo) : mains vides il montre l'arme et la sort ; ensuite, un appui bref
  // alterne entre les deux armes de la paire, un appui long (ou un doigt qui glisse) ouvre la roue
  {
    const b = root.querySelector('#tb-swap'); let doigt = null;
    b.addEventListener('touchstart', (e) => {
      e.preventDefault(); if (doigt || root.classList.contains('layout-edit')) return;
      const t = e.changedTouches[0]; doigt = { id: t.identifier, x: t.clientX, y: t.clientY, attente: setTimeout(() => { if (doigt) doigt.roue = state.roueArmes?.ouvrir(); }, 300) };
    }, { passive: false });
    b.addEventListener('touchmove', (e) => {
      e.preventDefault(); const t = [...e.changedTouches].find((q) => q.identifier === doigt?.id); if (!t) return;
      const dx = t.clientX - doigt.x, dy = t.clientY - doigt.y;
      if (!doigt.roue && Math.hypot(dx, dy) > 26) { clearTimeout(doigt.attente); doigt.roue = state.roueArmes?.ouvrir(); }
      if (doigt.roue) state.roueArmes.viser(dx, dy);
    }, { passive: false });
    const fin = (e, annule) => {
      if (![...e.changedTouches].some((q) => q.identifier === doigt?.id)) return; const d = doigt; doigt = null; clearTimeout(d.attente);
      if (d.roue) { if (annule) state.roueArmes.fermer(); else state.roueArmes.relacher(); } else if (!annule) weapon.cycle();
    };
    b.addEventListener('touchend', (e) => { e.preventDefault(); fin(e, false); }, { passive: false });
    b.addEventListener('touchcancel', (e) => fin(e, true), { passive: true });
  }
  // ranger l'arme sans passer par le menu (19/12/2026, demande de Polo)
  bind('#tb-holster', () => { if (state.weaponEquipped) weapon.toggle(false); });
  bind('#tb-nade', () => throwNade?.('f'));
  bind('#tb-smoke', () => throwNade?.('s'));
  // marquage d'équipe (arène) : même chemin que la touche H
  bind('#tb-ping', () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH', key: 'h' })));
  bind('#tb-aim', () => weapon.toggleAds());
  bind('#tb-crouch', () => controls.toggleCrouch());
  bind('#tb-bas', () => controls.toggleCrouch()); // le même, sans arme en main (24/12/2026)
  bind('#tb-spray', () => spray.toggleMode()); // mode bombe de peinture
  bind('#tb-stamp', () => spray.stampTag());
  tap('#tb-color', () => setSprayPaletteOpen(sprayPalette.classList.contains('hidden')));
  tap('#tb-gun', closeThen(() => weapon.toggle()));
  tap('#tb-map', closeThen(() => map?.()));
  tap('#tb-arme', closeThen(() => weapon.cycle())); // change d'arme (celles ramassées)
  tap('#tb-radio', closeThen(() => radio?.())); // enceinte portable (morceau suivant)
  tap('#tb-radios-rue', () => { // voitures, terrasses, Le Sucre
    const on = radiosRue?.()?.basculerRue();
    if (on != null) ui.toast(on ? '🎶 Musique de la ville : allumée.' : '🎶 Musique de la ville : coupée.');
  });
  tap('#tb-boombox-pose', closeThen(() => placeBoombox?.())); // poser/reprendre au sol
  tap('#tb-tag', closeThen(() => tagEditor.open()));
  tap('#tb-chat', closeThen(() => ui.openChat()));
  tap('#tb-walk-view', closeThen(toggleWalkView));
  tap('#tb-cinema', closeThen(() => cinema?.()));
  // jumelles, skis, parapente : mêmes touches que le clavier (voyage.js, glisse.js)
  const touche = (code) => () => window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  tap('#tb-jumelles', closeThen(touche('KeyZ')));
  tap('#tb-ski', closeThen(touche('KeyK')));
  tap('#tb-vol', closeThen(touche('KeyY')));
  tap('#tb-wing', closeThen(touche('KeyX')));
  // voyage Lyon ↔ Chamonix (monde de montagne, world/montagne.js)
  tap('#tb-escorte', closeThen(() => window.dispatchEvent(new Event('lyon:escorte')))); // escorte.js
  tap('#tb-exercice', closeThen(() => window.dispatchEvent(new Event('lyon:exercice')))); // missiles.js
  tap('#tb-ville', () => {
    const q = new URLSearchParams(location.search);
    if (q.has('ville')) q.delete('ville'); else q.set('ville', 'chamonix');
    try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* rien */ } location.search = q.toString();
  });
  tap('#tb-course', () => { // course Lyon → Mont Blanc par la route (world/routeAlpes.js)
    const q = new URLSearchParams(location.search);
    q.set('ville', 'route');
    try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* rien */ } location.search = q.toString();
  });
  tap('#tb-montsdor', () => { // course de côte de Limonest (world/montsdor.js)
    const q = new URLSearchParams(location.search);
    q.set('ville', 'montsdor'); q.delete('arrivee');
    try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* rien */ } location.search = q.toString();
  });
  tap('#tb-foret', closeThen(() => window.dispatchEvent(new CustomEvent('lyon:voyage', { detail: 'foret' })))); // world/foret
  for (const id of ['ciel', 'bellecour', 'bron', 'fort']) tap(`#tb-v-${id}`, closeThen(() => window.dispatchEvent(new CustomEvent('lyon:voyage', { detail: id })))); // world/voyages.js
  tap('#tb-photo', closeThen(() => capture?.toggleMode())); // mode photo : zoom + 📸
  tap('#tb-lb', closeThen(() => ui.toggleLeaderboards()));
  tap('#tb-admin', closeThen(() => admin?.()));
  tap('#tb-perfs', closeThen(() => window.dispatchEvent(new Event('lyon:perfs')))); // bancPerfs.js
  tap('#tb-boite', closeThen(() => window.dispatchEvent(new Event('lyon:boite')))); // boiteNoire.js
  tap('#tb-tele', closeThen(() => toutTelecharger((m) => ui?.toast?.(m, 6000)))); // (ui/telecharger.js)
  tap('#tb-chrono', closeThen(afficherChronos)); // chrono du chargement (chrono.js)
  tap('#tb-idees', closeThen(() => idees?.()));
  tap('#tb-report', closeThen(() => report?.()));
  tap('#tb-qz', closeThen(() => quartiers?.()));
  tap('#tb-crew', closeThen(() => quartiers?.()));
  tap('#tb-telephone', closeThen(() => telephone?.()));
  tap('#tb-banque', closeThen(() => dispatchEvent(new Event('lyon:banque'))));
  tap('#tb-enquete', closeThen(() => enquete?.()));
  tap('#tb-cristaux', closeThen(() => window.dispatchEvent(new Event('lyon:cristaux')))); // carnet (ui/cristaux.js)
  tap('#tb-clip', closeThen(() => clip?.()));
  tap('#tb-mic', () => {
    Promise.resolve(voice?.toggleMic()).finally(() => setTimeout(renderSettings, 50));
  });
  tap('#tb-invite', () => invite?.());
  for (const button of root.querySelectorAll('[data-quality]')) {
    button.addEventListener('click', (e) => {
      e.preventDefault();
      quality?.set(button.dataset.quality);
      renderSettings();
      if (quality) conseilQualite(quality.label);
    });
  }
  tap('#tb-fs', () => {
    const D = cadre.doc(), el = D.documentElement;
    if (D.fullscreenElement || D.webkitFullscreenElement) {
      (D.exitFullscreen || D.webkitExitFullscreen)?.call(D);
    } else {
      (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el).catch(() => {});
      if (screen.orientation?.lock) screen.orientation.lock('landscape').catch(() => {});
    }
  });
  // À pied, TIR équipe l'arme si besoin. En jetpack, il commande les deux
  // mitraillettes fixées aux avant-bras. Dans un avion, les deux boutons
  // commandent uniquement les mitrailleuses de bord.
  const fireButtons = [
    root.querySelector('#tb-fire'),
    root.querySelector('#tb-fire-left'),
  ];
  // Akimbo : le TIR miroir (gauche) ne commande QUE le pistolet gauche
  const fire2 = root.querySelector('#tb-fire2');
  fire2.addEventListener('touchstart', (e) => {
    e.preventDefault();
    weapon.setTrigger(true, 'l');
  }, { passive: false });
  const fire2End = (e) => { e.preventDefault?.(); weapon.setTrigger(false, 'l'); };
  fire2.addEventListener('touchend', fire2End, { passive: false });
  fire2.addEventListener('touchcancel', fire2End, { passive: true });
  for (const fireBtn of fireButtons) fireBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    fireTouchId = t.identifier;
    fireLast = { x: t.clientX, y: t.clientY };
    if (planeMode()) {
      controls.setPlaneTrigger(true);
    } else if (state.tagMode) {
      spray.setPaint(true);
    } else if (controls.flying) {
      jetpackGuns?.setTrigger(true);
    } else if (state.tirTenu) {
      state.tirTenu(true); // (canon du Tigre : world/equipage.js)
    } else if (state.tirAppui) {
      state.tirAppui(); // (poste de tir d'une mission : world/fort/interception.js)
    } else if (state.peche) {
      state.pecheAppui?.(); // canne en main : TIR = ferrer / mouliner, pas sortir l'arme
    } else if (performance.now() - (state.pecheFin || -1e9) < 1500) {
      // la partie de pêche vient de finir (raté, casse) : un doigt encore sur TIR ne sort pas l'arme
    } else {
      if (!state.weaponEquipped) weapon.toggle(true);
      weapon.setTrigger(true);
    }
  }, { passive: false });
  const fireEnd = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier !== fireTouchId) continue;
      fireTouchId = null;
      fireLast = null;
      controls.setPlaneTrigger(false);
      jetpackGuns?.setTrigger(false);
      spray.setPaint(false);
      weapon.setTrigger(false);
    }
  };
  for (const fireBtn of fireButtons) {
    fireBtn.addEventListener('touchend', (e) => { e.preventDefault(); fireEnd(e); }, { passive: false });
    fireBtn.addEventListener('touchcancel', fireEnd, { passive: true });
  }
  // Lunette du fusil de précision : bascule ×6 ↔ ×12
  const zoomBtn = root.querySelector('#tb-zoom');
  bind('#tb-zoom', () => {
    const z = weapon.toggleScopeZoom();
    zoomBtn.textContent = `×${z}`;
  });
  bind('#tb-bomb', () => controls.dropPlaneBomb());
  bind('#tb-exit-plane', () => {
    if (controls.vehicle?.rcPlane) rcPlane?.();
    else interact();
  });
  bind('#tb-camera', () => {
    if (document.body.classList.contains('cinema')) return document.querySelector('#cinema-ui [data-c=suite]')?.click(); // plan suivant
    if (controls.vehicle && !controls.vehicle.plane) {
      const m = controls.toggleCarCamera();
      if (m) ui.toast(m === 'poursuite' ? '📷 Caméra poursuite' : '📷 Vue intérieure');
      return;
    }
    const mode = controls.togglePlaneCamera();
    const labels = {
      sol: '📷 Vue du pilote au sol',
      poursuite: '📷 Caméra poursuite',
      fpv: '📷 Caméra embarquée',
      cockpit: '📷 Caméra embarquée',
    };
    if (mode) ui.toast(labels[mode] ?? `📷 ${mode}`);
  });
}
