// Génération de la route des Alpes hors du fil principal (~1,2 s de calcul) :
// quand ce monde se charge caché pendant qu'on roule dans le tunnel de Lyon
// (cadre.js), le jeu visible ne doit pas se figer.
import { genRouteData } from './routeAlpesGen.js';

self.onmessage = () => {
  try { self.postMessage({ ok: true, data: genRouteData() }); }
  catch (e) { self.postMessage({ ok: false, erreur: String(e?.message ?? e) }); }
};
