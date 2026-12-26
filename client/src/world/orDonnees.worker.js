// Données des Monts d'Or lues À CÔTÉ du jeu (26/12/2026) : 10 Mo de JSON d'un bloc figeaient l'image. Le worker
// lit, décode les deux grilles d'altitude et rend le reste par paquets.
import { decodeGrid } from './orGrille.js';

const LOIN = 'https://raw.githubusercontent.com/Polo-dium/vibevps/villes-data/montsdor.json';
self.onmessage = async () => {
  try {
    let r = await fetch('/villes/montsdor.json').catch(() => null); if (!r?.ok) r = await fetch(LOIN); if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json(), near = decodeGrid(d.relief), far = decodeGrid(d.far);
    delete d.loin; delete d.rails; delete d.rivers; // (Lyon au loin : la vraie ville est là)
    self.postMessage({ t: 'grilles', near, far }, [near.h.buffer, far.h.buffer]); delete d.relief; delete d.far;
    for (const k of ['buildings', 'roads', 'land', 'murets']) { const L = d[k] ?? [], pas = k === 'buildings' ? 700 : k === 'land' ? 150 : 400; for (let i = 0; i < L.length; i += pas) self.postMessage({ t: 'liste', k, l: L.slice(i, i + pas) }); d[k] = []; }
    self.postMessage({ t: 'fin', d });
  } catch (e) { self.postMessage({ t: 'echec', m: String(e?.message ?? e) }); }
};
