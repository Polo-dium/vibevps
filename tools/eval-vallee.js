// À-coups du vol bas dans la vallée de Chamonix : temps de JS des fonctions du monde, image par image, avion à 390 m/s.
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), Eu = g.camera.rotation.constructor; window.__photos = {};
  x.versChamonix.passe = 9; await x.alpes.charger(); x.versChamonix.arriver({ p: [-9000, 1500, 6000], jet: true, v: 390, g: 0.9, cap: -1, o: [0, 0, 0, 1] }); await att(500); const v = c.vehicle, U = x.updatables, D = [], pire = {};
  const f = U.map((u) => u); let X = -9000, Z = 6000, cap = -0.9, T = 0; const faux = 1 / 40;
  g.renderer.setAnimationLoop?.(null); const post = g.post.render; g.post.render = () => {}; // (sans dessin : seul le JS compte)
  for (let i = 0; i < 700; i++) { X += -Math.sin(cap) * 390 * faux; Z += -Math.cos(cap) * 390 * faux; if (Math.hypot(X, Z) > 9500) { cap += Math.PI * 0.8; } const Y = x.terrainHeight(X, Z) + 220; c.position.set(X, Y, Z); c.vitesse?.set?.(-Math.sin(cap) * 390, 0, -Math.cos(cap) * 390); g.camera.position.set(X, Y, Z); v.speed = 390;
    const t0 = performance.now(); f.forEach((u, k) => { const a = performance.now(); try { u(faux); } catch {} const d = performance.now() - a; const P = (pire[k] ??= [0, String(u).slice(0, 70), 0, 0]); P[0] = Math.max(P[0], d); P[2] += d; if (d > 5) P[3]++; }); D.push(performance.now() - t0); f.forEach((u, k) => {}); if (i % 10 === 9) await att(0); }
  g.post.render = post; const E = [...D].sort((a, b) => a - b), q = (p) => E[Math.floor(p * (E.length - 1))].toFixed(1);
  return `${D.length} images : médiane ${q(0.5)} ms, 95 % ${q(0.95)}, 99 % ${q(0.99)}, pire ${q(1)} ; plus de 16 ms : ${D.filter((d) => d > 16).length}\n` + Object.values(pire).sort((a, b) => b[0] - a[0]).slice(0, 6).map((p) => `pire ${p[0].toFixed(0)} ms, somme ${p[2].toFixed(0)}, >5 ms ${p[3]} fois ${p[1].replace(/\s+/g, ' ')}`).join('\n') + `\narbres ${JSON.stringify(x.montagne.arbres)}`;
})()
