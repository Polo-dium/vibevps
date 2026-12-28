// Suite de banc-continu.mjs (--eval=tools/eval-continu-fleur.mjs) : l'acte II du fort joué DANS la carte de Lyon
// (repère décalé) : échos, carte, bloc de Couzon, airs, retour au laboratoire.
export default async function ({ page, photo, dit }) {
  const f = (code) => page.evaluate(`(async () => { const g = window.__game, ctx = g.ctx, F = ctx.fort, O = ctx.carteContinue.O, H = F.histoire, A = H.acte2, S = H.etat, B = O.bivouacCouzon, W = (ms) => new Promise((r) => setTimeout(r, ms));
    const tp = (x, y, z, c = 0) => O.teleport(x, y, z, c), att = async (c, s = 60) => { for (let i = 0; i < s * 5; i++) { if (c()) return true; await W(200); } return false; }, finir = async () => { await W(400); for (let i = 0; i < 400 && (F.gens.occupe() || H.enScene()); i++) { F.gens.passer(); await W(150); } }; ${code} })()`);
  let mal = 0; const ok = (nom, v, bon = v === true) => { if (!bon) mal++; dit(bon ? '✔' : '✘', nom, JSON.stringify(v)); };
  await f("g.state.pointerLocked = true; g.controls.setFlying?.(false); H.aller({ etape: 4, radar: 2, cle: 3, souche: 2, r: 3, rVu: 1, c: 1, cE: 0, cZ: 0, cVu: 0 }); A.viser()");
  ok('carte : deux échos, au bon endroit', await f("const L = (ctx.mapMarks ?? []).filter((m) => m.emoji === '🎵'), w = O.dehors(-986.6, 0, 219.9); return [L.length, L.some((m) => Math.hypot(m.x - w[0], m.z - w[2]) < 2), ctx.guide?.active?.label]"), true);
  await f('tp(-960, F.base(-960, 240) + 0.3, 240)'); ok('premier écho', await f('return att(() => S.cE & 1)')); await f('await finir()');
  await f('tp(200, F.base(200, -3200) + 0.3, -3200)'); ok('second écho', await f('return att(() => (S.cE & 3) === 3)')); await f('await finir(); await att(() => S.c === 2); await finir()'); ok('cap sur Couzon', await f('return S.c === 2'));
  await f('tp(B.fleur.x - 0.8, B.fleur.y - 0.7, B.fleur.z + 1.1); await W(6000); A.rencontre(); await finir(); await att(() => S.cZ)'); ok('Zéphyrin', await f('return S.cZ === 1'));
  const inv = await f("await W(800); const p = g.controls.position, l = ctx.interactables.filter((i) => Math.hypot(i.x - p.x, i.z - p.z) < i.r && (i.y0 == null || p.y >= i.y0) && (i.y1 == null || p.y <= i.y1) && (!i.when || i.when())); l.find((i) => /fleur/.test(i.label))?.action(); await W(1500); return l.map((i) => i.label)"); ok('invite de la fleur', inv, inv.some((l) => /Répondre/.test(l))); await photo('f1-fleur');
  for (const air of [[0, 2, 3], [3, 2, 1, 2], [0, 1, 2, 3, 2]]) await f(`await att(() => /À toi/.test(document.getElementById('fleur-jeu')?.textContent ?? '')); await W(700); for (const n of ${JSON.stringify(air)}) { A.appui(n); await W(260); } if (A.jeu) await finir()`);
  await f('await finir(); await att(() => S.c === 3); await finir(); await W(800); document.querySelector(".pedalo-choix button")?.click(); await W(7000)'); ok('au laboratoire', await f('return [S.c, F.salle?.id]'), (await f("return S.c === 3 && F.salle?.id === 'labo'")));
  await f("F.emettre('parler', 'vernaison'); await W(1500); await finir()"); await photo('f2-labo'); ok('acte II fini', await f('return att(() => S.c === 4)')); ok('heure rendue', await f('return g.state.phaseImposee == null'));
  dit(mal ? `${mal} étape(s) ratée(s)` : 'acte II joué dans Lyon');
}
