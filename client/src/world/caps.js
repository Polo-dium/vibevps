// CAPS (30/12/2026, Polo : « qu'on puisse mettre un point au loin pour situer où est Lyon, même quand on n'est pas en face ») :
// ce que la boussole montre en plus des points cardinaux — la destination du guidage (or) et, loin de la ville, Lyon et
// Chamonix. Hors de la vue, le repère reste au bord, du côté où il faut tourner. En vol, la destination est aussi épinglée
// dans le paysage. La destination suit d'une page à l'autre (Lyon → ciel → Chamonix) : emporter / reprendre.
import * as THREE from 'three';
import { lieu, repere, versLyon, versMonde } from '../../../shared/alpes.js';
import { km } from '../ui/carteAlpes.js';

export const LOIN = 9000; // à moins de 9 km, on y est
/** écart (rad, > 0 : à droite) entre le regard et un point ; yaw 0 = nord (−z), positif vers la gauche */
export function ecart(dx, dz, yaw) { const a = Math.atan2(dx, -dz) + yaw; return Math.atan2(Math.sin(a), Math.cos(a)); }
/** repères de la boussole : [{ cle, nom, dx, dz }], la destination d'abord, jamais deux fois le même endroit */
export function choisir(p, but, fixes) {
  const L = []; if (but) L.push({ cle: 'but', nom: but.label, dx: but.x - p.x, dz: but.z - p.z });
  for (const f of fixes) { const dx = f.x - p.x, dz = f.z - p.z; if (Math.hypot(dx, dz) < LOIN || (but && Math.hypot(but.x - f.x, but.z - f.z) < 4000)) continue; L.push({ cle: f.cle, nom: f.nom, dx, dz }); }
  return L;
}

export function createCaps(ctx, { camera, getPlayer }) {
  const monde = ctx.ville ?? 'lyon', R = ['lyon', 'ciel', 'chamonix'].includes(monde) ? repere(monde) : null; // (Monts d'Or, route des Alpes : pas dans ce repère)
  const F = R ? [['lyon', 'Lyon', 45.7578, 4.832], ['chamonix', 'Chamonix', 45.9237, 6.8694]].map(([cle, nom, la, lo]) => { const [x, z] = versMonde(R, ...lieu(la, lo)); return { cle, nom, x, z }; }) : [];
  const epingle = document.createElement('div'); epingle.id = 'cap-epingle'; epingle.innerHTML = '<b></b><small></small><i></i>'; epingle.style.display = 'none'; document.body.append(epingle);
  const [eN, eD] = epingle.children, P = new THREE.Vector3(); let vu = false, tD = 0;
  const C = {
    /** à chaque image : repères { cle, nom, txt, rel } pour ui.setCompass */
    liste() {
      const p = getPlayer(), but = ctx.guide?.active ?? null; if (!p || ctx.inHiFi || ctx.dansCoco) { if (vu) { vu = false; epingle.style.display = 'none'; } return []; }
      const fixes = monde === 'lyon' ? (p.vol ? F : []) : monde === 'chamonix' ? [F[0]] : F, L = choisir(p, but, fixes).map((q) => ({ ...q, rel: ecart(q.dx, q.dz, camera.rotation.y), txt: km(Math.hypot(q.dx, q.dz)) }));
      // l'épingle dans le paysage : en vol, quand la destination est devant
      let on = false; if (but && p.vol) { const y = (ctx.terrainHeight?.(but.x, but.z) ?? 0) + 60; P.set(but.x, y, but.z).project(camera); const x = (P.x * 0.5 + 0.5) * innerWidth, h = (-P.y * 0.5 + 0.5) * innerHeight; on = P.z < 1 && P.z > -1 && x > 20 && x < innerWidth - 20 && h > 60 && h < innerHeight - 30 && Math.hypot(but.x - p.x, but.z - p.z) > 400;
        if (on) { epingle.style.transform = `translate(${x.toFixed(1)}px,${h.toFixed(1)}px) translate(-50%,-100%)`; const t = performance.now(); if (t - tD > 250) { tD = t; eN.textContent = but.label; eD.textContent = L[0].txt; } } }
      if (on !== vu) { vu = on; epingle.style.display = on ? '' : 'none'; }
      return L;
    },
    /** la destination, dans le repère de Lyon, pour la page suivante */
    emporter() { const g = ctx.guide?.active; if (!g || g.suivre || !R) return null; const [x, z] = versLyon(R, g.x, g.z); return { x, z, l: g.label }; },
    reprendre(b) { if (!b || !R || !Number.isFinite(b.x) || !Number.isFinite(b.z) || typeof b.l !== 'string') return; const [x, z] = versMonde(R, b.x, b.z); setTimeout(() => ctx.guide?.go({ x, z, label: b.l.slice(0, 60), phone: true }), 600); },
  };
  return C;
}
