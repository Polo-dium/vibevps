// Voitures qu'on tape et qu'on fait sauter (banc-ciel.mjs --query=… --eval=tools/eval-heurts.js)
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [], h = x.heurts; out.push = (m) => { console.log('[alpes]', m); return Array.prototype.push.call(out, m); }; window.__photos = {}; if (!h) return 'pas de heurts';
  const photo = (nom, avant) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { avant?.(); r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.92); ok(); }; });
  const vue = (X, Y, Z, d, w, haut) => () => { const k = g.camera; k.position.set(X + Math.sin(w) * d, Y + haut, Z + Math.cos(w) * d); k.rotation.order = 'YXZ'; k.rotation.set(-Math.atan2(haut - 0.8, d), w, 0); k.updateMatrixWorld(true); };
  const A = x.arcadeRepere.monde(0, 0), pres = () => [...x.colliders].filter((b) => b.car && b.prendre && b.obb && !b.epave && Math.hypot(b.obb[0] - c.position.x, b.obb[1] - c.position.z) < 900);
  g.state.pointerLocked = true; c.teleport(A[0] + 25, 60, A[1] + 25); await att(5000);
  // une voiture garée avec de la place derrière et devant
  const libre = (b) => { const [X, Z, w] = b.obb, s = Math.sin(w), k = Math.cos(w); for (let l = -6; l < 12; l += 1.5) for (const o of x.colliders.nearby(X + s * l, Z + k * l, 1)) if (o !== b && !o.casse && !(o.car && l < 0) && o.maxY > b.minY + 0.4 && o.minY < b.minY + 1.5) return false; return true; };
  const cibles = [...x.parkedCars.map((k) => k.box).filter((b) => Math.abs(b.obb[0]) < 1000 && Math.abs(b.obb[1]) < 1000), ...pres()].filter(libre); out.push(`${pres().length} voitures garées autour, ${cibles.length} bien dégagées`);
  const taper = async (nom, V, b, vit, decal = 0.35) => {
    const [X, Z, w] = b.obb, s = Math.sin(w), k = Math.cos(w), y = b.minY, v = V.car; v.heading = w; c.position.set(X + s * 9 + k * decal, y + 0.05, Z + k * 9 - s * decal); v.vx = -s * vit; v.vz = -k * vit; v.speed = vit; v.yawRate = v.steer = 0; v.drifting = false; v.driftCharge = 0;
    let haut = 0, apres = null; for (let i = 0; i < 400; i++) { await new Promise((r) => requestAnimationFrame(r)); if (b.corps) { haut = Math.max(haut, b.corps.y - y); apres ??= Math.hypot(v.vx, v.vz); if (!vu && b.corps.age > 0.45) { vu = true; await photo(`${nom}-vol`, vue(X - s * 7, y, Z - k * 7, 11, w + 1.1, 2.6)); } } else if (apres != null) break; }
    var vu; const [X2, Z2, w2] = b.obb; out.push(`${nom} : ${(vit * 3.6) | 0} km/h → ${((apres ?? NaN) * 3.6) | 0} ; elle a bougé de ${Math.hypot(X2 - X, Z2 - Z).toFixed(1)} m, tourné de ${((w2 - w) * 57.3) | 0}°, sauté de ${haut.toFixed(2)} m ; obstacle remis ${[...x.colliders.nearby(X2, Z2, 1)].includes(b)}`); await photo(`${nom}-fin`, vue(X2, b.minY, Z2, 9, w + 0.8, 2.6)); return b;
  };
  const gt = x.gts?.[0] ?? x.hyper; c.teleport(gt.place.x + 1.5, gt.place.y, gt.place.z); await att(400); gt.prendre(); await att(500); let b1 = null;
  if (cibles.length) { b1 = await taper('gt-30', gt, cibles[0], 8.4); await taper('gt-100', gt, cibles[1] ?? cibles[0], 28); }
  // conduisible après
  gt.prendre(); await att(400); if (b1) { c.teleport(b1.obb[0] + Math.cos(b1.obb[2]) * 1.7, b1.minY + 0.1, b1.obb[1] - Math.sin(b1.obb[2]) * 1.7); await att(1200); const it = x.interactables.find((i) => /Prendre|Conduire/.test(i.label) && Math.hypot(i.x - b1.obb[0], i.z - b1.obb[1]) < 0.5); out.push(`toujours conduisible : ${Boolean(it)}`); if (it) { it.action(); await att(700); out.push(`au volant : ${Boolean(c.vehicle)} (${c.vehicle?.kind})`); it.action(); await att(500); } }
  // Formule 1 sur une voiture du trafic
  const f1 = x.f1s?.[0]; if (f1) { c.teleport(f1.place.x + 1.5, f1.place.y, f1.place.z); await att(500); f1.prendre(); await att(500); let q = null; for (let i = 0; i < 40 && !q; i++) { q = x.trafficMoving.find((a) => a.seg && a.speed > 3); await att(250); }
    if (q) { c.position.set(q.x + Math.sin(q.ry) * 14, q.y, q.z + Math.cos(q.ry) * 14); await att(50); const b = x.traficProche(q, 2)[0]; if (b) { const v0 = q.speed; await taper('f1-trafic', f1, b, 32, 0.2); out.push(`(elle roulait à ${(v0 * 3.6) | 0} km/h ; hors circulation : ${q.corps})`); } } f1.prendre(); await att(400); }
  // obus d'un autre joueur sur une rangée
  const G0 = x.parkedCars.map((k) => k.box).filter((b) => Math.abs(b.obb[0]) < 1000 && Math.abs(b.obb[1]) < 1000), l = (G0.length ? G0 : pres()).map((b) => [G0.filter((o) => Math.hypot(o.obb[0] - b.obb[0], o.obb[1] - b.obb[1]) < 9).length, b]).sort((a, b) => b[0] - a[0])[0]?.[1];
  if (l) { const [X, Z, w] = l.obb, y = l.minY; c.teleport(X + Math.cos(w) * 22, y + 0.2, Z - Math.sin(w) * 22); await att(1500); const V2 = vue(X, y, Z, 15, w + 1.2, 3); await photo('obus-avant', V2);
    x.obusDesAutres([X + Math.cos(w) * 60, y + 2.2, Z - Math.sin(w) * 60], [X + Math.cos(w) * 0.9, y + 0.8, Z - Math.sin(w) * 0.9]); let t0 = 0; for (let i = 0; i < 200 && !h.epaves.length; i++) await new Promise((r) => requestAnimationFrame(r)); out.push(`obus d'un autre : ${h.epaves.length} épave(s)`);
    for (const [n, t] of [['obus-1', 0.12], ['obus-2', 0.5], ['obus-3', 1.1], ['obus-4', 3]]) { while (h.epaves[0] && h.epaves[0].t < t) await new Promise((r) => requestAnimationFrame(r)); await photo(n, V2); }
    while (h.epaves[0] && h.epaves[0].t < 9) await att(100); await photo('obus-5', V2); out.push(`épaves ${h.epaves.length}, posées ${h.epaves.filter((o) => o.b).length}, absentes ${h.absentes.length}, poussées ${h.posees.length}`);
    const e = h.epaves[0]; if (e) { await photo('epave', vue(e.g.position.x, y, e.g.position.z, 6.5, w + 0.9, 2.2)); }
    // retour, loin des regards
    for (let i = 0; i < 70; i++) h.image(1); c.teleport(X + 260, y + 40, Z); await att(1500); for (let i = 0; i < 4; i++) h.image(1); out.push(`après 70 s, au loin : épaves ${h.epaves.length}, absentes ${h.absentes.length}`); }
  out.push(`appels ${g.renderer.info.render.calls}`); return out.join('\n');
})()
