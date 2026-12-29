// LE PASSAGE par le vol à part (29/12/2026) : la page du ciel le prépare caché, lui donne l'avion et s'en va ; Lyon se construit dessous ;
// prêt, Lyon le reprend. Le canevas et le worker appartiennent au CADRE (public/monde.html, window.vol) : lui seul reste d'une page à l'autre.
import adresse from './vol.worker.js?worker&url';
import { cadre } from '../cadre.js';

const hote = () => { try { return cadre.enCadre ? window.parent.vol ?? null : null; } catch { return null; } };
export const possible = () => { const h = hote(); return !!(h && h.possible); };
/** l'avion vole en ce moment dans le cadre ? (page de Lyon en construction) */
export const enCours = () => { const h = hote(); return h && h.etat === 'vu' ? h : null; };

export function creerPassage(ctx, { controls, camera }) {
  const h = hote(); let ouvert = false, montre = 0;
  const etat = () => { const v = controls.vehicle, p = controls.position; return { p: [p.x, p.y, p.z], o: v.orientation.toArray(), v: v.speed, g: v.throttle, tp: v.thirdPerson !== false, tete: controls.tete, orb: [controls.orbite.yaw, controls.orbite.pitch] }; };
  return {
    get etat() { return ouvert ? h.etat : 'repos'; }, get montre() { return montre; },
    /** l'ambiance des trois minutes à venir : le soleil continue sa course sans la page */
    preparer(avance = 0) { if (ouvert) return; ouvert = true; const t = Date.now(), A = []; for (let k = 0; k <= 18; k++) A.push(ctx.ambianceA(t + k * 10000)); h.ouvrir(adresse, { ...ctx.vueVol(), ambiances: A, etat: etat(), debug: new URLSearchParams(location.search).has('debug') }, avance); },
    suivre() { if (ouvert) h.dire({ t: 'poser', etat: etat() }); },
    montrer() { montre = performance.now(); h.montrer(0.45); }, liberer() { h.liberer(); }, annuler() { if (ouvert) h.fermer(0); ouvert = false; montre = 0; },
  };
}
/** Côté Lyon : e = le dernier état du vol, avancé jusqu'à maintenant */
export function dernier(h) {
  const e = h.avion; if (!e) return null; const s = Math.min(1, (Date.now() - e.date) / 1000) * e.v, [x, y, z, w] = e.o; // (avant = −z tourné)
  return { ...e, p: [e.p[0] - 2 * (x * z + w * y) * s, e.p[1] - 2 * (y * z - w * x) * s, e.p[2] - (1 - 2 * (x * x + y * y)) * s] };
}
