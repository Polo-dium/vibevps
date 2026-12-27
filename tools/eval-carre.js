// Lyon vu de haut par-dessus les nuages, en Rafale (captures de Polo du 26/12 au soir) : y a-t-il un carré ?
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [];
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; (window.__photos ??= {})[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); ok(); }; });
  c.setFlying?.(true); g.state.flying = true; const dit = globalThis.__near ?? 1.5;
  const poser = async (nom, X, Y, Z, bx, by, bz, near) => { for (let i = 0; i < 25; i++) { c.position.set(X, Y, Z); c.velocity?.set?.(0, 0, 0); const dx = bx - X, dy = by - Y, dz = bz - Z; c.setLook(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))); g.camera.near = near; g.camera.updateProjectionMatrix(); await att(60); } await photo(nom); };
  if (globalThis.__or !== 0 && x.carteContinue) { x.carteContinue.charger(); for (let i = 0; i < 1500 && !['pret', 'echec'].includes(x.carteContinue.etat); i++) await att(100); out.push('Monts d’Or ' + x.carteContinue.etat); }
  await poser('carre-jour', 463, 13813, 21903, 2500, 0, -2000, dit);
  const vus = []; x.scene.traverseVisible((o) => { if (o.isMesh || o.isPoints) { if (/couronne|lyon|region|mer|campagne|horizon|dessous/.test(o.name) && !/bati|sol-|bois|eau/.test(o.name)) vus.push(`${o.name} ro ${o.renderOrder} t ${o.material.transparent} dt ${o.material.depthTest}`); } }); out.push(vus.join('\n'));
  globalThis.__forcePhase = 0.7; await att(1500); await poser('carre-nuit', -7537, 4428, -5135, 0, 0, 0, dit);
  for (const n of globalThis.__cacher ?? ['couronne-dessous']) { const o = x.scene.getObjectByName(n); if (o) { const L = o.layers.mask; o.layers.mask = 0; globalThis.__forcePhase = 0.22; await att(800); await poser(`sans-${n}`, 463, 13813, 21903, 2500, 0, -2000, dit); o.layers.mask = L; } }
  return out.join('\n');
})()
