// Le sol de Bron sous les pieds : bitume et herbe, à pied (banc-ciel.mjs --eval=tools/eval-bron-sol.js)
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; window.__photos = {}; out.push = (m) => { console.log('[alpes]', m); return Array.prototype.push.call(out, m); };
  const photo = (nom, avant) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { avant?.(); r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.95); ok(); }; });
  const V = x.leclerc.place; await x.voyages.aller('bron'); for (let i = 0; i < 60 && !(x.terrainHeight(V.x, V.z) > 20); i++) await att(500); for (let i = 0; i < 60 && !x.scene.getObjectByName('bron-axes'); i++) await att(500); await att(4000);
  const m = x.scene.getObjectByName('bron-revetement'); out.push(`revêtement : ${m ? m.position.toArray().map((v) => v.toFixed(1)).join(', ') : 'absent'}, sommets jusqu'à ${m?.geometry.boundingSphere.radius.toFixed(0)} m de leur repère`);
  c.teleport(V.x + 9, V.y + 0.2, V.z + 8); await att(3000); const P = c.position; out.push(`pieds à ${(P.y - 30.03).toFixed(3)} m du bitume dessiné (sol du jeu ${x.terrainHeight(P.x, P.z).toFixed(3)})`);
  const bas = (dy, rx, ry = 1) => () => { const k = g.camera; k.rotation.set(rx, ry, 0, 'YXZ'); k.position.y = P.y + dy; k.updateMatrixWorld(true); };
  await photo('bitume', bas(1.62, -0.9)); await photo('bitume-rasant', bas(1.62, -0.25)); await photo('large', bas(14, -0.35, 2.2));
  // l'herbe à côté des pistes
  const J = await (await fetch('/bron/bron.json')).json(), dedans = (p, X, Z) => { let d = false; for (let i = 0, k = p.length - 2; i < p.length; k = i, i += 2) if ((p[i + 1] > Z) !== (p[k + 1] > Z) && X < ((p[k] - p[i]) * (Z - p[i + 1])) / (p[k + 1] - p[i + 1]) + p[i]) d = !d; return d; }, bitume = (X, Z) => J.piste.some(([p, ...t]) => dedans(p, X, Z) && !t.some((q) => dedans(q, X, Z)));
  let H = null; for (let r = 20; r < 500 && !H; r += 10) for (let a = 0; a < 16 && !H; a++) { const X = V.x + Math.cos(a * 0.3927) * r, Z = V.z + Math.sin(a * 0.3927) * r; if ([[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].every(([u, v]) => !bitume(X + u, Z + v))) H = [X, Z]; }
  H ??= [V.x + 60, V.z + 120]; c.teleport(H[0], x.terrainHeight(H[0], H[1]) + 0.2, H[1]); await att(3000); await photo('herbe', bas(1.62, -0.9)); await photo('herbe-loin', bas(1.62, -0.15)); out.push(`appels ${g.renderer.info.render.calls}`); return out.join('\n');
})()
