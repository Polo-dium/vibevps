// LYON ARCADE — VERSION DE BUREAU (Steam)
//
// Une coquille Electron qui ouvre le VRAI jeu servi par le VPS : le client,
// le serveur et le multijoueur restent ceux de la version web, déployés par
// le cron à chaque push — la version Steam est toujours à jour et toujours
// compatible avec le serveur (le protocole bouge souvent). Ce qui est propre
// au bureau : plein écran, capture de la souris et micro autorisés, liens
// externes dans le navigateur du système, page « hors ligne » si le serveur
// ne répond pas, et un pont minimal (`window.lyonDesktop`, preload.js).
//
// Adresse du serveur : --server=… > variable LYON_SERVER > config.json.

const { app, BrowserWindow, ipcMain, shell, session, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const DEV = process.argv.includes('--dev');
const config = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8')); } catch { return {}; }
})();
const argServer = process.argv.find((a) => a.startsWith('--server='))?.slice(9);
const SERVER = String(argServer || process.env.LYON_SERVER || config.server || 'http://localhost:3000').replace(/\/+$/, '');
const ORIGIN = new URL(SERVER).origin;

// Serveur en http (adresse IP, pas encore de certificat) : on le traite comme
// sûr, sinon le micro des PNJ serait refusé (contexte non sécurisé)
if (ORIGIN.startsWith('http:')) app.commandLine.appendSwitch('unsafely-treat-insecure-origin-as-secure', ORIGIN);
// cartes graphiques modestes « en liste noire » : on tente quand même WebGL
app.commandLine.appendSwitch('ignore-gpu-blocklist');
// le son démarre sans attendre un clic (musique du concert, ambiance)
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

if (!app.requestSingleInstanceLock()) app.quit();

// Préférences de fenêtre (plein écran, taille) gardées entre deux parties
const PREFS = () => path.join(app.getPath('userData'), 'fenetre.json');
const readPrefs = () => { try { return JSON.parse(fs.readFileSync(PREFS(), 'utf8')); } catch { return { fullscreen: true }; } };
const writePrefs = (p) => { try { fs.writeFileSync(PREFS(), JSON.stringify(p)); } catch { /* disque plein, lecture seule */ } };

let win = null;

function gameUrl() {
  const u = new URL(SERVER + '/');
  u.searchParams.set('steam', '1');
  return u.toString();
}

function showOffline(reason) {
  const q = new URLSearchParams({ server: SERVER, raison: String(reason ?? '') });
  win.loadFile(path.join(__dirname, 'pages', 'hors-ligne.html'), { search: q.toString() });
}

function createWindow() {
  const prefs = readPrefs();
  win = new BrowserWindow({
    width: prefs.width ?? 1600,
    height: prefs.height ?? 900,
    minWidth: 1024,
    minHeight: 600,
    fullscreen: prefs.fullscreen !== false,
    show: false,
    backgroundColor: '#05070a',
    title: 'Lyon Arcade',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false, // le jeu ne ralentit pas quand la fenêtre perd le focus
      spellcheck: false,
    },
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => win.show());

  // Le jeu ne quitte jamais son serveur : tout autre lien part dans le
  // navigateur du système (invitations, crédits…)
  const external = (url) => {
    try { return new URL(url).origin !== ORIGIN; } catch { return true; }
  };
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith('file:')) return; // page hors ligne → retour au jeu
    if (external(url)) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); }
  });

  // Serveur injoignable (ou erreur réseau au chargement) : page hors ligne
  win.webContents.on('did-fail-load', (_e, code, desc, url, isMain) => {
    if (isMain && code !== -3 && !String(url).startsWith('file:')) showOffline(`${desc} (${code})`);
  });
  win.webContents.on('render-process-gone', (_e, d) => showOffline(`le jeu s'est fermé (${d.reason})`));

  // Raccourcis du bureau : F11 / Alt+Entrée = plein écran ; F5 = recharger ;
  // Ctrl+Maj+I = outils de développement (avec --dev seulement)
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11' || (input.alt && input.key === 'Enter')) { toggleFullscreen(); e.preventDefault(); }
    else if (input.key === 'F5') { win.loadURL(gameUrl()); e.preventDefault(); }
    else if (DEV && input.control && input.shift && input.key.toLowerCase() === 'i') { win.webContents.toggleDevTools(); e.preventDefault(); }
  });

  const save = () => {
    if (!win || win.isDestroyed()) return;
    const b = win.getNormalBounds();
    writePrefs({ fullscreen: win.isFullScreen(), width: b.width, height: b.height });
  };
  win.on('enter-full-screen', save);
  win.on('leave-full-screen', save);
  win.on('close', save);

  win.loadURL(gameUrl());
  if (DEV) win.webContents.openDevTools({ mode: 'detach' });
}

function toggleFullscreen() {
  if (win) win.setFullScreen(!win.isFullScreen());
  return win?.isFullScreen() ?? false;
}

// Permissions : capture de la souris, plein écran, micro (PNJ) — pour le
// serveur du jeu seulement
const ALLOWED = new Set(['pointerLock', 'fullscreen', 'media', 'clipboard-sanitized-write', 'keyboardLock']);
function allowed(permission, origin) {
  return ALLOWED.has(permission) && origin === ORIGIN;
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => {
    const origin = (() => { try { return new URL(details.requestingUrl ?? wc.getURL()).origin; } catch { return ''; } })();
    cb(allowed(permission, origin));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission, origin) => allowed(permission, origin));

  ipcMain.handle('lyon:quit', () => app.quit());
  ipcMain.handle('lyon:fullscreen', () => toggleFullscreen());
  ipcMain.handle('lyon:is-fullscreen', () => win?.isFullScreen() ?? false);
  ipcMain.handle('lyon:retry', () => win?.loadURL(gameUrl()));
  ipcMain.handle('lyon:info', () => ({ version: app.getVersion(), server: SERVER, electron: process.versions.electron }));

  createWindow();
});

app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});
app.on('window-all-closed', () => app.quit());
