// Écrit les répliques d'un lot en JSON pour generer.py : node tools/voix/textes.mjs [coco|gone|pnj] > textes.json
const lot = process.argv[2] || 'coco';
const { TEXTES, VOIX } = await import(`../../shared/${lot}-textes.js`);
console.log(JSON.stringify({ textes: TEXTES, voix: VOIX }));
