// REPAS CHEZ DÉDÉ, règles pures (world/repas.js, ui/talk.js, server/src/npcTalk.js).
export const MAX_VERRES = 4; // par jour : au cinquième, « je crois que t'as assez bu »

const cleJour = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Verres bus aujourd'hui, d'après ce qui était rangé ; un nouveau jour remet à zéro
export function compteDuJour(range, maintenant) {
  const j = cleJour(maintenant), n = Number(range?.n);
  return range?.j === j && n > 0 ? { j, n: Math.min(99, Math.floor(n)) } : { j, n: 0 };
}

const net = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ');
const NON = /\b(non|pas|plus|merci|sans|arrete|stop|no|not|don t|enough)\b/;
const VIN = /\b(rouge|vin|pinard|beaujolais|cotes?( |-)du( |-)rhone|canon|ressers?|resservir|resservez|remets|remettez|petite soeur|wine|refill)\b|\b(un|autre|mon|a|another) (verre|pot|coup|ballon|glass|drink)\b/;
// « Sers-moi un rouge », « un autre verre » ; « non merci, pas de vin » : non
export const demandeRouge = (t) => { const s = net(t); return VIN.test(s) && !(NON.test(s) && !/\bnon pas\b/.test(s) && !/pourquoi pas/.test(s)); };
// Réponse à « un petit rouge ? »
export const accepte = (t) => { const s = net(t).trim(); return /pourquoi pas/.test(s) || (/^(ben |bah |eh |euh )?(oui|ouais|ouaip|allez|volontiers|vas y|avec plaisir|d accord|ok|carrement|grave|bien sur|yes|yeah|sure|please)\b/.test(s) && !/\b(non|pas|no)\b/.test(s)); };
// Dédé vient-il de proposer à boire ?
export const proposeRouge = (t) => /\?/.test(t) && /\b(rouge|vin|verre|pot|cotes|beaujolais|ressers|wine|glass|jug)\b/.test(net(t));

// Ce que le serveur dit au modèle quand on est attablé (valeurs bornées)
export function consigneTable(r) {
  if (!r || typeof r !== 'object') return '';
  const n = Math.max(0, Math.min(9, Math.floor(Number(r.verres) || 0)));
  const base = `\n\nLe joueur est ASSIS à une table de ton restaurant et toi tu es debout à côté de lui${r.plat ? ' ; il mange une quenelle de brochet sauce Nantua que tu viens de lui servir' : ''}.`;
  if (r.sirop) return `${base} Il a moins de 16 ans : jamais d’alcool, tu lui sers du sirop de grenadine.`;
  return n >= MAX_VERRES
    ? `${base} Il a déjà bu ${n} verres de rouge aujourd’hui : s’il en redemande, REFUSE gentiment (« je crois que t’as assez bu pour aujourd’hui »), sers-lui de l’eau et dis-lui de laisser sa voiture.`
    : `${base} Il a bu ${n} verre${n > 1 ? 's' : ''} de rouge aujourd’hui. S’il te demande du vin, accepte : tu le sers aussitôt, le geste se fait tout seul. Tu peux lui en proposer un, sans insister.`;
}
