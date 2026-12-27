import { state } from './state.js';

const listeners = new Map(); // type -> Set<fn>
let ws = null;
let sendTimer = null;
let getLocalState = null;
let closedByUs = false;
let joinExtra = {};
// MONDES HORS DE LYON (18/12/2026) : un joueur à Chamonix envoie sa position
// décalée de `worldDX` (loin de Lyon et de l'arène, x ≈ 20 000) et retire le
// décalage de ce qu'il reçoit — les Lyonnais restent hors de vue chez lui,
// lui hors de vue chez eux, deux joueurs de Chamonix se voient.
let worldDX = 0;
export function setWorldOffset(dx) { worldDX = dx; }
function unshift(msg) {
  if (msg.t === 'states') for (const row of msg.s ?? []) row[1] -= worldDX;
  if (msg.t === 'mup') for (const m of msg.m ?? []) m[1] -= worldDX;
  if (Array.isArray(msg.p) && typeof msg.p[0] === 'number') msg.p[0] -= worldDX;
  for (const pl of msg.players ?? []) if (Array.isArray(pl.p)) pl.p[0] -= worldDX;
}

export function on(type, fn) {
  if (!listeners.has(type)) listeners.set(type, new Set());
  listeners.get(type).add(fn);
}

function emit(type, payload) {
  for (const fn of listeners.get(type) ?? []) fn(payload);
}

// (débogage ?debug : rejoue un message comme s'il venait du serveur — sert à
// poser un joueur factice immobile pour régler les poses des avatars)
export function inject(msg) { emit(msg.t, msg); }

export function send(obj) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
}

// `extra` : champs additionnels fusionnés dans le message `join` — sert au
// lien d'invitation (?ami=Pseudo), voir main.js.
// (monde chargé caché, cadre.js : on ne se connecte qu'une fois affiché, quand
// l'autre page a rendu la place — un seul joueur en ligne à la fois)
let retenu = false, voulu = false;
export function retenir() { retenu = true; }
export function liberer() { if (!retenu) return; retenu = false; if (voulu) { voulu = false; open(); } }
/** page quittée : on se tait pour de bon */
export function fermer() { retenu = true; voulu = false; if (sendTimer) clearInterval(sendTimer); if (ws) { ws.onclose = ws.onmessage = ws.onerror = null; ws.close(); ws = null; } }
export function connect(stateProvider, extra = {}) {
  getLocalState = stateProvider;
  joinExtra = extra;
  if (retenu) { voulu = true; return; }
  open();
}

function open() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/ws`);

  ws.onopen = () => {
    ws.send(JSON.stringify({ t: 'join', token: state.auth.token, ...joinExtra }));
    if (sendTimer) clearInterval(sendTimer);
    sendTimer = setInterval(() => {
      if (ws?.readyState !== WebSocket.OPEN || !getLocalState) return;
      const s = getLocalState();
      if (s && worldDX && Array.isArray(s.p)) s.p = [s.p[0] + worldDX, s.p[1], s.p[2]];
      if (s) ws.send(JSON.stringify({ t: 's', ...s }));
    }, 80); // ~12 Hz
  };

  ws.onmessage = (ev) => {
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (worldDX) unshift(msg);
    emit(msg.t, msg);
  };

  ws.onclose = () => {
    if (sendTimer) clearInterval(sendTimer);
    sendTimer = null;
    if (!closedByUs) setTimeout(open, 2000); // reconnexion auto
  };
  ws.onerror = () => ws?.close();
}

window.addEventListener('beforeunload', () => {
  closedByUs = true;
  ws?.close();
});
