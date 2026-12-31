import { adopter, ouvrirCompte, recharger } from './compte.js';
import { boutonGoogle, envoyerJeton } from '../compte/google.js';
import { scoreText } from '../../../shared/choulans.js';
import { state, apiFetch } from '../state.js';
import { EN, setLang } from '../i18n.js';
import { IS_TOUCH } from '../player/controls.js';
import { ACHIEVEMENTS, levelOf, xpForLevel } from '../progress.js';
import { PAINT_COLORS, COLOR_MIN_LEVEL } from '../tags/spray.js';
import { audio } from '../audio.js';

export function createUi() {
  // --- HUD permanent ---
  const hud = document.createElement('div');
  hud.id = 'hud';
  hud.innerHTML = `
    <div id="crosshair"></div>
    <div id="scope" class="hidden">
      <div class="scope-h"></div>
      <div class="scope-v"></div>
      <span id="scope-zoom"></span>
    </div>
    <div id="prompt" class="hidden"></div>
    <div id="hud-info"></div>
    <div id="hud-range" class="hidden"></div>
    <div id="hud-ammo" class="hidden"></div>
    <div id="toasts"></div>
    <div id="hud-compass"><div id="compass-strip"></div><i></i><span id="compass-deg">000</span></div><div id="compass-caps"></div>
    <div id="hud-contact" class="hidden"><div id="contact-arc"></div><div id="contact-label"></div></div>
    <div id="hud-hp"><span class="hp-label">VITAL</span><span id="hp-num">100</span><div id="hp-bar"><i></i></div></div>
    <div id="hud-xp">
      <span id="xp-level">NIV 1</span>
      <div id="xp-bar"><div id="xp-fill"></div></div>
    </div>
    <div id="hud-daily" class="hidden" title="Défis du jour (L)">🎯 0/3</div>
    <div id="hud-quest" class="hidden"></div>
    <div id="levelbanner" class="hidden"></div>
    <div id="mic-indicator" class="hidden">🎤 EN DIRECT</div>
    <div id="chatfeed"></div>
    <div id="chatbox" class="hidden"><input type="text" id="chatinput" maxlength="120" placeholder="Message de proximité… (Entrée pour envoyer)"></div>
    <div id="killbanner" class="hidden"></div>
    <div id="hitmarker" class="hidden"></div>
    <div id="scorepop"></div>
    <div id="mount-tag" class="hidden">▂ APPUYÉ</div>
    <div id="lowhp"></div>
    <div id="deathscreen" class="hidden">
      <div id="death-title"></div>
      <div id="death-sub">Retour à Bellecour…</div>
    </div>
    <div id="tagmode-hint" class="hidden"></div>
    <div id="help">
      ZQSD bouger (sprint et sprint tactique automatiques, rechargés par un saut ou une glissade) · Espace saut · Maj s'accroupir (en course : glissade, réappuyer pour l'annuler) · E interagir<br>
      clic tirer · clic droit viser à l'épaule · Tab scores (arène) · <b>N commandes (touches, manette)</b><br>
      Arène : A grenade · W fumigène (touches physiques Q et Z d'un clavier anglais)<br>
      F bombe de peinture (clic = graffiti, molette = couleur) · G poser ton tag<br>
      T éditeur de tags · 1 arme · 2 changer d'arme · R recharger · 3 emotes (maintenu + souris) · 5 🖕<br>
      M carte · B enceinte / radio (maintenu : couper) · J jetpack (ranger/sortir) · L classements/succès · C photo · O graphismes · P admin
    </div>`;
  document.body.appendChild(hud);
  const vignette = document.createElement('div');
  vignette.id = 'vignette';
  document.body.appendChild(vignette);

  const hpEl = hud.querySelector('#hud-hp');
  const crosshairEl = hud.querySelector('#crosshair');
  const killbannerEl = hud.querySelector('#killbanner');
  const tagHintEl = hud.querySelector('#tagmode-hint');
  const chatfeedEl = hud.querySelector('#chatfeed');
  const chatboxEl = hud.querySelector('#chatbox');
  const chatinputEl = hud.querySelector('#chatinput');
  let vignetteTimer = null;
  let killbannerTimer = null;
  let chatSend = null;

  function onChatSend(fn) { chatSend = fn; }

  const micEl = hud.querySelector('#mic-indicator');
  function setMicState(on) {
    micEl.classList.toggle('hidden', !on);
    document.getElementById('tb-mic')?.classList.toggle('on', on);
  }

  function addChatLine(name, text, mine = false) {
    const line = document.createElement('div');
    line.className = 'chatline';
    line.innerHTML = `<b style="color:${mine ? 'var(--neon)' : '#ffd56b'}">${escapeHtml(name)}</b> ${escapeHtml(text)}`;
    chatfeedEl.appendChild(line);
    while (chatfeedEl.children.length > 6) chatfeedEl.firstChild.remove();
    setTimeout(() => {
      line.style.opacity = '0';
      setTimeout(() => line.remove(), 600);
    }, 9000);
  }

  function openChat() {
    if (state.overlayOpen) return;
    chatboxEl.classList.remove('hidden');
    state.chatOpen = true;
    state.overlayOpen = true; // bloque déplacements/tir pendant la saisie
    document.exitPointerLock?.();
    setTimeout(() => chatinputEl.focus(), 30);
  }
  function closeChat() {
    chatboxEl.classList.add('hidden');
    chatinputEl.value = '';
    state.chatOpen = false;
    state.overlayOpen = false;
  }
  chatinputEl.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      const text = chatinputEl.value.trim();
      if (text && chatSend) {
        chatSend(text);
        addChatLine(state.auth?.name ?? 'moi', text, true);
      }
      closeChat();
    } else if (e.key === 'Escape') {
      closeChat();
    }
  });

  // --- XP, niveaux, confettis ---
  const xpLevelEl = hud.querySelector('#xp-level');
  const xpFillEl = hud.querySelector('#xp-fill');
  const levelBannerEl = hud.querySelector('#levelbanner');
  let levelBannerTimer = null;

  function spawnConfetti(n = 36) {
    const colors = ['#ff3df0', '#00ffd5', '#ffe14d', '#ff5252', '#4da6ff', '#4dff6a'];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'confetti';
      c.style.left = `${8 + Math.random() * 84}vw`;
      c.style.background = colors[i % colors.length];
      c.style.animationDelay = `${Math.random() * 0.4}s`;
      c.style.animationDuration = `${1.4 + Math.random() * 1.2}s`;
      c.style.transform = `rotate(${Math.random() * 360}deg)`;
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 3200);
    }
  }

  function setXp(xp, { silent = false } = {}) {
    const prevLevel = state.level ?? 1;
    state.xp = xp;
    state.level = levelOf(xp);
    const cur = xpForLevel(state.level);
    const next = xpForLevel(state.level + 1);
    xpLevelEl.textContent = `NIV ${state.level}`;
    xpFillEl.style.width = `${Math.round(((xp - cur) / (next - cur)) * 100)}%`;
    if (!silent && state.level > prevLevel) {
      levelBannerEl.textContent = `⭐ NIVEAU ${state.level} !`;
      levelBannerEl.classList.remove('hidden');
      levelBannerEl.style.animation = 'none';
      void levelBannerEl.offsetWidth;
      levelBannerEl.style.animation = '';
      clearTimeout(levelBannerTimer);
      levelBannerTimer = setTimeout(() => levelBannerEl.classList.add('hidden'), 2600);
      spawnConfetti(44);
      audio.levelUp();
      navigator.vibrate?.([30, 30, 60]);
      // Couleur de bombe débloquée à ce niveau ?
      const newColors = PAINT_COLORS.filter((_, i) => COLOR_MIN_LEVEL[i] === state.level);
      if (newColors.length > 0) {
        toast(`🌈 Nouvelle couleur de bombe débloquée ! (molette ou bouton 🌈)`);
      }
    }
  }

  function achievementUnlocked(a) {
    toast(`🏆 Succès débloqué : ${a.icon} ${a.name} — ${a.desc}`);
    spawnConfetti(24);
    audio.trophy();
  }

  // Hitmarker : croix furtive au centre quand un tir touche
  const hitmarkerEl = hud.querySelector('#hitmarker');
  let hitmarkerTimer = null;
  // Quatre traits en croix ouverte au centre (le point visé reste visible) ;
  // `kill` = élimination confirmée : rouge, plus grande, plus longue
  const TICKS = '<i></i><i></i><i></i><i></i>';
  let killUntil = 0;
  function hitmarker(headshot = false, kill = false) {
    const now = performance.now();
    if (!kill && now < killUntil) return; // une touche ne recouvre pas la croix d'élimination
    if (kill) killUntil = now + 380;
    hitmarkerEl.classList.remove('hidden', 'blocked');
    hitmarkerEl.classList.toggle('headshot', headshot);
    hitmarkerEl.classList.toggle('kill', kill);
    hitmarkerEl.innerHTML = TICKS;
    hitmarkerEl.style.animation = 'none';
    void hitmarkerEl.offsetWidth;
    hitmarkerEl.style.animation = '';
    clearTimeout(hitmarkerTimer);
    hitmarkerTimer = setTimeout(() => hitmarkerEl.classList.add('hidden'), kill ? 380 : headshot ? 220 : 130);
  }

  // Balle arrêtée par un bouclier : écu gris à la place de la croix
  function blocked() {
    hitmarkerEl.classList.remove('hidden', 'headshot', 'kill');
    hitmarkerEl.classList.add('blocked');
    hitmarkerEl.textContent = '🛡';
    clearTimeout(hitmarkerTimer);
    hitmarkerTimer = setTimeout(() => hitmarkerEl.classList.add('hidden'), 260);
  }

  // Lunette du fusil de précision : vignette noire + croisée + zoom affiché
  const scopeEl = hud.querySelector('#scope');
  const scopeZoomEl = hud.querySelector('#scope-zoom');
  function setScope(zoom) {
    scopeEl.classList.toggle('hidden', zoom == null);
    if (zoom != null) scopeZoomEl.textContent = `×${zoom}`;
  }

  // Réticule masquable (vue « pilote au sol » de l'avion RC : rien à viser)
  let crosshairShown = true;
  function showCrosshair(v) {
    const on = Boolean(v);
    if (on === crosshairShown) return;
    crosshairShown = on;
    crosshairEl.style.display = on ? '' : 'none';
  }

  // Réticule dynamique : les repères s'écartent avec la dispersion de l'arme
  let lastGap = -1;
  // Arme appuyée sur un rebord / contre un angle de mur (visée stabilisée)
  const mountEl = hud.querySelector('#mount-tag');
  let mountOn = false;
  function setMounted(on) {
    if (on === mountOn) return;
    mountOn = on;
    mountEl.classList.toggle('hidden', !on);
  }
  function setSpread(px) {
    const gap = Math.round(Math.min(60, px));
    if (gap === lastGap) return;
    lastGap = gap;
    crosshairEl.style.setProperty('--gap', `${gap}px`);
  }

  // Écran de mort : voile rouge sombre + nom du tueur, disparaît tout seul
  const deathEl = hud.querySelector('#deathscreen');
  let deathTimer = null;
  function deathScreen(byName, cause, riposte = null) { // riposte : { titre, sous } (world/riposte.js)
    deathEl.querySelector('#death-title').textContent = cause === 'curiosite'
      ? '💀 Victime de ta curiosité — la prochaine fois : TAP RACK !'
      : riposte ? riposte.titre : `💀 Abattu par ${byName}`;
    deathEl.classList.toggle('riposte', !!riposte);
    if (riposte) { const s = document.createElement('small'); s.textContent = riposte.sous; deathEl.querySelector('#death-title').append(s); }
    deathEl.classList.remove('hidden');
    deathEl.style.opacity = '1';
    clearTimeout(deathTimer);
    deathTimer = setTimeout(() => {
      deathEl.style.opacity = '0';
      setTimeout(() => deathEl.classList.add('hidden'), 450);
    }, riposte ? 3600 : 1600);
  }

  function killBanner(text) {
    killbannerEl.textContent = text;
    killbannerEl.classList.remove('hidden');
    killbannerEl.style.animation = 'none';
    void killbannerEl.offsetWidth; // relance l'animation CSS
    killbannerEl.style.animation = '';
    clearTimeout(killbannerTimer);
    killbannerTimer = setTimeout(() => killbannerEl.classList.add('hidden'), 1900);
  }

  function setTagMode(paintColor) {
    if (paintColor) {
      crosshairEl.style.background = paintColor;
      crosshairEl.style.width = '12px';
      crosshairEl.style.height = '12px';
      crosshairEl.style.margin = '-6px';
      tagHintEl.textContent = `🎨 Mode bombe — clic : graffiti à main levée · G : poser ton tag · molette : couleur`;
      tagHintEl.style.borderColor = paintColor;
      tagHintEl.classList.remove('hidden');
    } else {
      crosshairEl.style.background = 'rgba(255, 255, 255, 0.9)';
      crosshairEl.style.width = '6px';
      crosshairEl.style.height = '6px';
      crosshairEl.style.margin = '-3px';
      tagHintEl.classList.add('hidden');
    }
  }

  const hpNumEl = hud.querySelector('#hp-num');
  const lowHpEl = hud.querySelector('#lowhp');
  const hpFillEl = hud.querySelector('#hp-bar i');
  function setHp(hp) {
    const v = Math.max(0, Math.round(hp));
    hpNumEl.textContent = v;
    hpFillEl.style.width = `${Math.min(100, v)}%`;
    hpEl.classList.toggle('low', v <= 35);
    // Vie basse : l'écran rougit par les bords, de plus en plus sous 60 PV,
    // et bat comme un cœur sous 35 ; ça s'efface avec la régénération
    lowHpEl.style.opacity = v > 0 && v < 60 ? String(Math.min(1, (60 - v) / 45)) : '0';
    lowHpEl.classList.toggle('pulse', v > 0 && v <= 35);
  }
  // POINTS façon « +100 Élimination » sous le réticule (arène) : les lignes
  // s'empilent, le total grossit, tout s'efface 1,6 s après la dernière
  const scoreEl = hud.querySelector('#scorepop');
  let scoreTotal = 0, scoreTimer = null;
  function scorePop(label, pts) {
    if (!scoreTimer) { scoreTotal = 0; scoreEl.innerHTML = '<b></b>'; }
    scoreTotal += pts;
    scoreEl.firstChild.textContent = `+${scoreTotal}`;
    const line = document.createElement('span');
    line.textContent = `${label} +${pts}`;
    scoreEl.appendChild(line);
    while (scoreEl.children.length > 5) scoreEl.children[1].remove();
    scoreEl.classList.add('on');
    clearTimeout(scoreTimer);
    scoreTimer = setTimeout(() => { scoreEl.classList.remove('on'); scoreTimer = null; }, 1600);
  }

  // BOUSSOLE : ruban gradué en haut de l'écran. Trois tours de cadran bout
  // à bout, on ne déplace que le ruban (transform) — et seulement quand le
  // cap a bougé d'un demi-degré.
  const PX_DEG = 3; // pixels par degré
  const stripEl = hud.querySelector('#compass-strip');
  const degEl = hud.querySelector('#compass-deg');
  {
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };
    let html = '';
    for (let turn = 0; turn < 3; turn++) {
      for (let d = 0; d < 360; d += 15) {
        const x = (turn * 360 + d) * PX_DEG;
        html += names[d] != null
          ? `<b class="${d % 90 ? '' : 'card'}" style="left:${x}px">${names[d]}</b>`
          : `<s style="left:${x}px"></s>`;
      }
    }
    stripEl.innerHTML = html;
  }
  // repères au loin (world/caps.js) : sous le ruban, bornés au bord du côté où tourner
  const capsEl = hud.querySelector('#compass-caps'), CAPS = new Map(); let demi = 0, nCaps = 0;
  function setCaps(L) {
    if (!L?.length && !nCaps) return; nCaps = L?.length ?? 0; if (!demi || nCaps && !(performance.now() % 40 | 0)) demi = capsEl.clientWidth / 2;
    const pris = []; for (const [cle, o] of CAPS) o.la = false;
    for (const c of L ?? []) {
      let o = CAPS.get(c.cle); if (!o) { const e = document.createElement('div'); e.className = `cap cap-${c.cle}`; e.dataset.noi18n = ''; capsEl.append(e); CAPS.set(c.cle, o = { e, txt: '', x: null, r: 0 }); }
      o.la = true; const d = (c.rel * 180) / Math.PI * PX_DEG, bord = demi * 0.72, x = Math.max(-bord, Math.min(bord, d)), t = `${d < -bord ? '◀ ' : d <= bord ? '▲ ' : ''}${c.nom} ${c.txt}${d > bord ? ' ▶' : ''}`;
      if (t !== o.txt) { o.e.textContent = o.txt = t; o.w = t.length * 6.2 + 10; } let r = 0; while (pris.some((q) => q[2] === r && Math.abs(q[0] - x) < (q[1] + o.w) / 2)) r++; pris.push([x, o.w, r]);
      if (o.x == null || Math.abs(o.x - x) > 0.4 || o.r !== r) { o.x = x; o.r = r; o.e.style.transform = `translate(${x.toFixed(1)}px,${r * 15}px) translateX(-50%)`; }
    }
    for (const [cle, o] of CAPS) if (!o.la) { o.e.remove(); CAPS.delete(cle); }
  }
  window.addEventListener('resize', () => { demi = 0; });
  let lastHeading = -999;
  // yaw : rotation de la caméra (0 = regard vers -z = nord, positif = gauche)
  function setCompass(yaw, caps) {
    setCaps(caps);
    const heading = ((-yaw * 180 / Math.PI) % 360 + 360) % 360;
    if (Math.abs(heading - lastHeading) < 0.5) return;
    lastHeading = heading;
    stripEl.style.transform = `translate3d(${-(360 + heading) * PX_DEG}px,0,0)`;
    degEl.textContent = String(Math.round(heading) % 360).padStart(3, '0');
  }

  // CONTACT : arc rouge autour du réticule, tourné vers le tireur, et sa
  // direction cardinale en clair (« CONTACT — SUD-EST »).
  const contactEl = hud.querySelector('#hud-contact');
  const contactArcEl = hud.querySelector('#contact-arc');
  const contactLabelEl = hud.querySelector('#contact-label');
  const CARDINALS = ['NORD', 'NORD-EST', 'EST', 'SUD-EST', 'SUD', 'SUD-OUEST', 'OUEST', 'NORD-OUEST'];
  let contactTimer = null;
  // dx, dz : vecteur joueur → tireur (monde) ; yaw : rotation de la caméra
  function contact(dx, dz, yaw) {
    const bearing = Math.atan2(dx, -dz); // 0 = nord, sens horaire
    const rel = bearing + yaw;           // par rapport au regard
    const idx = ((Math.round(bearing / (Math.PI / 4)) % 8) + 8) % 8;
    contactArcEl.style.transform = `rotate(${rel}rad)`;
    contactLabelEl.textContent = `CONTACT — ${CARDINALS[idx]}`;
    contactEl.classList.remove('hidden');
    contactEl.style.animation = 'none';
    void contactEl.offsetWidth; // relance l'animation CSS
    contactEl.style.animation = '';
    clearTimeout(contactTimer);
    contactTimer = setTimeout(() => contactEl.classList.add('hidden'), 1800);
  }

  function damageFlash(strong = false) {
    vignette.style.opacity = strong ? '1' : '0.7';
    clearTimeout(vignetteTimer);
    vignetteTimer = setTimeout(() => { vignette.style.opacity = '0'; }, strong ? 500 : 180);
  }

  const promptEl = hud.querySelector('#prompt');
  const infoEl = hud.querySelector('#hud-info');
  const rangeEl = hud.querySelector('#hud-range');
  const ammoEl = hud.querySelector('#hud-ammo');
  const questEl = hud.querySelector('#hud-quest');
  const toastsEl = hud.querySelector('#toasts');

  // POINT D'INTERACTION (22/12/2026, Polo : « arrête les boîtes JOUER ») : un
  // petit rond posé SUR l'objet ; il grossit et dit l'action quand on le
  // regarde. `ou` = { x, y (pixels), k: 0 (au coin de l'œil) → 1 (regardé) } ou
  // null : rien à viser (descendre d'un véhicule…), le texte reste en bas.
  let promptTxt = null;
  const pastilles = Array.from({ length: 4 }, () => { const p = document.createElement('i'); p.className = 'pastille'; hud.appendChild(p); return p; });
  function setPrompt(text, ou = null, autres = [], discret = false) {
    if (text !== promptTxt) {
      promptTxt = text;
      promptEl.classList.toggle('hidden', !text);
      if (text) {
        const m = /^([A-Z1-9]+) — /.exec(text);
        promptEl.replaceChildren(Object.assign(document.createElement('b'), { textContent: IS_TOUCH ? '' : m?.[1] ?? 'E' }), Object.assign(document.createElement('span'), { textContent: m ? text.slice(m[0].length) : text }));
      }
    }
    if (text) {
      promptEl.classList.toggle('pose', !!ou);
      promptEl.classList.toggle('discret', discret);
      promptEl.classList.toggle('vu', !ou || ou.k > 0.45);
      promptEl.style.transform = ou ? `translate(${ou.x.toFixed(1)}px, ${ou.y.toFixed(1)}px)` : '';
      if (ou) promptEl.style.setProperty('--k', ou.k.toFixed(2));
    }
    pastilles.forEach((p, i) => {
      const a = autres[i];
      p.style.opacity = a ? (0.25 + 0.45 * a.k).toFixed(2) : 0;
      if (a) p.style.transform = `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px)`;
    });
  }
  function onPromptTap(handler) {
    // Un TOUCHER bref, pas un glissé : la pastille est posée sur l'objet, donc
    // souvent là où le doigt se pose pour tourner la tête (touch.js reçoit le
    // même doigt et fait tourner le regard) — elle raccrochait le téléphone.
    let d = null;
    promptEl.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.changedTouches[0]; d = { id: t.identifier, x: t.clientX, y: t.clientY, t: performance.now() }; }, { passive: false });
    promptEl.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (d && t.identifier === d.id && Math.hypot(t.clientX - d.x, t.clientY - d.y) > 14) d = null; }, { passive: true });
    promptEl.addEventListener('touchend', (e) => { const ok = d && [...e.changedTouches].some((t) => t.identifier === d.id) && performance.now() - d.t < 600; d = null; if (ok) handler(); });
    promptEl.addEventListener('touchcancel', () => { d = null; });
    promptEl.addEventListener('click', () => handler());
  }

  // DIAGNOSTIC : toucher (ou cliquer) ce bloc de texte déplie le détail du
  // rendu — de quoi savoir ce qui coûte sur l'appareil qu'on a en main.
  let diagOn = false;
  try { diagOn = localStorage.getItem('lyon_diag') === '1'; } catch { /* stockage indisponible */ }
  document.body.classList.toggle('diag-open', diagOn); // le radar de l'arène descend sous le diagnostic
  const toggleDiag = (e) => {
    e.preventDefault();
    diagOn = !diagOn;
    document.body.classList.toggle('diag-open', diagOn);
    try { localStorage.setItem('lyon_diag', diagOn ? '1' : '0'); } catch { /* stockage indisponible */ }
    toast(diagOn ? '🔧 Diagnostic affiché (toucher de nouveau pour le replier).' : '🔧 Diagnostic replié.');
  };
  infoEl.style.pointerEvents = 'auto';
  infoEl.addEventListener('touchstart', toggleDiag, { passive: false });
  infoEl.addEventListener('mousedown', toggleDiag);
  infoEl.dataset.noi18n = ''; // pseudo + compteurs : jamais envoyés à la traduction
  function setInfo({ fps, players, pos, cpu, diag }) {
    infoEl.textContent =
      `LYON ARCADE — ${state.auth?.name ?? ''}\n` +
      `${players + 1} ${EN ? 'player(s) online' : 'joueur(s) en ligne'} · ${fps} fps` + (cpu != null ? ` · ${cpu} ms` : '') + '\n' +
      `x ${pos.x.toFixed(0)}  z ${pos.z.toFixed(0)}` + (diagOn && diag ? '\n' + diag : '');
    infoEl.style.whiteSpace = 'pre';
  }

  function setQuest(quest) {
    if (!quest) {
      questEl.classList.add('hidden');
      questEl.innerHTML = '';
      return;
    }
    const done = quest.items.filter((item) => item.done).length;
    questEl.innerHTML = `
      <div class="quest-title">${escapeHtml(quest.icon ?? '🧭')} ${escapeHtml(quest.title)}</div>
      <div class="quest-count">${done}/${quest.items.length}</div>
      <div class="quest-items">${quest.items.map((item) =>
        `<span class="${item.done ? 'done' : ''}">${item.done ? '✓' : '○'} ${escapeHtml(item.label)}</span>`
      ).join('')}</div>
      ${quest.hint ? `<div class="quest-hint">🧭 INDICE : ${escapeHtml(quest.hint)}</div>` : ''}`;
    questEl.classList.remove('hidden');
  }

  // Bandeau générique (chrono de course…) : réutilise l'encart du stand de
  // tir — un seul des deux est actif à la fois.
  function setBanner(html) {
    if (!html) {
      rangeEl.classList.add('hidden');
      return;
    }
    rangeEl.classList.remove('hidden');
    rangeEl.innerHTML = html;
  }

  function setRange(session) {
    if (!session) {
      rangeEl.classList.add('hidden');
      return;
    }
    rangeEl.classList.remove('hidden');
    const acc = session.shots > 0 ? Math.round((session.hits / session.shots) * 100) : 100;
    rangeEl.innerHTML =
      `⏱ ${Math.ceil(session.timeLeft)}s — SCORE ${session.score}<br>` +
      `<span style="font-size:13px;">touches ${session.hits} / tirs ${session.shots} · précision ${acc}%</span>`;
  }

  function setAmmo(ammo, reloading, visible, spec, duo = null) {
    if (!visible) {
      ammoEl.classList.add('hidden');
      return;
    }
    ammoEl.classList.remove('hidden');
    const nom = spec ? `<div class="ammo-name">${spec.emoji ?? ''} ${escapeHtml(String(spec.nom ?? ''))}</div>` : '';
    if (spec?.melee || spec?.fleur) {
      ammoEl.innerHTML = nom;
      return;
    }
    if (duo) {
      // doubles pistolets : un compteur par arme (gauche | droite), chacune
      // se recharge seule
      const cote = (n, rl) => rl
        ? '<span class="ammo-duo rl">↻</span>'
        : `<span class="ammo-duo${n <= duo.mag * 0.25 ? ' bas' : ''}">${n}</span>`;
      const pc = (n, rl) => (rl ? 0 : Math.max(0, Math.min(100, (n / duo.mag) * 100)));
      ammoEl.classList.remove('low');
      ammoEl.innerHTML = `${cote(duo.l, duo.rl)}<span class="ammo-sep">|</span>${cote(duo.r, duo.rr)}` +
        `<span class="ammo-mag">/ ${duo.mag}</span>` +
        `<div class="ammo-ticks duo"><i style="width:${pc(duo.l, duo.rl) / 2}%"></i><i class="d" style="width:${pc(duo.r, duo.rr) / 2}%"></i></div>${nom}`;
      return;
    }
    const mag = spec?.mag ?? 30;
    const pct = Math.max(0, Math.min(100, (ammo / mag) * 100));
    ammoEl.classList.toggle('low', !reloading && ammo <= mag * 0.25);
    ammoEl.innerHTML = reloading
      ? `<span class="ammo-reload">RECHARGE</span><div class="ammo-ticks reloading"><i></i></div>${nom}`
      : `<span class="ammo-num">${ammo}</span><span class="ammo-mag">/ ${mag}</span>` +
        `<div class="ammo-ticks"><i style="width:${pct}%"></i></div>${nom}`;
  }

  function toast(message, ms = 4200) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    toastsEl.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.4s';
      setTimeout(() => el.remove(), 450);
    }, ms);
  }

  // --- Page d'accueil : compte, code secret, invitation ---
  async function invite() {
    // ?ami=<mon pseudo> : quiconque ouvre ce lien atterrit à côté de moi si
    // je suis en ligne (voir main.js/ws.js) — l'invitation devient littérale.
    const name = state.auth?.name;
    const url = name ? `${location.origin}/?ami=${encodeURIComponent(name)}` : location.origin;
    const text = name
      ? `${name} t’attend à Bellecour sur LYON ARCADE ! Clique et tu spawn à côté de moi 🎮`
      : 'Viens jouer à LYON ARCADE avec moi ! Lyon en low-poly : graffiti, bornes d’arcade, avions, PvP 🎮';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'LYON ARCADE', text, url });
      } else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        toast('🔗 Lien d’invitation copié ! Envoie-le à tes gones.');
      }
    } catch { /* partage annulé */ }
  }

  async function ensureAuth() {
    // Session déjà enregistrée sur cet appareil ?
    let me = null;
    const saved = localStorage.getItem('vibevps_auth');
    if (saved) {
      try { state.auth = JSON.parse(saved); } catch { state.auth = null; }
      // (le serveur redémarre à chaque mise à jour : une panne passagère ne doit JAMAIS faire oublier le compte)
      for (let essai = 0; state.auth && !me && essai < 4; essai++) {
        try {
          me = await apiFetch('/me');
        } catch (e) {
          if (e.status === 401) { state.auth = null; break; } // le serveur ne connaît pas ce joueur
          if (e.status === 403) break; // suspendu : la connexion au monde l'explique
          await new Promise((ok) => setTimeout(ok, 700 * (essai + 1)));
        }
      }
      if (!state.auth) localStorage.removeItem('vibevps_auth');
      else if (!me) me = { name: state.auth.name, protected: true, horsLigne: true };
      else {
        state.isAdmin = Boolean(me.admin);
        state.inventory = Array.isArray(me.inventory) ? me.inventory : [];
        state.arsenalQuest = Number(me.arsenalQuest) || 0;
        state.age16 = Boolean(me.age16);
      }
    }

    // arrivée d'un voyage (train, route, menu Chamonix ↔ Lyon) : on ne
    // redemande pas de jouer, sinon on croyait que le jeu avait planté
    let voyage = false;
    try { voyage = sessionStorage.getItem('lyon_voyage') === '1'; sessionStorage.removeItem('lyon_voyage'); } catch { /* rien */ }
    if (me && voyage) return state.auth;
    const villeHome = new URLSearchParams(location.search).get('ville');

    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'overlay';
      overlay.innerHTML = `
        <div class="panel home-panel">
          <div class="home-visual" aria-hidden="true">
            <div class="home-moon"></div>
            <div class="home-fourviere">✦</div>
            <div class="home-crayon"></div>
            <div class="home-buildings"><i></i><i></i><i></i><i></i><i></i><i></i></div>
            <div class="home-river"></div>
            <div class="home-player">▲</div>
          </div>
          <div class="home-title">${villeHome === 'foret' ? 'LE VAL DES <span>VEILLEURS</span>' : villeHome === 'montsdor' ? 'LES MONTS <span>D’OR</span>' : villeHome === 'chamonix' ? 'CHAMONIX <span>VIBE</span>' : villeHome === 'route' ? 'ROUTE DES <span>ALPES</span>' : 'VIBE <span>LYON</span>'}</div>
          <p class="sub">La vraie ville, à plusieurs, ${window.lyonDesktop ? 'sur ton PC' : 'direct dans ton navigateur'} : tague ton quartier, vole au-dessus des toits, trouve qui parle, et fais-toi un nom.</p>
          <div class="home-features" aria-label="Fonctionnalités du jeu">
            <span>🏴 Guerre des quartiers</span><span>✈️ Du vélo au Rafale</span><span>🎙️ Des habitants qui répondent</span><span>🏔️ Jusqu’au Mont Blanc</span>
          </div>
          <p class="home-meta">${window.lyonDesktop ? 'MULTIJOUEUR · LE MÊME LYON QUE SUR PC ET MOBILE' : 'GRATUIT · PC ET MOBILE · AUCUN TÉLÉCHARGEMENT'}</p>
          <div id="home-resume" class="hidden">
            <button id="home-play">▶ JOUER</button>
            <div class="home-links">
              <a href="#" id="home-switch">changer de compte</a>
              <a href="#" id="home-protect">🔒 protéger mon compte</a>
            </div>
          </div>
          <div id="home-form" class="hidden">
            <input type="text" id="name-input" aria-label="Ton pseudo" autocomplete="username" placeholder="Ton pseudo" maxlength="16">
            <input type="password" id="pin-input" aria-label="Code secret facultatif" autocomplete="current-password" placeholder="Code secret (facultatif)" maxlength="24">
            <p class="home-note">Avec un code secret, ton pseudo est protégé : tu le retrouves
            sur n'importe quel appareil, personne ne peut te le piquer.</p>
            <div class="err" id="name-err"></div>
            <button id="name-go">ENTRER DANS LA VILLE</button>
            <div id="home-google"></div>
          </div>
          <button class="ghost" id="home-invite">🔗 Inviter des gones à jouer</button>
          ${window.lyonDesktop ? '<button class="ghost" id="home-quit" title="Quitter le jeu">🚪 Quitter</button>' : ''}
          <button class="ghost lang-toggle" id="home-lang" data-noi18n title="${EN ? 'Passer en français' : 'Switch to English'}">${EN ? '🇫🇷 Français' : '🇬🇧 English'}</button>
        </div>`;
      document.body.appendChild(overlay);
      // version de bureau (Steam, desktop/) : on peut quitter dès l'accueil
      overlay.querySelector('#home-quit')?.addEventListener('click', () => window.lyonDesktop?.quit());
      overlay.querySelector('#home-lang')?.addEventListener('click', () => setLang(EN ? 'fr' : 'en'));

      const resumeEl = overlay.querySelector('#home-resume');
      const formEl = overlay.querySelector('#home-form');
      const input = overlay.querySelector('#name-input');
      const pinInput = overlay.querySelector('#pin-input');
      const err = overlay.querySelector('#name-err');

      const done = (auth) => {
        overlay.remove();
        resolve(auth);
      };

      if (me) {
        resumeEl.classList.remove('hidden');
        const play = overlay.querySelector('#home-play');
        play.textContent = `▶ JOUER — ${me.name}`;
        play.onclick = () => done(state.auth);
        if (me.protected) overlay.querySelector('#home-protect').textContent = '👤 mon compte';
        overlay.querySelector('#home-protect').onclick = (e) => { e.preventDefault(); ouvrirCompte(toast); };
        overlay.querySelector('#home-switch').onclick = (e) => {
          e.preventDefault();
          resumeEl.classList.add('hidden');
          formEl.classList.remove('hidden');
          montrerGoogle();
          setTimeout(() => input.focus(), 30);
        };
      } else {
        formEl.classList.remove('hidden');
        setTimeout(() => input.focus(), 50);
      }

      overlay.querySelector('#home-invite').onclick = () => invite();

      // la progression du compte arrive sur cet appareil : le jeu l'a déjà lue, on recharge une fois
      const entrer = async (reponse) => {
        const { auth, neuf } = await adopter(reponse, { apporter: Boolean(me) && !me.protected });
        state.isAdmin = false;
        if (neuf) recharger(); else done(auth);
      };
      let jeton = null; // Google a répondu, il ne manque que le pseudo
      const parGoogle = async (j) => {
        err.textContent = ''; jeton = j;
        try {
          const rep = await envoyerJeton(j, { pseudo: input.value.trim() || undefined });
          if (rep.nouveau) { err.textContent = 'Google, c’est bon ! Choisis ton pseudo, puis entre dans la ville.'; pinInput.classList.add('hidden'); input.focus(); return; }
          await entrer(rep);
        } catch (e) { err.textContent = e.message; if (e.status === 401) jeton = null; }
      };
      const montrerGoogle = () => { state.auth = null; boutonGoogle(overlay.querySelector('#home-google'), parGoogle); };
      if (!me) montrerGoogle();

      const go = async () => {
        err.textContent = '';
        if (jeton) return void parGoogle(jeton);
        try {
          entrer(await apiFetch('/register', {
            method: 'POST',
            body: JSON.stringify({ name: input.value, pin: pinInput.value }),
          }));
        } catch (e) {
          err.textContent = e.message;
        }
      };
      overlay.querySelector('#name-go').onclick = go;
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      pinInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    });
  }

  // --- Panneau des classements (L) ---
  const lbOverlay = document.createElement('div');
  lbOverlay.className = 'overlay leaderboard-overlay hidden';
  lbOverlay.innerHTML = `
    <div class="panel leaderboard-panel">
      <header class="leaderboard-head">
        <div><strong>LYON ARCADE</strong><span>PROGRESSION ET CLASSEMENTS</span></div>
        <button class="ghost" id="lb-close" aria-label="Fermer les classements">×</button>
      </header>
      <div class="leaderboard-scroll">
        <h2>🎯 DÉFIS DU JOUR <span id="daily-streak"></span></h2>
        <div id="daily-grid"></div>
        <h2 style="margin-top:16px;">CLASSEMENTS</h2>
        <div id="lb-grid"></div>
        <h2 style="margin-top:16px;">🏆 SUCCÈS</h2>
        <div id="ach-grid"></div>
      </div>
    </div>`;
  document.body.appendChild(lbOverlay);
  lbOverlay.querySelector('#lb-close').onclick = () => toggleLeaderboards(false);
  lbOverlay.addEventListener('pointerdown', (e) => {
    if (e.target === lbOverlay) toggleLeaderboards(false);
  });

  // --- Défis quotidiens : badge compact + panneau détaillé -----------------
  const dailyBadge = hud.querySelector('#hud-daily');
  // (au doigt, on le touchait sans le vouloir à côté du joystick — Polo, 18/12/2026 :
  // en tactile les défis s'ouvrent par le menu ☰ seulement)
  if (!matchMedia('(pointer: coarse)').matches) dailyBadge.addEventListener('click', () => toggleLeaderboards());
  let lastDaily = null;
  function setDaily(status) {
    if (!status) return;
    lastDaily = status;
    const done = status.challenges.filter((c) => c.done).length;
    dailyBadge.textContent = `🎯 ${done}/${status.challenges.length}${status.streak ? ` · 🔥${status.streak}` : ''}`;
    dailyBadge.classList.remove('hidden');
    dailyBadge.classList.toggle('all-done', status.allDone);
    renderDaily();
  }
  function renderDaily() {
    if (!lastDaily) return;
    const streakEl = lbOverlay.querySelector('#daily-streak');
    streakEl.textContent = lastDaily.streak > 0
      ? `· 🔥 série de ${lastDaily.streak} jour${lastDaily.streak > 1 ? 's' : ''} (record ${lastDaily.bestStreak})`
      : '· reviens chaque jour pour lancer ta série !';
    const grid = lbOverlay.querySelector('#daily-grid');
    grid.innerHTML = lastDaily.challenges.map((c) => `
      <div class="daily-card${c.done ? ' done' : ''}">
        <span class="daily-icon">${c.done ? '✅' : c.icon}</span>
        <div class="daily-body">
          <div>${escapeHtml(c.label)}</div>
          <div class="daily-bar"><div class="daily-fill" style="width:${Math.round((c.progress / c.target) * 100)}%"></div></div>
        </div>
        <span class="daily-count">${c.progress}/${c.target}</span>
      </div>`).join('');
  }

  function renderLeaderboards() {
    const grid = lbOverlay.querySelector('#lb-grid');
    grid.innerHTML = '';
    for (const game of state.games) {
      const rows = state.leaderboards[game.id] ?? [];
      const card = document.createElement('div');
      card.className = 'lb-card';
      const isRange = game.id === 'shooting-range';
      card.innerHTML =
        `<h4>${escapeHtml(game.title)}</h4>` +
        (game.creator ? `<div style="color:#7f9ab0;font-size:11px;">par ${escapeHtml(game.creator)}</div>` : '') +
        (rows.length === 0
          ? '<div style="color:#5d7385;">aucun score</div>'
          : rows.map((r, i) => {
              const me = r.name === state.auth?.name ? ' style="color:var(--neon);"' : '';
              const acc = isRange && r.accuracy != null ? ` · ${r.accuracy}%` : '';
              return `<div${me}>${i + 1}. ${escapeHtml(r.name)} — ${escapeHtml(scoreText(game.id, r.score))}${acc}</div>`;
            }).join(''));
      grid.appendChild(card);
    }
  }

  // Instance de progression (branchée par main.js) pour l'état des succès
  let progressRef = null;
  function bindProgress(p) { progressRef = p; }

  function renderAchievements() {
    const grid = lbOverlay.querySelector('#ach-grid');
    grid.innerHTML = ACHIEVEMENTS.map((a) => {
      const ok = progressRef?.isUnlocked(a.id);
      return `<div class="ach${ok ? ' unlocked' : ''}" title="${escapeHtml(a.desc)}">
        <span class="ach-icon">${ok ? a.icon : '🔒'}</span>
        <div><b>${escapeHtml(a.name)}</b><br><span class="ach-desc">${escapeHtml(a.desc)}</span></div>
      </div>`;
    }).join('');
  }

  function toggleLeaderboards(force) {
    const show = force ?? lbOverlay.classList.contains('hidden');
    if (show) {
      renderDaily();
      renderLeaderboards();
      renderAchievements();
      // Rafraîchit depuis le serveur puis met à jour l'affichage
      progressRef?.refresh().then(() => renderAchievements());
      lbOverlay.classList.remove('hidden');
      lbOverlay.querySelector('.leaderboard-scroll').scrollTop = 0;
      state.overlayOpen = true;
      document.exitPointerLock?.();
      setTimeout(() => lbOverlay.querySelector('#lb-close').focus(), 30);
    } else {
      lbOverlay.classList.add('hidden');
      state.overlayOpen = false;
    }
    return show;
  }

  function leaderboardsOpen() {
    return !lbOverlay.classList.contains('hidden');
  }

  // --- Créateur de borne IA ---
  const creatorOverlay = document.createElement('div');
  creatorOverlay.className = 'overlay hidden';
  creatorOverlay.innerHTML = `
    <div class="panel" style="width:560px;">
      <h2>CRÉER UNE BORNE (IA)</h2>
      <p class="sub">Décris ton mini-jeu : une IA (Claude Sonnet) va coder une vraie borne
      jouable, qui apparaîtra dans la salle pour tout le monde, avec son classement.</p>
      <input type="text" id="creator-title" placeholder="Nom de la borne (ex: FROG RIVER)" maxlength="32">
      <textarea id="creator-prompt" placeholder="Décris le gameplay… (ex: une grenouille traverse la Saône en sautant sur des péniches qui défilent, +10 points par traversée, de plus en plus vite)" maxlength="2000"></textarea>
      <div class="err" id="creator-err"></div>
      <div id="loading-bar" class="hidden">▚ ENVOI DE LA COMMANDE…</div>
      <div style="display:flex; gap:10px; margin-top:10px;">
        <button id="creator-go">GÉNÉRER LA BORNE</button>
        <button class="ghost" id="creator-close">Annuler</button>
      </div>
    </div>`;
  document.body.appendChild(creatorOverlay);

  const creatorErr = creatorOverlay.querySelector('#creator-err');
  const creatorLoad = creatorOverlay.querySelector('#loading-bar');
  const creatorGo = creatorOverlay.querySelector('#creator-go');

  function openCreator() {
    creatorOverlay.classList.remove('hidden');
    state.overlayOpen = true;
    document.exitPointerLock?.();
    setTimeout(() => creatorOverlay.querySelector('#creator-title').focus(), 50);
  }
  function closeCreator() {
    if (creatorGo.disabled) return; // pas pendant une génération
    creatorOverlay.classList.add('hidden');
    state.overlayOpen = false;
  }
  creatorOverlay.querySelector('#creator-close').onclick = closeCreator;
  creatorGo.onclick = async () => {
    creatorErr.textContent = '';
    const title = creatorOverlay.querySelector('#creator-title').value.trim();
    const prompt = creatorOverlay.querySelector('#creator-prompt').value.trim();
    creatorGo.disabled = true;
    creatorLoad.classList.remove('hidden');
    try {
      const res = await apiFetch('/games', {
        method: 'POST',
        body: JSON.stringify({ title, prompt }),
      });
      // le serveur répond tout de suite : on retourne jouer, la borne arrive
      // par le réseau (messages `game` + `gameDone` / `gameErr`, main.js)
      toast(res.pending
        ? `🕹️ Borne « ${res.title} » en fabrication (30 s à 2 min). Va jouer : je te préviens quand elle est prête.`
        : `Borne « ${res.game.title} » créée ! Elle est dans la salle.`, 7000);
      creatorOverlay.querySelector('#creator-title').value = '';
      creatorOverlay.querySelector('#creator-prompt').value = '';
      creatorGo.disabled = false;
      creatorLoad.classList.add('hidden');
      closeCreator();
    } catch (err) {
      creatorErr.textContent = err.message;
      creatorGo.disabled = false;
      creatorLoad.classList.add('hidden');
    }
  };

  // --- Panneau admin (touche P) ---
  const adminOverlay = document.createElement('div');
  adminOverlay.className = 'overlay hidden';
  adminOverlay.innerHTML = `
    <div class="panel admin-panel">
      <h2>ADMINISTRATION</h2>
      <div id="admin-login">
        <p class="sub">Entre la clé admin du serveur (variable ADMIN_KEY).</p>
        <input type="text" id="admin-key" placeholder="Clé admin">
        <div class="err" id="admin-err"></div>
        <button id="admin-go">SE CONNECTER</button>
      </div>
      <div id="admin-tools" class="hidden">
        <p class="sub">Mode modération actif.<br>
        En jeu : vise un graffiti et appuie sur <b style="color:var(--neon)">X</b> pour le supprimer.</p>
        <div class="err" id="admin-err2"></div>
        <button id="admin-clear" style="background:linear-gradient(135deg,#ff5252,#b0413e);color:#fff;">
          🗑 SUPPRIMER TOUS LES TAGS
        </button>
        <div class="mod">
          <div class="mod-head"><b>⚑ MODÉRATION</b><button class="ghost" id="mod-refresh">Actualiser</button></div>
          <div id="mod-open"></div>
          <details><summary>Décisions automatiques (tags refusés par l’IA)</summary><div id="mod-auto"></div></details>
          <details><summary>Joueurs sanctionnés</summary><div id="mod-sanctions"></div></details>
          <details><summary>Sanction manuelle</summary>
            <div class="mod-form">
              <input id="mod-name" placeholder="Pseudo">
              <select id="mod-kind"><option value="mute">Silence</option><option value="notag">Bombe confisquée</option><option value="ban">Bannir</option><option value="lever">Lever tout</option></select>
              <input id="mod-hours" type="number" min="1" value="24" title="Durée (heures)">
              <input id="mod-why" placeholder="Motif (envoyé au joueur)">
              <button id="mod-apply">Appliquer</button>
            </div>
          </details>
        </div>
      </div>
      <div style="margin-top:14px; text-align:right;">
        <button class="ghost" id="admin-close">Fermer (Échap)</button>
      </div>
    </div>`;
  document.body.appendChild(adminOverlay);
  adminOverlay.querySelector('#admin-close').onclick = () => toggleAdmin(false);
  adminOverlay.querySelector('#admin-go').onclick = async () => {
    const errEl = adminOverlay.querySelector('#admin-err');
    errEl.textContent = '';
    try {
      await apiFetch('/admin/login', {
        method: 'POST',
        body: JSON.stringify({ key: adminOverlay.querySelector('#admin-key').value }),
      });
      state.isAdmin = true;
      refreshAdminPanel();
      toast('Mode admin activé. Vise un tag et appuie sur X pour le supprimer.');
    } catch (err) {
      errEl.textContent = err.message;
    }
  };
  adminOverlay.querySelector('#admin-clear').onclick = async () => {
    const errEl = adminOverlay.querySelector('#admin-err2');
    errEl.textContent = '';
    if (!confirm('Supprimer TOUS les tags de la ville ? (irréversible)')) return;
    try {
      const res = await apiFetch('/tags', { method: 'DELETE' });
      toast(`${res.deleted} tag(s) supprimé(s).`);
      toggleAdmin(false);
    } catch (err) {
      errEl.textContent = err.message;
    }
  };

  function refreshAdminPanel() {
    adminOverlay.querySelector('#admin-login').classList.toggle('hidden', state.isAdmin);
    adminOverlay.querySelector('#admin-tools').classList.toggle('hidden', !state.isAdmin);
    if (state.isAdmin) loadModeration();
  }

  // --- Modération : dossiers ouverts, décisions de l'IA, sanctions ---
  const KIND = { tag: '🎨 Tag', joueur: '👤 Joueur', pnj: '🤖 Réplique PNJ', idee: '💡 Idée ou bug', appel: '⚖️ Contestation', 'tag-ia': '🚨 Tag refusé (IA)' };
  const when = (t) => new Date(t).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
  async function modAct(id, action, extra = {}) {
    const errEl = adminOverlay.querySelector('#admin-err2');
    errEl.textContent = '';
    try {
      await apiFetch(`/admin/moderation/${id}`, { method: 'POST', body: JSON.stringify({ action, ...extra }) });
      toast('✅ Décision appliquée.');
      loadModeration();
    } catch (err) { errEl.textContent = err.message; }
  }
  function excerptHtml(r) {
    const x = r.excerpt;
    if (r.image) return `<img class="mod-img" alt="" src="${escapeHtml(r.image)}">`;
    if (Array.isArray(x)) return x.length ? `<div class="mod-x">${x.map((m) => `« ${escapeHtml(m.text)} »`).join('<br>')}</div>` : '<i>aucun message récent</i>';
    if (x?.replique !== undefined) {
      const j = (x.journal ?? []).map((l) => `<br>— ${escapeHtml(l.question ?? '')}<br>→ ${escapeHtml(l.reply ?? '')}`).join('');
      return `<div class="mod-x">Réplique : « ${escapeHtml(x.replique)} »${j}</div>`;
    }
    return '';
  }
  function card(r, auto = false, reasons = {}) {
    const d = document.createElement('div');
    d.className = 'mod-card';
    const tagLike = r.kind === 'tag' || r.kind === 'tag-ia';
    d.innerHTML = `<div class="mod-meta"><b>${KIND[r.kind] ?? r.kind}</b> · ${when(r.created_at)}
      ${r.target_name ? ` · visé : <b>${escapeHtml(r.target_name)}</b>` : r.target ? ` · ${escapeHtml(r.target)}` : ''}
      · par ${escapeHtml(r.reporter_name ?? 'IA')} · <i>${escapeHtml(reasons[r.reason] ?? r.reason ?? '')}</i></div>
      ${r.note ? `<div class="mod-note">${escapeHtml(r.note)}</div>` : ''}
      ${excerptHtml(r)}
      <div class="mod-btns">
        ${auto ? '' : '<button data-a="classer" class="ghost">Classer</button>'}
        ${tagLike && !auto ? '<button data-a="supprimer">Supprimer le tag</button>' : ''}
        ${tagLike ? '<button data-a="retablir" class="ghost">Rétablir le tag</button>' : ''}
        ${r.target_player ? '<button data-a="mute" data-h="24">Silence 24 h</button><button data-a="notag" data-h="168">Bombe 7 j</button><button data-a="ban" data-h="168">Bannir…</button>' : ''}
      </div>`;
    d.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        const a = b.dataset.a;
        let hours = Number(b.dataset.h) || 24, reason = '';
        if (a === 'ban') {
          const h = prompt('Durée du bannissement (heures) ?', '168');
          if (!h) return;
          hours = Number(h) || 168;
          reason = prompt('Motif (envoyé au joueur) ?', reasons[r.reason] ?? '') ?? '';
        }
        modAct(r.id, a, { hours, reason });
      };
    });
    return d;
  }
  async function loadModeration() {
    let data;
    try { data = await apiFetch('/admin/moderation'); } catch (err) {
      adminOverlay.querySelector('#admin-err2').textContent = err.message;
      return;
    }
    const open = adminOverlay.querySelector('#mod-open');
    open.innerHTML = data.open.length ? '' : '<p class="sub">Aucun signalement en attente. 🎉</p>';
    for (const r of data.open) open.appendChild(card(r, false, data.reasons));
    const auto = adminOverlay.querySelector('#mod-auto');
    auto.innerHTML = data.auto.length ? '' : '<p class="sub">Aucun tag refusé.</p>';
    for (const r of data.auto) auto.appendChild(card(r, true, data.reasons));
    const sanc = adminOverlay.querySelector('#mod-sanctions');
    sanc.innerHTML = data.sanctions.length ? '' : '<p class="sub">Personne.</p>';
    for (const p of data.sanctions) {
      const d = document.createElement('div');
      d.className = 'mod-card';
      const parts = [p.ban && `banni → ${when(p.ban)}`, p.mute && `silence → ${when(p.mute)}`, p.notag && `bombe → ${when(p.notag)}`].filter(Boolean);
      d.innerHTML = `<b>${escapeHtml(p.name)}</b> · ${parts.join(' · ')} ${p.reason ? `· <i>${escapeHtml(p.reason)}</i>` : ''} <button class="ghost">Lever</button>`;
      d.querySelector('button').onclick = () => manualSanction(p.name, 'lever', 1, '');
      sanc.appendChild(d);
    }
  }
  async function manualSanction(name, kind, hours, reason) {
    const errEl = adminOverlay.querySelector('#admin-err2');
    errEl.textContent = '';
    try {
      await apiFetch('/admin/sanction', { method: 'POST', body: JSON.stringify({ name, kind, hours, reason }) });
      toast('✅ Sanction appliquée.');
      loadModeration();
    } catch (err) { errEl.textContent = err.message; }
  }
  adminOverlay.querySelector('#mod-refresh').onclick = loadModeration;
  adminOverlay.querySelector('#mod-apply').onclick = () => manualSanction(
    adminOverlay.querySelector('#mod-name').value.trim(),
    adminOverlay.querySelector('#mod-kind').value,
    Number(adminOverlay.querySelector('#mod-hours').value) || 24,
    adminOverlay.querySelector('#mod-why').value.trim(),
  );
  adminOverlay.addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') e.stopPropagation(); });

  function toggleAdmin(force) {
    const show = force ?? adminOverlay.classList.contains('hidden');
    if (show) {
      refreshAdminPanel();
      adminOverlay.classList.remove('hidden');
      state.overlayOpen = true;
      document.exitPointerLock?.();
      if (!state.isAdmin) {
        setTimeout(() => adminOverlay.querySelector('#admin-key').focus(), 50);
      }
    } else {
      adminOverlay.classList.add('hidden');
      state.overlayOpen = false;
    }
  }

  function closeTopOverlay() {
    if (!creatorOverlay.classList.contains('hidden')) { closeCreator(); return true; }
    if (!lbOverlay.classList.contains('hidden')) { toggleLeaderboards(false); return true; }
    if (!adminOverlay.classList.contains('hidden')) { toggleAdmin(false); return true; }
    return false;
  }

  return {
    ensureAuth, invite, toast, setPrompt, onPromptTap, setInfo, setQuest, setRange, setBanner, setAmmo,
    setHp, setCompass, contact, setSpread, get diagOn() { return diagOn; }, damageFlash, killBanner, setTagMode, hitmarker, scorePop, setMounted, blocked, deathScreen, showCrosshair, setScope,
    setXp, spawnConfetti, achievementUnlocked, bindProgress, setDaily,
    toggleLeaderboards, leaderboardsOpen, renderLeaderboards, openCreator, toggleAdmin, closeTopOverlay,
    openChat, onChatSend, addChatLine, setMicState,
  };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
