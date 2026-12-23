// CE QUE LA VOIX DOIT DIRE quand l'écrit se prononce mal. Le jeu affiche toujours
// le texte d'origine ; seuls les moteurs de voix reçoivent celui-ci (répliques
// enregistrées : *-textes.js ; réponses libres : server/src/tts.js).
// Le « o » de gone est FERMÉ à Lyon : « gône » (retour de Polo, 23/12/2026).
const REGLES = [
  [/(?<![\p{L}])(g)one(s?)(?![\p{L}])/giu, (_, g, s) => `${g}ône${s}`],
  [/(?<![\p{L}])(c)anuts?(?![\p{L}])/giu, (_, c) => `${c}anu`],
];
export const prononcer = (texte) => REGLES.reduce((t, [r, f]) => t.replace(r, f), texte);
