// REMONTÉES MÉCANIQUES (18/12/2026, Chamonix, demande de Polo) — les vraies
// lignes OSM (`data.aerialways` de tools/fetch-ville.mjs : p, k, n) :
// téléphériques (Aiguille du Midi en deux tronçons, Brévent, Bellevue,
// Panoramic Mont-Blanc…), télécabines, télésièges, téléskis.
//   - CÂBLES : un pylône à chaque sommet intermédiaire de la ligne (hauteur
//     selon le genre), gares aux deux bouts ; le câble est échantillonné tous
//     les 10 m (corde entre deux appuis − flèche), jamais à moins de quelques
//     mètres du relief. Deux voies (montée à droite, descente à gauche).
//   - CABINES calées sur `Date.now()` (mêmes chez tous, zéro réseau) :
//     téléphérique = deux bennes en va-et-vient (pause en gare), télécabines
//     et télésièges = boucle continue. UN InstancedMesh par genre, mis à jour
//     seulement pour les lignes à moins de 4 km.
//   - MONTER : E à une gare (bas ou haut) → on voyage dans sa propre benne /
//     cabine / sur son siège (`ctx.rideFollow`), avancer = plus vite ; à
//     l'arrivée on descend à côté de la gare. Les autres nous voient assis
//     (EQ_ASSIS). Téléskis : tiré sur la neige.
import * as THREE from 'three';
import { state } from '../state.js';
import { EQ_ASSIS } from '../player/enginCodes.js';

const KINDS = {
  cable_car: { nom: 'Téléphérique', emoji: '🚡', st: 9, pyl: 30, clr: 14, hang: 5.2, off: 3.2, sag: 0.035, v: 16, vis: 10, eye: 1.62, gap: 0 },
  gondola: { nom: 'Télécabine', emoji: '🚠', st: 7, pyl: 16, clr: 7, hang: 2.6, off: 2.6, sag: 0.02, v: 9, vis: 5, eye: 1.2, gap: 70 },
  chair_lift: { nom: 'Télésiège', emoji: '🚡', st: 5.5, pyl: 11, clr: 5.5, hang: 2.3, off: 2.4, sag: 0.02, v: 6, vis: 2.4, eye: 0.8, gap: 24 },
  drag_lift: { nom: 'Téléski', emoji: '⛷️', st: 3, pyl: 7, clr: 3.5, hang: 0, off: 0.9, sag: 0.01, v: 4.5, vis: 3, eye: 1.6, gap: 0, sol: true },
};
KINDS.platter = KINDS.drag_lift;
KINDS['t-bar'] = KINDS.drag_lift;

// couleurs de sommets pour des pièces fusionnées
function piece(geo, rgb, out) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set(rgb, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  out.push(g);
}
function merge(parts) {
  let n = 0;
  for (const g of parts) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts) {
    P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return out;
}
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

// benne de téléphérique : origine = point d'accroche sur le câble, avant en −z
function cableCarGeo() {
  const p = [];
  piece(box(1.4, 0.5, 2.6, 0, -0.1, 0), [0.25, 0.26, 0.28], p); // chariot
  piece(box(0.18, 4.2, 0.18, 0, -2.3, 0), [0.3, 0.3, 0.32], p); // suspente
  piece(box(3.0, 0.25, 0.25, 0, -4.4, 0), [0.3, 0.3, 0.32], p);
  // caisse (27/12/2026 : vue de l'autre benne, c'était une boîte à trois couleurs) — bas galbé, bandeau clair, baies
  // à montants, sièges et voyageurs devinés derrière, toit à bords fuyants, châssis dessous
  const rouge = [0.74, 0.09, 0.08], blanc = [0.86, 0.87, 0.88], noir = [0.07, 0.08, 0.09], gris = [0.32, 0.33, 0.35];
  const tronc = (w0, d0, w1, d1, y0, y1, c) => { // tronc de pyramide : bas w0 × d0, haut w1 × d1
    const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const h = a.getY(i) > 0; a.setXYZ(i, a.getX(i) * (h ? w1 : w0), h ? y1 : y0, a.getZ(i) * (h ? d1 : d0)); }
    g.computeVertexNormals(); piece(g, c, p);
  };
  tronc(2.7, 4.3, 3.6, 5.2, -8.75, -8.3, gris); // dessous qui remonte
  tronc(3.6, 5.2, 3.64, 5.24, -8.3, -7.35, rouge);
  piece(box(3.68, 0.13, 5.28, 0, -7.6, 0), blanc, p); // bandeau
  tronc(3.64, 5.24, 3.52, 5.1, -7.35, -7.22, noir);
  piece(box(3.36, 1.62, 4.94, 0, -6.42, 0), [0.17, 0.22, 0.26], p); // vitrage, en retrait
  for (const sx of [-1, 1]) for (let k = 0; k <= 4; k++) piece(box(0.1, 1.66, k % 4 ? 0.09 : 0.16, sx * 1.72, -6.42, -2.48 + 1.24 * k), k % 4 ? noir : rouge, p);
  for (const sz of [-1, 1]) for (const x of [-1.66, -0.6, 0.6, 1.66]) piece(box(Math.abs(x) > 1 ? 0.16 : 0.08, 1.66, 0.1, x, -6.42, sz * 2.52), Math.abs(x) > 1 ? rouge : noir, p);
  for (const sx of [-1, 1]) { piece(box(0.04, 0.05, 4.9, sx * 1.7, -6.32, 0), noir, p); piece(box(0.03, 2.35, 0.04, sx * 1.84, -6.95, 0), noir, p); } // coulissants, joint de porte
  for (const [x, z, h] of [[-0.9, -1.5, 0], [0.7, -0.9, 0.1], [-0.4, 0.7, -0.08], [1.0, 1.4, 0.04], [-1.1, 1.9, 0.02]]) for (const s of [-1, 1]) piece(box(0.4, 0.95 + h, 0.02, x, -6.85 + h / 2, s * 2.475), [0.09, 0.1, 0.13], p); // silhouettes
  piece(box(3.6, 0.16, 5.18, 0, -5.52, 0), rouge, p);
  tronc(3.6, 5.18, 2.9, 4.5, -5.44, -5.12, [0.66, 0.67, 0.69]); // toit
  piece(box(0.5, 0.75, 0.5, 0, -4.78, 0), gris, p);
  for (const x of [-0.95, 0.95]) piece(box(0.14, 0.14, 4.0, x, -8.8, 0), noir, p); // longerons
  for (const z of [-1.5, 0, 1.5]) piece(box(2.3, 0.1, 0.12, 0, -8.8, z), noir, p);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) piece(box(0.16, 0.5, 0.16, sx * 1.84, -7.95, sz * 2.3), noir, p); // tampons
  return merge(p);
}
function gondolaGeo() {
  const p = [];
  piece(box(0.5, 0.35, 0.8, 0, -0.1, 0), [0.25, 0.25, 0.27], p);
  piece(box(0.1, 1.5, 0.1, 0, -1.0, 0), [0.3, 0.3, 0.32], p);
  piece(box(1.9, 0.75, 1.9, 0, -3.2, 0), [0.9, 0.92, 0.95], p); // bas blanc
  piece(box(1.85, 0.85, 1.85, 0, -2.4, 0), [0.14, 0.2, 0.26], p); // vitres
  piece(box(1.9, 0.3, 1.9, 0, -1.85, 0), [0.15, 0.45, 0.75], p); // toit bleu
  return merge(p);
}
function chairGeo() {
  const p = [];
  piece(box(0.35, 0.3, 0.6, 0, -0.1, 0), [0.25, 0.25, 0.27], p);
  piece(box(0.08, 2.0, 0.08, 0, -1.2, 0), [0.3, 0.3, 0.32], p);
  piece(box(2.2, 0.08, 0.08, 0, -2.2, 0.25), [0.3, 0.3, 0.32], p);
  piece(box(2.2, 0.1, 0.55, 0, -2.25, 0.05), [0.15, 0.2, 0.35], p); // assise
  piece(box(2.2, 0.6, 0.08, 0, -1.9, 0.32), [0.15, 0.2, 0.35], p); // dossier
  piece(box(2.2, 0.05, 0.05, 0, -1.6, -0.45), [0.55, 0.55, 0.58], p); // garde-corps
  return merge(p);
}
function pylonGeo() {
  // fût en treillis approché (caisson effilé) + palonnier en tête, hauteur 1
  const p = [];
  const f = new THREE.CylinderGeometry(0.35, 0.8, 1, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.5, 0);
  piece(f, [0.55, 0.56, 0.58], p);
  piece(box(6.6, 0.03, 0.4, 0, 1, 0), [0.45, 0.46, 0.48], p);
  return merge(p);
}

export function buildRemontees(ctx, data, H) {
  const lines = [];
  // gare bâtie ailleurs (aiguille du Midi : aiguilleMidi.js) : hauteur du câble,
  // point d'arrivée ; pas de bâtiment générique ici
  const gareDe = (x, z) => (ctx.montagne?.gares ?? []).find((g) => Math.hypot(g.x - x, g.z - z) < g.r);
  const camPos = () => ctx.camera?.position ?? new THREE.Vector3();
  // lignes coupées en plusieurs ways OSM (au milieu d'une portée) : raboutées
  // bout à bout, sinon chaque morceau avait ses « gares » perchées dans le vide
  const ways = (data.aerialways ?? []).filter((a) => KINDS[a.k] && !/service/i.test(a.n ?? '') && a.p.length >= 4).map((a) => ({ ...a, p: [...a.p] }));
  for (let merged = true; merged;) {
    merged = false;
    for (const a of ways) {
      if (a.dead) continue;
      const ex = a.p.at(-2), ez = a.p.at(-1);
      const b = ways.find((w) => w !== a && !w.dead && w.k === a.k && Math.hypot(w.p[0] - ex, w.p[1] - ez) < 6 && (!w.n || !a.n || w.n === a.n));
      if (!b) continue;
      a.p.push(...b.p.slice(2));
      b.dead = true;
      merged = true;
    }
  }
  for (const a of ways) {
    if (a.dead) continue;
    const K = KINDS[a.k];
    // appuis (x, z, y du câble) : gares aux bouts, pylônes entre
    const sup = [];
    for (let i = 0; i < a.p.length; i += 2) {
      const x = a.p[i], z = a.p[i + 1], end = i === 0 || i === a.p.length - 2;
      if (!end && (ctx.montagne?.gares ?? []).some((g) => g.sansPylone && Math.hypot(g.x - x, g.z - z) < g.sansPylone)) continue; // (portée d'un seul jet au départ d'une gare perchée)
      sup.push([x, z, (end && gareDe(x, z)?.y) || H(x, z) + (end ? K.st : K.pyl), end]);
    }
    // câble échantillonné tous les 10 m (axe de la ligne)
    const axis = [];
    for (let i = 0; i + 1 < sup.length; i++) {
      const [ax, az, ay] = sup[i], [bx, bz, by] = sup[i + 1];
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 10));
      for (let k = 0; k < n; k++) {
        const u = k / n, x = ax + (bx - ax) * u, z = az + (bz - az) * u;
        let y = ay + (by - ay) * u - K.sag * L * 4 * u * (1 - u);
        const dEnd = Math.min(sup[i][3] ? u * L : 1e9, sup[i + 1][3] ? (1 - u) * L : 1e9); // (près d'une gare le câble part bas : pas de bosse au-dessus d'elle)
        y = K.sol ? H(x, z) + 1.1 : Math.max(y, H(x, z) + Math.min(K.clr, 3 + dEnd * 0.12));
        axis.push([x, y, z]);
      }
    }
    const last = sup.at(-1);
    axis.push([last[0], K.sol ? H(last[0], last[1]) + 1.1 : last[2], last[1]]);
    // deux voies décalées de part et d'autre (montée à droite du sens de la ligne)
    const track = (side) => {
      const t = [], s = [0];
      for (let i = 0; i < axis.length; i++) {
        const a0 = axis[Math.max(0, i - 1)], a1 = axis[Math.min(axis.length - 1, i + 1)];
        const dx = a1[0] - a0[0], dz = a1[2] - a0[2], l = Math.hypot(dx, dz) || 1;
        t.push([axis[i][0] - (dz / l) * K.off * side, axis[i][1], axis[i][2] + (dx / l) * K.off * side]);
        if (i) s.push(s[i - 1] + Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1], t[i][2] - t[i - 1][2]));
      }
      return { t, s, L: s.at(-1) };
    };
    const up = track(1), down = track(-1);
    lines.push({ K, k: a.k, n: a.n ?? K.nom, sup, up, down, L: up.L, a0: axis[0], a1: axis.at(-1), cx: (axis[0][0] + last[0]) / 2, cz: (axis[0][2] + last[1]) / 2 });
  }
  if (!lines.length) return null;

  // point le long d'une voie : position + cap (yaw) + pente
  const at = (tr, s, out) => {
    const S = tr.s;
    s = Math.max(0, Math.min(tr.L, s));
    let lo = 0, hi = S.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
    const u = (s - S[lo]) / Math.max(1e-6, S[hi] - S[lo]);
    const a = tr.t[lo], b = tr.t[hi];
    out.x = a[0] + (b[0] - a[0]) * u; out.y = a[1] + (b[1] - a[1]) * u; out.z = a[2] + (b[2] - a[2]) * u;
    out.yaw = Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));
    return out;
  };

  // ---------- câbles et pylônes
  // Un trait fait 1 px à toute distance : vus de loin, les câbles des
  // télésièges griffonnaient la vallée. Ils s'effacent avec la distance (les
  // grands téléphériques restent lisibles loin).
  const wireMat = (d0, d1) => new THREE.ShaderMaterial({
    uniforms: { uF: { value: new THREE.Vector2(d0, d1) } },
    vertexShader: 'varying float vD; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec2 uF; varying float vD; void main() { float a = 1.0 - smoothstep(uF.x, uF.y, vD); if (a < 0.02) discard; gl_FragColor = vec4(0.09, 0.09, 0.1, a * 0.9); }',
    transparent: true, depthWrite: false,
  });
  let nPyl = 0;
  for (const [nom, grands, d0, d1] of [['cables', true, 1400, 3200], ['cables-petits', false, 260, 700]]) {
    const seg = [];
    for (const l of lines) {
      if ((l.k === 'cable_car' || l.k === 'gondola') !== grands) continue;
      for (const tr of [l.up, l.down]) for (let i = 0; i + 1 < tr.t.length; i++) seg.push(...tr.t[i], ...tr.t[i + 1]);
    }
    if (!seg.length) continue;
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    const cables = new THREE.LineSegments(cg, wireMat(d0, d1));
    cables.name = nom;
    cables.frustumCulled = false;
    ctx.scene.add(cables);
  }
  for (const l of lines) nPyl += l.sup.filter((s) => !s[3]).length;

  // ---------- gares aux deux bouts : le câble entre dans un bâtiment
  {
    const parts = [];
    const STA = { // largeur (en travers), longueur, hauteur au-dessus du câble
      cable_car: [15, 16, 4], gondola: [10, 13, 3], chair_lift: [8, 9, 1.6], drag_lift: [3.2, 3.2, 0],
    };
    const beton = [0.62, 0.62, 0.6], bois = [0.45, 0.31, 0.19], toit = [0.3, 0.31, 0.33], sombre = [0.08, 0.09, 0.1];
    for (const l of lines) {
      const S = STA[l.k] ?? STA.chair_lift;
      for (const [pt, nxt] of [[l.a0, l.up.t[Math.min(3, l.up.t.length - 1)]], [l.a1, l.up.t[Math.max(0, l.up.t.length - 4)]]]) {
        if (gareDe(pt[0], pt[2])) continue;
        const x = pt[0], z = pt[2], g = Math.min(H(x, z), H(x + 6, z), H(x - 6, z), H(x, z + 6), H(x, z - 6));
        const yaw = Math.atan2(nxt[0] - x, nxt[2] - z); // +z local vers la ligne
        const top = l.K.sol ? g + 2.6 : pt[1] + S[2];
        const h = top - g + 1.5;
        const local = [];
        if (l.k === 'drag_lift') {
          piece(box(S[0], 2.4, S[1], 0, 1.2, 0), bois, local);
          piece(box(S[0] + 0.6, 0.25, S[1] + 0.6, 0, 2.5, 0), toit, local);
        } else if (l.k === 'chair_lift') {
          // gare ouverte : poulie sous un toit sur poteaux
          for (const [px, pz] of [[-S[0] / 2, -S[1] / 2], [S[0] / 2, -S[1] / 2], [-S[0] / 2, S[1] / 2], [S[0] / 2, S[1] / 2]]) piece(box(0.4, h, 0.4, px, h / 2 - 1.5, pz), beton, local);
          piece(box(S[0] + 1, 0.6, S[1] + 1, 0, h - 1.2, 0), toit, local);
          piece(new THREE.CylinderGeometry(S[0] / 2 - 0.6, S[0] / 2 - 0.6, 0.5, 16).translate(0, pt[1] - g + 0.2, 0), [0.75, 0.2, 0.15], local);
          piece(box(S[0] - 1, 0.6, S[1] - 1, 0, -1.2, 0), beton, local);
        } else {
          piece(box(S[0], h, S[1], 0, h / 2 - 1.5, 0), beton, local);
          piece(box(S[0] + 1.2, 0.7, S[1] + 1.2, 0, h - 1.15, 0), toit, local);
          // bouche où entre le câble (côté ligne)
          piece(box(S[0] * 0.7, Math.min(h - 2, l.k === 'cable_car' ? 9 : 5), 0.2, 0, pt[1] - g - (l.k === 'cable_car' ? 4.5 : 2.2), S[1] / 2 + 0.05), sombre, local);
          // vitrage le long du flanc
          piece(box(0.15, 1.6, S[1] * 0.7, S[0] / 2 + 0.05, Math.max(2, h * 0.45), 0), [0.2, 0.28, 0.36], local);
          piece(box(0.15, 1.6, S[1] * 0.7, -S[0] / 2 - 0.05, Math.max(2, h * 0.45), 0), [0.2, 0.28, 0.36], local);
        }
        const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, g, z);
        for (const geo of local) parts.push(geo.applyMatrix4(m));
        const r = Math.hypot(S[0], S[1]) / 2;
        if (r > 2) ctx.colliders.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, minY: g - 2, maxY: top + 1, obb: [x, z, yaw + Math.PI, S[1] / 2, S[0] / 2] });
      }
    }
    if (parts.length) {
      const sm = new THREE.Mesh(merge(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
      sm.name = 'gares-remontees';
      sm.castShadow = sm.receiveShadow = true;
      ctx.scene.add(sm);
    }
  }
  const pylMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const pyl = new THREE.InstancedMesh(pylonGeo(), pylMat, Math.max(1, nPyl));
  pyl.name = 'pylones';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  let ip = 0;
  for (const l of lines) {
    for (let i = 1; i + 1 < l.sup.length; i++) {
      const [x, z, y] = l.sup[i], g = H(x, z), [px, pz] = l.sup[i - 1], [nx, nz] = l.sup[i + 1];
      const yaw = Math.atan2(nx - px, nz - pz) + Math.PI / 2;
      m4.compose(v3.set(x, g - 0.5, z), q.setFromAxisAngle(Y, yaw), s3.set(l.K.off / 3.2, y - g + 0.8, 1));
      pyl.setMatrixAt(ip++, m4);
    }
  }
  pyl.count = ip;
  pyl.castShadow = true;
  ctx.scene.add(pyl);

  // ---------- cabines (va-et-vient ou boucle, sur l'horloge commune)
  const cabMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const GEO = { cable_car: cableCarGeo(), gondola: gondolaGeo(), chair_lift: chairGeo() };
  const cap = { cable_car: 2 * lines.length, gondola: 0, chair_lift: 0 };
  for (const l of lines) if (l.K.gap && GEO[l.k]) cap[l.k] += 2 * Math.ceil(l.L / l.K.gap) + 2;
  const IM = {};
  for (const k of Object.keys(GEO)) {
    if (!cap[k]) continue;
    IM[k] = new THREE.InstancedMesh(GEO[k], cabMat, cap[k]);
    IM[k].name = 'cabines-' + k;
    IM[k].frustumCulled = false;
    IM[k].count = 0;
    IM[k].castShadow = k !== 'chair_lift';
    ctx.scene.add(IM[k]);
  }
  const P = {};
  const shuttle = (l, t, phase) => {
    // va-et-vient : montée L/v, 30 s en gare, descente, 30 s
    const T = l.L / l.K.vis, cyc = 2 * T + 60, u = (((t / 1000 + phase * cyc) % cyc) + cyc) % cyc;
    if (u < T) return u * l.K.vis;
    if (u < T + 30) return l.L;
    if (u < 2 * T + 30) return l.L - (u - T - 30) * l.K.vis;
    return 0;
  };
  const place = (k, l, tr, s, dir) => {
    at(tr, s, P);
    const im = IM[k];
    if (!im || im.count >= cap[k]) return;
    m4.compose(v3.set(P.x, P.y, P.z), q.setFromAxisAngle(Y, P.yaw + (dir < 0 ? Math.PI : 0)), s3.set(1, 1, 1));
    im.setMatrixAt(im.count++, m4);
  };
  ctx.updatables.push(() => {
    const now = Date.now(), c = camPos();
    for (const k in IM) IM[k].count = 0;
    for (const l of lines) {
      if (!IM[l.k] || Math.hypot(l.cx - c.x, l.cz - c.z) > 4000 + l.L / 2) continue;
      if (l.k === 'cable_car') {
        place('cable_car', l, l.up, shuttle(l, now, 0), 1);
        place('cable_car', l, l.down, l.L - shuttle(l, now, 0), -1);
      } else {
        const off = ((now / 1000) * l.K.vis) % l.K.gap;
        for (let s = off; s < l.L; s += l.K.gap) {
          place(l.k, l, l.up, s, 1);
          place(l.k, l, l.down, l.L - s, -1);
        }
      }
    }
    for (const k in IM) IM[k].instanceMatrix.needsUpdate = true;
  });

  // ---------- voyager : sa propre cabine le long de la voie
  const ride = { l: null, dir: 1, s: 0, P: {} };
  const own = {};
  for (const k of Object.keys(GEO)) {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(GEO[k], cabMat); // vu de dedans : faces arrière invisibles, on voit dehors
    if (k !== 'cable_car') g.add(shell); // (la benne du téléphérique a son propre intérieur complet)
    // plancher et montants (visibles de l'intérieur)
    const inner = new THREE.MeshLambertMaterial({ color: 0x3a3d42, side: THREE.DoubleSide });
    if (k === 'cable_car') {
      // (verre clair : deux faces à 13 % posaient un voile bleu sur la vallée, plus lumineux qu'elle le soir)
      const vitrage = new THREE.MeshBasicMaterial({ color: 0x9fc4d8, transparent: true, opacity: 0.045, depthWrite: false });
      ctx.updatables.push(() => { if (g.visible) vitrage.color.setRGB(0.35, 0.55, 0.69).multiplyScalar(0.12 + 0.88 * (ctx.env?.daylight ?? 1)); });
      // BENNE HABITÉE (19/12/2026, Polo : « bouger à l'intérieur, le bas en
      // métal, le haut vitré, des vitres ouvertes pour mieux voir ») : allège
      // de tôle jusqu'à 1 m, montants, vitres basses fixes et hautes
      // coulissantes dont une sur deux est OUVERTE, plafond à réglettes,
      // mains courantes. Tout fusionné (couleurs de sommets) + un vitrage.
      const F = -7.65, W = 1.68, D = 2.48, ALL = 1.0, MID = 1.62, TOP = 2.12, PL = 2.34; // sol, demi-largeur, demi-longueur, hauteurs
      const m = [], gl = [], lu = [];
      const alu = [0.6, 0.62, 0.66], sombre = [0.2, 0.21, 0.23], noir = [0.1, 0.1, 0.11], chrome = [0.8, 0.82, 0.85], rouge = [0.72, 0.1, 0.1];
      piece(box(2 * W + 0.1, 0.06, 2 * D + 0.1, 0, F - 0.03, 0), sombre, m); // plancher antidérapant
      for (let z = -D + 0.4; z < D; z += 0.4) piece(box(2 * W - 0.2, 0.012, 0.03, 0, F + 0.006, z), [0.3, 0.31, 0.33], m); // stries
      for (const sx of [-1, 1]) {
        piece(box(0.06, ALL, 2 * D, sx * W, F + ALL / 2, 0), alu, m); // allège de tôle
        piece(box(0.07, 0.16, 2 * D, sx * (W - 0.01), F + 0.08, 0), sombre, m); // plinthe
        piece(box(0.05, 0.05, 2 * D - 0.2, sx * (W - 0.09), F + ALL + 0.06, 0), chrome, m); // main courante
        piece(box(0.07, 0.24, 2 * D, sx * W, F + TOP + 0.12, 0), alu, m); // bandeau haut
        piece(box(0.05, 0.05, 2 * D, sx * W, F + MID, 0), sombre, m); // traverse des coulissants
        for (let k = 0; k <= 4; k++) piece(box(0.09, TOP - ALL, 0.09, sx * W, F + (ALL + TOP) / 2, -D + (2 * D * k) / 4), sombre, m); // montants
        for (let k = 0; k < 4; k++) {
          const z = -D + (2 * D * (k + 0.5)) / 4, w = (2 * D) / 4 - 0.1;
          gl.push(box(0.02, MID - ALL, w, sx * W, F + (ALL + MID) / 2, z)); // vitre basse, fixe
          if ((k + (sx > 0 ? 1 : 0)) % 2) gl.push(box(0.02, TOP - MID, w, sx * W, F + (MID + TOP) / 2, z)); // haute fermée ; les autres sont ouvertes
          else piece(box(0.03, TOP - MID, 0.05, sx * W, F + (MID + TOP) / 2, z + w / 2 - 0.2), sombre, m); // bord de la vitre repoussée
        }
        piece(box(0.035, 0.035, 2 * D - 0.6, sx * 0.75, F + PL - 0.16, 0), chrome, m); // barres de plafond
        lu.push(box(0.16, 0.02, 2 * D - 1.2, sx * 1.15, F + PL - 0.02, 0)); // réglettes
      }
      for (const sz of [-1, 1]) {
        piece(box(2 * W, ALL, 0.06, 0, F + ALL / 2, sz * D), alu, m);
        piece(box(2 * W, 0.16, 0.07, 0, F + 0.08, sz * (D - 0.01)), sombre, m);
        piece(box(2 * W - 0.2, 0.05, 0.05, 0, F + ALL + 0.06, sz * (D - 0.09)), chrome, m);
        piece(box(2 * W, 0.24, 0.07, 0, F + TOP + 0.12, sz * D), alu, m);
        for (const x of [-W, -0.62, 0.62, W]) piece(box(0.09, TOP - ALL, 0.09, x, F + (ALL + TOP) / 2, sz * D), sombre, m);
        gl.push(box(1.15, TOP - ALL, 0.02, 0, F + (ALL + TOP) / 2, sz * D)); // grande baie de bout
        for (const x of [-1.15, 1.15]) gl.push(box(0.97, MID - ALL, 0.02, x, F + (ALL + MID) / 2, sz * D)); // bas fixes ; le haut des baies d'angle est ouvert
        for (const x of [-1.15, 1.15]) piece(box(0.97, 0.05, 0.05, x, F + MID, sz * D), sombre, m);
      }
      piece(box(3.6, 0.9, 5.2, 0, F - 0.5, 0), rouge, m); // bas de caisse vu d'en haut par les baies ouvertes
      for (const [x, z] of [[-0.75, -1.2], [0.75, -1.2], [-0.75, 1.2], [0.75, 1.2], [-0.75, 0], [0.75, 0]]) {
        piece(box(0.03, 0.26, 0.03, x, F + PL - 0.3, z), noir, m); // poignées
        piece(box(0.03, 0.03, 0.12, x, F + PL - 0.44, z), noir, m);
      }
      g.add(new THREE.Mesh(merge(m), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
      const merge1 = (list) => { const out = []; for (const b of list) piece(b, [1, 1, 1], out); return merge(out); };
      g.add(new THREE.Mesh(merge1(gl), vitrage));
      g.add(new THREE.Mesh(merge1(lu), new THREE.MeshBasicMaterial({ color: 0xfff1d0 })));
      // plafond clair, éclairé par ses réglettes (en Lambert il sortait brun : seul le sol l'éclaire)
      g.add(new THREE.Mesh(merge1([box(2 * W + 0.1, 0.06, 2 * D + 0.1, 0, F + PL + 0.03, 0)]), new THREE.MeshBasicMaterial({ color: 0xaeb1b4, side: THREE.DoubleSide })));
    } else if (k === 'gondola') {
      const fl = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 1.8), inner); fl.position.y = -3.5; g.add(fl);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 0.5), new THREE.MeshLambertMaterial({ color: 0x2a5d8f })); bench.position.set(0, -3.0, 0.6); g.add(bench);
      for (const [x, z] of [[-0.92, -0.92], [0.92, -0.92], [-0.92, 0.92], [0.92, 0.92]]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.85, 0.07), inner); m.position.set(x, -2.4, z); g.add(m);
      }
    }
    g.visible = false;
    ctx.scene.add(g);
    own[k] = g;
  }
  // position du voyageur dans sa cabine (pieds), par rapport au point d'accroche
  const FOOT = { cable_car: -7.65, gondola: -3.45, chair_lift: -2.25, drag_lift: -1.1 };
  const pose = () => {
    const l = ride.l, tr = ride.dir > 0 ? l.up : l.down, s = ride.dir > 0 ? ride.s : l.L - ride.s;
    at(tr, s, ride.P);
    const g = own[l.k];
    const yaw = ride.P.yaw + (ride.dir < 0 ? Math.PI : 0);
    if (g) { g.position.set(ride.P.x, ride.P.y, ride.P.z); g.rotation.set(0, yaw, 0); }
    // assis au fond de la cabine, face à la marche (sauf la benne, debout au milieu)
    const back = l.k === 'gondola' ? 0.55 : 0;
    // dans la benne du téléphérique on se déplace (ride.lx, ride.lz : repère de la cabine)
    const lx = l.k === 'cable_car' ? ride.lx : 0, lz = l.k === 'cable_car' ? ride.lz : back;
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    return { x: ride.P.x + c * lx + sn * lz, y: ride.P.y + (FOOT[l.k] ?? -2), z: ride.P.z - sn * lx + c * lz, eye: l.K.eye, yaw };
  };
  function monter(l, dir) {
    if (ride.l || ctx.isDriving?.()) return;
    if (ctx.glisse?.etat?.mode === 'vol') { ctx.notify?.('🪂 Pose-toi d\'abord !'); return; }
    ride.l = l; ride.dir = dir; ride.s = 0; ride.lx = 0; ride.lz = 0.6;
    ctx.rangerArme?.();
    ctx.hideSelfBody = l.k !== 'drag_lift';
    const p0 = pose();
    ctx.rideFollow?.(() => (ride.l ? pose() : null));
    ctx.setLook?.(p0.yaw, 0.05);
    state.engin = { eq: EQ_ASSIS, vry: p0.yaw };
    if (own[l.k]) own[l.k].visible = true;
    const min = Math.max(1, Math.round(l.L / l.K.v / 60));
    ctx.notify?.(l.k === 'cable_car'
      ? `${l.K.emoji} ${l.K.nom} « ${l.n} » — ${Math.round(l.L)} m, ~${min} min. Tu peux marcher dans la benne ; SAUT maintenu : plus vite.`
      : `${l.K.emoji} ${l.K.nom} « ${l.n} » — ${Math.round(l.L)} m, ~${min} min. Avancer : plus vite.`, 6000);
  }
  function arriver() {
    const l = ride.l, end = ride.dir > 0 ? l.a1 : l.a0, from = ride.dir > 0 ? l.a0 : l.a1;
    // on descend à côté de la gare, sur le côté de la ligne
    const dx = end[0] - from[0], dz = end[2] - from[2], L = Math.hypot(dx, dz) || 1;
    let best = null;
    for (const side of [1, -1]) for (const d of [10, 16, 24]) {
      const x = end[0] - (dz / L) * d * side, z = end[2] + (dx / L) * d * side, y = H(x, z);
      const slope = Math.abs(H(x + 3, z) - H(x - 3, z)) + Math.abs(H(x, z + 3) - H(x, z - 3));
      if (!best || slope < best.slope) best = { x, y, z, slope };
    }
    if (own[l.k]) own[l.k].visible = false;
    ride.l = null;
    ctx.rideFollow?.(null);
    ctx.hideSelfBody = false;
    state.engin = null;
    const haut = ride.dir > 0, gare = gareDe(end[0], end[2]);
    if (gare?.arrivee) {
      // descendu sur le quai d'une vraie gare (pas de neige sous les pieds : la glisse attend)
      const a = gare.arrivee;
      ctx.glisse?.retirer?.();
      ctx.rideTick?.(a.x, a.y + 0.05, a.z);
      ctx.setLook?.(a.yaw, 0);
      ctx.notify?.(gare.texte, 9000);
      ctx.onRemonteeArrivee?.(l, haut);
      return;
    }
    ctx.rideTick?.(best.x, best.y + 0.3, best.z);
    ctx.notify?.(haut ? `${l.K.emoji} Arrivé en haut (${Math.round(end[1])} m) — ${ctx.montagne?.neigeAt && ctx.montagne.neigeAt(best.x, best.z) < 0.4 ? '' : 'K : skis / snowboard, '}Y : parapente, X : wingsuit` : `${l.K.emoji} Retour en bas.`, 6000);
    ctx.glisse?.reprendre?.();
    ctx.onRemonteeArrivee?.(l, haut);
  }
  // téléporté en cours de trajet (carte, réapparition, banc) : on lâche la cabine proprement
  ctx.abortRides?.push(() => {
    if (!ride.l) return;
    if (own[ride.l.k]) own[ride.l.k].visible = false;
    ride.l = null; ctx.hideSelfBody = false; state.engin = null;
  });
  ctx.updatables.push((dt) => {
    if (!ride.l) return;
    const ax = ctx.moveAxes?.() ?? { fwd: 0, strafe: 0 };
    if (ride.l.k === 'cable_car') {
      // marcher dans la benne : les axes suivent le REGARD, ramenés au repère de la cabine
      const yaw = ride.P.yaw + (ride.dir < 0 ? Math.PI : 0), ly = ctx.lookYaw?.() ?? yaw, d = ly - yaw;
      const fx = -Math.sin(d) * ax.fwd + Math.cos(d) * (ax.strafe || 0), fz = -Math.cos(d) * ax.fwd - Math.sin(d) * (ax.strafe || 0);
      ride.lx = Math.max(-1.38, Math.min(1.38, ride.lx + fx * 2.4 * dt));
      ride.lz = Math.max(-2.18, Math.min(2.18, ride.lz + fz * 2.4 * dt));
      ride.s += ride.l.K.v * dt * (ctx.jumpHeld?.() ? 4 : 1);
    } else ride.s += ride.l.K.v * dt * (ax.fwd > 0.3 ? 4 : 1);
    if (state.engin) state.engin.vry = ride.P.yaw + (ride.dir < 0 ? Math.PI : 0);
    if (ride.s >= ride.l.L) arriver();
  });

  // ---------- gares : une interaction en bas et une en haut
  for (const l of lines) {
    const g0 = gareDe(l.a0[0], l.a0[2]), g1 = gareDe(l.a1[0], l.a1[2]);
    const H0 = Math.round(g0?.alt ?? H(l.a0[0], l.a0[2])), H1 = Math.round(g1?.alt ?? H(l.a1[0], l.a1[2]));
    const dirUp = H1 >= H0 ? 1 : -1; // le bout le plus haut
    for (const [pt, dir, gare] of [[l.a0, 1, g0], [l.a1, -1, g1]]) {
      const monte = dir === dirUp;
      ctx.interactables.push({
        x: pt[0], z: pt[2], r: gare?.rayon ?? (l.K === KINDS.cable_car ? 18 : 12), ...(gare?.y0 ? { y0: gare.y0, y1: gare.y1, y: gare.alt + 1.3 } : {}),
        label: `E — ${l.K.emoji} ${l.K.nom} « ${l.n} » ${monte ? '↑ monter' : '↓ descendre'} (${monte ? Math.max(H0, H1) : Math.min(H0, H1)} m)`,
        when: () => !ride.l && !ctx.motoneige?.enSelle,
        action: () => monter(l, dir),
      });
    }
    if (l.k === 'cable_car' || l.k === 'gondola') {
      const bas = H0 <= H1 ? l.a0 : l.a1;
      ctx.pois?.push({ id: 'remontee-' + l.n, nom: `${l.K.nom} ${l.n}`, emoji: l.K.emoji, x: bas[0], z: bas[2] });
    }
  }
  ctx.remontees = { lines, ride, monter: (i, dir = 1) => monter(lines[i], dir) };
  return ctx.remontees;
}
