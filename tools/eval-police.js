// L'hélicoptère de police : posé portes ouvertes, en vol vu de près, à bord (banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-police.js)
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; window.__photos = {}; let cam = null; const T = await import('/node_modules/three/build/three.module.js').catch(() => null);
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { const k = g.camera ?? x.camera, P = k.position.clone(), Q = k.quaternion.clone(); if (cam) { cam(k); k.updateMatrixWorld(true); } r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.92); k.position.copy(P); k.quaternion.copy(Q); ok(); }; });
  x.versChamonix.passe = 9; x.versChamonix.arriver({ p: [300, 1250, 900], jet: false, hel: true, pol: true, v: 0, g: 0.6, cap: 0.6 }); await att(300); const v = c.vehicle, H = v.groupe, U = H.userData; await U.charger();
  for (let i = 0; i < 40 && !U.police.pilote; i++) await att(500); out.push(JSON.stringify(U.police)); await att(3000);
  const autour = (px, py, pz, lx, ly, lz) => { cam = (k) => { H.updateMatrixWorld(true); const a = H.localToWorld(k.position.clone().set(px, py, pz)), b = H.localToWorld(k.position.clone().set(lx, ly, lz)); k.position.copy(a); k.lookAt(b); }; };
  for (const [n, ...p] of [['droite', 9, 3, -2, 0, 2, -0.5], ['pilote', 2.6, 2.8, -5.6, 0.4, 2.1, -2.6]]) { autour(...p); await photo(n); }
  cam = null; v.thirdPerson = false; for (let i = 0; i < 40; i++) { await att(400); if (U.mains()) break; } await att(2500);
  for (const [n, yaw, pitch] of [['bord', 0, 0], ['planche', 0.25, -0.45], ['bas', 0.5, -0.9], ['cote', -1.2, -0.1], ['gauche', 1.2, -0.15], ['dessus', 0.3, 0.6], ['fond', 2.7, -0.2]]) { v.regard = { yaw, pitch }; await att(2400); await photo(n); }
  return out.join('\n');
})()
