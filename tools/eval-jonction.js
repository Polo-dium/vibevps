// Qui est dessiné à 22 km de Lyon, regard vers la ville ? (Alpes chargées)
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, out = [], att = (ms) => new Promise((r) => setTimeout(r, ms));
  x.couronne.charger(); for (let i = 0; i < 1200 && x.couronne.etat !== 'pret'; i++) await att(100); x.versChamonix.passe = 9; await x.alpes.charger();
  x.versChamonix.arriver({ p: [22400, 2430, -250], jet: true, v: 250, g: 0.6, cap: 1.57, o: [0, 0, 0, 1] }); const v = c.vehicle, Eu = g.camera.rotation.constructor;
  for (let i = 0; i < 60; i++) { c.position.set(22400, 2430, -250); v.orientation.setFromEuler(new Eu(-0.12, 1.57, 0, 'YXZ')); await att(80); }
  const r = g.renderer, rb = r.renderBufferDirect; const M = new Map(); let n = 0, fin; const ok = new Promise((f) => { fin = f; });
  r.renderBufferDirect = (cam, sc, geo, mat, o, gr) => { const k = `${o.name || (o.userData.lot ? 'lot' : '') || o.parent?.name || '?'} [${o.type} ${mat.name || mat.type}] ${Math.round(o.matrixWorld.elements[12])},${Math.round(o.matrixWorld.elements[14])}`.replace(/\d+/g, (d) => (d.length > 2 ? '#' : d)); M.set(k, (M.get(k) ?? 0) + 1); return rb.call(r, cam, sc, geo, mat, o, gr); };
  const p = g.post, pr = p.render; p.render = (...a) => { pr.apply(p, a); if (++n === 2) { p.render = pr; r.renderBufferDirect = rb; fin(); } }; await ok;
  const L = [...M].sort((a, b) => b[1] - a[1]).slice(0, 40); return L.map(([k, q]) => `${q / 2} · ${k}`).join('\n') + `\nvol ${JSON.stringify({ enVol: x.couronne.enVol, lyon: x.couronne.lyon, vis: x.couronne.lyonVisible, vd: x.viewDistance })}`;
})()
