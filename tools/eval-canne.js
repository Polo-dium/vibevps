// La canne à pêche tenue par les bras du joueur, soldat puis garde royal (banc-ciel.mjs --palier=bas --eval=tools/eval-canne.js)
(async () => {
  const g = window.__game, x = g.ctx, c = g.controls, S = g.state, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; window.__photos = {}; S.pointerLocked = true;
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); ok(); }; });
  const W = (await import('/src/world/city.js')).WATER_Y; let n = 0;
  for (const s of x.rive.segs) {
    const l = Math.hypot(s.nx, s.nz) || 1, nx = s.nx / l, nz = s.nz / l, X = s.ax + s.dx / 2, Z = s.az + s.dz / 2;
    for (const k of [1, -1]) { const q = [X + nx * 1.6 * k, Z + nz * 1.6 * k], h = x.terrainHeight(...q); if (h < W + 0.8 || h > W + 8 || x.interactables.some((i) => !i.basse && Math.hypot(i.x - q[0], i.z - q[1]) < 5)) continue;
      if (Math.hypot(q[0], q[1]) > 1500 || n++ > 12) continue;
      c.teleport(q[0], h + 0.05, q[1], 0); c.setLook(Math.atan2(nx * k, nz * k), -0.3); let it = null; for (let i = 0; i < 12 && !it; i++) { await att(400); it = x.interactables.find((o) => /Pêcher/.test(o.label ?? '') && o.x < 1e8); }
      const p = x.playerPos(); out.push(`${q.map(Math.round)} h ${(h - W).toFixed(1)} pieds ${(p.y - W).toFixed(1)} arme ${S.weaponEquipped} panneau ${S.overlayOpen} vol ${S.flying} engin ${S.engin?.eq} → ${it?.label}`);
      if (it) { it.action(); await att(2500); await photo('canne'); x.tenues.gagnees.add('garde_royal'); x.tenues.porter('garde_royal'); await att(3500); await photo('canne2'); return out.join('\n'); }
    } }
  return out.join('\n');
})()
