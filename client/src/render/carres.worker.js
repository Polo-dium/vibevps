// Garde les carrés de ville endormis (render/carres.js), compressés, hors du fil principal.
import { plier, deplier } from './carresPaquet.js';

const boites = new Map(); // id → [{ c: ArrayBuffer compressé, mot, pas }]
const passer = async (flux, octets) => new Uint8Array(await new Response(new Blob([octets]).stream().pipeThrough(flux)).arrayBuffer());
let file = Promise.resolve();

self.onmessage = (e) => {
  const { t, id, T } = e.data;
  file = file.then(async () => {
    if (t === 'dors') {
      let brut = 0, serre = 0; const L = [];
      for (const { b, mot, pas } of T) { const c = await passer(new CompressionStream('deflate-raw'), plier(new Uint8Array(b), mot, pas)); L.push({ c, mot, pas }); brut += b.byteLength; serre += c.length; }
      boites.set(id, L);
      self.postMessage({ t: 'dort', id, brut, serre });
    } else if (t === 'debout') {
      const L = boites.get(id); if (!L) return;
      const B = []; for (const { c, mot, pas } of L) B.push(deplier(await passer(new DecompressionStream('deflate-raw'), c), mot, pas));
      boites.delete(id);
      self.postMessage({ t: 'debout', id, B }, B);
    }
  }).catch((err) => self.postMessage({ t: 'erreur', id, m: String(err?.message ?? err) }));
};
