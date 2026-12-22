// Banc des sens des zombies : `banc-photos.mjs --lieux=stjean --heures=nuit
// --eval=tools/eval-zombies.js`. Fait tourner l'invasion seule, à pas fixe.
(async () => {
  const g = window.__game, c = g.ctx;
  const f = c.updatables.find((u) => String(u).includes('isInvasionNight'));
  const send = g.net?.send; if (g.net) g.net.send = () => {};
  const p0 = c.playerPos();
  const me = { x: -383, y: 0, z: -376 }; me.y = Math.max(0, c.terrainHeight(me.x, me.z)); // rue Saint-Jean
  const vraiPos = c.playerPos;
  c.playerPos = () => me;
  globalThis.__invasion = true; globalThis.__invasionT = 160;
  const Z = c.invasionZombies;
  const res = { depart: { ...me } };
  const compte = () => { const o = { errer: 0, chercher: 0, chasser: 0 }; for (const z of Z) if (!z.dead) o[z.esprit.etat]++; return o; };
  const jouer = (s, chaque) => { const t = []; for (let i = 0; i < s * 30; i++) { const a = performance.now(); f(1 / 30); t.push(performance.now() - a); chaque?.(i / 30); } t.sort((x, y) => x - y); return { med: +t[t.length >> 1].toFixed(2), p99: +t[Math.floor(t.length * 0.99)].toFixed(2), max: +t[t.length - 1].toFixed(1) }; };
  const dmin = () => Math.min(...Z.filter((z) => !z.dead).map((z) => Math.hypot(z.g.position.x - me.x, z.g.position.z - me.z)));
  // 1. debout, immobile
  let repere = null, contact = null; const suivi = [];
  res.debout = jouer(60, (t) => {
    if (repere === null && compte().chasser) repere = +t.toFixed(1);
    if (contact === null && dmin() < 1.4) contact = +t.toFixed(1);
    if (Math.abs(t % 10) < 0.02) suivi.push({ t: Math.round(t), ...compte(), dmin: +dmin().toFixed(1) });
  });
  Object.assign(res.debout, { repere, contact, suivi });
  // 2. disparition : téléporté à ~45 m par une rue, hors de vue
  const avant = { ...me };
  let but = null;
  const vue = (x, z) => c.invasionVue(me.x, me.y + 1.55, me.z, x, Math.max(0, c.terrainHeight(x, z)) + 1.55, z);
  for (let a = 0; a < 90 && !but; a++) { const R = 38 + (a % 9) * 3, x = me.x + Math.cos(a) * R, z = me.z + Math.sin(a) * R; if (!c.colliders.nearby(x, z, 2).length && !vue(x, z)) but = [x, z]; }
  if (but) { me.x = but[0]; me.z = but[1]; me.y = Math.max(0, c.terrainHeight(me.x, me.z)); }
  const fuite = []; let proches = 0;
  res.fuite = jouer(25, (t) => { if (Math.abs(t % 3) < 0.02) { fuite.push({ t: Math.round(t), ...compte(), dmin: +dmin().toFixed(1) }); proches = Math.max(proches, Z.filter((z) => Math.hypot(z.g.position.x - avant.x, z.g.position.z - avant.z) < 12).length); } });
  Object.assign(res.fuite, { fuite, autourAncienne: proches, but });
  // 3. un tir
  const av = compte(); c.bruit(me.x, me.z, 55); res.tir = { avant: av, apres: compte() };
  res.rejoint = jouer(20); res.rejoint.fin = { ...compte(), dmin: +dmin().toFixed(1) };
  // 4. caché derrière une voiture garée : debout on est vu, accroupi non
  const car = [...c.colliders.nearby(me.x, me.z, 150)].filter((b) => b.car && b.obb && b.maxY - b.minY < 1.6);
  const cache = { voitures: 0, deboutVu: 0, accroupiVu: 0 };
  for (const b of car.slice(0, 60)) {
    const [x, z, yaw] = b.obb, nx = Math.cos(yaw), nz = -Math.sin(yaw), y = b.minY, A = [x + nx * 9, z + nz * 9], B = [x - nx * 1.6, z - nz * 1.6];
    cache.voitures++;
    if (c.invasionVue(A[0], y + 1.55, A[1], B[0], y + 1.55, B[1])) { cache.deboutVu++; if (c.invasionVue(A[0], y + 1.55, A[1], B[0], y + 0.95, B[1])) cache.accroupiVu++; }
  }
  res.cache = cache;
  // corps dans un mur ?
  res.dansUnMur = Z.filter((z) => c.colliders.nearby(z.g.position.x, z.g.position.z, 0.1).some((b) => b.seg && Math.hypot(b.seg[0] - z.g.position.x, b.seg[1] - z.g.position.z) < 0.1)).length;
  res.banniere = document.body.innerText.match(/🧟 Vague[^\n]*/)?.[0];
  c.playerPos = vraiPos; if (g.net) g.net.send = send;
  return res;
})()
