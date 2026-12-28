// Les bêtes sont sculptées hors du fil principal (~0,1 à 0,3 s par espèce) : le jeu ne s'arrête pas quand on approche d'un troupeau.
import { tailler } from './modeles.js';
self.onmessage = (e) => {
  const { nom, finesse } = e.data;
  try { const g = tailler(nom, finesse); self.postMessage({ ok: true, g }, [g.pos.buffer, g.nor.buffer, g.col.buffer, g.aP.buffer, g.aT.buffer, g.idx.buffer]); }
  catch (err) { self.postMessage({ ok: false, nom, finesse, erreur: String(err?.stack ?? err) }); }
};
