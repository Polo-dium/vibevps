// LES MARCHEURS (31/12/2026, idée de Polo : « au final, les zombies n'existent pas vraiment, c'est dans la tête du
// joueur ») : les gones zombies de Lyon attendent dans le boyau de la grotte. Les tirs les traversent, leurs morsures
// n'enlèvent rien ; on leur marche dedans et ils se défont. Ils reviennent courir
// au bord de la brume pendant la fuite. Une fois la quête finie, ce joueur ne voit plus l'invasion (invasion.js).
import * as THREE from 'three';
import * as P from '../../../../shared/foret-plan.js';
import { buildHuman } from '../human.js';
import { avatarsEnabled, avatarFor, buildAvatar } from '../avatars.js';

const NOMS = ['🧟 Gaston', '🧟 Mimi', '🧟 Lulu', '🧟 Bébert'], POSTES = [[-82.5, -123.6], [-84, -126], [-86, -124.4], [-80, -121.4]];
export function creerMarcheurs({ G, dit, sons, bouge, fini }) {
  let L = null, morsures = 0, defaits = 0, dit1 = false, traverse = false;
  const rouge = document.createElement('div'); rouge.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:28;opacity:0;transition:opacity .25s;background:radial-gradient(circle,transparent 40%,rgba(150,10,20,.6))'; document.body.append(rouge);
  function preparer() { // (les corps se chargent dès les cristaux : rien ne saute à l'image)
    if (L) return; L = POSTES.map(([x, z], i) => {
      const g = new THREE.Group(), h = buildHuman({ shirt: [0x4a6b3a, 0x5d5a34, 0x3f5d46, 0x6b5a3a][i], skin: 0x9fb886, hair: 0x2c331f }); g.add(h.group); g.visible = false; G.add(g); const b = { g, h, x, z, cap: 0, t: i * 1.7, v: 0, op: 1, mord: 0 };
      const poser = () => { g.traverse((o) => { o.userData.noCull = true; if (o.isMesh) for (const m of [o.material].flat()) { m.transparent = true; m.emissive?.setHex(0x122a22); } }); }; poser(); /* une lueur à eux : la grotte ne les éclaire pas */
      if (avatarsEnabled()) buildAvatar(avatarFor(NOMS[i])).then((a) => { g.remove(b.h.group); g.add(a.group); a.setZombie?.(true); a.setRim?.(0x9dffc4, 0.55); b.h = a; poser(); }).catch(() => {}); return b;
    });
  }
  const dessiner = (b, dt, x, z) => { b.t += dt; b.cap = Math.atan2(b.x - x, b.z - z); b.g.position.set(b.x, P.sol(b.x, b.z), b.z); b.g.rotation.y = b.cap; b.g.visible = b.op > 0.02; if (!b.g.visible) return; b.g.traverse((o) => { if (o.isMesh || o.isSprite) for (const m of [o.material].flat()) m.opacity = b.op; }); if (b.h.isAvatar) b.h.animateArmed(b.t, b.v * 2.6); else b.h.animate(b.t, b.v); };
  return {
    preparer, get liste() { return L; },
    /** un tir les traverse : il ne touche rien, et le dit une fois */
    tirer() { if (!traverse) { traverse = true; dit('La fleur les traverse. Il n’y a rien à toucher.', 3); } },
    /** la scène du boyau : ils barrent le passage ; on leur marche dedans, ils se défont. Rien à voir avec le gardien, lui
     *  bien vivant, qui demande de ne pas bouger (Polo : « c'est juste le gros animal ») */
    scene(dt, t, x, z) {
      preparer(); if (!dit1 && !(x < -62.5 && z < -116)) { for (const b of L) b.g.visible = false; return; }
      if (!dit1) { dit1 = true; dit('Des râles… Les mêmes qu’à Lyon, la nuit.', 3.6); sons.coup('grogne-1', 0.7, 4, -0.4, 1.5); sons.coup('grogne-0', 0.6, 8, 0.5, 1.4); }
      for (const [i, b] of L.entries()) {
        if (b.fin) { b.v = 0; b.op = Math.max(0, 1 - (t - b.fin) / 1.1); dessiner(b, dt, x, z); b.g.position.y += (1 - b.op) * 0.5; continue; }
        const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz) || 1, v = d < 1.35 ? 0 : 2.4; b.v = v; b.x += dx / d * v * dt; b.z += dz / d * v * dt;
        for (const o of L) if (o !== b && !o.fin) { const ex = b.x - o.x, ez = b.z - o.z, e = Math.hypot(ex, ez) || 1; if (e < 1.1) { b.x += ex / e * (1.1 - e) * 0.5; b.z += ez / e * (1.1 - e) * 0.5; } }
        dessiner(b, dt, x, z);
        if (bouge() && d < 0.8 + 0.25 * defaits) { b.fin = t; defaits++; sons.coup('douce', 0.45, 0, 0, 0.5 + 0.1 * defaits); if (defaits === 1) dit('Tu lui passes à travers. Il n’a jamais été là.', 3.6); continue; }
        if (d < 1.6 && t > b.mord) { b.mord = t + 1.8 + i * 0.3; morsures++; rouge.style.opacity = 1; setTimeout(() => { rouge.style.opacity = 0; }, 180); sons.coup('grogne-1', 0.8, 0, 0, 1.6); navigator.vibrate?.(30); if (morsures === 1) dit('Il te mord… et tu n’as rien. Regarde ta vie.', 4); else if (morsures % 4 === 0 && !defaits) dit('Et si tu leur marchais dedans ?', 4); }
      }
      if (L.every((b) => b.fin && b.op <= 0)) { for (const b of L) b.g.visible = false; fini(); }
    },
    /** pendant la fuite : ils courent au bord de la brume, là où l'on se retourne */
    poursuite(dt, x, z, R, C) { preparer(); const a = Math.atan2(x - C.x, z - C.z), d = Math.hypot(x - C.x, z - C.z); for (const [i, b] of L.entries()) { const k = a + (i - 1.5) * 4.2 / Math.max(20, R), r = R + 0.8 + (i % 2) * 1.4; b.x = C.x + Math.sin(k) * r; b.z = C.z + Math.cos(k) * r; b.v = 3.4; b.op = P.sol(b.x, b.z) < 0.1 || d - R > 60 ? 0 : 0.85; dessiner(b, dt, x, z); } },
    cacher() { for (const b of L ?? []) b.g.visible = false; },
  };
}
