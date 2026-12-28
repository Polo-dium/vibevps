// À passer à banc-photos (--eval=) : va voir les bêtes de chaque genre et photographie. `window.__genres` ou la liste par défaut.
(async () => {
  const g = window.__game, ctx = g.ctx, A = ctx.animaux ?? [], sortie = {}, V = (window.__vues = {}), pause = (n) => new Promise((ok) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f(); });
  const L = A.find((a) => a.region !== 'ville') ?? A[0]; if (!L) return { erreurs: ctx.erreursDecor, animaux: 0 };
  if (L.region === 'plaine' && !ctx.ville) { const t = performance.now(); await Promise.race([Promise.all([ctx.couronne?.charger?.(), ctx.autoroute?.charger?.()]), new Promise((r) => setTimeout(r, 240000))]); sortie.pays = [ctx.couronne?.etat, ctx.autoroute?.etat, Math.round(performance.now() - t)]; const a = new URLSearchParams(location.search).get('autour')?.split(',').map(Number); if (a) g.controls.teleport(a[0], ctx.terrainHeight(a[0], a[1]), a[1], 0); }
  let cliche = null; const render = g.post.render; let vite = true; g.post.render = function (...a) { if (vite && !cliche) return; const r = render.apply(this, a); if (cliche) { V[cliche] = g.renderer.domElement.toDataURL('image/jpeg', 0.86); cliche = null; } return r; };
  const D = Date.now; let dec = 0; const t0 = performance.now(); Date.now = () => D() + dec + (performance.now() - t0);
  for (const genre of (new URLSearchParams(location.search).get('genres') ?? 'vaches,moutons,cochons,chevreuils,sangliers,biches,renard,chamois,bouquetins').split(',')) {
    const p = g.controls.position, t = L.chercher(genre, p.x, p.z, 16); if (!t) { sortie[genre] = 'aucune'; continue; }
    const H = ctx.terrainHeight, dist = +(new URLSearchParams(location.search).get('dist') ?? 13); let x = t.x, z = t.z + dist, y = H(x, z);
    for (let k = 0; k < 12; k++) { const a = k * 0.52, X = t.x + Math.sin(a) * dist, Z = t.z + Math.cos(a) * dist, Y = H(X, Z); if (Y > y + 0.3 && Y < H(t.x, t.z) + 5) { x = X; z = Z; y = Y; } }
    g.controls.setRideFollow(() => ({ x, y: y + 0.2, z })); g.controls.teleport(x, y, z, 0); const yaw = Math.atan2(-(t.x - x), -(t.z - z)); g.controls.setLook(yaw, Math.atan2(H(t.x, t.z) + 0.6 - y - 1.8, dist));
    ctx.accroupi = () => true; await pause(6); for (let k = 0; k < 200 && !L.pret; k++) await new Promise((r) => setTimeout(r, 100));
    await pause(14); cliche = `${genre}`; await pause(3); const c0 = g.renderer.info.render.triangles;
    ctx.accroupi = () => false; for (const b of L.vues) if (b.d < 70) { b.peur = 4; b.delai = 0; b.sens = null; } await pause(16); cliche = `${genre}-fuite`; await pause(3);
    sortie[genre] = { x: Math.round(t.x), z: Math.round(t.z), n: t.betes.length, vues: L.vues.length, ms: +L.ms.toFixed(2), fait: L.vues.slice(0, 5).map((b) => [b.nom, b.fait, +b.d.toFixed(1), +b.v.toFixed(1)]) };
  }
  g.post.render = render; g.controls.setRideFollow(null); Date.now = D;
  return { sortie, geos: Object.fromEntries([...L.rendu.lots].map(([k, l]) => [k, l.im.map((i) => i?.count)])), erreurs: ctx.erreursDecor };
})()
