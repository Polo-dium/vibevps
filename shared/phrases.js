// Découpe une réplique en morceaux à dire l'un après l'autre : la voix du
// premier part pendant que la suite se fabrique. Le serveur (tts.js) et le
// client (ui/talk.js) découpent pareil. Coupe aux fins de phrase ; un morceau de
// moins de 14 lettres (« Ah ! ») reste collé au suivant, sauf s'il finit la
// réplique : il rejoint alors le précédent.
export function phrases(texte, { min = 14 } = {}) {
  const t = String(texte ?? '').replace(/\s+/g, ' ').trim();
  const out = [];
  let cours = '';
  for (const bout of t.replace(/([.!?…]+(?:\s?[»"”’)])*)\s+/g, '$1\n').split('\n')) {
    cours += `${cours && ' '}${bout}`;
    // « M. Gaspard » : ce point ne finit pas une phrase
    if (/(?:^|\s)(?:M|MM|St|Ste|n)\.$/.test(cours)) continue;
    if (cours.length < min) continue;
    out.push(cours);
    cours = '';
  }
  if (cours) { if (out.length) out[out.length - 1] += ` ${cours}`; else out.push(cours); }
  return out;
}
