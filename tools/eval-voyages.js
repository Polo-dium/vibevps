(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [];
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; (window.__photos ??= {})[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); ok(); }; });
  g.state.inventory.push('brevet-rc', 'brevet-avion');
  // cône de vapeur
  const S = x.interactables.find((i) => /Rafale/.test(i.label ?? '')); c.setFlying?.(false); c.teleport(S.x - 4, 30.1, S.z - 4, 0); await att(400); S.action(); await att(1500);
  const v = c.vehicle; const E = g.camera.rotation.constructor; c.teleport(6000, 500, 3000); v.heading = 1.2; v.orientation.setFromEuler(new E(0, 1.2, 0, 'YXZ')); v.throttle = 0.92; v.speed = 334;
  const u = c.update; for (let i = 0; i < 40; i++) { v.speed = 334; c.position.set(6000, 500, 3000); await att(50); } await photo('vapeur');
  // chocs : un immeuble de Bellecour arrête l'avion à Mach 1
  c.teleport(-400, 14, -200); v.orientation.setFromEuler(new E(0, 0.2, 0, 'YXZ')); v.throttle = 1; v.speed = 380; let choc = null; for (let i = 0; i < 90 && choc == null; i++) { c.update(1 / 30); if (v.speed < 200) choc = i; } out.push(`rase-mottes à Mach 1 en ville : choc ${choc != null ? `à ${Math.round(choc / 30 * 1000)} ms` : 'AUCUN'}`);
  const t0 = performance.now(); const r = await x.voyages.aller('fort'); await att(4000); const K = x.carteContinue; out.push(`fort ${r} en ${Math.round((performance.now() - t0) / 1000)} s, ${[c.position.x, c.position.y, c.position.z].map(Math.round)}, dedans ${K?.O?.fort?.dedans}, badge ${K?.O?.fort?.badge}, état ${K?.etat}`); await photo('fort');
  const r2 = await x.voyages.aller('bron'); await att(1500); out.push(`retour à Bron ${r2} ${Math.round(c.position.x)},${Math.round(c.position.z)} y ${c.position.y.toFixed(1)}`);
  // à pied, la clôture tient
  c.teleport(9200, 31, 3300); await att(1200); out.push(`poussé hors clôture → ${Math.round(c.position.x)},${Math.round(c.position.z)}`); c.teleport(8357, 30.1, 3409, 1.86); await att(800); const inv = x.interactables.filter((i) => Math.hypot(i.x - 8349, i.z - 3421) < 1).map((i) => i.label); out.push(inv.join());
  const inter = await x.voyages.aller('bellecour'); out.push(`Bellecour ${inter}`); const pois = x.pois.filter((p) => /aeroport|avion-rc|fort|grand-prix-ciel/.test(p.id)).map((p) => `${p.id} ${Math.round(p.x)},${Math.round(p.z)} → ${x.voyages.vers(p.x, p.z)}`); out.push(pois.join(' · '));
  return out.join('\n');
})()
