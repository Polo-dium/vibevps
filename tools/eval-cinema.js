// Caméra cinéma : un cliché par plan, en Rafale (page de Chamonix) puis à pied. __genre = 'avion' | 'pied' | 'auto'
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; window.__photos = {}; const G = window.__genre ?? 'avion';
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); ok(); }; });
  if (G === 'avion') { x.versChamonix.passe = 9; await x.alpes.charger(); x.versChamonix.arriver({ p: [-4000, 3300, 6500], jet: true, v: 220, g: 0.6, cap: -1.2, o: [0, 0, 0, 1] }); await att(6000); }
  x.cinema.basculer(true); await att(1500); const C = x.cinema; out.push(`genre ${C.genre} plan ${C.plan}`);
  for (const n of Object.keys(C.PLANS[G])) { C.choisir(n); await att(n === 'passage' ? 900 : 1500); if (C.plan !== n) out.push(`${n} -> ${C.plan}`); await photo(n); }
  C.basculer(false); await att(300); await photo('fin'); out.push(`dos ${c.vehicle?.thirdPerson}`); return out.join('\n');
})()
