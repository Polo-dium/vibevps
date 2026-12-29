// SONS DES INSTRUMENTS (28/12/2026) : guitare à cordes pincées (Karplus-Strong) et piano à partiels, fabriqués note par
// note au premier besoin (~3 ms) et gardés. Aucun fichier. Joués par ui/instrument.js, pour soi et pour les autres.
import { getAudioGraph } from './audio.js';

const cache = new Map(), hz = (m) => 440 * 2 ** ((m - 69) / 12);
// (PUR) une corde pincée : bruit dans une boucle à retard, passe-bas dans la boucle, attaque adoucie
export function corde(f, sr, duree = 2.6) {
  const n = Math.round(sr * duree), a = new Float32Array(n), P = sr / f - 0.5, N = Math.floor(P), fr = P - N, l = new Float32Array(N + 1); let g = 7;
  const r = () => { g = (g * 48271) % 2147483647; return g / 1073741823.5 - 1; }; let p = 0;
  for (let i = 0; i <= N; i++) { p = 0.55 * p + 0.45 * r(); l[i] = p * (i > N * 0.13 ? 1 : 0.6) - (i >= Math.floor(N * 0.18) ? 0.55 * l[i - Math.floor(N * 0.18)] : 0); } // (pincée près du chevalet)
  const am = Math.min(0.9985, 0.9965 ** (110 / f) * 0.9992); let k = 0, z = 0;
  for (let i = 0; i < n; i++) { const j = (k + 1) % (N + 1), v = l[k] * (1 - fr) + l[j] * fr; a[i] = v; z = am * (0.5 * v + 0.5 * z); l[k] = z; k = j; }
  let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) a[i] = (a[i] / m) * Math.min(1, i / 60) * Math.min(1, (n - i) / (sr * 0.25)); return a;
}
// (PUR) une touche de piano : partiels un peu désaccordés, les aigus s'éteignent plus vite, le marteau au départ
export function touche(f, sr, duree = 2.8) {
  const n = Math.round(sr * duree), a = new Float32Array(n), B = 0.00035;
  for (let h = 1; h <= 12 && f * h < sr * 0.42; h++) { const fh = f * h * Math.sqrt(1 + B * h * h), g = [1, 0.62, 0.4, 0.3, 0.2, 0.15, 0.06, 0.08, 0.05, 0.04, 0.03, 0.02][h - 1], d = (0.9 + h * 0.75) * Math.sqrt(f / 260), w = (2 * Math.PI * fh) / sr; for (let i = 0; i < n; i++) { const t = i / sr; a[i] += g * Math.sin(w * i + h) * (0.7 * Math.exp(-t * d * 2.2) + 0.3 * Math.exp(-t * d * 0.55)); } }
  let s = 3; for (let i = 0; i < sr * 0.012; i++) { s = (s * 48271) % 2147483647; a[i] += (s / 1073741823.5 - 1) * 0.22 * (1 - i / (sr * 0.012)); }
  let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) a[i] = (a[i] / m) * Math.min(1, i / 90) * Math.min(1, (n - i) / (sr * 0.3)); return a;
}
export const FABRIQUES = { guitare: corde, piano: touche };
/** joue une note : midi, volume, panoramique, retard (s) */
export function jouerNote(quoi, midi, { vol = 0.5, pan = 0, dans = 0, flou = 0 } = {}) {
  const { ctx, master } = getAudioGraph(); if (!ctx || vol < 0.004) return;
  const cle = quoi + midi; let b = cache.get(cle);
  if (!b) { const d = FABRIQUES[quoi](hz(midi), ctx.sampleRate); b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.copyToChannel(d, 0); cache.set(cle, b); }
  const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), c = ctx.createBiquadFilter(); s.buffer = b; g.gain.value = vol; p.pan.value = pan;
  c.type = flou ? 'lowpass' : 'peaking'; c.frequency.value = flou || (quoi === 'guitare' ? 190 : 420); if (!flou) { c.gain.value = quoi === 'guitare' ? 6 : 2; c.Q.value = 1.1; } // (la caisse)
  s.connect(c).connect(g).connect(p).connect(master); s.onended = () => p.disconnect(); s.start(ctx.currentTime + dans);
}
// accords de guitare (cordes à vide = mi la ré sol si mi) : nom, notes de la grave à l'aiguë
export const ACCORDS = [['Do', [48, 52, 55, 60, 64]], ['Sol', [43, 47, 50, 55, 59, 67]], ['La m', [45, 52, 57, 60, 64]], ['Fa', [41, 48, 53, 57, 60, 65]], ['Ré', [50, 57, 62, 66]], ['Mi m', [40, 47, 52, 55, 59, 64]], ['La', [45, 52, 57, 61, 64]], ['Mi', [40, 47, 52, 56, 59, 64]]];
export function gratter(rang, o = {}, monter = false) { const N = ACCORDS[rang]?.[1]; if (!N) return; const L = monter ? [...N].reverse().slice(0, 4) : N; L.forEach((m, i) => jouerNote('guitare', m, { ...o, vol: (o.vol ?? 0.34) * (0.86 + 0.14 * ((i * 7) % 3) / 2), dans: i * (monter ? 0.011 : 0.017) })); }
