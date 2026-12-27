// Vol au ras des toits de Lyon : boîte noire et profil des animations (banc-ciel, monde Lyon ; `--query=x=1`)
(async () => { const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)); window.__photos = {}; await att(3000);
  const U = x.updatables, S = new Map(), V = globalThis.__V ?? 67, dt = 1 / 40, post = g.post.render; let X = -871, Z = 659, cap = -0.55;
  const v = { plane: true, helico: false, jet: true, speed: V, heading: cap, thirdPerson: true, position: null }; void v;
  // la vraie boucle tourne toute seule : on ne mesure que les fonctions du monde, position imposée, sans dessin
  const D = []; g.post.render = () => {};
  const route = [[-871, 659], [-560, 250], [-430, -120], [-330, -600], [-200, -1100], [250, -900], [500, -200], [420, 600], [60, 1300], [-500, 1500]]; let k = 1;
  for (let i = 0; i < 1400; i++) { const [tx, tz] = route[k % route.length], dx = tx - X, dz = tz - Z, d = Math.hypot(dx, dz); if (d < 60) k++; X += (dx / d) * V * dt; Z += (dz / d) * V * dt; const Y = Math.max(28, (x.terrainHeight(X, Z) ?? 0) + 26);
    c.position.set(X, Y, Z); c.vitesse?.set?.((dx / d) * V, 0, (dz / d) * V); g.camera.position.set(X, Y + 3, Z); g.camera.lookAt(X + (dx / d) * 50, Y, Z + (dz / d) * 50); g.camera.updateMatrixWorld();
    const t0 = performance.now(); for (const u of U) { const a = performance.now(); try { u(dt); } catch {} const e = performance.now() - a, q = S.get(u) ?? S.set(u, [0, 0, 0]).get(u); q[0] += e; q[1] = Math.max(q[1], e); if (e > 5) q[2]++; } D.push(performance.now() - t0); if (i % 8 === 7) await att(0); }
  g.post.render = post; const E = [...D].sort((a, b) => a - b), q = (p) => E[Math.floor(p * (E.length - 1))].toFixed(1);
  return `${V} m/s : médiane ${q(0.5)} ms, 95 % ${q(0.95)}, 99 % ${q(0.99)}, pire ${q(1)}\n` + [...S].sort((a, b) => b[1][0] - a[1][0]).slice(0, 16).map(([u, s]) => `moy ${(s[0] / D.length).toFixed(2)} pire ${s[1].toFixed(0)} >5ms ${s[2]} #${U.indexOf(u)} ${u.nomBoite} ${String(u).replace(/\s+/g, ' ').slice(0, 90)}`).join('\n'); })()
