// GPS en avion (sa croix au doigt), puis les deux passages de la patrouille (tools/banc-bron.mjs --tactile --ecran --eval=…)
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [];
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; (window.__photos ??= {})[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); ok(); }; });
  await x.voyages.aller('bellecour'); await att(1500);
  for (const [nom, genre, s, de, vers] of [['fond-loin', 'repondre', 6.2, [40, 60], null], ['fond-dessus', 'repondre', 7.75, [40, 60], null], ['fond-apres', 'repondre', 8.6, [40, 60], null], ['ronde', 'ronde', 40, [0, 0], null], ['ronde2', 'ronde', 58, [0, 0], null]]) {
    c.setFlying?.(false); c.teleport(de[0], x.terrainHeight(de[0], de[1]) + 0.1, de[1]); c.setLook(Math.PI, 0.2); await att(300);
    x.patrouille.finir(); x.patrouille[genre](); const V = x.patrouille.vol; await att(1500);
    const A = x.patrouille.avions; for (let i = 0; i < 12; i++) { V.s = s; await att(80); const p = A[0].position, q = c.position, dx = p.x - q.x, dy = p.y - q.y - 1.6, dz = p.z - q.z; c.setLook(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))); }
    V.s = s; await photo(nom); const p = A[0].position; out.push(`${nom} : avion ${[p.x, p.y, p.z].map(Math.round)} visible ${A.map((a) => a.visible)} à ${Math.round(p.distanceTo(c.position))} m, bang ${V.bang}`);
  }
  x.patrouille.finir();
  await x.voyages.aller('bron'); await att(800); const S = x.interactables.find((i) => /Rafale/.test(i.label ?? '')); g.state.inventory.push('brevet-rc', 'brevet-avion'); c.teleport(S.x - 4, 30.1, S.z - 4, 0); await att(400); S.action(); await att(1500);
  x.guide.go({ x: 0, z: 0, label: 'Pont Alphonse Juin', phone: true }); c.teleport(1500, 2700, 900); c.vehicle.throttle = 1; c.vehicle.speed = 400; await att(2500);
  const h = document.querySelector('#guide-hud'), b = h.querySelector('button').getBoundingClientRect(), dessus = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
  out.push(`GPS : ${h.className} ${JSON.stringify(h.getBoundingClientRect().toJSON())} croix atteinte ${h.contains(dessus)} (${dessus?.id || dessus?.tagName})`);
  return out.join('\n');
})()
