#!/usr/bin/env node
// LES VRAIS COMMERCES DE LYON (28/12/2026, demande de Polo : « des magasins qui correspondent ») : position et TYPE de
// chaque commerce relevés dans OpenStreetMap, JAMAIS le nom. Produit client/public/commerces-v1.json :
//   { t: ['shop=clothes', …], p: [x × 10, z × 10, rang du type, …] }   (coordonnées du jeu, 1 unité = 1 m)
// Le rapprochement avec les façades se fait au chargement (client/src/world/commerces.js).
// Une seule exception aux noms : la grande enseigne de hamburgers au « M » devient le type `wagdo` (sa parodie).
//   node tools/fetch-commerces.mjs   (action .github/workflows/commerces.yml ; données © contributeurs OSM, ODbL)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'public', 'commerces-v1.json');
const LAT0 = 45.7578, LON0 = 4.8320, M_LON = 111320 * Math.cos((LAT0 * Math.PI) / 180), M_LAT = 111132;
const BBOX = '45.7310,4.8080,45.7880,4.8620';
const AMENITY = 'restaurant|cafe|bar|pub|fast_food|ice_cream|pharmacy|bank|bureau_de_change|post_office|cinema|theatre|nightclub|casino|dentist|doctors|clinic|veterinary|driving_school|library|music_school|internet_cafe';
const Q = `[out:json][timeout:180];(nwr["shop"](${BBOX});nwr["amenity"~"^(${AMENITY})$"](${BBOX});nwr["craft"](${BBOX});nwr["tourism"~"^(hotel|hostel|gallery|museum)$"](${BBOX}););out center tags;`;
const HOTES = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

async function lire() {
  for (let vague = 0; vague < 6; vague++) {
    for (const h of HOTES) {
      try {
        const r = await fetch(h, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': 'vibevps-lyon-arcade/1.0 (+https://github.com/Polo-dium/vibevps)' }, body: 'data=' + encodeURIComponent(Q), signal: AbortSignal.timeout(200000) });
        const j = r.ok ? await r.json() : null;
        if (j?.elements?.length > 500) return j.elements;
        console.log(h, r.status, j?.elements?.length ?? '');
      } catch (e) { console.log(h, String(e).slice(0, 120)); }
    }
    await new Promise((f) => setTimeout(f, 20000 * (vague + 1)));
  }
  throw new Error('Overpass ne répond pas');
}

const types = new Map(), p = [], pres = {}, marques = {};
for (const e of await lire()) {
  const T = e.tags ?? {}, lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
  if (lat === undefined || T.shop === 'vacant' || T.shop === 'no' || T.disused === 'yes') continue;
  const cle = T.shop ? 'shop' : T.amenity ? 'amenity' : T.craft ? 'craft' : 'tourism';
  let t = `${cle}=${String(T[cle]).split(';')[0].trim()}`;
  if (t === 'amenity=fast_food' && /^mc ?donald/i.test(T.brand ?? T.name ?? '')) t = 'wagdo';
  else if (t === 'shop=clothes' && T.clothes) t += `:${String(T.clothes).split(';')[0].trim()}`;
  else if (/=(restaurant|fast_food)$/.test(t) && T.cuisine) t += `:${String(T.cuisine).split(/[;,]/)[0].trim()}`;
  if (!types.has(t)) types.set(t, types.size);
  const x = (lon - LON0) * M_LON, z = (LAT0 - lat) * M_LAT;
  p.push(Math.round(x * 10), Math.round(z * 10), types.get(t));
  if (Math.hypot(x, z) < 500) { pres[t] = (pres[t] ?? 0) + 1; if (T.brand) marques[T.brand] = (marques[T.brand] ?? 0) + 1; }
}
fs.writeFileSync(OUT, JSON.stringify({ t: [...types.keys()], p }));
const tri = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · ');
console.log(`${p.length / 3} commerces, ${types.size} types`);
console.log('À moins de 500 m de Bellecour :', tri(pres));
console.log('Enseignes (journal seulement) :', tri(marques));
