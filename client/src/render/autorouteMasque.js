// LÀ OÙ L'AUTOROUTE A SON PROPRE SOL (world/autoroute.js), le sol lointain — Alpes, pays de Lyon, massif — n'est pas
// dessiné : ses mailles de 64 m passeraient en travers de la chaussée. Une petite carte (1 024² pour 12 km, 12 m par
// point) suit le joueur ; valeur = distance au bord du ruban, donc le contour est lisse malgré les gros points.
import * as THREE from 'three';

const N = 1024, L = 12288, PX = L / N, PORTEE = 48; // points, mètres, mètres par point, distance codée
let tex = null, x0 = 1e9, z0 = 1e9;
const blanc = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat); blanc.needsUpdate = true;
export const MASQ_U = { uAutoM: { value: blanc }, uAutoR: { value: new THREE.Vector4(0, 0, 1 / L, 0) } };
export const MASQ_PARS = `uniform sampler2D uAutoM; uniform vec4 uAutoR;
  bool sousAutoroute(vec2 p) { if (uAutoR.w < 0.5) return false; vec2 q = (p - uAutoR.xy) * uAutoR.z; return min(min(q.x, q.y), min(1.0 - q.x, 1.0 - q.y)) > 0.0 && texture2D(uAutoM, q).r > 0.5; }`;

const estampes = new Map(); // morceau → [x, z, demi, …] par profil
function estamper(P) {
  const d = tex.image.data, cap = (k) => (k < 0 || k + 5 >= P.length ? null : Math.atan2(P[k + 5] - P[k + 1], P[k + 4] - P[k])), coude = (a, b) => (a == null || b == null ? 0 : Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))));
  for (let k = 0; k + 8 < P.length; k += 4) { // d'un profil au suivant : tous les points à moins de demi + PORTEE
    const ax = P[k], az = P[k + 1], ra = P[k + 2], rb = P[k + 3], bx = P[k + 4] - ax, bz = P[k + 5] - az, ra2 = P[k + 6], rb2 = P[k + 7], q = bx * bx + bz * bz || 1, l = Math.sqrt(q), r = Math.max(ra, rb, ra2, rb2) + PORTEE;
    const i0 = Math.max(0, Math.floor((Math.min(ax, P[k + 4]) - r - x0) / PX)), i1 = Math.min(N - 1, Math.ceil((Math.max(ax, P[k + 4]) + r - x0) / PX)), j0 = Math.max(0, Math.floor((Math.min(az, P[k + 5]) - r - z0) / PX)), j1 = Math.min(N - 1, Math.ceil((Math.max(az, P[k + 5]) + r - z0) / PX));
    const c = cap(k), q0 = coude(c, cap(k - 4)) * 1.1 / l, q1 = coude(c, cap(k + 4)) * 1.1 / l, m = 1.5 / l; // (à l'extérieur d'un virage, les bandes s'écartent en éventail)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * PX - ax, z = z0 + (j + 0.5) * PX - az, t = (x * bx + z * bz) / q, e = (z * bx - x * bz) / l, w = Math.abs(e); if (t < -m - w * q0 || t > 1 + m + w * q1) continue;
      const dedans = e > 0 ? rb + (rb2 - rb) * t - e : ra + (ra2 - ra) * t + e, v = 127.5 + (dedans / PORTEE) * 127.5;
      if (v > 0) { const o = j * N + i; if (d[o] < v) d[o] = Math.min(255, v); }
    }
  }
  tex.needsUpdate = true;
}
/** un morceau de ruban est là : points x, z et demi-largeurs à gauche et à droite (repère du monde), par profil */
export function masquer(cle, points) { estampes.set(cle, points); if (tex && x0 < 1e8) estamper(points); }
export function demasquer(cle) { if (estampes.delete(cle)) x0 = 1e9; }
/** à appeler de temps en temps : recentre la carte sur le joueur */
export function suivreMasque(x, z) {
  if (!estampes.size) { MASQ_U.uAutoR.value.w = 0; return; }
  tex ??= Object.assign(new THREE.DataTexture(new Uint8Array(N * N), N, N, THREE.RedFormat), { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
  if (Math.abs(x - x0 - L / 2) > 2600 || Math.abs(z - z0 - L / 2) > 2600) {
    x0 = Math.round((x - L / 2) / PX) * PX; z0 = Math.round((z - L / 2) / PX) * PX; tex.image.data.fill(0); for (const P of estampes.values()) estamper(P); tex.needsUpdate = true;
  }
  MASQ_U.uAutoM.value = tex; MASQ_U.uAutoR.value.set(x0, z0, 1 / L, 1);
}
