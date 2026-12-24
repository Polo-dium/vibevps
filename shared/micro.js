// CE QUE LE MICRO A ENTENDU (24/12/2026, retour de Polo : « pas mal de mots qui étaient
// pas tout à fait bons ») — PUR, essayé dans tools/test-micro.mjs. La reconnaissance du
// navigateur ne connaît ni Lyon ni le parler lyonnais, et rend ses morceaux en vrac :
//  recoller()  remet les morceaux bout à bout (espaces perdus, doublons d'Android) ;
//  choisir()   prend, parmi les écoutes proposées, celle qui parle de Lyon ;
//  corriger()  remplace un nom mal entendu (« four vierge ») par le vrai, à l'oreille ;
//  finie()     dit si la phrase a l'air terminée (sinon on laisse continuer).
// Ce qui reste douteux part au modèle avec les autres écoutes (consigneMicro, phraseMicro).
const net = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const plat = (s) => net(s).toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** segments (texte dans l'ordre) → une phrase */
export function recoller(segments) {
  const out = [];
  for (const brut of segments) {
    const t = net(brut);
    if (!t) continue;
    const a = plat(t), avant = out.length ? plat(out[out.length - 1]) : null;
    // Android renvoie chaque fois la phrase depuis son début, ou deux fois la même
    if (avant != null && (a === avant || a.startsWith(avant + ' '))) { out[out.length - 1] = t; continue; }
    if (avant != null && avant.startsWith(a + ' ') && a.includes(' ')) continue;
    // chevauchement d'au moins deux mots entre la fin du dernier et le début de celui-ci
    const m = t.split(' '), p = avant?.split(' ') ?? [], q = m.map(plat);
    let k = Math.min(p.length, q.length);
    for (; k >= 2; k--) if (p.slice(-k).join(' ') === q.slice(0, k).join(' ')) break;
    out.push(k >= 2 ? m.slice(k).join(' ') : t);
  }
  return net(out.filter(Boolean).join(' '));
}

// À L'OREILLE : deux écritures du même son donnent la même clé
function son(mot) {
  let s = mot.toLowerCase().replace(/ç/g, 'ss').replace(/œ/g, 'e').replace(/[éèêë]/g, 'E').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zE]/g, '');
  s = s.replace(/(?:ez|er|et)$/, 'E').replace(/[stdxpz]+$/, '').replace(/es?$/, '');
  return s.replace(/eaux?|aux?/g, 'o').replace(/oi/g, 'wa').replace(/ou/g, 'U').replace(/ph/g, 'f').replace(/qu/g, 'k').replace(/gu(?=[eiE])/g, 'G').replace(/gn/g, 'n')
    .replace(/g(?=[eiyE])/g, 'j').replace(/ch/g, 'S').replace(/c(?=[eiyE])/g, 's').replace(/[cq]/g, 'k').replace(/ai|ei/g, 'E').replace(/e(?=([lrtnms])\1)/g, 'E')
    .replace(/[ae][nm](?=[^aeiouyEU]|$)/g, 'A').replace(/o[nm](?=[^aeiouyEU]|$)/g, 'O').replace(/(?:i|u|ai|ei)[nm](?=[^aeiouyEU]|$)/g, 'I')
    .replace(/h/g, '').replace(/y/g, 'i').replace(/z/g, 's').replace(/G/g, 'g').replace(/(.)\1+/g, '$1').replace(/e/g, '');
}
export const cle = (groupe) => groupe.split(/[\s'’-]+/).map(son).join('');
const proche = (a, b) => { // une lettre d'écart au plus
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
};
export const LEXIQUE = ['Bellecour', 'Fourvière', 'Croix-Rousse', 'Vieux Lyon', 'Part-Dieu', 'Perrache', 'Guillotière', 'Confluence', 'Presqu’île', 'parc de la Tête d’Or', 'Gerland', 'Villeurbanne',
  'Guignol', 'Gnafron', 'traboule', 'cervelle de canut', 'tablier de sapeur', 'saint-marcellin', 'andouillette', 'Beaujolais', 'bouquiniste', 'funiculaire', 'Lugdunum', 'Bocuse',
  'Bartholdi', 'Croix-Paquet', 'Grande-Côte', 'Gros Caillou', 'mère Brazier', 'Olympique lyonnais', 'Saint-Étienne', 'Chamonix', 'Mont Blanc', 'Grande Roue', 'Rhône', 'Saône', 'Croix-Barret', 'quenelle', 'canuts', 'mâchon', 'gones', 'fenotte'];
// petits mots trop courts pour l'oreille seule : écritures relevées une à une
const PETITS = [
  [/\b(mon|ma|salut|les|des|un|petits?|vieux|hé|eh) (?:gonnes?|gaunes?|gônes?|gohnes?|gosne)\b/gi, (m, a) => `${a} ${/^(les|des|petits)$/i.test(a) ? 'gones' : 'gone'}`],
  [/\b(les|des|aux|quartier des|révolte des|maison des) (?:canus?|kanus?|canoux|cannus?|canules?)\b/gi, '$1 canuts'],
  [/(?<!\p{L})(?:quénelle|kenelle|quenel|kenel)(s?)(?!\p{L})/giu, 'quenelle$1'],
  [/\bcanelle(s?) de brochet\b/gi, 'quenelle$1 de brochet'],
  [/\b(?:trampoule|tramboule|trabouille|traboul)(s?)\b/gi, 'traboule$1'],
  [/(?<!\p{L})(?:fours? ?(?:vierges?|viers?|vi[eéè]res?|rivi[eéè]res?|hier)|fou vi[eéè]res?|fou vierge)(?!\p{L})/giu, 'Fourvière'],
  [/\b(?:beugnes?|bunies?)\b/gi, 'bugnes'],
];
const cles = LEXIQUE.map((m) => [m, cle(m)]);
/** contexte : noms propres du moment (PNJ, lieux voisins) */
export function corriger(texte, contexte = []) {
  let t = net(texte);
  for (const [r, v] of PETITS) t = t.replace(r, v);
  const K = [...contexte.map((m) => [m, cle(m)]), ...cles].filter(([, k]) => k.length >= 5);
  const mots = t.split(' '), out = [];
  for (let i = 0; i < mots.length;) {
    let pris = 0;
    // l'oreille exacte d'abord, puis à une lettre près (sans avaler un « un » ou un « à »)
    for (const large of [false, true]) for (let n = Math.min(5, mots.length - i); n >= (large ? 2 : 1) && !pris; n--) {
      const groupe = mots.slice(i, i + n), nu0 = groupe.join(' ').replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
      if (!nu0 || /[.!?;:,]/.test(groupe.slice(0, -1).join(' '))) continue;
      // « l'Olympique » : l'article élidé reste ; un mot muet (« es », « est ») au bord n'est jamais avalé
      const el = /^(?:l|d|j|m|t|s|c|qu)['’]/i.exec(nu0)?.[0] ?? '', sans = nu0.slice(el.length);
      if (n > 1 && (!cle(groupe[0].slice(el.length)) || !cle(groupe[n - 1]))) continue;
      let nu = nu0, tete = '', e = large ? null : K.find(([, c]) => c === cle(nu0));
      if (!e) { nu = sans; tete = el; const k = cle(sans); e = K.find(([, c]) => (large ? c.length >= 7 && k.length >= 7 && proche(c, k) : c === k)); }
      if (!e || (large && [mots.slice(i + 1, i + n), mots.slice(i, i + n - 1)].some((g) => { const q = cle(g.join(' ')); return K.some(([, c]) => c === q); }))) continue;
      // déjà bon (ou au pluriel) : on ne touche à rien
      const fin = /[^\p{L}\p{N}]+$/u.exec(groupe[n - 1])?.[0] ?? '';
      out.push(plat(nu) === plat(e[0]) || plat(nu) === plat(e[0]) + 's' ? groupe.join(' ') : tete + e[0] + (/s$/i.test(nu) && /^\p{Ll}/u.test(e[0]) && !/s$/.test(e[0]) ? 's' : '') + fin);
      pris = n;
    }
    if (!pris) { out.push(mots[i]); pris = 1; }
    i += pris;
  }
  return out.join(' ');
}
const lyonnais = (t, contexte) => {
  const p = ` ${plat(t)} `;
  let n = 0;
  for (const m of [...contexte, ...LEXIQUE]) if (p.includes(` ${plat(m)} `) || p.includes(` ${plat(m)}s `)) n++;
  return n;
};
/** écoutes = [{ t, c }] (c = confiance 0..1, 0 = inconnue) → { texte, autres } */
export function choisir(ecoutes, contexte = []) {
  const vus = new Map();
  ecoutes.forEach(({ t, c }, i) => {
    const brut = net(t);
    if (!brut) return;
    const corrige = corriger(brut, contexte);
    // la confiance départage peu : le navigateur classe déjà ; un nom d'ici pèse plus
    const note = (c || 0.8) - i * 0.07 + 0.2 * lyonnais(brut, contexte) + (corrige !== brut ? 0.06 * lyonnais(corrige, contexte) : 0);
    const id = plat(corrige);
    if (!vus.has(id) || vus.get(id).note < note) vus.set(id, { texte: corrige, note });
  });
  const l = [...vus.values()].sort((a, b) => b.note - a.note);
  return { texte: l[0]?.texte ?? '', autres: l.slice(1, 4).map((x) => x.texte) };
}
const SUSPENS = /(?:^|\s|['’])(?:et|ou|mais|donc|car|que|qui|quoi que|si|comme|quand|parce que|est-ce que|c['’]est|de|du|des|d|l|le|la|les|un|une|au|aux|à|en|pour|par|avec|sans|dans|sur|vers|chez|entre|mon|ma|mes|ton|ta|tes|son|sa|ses|je|tu|il|elle|on|j|euh|heu|bah|ben|alors|très|plus|trop)$/i;
/** la phrase a-t-elle l'air finie ? (« je voudrais aller à… » : non) */
export const finie = (texte) => { const t = net(texte).replace(/[.…]+$/, ''); return !!t && !SUSPENS.test(t); };

/** consigne pour le modèle quand la phrase vient d'un micro */
export const consigneMicro = () => `Le joueur te parle AU MICRO : son texte sort d'une reconnaissance vocale, un mot peut être mal entendu (surtout les noms de Lyon et le parler lyonnais). Comprends ce qu'il a voulu dire d'après le sens et réponds à ça, sans jamais relever la faute. Si ça n'a vraiment aucun sens, fais-le répéter en une courte phrase, dans ton personnage.`;
/** la phrase envoyée au modèle, avec les autres écoutes (dans le message du joueur : c'est du texte à lui) */
export const phraseMicro = (texte, autres = []) => (autres.length ? `${texte}\n(le micro a aussi pu entendre : ${autres.map((a) => `« ${a} »`).join(', ')})` : texte);
