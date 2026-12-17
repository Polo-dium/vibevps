// Worker de la grille d'occupation des jardins (occupation.js) : calculée
// pendant que le fil principal bâtit la ville.
import { occupancyGrid } from './occupation.js';

self.onmessage = (e) => {
  try {
    const { g, n } = occupancyGrid(e.data);
    self.postMessage({ g, n }, [g.buffer]);
  } catch (err) {
    self.postMessage({ erreur: String(err?.message ?? err) });
  }
};
