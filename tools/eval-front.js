// Terrasses du front de neige (banc-photos --eval=).
(async () => {
  const g = window.__game, ctx = g.ctx, V = (window.__vues = {}), F = ctx.frontDeNeige, pause = (n) => new Promise((ok) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f(); }); if (!F) return { erreurs: ctx.erreursDecor };
  let cliche = null; const render = g.post.render; g.post.render = function (...a) { if (!cliche) return; const r = render.apply(this, a); V[cliche] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); cliche = null; return r; };
  const poser = async (nom, x, y, z, yaw, pi, n = 22) => { g.controls.setRideFollow(() => ({ x, y, z })); g.controls.teleport(x, y, z, yaw); g.controls.setLook(yaw, pi); await pause(n); cliche = nom; await pause(2); };
  for (const [i, q] of F.places.entries()) { if (i > 3) break; const [x, z] = q.W(-9, -10); await poser(`terrasse-${i}`, x, Math.max(ctx.terrainHeight(x, z), q.y + 0.6), z, Math.atan2(-(q.x - x), -(q.z - z)), -0.1); }
  const q = F.places[0], [x, z] = q.W(3.5, 8.5); await poser('face', x, ctx.terrainHeight(x, z), z, q.yaw, -0.05); const [a, b] = q.W(-1.1, 2.6); await poser('assis', a, q.y - 0.7, b, q.yaw + Math.PI, 0.1); const [c, d] = q.W(1.2, -1.2); await poser('comptoir', c, q.y, d, q.yaw - Math.PI / 2 - 0.15, 0);
  g.post.render = render; return { places: F.places.map((p) => [p.nom, Math.round(p.x), Math.round(p.z), Math.round(p.y), +p.note.toFixed(1)]), tri: F.triangles, erreurs: ctx.erreursDecor };
})()
