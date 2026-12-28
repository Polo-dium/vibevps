// MON COMPTE (☰ → Réglages, menu N, accueil) : dire où en est le compte (gardé sur cet appareil seulement, ou retrouvable
// partout), le protéger par un code secret ou Google, délier Google. Évènement `lyon:compte`.
import { apiFetch, state } from '../state.js';
import { boutonGoogle, envoyerJeton } from '../compte/google.js';
import { authGardee, pousser, reunirAvecLeCompte } from '../compte/sauvegarde.js';

/** adopte une session rendue par le serveur ; recharge la page si la progression du compte vient d'arriver ici */
export async function adopter(reponse, { apporter = false } = {}) {
  const { inventory = [], arsenalQuest = 0, lie: _lie, ...auth } = reponse;
  await pousser(authGardee()); // (celui d'avant garde ce qu'il a fait)
  const change = authGardee()?.id !== auth.id;
  localStorage.setItem('vibevps_auth', JSON.stringify(auth));
  const neuf = await reunirAvecLeCompte(auth, { delai: 6000, apporter });
  state.auth = auth; state.inventory = Array.isArray(inventory) ? inventory : []; state.arsenalQuest = Number(arsenalQuest) || 0;
  return { auth, change, neuf };
}
export function recharger() { try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* l'accueil sera redemandé */ } location.reload(); }

let ouvert = null;
export function fermerCompte() { if (!ouvert) return; ouvert.remove(); ouvert = null; state.overlayOpen = ouvertAvant; }
let ouvertAvant = false;
export async function ouvrirCompte(toast) {
  if (ouvert) return; ouvertAvant = Boolean(state.overlayOpen);
  const o = document.createElement('div'); o.className = 'overlay compte-overlay'; ouvert = o; state.overlayOpen = true; document.exitPointerLock?.();
  o.innerHTML = `<div class="panel compte-panel"><h2>👤 MON COMPTE</h2><p class="sub"><b id="cp-nom" data-noi18n></b></p><p class="sub" id="cp-etat">…</p>
    <div id="cp-google"></div><button type="button" class="ghost hidden" id="cp-delier">Délier Google</button>
    <div id="cp-code"><input type="password" id="cp-pin" aria-label="Nouveau code secret" autocomplete="new-password" placeholder="Code secret (4 à 24 caractères)" maxlength="24"><button type="button" id="cp-ok">ENREGISTRER LE CODE</button></div>
    <div class="err" id="cp-err"></div><div id="cp-choix" class="hidden"><button type="button" id="cp-oui"></button></div>
    <button type="button" class="ghost" id="cp-fermer">Fermer</button></div>`;
  document.body.append(o); const $ = (s) => o.querySelector(s), err = (t) => { $('#cp-err').textContent = t ?? ''; };
  o.addEventListener('click', (e) => { if (e.target === o) fermerCompte(); }); $('#cp-fermer').onclick = fermerCompte;
  o.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') fermerCompte(); });
  const relire = async () => {
    let me; try { me = await apiFetch('/me'); } catch (e) { err(e.message); return; } if (ouvert !== o) return;
    $('#cp-nom').textContent = me.name;
    $('#cp-etat').textContent = me.google || me.code ? `Ton compte te suit partout : ${[me.google && 'connecté avec Google', me.code && 'protégé par un code secret'].filter(Boolean).join(' et ')}. Tenues, records, objets et missions sont gardés avec lui.`
      : 'Ton compte n’est gardé que sur cet appareil. Choisis un code secret pour retrouver tenues, records et objets partout.';
    $('#cp-ok').textContent = me.code ? 'CHANGER LE CODE' : 'ENREGISTRER LE CODE'; $('#cp-delier').classList.toggle('hidden', !me.google);
    $('#cp-google').classList.toggle('hidden', me.google); if (!me.google && await boutonGoogle($('#cp-google'), lier) && !me.code) $('#cp-etat').textContent = 'Ton compte n’est gardé que sur cet appareil. Lie-le à Google ou choisis un code secret pour retrouver tenues, records et objets partout.';
  };
  const lier = async (jeton, plus) => {
    err(); $('#cp-choix').classList.add('hidden');
    try {
      const { change, neuf } = await adopter(await envoyerJeton(jeton, plus)); toast?.('✅ Compte lié à Google : ta progression te suit partout.');
      if (change || neuf) recharger(); else relire();
    } catch (e) {
      err(e.message); const c = e.corps ?? {}; if (!c.autre && !c.dejaLie) return;
      $('#cp-oui').textContent = c.autre ? `Passer sur « ${c.autre} » et y ajouter ma progression` : 'Remplacer par ce compte Google'; $('#cp-choix').classList.remove('hidden'); $('#cp-oui').onclick = () => lier(jeton, { passer: true });
    }
  };
  $('#cp-ok').onclick = async () => { err(); try { await apiFetch('/me/pin', { method: 'POST', body: JSON.stringify({ pin: $('#cp-pin').value }) }); $('#cp-pin').value = ''; toast?.('🔒 Code secret enregistré. Retiens-le bien.'); relire(); } catch (e) { err(e.message); } };
  $('#cp-delier').onclick = async () => { err(); try { await apiFetch('/me/google/delier', { method: 'POST', body: '{}' }); relire(); } catch (e) { err(e.message); } };
  relire();
}
