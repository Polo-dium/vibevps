// TÉLÉPHONE : ce qui se décide sans page (28/12/2026). « Où est la basilique ? » demandé à un passant → le lieu à montrer.
import { lieuCite } from './aide-jeu.js';
const sans = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ');
const CHERCHE = /\b(ou (est|se trouve|sont|c est|qu il|qu elle)|c est ou|cherche|trouver|trouve|aller|vais|va|chemin|direction|route pour|montre|indique|gps|telephone|carte|perdu|perdue|where|find|way to|going to|get to|show me|looking for|lost)\b/;
/** le lieu de la carte que le joueur demande, ou null (il faut une vraie demande de direction) */
export function lieuDemande(texte, pois) { return CHERCHE.test(sans(texte)) ? lieuCite(texte, pois.filter((p) => !p.secret)) : null; }
/** les autres mondes (Chamonix…) sont décalés de dizaines de km sur le réseau (net.js, setWorldOffset) */
export const memeMonde = (p) => !!p && Math.abs(p.x) < 15000 && Math.abs(p.z) < 15000;
export const metres = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.max(5, Math.round(m / 10) * 10)} m`);
export const duree = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
