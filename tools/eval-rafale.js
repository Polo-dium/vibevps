// Le Rafale dans le vrai jeu : au parking, décollage, puis au-dessus de la Presqu'île, de dehors et à bord.
//   node tools/banc-photos.mjs --lieux=aeroport --eval=tools/eval-rafale.js  → parking, piste, vol, virage, bord, bordville .jpg
(async () => {
  const g = window.__game, W = (ms) => new Promise((r) => setTimeout(r, ms)), res = [], vues = (window.__vues = {});
  const photo = async (nom) => { const P = g.post, f = P.render; let d = null; P.render = function (...a) { const q = f.apply(this, a); d ??= g.renderer.domElement.toDataURL('image/jpeg', 0.85); return q; }; for (let i = 0; i < 60 && !d; i++) await W(100); P.render = f; vues[nom] = d ?? 'data:,'; };
  const it = g.ctx.interactables.find((i) => /Rafale/.test(i.label ?? '')), sol = (x, z) => g.ctx.terrainHeight(x, z);
  let jet = null; g.ctx.scene.traverse((o) => { if (o.userData.setInterieur && o.userData.animer) jet ??= o; });
  g.ctx.hasInventoryItem = () => true;
  const px = it.x - 13, pz = it.z - 11; g.controls.teleport(px, sol(px, pz) + 0.1, pz, 0); g.controls.setLook(Math.atan2(px - it.x, pz - it.z), 0.02);
  await W(10000); await photo('parking');
  res.push(['invite', it.label, jet.userData.rafale]);
  it.action(); await W(600);
  const v = g.controls.vehicle; if (!v) return ['pas monté', res];
  const pos = g.controls.position, E = v.orientation.clone(), Eul = g.ctx.camera.rotation.constructor;
  const mettre = (x, y, z, cap, t, r, V, gaz = 1) => { pos.set(x, y, z); v.speed = V; v.throttle = gaz; v.orientation.copy(E.setFromEuler(new Eul(t, cap, r, 'YXZ'))); };
  const vol = async (nom, dehors, ...a) => { v.thirdPerson = dehors; for (let i = 0; i < 40; i++) { mettre(...a); await W(60); } await photo(nom); res.push([nom, JSON.stringify(jet.userData.rafale), v.speed | 0]); };
  mettre(pos.x, pos.y, pos.z, v.heading, 0, 0, 0, 0.6); await W(2500); await photo('piste'); res.push(['roule', v.speed | 0, pos.y]);
  await vol('vol', true, 300, 420, 200, 1.2, 0.05, 0, 180);
  await vol('virage', true, -100, 300, 900, 0.3, 0.1, 0.9, 200);
  await vol('bord', false, 300, 420, 200, 1.2, -0.06, 0, 180);
  await vol('bordville', false, 500, 330, 700, 0.7, -0.12, -0.5, 190);
  await jet.userData.chargerBord();
  for (const [nom, x, y] of [['mains', 0, 330], ['siege', -1050, -40]]) { await vol('bord', false, 300, 420, 200, 1.2, -0.06, 0.25, 180); g.controls.addLook(x, y); await vol(nom, false, 300, 420, 200, 1.2, -0.06, 0.25, 180); g.controls.addLook(-x, -y); }
  await vol('bordbas', false, 0, 60, 900, 0, -0.02, 0, 60, 0.3);
  // un autre joueur aux commandes (faux joueur), vu de l'avion : train rentré, flammes
  v.thirdPerson = false; const n = g.net;
  n.inject({ t: 'pjoin', id: 9001, name: 'Pilote', p: [0, 300, 0], ry: 0 });
  for (let i = 0; i < 60; i++) { mettre(300, 420, 200, 1.2, 0, 0, 180); n.inject({ t: 'states', s: [[9001, 300 - Math.sin(1.35) * 34, 421, 200 - Math.cos(1.35) * 34 - i * 0.001, 1.2, 100, 2, 1.2 + 0.5, 0, 0.1, 0.5, 1]] }); await W(60); }
  await photo('autre'); res.push(['radar', g.ctx.autresAvions().length]);
  // reposer : l'avion se gare là où on l'arrête, on en descend à côté
  mettre(px + 13, sol(px + 13, pz + 40) + 0.02, pz + 40, 0, 0, 0, 0, 0); await W(700); it.action(); await W(1200);
  res.push(['garé', !!g.controls.vehicle, JSON.stringify(jet.userData.rafale), [jet.position, pos].map((q) => q.toArray().map((k) => +k.toFixed(1)))]);
  g.controls.setLook(-2.2, 0.12); await W(1500); await photo('gare');
  return res;
})()
