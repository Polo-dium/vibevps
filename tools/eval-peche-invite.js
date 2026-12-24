// Invite de pêche : absente en marchant le long du quai, discrète une fois arrêté.
//   node tools/banc-photos.mjs --lieux=bouquins --tactile --eval=tools/eval-peche-invite.js --ecran
(async () => {
  const g = window.__game, W = (ms) => new Promise((r) => setTimeout(r, ms)), P = () => { const e = document.getElementById('prompt'), s = getComputedStyle(e); return { t: s.display !== 'none' && +s.opacity > 0.05 ? e.textContent.trim() : null, discret: e.classList.contains('discret'), px: [e.offsetWidth, e.offsetHeight] }; };
  // premier point de quai sec à moins de 3 m du muret, sans rien d'autre autour
  const rive = g.ctx.rive, b = g.ctx.pois.find((o) => /bouquin/i.test(o.id + o.nom)) ?? { x: 0, z: 0 }; let ici = null;
  for (const s of rive.segs.slice().sort((A, B) => Math.hypot(A.ax - b.x, A.az - b.z) - Math.hypot(B.ax - b.x, B.az - b.z))) { const x = s.ax + s.dx / 2, z = s.az + s.dz / 2, l = Math.hypot(s.nx, s.nz) || 1, q = [x + (s.nx / l) * 1.6, z + (s.nz / l) * 1.6]; if (g.ctx.terrainHeight(...q) > -1 && !g.ctx.interactables.some((i) => !i.basse && Math.hypot(i.x - q[0], i.z - q[1]) < 7)) { ici = { q, n: [s.nx / l, s.nz / l] }; break; } }
  if (!ici) return 'pas de place';
  const y = g.ctx.terrainHeight(...ici.q), cap = Math.atan2(ici.n[0], ici.n[1]);
  const res = { ici, y, marche: [], arret: [] };
  for (let i = 0; i < 6; i++) { g.controls.teleport(ici.q[0] + ici.n[1] * i * 0.4, y + 0.05, ici.q[1] - ici.n[0] * i * 0.4, 0); g.controls.setLook(cap, -0.35); await W(250); res.marche.push(P().t); }
  await W(4000);
  for (let i = 0; i < 3; i++) { await W(500); res.arret.push(P()); }
  return res;
})()
