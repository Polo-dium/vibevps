// Pont minimal entre le jeu (page web du serveur) et la coquille de bureau.
// Le jeu le détecte par `window.lyonDesktop` (bouton Quitter, plein écran).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lyonDesktop', {
  steam: true,
  quit: () => ipcRenderer.invoke('lyon:quit'),
  toggleFullscreen: () => ipcRenderer.invoke('lyon:fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('lyon:is-fullscreen'),
  retry: () => ipcRenderer.invoke('lyon:retry'),
  info: () => ipcRenderer.invoke('lyon:info'),
  // Steam (null hors Steam) : succès, nom et Steam Deck, clavier virtuel
  achievement: (id) => ipcRenderer.invoke('lyon:achievement', id),
  steamInfo: () => ipcRenderer.invoke('lyon:steam'),
  showKeyboard: (rect) => ipcRenderer.invoke('lyon:keyboard', rect),
});
