// Le Leclerc de Bellecour : garé, puis lancé sur des voitures garées (banc-ciel.mjs --query= --eval=tools/eval-char-ville.js)
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; window.__photos = {}; const L = x.leclercs?.[1]; if (!L) return 'pas de char en ville';
  const photo = (nom, avant) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { avant?.(); r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.92); ok(); }; });
  const V = L.place; out.push(`garé en ${V.x.toFixed(1)}, ${V.z.toFixed(1)}, à ${Math.hypot(V.x - x.arcadeRepere.monde(0, 0)[0], V.z - x.arcadeRepere.monde(0, 0)[1]).toFixed(0)} m de la salle d'arcade`); c.teleport(V.x + 7, V.y + 0.2, V.z + 9); await L.groupe.userData.charger(); await att(6000);
  await photo('gare', () => { const k = g.camera, w = V.cap + 0.7; k.position.set(V.x - Math.sin(w) * 10, V.y + 2.6, V.z - Math.cos(w) * 10); k.rotation.set(-0.12, w + Math.PI, 0, 'YXZ'); k.updateMatrixWorld(true); });
  g.state.pointerLocked = true; L.monter(); await att(1500); await photo('place');
  // une file de voitures garées : on se pose au bout et on passe dessus
  const cars = [...x.colliders].filter((b) => b.car && b.obb && Math.hypot(b.obb[0] - V.x, b.obb[1] - V.z) < 700); const s = cars.map((b) => [cars.filter((o) => Math.hypot(o.obb[0] - b.obb[0], o.obb[1] - b.obb[1]) < 22).length, b]).sort((a, b) => b[0] - a[0])[0]?.[1]; out.push(`${cars.length} voitures garées à portée`);
  if (s) { const [bx, bz, cap] = s.obb, C = L.car; C.heading = cap; c.position.set(bx + Math.sin(cap) * 14, s.minY + 0.1, bz + Math.cos(cap) * 14); L.vue.yaw = cap + 0.35; L.vue.pitch = -0.2; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true })); for (let i = 0; i < 60 && L.epaves.length < 2; i++) await att(250); await att(1500); out.push(`écrasées : ${L.epaves.length}, vitesse ${C.speed.toFixed(1)} m/s`); await photo('ecrase'); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true })); L.vue.yaw = C.heading + Math.PI + 0.3; await att(3000); await photo('derriere'); }
  out.push(`appels ${g.renderer.info.render.calls}, triangles ${g.renderer.info.render.triangles}`); return out.join('\n');
})()
