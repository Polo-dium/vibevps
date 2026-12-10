// ÉCHELLE DE LA CARTE OSM (10/12/2026 : passage à l'échelle 1:1, demande de
// Polo). La ville avait été réglée à l'échelle 0,5 au sol et 0,6 en hauteur ;
// les données (lyon-osm.json) portent maintenant `scale` / `hScale`
// (tools/rescale-osm.mjs). Les grandeurs « de carte » réglées à l'époque
// (emprises, distances entre lieux, tolérances de détection, gabarits de
// places et de monuments) se multiplient par MAP.k (sol) et MAP.kh
// (hauteurs). Les OBJETS RÉELS (voitures, gens, arbres, lampadaires,
// mobilier, armes) ne changent JAMAIS de taille.
//   MAP.road : largeur physique de chaussée par rapport à la classe road.w
//   (3 / 4,5 / 5,5 / 7 / 8), qui reste la classe des seuils.
export const MAP = { scale: 0.5, hScale: 0.6, k: 1, kh: 1, road: 1 };

export function setMapScale(scale = 0.5, hScale = 0.6) {
  MAP.scale = scale;
  MAP.hScale = hScale;
  MAP.k = scale / 0.5;
  MAP.kh = hScale / 0.6;
  // à l'échelle réelle : grand axe 12 m, rue de quartier ~8 m (avant
  // ajustement aux façades), ruelle 4,5 m
  MAP.road = MAP.k > 1 ? 1 + 0.5 * Math.min(1, MAP.k - 1) : 1;
}

// Physique : largeur de chaussée d'une rue de classe w
export const roadWidthOf = (w) => w * MAP.road;

// Repère « codé en dur » sur l'ancienne carte (près de Bellecour…) : mis à
// l'échelle UNE fois, sur place, au premier usage
export function scaledSpot(o) {
  if (!o.__k) { o.x *= MAP.k; o.z *= MAP.k; o.__k = MAP.k; }
  return o;
}
