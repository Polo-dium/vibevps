(async () => {
  const g = window.__game, W = (ms) => new Promise((r) => setTimeout(r, ms));
  await W(12000);
  const L = g.npcs.list;
  const n = L.find((q) => q.mode === 'walk' && q.human.isAvatar) ?? L[0];
  n.speed = 0.0001; n.turnTimer = 999;
  await W(800);
  const p = n.group.position, d = n.dir;
  const px = p.x + Math.sin(d) * 2.4 + Math.cos(d) * 1.0, pz = p.z + Math.cos(d) * 2.4 - Math.sin(d) * 1.0;
  g.controls.teleport(px, p.y + 0.05, pz, 0);
  g.controls.setLook(Math.atan2(-(p.x - px), -(p.z - pz)), 0.02);
  await W(3000);
  return { n: L.length, av: L.filter((q) => q.human.isAvatar).length, mode: n.mode, vis: n.group.visible, umb: n.umbrella.visible, mains: !!n.group.userData.mains, p: [p.x, p.y, p.z], me: g.controls.position.toArray(), par: n.group.parent?.type };
})()
