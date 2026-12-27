// Éjection du Rafale, page de Chamonix (banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-ejection.js) ; __dos : départ vue de dos
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [], Eu = g.camera.rotation.constructor; window.__photos = {};
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); ok(); }; });
  x.versChamonix.passe = 9; await x.alpes.charger(); x.versChamonix.arriver({ p: [-4000, 3300, 6500], jet: true, v: 220, g: 0.6, cap: -1.2, o: [0, 0, 0, 1] }); await att(300); const v = c.vehicle;
  v.thirdPerson = !!window.__dos; if (window.__cine) x.cinema.basculer(true); x.selfBodyLoad?.(); for (let i = 0; i < 25; i++) { v.speed = 200; v.orientation.setFromEuler(new Eu(0.05, -1.2, 0.1, 'YXZ')); await att(120); }
  x.ejectPlane?.(); out.push(`phase ${x.ejection.phase}`); const L = [0.2, 0.5, 0.8, 0.95, 1.12, 1.4, 1.8, 2.3, 3.0, 3.9]; let n = 0;
  for (let i = 0; i < 900 && x.ejection.enCours; i++) { const t = x.ejection.t; if (n < L.length && t >= L[n]) { await photo(`t${L[n]}`); out.push(`t ${t.toFixed(2)} ${x.ejection.phase} y ${c.position.y.toFixed(0)}`); n++; } else await att(8); }
  out.push(`fini : chute ${c.skydiving}, voile ${c.parachuteOpen}, véhicule ${!!c.vehicle}, y ${c.position.y.toFixed(0)}, v ${c.vitesse.y.toFixed(0)}`); await att(400); await photo('chute'); c.openParachute(); await att(900); await photo('voile'); return out.join('\n');
})()
