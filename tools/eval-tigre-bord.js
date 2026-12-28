// À bord du Tigre : planche, commandes, siège (banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-tigre-bord.js)
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; window.__photos = {};
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.92); ok(); }; });
  x.versChamonix.passe = 9; x.versChamonix.arriver({ p: [300, 1250, 900], jet: false, hel: true, v: 25, g: 0.6, cap: 0.6 }); await att(300); const v = c.vehicle, T = v.groupe.userData; await T.charger();
  v.thirdPerson = false; for (let i = 0; i < 40; i++) { await att(400); if (T.mains()) break; } out.push('mains ' + JSON.stringify(Boolean(T.mains()))); await att(2500);
  for (const [n, yaw, pitch] of [['bord', 0, 0], ['planche', 0, -0.5], ['genoux', 0, -1.0], ['gauche', 0.9, -0.5], ['droite', -0.9, -0.5], ['arriere', 2.6, -0.2]]) { v.regard = { yaw, pitch }; await att(2600); await photo(n); }
  return out.join('\n');
})()
