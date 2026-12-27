// Bruits des nuages en volume (nuagesVol.js), cuits hors du fil principal : 0,6 s de calcul au premier décollage.
import { cuire } from './nuagesBruit.js';
self.onmessage = () => { const f = cuire(); let r; do r = f.next(); while (!r.done); self.postMessage(r.value, [r.value.V.buffer, r.value.W.buffer]); };
