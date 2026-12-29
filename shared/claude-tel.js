// CLAUDE DANS LE TÉLÉPHONE (29/12/2026, demande de Polo : « mettre Claude aussi dans le téléphone, vu qu'on a Haiku ; on
// lui parle comme à un PNJ »). PUR, commun au client et au serveur (tools/test-claude-tel.mjs).
//   ordre(texte)     : ce qu'on lui demande de FAIRE, reconnu sans modèle de langue ; le geste part tout de suite
//   lireGeste(texte) : ce que le modèle PROPOSE en fin de réponse, {{gps:Nom exact}} ou {{banque}} → un bouton, jamais un
//                      geste fait dans le dos du joueur
import { aplatir } from './boutiques-demandes.js';
import { lieuCite } from './aide-jeu.js';

const FAIRE = String.raw`(?:ouvre[sz]?|ouvrir|montre[sz]?|affiche[rsz]?|lance[rsz]?|mets?|va sur|open|show|launch|start)`;
const NON = /\b(?:(?:ne|n) .*\bpas|surtout pas|do ?n t|do not)\b/;
// geste → [mots reconnus, bouton français, bouton anglais, ce que le modèle en sait]
export const GESTES = {
  arret: { mots: String.raw`\b(?:arrete[rsz]?|stop\w*|coupe[rsz]?|enleve[rsz]?|annule[rsz]?|cancel|turn off)\b.*\b(?:gps|guid\w*|itineraire|navigation|trajet|route)\b`, bouton: ['🧭 Couper le GPS', '🧭 Stop the GPS'], aide: 'couper le guidage GPS en cours' },
  crew: { mots: String.raw`\b(?:appel(?:le|er|les|ez)|telephone[rsz]?|joindre|sonne|call|ring|phone)\b.*\b(?:crew|equipe|quartier|potes?|copains?|copines?|amis?|gang|tout le monde|team|friends?|everyone)\b`, bouton: ['📞 Appeler mon crew', '📞 Call my crew'], aide: 'appeler les membres de son quartier qui sont en ligne' },
  banque: { mots: String.raw`\b${FAIRE}\b.*\b(?:banque|compte en banque|porte ?monnaie|portefeuille|bank|wallet)\b|\b(?:lance[rsz]?|commence[rsz]?|faire|prendre|start|do)\b.*\b(?:patrouilles?|patrols?)\b`, bouton: ['💶 Ouvrir la banque', '💶 Open the bank'], aide: 'voir son argent et choisir une patrouille payée' },
  photo: { mots: String.raw`\b(?:prend(?:s|re)?|fais|faire|${FAIRE}|take)\b.*\b(?:photos?|selfies?|appareil photo|pictures?|camera)\b`, bouton: ['📷 Mode photo', '📷 Photo mode'], aide: 'ouvrir le mode photo' },
  quartiers: { mots: String.raw`\b${FAIRE}\b.*\b(?:guerre des quartiers|quartiers|territoires?|districts?)\b|\b(?:choisir|changer|rejoindre|choose|join)\b.*\b(?:quartier|crew|district)\b`, bouton: ['🏴 Les quartiers', '🏴 The districts'], aide: 'choisir son quartier, voir qui tient quoi' },
  activites: { mots: String.raw`\b${FAIRE}\b.*\b(?:activites?|choses a faire|activities)\b`, bouton: ['🎟️ Les activités', '🎟️ Activities'], aide: 'la liste des activités, avec le trajet' },
  classements: { mots: String.raw`\b${FAIRE}\b.*\b(?:classements?|scores?|records?|leaderboards?)\b`, bouton: ['🏆 Les classements', '🏆 Leaderboards'], aide: 'voir les classements' },
  tomber: { mots: String.raw`\b(?:sauter|saute|tomber|largue[rz]?|parachut\w*|jump|drop)\b.*\b(?:ciel|avion|parachut\w*|ville|sky|plane|city)\b`, bouton: ['🪂 Choisir où tomber', '🪂 Choose where to land'], aide: 'être lâché du ciel au-dessus d’un endroit choisi' },
};
// une vraie demande de trajet ; « elle est belle la basilique » n'en est pas une
const ALLER = /\b(?:gps|emmene[rsz]?|amene[rsz]?|guide[rsz]?|conduis|conduire|direction|chemin|itineraire|route pour|trajet|aller|allons|rejoindre|rendre|je vais|on va|vas y|ou (?:est|se trouve|sont|c est)|c est ou|trouve[rsz]?|cherche[rsz]?|perdue?|localise[rsz]?|take me|guide me|go to|get to|way to|where is|where s|find|lead me|navigate|directions?)\b/;
// ORDRE CLAIR (29/12/2026, Polo : « Claude m'a lancé le GPS alors qu'il proposait de voir la liste des lieux ») : le GPS ne part sans
// demander que si la phrase n'est QUE cela, un verbe de trajet et un lieu. « Où est… », « une course vers la Croix-Rousse » : le
// modèle répond, et le trajet reste un bouton.
const ORDRE = /\b(?:gps|emmene[rsz]?|amene[rsz]?|guide[rsz]?|conduis|conduire|direction|itineraire|route pour|trajet|je (?:veux|voudrais|vais|dois|peux) aller|allons|on va|vas? (?:a|au|aux|vers)|take me|guide me|go to|get to|lead me|navigate|directions? to)\b/;
const POLI = new Set('salut bonjour claude alors donc bien stil plait merci peux pourrais veux voudrais aimerais faut dois vais aller allons allez vers jusqu jusqua chez dans avec pour moi nous maintenant tout suite direct directement lance lancer mets mettre active activer gps guide guider guides emmene emmener emmenes amene amener conduis conduire direction itineraire route trajet chemin please could would like want take lead navigate directions there the cote grand grande petit petite place quartier'.split(' '));
const seulement = (texte, lieu) => { const nom = new Set(aplatir(lieu.nom).split(' ')); return !/\?\s*$/.test(texte.trim()) || /\b(?:peux|pourrais|can|could)\b/.test(aplatir(texte)) ? aplatir(texte).split(' ').every((m) => m.length < 4 || POLI.has(m) || nom.has(m)) || (lieu.id === 'roi' && /bellecour/.test(aplatir(texte)) && aplatir(texte).split(' ').every((m) => m.length < 4 || POLI.has(m) || m === 'bellecour')) : false; };
const FRANC = /\b(?:oui|ouais|ok|okay|d accord|vas y|allez|go|yes|yeah|yep|sure|carrement|bien sur|volontiers|c est parti|on y va|emmene moi|je veux bien|avec plaisir|let s go|do it)\b/; // (« merci », « super » tout seuls ne sont pas un oui)
const OUI = /^(?:(?:ah|bah|ben|eh|ouais|oui|ok|okay|d accord|vas y|allez|go|yes|yeah|yep|sure|carrement|bien sur|volontiers|parfait|super|merci|s il te plait|stp|please|c est parti|on y va|emmene moi|je veux bien|avec plaisir|let s go|do it)\s*)+$/;
const faits = Object.fromEntries(Object.entries(GESTES).map(([k, g]) => [k, new RegExp(g.mots)]));

/** ce que le joueur demande de faire : { a: 'gps', lieu } | { a } | null ; `attente` = le geste proposé juste avant (« oui ») ;
 *  `large` : personne d'autre pour répondre (sans modèle de langue), « où est la basilique » vaut une demande */
export function ordre(texte, pois = [], attente = null, large = false) {
  const t = aplatir(texte); if (!t || t.length > 160) return null;
  if (attente && OUI.test(t) && FRANC.test(t)) return attente;
  if (NON.test(t)) return null;
  if (faits.arret.test(t)) return { a: 'arret' };
  const lieu = ALLER.test(t) && lieuCite(texte, pois.filter((p) => !p.secret)); if (lieu && (large || (ORDRE.test(t) && seulement(texte, lieu)))) return { a: 'gps', lieu };
  for (const k of Object.keys(GESTES)) if (faits[k].test(t)) return { a: k };
  return null;
}
export const LIEUX_MAX = 180;
/** les lieux envoyés au modèle : les plus proches d'abord, sans les secrets ni les doublons */
export function lieuxProches(pois, x, z, n = LIEUX_MAX) {
  const vus = new Set();
  return (pois ?? []).filter((p) => p && !p.secret && p.nom && Number.isFinite(p.x)).map((p) => ({ nom: p.nom, m: Math.round(Math.hypot(p.x - x, p.z - z) / 10) * 10 })).sort((a, b) => a.m - b.m).filter((p) => !vus.has(p.nom) && vus.add(p.nom)).slice(0, n);
}
/** la même liste, reçue par le serveur : rien d'autre que des noms courts et des mètres */
export function lireLieux(l) {
  if (!Array.isArray(l)) return [];
  return l.slice(0, LIEUX_MAX).map((p) => ({ nom: String(p?.nom ?? '').replace(/[{}«»\s]+/g, ' ').trim().slice(0, 60), m: Math.round(Number(p?.m)) })).filter((p) => p.nom && p.m >= 0 && p.m < 200000);
}
const nu = (s) => aplatir(String(s ?? '').replace(/\(.*?\)/g, ' ')).replace(/^(?:le|la|les|l|un|une|the) /, ''); // (« Bouchon des Gones » = « Le Bouchon des Gones »)
/** la réponse du modèle, débarrassée de son geste ; un lieu qui n'est pas dans la liste envoyée ne passe pas */
export function lireGeste(brut, lieux = []) {
  let geste = null;
  const texte = String(brut ?? '').replace(/\{\{\s*([a-z]+)\s*(?::\s*([^{}]*?))?\s*\}\}/gi, (_, a, nom) => {
    const k = a.toLowerCase(); if (geste) return ' ';
    if (k === 'gps') { const q = nu(nom), l = q && lieux.find((p) => nu(p.nom) === q); if (l) geste = { a: 'gps', nom: l.nom }; } else if (Object.hasOwn(GESTES, k)) geste = { a: k };
    return ' ';
  }).replace(/\{\{.*$/s, ' ').replace(/[{}]/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,])/g, '$1').trim(); // (accolades jamais refermées : coupées)
  // il parle d'une liste et propose un trajet dont il n'a rien dit : c'est la liste qu'il propose
  if (geste?.a === 'gps' && /\b(?:activites?|liste|activities|list)\b/.test(aplatir(texte)) && !nu(geste.nom).split(' ').some((m) => m.length > 3 && ` ${aplatir(texte)} `.includes(` ${m} `))) geste = { a: 'activites' };
  return { texte, geste };
}
/** ce que le modèle sait de ses gestes et des lieux */
export const consigneGestes = (lieux) => `TES GESTES : quand c'est utile, tu peux PROPOSER un seul geste, en ajoutant tout à la fin, après ta phrase, l'une de ces étiquettes, telle quelle. Le joueur ne la voit pas : il voit un bouton, ou il te répond oui. Demande-lui donc si tu y vas (« je t'y emmène ? »), ne dis pas que c'est fait. L'étiquette doit être EXACTEMENT ce que tu viens de proposer : si tu cites un lieu, ce lieu ; si tu parles de la liste, {{activites}}.
- {{gps:Nom exact}} : le guider jusqu'à un lieu, SEULEMENT un nom recopié de la liste ci-dessous
${Object.entries(GESTES).map(([k, g]) => `- {{${k}}} : ${g.aide}`).join('\n')}
LIEUX DE SA CARTE, du plus proche au plus loin : ${lieux.length ? lieux.map((p) => `${p.nom} (${p.m >= 1000 ? `${(p.m / 1000).toFixed(1).replace('.', ',')} km` : `${p.m} m`})`).join(' ; ') : 'aucun'}.`;
