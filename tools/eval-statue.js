// Cinq balles sur la VRAIE statue de Louis XIV (ses maillages, ses userData.onHit) : la patrouille part-elle ?
(async () => {
  const g = window.__game, x = g.ctx, c = g.controls, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [];
  await x.voyages.aller('bellecour'); await att(800); const roi = x.pois.find((p) => p.id === 'roi'); c.teleport(roi.x + 14, x.terrainHeight(roi.x + 14, roi.z) + 0.1, roi.z, 0); await att(500);
  const V = new c.position.constructor(), B = x.shootables.filter((o) => o.userData.onHit && o.getWorldPosition(V).distanceTo({ x: roi.x, y: 7, z: roi.z }) < 9); out.push(`maillages de la statue : ${B.length}`);
  let toasts = []; const n = x.notify; for (let i = 0; i < 5; i++) { B[0]?.userData.onHit({}); await att(60); }
  await att(300); out.push(`messages : ${[...document.querySelectorAll('.toast')].map((t) => t.textContent).join(' | ')}`);
  await att(2600); out.push(`patrouille : ${JSON.stringify({ genre: x.patrouille.vol?.genre, s: x.patrouille.vol?.s, bang: x.patrouille.vol?.bang })}`);
  for (let i = 0; i < 120 && !x.patrouille.vol?.bang; i++) await att(100); out.push(`bang ${x.patrouille.vol?.bang} à ${x.patrouille.vol?.s?.toFixed(1)} s`); return out.join('\n');
})()
