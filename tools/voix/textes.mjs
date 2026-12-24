// Écrit les répliques d'un lot en JSON pour generer.py :
//   node tools/voix/textes.mjs [coco|gone|pnj|passants] [timbre] > textes.json
const lot = process.argv[2] || 'coco', seul = process.argv[3];
const { TEXTES, VOIX } = await import(`../../shared/${lot}-textes.js`);
const garder = (o, f) => (seul ? Object.fromEntries(Object.entries(o).filter(f)) : o);
console.log(JSON.stringify({ textes: garder(TEXTES, ([, t]) => t[0] === seul), voix: garder(VOIX, ([k]) => k === seul) }));
