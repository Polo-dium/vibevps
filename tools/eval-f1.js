// Les Formule 1 de Bellecour : garées avec leurs pilotes, conduites dehors / dedans, celle d'un autre joueur (banc-ciel.mjs --query= --eval=tools/eval-f1.js)
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; { const p = out.push.bind(out); out.push = (m) => { console.warn('ALPES ' + m + ' — tas ' + Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6)); return p(m); }; } window.__photos = {}; const [A, R] = x.f1s ?? []; if (!A || !R) return `voitures manquantes : ${!!A} ${!!R}`;
  const photo = (nom, avant) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { avant?.(); r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.92); ok(); }; });
  const V = A.place, W = R.place, vise = (X, Y, Z, tx, ty, tz) => () => { const k = g.camera; k.position.set(X, Y, Z); k.lookAt(tx, ty, tz); k.updateMatrixWorld(true); };
  out.push(`azur ${[V.x, V.y, V.z, V.yaw].map((v) => v.toFixed(1))}, rouge ${[W.x, W.y, W.z, W.yaw].map((v) => v.toFixed(1))}`);
  c.teleport(V.x + 5, V.y + 0.1, V.z + 5); for (let i = 0; i < 90 && !(A.rig?.habillee && R.rig?.habillee && x.scene.getObjectByName('f1-rouge-pilote') && x.scene.getObjectByName('f1-azur-pilote')); i++) await att(500);
  await att(5000); out.push(`habillées ${A.rig?.habillee} ${R.rig?.habillee}, pilotes ${!!x.scene.getObjectByName('f1-azur-pilote')} ${!!x.scene.getObjectByName('f1-rouge-pilote')}`);
  const mx = (V.x + W.x) / 2, mz = (V.z + W.z) / 2, s = Math.sin(V.yaw), k = Math.cos(V.yaw);
  await photo('garees', vise(mx - s * 8 + k * 2, V.y + 1.9, mz - k * 8 - s * 2, mx, V.y + 0.6, mz)); out.push(`appels ${g.renderer.info.render.calls}, triangles ${g.renderer.info.render.triangles}`);
  { const P = x.scene.getObjectByName('f1-azur-pilote').position; await photo('pilote', vise(P.x - s * 2.4 - k * 0.6, P.y + 1.5, P.z - k * 2.4 + s * 0.6, P.x, P.y + 1.1, P.z)); }
  g.state.pointerLocked = true; A.prendre(); await att(4000); await photo('prise');
  const touche = (q, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: q, key: q, bubbles: true }));
  touche('KeyW', true); let vm = 0; for (let i = 0; i < 8; i++) { await att(300); vm = Math.max(vm, A.car?.speed ?? 0); } await photo('roule'); { const p = c.position, h = A.car.heading; await photo('cote', vise(p.x - Math.sin(h) * 4 + Math.cos(h) * 3.2, p.y + 1.5, p.z - Math.cos(h) * 4 - Math.sin(h) * 3.2, p.x, p.y + 0.5, p.z)); } touche('KeyW', false); await att(300);
  if (A.car) A.car.thirdPerson = false; touche('KeyD', true); await att(700); await photo('dedans'); touche('KeyD', false); await att(900); await photo('dedans2'); out.push(`vitesse atteinte ${(vm * 3.6).toFixed(0)} km/h`);
  if (A.car) A.car.thirdPerson = true; await att(1500);
  try { const p = c.position, h = A.car.heading, q = [p.x - Math.cos(h) * 3.5 - Math.sin(h) * 2, p.y, p.z + Math.sin(h) * 3.5 - Math.cos(h) * 2]; g.net.inject({ t: 'pjoin', id: 'autre', name: 'Autre', color: 0x8899aa, p: q, ry: 0 }); for (let i = 0; i < 60; i++) { g.net.inject({ t: 'states', s: [['autre', ...q, 0, 0, 1, h, 0, 0, 0, 0, 0, 0, 0, 0, 0, 11, 0xd3141f]] }); await att(100); }
    await photo('autre', vise(q[0] - Math.sin(h) * 5 - Math.cos(h) * 3, q[1] + 1.8, q[2] - Math.cos(h) * 5 + Math.sin(h) * 3, q[0], q[1] + 0.5, q[2])); } catch (e) { out.push('autre : ' + e.message); }
  A.prendre(); await att(1500); out.push(`descendu : ${!A.car}, pilote revenu ${x.scene.getObjectByName('f1-azur-pilote')?.visible}`); await photo('descendu', vise(c.position.x + 5, c.position.y + 2.2, c.position.z + 5, A.place.x, A.place.y + 0.6, A.place.z));
  return out.join('\n');
})()
