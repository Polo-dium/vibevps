// Le peu de « page » dont les modules du jeu ont besoin hors du document (vol.worker.js) : à importer EN PREMIER.
if (typeof document === 'undefined') {
  const M = new Map(), rien = () => {}, faux = () => ({ style: {}, classList: { add: rien, remove: rien, toggle: rien, contains: () => false }, append: rien, appendChild: rien, addEventListener: rien, removeEventListener: rien, setAttribute: rien, remove: rien, dataset: {} });
  const stock = { getItem: (k) => M.get(k) ?? null, setItem: (k, v) => M.set(k, String(v)), removeItem: (k) => M.delete(k) };
  const toile = () => Object.assign(new OffscreenCanvas(1, 1), { style: {} });
  // (GLTFLoader essaie une image WebP avant de lire les siennes ; il passe ensuite par ImageBitmap)
  class Image { width = 0; height = 0; style = {}; #s = ''; set src(u) { this.#s = u; fetch(u).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((b) => { this.width = b.width; this.height = b.height; this.onload?.({ target: this }); }, () => this.onerror?.({ target: this })); } get src() { return this.#s; } setAttribute() {} addEventListener(n, f) { this[`on${n}`] = f; } removeEventListener() {} }
  Object.assign(self, { Image, window: self, localStorage: stock, sessionStorage: stock, innerWidth: 800, innerHeight: 600, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener: rien }),
    document: { createElement: (t) => (t === 'canvas' ? toile() : faux()), createElementNS: (_, t) => (t === 'canvas' ? toile() : faux()), addEventListener: rien, removeEventListener: rien, getElementById: () => null, querySelector: () => null, body: faux(), head: faux(), documentElement: faux(), hidden: false } });
}
