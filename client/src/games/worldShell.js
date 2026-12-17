// BORNE DES MONDES (17/12/2026, demande de Polo) — côté joueur. Voir
// server/src/worldArcade.js pour les règles (filtre, une session à la fois,
// budget). Ici : le formulaire, l'attente, le voyage (flux vidéo du modèle de
// monde, commandes ZQSD envoyées ~20×/s) et le CLIP « Only in Vibe VPS »
// (toute la session, 60 à 120 s, enregistrée par MediaRecorder à travers un
// canvas qui ajoute le bandeau).
//
// Le SDK du fournisseur (WebRTC, lourd) n'est chargé QU'À L'OUVERTURE d'un
// vrai voyage (import dynamique) : rien ne s'ajoute au poids du jeu.
import { state, apiFetch } from '../state.js';
import * as net from '../net.js';
import { IS_TOUCH } from '../player/controls.js';
import './monde.css';

const IDEES = [
  'Une cité sous-marine en verre, bancs de poissons lumineux',
  'Lyon en 2200 : traboules néon sous la pluie',
  'Un désert de sel violet où nagent des baleines volantes',
  'Une station spatiale abandonnée envahie par la jungle',
];
const ETAPES = { filtre: 'Le videur lit ta demande…', image: 'On peint la première image…', monde: 'Le monde se construit… (jusqu’à 2 min)', pret: 'Connexion au monde…' };

export function createWorldShell({ onToast, onOpenChange }) {
  const root = document.createElement('div');
  root.className = 'overlay hidden';
  root.id = 'monde';
  root.innerHTML = `
    <div class="panel monde-panel">
      <div class="monde-form">
        <h2>🌍 BORNE DES MONDES</h2>
        <p class="sub">Décris un monde : une IA le fabrique et tu t’y promènes <b id="monde-sec">60</b> secondes.
          Une seule personne à la fois — les autres te voient sur l’écran de la borne.</p>
        <textarea id="monde-prompt" maxlength="300" rows="3" placeholder="Ex. : une forêt de champignons géants sous deux lunes"></textarea>
        <div class="monde-idees"></div>
        <p class="monde-regles">Pas de sexe, de gore, de haine, de vraies personnes. Les demandes sont filtrées et journalisées.</p>
        <div class="monde-err" id="monde-err"></div>
        <div class="monde-actions">
          <button class="ghost" id="monde-close">Fermer (Échap)</button>
          <button id="monde-go">Créer mon monde</button>
        </div>
        <div class="monde-etat" id="monde-etat"></div>
      </div>
      <div class="monde-wait hidden">
        <div class="monde-spin"></div>
        <div id="monde-step"></div>
        <button class="ghost" id="monde-cancel">Annuler</button>
      </div>
      <div class="monde-live hidden">
        <div id="monde-stage">
          <video id="monde-video" playsinline autoplay></video>
          <canvas id="monde-simu" class="hidden" width="960" height="540"></canvas>
          <div id="monde-hud">
            <span id="monde-timer">60</span>
            <span id="monde-titre"></span>
            <span class="monde-rec">● REC</span>
          </div>
          <div id="monde-aide"></div>
          <div id="monde-touch" class="hidden">
            <div id="monde-joy"><div></div></div>
            <button id="monde-saut">SAUT</button>
            <button id="monde-act">ACTION</button>
          </div>
        </div>
        <div class="monde-actions"><button class="ghost" id="monde-quit">Sortir du monde (Échap)</button></div>
      </div>
      <div class="monde-fin hidden">
        <h2>🎬 ONLY IN VIBE VPS</h2>
        <video id="monde-replay" controls playsinline loop></video>
        <div class="monde-actions">
          <button class="ghost" id="monde-done">Fermer</button>
          <button id="monde-save">Télécharger le clip</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(root);

  const $ = (s) => root.querySelector(s);
  const views = ['.monde-form', '.monde-wait', '.monde-live', '.monde-fin'].map($);
  const show = (i) => views.forEach((v, k) => v.classList.toggle('hidden', k !== i));
  const video = $('#monde-video'), simuCanvas = $('#monde-simu'), stage = $('#monde-stage');
  const errEl = $('#monde-err'), promptEl = $('#monde-prompt');

  for (const idee of IDEES) {
    const b = document.createElement('button');
    b.className = 'ghost'; b.textContent = idee;
    b.onclick = () => { promptEl.value = idee; promptEl.focus(); };
    $('.monde-idees').appendChild(b);
  }

  let sessionId = null, driver = null, pollTimer = null, tickTimer = null, endAt = 0;
  let recorder = null, chunks = [], clipBlob = null, clipUrl = null, rafId = 0, prompt = '';
  let opened = false;

  // --- État de la borne (prise / éteinte / budget) -------------------------
  async function refreshStatus() {
    try {
      const s = await apiFetch('/world/status');
      $('#monde-sec').textContent = s.sessionSec;
      const etat = $('#monde-etat');
      $('#monde-go').disabled = !s.on || Boolean(s.busy) || s.left < s.sessionSec;
      if (!s.on) etat.textContent = 'Borne éteinte : aucun modèle de monde n’est branché sur ce serveur.';
      else if (s.busy) etat.textContent = `Prise par ${s.busy.name}${s.busy.left ? ` — encore ${s.busy.left} s` : ''}.`;
      else if (s.left < s.sessionSec) etat.textContent = 'Budget du jour épuisé — reviens demain !';
      else etat.textContent = s.provider === 'simu' ? 'Mode SIMULATION : faux monde, pour essayer la borne.' : `Il reste ${Math.floor(s.left / s.sessionSec)} voyage(s) aujourd’hui pour tout le serveur.`;
    } catch { /* hors ligne : le bouton reste tel quel */ }
  }
  net.on('monde', () => { if (opened && !sessionId) refreshStatus(); });

  // --- Demande → attente → voyage -----------------------------------------
  $('#monde-go').onclick = async () => {
    errEl.textContent = '';
    prompt = promptEl.value.replace(/\s+/g, ' ').trim();
    $('#monde-go').disabled = true;
    try {
      const res = await apiFetch('/world/start', { method: 'POST', body: JSON.stringify({ prompt }) });
      sessionId = res.id;
      show(1);
      $('#monde-step').textContent = ETAPES.filtre;
      pollTimer = setInterval(poll, 1500);
    } catch (err) {
      errEl.textContent = err.message;
      refreshStatus();
    }
  };

  async function poll() {
    if (!sessionId) return;
    let s;
    try { s = await apiFetch(`/world/session/${sessionId}`); } catch { return; }
    if (!sessionId) return;
    if (s.phase === 'refus' || s.phase === 'erreur') {
      stopPoll(); sessionId = null;
      show(0); errEl.textContent = s.error ?? 'Monde impossible.';
      refreshStatus();
    } else if (s.phase === 'pret' && s.connect) {
      stopPoll();
      $('#monde-step').textContent = ETAPES.pret;
      enter(s.connect).catch((err) => fail(err));
    } else {
      $('#monde-step').textContent = ETAPES[s.phase] ?? '…';
    }
  }
  const stopPoll = () => { clearInterval(pollTimer); pollTimer = null; };

  function fail(err) {
    console.error('Borne des mondes :', err);
    leave(false);
    show(0);
    errEl.textContent = 'Connexion au monde impossible. Réessaie dans un instant.';
  }

  async function enter(connect) {
    const simu = connect.kind === 'simu';
    video.classList.toggle('hidden', simu);
    simuCanvas.classList.toggle('hidden', !simu);
    driver = simu ? simuDriver(connect, simuCanvas) : await oysterDriver(connect, video, () => finish());
    await driver.start();
    if (!sessionId) { driver.end(); driver = null; return; } // annulé pendant la connexion
    show(2);
    $('#monde-titre').textContent = prompt;
    $('#monde-aide').textContent = IS_TOUCH
      ? 'Joystick : marcher · glisser à droite : regarder'
      : 'ZQSD : marcher · flèches ou clic-glisser : regarder · Espace : saut · Maj : courir · clic : action';
    $('#monde-touch').classList.toggle('hidden', !IS_TOUCH);
    endAt = performance.now() + connect.maxSec * 1000;
    startRecording(simu ? simuCanvas : video);
    tickTimer = setInterval(tick, 50);
  }

  // --- Commandes : état des touches → une commande toutes les 50 ms --------
  const keys = new Set();
  let look = [0, 0], joy = [0, 0], tapAct = null, wasIdle = true;
  const DIR8 = ['Right', 'Front_Right', 'Front', 'Front_Left', 'Left', 'Back_Left', 'Back', 'Back_Right'];
  const ROT8 = ['Mouse_Right', 'Mouse_Up_Right', 'Mouse_Up', 'Mouse_Up_Left', 'Mouse_Left', 'Mouse_Down_Left', 'Mouse_Down', 'Mouse_Down_Right'];
  const oct = (x, y, names) => (Math.hypot(x, y) < 0.3 ? 'None' : names[((Math.round(Math.atan2(y, x) / (Math.PI / 4)) % 8) + 8) % 8]);

  function tick() {
    if (!driver) return;
    const left = Math.max(0, Math.ceil((endAt - performance.now()) / 1000));
    $('#monde-timer').textContent = left;
    if (left <= 0) return finish();
    // event.code = position PHYSIQUE : KeyW/A/S/D = ZQSD sur un clavier AZERTY
    const mx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + joy[0];
    const my = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0) + joy[1];
    const rx = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0) + look[0];
    const ry = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0) + look[1];
    look = [look[0] * 0.5, look[1] * 0.5];
    const interaction = tapAct ?? (keys.has('Space') ? 'Jump' : keys.has('ShiftLeft') ? 'Sprint' : keys.has('KeyC') ? 'Crouch' : 'None');
    tapAct = null;
    const cmd = { translation: oct(mx, my, DIR8), rotation: oct(rx, ry, ROT8), interaction };
    const idle = cmd.translation === 'None' && cmd.rotation === 'None' && cmd.interaction === 'None';
    // À l'arrêt, UN seul « None » (il stoppe le personnage), puis silence
    if (!idle || !wasIdle) driver.send(cmd);
    wasIdle = idle;
  }

  const live = () => Boolean(driver) && !views[2].classList.contains('hidden');
  const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'KeyC']);
  // En capture : pendant le voyage, ces touches n'arrivent pas au jeu derrière
  window.addEventListener('keydown', (e) => { if (live() && GAME_KEYS.has(e.code)) { keys.add(e.code); e.preventDefault(); e.stopPropagation(); } }, true);
  window.addEventListener('keyup', (e) => { if (GAME_KEYS.has(e.code) && keys.delete(e.code) && live()) e.stopPropagation(); }, true);
  window.addEventListener('blur', () => keys.clear());

  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    if (!live() || e.target.closest('#monde-touch button, #monde-joy')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    look = [Math.max(-1, Math.min(1, look[0] + dx / 12)), Math.max(-1, Math.min(1, look[1] - dy / 12))];
  });
  const dragEnd = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved < 6 && !IS_TOUCH) tapAct = 'Attack'; // clic sans glisser = action
    drag = null;
  };
  stage.addEventListener('pointerup', dragEnd);
  stage.addEventListener('pointercancel', dragEnd);

  // Tactile : joystick à gauche, deux boutons à droite
  const joyEl = $('#monde-joy'), knob = joyEl.firstElementChild;
  let joyId = null;
  const joyMove = (e) => {
    const r = joyEl.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const len = Math.hypot(x, y); if (len > 1) { x /= len; y /= len; }
    joy = [x, -y];
    knob.style.transform = `translate(${x * 32}px, ${y * 32}px)`;
  };
  joyEl.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joyEl.setPointerCapture(joyId); joyMove(e); });
  joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
  const joyEnd = (e) => { if (e.pointerId !== joyId) return; joyId = null; joy = [0, 0]; knob.style.transform = ''; };
  joyEl.addEventListener('pointerup', joyEnd);
  joyEl.addEventListener('pointercancel', joyEnd);
  $('#monde-saut').addEventListener('pointerdown', () => { tapAct = 'Jump'; });
  $('#monde-act').addEventListener('pointerdown', () => { tapAct = 'Attack'; });

  // --- Clip : la source + un bandeau, dans un canvas enregistré ------------
  function startRecording(source) {
    chunks = []; clipBlob = null;
    if (typeof MediaRecorder !== 'function') return;
    const cv = document.createElement('canvas');
    cv.width = 1280; cv.height = 720;
    const g = cv.getContext('2d');
    const pseudo = state.auth?.name ?? '';
    const draw = () => {
      rafId = requestAnimationFrame(draw);
      const w = source.videoWidth || source.width, h = source.videoHeight || source.height;
      g.fillStyle = '#000'; g.fillRect(0, 0, 1280, 720);
      if (w && h) {
        const k = Math.min(1280 / w, 720 / h);
        g.drawImage(source, (1280 - w * k) / 2, (720 - h * k) / 2, w * k, h * k);
      }
      const grad = g.createLinearGradient(0, 610, 0, 720);
      grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,0.8)');
      g.fillStyle = grad; g.fillRect(0, 610, 1280, 110);
      g.font = 'bold 30px "Courier New", monospace'; g.textBaseline = 'alphabetic';
      g.fillStyle = '#ff3df0'; g.fillText('ONLY IN VIBE VPS', 28, 690);
      g.font = '20px "Courier New", monospace'; g.fillStyle = '#e8f6ff';
      const txt = `${pseudo} — « ${prompt} »`;
      g.fillText(txt.length > 70 ? txt.slice(0, 69) + '…' : txt, 350, 688);
    };
    draw();
    const stream = cv.captureStream(30);
    // Le son du monde, s'il y en a un (HappyOyster 1.5 en produit)
    for (const t of source.srcObject?.getAudioTracks?.() ?? []) stream.addTrack(t);
    const mime = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
      .find((m) => MediaRecorder.isTypeSupported(m));
    try {
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
    } catch { recorder = null; cancelAnimationFrame(rafId); return; }
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    recorder.start(1000);
  }
  function stopRecording() {
    return new Promise((resolve) => {
      cancelAnimationFrame(rafId);
      if (!recorder || recorder.state === 'inactive') return resolve(null);
      const r = recorder; recorder = null;
      r.onstop = () => resolve(chunks.length ? new Blob(chunks, { type: r.mimeType }) : null);
      r.stop();
    });
  }

  // --- Fin du voyage ---------------------------------------------------------
  let finishing = false;
  async function finish() {
    if (!driver || finishing) return;
    finishing = true;
    const blob = await leave(true).finally(() => { finishing = false; });
    if (blob && blob.size > 20_000) {
      clipBlob = blob;
      clipUrl = URL.createObjectURL(blob);
      const replay = $('#monde-replay');
      replay.src = clipUrl;
      show(3);
      // Lecture tout de suite, sans le son (la 1re image d'un clip est souvent noire)
      replay.muted = true;
      replay.play().catch(() => {});
    } else {
      show(0); refreshStatus();
    }
  }

  // Coupe tout (flux, minuteurs, session côté serveur). Renvoie le clip.
  async function leave(keepClip) {
    clearInterval(tickTimer); tickTimer = null; stopPoll();
    keys.clear(); joy = [0, 0]; look = [0, 0]; wasIdle = true;
    const blob = await stopRecording();
    const d = driver; driver = null;
    try { await d?.end(); } catch { /* flux déjà coupé */ }
    video.srcObject = null;
    const id = sessionId; sessionId = null;
    if (id) apiFetch('/world/end', { method: 'POST', body: JSON.stringify({ id }) }).catch(() => {});
    return keepClip ? blob : null;
  }

  $('#monde-save').onclick = () => {
    if (!clipBlob) return;
    const a = document.createElement('a');
    a.href = clipUrl;
    a.download = `only-in-vibevps-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.${clipBlob.type.includes('mp4') ? 'mp4' : 'webm'}`;
    a.click();
    onToast?.('Clip téléchargé — Only in Vibe VPS !');
  };
  $('#monde-quit').onclick = () => finish();
  $('#monde-cancel').onclick = () => { leave(false); show(0); refreshStatus(); };
  $('#monde-close').onclick = () => close();
  $('#monde-done').onclick = () => close();

  function open() {
    opened = true;
    errEl.textContent = '';
    show(0);
    root.classList.remove('hidden');
    state.overlayOpen = true;
    onOpenChange?.(true);
    document.exitPointerLock?.();
    refreshStatus();
    if (!IS_TOUCH) setTimeout(() => promptEl.focus(), 60);
  }

  // Échap : pendant le voyage, il y met fin (et montre le clip) ; sinon ferme
  function close() {
    if (live()) { finish(); return; }
    if (sessionId) leave(false);
    if (clipUrl) { $('#monde-replay').removeAttribute('src'); URL.revokeObjectURL(clipUrl); clipUrl = null; clipBlob = null; }
    opened = false;
    root.classList.add('hidden');
    state.overlayOpen = false;
    onOpenChange?.(false);
  }

  return { open, close, isOpen: () => !root.classList.contains('hidden') };
}

// --- Pilote HappyOyster : SDK chargé à la demande ----------------------------
async function oysterDriver(connect, videoElement, onEnded) {
  const { HappyOysterEngine } = await import('@happy-oyster/js-sdk');
  const engine = new HappyOysterEngine({ APIHost: connect.apiHost, model: connect.model, logLevel: 'warn' });
  engine.updateToken(connect.token);
  const travel = engine.createTravel({ ticket: connect.ticket, videoElement, maxExperienceTimeSec: connect.maxSec });
  let over = false;
  travel.on('statusChanged', (s) => { if (s === 'completed' && !over) onEnded(); });
  travel.onError((err) => console.warn('Monde — flux :', err));
  return {
    start: () => travel.start(),
    send: (cmd) => { if (travel.can('sendCommand')) travel.sendCommand(cmd); },
    end: () => { over = true; return travel.end(); },
  };
}

// --- Pilote de SIMULATION : un faux monde dessiné ici ------------------------
// Aucun rapport avec la qualité d'un vrai modèle de monde : il sert à essayer
// la borne (commandes, minuteur, clip) sans rien payer. Sol quadrillé en
// perspective, piliers semés d'après la demande, on avance et on tourne.
function simuDriver(connect, canvas) {
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  let seed = parseInt(connect.seed ?? '1', 16) || 1;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const hue = Math.floor(rnd() * 360);
  const props = Array.from({ length: 140 }, () => ({ x: (rnd() - 0.5) * 240, z: (rnd() - 0.5) * 240, h: 1 + rnd() * 9, c: (hue + 120 + rnd() * 80) % 360 }));
  const me = { x: 0, z: 0, yaw: 0, pitch: 0, y: 0, vy: 0 };
  let cmd = { translation: 'None', rotation: 'None', interaction: 'None' }, raf = 0, last = 0, flash = 0;
  const MOVE = { Front: [0, 1], Back: [0, -1], Left: [-1, 0], Right: [1, 0], Front_Left: [-0.7, 0.7], Front_Right: [0.7, 0.7], Back_Left: [-0.7, -0.7], Back_Right: [0.7, -0.7] };

  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    const r = cmd.rotation;
    if (r.includes('Left')) me.yaw -= 1.6 * dt;
    if (r.includes('Right')) me.yaw += 1.6 * dt;
    if (r.includes('Up')) me.pitch = Math.min(0.5, me.pitch + dt);
    if (r.includes('Down')) me.pitch = Math.max(-0.5, me.pitch - dt);
    const m = MOVE[cmd.translation];
    if (m) {
      const v = (cmd.interaction === 'Sprint' ? 11 : 6) * dt, s = Math.sin(me.yaw), c = Math.cos(me.yaw);
      me.x += (m[0] * c + m[1] * s) * v; me.z += (m[1] * c - m[0] * s) * v;
    }
    if (cmd.interaction === 'Jump' && me.y === 0) me.vy = 6;
    if (cmd.interaction === 'Attack') flash = 1;
    me.vy -= 16 * dt; me.y = Math.max(0, me.y + me.vy * dt); if (me.y === 0) me.vy = 0;
    flash = Math.max(0, flash - dt * 4);

    const hz = H * (0.5 + me.pitch * 0.6);
    const sky = g.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, `hsl(${hue},55%,12%)`); sky.addColorStop(1, `hsl(${(hue + 40) % 360},70%,45%)`);
    g.fillStyle = sky; g.fillRect(0, 0, W, hz);
    g.fillStyle = `hsl(${(hue + 200) % 360},35%,10%)`; g.fillRect(0, hz, W, H - hz);
    const s = Math.sin(me.yaw), c = Math.cos(me.yaw), F = W * 0.75, eye = 1.7 + me.y;
    const proj = (x, y, z) => {
      const dx = x - me.x, dz = z - me.z, vx = dx * c - dz * s, vz = dx * s + dz * c;
      return vz < 0.3 ? null : [W / 2 + (vx / vz) * F, hz + ((eye - y) / vz) * F, vz];
    };
    // Quadrillage du sol (mailles de 4 m autour du joueur)
    g.strokeStyle = `hsla(${(hue + 160) % 360},90%,60%,0.35)`; g.lineWidth = 1; g.beginPath();
    const gx = Math.round(me.x / 4) * 4, gz = Math.round(me.z / 4) * 4;
    for (let i = -14; i <= 14; i++) {
      for (const [a, b] of [[[gx + i * 4, gz - 56], [gx + i * 4, gz + 56]], [[gx - 56, gz + i * 4], [gx + 56, gz + i * 4]]]) {
        for (let k = 0; k < 14; k++) {
          const p = proj(a[0] + ((b[0] - a[0]) * k) / 14, 0, a[1] + ((b[1] - a[1]) * k) / 14);
          const q = proj(a[0] + ((b[0] - a[0]) * (k + 1)) / 14, 0, a[1] + ((b[1] - a[1]) * (k + 1)) / 14);
          if (p && q) { g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); }
        }
      }
    }
    g.stroke();
    // Piliers, du plus loin au plus proche
    const seen = props.map((p) => [p, proj(p.x, 0, p.z), proj(p.x, p.h, p.z)]).filter((e) => e[1] && e[2] && e[1][2] < 90).sort((a, b) => b[1][2] - a[1][2]);
    for (const [p, base, top] of seen) {
      const wpx = Math.max(2, (1.4 / base[2]) * F), fog = Math.max(0.15, 1 - base[2] / 90);
      g.fillStyle = `hsla(${p.c},80%,${25 + 35 * fog}%,${fog})`;
      g.fillRect(base[0] - wpx / 2, top[1], wpx, base[1] - top[1]);
    }
    if (flash > 0) { g.fillStyle = `rgba(255,255,255,${flash * 0.5})`; g.fillRect(0, 0, W, H); }
    // Sous le HUD de la borne (minuteur, titre), pour ne pas le recouvrir
    g.font = 'bold 15px "Courier New", monospace'; g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(W / 2 - 230, 52, 460, 28);
    g.fillStyle = '#ffe14d'; g.fillText('SIMULATION — aucun modèle de monde branché', W / 2, 66);
    g.textAlign = 'left';
  }
  return {
    start: async () => { raf = requestAnimationFrame(frame); },
    send: (c) => { cmd = c; },
    end: async () => cancelAnimationFrame(raf),
  };
}
