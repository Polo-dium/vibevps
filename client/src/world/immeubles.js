// LES IMMEUBLES TELS QU'ILS SONT (30/12/2026, Polo : « continuer de se rapprocher de la vraie ville en gardant les meilleures perfs »).
// Données : BD TOPO de l'IGN (Licence Ouverte 2.0), relevées par tools/batiments/batiments.py → client/public/immeubles-v1.bin. Pour
// quatre immeubles sur cinq : nombre d'étages, matière des murs, année, usage. Le jeu comptait un étage tous les 3 m partout ; à Lyon
// la médiane est de 3,7 m, et plus de 3 500 résidences d'après-guerre portaient des façades du XIXe siècle.
// Aucun triangle de plus : la façade est dessinée autrement (render/facade.js), et elle a moins de fenêtres à détailler.
// PUR (tools/test-immeubles.mjs) ; `?noimmeubles` coupe.
import { cleBatiment, cleToit } from './toitsReels.js';

export const chargerImmeubles = () => (/[?&]noimmeubles\b/.test(globalThis.location?.search ?? '') ? Promise.resolve(null)
  : fetch('/immeubles-v1.bin').then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? lireImmeubles(b) : null)).catch(() => null));

/** clé de l'immeuble → [étages (rez-de-chaussée compris, 0 = inconnu), mur (1 pierre, 2 meulière, 3 béton, 4 brique, 5 aggloméré, 6 bois), année ou 0, usage (1 logements, 2 commerces et services…)] */
export function lireImmeubles(buf) {
  const v = new DataView(buf); if (String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3)) !== 'BAT1') return null;
  const n = v.getUint32(4, true), M = new Map();
  for (let i = 0, o = 8; i < n; i++, o += 14) M.set(cleToit(v.getInt32(o, true), v.getInt32(o + 4, true), v.getUint16(o + 8, true)), [v.getUint8(o + 10), v.getUint8(o + 11) >> 4, v.getUint8(o + 12) ? 1780 + v.getUint8(o + 12) : 0, v.getUint8(o + 13)]);
  return M;
}

/** range ces faits sur les immeubles de la carte : b.etg, b.mur, b.an, b.us */
export function marquerImmeubles(buildings, M) {
  let n = 0; if (M) for (const b of buildings) { const r = M.get(cleBatiment(b)); if (r) { [b.etg, b.mur, b.an, b.us] = r; n++; } } return n;
}

/** hauteur d'un étage (m), pour un immeuble de `h` mètres à la gouttière : la vraie si elle tient debout, sinon celle de son époque */
export function hauteurEtage(b, h) {
  const an = b.an || b.y || 0; if (b.etg) { const e = h / b.etg; if (e >= 2.45 && e <= 5.4) return e; }
  return an >= 1946 ? 2.85 : an || b.etg ? 3.5 : 3;
}

/** résidence d'après-guerre : 0 non ; 1 = 1946-1975, 2 = 1976-1999, 3 = depuis 2000. `ancien` : Vieux Lyon (une date récente y est une restauration) ;
 * `centre` : Presqu'île ancienne, où l'on n'y croit que si le mur est bien en béton ou en parpaing */
export function residence(b, h, ancien, centre = false) {
  if (ancien || b.us !== 1 || !(b.an >= 1946) || h > 62 || (b.mur === 1 && b.an < 1990)) return 0;
  if (centre && b.mur !== 3 && b.mur !== 5) return 0;
  return b.an < 1976 ? 1 : b.an < 2000 ? 2 : 3;
}
export const RESIDENCE_U = [0, 5120, 5632, 6144]; // décalage de u (render/facade.js) : ]4500 ; 7000[
export const TEINTES_RESIDENCE = [null,
  ['#ddd6c6', '#e4ddcd', '#cfc6b4', '#d8d3c9', '#c9bfa9', '#e2dacb', '#bfb6a6', '#d6c9b2'],
  ['#e6dcc8', '#dcc7a6', '#e0cdb4', '#d9bfa4', '#ece4d4', '#cdb193', '#e2d3bd'],
  ['#f0efeb', '#e8e6e0', '#dcdad4', '#efe9dd', '#c9c8c4', '#b0afab', '#e3dccf']];
