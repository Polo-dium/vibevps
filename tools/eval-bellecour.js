// Bellecour en jeu : porte de la salle à pied, grande roue. banc-photos --lieux=bellefacade --eval=tools/eval-bellecour.js
(async () => {
  const g = window.__game, c = g.ctx, W = (ms) => new Promise((r) => setTimeout(r, ms)), R = c.arcadeRepere, out = {};
  g.state.pointerLocked = true; g.state.overlayOpen = false;
  const key = (t, k) => document.dispatchEvent(new KeyboardEvent(t, { code: k, bubbles: true }));
  const loc = () => { const p = g.controls.position, o = R.monde(0, 0), a = R.monde(1, 0), b = R.monde(0, 1); const dx = p.x - o[0], dz = p.z - o[1]; return [dx * (a[0] - o[0]) + dz * (a[1] - o[1]), dx * (b[0] - o[0]) + dz * (b[1] - o[1]), p.y].map((v) => +v.toFixed(2)); };
  const marche = async (x0, z0, x1, z1, n) => {
    const [ax, az] = R.monde(x0, z0), [bx, bz] = R.monde(x1, z1);
    g.controls.teleport(ax, 0.3, az, Math.atan2(-(bx - ax), -(bz - az))); await W(50);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true })); key('keydown', 'KeyW');
    for (let i = 0; i < n; i++) g.controls.update(1 / 30);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true })); key('keyup', 'KeyW');
    return loc();
  };
  const D = R.d / 2;
  try {
    out.porte = {}; for (const x of [-1.5, -0.7, 0, 0.7, 1.5]) out.porte[x] = await marche(x, D + 6, x, 0, 75);
    out.sortie = await marche(0, 2, 0, D + 6, 75);
    out.mur = await marche(8, D + 6, 8, 0, 75);
    out.fond = await marche(6, 0, 6, -20, 75);
  } catch (e) { out.err = String(e.stack ?? e); }
  // roue
  try {
    const r = c.interactables.find((i) => /Monter dans la Grande Roue/.test(i.label)); r.action(); await W(300); g.controls.update(0.03);
    out.roue = [r.label, g.controls.position.y.toFixed(1)]; const y0 = g.controls.position.y; const d0 = Date.now; Date.now = () => d0() + 60000; for (const u of c.updatables) { try { u(0.03); } catch {} } g.controls.update(0.03); out.roueApres60 = +(g.controls.position.y - y0).toFixed(1); Date.now = d0; for (const u of c.updatables) { try { u(0.03); } catch {} }
    r.action(); await W(200); out.roueDescendu = [r.label, +g.controls.position.y.toFixed(2)];
  } catch (e) { out.roueErr = String(e.stack ?? e); }
  // bancs cassables de la place
  out.bancs = c.bancsPlace?.length; out.err2 = c.erreursDecor;
  return JSON.stringify(out);
})()
