// Le Tigre : au sol, en vol, à bord, tirs (banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-tigre.js)
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; window.__photos = {}; const Eu = g.camera.rotation.constructor;
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.92); ok(); }; });
  x.versChamonix.passe = 9; const P = window.__ici ?? [300, 1250, 900]; x.versChamonix.arriver({ p: P, jet: false, hel: true, v: 25, g: 0.6, cap: 0.6 }); await att(300); const v = c.vehicle, T = v.groupe.userData; await T.charger(); out.push(JSON.stringify(T.tigre)); await att(6000);
  await photo('dos'); const touche = (k, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: k, key: k, bubbles: true })); g.state.pointerLocked = true; touche('ArrowUp', true); touche('ArrowRight', true); await att(9000); out.push(`avance ${v.speed.toFixed(0)} m/s, tangage ${v.pitch.toFixed(2)}, roulis ${v.roll.toFixed(2)}`); await photo('avance'); touche('ArrowUp', false); touche('ArrowRight', false); const avant = v.speed; await att(12000); out.push(`lâché : ${avant.toFixed(0)} → ${v.speed.toFixed(0)} m/s, cap ${v.heading.toFixed(2)}`);
  v.dropBomb(); c.setPlaneTrigger(true); await att(900); await photo('tir'); c.setPlaneTrigger(false);
  v.thirdPerson = false; await att(4000); await photo('bord'); v.regard = { yaw: 0, pitch: -0.55 }; await att(2500); await photo('planche'); v.regard = { yaw: 1.2, pitch: -0.1 }; await att(2500); await photo('cote'); v.regard = null; v.thirdPerson = true;
  x.cinema?.basculer(true); await att(800); for (const n of ['orbite', 'nez']) { x.cinema.choisir(n); await att(1500); await photo(n); } x.cinema?.basculer(false);
  const y0 = c.position.y; await att(5000); out.push(`stationnaire : ${(c.position.y - y0).toFixed(2)} m, ${v.speed.toFixed(1)} m/s ; appels ${g.renderer.info.render.calls}`); return out.join('\n');
})()
