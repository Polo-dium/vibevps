// Forêt de Chamonix, de près et à mi-distance (banc-photos --eval=).
(async () => {
  const g = window.__game, ctx = g.ctx, V = (window.__vues = {}), out = {}, pause = (n) => new Promise((ok) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f(); });
  let cliche = null, compte = null; const render = g.post.render; g.post.render = function (...a) { if (!cliche) return; const i = g.renderer.info; i.autoReset = false; i.reset(); const r = render.apply(this, a); V[cliche] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); compte = [i.render.calls, i.render.triangles]; i.autoReset = true; cliche = null; return r; };
  const H = ctx.terrainHeight; for (const [nom, x, z, yaw, h, pi] of [['bois', -1040, -640, 2.2, 0, -0.02], ['lisiere', -640, -300, 0.4, 0, 0.12], ['pente', -900, -900, 3.3, 14, -0.18], ['haut', -1335, -1084, 2.6, 0, -0.05]]) {
    const y = H(x, z) + h; g.controls.setRideFollow(() => ({ x, y, z })); g.controls.teleport(x, y, z, yaw); g.controls.setLook(yaw, pi); await pause(25); cliche = nom; await pause(2); out[nom] = [...(ctx.montagne.arbres ?? []), ...compte];
  }
  g.post.render = render; return out;
})()
