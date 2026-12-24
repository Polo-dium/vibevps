// Stand de tir : ligne de tir dégagée, deux cibles touchées. banc-photos --lieux=bellestand --eval=tools/eval-stand.js
(async () => {
  const g = window.__game, c = g.ctx, S = g.state, W = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
  S.pointerLocked = true; S.overlayOpen = false;
  const s = c.interactables.find((i) => /stand de tir/.test(i.label));
  g.controls.teleport(s.x, 0.3, s.z, 0); await W(300);
  s.action(); out.arme = S.weaponEquipped; 
  const discs = c.shootables.filter((d) => d.geometry?.type === 'CircleGeometry' && Math.abs((d.geometry.parameters.radius ?? 0) - 0.48) < 0.01);
  out.discs = discs.length; const V = g.camera.position.constructor; out.vus = [];
  // obstacles sur la ligne de tir, depuis l'œil au pas de tir
  const e = g.controls.position;
  for (const d of discs) { d.updateWorldMatrix(true, false); const p = d.parent.getWorldPosition(new V()); let mur = null; const D = Math.hypot(p.x - e.x, p.z - e.z);
    for (let t = 0.6; t < D - 0.4 && !mur; t += 0.15) { const x = e.x + (p.x - e.x) * t / D, z = e.z + (p.z - e.z) * t / D, y = e.y + 1.62; for (const b of c.colliders.nearby(x, z, 1)) if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && y > b.minY && y < b.maxY) mur = [t.toFixed(1), b.maxY]; }
    out.vus.push([+D.toFixed(1), mur]); }
  const t0 = performance.now();
  while (performance.now() - t0 < 25000 && S.rangeSession && (S.rangeSession.hits < 2)) {
    const d = discs.find((q) => q.parent.scale.y > 0.9);
    if (d) { const p = d.getWorldPosition(new V()); const dx = p.x - g.camera.position.x, dy = p.y - g.camera.position.y, dz = p.z - g.camera.position.z; g.controls.setLook(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))); await W(60);
      document.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })); await W(250); document.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); }
    await W(150);
  }
  out.session = S.rangeSession && { ...S.rangeSession };
  return JSON.stringify(out);
})()
