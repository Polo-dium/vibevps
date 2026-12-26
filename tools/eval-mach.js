// Vol au Rafale depuis Bron : décollage, plein gaz, bascule de vue en altitude, montée au plafond (tools/banc-bron.mjs --eval=…)
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [];
  const S = x.interactables.find((i) => /Rafale/.test(i.label ?? '')); if (!S) return 'pas de Rafale';
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; (window.__photos ??= {})[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); ok(); }; });
  g.state.inventory.push('brevet-rc', 'brevet-avion'); c.setFlying?.(false); c.teleport(S.x - 4, 30.1, S.z - 4, 0); await att(400); S.action(); await att(2500);
  const v = c.vehicle; if (!v) return 'pas aux commandes'; const jet = [...x.scene.children].find((o) => o.userData?.setInterieur && o.position.distanceTo(c.position) < 3);
  // aligné sur la piste 34 (vers Lyon)
  const [px, pz] = [8890, 3986]; c.teleport(px, 30.1, pz); v.heading = 0.288; v.orientation.setFromEuler(new g.camera.rotation.constructor(0, 0.288, 0, 'YXZ')); v.throttle = 1;
  const t0 = performance.now(); let dit = 0, cab = false, mach1 = null; const sim = (n) => { for (let i = 0; i < n; i++) c.update(1 / 60); };
  // simulé à pas fixe : le rendu logiciel est trop lent pour tenir le temps réel
  let T = 0; const pas = (s) => { sim(Math.round(s * 60)); T += s; };
  pas(1); out.push(`1 s ${Math.round(v.speed * 3.6)} km/h`); pas(2); out.push(`3 s ${Math.round(v.speed * 3.6)} km/h, x ${Math.round(c.position.x)} y ${c.position.y.toFixed(1)}`);
  v.pitchRate = 0; const cabre = (a) => { v.orientation.setFromEuler(new g.camera.rotation.constructor(a, 0.75, 0, 'YXZ')); };
  cabre(0.12); while (T < 30 && !mach1) { pas(0.25); const f = c.flightTelemetry; if (f.mach >= 1) mach1 = T; } out.push(`Mach 1 à ${mach1} s, ${Math.round(v.speed * 3.6)} km/h, alt ${Math.round(c.position.y)}`);
  await att(300); await photo('mach1');
  cabre(0); c.teleport(2000, 930, -500); v.throttle = 1; await att(1200); const vu = () => jet ? `visible ${jet.visible}` : 'introuvable';
  out.push(`930 m, poursuite : ${vu()}`); await photo('poursuite'); c.togglePlaneCamera(); await att(1200); out.push(`930 m, à bord : ${vu()}`); await photo('bord'); c.togglePlaneCamera(); await att(1200); out.push(`retour poursuite : ${vu()}`);
  cabre(0.6); pas(45); out.push(`après 45 s de montée : alt ${Math.round(c.position.y)}, ${Math.round(v.speed * 3.6)} km/h, Mach ${c.flightTelemetry.mach.toFixed(2)}, r ${Math.round(Math.hypot(c.position.x, c.position.z))}`);
  c.teleport(0, 14900, 0); cabre(0.3); pas(8); out.push(`plafond ${Math.round(c.position.y)}`); cabre(-0.1); await att(1500); await photo('plafond'); out.push(vu());
  // bord du pays : ramené
  c.teleport(26000, 3000, 0); v.orientation.setFromEuler(new g.camera.rotation.constructor(0, -1.57, 0, 'YXZ')); const r0 = Math.hypot(c.position.x, c.position.z);
  for (let i = 0; i < 40; i++) { await att(60); } out.push(`bord : cap ${v.heading.toFixed(2)} (départ -1,57), r ${Math.round(r0)} → ${Math.round(Math.hypot(c.position.x, c.position.z))}`);
  // sol à Mach 1 : un immeuble de Lyon arrête l'avion
  const it = await x.voyages.aller('bellecour'); await att(800); out.push(`Bellecour ${it} ${Math.round(c.position.x)},${Math.round(c.position.z)} au volant ${!!c.vehicle}, Rafale ${jet ? [Math.round(jet.position.x), Math.round(jet.position.z)] : '?'}`);
  return out.join('\n');
})()
