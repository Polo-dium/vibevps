// Les Alpes vues du Rafale (alpes.js) : le long de la route Lyon → Chamonix, au cockpit et de dos.
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [], R = x.alpes.repere;
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; const i = g.renderer.info.render; out.push(`${nom} ${g.state.benchCalls ?? i.calls} appels ${(i.triangles / 1e6).toFixed(2)} M, prets ${x.alpes.stats().prets}`); (window.__photos ??= {})[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); ok(); }; });
  if (!x.ville) { x.couronne?.charger?.(); for (let i = 0; i < 900 && x.couronne?.etat !== 'pret'; i++) await att(100); }
  x.versChamonix.passe = 9; // (pas de changement de page pendant les photos)
  x.alpes.charger(); for (let i = 0; i < 600 && x.alpes.etat === 'charge'; i++) await att(100); out.push(JSON.stringify(x.alpes.stats()));
  const E = 111320 * Math.cos(45.7578 * Math.PI / 180), M = (lat, lon) => [((lon - 4.832) * E) * R.sx + R.tx, ((45.7578 - lat) * 111132) * R.sz + R.tz];
  // [nom, lat, lon, altitude NGF, vers lat, lon, altitude, de dos ?, phase]
  const VUES = globalThis.__vues ?? [['depart', 45.74, 5.0, 2500, 45.8326, 6.8652, 3000, 1], ['bourget', 45.70, 5.72, 3200, 45.83, 6.86, 2500, 1], ['annecy', 45.80, 6.05, 3000, 45.90, 6.5, 1500, 0], ['montblanc', 45.90, 6.55, 4200, 45.8326, 6.8652, 4000, 1], ['haut', 45.75, 5.4, 13500, 45.83, 6.86, 0, 1], ['jonction', 45.76, 5.12, 2600, 45.7578, 4.95, 0, 1], ['couchant', 45.80, 6.2, 3900, 45.8326, 6.8652, 3600, 1, 0.45], ['nuit', 45.70, 5.72, 3200, 45.8, 6.3, 800, 1, 0.7]];
  const [x0, z0] = M(45.74, 5.0); x.versChamonix.arriver({ p: [x0, 2500, z0], jet: true, v: 250, g: 0.6, cap: -1.5, o: [0, 0, 0, 1] }); await att(500); const v = c.vehicle, Q = v.orientation.constructor, Eu = g.camera.rotation.constructor;
  for (const [nom, la, lo, alt, la2, lo2, alt2, dos, ph] of VUES) {
    if (globalThis.__seul && !globalThis.__seul.includes(nom)) continue; if (ph != null) globalThis.__forcePhase = ph;
    const [X, Z] = M(la, lo), [bx, bz] = M(la2, lo2), Y = alt + R.ty, dx = bx - X, dy = alt2 + R.ty - Y, dz = bz - Z, cap = Math.atan2(-dx, -dz), tang = Math.atan2(dy, Math.hypot(dx, dz)); v.thirdPerson = !!dos;
    for (let i = 0; i < (globalThis.__temps ?? 90); i++) { c.position.set(X, Y, Z); v.speed = 200; v.orientation.setFromEuler(new Eu(tang, cap, 0, 'YXZ')); await att(70); if (i > 40 && x.alpes.stats().enCours === 0 && i > 55) break; }
    await photo(nom);
  }
  out.push(JSON.stringify(x.alpes.stats())); void Q; return out.join('\n');
})()
