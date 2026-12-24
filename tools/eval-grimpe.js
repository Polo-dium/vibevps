// banc : grimpe les trois voies d'un trait, puis un rappel (banc-photos --query=ville=montsdor --eval=)
(async () => {
  const g = window.__game, { ctx, controls } = g, C = ctx.montsDor.couzon, G = C.grimpe, out = [], ax = ctx.moveAxes, js = ctx.jumpHeld;
  const T = window.__evalAxes = { fwd: 0, strafe: 0 }; ctx.moveAxes = () => T; ctx.jumpHeld = () => false;
  for (const V of G.voies) {
    const c = V.P.cadre(V.S), d = V.P.dExt[V.P.N(V.S)] + 0.75, x = c.x + c.nx * d, z = c.z + c.nz * d;
    controls.teleport(x, ctx.terrainHeight(x, z) + 0.1, z, Math.atan2(c.nx, c.nz)); controls.setLook(Math.atan2(c.nx, c.nz), 0.1);
    G.chercher();
    const r = { voie: V.id, hauteur: +(c.yt - c.yb).toFixed(1), prise: G.prise.r > 0 };
    if (!r.prise) { const p = controls.position; r.pos = [p.x, p.y, p.z].map((v) => +v.toFixed(1)); r.ecart = (p.x - c.x) * c.nx + (p.z - c.z) * c.nz - V.P.recul(V.S, p.y + 1.2); r.yb = c.yb; out.push(r); continue; }
    G.prise.action(); r.chrono = !!G.etat.voie;
    let t = 0, repos = 0, saut = 0, y0 = G.etat.y, S0 = G.etat.S;
    while (G.etat && t < 400) { const e = G.etat; if (e.e < 20) repos = 1; if (e.e > 95) repos = 0; T.fwd = repos ? 0 : 1; const d0 = e.d; G.avancer(0.05); if (G.etat && !G.etat.fin) saut = Math.max(saut, Math.abs(G.etat.d - d0)); t += 0.05; }
    const p = controls.position; r.temps = +t.toFixed(1); r.sautMax = +saut.toFixed(2); r.arrivee = [p.x, p.y, p.z].map((v) => +v.toFixed(1)); r.sol = +(p.y - ctx.terrainHeight(p.x, p.z)).toFixed(2); r.enHaut = p.y > c.yt - 2;
    // on redescend en rappel
    const it = ctx.interactables.find((i) => i.label?.includes(V.nom)); T.fwd = 0; it.action(); t = 0;
    while (G.etat && t < 60) { G.avancer(0.05); t += 0.05; }
    r.rappel = +t.toFixed(1); r.pied = +(controls.position.y - c.yb).toFixed(1);
    out.push(r);
  }
  // la barrière : on ne monte pas la falaise en marchant dedans
  const W = ctx.waterGuard; out.push({ garde: [W(2255, -1712, 214), W(2264, -1712, 214), W(2264, -1712, 243), W(2290, -1700, 214)] });
  g.state.pointerLocked = true; ctx.moveAxes = ax;
  for (const [nom, x, z, yaw] of [['bloc', 2283, -1709, Math.PI / 2], ['falaise', 2283, -1752, Math.PI / 2], ['fissure', 2256.6, -1692, 0.03]]) {
    controls.teleport(x, ctx.terrainHeight(x, z) + 0.1, z, yaw); controls.setLook(yaw, 0);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    let hi = -1e9; const y0 = controls.position.y;
    for (let i = 0; i < 400; i++) { controls.update(1 / 40); hi = Math.max(hi, controls.position.y); }
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    const p = controls.position; out.push({ marche: nom, monte: +(hi - y0).toFixed(1), fin: [p.x, p.y, p.z].map((v) => +v.toFixed(1)) });
  }
  ctx.moveAxes = () => T;
  // une vue en pleine grimpe
  const V = G.voies[0], c = V.P.cadre(V.S); G.entrer(V.P, V.S, c.yb + 12, { voie: V }); T.fwd = 1; for (let i = 0; i < 40; i++) G.avancer(0.05); T.fwd = 0;
  await new Promise((r) => setTimeout(r, 2500));
  ctx.jumpHeld = js;
  return JSON.stringify(out, null, 1);
})()
