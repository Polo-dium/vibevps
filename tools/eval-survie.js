// Banc de la nuit de survie : banc-photos.mjs --lieux=carnot --heures=nuit --eval=tools/eval-survie.js
(async () => {
  const g = window.__game, c = g.ctx, f = c.updatables.find((u) => String(u).includes('isInvasionNight'));
  const vrai = c.playerPos, me = { x: 0, y: 0, z: 0 }; c.playerPos = () => me;
  const R = c.refuges[0], S = c.survie, Z = c.invasionZombies, res = { refuges: c.refuges.map((r) => r.nom) };
  const jouer = (s, h) => { let m = 0; for (let i = 0; i < s * 30; i++) { const a = performance.now(); f(1 / 30); m = Math.max(m, performance.now() - a); if (h?.(i / 30)) return +(i / 30).toFixed(1); } return null; };
  const etats = () => { const o = {}; for (const z of Z) if (!z.dead) o[z.esprit.etat] = (o[z.esprit.etat] ?? 0) + 1; return o; };
  const dedans = () => Z.filter((z) => !z.dead && R.dedans(z.g.position.x, z.g.position.z)).length;
  const dehors = (d, l = 0) => { me.x = R.x + R.nx * d + R.nz * l; me.z = R.z + R.nz * d - R.nx * l; me.y = Math.max(0, c.terrainHeight(me.x, me.z)); };
  // 1. repéré dehors, puis réfugié sans planche : ils entrent
  dehors(9); globalThis.__invasion = true; globalThis.__invasionT = 80;
  res.repere = jouer(60, () => (etats().chasser ?? 0) >= 2);
  dehors(-6); res.entrentSansPlanche = jouer(60, () => dedans() >= 1); res.finAssaut = null; res.contact = jouer(30, () => Z.some((z) => !z.dead && Math.hypot(z.g.position.x - me.x, z.g.position.z - me.z) < 1.3));
  jouer(20); res.finAssaut = [etats(), dedans()];
  // 2. on recommence, porte barricadée
  globalThis.__invasion = false; f(1 / 30); globalThis.__invasion = true; globalThis.__invasionT = 80;
  dehors(9); jouer(60, () => (etats().chasser ?? 0) >= 2);
  dehors(-6); const it = c.interactables.find((i) => i.id === 'clouer'); let n = 0;
  jouer(4, () => { if (it.when()) it.action(); });
  res.planches = R.n;
  const suivi = []; res.cede = jouer(60, (t) => { if (Math.abs(t % 5) < 0.02) suivi.push([Math.round(t), R.n, dedans(), JSON.stringify(etats())].join(' ')); return R.n === 0; });
  res.suivi = suivi;
  // 3. discret : posé derrière un zombie qui erre
  globalThis.__invasion = false; f(1 / 30); globalThis.__invasion = true; globalThis.__invasionT = 5;
  dehors(14); jouer(3); const zb = Z.find((z) => !z.dead);
  zb.esprit.etat = 'errer'; zb.esprit.pause = 9; zb.esprit.reflexion = 9; zb.esprit.but = null; for (const z of Z) z.esprit.reflexion = 9;
  const y = zb.g.rotation.y; me.x = zb.g.position.x + Math.sin(y) * 1.2; me.z = zb.g.position.z + Math.cos(y) * 1.2; me.y = zb.g.position.y; f(1 / 30);
  const dos = c.interactables.find((i) => i.id === 'dos'); res.dosPropose = dos.when(); const b0 = S.bouteilles; if (dos.when()) dos.action();
  res.dos = { mort: zb.dead > 0, bouteilles: [b0, S.bouteilles], discrets: S.discrets };
  // 4. bouteille droit devant, puis sur une voiture
  const autos = c.colliders.nearby(me.x, me.z, 160).filter((b) => b.car && b.obb);
  const cam = g.camera; const lancerVers = (x, yy, z, d) => { const l = Math.hypot(x - me.x, z - me.z); cam.position.set(x - (x - me.x) / l * d, yy + 1.4, z - (z - me.z) / l * d); cam.lookAt(x, yy + 0.3, z); cam.updateMatrixWorld(true); S.lancer(); };
  if (autos.length) { const [x, z] = autos[0].obb; me.x = x + 9; me.z = z; me.y = autos[0].minY; jouer(12); for (const q of Z) if (!q.dead) { q.esprit.etat = 'errer'; q.esprit.reflexion = 9; } lancerVers(x, autos[0].minY, z, 5); const d0 = Z.filter((q) => !q.dead).map((q) => Math.hypot(q.g.position.x - x, q.g.position.z - z)); jouer(3); res.voiture = { alarme: S.alarme, distances: d0.map(Math.round), etats: etats(), but: Z.filter((q) => !q.dead && q.esprit.but).map((q) => Math.round(Math.hypot(q.esprit.but.x - x, q.esprit.but.z - z))) }; }
  c.playerPos = vrai; globalThis.__invasion = false; f(1 / 30); res.finPlanches = R.n;
  return res;
})()
