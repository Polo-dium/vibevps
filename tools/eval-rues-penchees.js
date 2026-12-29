// Rues encore penchées en travers (grandsAxes.js) : combien, où, et des vues des pires (`?avant` : mêmes lieux, relevés
// dans window.__lieuxRues). banc-ciel.mjs --eval=tools/eval-rues-penchees.js
(async () => {
  const g = window.__game, x = g.ctx, c = g.controls, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [], { devers } = await import('/src/world/grandsAxes.js'); window.__photos = {};
  const R = (window.__osm ?? x.osmData ?? {}).roads ?? []; x.solY = -1e9; const H = (a, b) => x.terrainHeight(a, b), passe = (a, b) => !!x.waterMask?.isWater(a, b);
  const L = []; for (const r of R) { if (r.w < 5.5 || r.t || r.b || r.ps || r.p.length < 4) continue; const d = devers(r, H, passe); if (d.long > 12 && d.pire > 0.16) L.push({ r, ...d }); }
  L.sort((a, b) => b.pire * b.long - a.pire * a.long); x.solY = undefined;
  const lieu = ({ r }) => { let b = null, bd = 0; x.solY = -1e9; for (let k = 0; k + 3 < r.p.length; k += 2) { const l = Math.hypot(r.p[k + 2] - r.p[k], r.p[k + 3] - r.p[k + 1]), ux = (r.p[k + 2] - r.p[k]) / l, uz = (r.p[k + 3] - r.p[k + 1]) / l; if (l < 1) continue; const mx = (r.p[k] + r.p[k + 2]) / 2, mz = (r.p[k + 1] + r.p[k + 3]) / 2, d = Math.abs(H(mx - uz * 3, mz + ux * 3) - H(mx + uz * 3, mz - ux * 3)) / 6; if (d >= bd) { bd = d; b = [mx, mz, Math.atan2(-ux, -uz)]; } } x.solY = undefined; return b.map((v) => +v.toFixed(2)); };
  out.push(`${L.length} rues penchées sur ${R.filter((r) => r.w >= 5.5).length}, ${Math.round(L.reduce((s, l) => s + l.long, 0))} m ; dont ≥ 7 : ${L.filter((l) => l.r.w >= 7).length}`, `erreurs : ${x.erreursDecor ?? 'aucune'}`, JSON.stringify(x.grandsAxesStats));
  for (const l of L.slice(0, 24)) out.push(`${(l.pire * 100).toFixed(0)} % sur ${Math.round(l.long)} m, classe ${l.r.w}, ${l.r.n ?? 'sans nom'} ${JSON.stringify(lieu(l))}`);
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.88); ok(); }; });
  for (const [i, q] of (window.__lieuxRues ?? L.slice(0, 10).map(lieu)).entries()) { c.teleport(q[0], x.terrainHeight(q[0], q[1]) + 0.3, q[1], 0); c.setLook(q[2], -0.05); await att(window.__attente ?? 5000); await photo(`r${i}`); }
  return out.join('\n');
})()
