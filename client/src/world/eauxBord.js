// BORDS DE CARTE (26/12/2026, Polo : « le Rhône et la Saône qui s'arrêtent et reprennent ») : le relevé OSM de la
// ville (fetch-osm) coupe l'eau à l'emprise des immeubles, à quelques centaines de mètres du bord du terrain. Ces trois
// morceaux (BD TOPO de l'IGN, tools/couronne/) la mènent jusqu'au bord, où world/couronne.js prend la suite.
export const EAUX_BORD = [
  [[2582,-3142],[2590,-3148],[2585,-3167],[2534,-3162],[2527,-3168],[2528,-3177],[2532,-3181],[2542,-3184],[2583,-3193],[2628,-3182],[2649,-3191],[2653,-3192],[2686,-3177],[2796,-3236],[2851,-3277],[2856,-3291],[2859,-3295],[2911,-3319],[2916,-3319],[2944,-3307],[3144,-3305],[3204,-3318],[3212,-3334],[3217,-3338],[3355,-3365],[3470,-3459],[3470,-3470],[2795,-3470],[2624,-3351],[2575,-3326],[2504,-3310],[2468,-3318],[2360,-3305],[2360,-3291],[2400,-3295],[2400,-3134],[2375,-3142],[2360,-3145],[2360,-3130],[2439,-3119]], // Rhône amont
  [[-888,3461],[-866,3158],[-855,3115],[-867,3092],[-865,3058],[-856,3043],[-854,3030],[-864,3030],[-865,3040],[-873,3048],[-1030,3048],[-1029,3030],[-1039,3030],[-1043,3161],[-1046,3167],[-1053,3170],[-1059,3168],[-1063,3163],[-1100,3030],[-1105,3030],[-1099,3048],[-1255,3048],[-1270,3030],[-1285,3030],[-1276,3038],[-1238,3119],[-1186,3398],[-1178,3404],[-1175,3408],[-1165,3470],[-887,3470]], // Confluence
  [[-1214,-3470],[-1248,-3425],[-1013,-3425],[-976,-3470]], // Saône amont
];
/** à appeler avant buildRealCity ; sans effet sur une autre emprise de carte */
export function completerEaux(data) {
  if (Math.round(data?.bound ?? 0) !== 3470 || !data.waterPolys || data.eauxBord) return;
  data.eauxBord = true; data.waterPolys.push(...EAUX_BORD.map((p) => p.map((q) => [...q])));
}
