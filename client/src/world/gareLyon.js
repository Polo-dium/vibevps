// DÉPART ET ARRIVÉE DU TRAIN À LYON (24/12/2026) : le quai de Part-Dieu, de
// Perrache ou de Vaise le plus proche de la gare, la VRAIE voie qui le borde
// (rail.js) et, un peu plus loin sur cette voie, la bouche du tunnel où
// Chamonix se charge (trainVoyage.js). La bouche n'existe que pour qui est à
// bord : personne d'autre ne la voit.
import * as THREE from 'three';
import { creerLiaison } from './trainVoyage.js';
import { dans } from './terRide.js';

const D = 250; // m entre le milieu du quai et la bouche
const INFOS = [
  '🏔️ Chamonix, 1 035 m, au pied du Mont Blanc (4 807 m) : le relief est le vrai (IGN).',
  '🗼 Le téléphérique monte à l’aiguille du Midi : un musée, une terrasse… et un portillon pour la wingsuit.',
  '🚂 À côté de la gare, le train du Montenvers grimpe jusqu’à la mer de Glace.',
  '⛰️ Gravis le Mont Blanc : il devient un point de départ pour tes descentes.',
];

export function liaisonLyon(ctx, train, gare) {
  const lignes = ctx.railLines ?? [];
  let best = null;
  for (const q of ctx.quaisInfo ?? []) {
    let x = 0, z = 0;
    for (const [a, b] of q.pts) { x += a; z += b; }
    x /= q.pts.length; z /= q.pts.length;
    const loin = Math.hypot(x - gare.x, z - gare.z);
    if (!(loin <= 380)) continue; // (gare sans position : aucun quai, surtout pas le premier venu)
    for (const l of lignes) {
      const [s, d] = l.a.project(x, z);
      if (d > 11 || Math.abs(l.prof.y(s) + 0.55 - q.top) > 1.6) continue;
      for (const sens of [1, -1]) {
        const reste = sens > 0 ? l.a.L - s : s, avant = sens > 0 ? s : l.a.L - s;
        if (reste < D + 95 || avant < 14) continue;
        const note = loin * 0.02 + d + (reste < 420 ? 4 : 0);
        if (!best || note < best.note) best = { note, q, l, s, sens, d };
      }
    }
  }
  // gare hors des voies de la carte (Vaise : ni quai ni rail à moins de 600 m) : on
  // monte à bord déjà sous terre, à l'entrée du tube — jamais d'écran de trajet
  if (!best) {
    if (!Number.isFinite(gare.x)) return null;
    const y0 = ctx.terrainHeight?.(gare.x, gare.z) ?? 0;
    return creerLiaison(ctx, train, {
      voie: { at: (d) => [gare.x, gare.z - d], y: () => y0 - 40 }, D, ville: 'chamonix', ici: gare.nom, la: 'Chamonix-Mont-Blanc', cote: 1, vmax: 30,
      infos: INFOS, depart: D + 32, quai: () => [[gare.x, y0 + 0.1, gare.z], 0],
    });
  }
  const { q, l, s, sens } = best;
  const voie = { at: (d) => l.a.at(s + sens * d), y: (d) => l.prof.y(s + sens * d) };
  // tête de tunnel : un cadre de béton en travers de la voie
  const [bx, bz] = voie.at(D), [cx, cz] = voie.at(D + 4), yaw = Math.atan2(cx - bx, cz - bz), y = voie.y(D);
  const sh = new THREE.Shape();
  sh.moveTo(-6, -0.4); sh.lineTo(6, -0.4); sh.lineTo(6, 7.4); sh.lineTo(-6, 7.4); sh.closePath();
  const t = new THREE.Path();
  t.moveTo(-2.45, -0.2); t.lineTo(-2.45, 2.5); for (let k = 1; k < 10; k++) { const a = Math.PI * (1 - k / 10); t.lineTo(Math.cos(a) * 2.45, 2.5 + Math.sin(a) * 2.55); } t.lineTo(2.45, 2.5); t.lineTo(2.45, -0.2); t.closePath();
  sh.holes.push(t);
  const tete = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.4, bevelEnabled: false, curveSegments: 4 }), new THREE.MeshLambertMaterial({ color: 0x97938b, side: THREE.DoubleSide }));
  tete.position.set(bx, y, bz); tete.rotation.y = yaw;
  tete.visible = false; tete.name = 'tete-train'; tete.userData.noCull = true;
  ctx.scene.add(tete);
  const liaison = creerLiaison(ctx, train, {
    voie, D, ville: 'chamonix', ici: gare.nom, la: 'Chamonix-Mont-Blanc', cote: 1, vmax: 30, ligne: l,
    infos: INFOS,
    surRoute: (on) => { tete.visible = on; },
    // descendre : le bord du quai au droit de la voiture, sinon son milieu
    quai: (tr) => {
      const P = tr.pose();
      for (let e = 1.9; e < 9; e += 0.4) for (const c of [1, -1]) {
        const [x, , z] = tr.cote(c, e + 0.9);
        if (dans(q.pts, x, z)) return [[x, q.top + 0.05, z], P.yaw - (c * Math.PI) / 2];
      }
      let x = 0, z = 0;
      for (const [a, b] of q.pts) { x += a / q.pts.length; z += b / q.pts.length; }
      return [[x, q.top + 0.05, z], P.yaw];
    },
  });
  return liaison;
}
