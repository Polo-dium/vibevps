// OBJETS RÉALISTES DU FORT (26/12/2026, Polo : « du vrai matériel médical à l'infirmerie », un essai) : six modèles
// de la bibliothèque SimReady de NVIDIA (CC BY 4.0, public/objets/SOURCES.md), ramenés de 5,3 millions de triangles
// à ~28 000 et à une image par lot par tools/objets/cuire.py. Chargés quand on bâtit la salle, pas au palier Bas :
// les lits dessinés à la main restent alors en place (`secours`).
// La lumière est celle de la salle : cuite par sommet d'après ses plafonniers (Coque.eclat), alerte et reflets compris.
import * as THREE from 'three';
import { K, matiereObjet } from './bati.js';
import { AX, SALLES, YB } from './plan.js';

const LOTS = {
  infirmerie: { fichier: 'infirmerie', poses: [
    // [objet, x, y, z, cap, échelle] ; lit : l'oreiller côté mur
    ...[-165.1, -161.4, -157.8].map((x) => ['lit', x, 0, SALLES.infirmerie.z1 - 1.42, Math.PI / 2, 1]),
    ['radio', SALLES.infirmerie.x1 - 0.78, 0, -250.6, Math.PI, 1], ['table', SALLES.infirmerie.x1 - 1.62, 0, -250.6, 0, 1],
  ], blocs: [[SALLES.infirmerie.x1 - 2.08, SALLES.infirmerie.x1, 0, 0.9, -251.96, -249.24]] },
  hangar: { fichier: 'atelier', poses: [
    ['leve', AX + 17.2, 0, -196.4, 0.5, 1], ['moteur', AX + 17.2, 1.13, -196.4, 0.5, 0.86], ['servante', AX + 19.6, 0, -190.6, Math.PI, 1], ['servante', AX + 15.6, 0, -199.6, -2.2, 1],
  ], blocs: [[AX + 16.5, AX + 17.9, 0, 1.9, -197, -195.8], [AX + 19.2, AX + 20, 0, 1.05, -191.1, -190.1], [AX + 15.1, AX + 16.1, 0, 1.05, -200.1, -199.1]] },
};
/** palier Bas : décor dessiné seulement (`?objets` les impose, bancs) */
const veut = (ctx) => (ctx.detail ?? ctx.palier?.()) !== 'bas' || /[?&]objets/.test(location.search);

/** ombres de contact au sol, dessinées avec les affiches de la salle (pieces.js, avant de la finir) */
export function ombresObjets(ctx, id, O, E) {
  if (veut(ctx)) for (const [nom, x, dy, z, cap] of LOTS[id].poses) if (!dy && TAILLE[nom]) O.ombre(E, x, YB, z, ...TAILLE[nom], cap);
}
const TAILLE = { leve: [1.5, 1.0], servante: [0.85, 1.25], radio: [0.7, 3.0], table: [1.0, 2.2] };

/** fichier .bin → { nom : { p, n, uv, i } } (positions en mètres, normales et uv normalisées) */
export function lireObjets(tampon) {
  const D = new DataView(tampon); if (D.getUint32(0, true) !== 0x314a424f) throw new Error('objets : fichier inconnu'); // « OBJ1 »
  const l = D.getUint32(4, true), T = JSON.parse(new TextDecoder().decode(new Uint8Array(tampon, 8, l))), b = 8 + l, R = {};
  for (const [nom, h] of Object.entries(T)) {
    let o = b + h.o; const q = new Uint16Array(tampon, o, h.v * 3), p = new Float32Array(h.v * 3); o += h.v * 6; o += -(h.v * 6) & 3;
    for (let i = 0; i < p.length; i++) p[i] = h.lo[i % 3] + (q[i] / 65535) * (h.hi[i % 3] - h.lo[i % 3]);
    const n = new Int8Array(tampon, o, h.v * 4); o += h.v * 4; const uv = new Uint16Array(tampon, o, h.v * 2); o += h.v * 4;
    R[nom] = { p, n, uv, i: new Uint16Array(tampon, o, h.i) };
  }
  return R;
}

export function meublerObjets(ctx, id, r, O) {
  const L = LOTS[id]; if (!L || !veut(ctx)) return;
  for (const [x0, x1, y0, y1, z0, z1] of L.blocs) O.bloc(x0, x1, YB + y0, YB + y1, z0, z1, { noClimb: false });
  r.objets = (async () => {
    const [tampon, tex] = await Promise.all([fetch(`/objets/${L.fichier}.bin`).then((q) => { if (!q.ok) throw new Error(`objets ${q.status}`); return q.arrayBuffer(); }), new THREE.TextureLoader().loadAsync(`/objets/${L.fichier}.webp`)]);
    tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const mat = matiereObjet(r.mat, tex), F = lireObjets(tampon);
    for (const [nom, x, dy, z, cap, k] of L.poses) {
      await new Promise((ok) => setTimeout(ok, 0)); // (un objet par tâche : ~10 000 sommets à éclairer)
      const f = F[nom], n = f.p.length / 3, c = Math.cos(cap), s = Math.sin(cap), P = new Float32Array(n * 3), N = new Int8Array(n * 4), E = new Uint16Array(n * 3);
      for (let i = 0; i < n; i++) {
        const a = f.p[i * 3] * k, b = f.p[i * 3 + 2] * k, u = f.n[i * 4], v = f.n[i * 4 + 2], q = [x + a * c + b * s, YB + dy + f.p[i * 3 + 1] * k, z - a * s + b * c], m = [(u * c + v * s) / 127, f.n[i * 4 + 1] / 127, (-u * s + v * c) / 127];
        P.set(q, i * 3); N[i * 4] = m[0] * 127; N[i * 4 + 1] = m[1] * 127; N[i * 4 + 2] = m[2] * 127; const e = r.coque.eclat(q, m); for (let j = 0; j < 3; j++) E[i * 3 + j] = Math.round(Math.min(1, e[j] / K) * 65535);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(f.uv, 2, true)); g.setAttribute('cuit', new THREE.BufferAttribute(E, 3, true)); g.setIndex(new THREE.BufferAttribute(f.i, 1)); g.computeBoundingSphere();
      const M = new THREE.Mesh(g, mat); M.name = `fort-objet-${nom}`; M.matrixAutoUpdate = false; Object.assign(M.userData, { noShadow: true, noCull: true, noTile: true }); M.onBeforeRender = r.mesh.onBeforeRender; r.g.add(M);
    }
    if (r.secours) { r.g.remove(r.secours); r.secours.geometry.dispose(); r.secours = null; }
    return true;
  })().catch((e) => { console.warn('[fort] objets', e); return false; });
}
