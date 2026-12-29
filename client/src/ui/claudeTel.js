// CLAUDE DANS LE TÉLÉPHONE (29/12/2026, demande de Polo). Une page du téléphone où l'on parle à Claude comme à un habitant :
// c'est le panneau des dialogues (ui/talk.js) posé dans l'écran — même micro, même voix, même case des 16 ans, même ⚑.
//   — ce qui est une DEMANDE CLAIRE (« emmène-moi à la basilique », « appelle mon crew ») part tout de suite, sans modèle
//     de langue (shared/claude-tel.js) ; le reste va au serveur (persona `claude`, npcTalk.js), qui peut PROPOSER un geste :
//     un bouton sous la réponse, ou « oui » au micro ;
//   — 🗣️ Voix : le téléphone se range, on continue à parler en marchant ;
//   — sans IA, ou « moins de 16 ans » : les gestes marchent, et les questions sur le jeu ont la fiche de l'aide.
import { EN } from '../i18n.js';
import { IS_TOUCH } from '../player/controls.js';
import { state } from '../state.js';
import { GESTES, lieuxProches, ordre } from '../../../shared/claude-tel.js';
import { PHRASES } from '../../../shared/claude-textes.js';
import { SUJETS, fiche, sujet } from '../../../shared/aide-jeu.js';

const E = EN ? 1 : 0, T = (fr, en) => (EN ? en : fr);
const EXEMPLES = [['🧭 Emmène-moi à Bellecour', '🧭 Take me to Bellecour'], ['🤷 Je fais quoi, là ?', '🤷 What should I do now?'], ['📞 Appelle mon crew', '📞 Call my crew']];

/** tel : { page(), poser(mode), montrer(appli), mode(), appli() } ; faire : { banque(), photo(), … } (un geste absent n'est pas proposé) */
export function createClaudeTel(ctx, { tel, faire, position }) {
  let propose = null, parti = 0; const ia = () => !!ctx.iaPnj?.() && !!state.age16;
  // ses phrases toutes faites, dites avec SA voix (public/voix/claude) ; jamais deux fois la même d'affilée
  const vus = {}, phrase = (k) => { const v = PHRASES[k], i = vus[k] = ((vus[k] ?? Math.floor(Math.random() * v.length)) + 1) % v.length; return { texte: v[i][E], voix: EN ? null : `claude/${k}_${i}`, muet: EN }; };
  const appareil = () => (state.gamepadActive ? 'manette' : IS_TOUCH ? 'tactile' : 'clavier');
  const enLieu = (p) => ({ id: p.id, nom: p.nom, x: p.x, z: p.z, label: `${p.emoji ?? '📍'} ${p.nom}`, m: Math.hypot(p.x - position().x, p.z - position().z) });
  const possible = (o) => !!o && (o.a === 'gps' || o.a === 'arret' || !!faire[o.a]);
  const lire = (texte) => { const o = ordre(texte, ctx.pois ?? [], propose, !ia()); return possible(o) ? o : null; };
  function executer(o) {
    propose = null;
    if (o.a === 'gps') ctx.telephone.montrerLieu(enLieu(o.lieu));
    else if (o.a === 'arret') ctx.guide?.stop();
    else faire[o.a]();
  }
  // sans modèle de langue : un lieu, ou la fiche de l'aide
  function repondre(texte) {
    const o = lire(texte); if (o?.a === 'arret') { const la = !!ctx.guide?.active; executer(o); return phrase(la ? 'arret' : 'rien'); }
    if (o?.a === 'gps') { setTimeout(() => executer(o), 500); return phrase('parti'); } // (un ordre clair : une phrase toute faite, qui dit ce qui se passe)
    if (ia()) return null;
    const s = sujet(texte), f = s && SUJETS[s].aide && fiche(s, { appareil: appareil(), en: EN, touche: (c) => ctx.nomTouche?.(c) ?? c.replace(/^(?:Key|Digit)/, '') });
    return f ? { ...phrase('fiche'), fiche: f, libre: true } : null;
  }
  const joker = () => phrase('joker');

  const options = {
    title: 'Claude', emoji: '💬', passant: true, autonome: true, memoire: true, timbre: 'claude', appareil,
    hote: () => tel.page(),
    enBarre: (guide) => { parti = 0; if (guide) return; // (la carte arrive : ui/telephone.js, montrerLieu)
      tel.poser(ctx.guide?.active ? 'petit' : 'range'); },
    enPage: () => { tel.montrer('claude'); if (tel.mode() !== 'haut' && tel.mode() !== 'bas') tel.poser('bas'); },
    salut: () => phrase('salut'),
    repondre, joker,
    // un geste sans réponse à attendre : la conversation se ferme, le téléphone fait
    demande: (t) => { const o = lire(t); return o && faire[o.a] ? () => executer(o) : null; },
    lieu: () => { propose = null; return null; }, // (le reste est une conversation : jamais de GPS dans le dos du joueur)
    scene: () => { const p = position(); return { lieux: lieuxProches(ctx.pois, p.x, p.z), ...(state.auth && Number.isFinite(state.argent) ? { argent: state.argent } : {}), ...(ctx.guide?.active?.label ? { gps: ctx.guide.active.label } : {}) }; },
    proposer: (g) => {
      const lieu = g.a === 'gps' ? (ctx.pois ?? []).find((p) => p.nom === g.nom && !p.secret) : null, o = g.a === 'gps' ? lieu && { a: 'gps', lieu } : { a: g.a };
      if (!possible(o)) return null; propose = o;
      return { label: lieu ? T(`🧭 M’y emmener : ${lieu.nom}`, `🧭 Take me there: ${lieu.nom}`) : GESTES[o.a].bouton[E], run: () => { if (faire[o.a]) ctx.finCauserie(); executer(o); } };
    },
    demandes: EXEMPLES.filter((e, i) => i !== 2 || faire.crew).map((e) => ({ label: e[E], dire: e[E].replace(/^\S+ /, '') })),
    fin: () => { propose = null; if (tel.appli() === 'claude' && (tel.mode() === 'haut' || tel.mode() === 'bas')) tel.montrer('accueil'); },
  };
  // la page n'est plus à l'écran et il a fini sa phrase : la conversation se ferme (elle reste écrite)
  ctx.updatables.push((dt) => {
    const c = ctx.causeAvec?.(); if (c?.id !== 'claude' || c.barre) { parti = 0; return; }
    const la = tel.appli() === 'claude' && (tel.mode() === 'haut' || tel.mode() === 'bas'); parti = la || (c.occupe && !c.ecoute) ? 0 : parti + dt; // (jamais de micro ouvert sans page ni barre)
    if (parti > 0.6) { parti = 0; ctx.finCauserie(); }
  });
  return ctx.claudeTel = {
    /** la page s'affiche : la conversation reprend où elle en était */
    page() { const c = ctx.causeAvec?.(); if (c?.id === 'claude') { if (c.barre) ctx.enPageTalk(); return; } if (c) ctx.finCauserie(); ctx.talkTo?.('claude', options); },
    executer, lire, options, get propose() { return propose; },
  };
}
