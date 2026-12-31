// LE CERCLE QUI CHANTE : quatre pierres levées jouent l'air de Zéphyrin (la fleur de Couzon le fredonne), on le leur
// rejoue. Trois tours de 3, 4 puis 5 notes ; une fausse note et le tour recommence. Chaque pierre a sa note, sa
// couleur ET sa rune : on s'y retrouve sans distinguer les couleurs, et sans le son. Règles : shared/foret-quete.js.
import * as THREE from 'three';
import * as P from '../../../../shared/foret-plan.js';
import * as Q from '../../../../shared/foret-quete.js';
import { audio } from '../../audio.js';

const COUL = [0x8dfff0, 0xffc46b, 0xc79bff, 0xff8f9d], NOTE = [2, 2.52, 3, 4]; // (hauteurs de l'air de la fleur)
const RUNES = [(g) => { g.beginPath(); g.arc(64, 64, 30, 0, 7); g.stroke(); }, (g) => { g.beginPath(); g.moveTo(64, 28); g.lineTo(98, 94); g.lineTo(30, 94); g.closePath(); g.stroke(); }, (g) => { for (const y of [40, 64, 88]) { g.beginPath(); g.moveTo(30, y); g.quadraticCurveTo(47, y - 16, 64, y); g.quadraticCurveTo(81, y + 16, 98, y); g.stroke(); } }, (g) => { g.beginPath(); g.moveTo(64, 24); g.lineTo(64, 104); g.moveTo(30, 50); g.lineTo(98, 78); g.moveTo(98, 50); g.lineTo(30, 78); g.stroke(); }];
export function creerChant({ G, O, decor, betes, ctx, dit, sons, etat, joueur, fini }) {
  const C = P.CLAIRIERE, pierres = P.PIERRES.map((p, i) => {
    const y = P.sol(p.x, p.z), g = betes.groupe(G, p.x, y, p.z), cap = Math.atan2(C.x - p.x, C.z - p.z); g.rotation.y = cap;
    betes.piece(g, 0x59616b, 0, 1.25, 0, 0.72, 1.95, 0.5, new THREE.DodecahedronGeometry(1, 0)); betes.piece(g, 0x3f6b4c, 0, 2.86, -0.05, 0.42, 0.22, 0.36);
    const a = document.createElement('canvas'); a.width = a.height = 128; const k = a.getContext('2d'); k.lineWidth = 9; k.lineCap = k.lineJoin = 'round'; k.strokeStyle = '#fff'; k.shadowColor = '#fff'; k.shadowBlur = 14; RUNES[i](k);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(a), color: COUL[i], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(0, 1.6, 0.56); g.add(m);
    const h = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ map: decor.halo, color: COUL[i], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); h.position.set(0, 1.6, 0.7); g.add(h);
    g.traverse((o) => { o.userData.noCull = true; }); return { ...p, i, g, m, h, y, k: 0 };
  });
  let S = { tour: 0, note: 0 }, demo = -1, tD = 0, attente = 1.2, entre = false, dernier = 0; const ici = () => { const j = joueur(); return !j.monte && Math.hypot(j.x - C.x, j.z - C.z) < 11; };
  const sonne = (i, vol = 0.3) => { const p = pierres[i], j = joueur(); p.k = 1; audio.cloche?.(vol, Math.max(-1, Math.min(1, (p.x - j.x) / 8)), NOTE[i], 0); };
  function frapper(i) {
    if (etat() !== Q.E.CHANTER || demo >= 0 || performance.now() - dernier < 260) return; dernier = performance.now(); sonne(i, 0.4); navigator.vibrate?.(18); const r = Q.chanter(S, i); S = { tour: r.tour, note: r.note };
    if (r.fait === 'faux') { dit('Fausse note. Écoute encore.', 2); attente = 1.5; demo = 0; tD = 0; } else if (r.fait === 'tour') { dit(r.tour === 2 ? 'Le dernier tour…' : 'Oui ! La suite…', 1.8); attente = 1.6; demo = 0; tD = 0; } else if (r.fait === 'fini') { Q.AIR.forEach((n, k) => setTimeout(() => sonne(n, 0.35), 500 + k * 210)); dit('Quelque chose s’est ouvert, à l’ouest. Suis les lucioles.', 5); setTimeout(fini, 1700); demo = -2; }
  }
  for (const p of pierres) ctx.interactables.push({ x: p.x + O.x, z: p.z + O.z, r: 2.6, y: p.y + 1.6, label: 'E — Faire sonner la pierre', when: () => etat() === Q.E.CHANTER && demo === -1 && !joueur().monte, action: () => frapper(p.i) });
  return {
    pres: ici, frapper, get demo() { return demo; }, get S() { return S; },
    /** au bâton : la pierre qu'on regarde, à portée */
    frapperDevant(cap) { const j = joueur(); let b = -1, m = 0.72; for (const p of pierres) { const dx = p.x - j.x, dz = p.z - j.z, d = Math.hypot(dx, dz); if (d > 3.4) continue; const c = (-dx * Math.sin(cap) - dz * Math.cos(cap)) / d; if (c > m) { m = c; b = p.i; } } if (b >= 0) frapper(b); },
    maj(dt, t) {
      const j = joueur(), d = Math.hypot(j.x - C.x, j.z - C.z), vu = d < 90, actif = etat() === Q.E.CHANTER;
      for (const p of pierres) { p.g.visible = vu; if (!vu) continue; p.k = Math.max(0, p.k - dt * 1.7); const b = etat() > Q.E.CHANTER ? 0.75 : actif ? 0.42 + 0.12 * Math.sin(t * 1.6 + p.i) : 0.2; p.m.material.opacity = Math.min(1, b + p.k); p.h.material.opacity = p.k * 0.9 + (b - 0.2) * 0.25; p.g.position.y = p.y + 0.05 * p.k * Math.sin(t * 40); }
      if (!actif || demo === -2) return;
      if (!ici()) { entre = false; if (d < 60 && (attente -= dt) < 0) { attente = 7; sonne(Q.AIR[Math.floor(Math.random() * 3)], 0.12 * (1 - d / 70)); } return; }
      if (!entre) { entre = true; S = { tour: S.tour, note: 0 }; demo = 0; tD = 0; attente = 1; dit('Les pierres chantent. Écoute, puis rejoue leur air.', 4); }
      if (demo >= 0) { if ((attente -= dt) > 0) return; if ((tD -= dt) <= 0) { if (demo >= Q.TOURS[S.tour]) { demo = -1; dit(`À toi : ${Q.TOURS[S.tour]} notes`, 2.4); return; } sonne(Q.AIR[demo++]); tD = 0.72; } }
    },
  };
}
