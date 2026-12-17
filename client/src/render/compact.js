import * as THREE from 'three';

// GÉOMÉTRIE COMPACTE (17/12/2026, mémoire sur téléphone) — les tuiles de la
// ville arrivent en « soupe » de triangles (9 nombres par triangle, chaque
// rectangle de mur = 2 triangles = 6 sommets) avec couleurs et normales en
// flottants 32 bits : ~44 octets par sommet, 13 millions de sommets au palier
// Moyen. Ici, même image, moins de mémoire (CPU et GPU) :
//   - deux triangles qui forment un rectangle PLAN (motif a,b,c / a,c,d, tous
//     les attributs identiques aux sommets partagés) → 4 sommets + 6 indices ;
//   - normale = celle de la face (comme computeVertexNormals sur une soupe),
//     en entiers 16 bits normalisés ;
//   - couleur en entiers 16 bits normalisés si elle reste dans [0 ; 1]
//     (sinon flottants : lueurs HDR).
// `pos` : tableau de positions (3 par sommet) ; `extra` : [nom, tableau,
// taille] pour uv, color, atlas… (même nombre de sommets).
export function soupGeometry(pos, extra = []) {
  const n = pos.length / 3, nt = n / 3;
  const fn = new Float32Array(nt * 3); // normale de chaque face
  for (let t = 0; t < nt; t++) {
    const a = t * 9;
    const ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
    const bx = pos[a + 3], by = pos[a + 4], bz = pos[a + 5];
    const cx = pos[a + 6], cy = pos[a + 7], cz = pos[a + 8];
    // (c − b) × (a − b), comme three
    const ux = cx - bx, uy = cy - by, uz = cz - bz, vx = ax - bx, vy = ay - by, vz = az - bz;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    fn[t * 3] = nx / l; fn[t * 3 + 1] = ny / l; fn[t * 3 + 2] = nz / l;
  }
  const same = (i, j) => { // sommets i et j : mêmes position et attributs
    if (pos[i * 3] !== pos[j * 3] || pos[i * 3 + 1] !== pos[j * 3 + 1] || pos[i * 3 + 2] !== pos[j * 3 + 2]) return false;
    for (const [, arr, sz] of extra) for (let k = 0; k < sz; k++) if (arr[i * sz + k] !== arr[j * sz + k]) return false;
    return true;
  };
  // sommets du 2e triangle déjà dans le 1er (dans n'importe quel ordre) :
  // match[j] = k, −1 sinon ; vrai s'il y en a exactement deux
  const match = new Int8Array(3);
  const pairOf = (a, b) => {
    let hit = 0;
    for (let j = 0; j < 3; j++) {
      match[j] = -1;
      for (let k = 0; k < 3; k++) {
        if ((k === match[0] && j > 0) || (k === match[1] && j > 1)) continue;
        if (same(a + k, b + j)) { match[j] = k; hit++; break; }
      }
    }
    return hit === 2;
  };
  // 1er passage : quels triangles se fondent avec le suivant
  const quad = new Uint8Array(nt);
  let nv = 0, ni = 0;
  for (let t = 0; t < nt; t++) {
    if (t + 1 < nt) {
      const a = t * 3, b = (t + 1) * 3;
      const coplan = Math.abs(fn[t * 3] - fn[t * 3 + 3]) < 1e-4 && Math.abs(fn[t * 3 + 1] - fn[t * 3 + 4]) < 1e-4 &&
        Math.abs(fn[t * 3 + 2] - fn[t * 3 + 5]) < 1e-4;
      if (coplan && pairOf(a, b)) { quad[t] = 1; nv += 4; ni += 6; t++; continue; }
    }
    nv += 3; ni += 3;
  }
  const P = new Float32Array(nv * 3), N = new Int16Array(nv * 3);
  const E = extra.map(([name, arr, sz]) => {
    let fits = name === 'color';
    if (fits) for (let i = 0; i < arr.length; i++) if (!(arr[i] >= 0 && arr[i] <= 1)) { fits = false; break; }
    return { name, arr, sz, out: fits ? new Uint16Array(nv * sz) : new Float32Array(nv * sz), k: fits ? 65535 : 1 };
  });
  const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, w = 0;
  const put = (src, t) => { // sommet d'origine src, normale de la face t
    P[v * 3] = pos[src * 3]; P[v * 3 + 1] = pos[src * 3 + 1]; P[v * 3 + 2] = pos[src * 3 + 2];
    N[v * 3] = Math.round(fn[t * 3] * 32767); N[v * 3 + 1] = Math.round(fn[t * 3 + 1] * 32767); N[v * 3 + 2] = Math.round(fn[t * 3 + 2] * 32767);
    for (const e of E) for (let k = 0; k < e.sz; k++) {
      const x = e.arr[src * e.sz + k];
      e.out[v * e.sz + k] = e.k === 1 ? x : Math.round(x * 65535);
    }
    return v++;
  };
  for (let t = 0; t < nt; t++) {
    const a = t * 3;
    if (quad[t]) {
      const i = [put(a, t), put(a + 1, t), put(a + 2, t)];
      I[w++] = i[0]; I[w++] = i[1]; I[w++] = i[2];
      pairOf(a, a + 3); // match[] du 2e triangle
      for (let j = 0; j < 3; j++) I[w++] = match[j] >= 0 ? i[match[j]] : put(a + 3 + j, t);
      t++;
    } else {
      I[w++] = put(a, t); I[w++] = put(a + 1, t); I[w++] = put(a + 2, t);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3, true));
  for (const e of E) geo.setAttribute(e.name, new THREE.BufferAttribute(e.out, e.sz, e.k !== 1));
  geo.setIndex(new THREE.BufferAttribute(I, 1));
  return geo;
}
