// Banc du GUIDAGE de la carte (world/guideGraph.js) sur la vraie carte :
// réseau principal ≥ 95 % des points, itinéraire Fourvière → Bellecour par
// les rues (pas une ligne droite), longueur plausible.
//   node --test tools/test-guide.mjs   (sauté sans client/public/lyon-osm.json)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { rescaleOsm } from '../shared/osmScale.js';
import { packMapGeo, streetIndex } from '../client/src/ui/mapGeo.js';
import { buildGraph, astar } from '../client/src/world/guideGraph.js';

const file = new URL('../client/public/lyon-osm.json', import.meta.url);
test('guidage : itinéraire par les rues sur la vraie carte', { skip: !fs.existsSync(file) }, () => {
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  rescaleOsm(d);
  d.roads = d.roads.filter((r) => !r.t);
  const geo = packMapGeo(d, {});
  assert.ok(geo.bld.n > 1000 && geo.roads.n > 1000, 'carte empaquetée');
  assert.ok(streetIndex(geo).length > 10, 'index de recherche');
  const G = buildGraph(geo);
  assert.ok(G.mainSize / G.N > 0.95, `réseau principal ${G.mainSize} / ${G.N}`);
  const [ax, az, bx, bz] = [-1176, -657, 0, 0];
  const r = astar(G, G.nearest(ax, az), G.nearest(bx, bz));
  assert.ok(r && r.length > 20, 'itinéraire trouvé');
  let L = 0;
  for (let i = 1; i < r.length; i++) L += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]);
  const droit = Math.hypot(bx - ax, bz - az);
  assert.ok(L > droit && L < droit * 2.5, `longueur ${Math.round(L)} m pour ${Math.round(droit)} m à vol d'oiseau`);
});
