// Nuages en volume et raccord des Alpes, dans la page de Chamonix (banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-nuages.js)
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [], Eu = g.camera.rotation.constructor; window.__photos = {};
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; const i = g.renderer.info.render; out.push(`${nom} ${i.calls} appels ${(i.triangles / 1e6).toFixed(2)} M, nuages ${x.nuages?.visible}, ${JSON.stringify(x.alpes.stats())}`); window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); ok(); }; });
  x.versChamonix.passe = 9; await x.alpes.charger(); x.versChamonix.arriver({ p: [-22000, 4200, 3000], jet: true, v: 250, g: 0.6, cap: -1.5, o: [0, 0, 0, 1] }); await att(300); const v = c.vehicle;
  // [x, y, z, cap, tangage, roulis, de dos]
  const V = { cabine: [-366, 2000, 772, 0.75, 0.5, 0, 0], sous: [-2368, 1160, 2726, 0.75, -0.06, 0.25, 0], dessus: [-21257, 3300, -15397, -2.0, -0.12, 0, 1], haut: [-9000, 6500, 9000, -0.6, -0.5, 0, 1], raccord: [-719, 4815, 12119, 0.2, -0.9, 1.25, 0], raccordhaut: [-719, 5600, 15500, 0.1, -0.6, 0, 1], raccordtot: [-719, 9000, 13500, 0.1, -1.2, 0, 1], bord: [5077, 1700, -13512, 0.3, -0.05, 0.1, 0] };
  for (const [nom, [X, Y, Z, cap, tang, roul, dos]] of Object.entries(V)) { if (window.__vues && !window.__vues.includes(nom)) continue; v.thirdPerson = !!dos; for (let i = 0; i < (window.__att ?? 30) || (i < 150 && !x.nuages?.visible); i++) { c.position.set(X, Math.max(Y, x.terrainHeight(X, Z) + 120), Z); v.speed = 200; v.orientation.setFromEuler(new Eu(tang, cap, roul, 'YXZ')); await att(100); } await photo(nom); out.push(`  sol ${x.terrainHeight(X, Z).toFixed(0)}`); }
  return out.join('\n');
})()
