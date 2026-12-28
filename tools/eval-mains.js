// Les bras de la première personne dans le vrai jeu, et les tenues (banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-mains.js)
(async () => {
  const g = window.__game, x = g.ctx, c = g.controls, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; window.__photos = {};
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); ok(); }; });
  const touche = (code) => { for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { code, bubbles: true })); };
  const S = g.state ?? (await import('/src/state.js')).state; x.motoneige?.descendre?.();
  c.setLook(c.yaw, -0.1); await att(4000);
  for (const t of ['soldat', 'garde_royal', 'poilu']) {
    x.tenues.gagnees.add(t); x.tenues.porter(t); await att(2500); if (t === 'soldat') out.push(`tenue ${x.tenues.tenue.id}`);
    S.pointerLocked = true; if (!S.weaponEquipped) touche('Digit1'); await att(1500); await photo(`arme_${t}`);
    if (S.weaponEquipped) touche('Digit1'); await att(1200); c.setLook(c.yaw, -1.1); await att(600); await photo(`pieds_${t}`); c.setLook(c.yaw, -0.1);
  }
  x.tenues.porter('soldat'); await att(1500);
  x.glisse.cycleSki(); await att(1800); await photo('batons'); x.glisse.retirer(); await att(500);
  const mo = x.motoneige; if (mo) { mo.monter(0); await att(3000); if (mo.etat?.dos) dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH' })); await att(1200); await photo('guidon'); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH' })); await att(1500); c.setLook(c.yaw, -0.75); await att(900); await photo('guidon2'); mo.descendre(); }
  await att(600); x.flipOff(); await att(700); await photo('doigt'); await att(1800);
  c.setFlying?.(true); S.flying = true; await att(1500); await photo('jetpack'); c.setFlying?.(false); S.flying = false;
  dispatchEvent(new Event('lyon:tenue')); await att(300); out.push(document.querySelector('.pedalo-choix')?.innerText); return out.join('\n');
})()
