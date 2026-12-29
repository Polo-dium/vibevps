// CE QU'ON DEMANDE À UN VENDEUR (28/12/2026, demande de Polo : « si ça peut analyser "vous avez des armes" ou "je peux
// utiliser mes cristaux", ça oriente directement »). PUR, sans modèle de langue : des mots, en français et en anglais,
// dits au micro, tapés ou choisis au bouton (tools/test-demandes.mjs). Rien de reconnu → null, et la causette continue.
//   vers : l'endroit que le vendeur montre (`O.lieux[vers]`, boutiquesMeubles.js) ; dire : sa réplique enregistrée
//   (boutiques-textes.js) ; bouton : [français, anglais], absent = seulement à la voix.
const VOIR = String.raw`(?:montre[zr]?|voir|regarder?|vend(?:ez|s|re)?|avez|as|auriez|cherche|acheter|achete|prendre|choisir|veux|voudrais|besoin|ou (?:sont|est|je)|show|see|look|sell|have|got|buy|want|need|where)`;
const PIERRES = String.raw`(?:cristal|cristaux|quartz|fluorites?|gwindels?|pierres?|gemmes?|crystals?|gems?|stones?)`;
const ADIEU = String.raw`^(?:(?:bon|ok|allez|alors|merci|bien|eh|well|okay|thanks?|thank you)[ ,]*)*(?:au revoir|a (?:la prochaine|bientot|plus|tout a l heure)|adieu|ciao|salut (?:et merci|merci)|bonne (?:journee|soiree|nuit)|je (?:m en vais|file|y vais|dois y aller)|(?:good ?)?bye(?: bye)?|see you.*|i (?:have to|must|gotta) go)(?:[ ,]*(?:et )?(?:merci|monsieur|madame|bonne (?:journee|soiree)|thanks?|thank you|beaucoup))*$`;
const adieu = { id: 'adieu', mots: [ADIEU], dire: 'adieu' };
const voir = (choses) => [`${VOIR}\\b.*\\b(?:${choses})\\b`, `^(?:(?:les?|des|vos|un|une|la|the|your|some|a) )*(?:${choses})$`];

export const DEMANDES = {
  couteaux: [ // (l'ordre compte : la première qui répond)
    { id: 'cristaux', mots: [`\\b${PIERRES}\\b`, String.raw`\b(?:serti\w*|incrust\w*|inlay|engrave)\b`], dire: 'sertir', vers: 'comptoir', bouton: ['💎 Faire sertir un cristal', '💎 Have a crystal set'] },
    { id: 'voir', mots: voir('armes?|couteaux?|lames?|dagues?|epees?|karambits?|papillons?|weapons?|knives|knife|blades?|swords?|daggers?'), dire: 'voir', vers: 'mur', bouton: ['🔪 Voir les lames', '🔪 See the blades'] },
    adieu,
  ],
  mode: [
    { id: 'voir', mots: [...voir('vetements?|habits?|fringues?|tenues?|vestes?|robes?|pantalons?|chemises?|clothes|outfits?|jackets?|dress(?:es)?|shirts?'), String.raw`\b(?:essayer|essayage|cabine|try (?:on|something)|fitting room)\b`], dire: 'voir', vers: 'estrade', bouton: ['👗 Essayer des vêtements', '👗 Try clothes on'] },
    adieu,
  ],
  wagdo: [
    { id: 'voir', mots: [...voir('menus?|burgers?|hamburgers?|frites?|nuggets?|glaces?|milkshakes?|boissons?|cocas?|fries|drinks?|meals?|food'), String.raw`\b(?:commander|commande|manger|faim|soif|order|hungry|thirsty|eat)\b`], dire: 'voir', vers: 'borne', bouton: ['🍔 Commander', '🍔 Order'] },
    adieu,
  ],
  musique: [
    { id: 'piano', mots: [String.raw`\bpianos?\b`], dire: 'piano', vers: 'piano', bouton: ['🎹 Essayer le piano', '🎹 Try the piano'] },
    { id: 'voir', mots: [...voir('guitares?|instruments?|guitars?'), String.raw`\b(?:jouer|gratter|play)\b.*\b(?:guitares?|guitars?|musique|music)\b`], dire: 'voir', vers: 'guitare', bouton: ['🎸 Prendre une guitare', '🎸 Take a guitar'] },
    adieu,
  ],
  armes: [ // chargeur, silencieux… avant « armes » : c'est le comptoir
    { id: 'modifier', mots: [String.raw`\b(?:chargeurs?|silencieux|optiques?|viseurs?|point rouge|accessoires?|poignees?|automatiques?|full auto|modif\w*|amelior\w*|magazines?|silencers?|red dot|sights?|grips?|upgrade|attachments?)\b`], dire: 'modifier', vers: 'comptoir', bouton: ['🔧 Améliorer une arme', '🔧 Upgrade a weapon'] },
    { id: 'voir', mots: voir('armes?|fusils?|pistolets?|flingues?|mitraillettes?|carabines?|prix|weapons?|guns?|rifles?|pistols?|prices?'), dire: 'voir', vers: 'mur', bouton: ['🔫 Voir les armes', '🔫 See the guns'] },
    adieu,
  ],
};
export const aplatir = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const faits = new Map();
/** la demande reconnue dans `texte` pour cette boutique, ou null */
export function demande(boutique, texte) {
  const t = aplatir(texte); if (!t || t.length > 160) return null;
  for (const d of DEMANDES[boutique] ?? []) for (const m of d.mots) { let r = faits.get(m); if (!r) faits.set(m, r = new RegExp(m)); if (r.test(t)) return d; }
  return null;
}
