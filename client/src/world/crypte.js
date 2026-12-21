import * as THREE from 'three';
import { Kit, monumentMaterials, roundLancet, museGeometry } from './monuments.js';
import { makePocket } from './traboules.js';
import { makeGlowSprite } from './utils.js';

// LA CRYPTE SAINT-JOSEPH (21/12/2026, souvenir de Polo : « il y a même une petite
// crypte en bas ») : la basilique de Fourvière est faite de deux églises l'une
// sur l'autre. Côté ville, le terrain tombe de 13 m sous le chevet : l'église
// basse y sort de terre, et le jardin du Rosaire commence à son pied. Dehors :
// soubassement en hémicycle à verrières, contreforts, porte. Dedans (poche hors
// carte, comme les traboules) : trois vaisseaux bas sur grosses colonnes, vitraux,
// statue de saint Joseph dans l'abside.

const ST = 0xe9e2d0, ST2 = 0xd8cfb9, BOIS = 0x4a3020;

// `k` = Kit de la basilique, UA / RA = centre et rayon de l'abside, `pied` =
// hauteur du seuil dans le repère du Kit, `frame(w, h, t, d)` = encadrement d'arc
export function crypteDehors(k, { UA, RA, pied, frame }) {
  const R = RA + 1.3, bas = pied - 4, ht = -0.25 - bas;
  k.add('stone', new THREE.CylinderGeometry(R, R + 0.35, ht, 28, 1, true, 0, Math.PI), { u: UA, y: bas + ht / 2, color: ST });
  // corniche et dessus de la terrasse au pied du chœur
  k.add('stone', new THREE.CylinderGeometry(R + 0.55, R + 0.1, 0.8, 28, 1, true, 0, Math.PI), { u: UA, y: -0.65, color: ST2 });
  k.add('paving', new THREE.RingGeometry(RA - 0.4, R + 0.55, 28, 1, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), { u: UA, y: -0.24, color: 0xcfc7b2 });
  k.add('stone', new THREE.CylinderGeometry(R + 0.3, R + 0.45, 1.1, 28, 1, true, 0, Math.PI), { u: UA, y: pied + 0.4, color: ST2 });
  for (const d of [-66, -38, 38, 66]) {
    const a = (d * Math.PI) / 180, ry = Math.PI / 2 - a, c = Math.cos(a), s = Math.sin(a);
    k.add('glass', roundLancet(2.3, 5), { u: UA + c * (R + 0.18), y: pied + 3.6, v: s * (R + 0.18), ry, keepUV: true });
    k.add('stone', frame(2.3, 5, 0.4, 0.35), { u: UA + c * (R + 0.02), y: pied + 3.6, v: s * (R + 0.02), ry, color: ST2 });
  }
  for (const d of [-84, -52, -20, 20, 52, 84]) {
    const a = (d * Math.PI) / 180;
    k.add('stone', new THREE.BoxGeometry(1.5, ht - 1.2, 1.7), { u: UA + Math.cos(a) * (R + 0.45), y: bas + (ht - 1.2) / 2, v: Math.sin(a) * (R + 0.45), ry: Math.PI / 2 - a, color: ST });
  }
  // la porte : voussures, vantaux, petite croix
  for (let r = 0; r < 2; r++) k.add('stone', frame(2.8 + r * 0.8, 4.2 + r * 0.4, 0.4, 0.4), { u: UA + R - 0.05 + 0.3 * (1 - r), y: pied, ry: Math.PI / 2, color: r ? ST : ST2 });
  k.add('plain', roundLancet(2.8, 4.2), { u: UA + R + 0.24, y: pied, ry: Math.PI / 2, color: BOIS });
  k.add('gold', new THREE.BoxGeometry(0.1, 1.1, 0.14), { u: UA + R + 0.5, y: pied + 5.6 });
  k.add('gold', new THREE.BoxGeometry(0.1, 0.14, 0.7), { u: UA + R + 0.5, y: pied + 5.8 });
  for (let d = -90; d <= 90; d += 9) {
    const a = (d * Math.PI) / 180, u = UA + Math.cos(a) * (R - 0.9), v = Math.sin(a) * (R - 0.9);
    k.solid(u - 1.1, u + 1.1, bas, -0.25, v - 1.1, v + 1.1);
  }
}

// `porte` = { x, y, z, nx, nz } devant la porte, nx/nz vers le jardin
export function crypteDedans(ctx, porte) {
  const L = 27, W = 7.4, H = 4.6;
  const poche = makePocket(ctx, W * 2 + 2, L);
  const k = new Kit(ctx, poche.ox, poche.oz, poche.y, 0, 1); // u = profondeur, v = travers
  k.box('paving', 0, L, -0.3, 0, -W, W, 0xb9ab92);
  k.box('plain', 3, L - 5, 0, 0.012, -1.1, 1.1, 0x7a2f2f); // tapis du vaisseau central
  for (const s of [-1, 1]) k.box('stone', 0, L, 0, H + 3, s * W, s * (W + 0.6), ST, { collide: true });
  for (const [a, b] of [[-0.6, 0], [L, L + 0.6]]) k.box('stone', a, b, 0, H + 3, -W, W, ST, { collide: true });
  // trois berceaux
  const voute = (r, v) => k.add('vault', new THREE.CylinderGeometry(r, r, L, 14, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.72, 1), { u: L / 2, y: H, v, color: 0x9db0c4 });
  voute(2.7, 0); voute(2.35, -5.05); voute(2.35, 5.05);
  k.box('stone', 0, L, H + 2.2, H + 2.6, -W, W, ST2);
  for (const s of [-1, 1]) k.box('stone', 0, L, H - 0.35, H + 1.2, s * 2.45, s * 2.95, ST2);
  for (let u = 3; u < L - 3; u += 4) for (const s of [-1, 1]) {
    k.add('stone', new THREE.CylinderGeometry(0.42, 0.46, 3.2, 14), { u, y: 2.0, v: s * 2.7, color: 0xb98f86 });
    k.box('stone', u - 0.6, u + 0.6, 0, 0.42, s * 2.1, s * 3.3, ST2);
    k.add('stone', new THREE.CylinderGeometry(0.75, 0.44, 0.65, 8), { u, y: 3.92, v: s * 2.7, ry: Math.PI / 8, color: ST });
    k.solid(u - 0.5, u + 0.5, 0, H, s * 2.7 - 0.5, s * 2.7 + 0.5);
    // vitraux entre deux colonnes, bancs
    k.add('glass', roundLancet(1.5, 2.9), { u: u + 2, y: 1.3, v: s * (W - 0.03), ry: s > 0 ? Math.PI : 0, keepUV: true });
    if (u > 5 && u < L - 8) for (const d of [0.4, 1.9]) {
      k.box('plain', u + d, u + d + 0.4, 0.4, 0.46, s * 1.2, s * 2.2, BOIS);
      k.box('plain', u + d, u + d + 0.05, 0.4, 0.9, s * 1.2, s * 2.2, BOIS);
    }
  }
  // chœur : marche, autel, saint Joseph dans sa niche
  k.box('paving', L - 5, L, 0, 0.18, -2.4, 2.4, 0xd9d0bb, { collide: true });
  k.box('stone', L - 3.3, L - 2.3, 0.18, 1.2, -1.2, 1.2, 0xf4efe2, { collide: true });
  k.add('gold', roundLancet(2.6, 4), { u: L - 0.04, y: 1.2, ry: -Math.PI / 2 });
  k.box('stone', L - 1.3, L - 0.3, 0.18, 1.5, -0.6, 0.6, ST2, { collide: true });
  k.add('stone', museGeometry(0.075).clone().scale(1.25, 1.25, 1.25), { u: L - 0.8, y: 1.5, ry: Math.PI, color: 0xf6f1e6 });
  // porte
  k.add('plain', roundLancet(2.2, 3.2), { u: 0.04, y: 0, ry: Math.PI / 2, color: BOIS });
  const base = monumentMaterials(ctx);
  k.build({
    ...base,
    vault: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x1c1712 }),
  }, 'Crypte Saint-Joseph', 1);
  for (const [u, v, r] of [[4, 0, 5], [11, 0, 5], [18, 0, 5], [L - 1.6, 0, 4], [8, 5, 3], [16, -5, 3]]) {
    const g = makeGlowSprite(0xffc070, r, 0.35), [x, z] = k.world(u, v);
    g.position.set(x, poche.y + 3, z);
    ctx.scene.add(g);
  }
  const [ix, iz] = k.world(1.6, 0);
  ctx.interactables.push({
    x: porte.x, z: porte.z, r: 3, y0: porte.y - 2, y1: porte.y + 3, label: 'E — Entrer dans la crypte Saint-Joseph',
    action: () => {
      ctx.teleport?.(ix, poche.y + 0.05, iz, Math.PI);
      ctx.notify?.('🕯️ Crypte Saint-Joseph : l’église basse, sous la basilique.');
    },
  }, {
    x: ix, z: iz, r: 2.2, label: 'E — Ressortir dans le jardin du Rosaire',
    action: () => ctx.teleport?.(porte.x, porte.y + 0.1, porte.z, Math.atan2(-porte.nx, -porte.nz)),
  });
  ctx.pois?.push({ id: 'crypte', nom: 'Crypte Saint-Joseph', emoji: '🕯️', x: porte.x, z: porte.z });
}
