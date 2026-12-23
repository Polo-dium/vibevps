// ÉMOTIONS DES RÉPLIQUES (essai du 23/12/2026) : le modèle de langue écrit le
// jeu de scène DANS sa réplique — « [malice] Ah mon gone… [rire] Allez, je
// t'en remets une ! » — et le serveur le retire avant le filtre, l'affichage
// et la voix. Aucun appel de plus, une dizaine de jetons. Liste fermée : tout
// autre crochet est effacé, jamais affiché ni prononcé.
export const EMOTIONS = ['neutre', 'joie', 'rire', 'fierte', 'malice', 'surprise', 'tendresse', 'tristesse', 'colere'];

export const REGLE_EMOTIONS = `JEU DE SCÈNE (seule exception à l'interdiction des
didascalies) : commence ta réponse par ton expression entre crochets, choisie dans
cette liste : ${EMOTIONS.map((e) => `[${e}]`).join(' ')}. Si ton humeur change en cours
de réponse, mets un second crochet juste avant la phrase concernée, deux au
maximum. Exemple : [malice] Une salade ? Chez moi ? [rire] Allez, assieds-toi !`;

const cle = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// → { texte, emotions: [[part de la réplique 0..1, nom], …] }
export function lireEmotions(brut) {
  let texte = '';
  const reperes = [];
  let fin = 0;
  for (const m of String(brut ?? '').matchAll(/\[([^\]\n]{0,40})\]?/g)) {
    texte += brut.slice(fin, m.index);
    fin = m.index + m[0].length;
    const nom = cle(m[1]);
    // (un crochet jamais refermé ne mange pas la réplique : seul le mot connu part)
    if (!m[0].endsWith(']')) {
      const connu = EMOTIONS.find((e) => nom.startsWith(e));
      fin = m.index + 1 + (connu ? connu.length : 0);
      if (connu) reperes.push([texte.trimStart().length, connu]);
    } else if (EMOTIONS.includes(nom)) reperes.push([texte.trimStart().length, nom]);
  }
  texte = (texte + String(brut ?? '').slice(fin)).replace(/\s+([,.])/g, '$1').replace(/\s+/g, ' ').trim();
  const emotions = [];
  for (const [n, nom] of reperes.slice(0, 3)) {
    const part = Math.min(1, n / Math.max(1, texte.length));
    if (part < 1 && emotions.at(-1)?.[1] !== nom) emotions.push([+part.toFixed(3), nom]);
  }
  return { texte, emotions };
}

// Expression à l'instant `part` (0..1) d'une réplique
export function emotionA(emotions, part) {
  let nom = 'neutre';
  for (const [debut, e] of emotions ?? []) if (part >= debut - 1e-6) nom = e;
  return nom;
}
