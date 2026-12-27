// La ville par carrés vue de Fourvière et du ciel (banc-ciel.mjs, palier Bas à qui l'on donne la portée du palier Élevé).
// node tools/banc-ciel.mjs --eval=tools/eval-carres.js [--query=sanscarres]   → deux séries à comparer
(async () => {
  const g = window.__game, c = g.controls, ctx = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = (window.__photos = {}), dit = [];
  g.quality.preset.viewDistance = 2400; ctx.refairePortee();
  ctx.couronne?.charger?.(); for (let i = 0; i < 100 && ctx.couronne?.etat !== 'pret'; i++) await att(1000);
  await att(9000); dit.push(`ville légère ${ctx.couronne?.etat}`);
  const photo = () => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; ok(g.renderer.domElement.toDataURL('image/jpeg', 0.88)); }; });
  const mem = () => `${g.renderer.info.memory.geometries} géométries, tas ${Math.round(performance.memory.usedJSHeapSize / 1e6)} Mo, vue ${Math.round(ctx.viewDistance)}, ${JSON.stringify(ctx.carres?.stats() ?? null)}`;
  let t;
  const V = { fourviere: [-560, 330, -330, -1.45, -0.12], haut: [0, 1300, 900, 0, -0.5], redescend: [0, 420, 900, 0, -0.3], est: [1500, 330, 300, 1.4, -0.2], sol: [0, null, 60, 0, 0.05] };
  for (const [k, [x, y, z, cap, pente]] of Object.entries(V)) {
    clearInterval(t); const Y = y ?? ctx.terrainHeight(x, z) + 0.2; c.teleport(x, Y, z); c.setLook(cap, pente); if (y) t = setInterval(() => { c.teleport(x, Y, z); c.setLook(cap, pente); }, 4);
    const t0 = performance.now(); await att(1500); out[`${k}-0`] = await photo(); const a0 = ctx.carres?.attente?.() ?? 0;
    for (let i = 0; i < 200 && ctx.carres?.attente?.(); i++) await att(100); const ms = Math.round(performance.now() - t0);
    await att(5000); out[k] = await photo(); dit.push(`${k} : ${a0} en attente après 1,5 s, prêt en ${ms} ms · ${mem()}`);
  }
  clearInterval(t); return dit.join('\n');
})()
