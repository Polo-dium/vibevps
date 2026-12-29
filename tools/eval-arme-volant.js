// L'arme reste-t-elle rangée au volant ? (banc-ciel.mjs --eval=tools/eval-arme-volant.js) : on monte l'arme en main, on la rappelle
// par tous les chemins (touche 1, roue, molette, arme donnée), on descend.
(async () => {
  const g = window.__game, c = g.controls, S = g.state, W = g.weapon, att = (n = 4) => new Promise((r) => { const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); }), out = [];
  const H = g.ctx.hyper; if (!H) return 'pas d’hypersportive ici'; c.teleport(H.place.x + 2.5, H.place.y + 0.1, H.place.z, 0); await att(20);
  W.toggle(true); await att(); out.push(`à pied, arme en main : ${S.weaponEquipped}`);
  H.prendre(); await att(); out.push(`monté (${S.driving}) : ${S.weaponEquipped}`);
  const touche = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
  touche('Digit1'); await att(); const a = S.weaponEquipped; touche('Digit2'); await att(); const b = S.weaponEquipped; W.wheelSwitch(1); await att(); const d = S.weaponEquipped; W.give('ak'); await att(); out.push(`touche 1 : ${a}, touche 2 : ${b}, molette : ${d}, arme donnée : ${S.weaponEquipped}, dessinée : ${W.holder.visible}`);
  H.prendre(); await att(); out.push(`descendu (${S.driving}) : ${S.weaponEquipped}, dessinée : ${W.holder.visible}`);
  return out.join('\n');
})()
