// LA VITRINE DE L'ARMURERIE (29/12/2026) : on choisit une arme, on l'achète, puis ses accessoires. Le serveur encaisse
// (server/src/argent.js) ; une arme arrive tout de suite en main, un accessoire se monte à l'atelier (`monter`).
import './argent.css';
import { state, apiFetch } from '../state.js';
import { EN } from '../i18n.js';
import { audio } from '../audio.js';
import { ARTICLE, CATALOGUE, GRATUITES, accessoires, euros, refus } from '../../../shared/argent.js';
import { WEAPONS } from '../player/weapon.js';
import { poserSilhouette } from './silhouettes.js';

const T = (f, e) => (EN ? e : f), QUOI = { chargeur: ['Plus de balles avant de recharger', 'More rounds before reloading'], auto: ['Garde le doigt appuyé, elle tire toute seule', 'Hold the trigger, it keeps firing'], silencieux: ['Le bruit porte beaucoup moins loin', 'The noise carries much less far'], optique: ['Vise plus net, plus près', 'A sharper, closer aim'], poignee: ['Moins de recul', 'Less recoil'] };
const NOM_ARME = { ak: ['La kalachnikov', 'The Kalashnikov'], pistolet: ['Le pistolet', 'The pistol'] };
const ARMES = [...GRATUITES, ...CATALOGUE.filter((a) => a.arme).sort((a, b) => a.prix - b.prix).map((a) => a.arme)];
let ouvert = null;
export function fermerArmurerie() { if (!ouvert) return; ouvert.el.remove(); ouvert.C.abort(); ouvert = null; state.overlayOpen = false; }
export function ouvrirArmurerie(ctx, { sur, dire, notify, monter } = {}) {
  if (ouvert || state.overlayOpen) return; document.exitPointerLock?.(); let arme = sur ?? (ARMES.includes(ctx.armeEnMain?.()) ? ctx.armeEnMain() : 'pistolet'), attente = false;
  const el = document.createElement('div'); el.className = 'arm-panneau'; el.dataset.noi18n = '';
  el.innerHTML = `<header><h3>🎯 ${T('À la Bonne Mire', 'À la Bonne Mire')}</h3><b></b><button class="x" aria-label="${T('Fermer', 'Close')}">✕</button></header><div class="arm-armes"></div><div class="arm-page"><div class="arm-vue"><canvas></canvas><h4></h4><p></p></div><div class="arm-liste"></div></div>`;
  document.body.append(el); state.overlayOpen = true; const C = new AbortController(); ouvert = { el, C }; const $ = (q) => el.querySelector(q);
  $('.x').onclick = fermerArmurerie; for (const t of ['pointerdown', 'mousedown', 'touchstart', 'wheel']) el.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  addEventListener('keydown', (e) => { if (e.code === 'Escape' || e.code === 'KeyE') { e.preventDefault(); e.stopImmediatePropagation(); fermerArmurerie(); } }, { capture: true, signal: C.signal });
  const mienne = (a) => GRATUITES.includes(a) || state.inventory.includes(`weapon:${a}`), nom = (a) => { const x = ARTICLE[`weapon:${a}`]; return x ? T(x.nom, x.en) : T(...NOM_ARME[a]); };
  async function payer(id) {
    if (attente) return; const non = refus(id, state.argent ?? 0, state.inventory); if (non) { if (/argent/.test(non)) dire?.('fauche'); else notify?.(non); return; }
    attente = true; peindre();
    try {
      const r = await apiFetch('/argent/acheter', { method: 'POST', body: JSON.stringify({ id }) }); state.inventory.splice(0, state.inventory.length, ...r.inventory); ctx.argent?.poser(r.solde); audio.geste?.('cartouche', 0.8, 0.7); const a = ARTICLE[id];
      if (a.arme) { fermerArmurerie(); ctx.prendreArme?.(a.arme); dire?.('pris'); } else { fermerArmurerie(); if (!monter?.(a.sur)) { notify?.(T(`🔧 ${a.nom} : c’est monté.`, `🔧 ${a.en}: fitted.`), 5000); } ctx.argent?.equiper(); }
    } catch (e) { notify?.(`🎯 ${e.status === 409 ? e.message : T('La caisse ne répond pas. Rien n’a été débité.', 'The till isn’t answering. Nothing was charged.')}`, 6000); }
    attente = false; if (ouvert?.el === el) peindre();
  }
  function peindre() {
    $('header b').textContent = euros(state.argent ?? 0, EN); const mes = accessoires(state.inventory)[arme] ?? {}, W = WEAPONS[arme];
    $('.arm-armes').replaceChildren(...ARMES.map((a) => { const b = document.createElement('button'), c = document.createElement('canvas'); poserSilhouette(c, a); b.append(c, nom(a).replace(/^(Le|La|Les|The) /, '')); b.classList.toggle('on', a === arme); b.classList.toggle('pas', !mienne(a)); b.onclick = () => { arme = a; audio.click?.(); peindre(); }; return b; }));
    poserSilhouette($('.arm-vue canvas'), arme); $('.arm-vue h4').textContent = nom(arme);
    $('.arm-vue p').textContent = T(`${mes.chargeur && W.magPlus ? Math.round(W.mag * W.magPlus) : W.mag} balles · dégâts ${W.dmg}${W.semi && !mes.auto ? ' · une balle par pression' : ''}`, `${mes.chargeur && W.magPlus ? Math.round(W.mag * W.magPlus) : W.mag} rounds · damage ${W.dmg}${W.semi && !mes.auto ? ' · one shot per press' : ''}`);
    const L = $('.arm-liste'); L.replaceChildren(); const bouton = (texte, prix, etat, run) => { const b = document.createElement('button'), s = document.createElement('span'), p = document.createElement('b'); s.textContent = texte; p.textContent = etat === 'mien' ? '✓' : euros(prix, EN); b.append(s, p); b.disabled = etat === 'mien' || etat === 'non' || attente; b.classList.toggle('cher', etat === 'cher'); b.onclick = run; L.append(b); return b; };
    const w = ARTICLE[`weapon:${arme}`], a = mienne(arme); if (w) bouton(a ? T('Elle est à toi', 'It’s yours') : T('Acheter', 'Buy'), w.prix, a ? 'mien' : (state.argent ?? 0) < w.prix ? 'cher' : 'ok', () => payer(w.id)); 
    for (const x of CATALOGUE.filter((c) => c.sur === arme)) { const m = state.inventory.includes(x.id), b = bouton(`${x.emoji} ${T(x.nom, x.en).split(' : ').pop().split(': ').pop()}`, x.prix, m ? 'mien' : !a ? 'non' : (state.argent ?? 0) < x.prix ? 'cher' : 'ok', () => payer(x.id)); b.title = T(...QUOI[x.quoi]); }
    const e = document.createElement('em'); e.textContent = !a ? T('Les accessoires se montent sur une arme que tu as déjà.', 'Accessories go on a weapon you already own.') : T('L’argent se gagne aux courses, aux descentes, aux missions et en patrouille depuis l’aérodrome de Bron.', 'Earn money in races, downhill runs, missions, and patrols from Bron airfield.'); L.append(e);
  }
  peindre(); ctx.argent?.lire().then(() => { if (ouvert?.el === el) peindre(); });
}
