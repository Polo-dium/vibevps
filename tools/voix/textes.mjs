// Écrit les répliques en JSON pour generer.py : node tools/voix/textes.mjs > textes.json
import { TEXTES, VOIX } from '../../shared/coco-textes.js';
console.log(JSON.stringify({ textes: TEXTES, voix: VOIX }));
