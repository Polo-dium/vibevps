// L'AK de Polo en main : hanche, épaule, rechargement figé, or (banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-ak.js)
(async () => {
  const g = window.__game, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; window.__photos = {}; const W = g.weapon;
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); ok(); }; });
  if (!g.state.weaponEquipped) W.toggle(true); g.state.pointerLocked = true; for (let i = 0; i < 80; i++) { await att(250); if (W.holder.children.some((m) => m.userData.fichier)) break; }
  const m = W.holder.children.find((q) => q.userData.fichier); out.push(`fichier ${m?.userData.fichier}, bouche ${m?.userData.muzzle?.toArray().map((v) => v.toFixed(3))}`); await att(1500); await photo('hanche');
  W.setAds(true); await att(3500); await photo('epaule'); W.setAds(false); await att(1500);
  W.setTrigger(true); await att(400); await photo('tir'); W.setTrigger(false); await att(800);
  for (const t of [0.3, 0.6, 0.84, 0.97, 1.05]) { globalThis.__reloadT = t; await att(900); await photo(`r${t}`); } globalThis.__reloadT = null; await att(600);
  W.setKit?.({ camo: { ak: 'or' } }); await att(1500); await photo('or'); W.setKit?.({ camo: {} }); return out.join('\n');
})()
