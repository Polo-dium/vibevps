// Tracé de la ronde de l'hélicoptère de police : PUR (tools/test-helico-police.mjs). Secondes depuis le début du cycle.
export const CYCLE = 1080, DEPART = 180, FIN = 1040; // au sol, en vol, reposé
const TRANSIT = 225, doux = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * k * (k * (6 * k - 15) + 10); };
/** boucles au-dessus de la ville (Presqu'île, rive gauche, pentes) */
export function boucles(t, out) { out[0] = 260 + 1050 * Math.sin(t * 0.0215); out[1] = 205 + 18 * Math.sin(t * 0.05); out[2] = -100 + 1450 * Math.sin(t * 0.0137 + 0.7); return out; }
const V = [0, 0, 0];
export function piste(t, base, out) {
  t = ((t % CYCLE) + CYCLE) % CYCLE; const e = Math.min(doux((t - DEPART - 8) / TRANSIT), doux((FIN - 10 - t) / TRANSIT)); boucles(t, V);
  const monte = Math.min(doux((t - DEPART) / 14), doux((FIN - t) / 16)); // d'abord à la verticale, puis en route
  out[0] = base[0] + (V[0] - base[0]) * e; out[2] = base[2] + (V[2] - base[2]) * e; out[1] = base[1] + monte * 45 + (V[1] - base[1] - 45) * e * monte; return out;
}
