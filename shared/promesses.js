// CE QU'UN HABITANT PEUT FAIRE POUR DE VRAI (30/12/2026, Polo : « un PNJ m'a proposé d'aller voir les secrets des traboules, mais ça
// menait à rien ; faut pas qu'ils inventent des trucs à faire alors qu'ils peuvent pas le faire »). PUR, commun au serveur
// (npcTalk.js) et aux essais (tools/test-promesses.mjs).
//   consigneVrai()  ce que le modèle sait de ses vrais gestes : montrer un lieu sur le téléphone ; pour un passant, y aller à pied
//   tenir()         filet : une réponse qui promet sans le geste est réparée (le lieu cité devient un vrai geste) ou coupée
import { aplatir } from './boutiques-demandes.js';
import { lieuCite } from './aide-jeu.js';

export const A_PIED = 450; // m : au-delà, un passant montre le chemin sur le téléphone au lieu d'y aller
const dist = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${m} m`);

export function consigneVrai(lieux, marche) {
  return `CE QUE TU PEUX FAIRE POUR DE VRAI (rien d'autre n'existe) :
- parler ;
- {{gps:Nom exact}} : lui montrer le chemin d'un lieu sur son téléphone ;${marche ? `
- {{emmene:Nom exact}} : y aller à pied avec lui, tu marches devant (seulement les lieux marqués « à pied »).` : ''}
Quand il a envie d'aller quelque part ou de voir quelque chose, PROPOSE un seul de ces gestes : pose-lui la question (« je t'y emmène ? », « je te montre sur ton téléphone ? ») et ajoute l'étiquette tout à la fin, telle quelle. Il ne la voit pas : il voit un bouton, ou il te répond oui. Seulement un nom recopié de la liste.
Sans étiquette, tu restes où tu es : ne dis JAMAIS « suis-moi », « viens », « on y va », « je t'emmène », ne donne pas de rendez-vous, ne promets ni objet, ni surprise, ni récompense, et n'invente ni passage, ni secret, ni événement à aller voir. S'il n'y a rien à faire avec toi, bavarde, puis laisse-le repartir gentiment.
LIEUX RÉELS AUTOUR DE VOUS : ${lieux.length ? lieux.map((p) => `${p.nom} (${dist(p.m)}${marche && p.m <= A_PIED ? ', à pied' : ''})`).join(' ; ') : 'aucun'}.`;
}

const nu = (s) => aplatir(String(s ?? '').replace(/\(.*?\)/g, ' ')).replace(/^(?:le|la|les|l|un|une|the) /, '');
/** la réponse sans son étiquette, et le geste s'il est possible */
export function lireVrai(brut, lieux = [], marche = false) {
  let geste = null;
  const texte = String(brut ?? '').replace(/\{\{\s*([a-z]+)\s*(?::\s*([^{}]*?))?\s*\}\}/gi, (_, a, nom) => {
    const k = a.toLowerCase(), q = nu(nom), l = !geste && q && (k === 'gps' || k === 'emmene') ? lieux.find((p) => nu(p.nom) === q) : null;
    if (l) geste = { a: k === 'emmene' && marche && l.m <= A_PIED ? 'emmene' : 'gps', nom: l.nom }; return ' ';
  }).replace(/\{\{.*$/s, ' ').replace(/[{}]/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,])/g, '$1').trim();
  return { texte, geste };
}

// « suis-moi », « je t'emmène », « on y va » : tout ce qui met le joueur en route derrière quelqu'un, ou lui donne rendez-vous
const PROMET = /\b(?:suis|suivez) (?:moi|nous)\b|\b(?:je|j|on|nous) (?:t|te|vous|va te|vais te|vais t|va t|vais vous|va vous) ?(?:y )?(?:emmene\w*|amene\w*|accompagne\w*|conduis\w*|conduire)\b|\b(?:viens|venez)(?: (?:donc|vite|voir))? (?:avec (?:moi|nous)|on y|je te|je vous|par la|par ici)\b|\b(?:allez |bon |alors )?(?:on y va|allons y|c est parti|en route)\b|\bentre(?:z)? et (?:suis|suivez|viens|regarde)\b|\b(?:on se (?:retrouve|rejoint|donne rendez vous)|rendez vous (?:a|au|devant|demain|ce soir|dans))\b|\bon va (?:\w+ ){0,3}ensemble\b|\bfollow me\b|\bcome with me\b|\blet s go\b|\bi ll (?:take|walk|lead|bring) you\b|\bmeet me\b/;
export const promet = (texte) => PROMET.test(aplatir(texte));
const phrases = (t) => t.match(/[^.!?…]+[.!?…]*["»]?\s*/g) ?? [t];
const REPLI = { fr: ['Moi, je bouge pas d’ici. Mais dis-moi un endroit, je te le montre sur ton téléphone.', 'Là, je peux pas t’emmener. Donne-moi un nom, et je te montre le chemin sur ton téléphone.'], en: ['I’m staying put, me. But name a place and I’ll show you on your phone.', 'I can’t take you there. Give me a name and I’ll show you the way on your phone.'] };
const cite = (texte, lieux) => lieuCite(texte, lieux.map((p) => ({ ...p, id: p.nom })));
/** { texte, geste } dont plus rien n'est en l'air ; `marche` : ce personnage sait marcher devant */
export function tenir({ texte, geste }, lieux = [], marche = false, en = false, alea = Math.random()) {
  if (geste?.a === 'emmene' || !promet(texte)) return { texte, geste };
  const l = geste ? lieux.find((p) => p.nom === geste.nom) : cite(texte, lieux), T = phrases(texte), n = T.findIndex(promet), avant = T.slice(0, n).join('').replace(/\s+/g, ' ').trim(); // (ce qui suit la promesse en dépend : coupé aussi)
  if (l) { const m = marche && l.m <= A_PIED, q = m ? (en ? 'shall I walk you there?' : 'je t’y emmène ?') : en ? 'shall I show you the way on your phone?' : 'je te montre le chemin sur ton téléphone ?'; return { texte: `${avant} ${l.nom} : ${q}`.trim(), geste: { a: m ? 'emmene' : 'gps', nom: l.nom } }; }
  return { texte: avant.split(' ').length > 3 ? avant : REPLI[en ? 'en' : 'fr'][alea < 0.5 ? 0 : 1], geste: null };
}
