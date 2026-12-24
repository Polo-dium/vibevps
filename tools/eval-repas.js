// Repas chez Dédé dans le vrai jeu : on s'assied, il sert, on demande un rouge.
//   node tools/banc-photos.mjs --lieux=bouchonsalle --tactile --eval=tools/eval-repas.js --ecran
(async () => {
  const g = window.__game, W = (ms) => new Promise((r) => setTimeout(r, ms)), R = g.ctx.repas, res = [];
  if (!R) return 'repas absent';
  const c = g.ctx.interactables.filter((i) => /asseoir à table/.test(i.label ?? ''));
  g.controls.teleport(c[0].x, c[0].y - 0.5, c[0].z, 0); await W(1500);
  res.push(['invite', document.getElementById('prompt')?.textContent.trim()]);
  c[0].action(); await W(800);
  const note = (n) => { const e = R.etat; res.push([n, e.ou, e.reste, +e.niveau.toFixed(2), e.verres, e.porte, e.dede.join(' '), e.dit]); };
  note('assis');
  R.avancer(24); await W(700); note('servi');
  R.rouge(); R.avancer(3); note('demande'); R.avancer(32); await W(900); note('rouge');
  const b = document.getElementById('repas').getBoundingClientRect(); res.push(['barre', b.x | 0, b.y | 0, b.width | 0, b.height | 0, [...document.querySelectorAll('#repas button')].filter((x) => !x.hidden).map((x) => x.textContent)]);
  return res;
})()
