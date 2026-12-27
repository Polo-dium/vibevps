// Postures à Chamonix, vues du dehors et à bord : skis (glisse, vitesse, saut), planche, parapente, motoneige (traces), et un faux joueur en parapente.
//   node tools/banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-postures.js --palier=moyen [--url=http://127.0.0.1:5173]
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [], cam = g.camera, M = x.glisse.etat;
  const photo = (nom, vue) => new Promise((ok) => {
    const p = g.post, r = p.render;
    p.render = (...a) => {
      const pos = cam.position.clone(), q = cam.quaternion.clone(), cache = [];
      if (vue) { const [dx, dy, dz, ty] = vue, y = M.mode ? M.yaw : c.yaw, O = window.__cible ?? [M.x, M.y, M.z]; for (const k of cam.children) if (k.visible) { k.visible = false; cache.push(k); }
        const s = Math.sin(y), co = Math.cos(y); cam.position.set(O[0] + dx * co + dz * s, O[1] + dy, O[2] - dx * s + dz * co); cam.lookAt(O[0], O[1] + ty, O[2]); cam.updateMatrixWorld(true); }
      x.scene.traverse((o) => { if (o.isSkinnedMesh) { let k = o; while (k) { if (k.name !== undefined && k.visible === false && k.parent?.userData?.posture) k.visible = true; k = k.parent; } } });
      r.apply(p, a); p.render = r; (window.__photos ??= {})[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.88);
      if (vue) { cam.position.copy(pos); cam.quaternion.copy(q); cam.updateMatrixWorld(true); for (const k of cache) k.visible = true; } ok();
    };
  });
  const touche = (code, on = true) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }));
  let axe = { fwd: 0, strafe: 0 }; const axes0 = x.moveAxes; x.moveAxes = () => axe; x.selfBodyLoad?.(); g.state.weaponEquipped = false; g.state.pointerLocked = true;
  // grande pente de neige
  let S = null; for (let i = 0; i < 4000 && !S; i++) { const a = i * 2.4, r = 40 * Math.sqrt(i), X = 3000 + r * Math.cos(a), Z = 4000 + r * Math.sin(a), h = x.terrainHeight(X, Z), k = x.terrainHeight(X + 60, Z); if (h > 2200 && h - k > 18 && h - k < 26 && (x.montagne.landAt?.(X, Z)?.rock ?? 0) < 0.2) S = [X, Z]; }
  c.position.set(S[0], x.terrainHeight(S[0], S[1]) + 0.1, S[1]); c.yaw = -Math.PI / 2; await att(6000);
  const cote = [2.6, 1.2, -0.6, 0.75], trois = [1.9, 1.5, -2.3, 0.8];
  const aller = async (nom, v, a = { fwd: 0, strafe: 0 }) => { axe = a; M.x = S[0]; M.z = S[1]; M.yaw = -Math.PI / 2; M.vx = v; M.vz = 0; M.air = false; M.crash = 0; for (let i = 0; i < 14; i++) { await att(60); const q = Math.hypot(M.vx, M.vz) || 1; M.vx *= v / q; M.vz *= v / q; } await photo(nom + '-cote', cote); await photo(nom + '-devant', trois); };
  if (!globalThis.__court) {
  touche('KeyK'); await att(900); out.push('mode ' + M.mode);
  await aller('ski-doux', 6); await photo('ski-oeil'); x.setLook(-Math.PI / 2, -0.95); await att(200); await photo('ski-pieds'); x.setLook(-Math.PI / 2, 0);
  await aller('ski-vite', 28); await photo('ski-vite-oeil');
  touche('KeyK'); await att(500); out.push('mode ' + M.mode); await aller('planche', 14); touche('KeyK'); await att(500); out.push('mode ' + M.mode);
  }
  // parapente
  axe = { fwd: 0, strafe: 0 }; x.glisse.ouvrirVoile({ x: S[0], y: x.terrainHeight(S[0], S[1]) + 160, z: S[1], yaw: -Math.PI / 2 }); x.setLook(-Math.PI / 2, 0); await att(2000);
  await photo('para-oeil'); x.setLook(M.yaw, -0.95); await att(200); await photo('para-pieds'); x.setLook(M.yaw, 1); await att(200); await photo('para-voile'); x.setLook(M.yaw, 0); await att(200); await photo('para-cote', [3.4, 1.4, -0.8, 1.1]); await photo('para-devant', [1.6, 1.5, -2.8, 1.1]); await photo('para-loin', [9, 3, -9, 4]);
  axe = { fwd: -1, strafe: 1 }; await att(1500); await photo('para-virage-oeil'); await photo('para-virage', [1.2, 1.4, 3.6, 1.3]); axe = { fwd: 0, strafe: 0 };
  // un autre joueur en parapente, juste à côté (positions décalées du monde : net.inject passe après)
  { const id = 'z1', inj = (await import('/src/net.js').catch(() => null))?.inject; out.push('inject ' + !!inj);
    if (inj) { inj({ t: 'pjoin', id, name: 'Zoé', p: [M.x + 6, M.y, M.z], ry: 0, bot: 1 }); const it = setInterval(() => { const o = Math.cos(M.yaw) , q = -Math.sin(M.yaw); inj({ t: 'states', s: [[id, M.x - Math.sin(M.yaw) * 5 + o * 1.5, M.y, M.z - Math.cos(M.yaw) * 5 + q * 1.5, M.yaw + 0.9, 0, 0, M.yaw + 0.9, 0, 0, 0, 0, 0, 0, 0, 0, 514, 0, 0]] }); window.__inj = id; }, 66); await att(9000); await photo('para-autre'); clearInterval(it); } }
  touche('KeyY'); await att(600); out.push('mode ' + M.mode + ' armsHold ' + x.armsHold + ' pose ' + x.selfPose);
  // motoneige en altitude : traces sous les patins
  { const sp = x.motoneige.spots, H = (s) => x.terrainHeight(s.x, s.z); let b = 0; sp.forEach((s, i) => { const p = Math.hypot(H({ x: s.x + 20, z: s.z }) - H(s), H({ x: s.x, z: s.z + 20 }) - H(s)); if (H(s) > 2400 && p < 5) b = i; }); x.motoneige.monter(b); }
  await att(2500); const E = x.motoneige.etat; axe = { fwd: 1, strafe: 0 }; await att(4000); axe = { fwd: 0.4, strafe: 0.7 }; await att(1800);
  const cible = () => { c.yaw; window.__cible = [E.x, x.terrainHeight(E.x, E.z), E.z]; M.mode = null; }, vueM = async (n, dx, dy, dz) => { cible(); const s = Math.sin(E.yaw), o = Math.cos(E.yaw), sy = Math.sin(c.yaw), co = Math.cos(c.yaw), wx = dx * o + dz * s, wz = -dx * s + dz * o; await photo(n, [wx * co - wz * sy, dy, wx * sy + wz * co, 0.2]); };
  await vueM('moto-traces', 3.2, 2.4, 1.5); await vueM('moto-dessus', 0.3, 7, 0.6); await vueM('moto-devant', 2, 1.6, -3.4);
  x.motoneige.descendre();
  // un seul soleil, vu de haut
  globalThis.__forcePhase = 0.09; c.position.set(0, 4600, 0); x.glisse.ouvrirVoile({ x: 0, y: 4600, z: 0, yaw: 0 }); await att(2500); { const s = x.env.sunDir; x.setLook(Math.atan2(-s.x, -s.z), Math.asin(s.y)); await att(300); out.push('soleil y ' + s.y.toFixed(2)); await photo('soleil'); }
  globalThis.__forcePhase = 0.75; await att(2500); x.setLook(2.2, 0.7); await att(300); await photo('nuit');
  x.moveAxes = axes0; return out.join('\n');
})()
