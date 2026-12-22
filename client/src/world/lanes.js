// PROFIL EN TRAVERS D'UNE RUE (18/12/2026) : files de stationnement, voies de
// circulation et lignes de marquage tirés de la MÊME règle — le trafic
// (traffic.js) roule entre les traits que buildOsmRoads peint. Repère :
// coordonnée le long de la normale gauche du tracé (p1 → p2), comme
// parkingSides. Utilise le nombre de voies OSM (`road.ln`) quand il est
// connu (fetch-osm.mjs), sinon la largeur libre.
import { roadHalf } from './roadfit.js';
import { parkingSides, PARK_W } from './parked.js';
import { CROISEMENT, profilRue } from './reglesTrafic.js';

const LANE_MIN = 2.8;

// ways = [[sens, décalage dans le repère du sens de marche]] (format de
// traffic.js : un sens −1 roule à rebours, son décalage est retourné) ;
// div = [[décalage, 'd' pointillé | 's' continu]] dans le repère du tracé.
export function laneLayout(road, ri) {
  const h = roadHalf(road);
  const sides = parkingSides(road, ri);
  const lo = -h + (sides.includes(-1) ? PARK_W : 0.4);
  const hi = h - (sides.includes(1) ? PARK_W : 0.4);
  const free = hi - lo;
  const ways = [], div = [];
  if (road.o) {
    const n = road.ln
      ? Math.max(1, Math.min(road.ln, Math.floor(free / LANE_MIN)))
      : free >= 3.8 ? 2 : 1;
    for (let k = 0; k < n; k++) ways.push([road.o, (lo + (free * (k + 0.5)) / n) * road.o]);
    for (let k = 1; k < n; k++) div.push([lo + (free * k) / n, 'd']);
    return { lo, hi, ways, div, sides, n, profil: profilRue(free, true, road.w, Boolean(road.m), n) };
  }
  const m = (lo + hi) / 2;
  if (free < 2.6) return { lo, hi, ways, div: road.w >= 6.5 ? [[m, 'd']] : [], sides, n: 0, profil: profilRue(free, false, road.w) };
  // trop étroit pour se croiser : une file au milieu, prise à tour de rôle
  // (passage réservé, traffic.js) ; pas de ligne d'axe
  if (free < CROISEMENT) return { lo, hi, ways: [[1, m], [-1, -m]], div: [], sides, n: 1, profil: profilRue(free, false, road.w) };
  // deux voies par sens quand OSM en compte au moins 4 et qu'elles tiennent
  const per = road.ln >= 4 && free >= 4 * LANE_MIN ? 2 : 1;
  for (let k = 0; k < per; k++) {
    ways.push([1, m + ((hi - m) * (k + 0.5)) / per]);
    ways.push([-1, -(lo + ((m - lo) * (k + 0.5)) / per)]);
  }
  div.push([m, per === 2 ? 's' : 'd']);
  if (per === 2) div.push([(m + hi) / 2, 'd'], [(lo + m) / 2, 'd']);
  return { lo, hi, ways, div, sides, n: per * 2, profil: profilRue(free, false, road.w, Boolean(road.m), per * 2) };
}
