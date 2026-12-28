// Lyon : tenue des autres joueurs, garde royale vaincue, minute de silence (banc-ciel.mjs --eval=tools/eval-tenues.js)
(async () => {
  const g = window.__game, x = g.ctx, c = g.controls, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [], S = g.state; window.__photos = {}; S.pointerLocked = true;
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); ok(); }; });
  const touche = (code) => { for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { code, bubbles: true })); };
  // trois autres joueurs, trois tenues
  const net = await import('/src/net.js'), roi = x.pois.find((p) => p.id === 'roi'), y = x.terrainHeight(roi.x + 12, roi.z - 14); c.teleport(roi.x + 12, y + 0.1, roi.z - 10, 0); c.setLook(0, -0.08); x.garde?.gens;
  for (let i = 0; i < 3; i++) net.inject({ t: 'pjoin', id: 9001 + i, name: `Gone${i}`, p: [roi.x + 10 + i * 1.6, y, roi.z - 14.5], ry: Math.PI });
  for (let k = 0; k < 90; k++) { net.inject({ t: 'states', s: [0, 1, 2].map((i) => [9001 + i, roi.x + 10 + i * 1.6, y, roi.z - 14.5, Math.PI, 0, ...Array(15).fill(0), i]) }); await att(120); }
  await photo('autres');
  // les quatre gardes
  c.teleport(roi.x + 2, x.terrainHeight(roi.x + 2, roi.z - 14) + 0.1, roi.z - 14, 0); for (let i = 0; i < 40 && !x.garde.gens[0].corps; i++) await att(500); x.garde.alerter(60); await att(6000);
  // (banc lent : on avance l'horloge de la garde à la main)
  for (const G of x.garde.gens) { for (let i = 0; i < 80 && !G.corps?.group.visible; i++) x.garde.update(0.1); for (let i = 0; i < 3; i++) G.corps?.hitMeshes[0].userData.onHit({}); } await att(5000);
  out.push(`gardes ${x.garde.gens.map((G) => G.etat)} ; gagnées ${[...x.tenues.gagnees]} ; ${[...document.querySelectorAll('.toast')].map((t) => t.textContent).join(' | ')}`);
  // la minute de silence
  const P = x.sentinelles.find((s) => s.nom === 'poilu'); if (S.weaponEquipped) touche('Digit1'); c.teleport(P.x + 3, x.terrainHeight(P.x + 3, P.z) + 0.1, P.z, 0); c.setLook(Math.PI / 2, 0);
  await att(4000); let k = 0; for (; k < 900 && !x.tenues.gagnees.has('poilu'); k++) { x.tenues.tic(0.1); if (k === 300) { await photo('ile'); out.push(document.getElementById('minute-silence').textContent); } } out.push(`poilu après ${(k / 10).toFixed(0)} s : ${[...x.tenues.gagnees]}`);
  return out.join('\n');
})()
