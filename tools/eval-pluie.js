// Pluie et neige de près : Bellecour (banc-ciel.mjs --query=x=1 --meteo=orage|neige --eval=tools/eval-pluie.js). __ou = [[nom, x, z, cap, tangage]…]
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; window.__photos = {};
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.92); ok(); }; });
  if (window.__nuit != null) globalThis.__forcePhase = window.__nuit;
  for (const [nom, X, Z, cap, tan] of window.__ou ?? [['place', 0, 0, 0.4, -0.12], ['sol', 0, 0, 0.4, -0.75], ['rue', -285, -120, 0.2, -0.1], ['quai', -205, 60, 1.5, -0.35]]) { c.teleport(X, x.terrainHeight(X, Z) + 0.1, Z, cap); x.setLook?.(cap, tan); await att(2600); x.setLook?.(cap, tan); await att(500); await photo(nom); }
  const m = x.scene.getObjectByName('precipitations'), i = x.scene.getObjectByName('impacts-pluie'); out.push(`voile ${m.visible} ${m.geometry.instanceCount}, impacts ${i.visible} ${i.geometry.instanceCount}`); return out.join('\n');
})()
