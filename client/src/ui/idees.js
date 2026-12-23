// IDÉES ET BUGS (23/12/2026, demande de Polo) : le panneau complet — écrire,
// voter pour ou contre, voir qui a proposé quoi et ce qui a été fait. Ouvert
// depuis les deux panneaux de la salle d'arcade (E), le menu ☰ → Social et le
// menu Commandes (N). L'auteur est prévenu par `avis` (serveur : idees.js),
// carte à fermer soi-même, gardée jusqu'à ce qu'il l'ait vue. Les admins
// décident ici même (statut, réponse, suppression) et copient la liste.
import { state, apiFetch } from '../state.js';

const STATUT = { nouveau: '', prevu: '📌 Retenue', encours: '🔧 En chantier', fait: '✅ Faite', refuse: 'Non retenue' };
const STATUT_BUG = { nouveau: '', prevu: '📌 Noté', encours: '🔧 En cours', fait: '✅ Corrigé', refuse: 'Classé' };
const nommer = (x) => (x.kind === 'bug' ? STATUT_BUG : STATUT)[x.status];

export function createIdees({ ctx, ui, net, audio, getInfo }) {
  const el = document.createElement('div');
  el.className = 'overlay hidden'; el.id = 'idees';
  el.innerHTML = `<div class="panel idees-panel">
    <div class="idees-tete"><div class="idees-onglets"><button data-k="idee">💡 Idées</button><button data-k="bug">🐛 Bugs</button><button data-k="fait">✅ Réalisées</button></div>
      <button class="ghost" id="idees-close" aria-label="Fermer">✕</button></div>
    <form id="idees-form"><textarea id="idees-text" maxlength="400" rows="2"></textarea><button type="submit">Envoyer</button></form>
    <div class="err" id="idees-err"></div>
    <div id="idees-liste"></div>
    <div id="idees-admin" class="hidden"><button class="ghost" id="idees-copier">📋 Copier toute la liste</button></div>
  </div>`;
  document.body.append(el);
  const $ = (s) => el.querySelector(s), err = $('#idees-err'), zone = $('#idees-text'), listeEl = $('#idees-liste');
  let onglet = 'idee', liste = [], admin = false, change = null, vieux = true, enCours = null;

  const E = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };

  function charger() {
    enCours ??= apiFetch('/idees').then((r) => {
      liste = r.liste; admin = r.admin; vieux = false;
      change?.(liste);
      if (isOpen()) rendre();
    }).finally(() => { enCours = null; });
    return enCours;
  }

  async function voter(x, v) {
    err.textContent = '';
    try { Object.assign(x, await apiFetch(`/idees/${x.id}/vote`, { method: 'POST', body: JSON.stringify({ v: x.moi === v ? 0 : v }) })); rendre(); change?.(liste); } catch (e) { err.textContent = e.message; }
  }

  function carte(x) {
    const d = E('div', 'idee'), clos = x.status === 'fait' || x.status === 'refuse';
    const votes = E('div', 'idee-votes');
    for (const [v, signe, n, nom] of [[1, '▲', x.pour, 'Pour'], [-1, '▼', x.contre, 'Contre']]) {
      const b = E('button', x.moi === v ? 'on' : '', `${signe} ${n}`);
      b.setAttribute('aria-label', `${nom} : ${n}`); b.disabled = clos; b.onclick = () => voter(x, v);
      votes.append(b);
    }
    const c = E('div', 'idee-corps');
    const t = E('p', '', x.text); t.dataset.noi18n = ''; c.append(t);
    const m = E('div', 'idee-meta');
    const a = E('b', '', x.auteur); a.dataset.noi18n = '';
    m.append(E('span', '', x.status === 'fait' ? 'Merci à' : 'Par'), a, E('span', '', new Date(x.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })));
    if (nommer(x)) m.append(E('span', `idee-st ${x.status}`, nommer(x)));
    if (!x.mien) { const s = E('button', 'idee-signal', '⚑'); s.title = 'Signaler'; s.setAttribute('aria-label', 'Signaler'); s.onclick = async () => { try { ui.toast(`⚑ ${(await apiFetch('/report', { method: 'POST', body: JSON.stringify({ kind: 'idee', target: x.id, reason: 'autre' }) })).message}`); } catch (e) { err.textContent = e.message; } }; m.append(s); }
    c.append(m);
    if (x.reply) { const r = E('div', 'idee-rep', `↳ ${x.reply}`); r.dataset.noi18n = ''; c.append(r); }
    if (admin) {
      const g = E('div', 'idee-admin'), s = E('select'), r = E('input'), ok = E('button', '', 'Valider'), sup = E('button', 'ghost', 'Supprimer');
      for (const [k, l] of Object.entries(x.kind === 'bug' ? STATUT_BUG : STATUT)) { const o = E('option', '', l || 'Nouveau'); o.value = k; s.append(o); }
      s.value = x.status; r.value = x.reply; r.maxLength = 200; r.placeholder = 'Réponse à l’auteur (facultatif)';
      const agir = async (body) => { try { await apiFetch(`/idees/${x.id}/statut`, { method: 'POST', body: JSON.stringify(body) }); await charger(); } catch (e) { err.textContent = e.message; } };
      ok.onclick = () => agir({ status: s.value, reply: r.value });
      sup.onclick = () => { if (confirm('Supprimer cette proposition ?')) agir({ action: 'supprimer' }); };
      g.append(s, r, ok, sup);
      if (x.info) { const i = E('i', '', x.info); i.dataset.noi18n = ''; g.append(i); }
      c.append(g);
    }
    d.append(votes, c);
    return d;
  }

  function rendre() {
    el.querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('on', b.dataset.k === onglet));
    $('#idees-form').classList.toggle('hidden', onglet === 'fait');
    zone.placeholder = onglet === 'bug' ? 'Que se passe-t-il, et où ? (ta position est jointe)' : 'Ton idée pour le jeu…';
    $('#idees-admin').classList.toggle('hidden', !admin);
    const rang = { encours: 0, prevu: 1, nouveau: 1, refuse: 2 };
    const L = onglet === 'fait' ? liste.filter((x) => x.status === 'fait').sort((a, b) => b.status_at - a.status_at)
      : liste.filter((x) => x.kind === onglet && x.status !== 'fait').sort((a, b) => rang[a.status] - rang[b.status]); // (déjà triée par votes)
    listeEl.replaceChildren(...(L.length ? L.map(carte) : [E('p', 'sub', vieux ? 'Chargement…' : onglet === 'fait' ? 'Rien de réalisé pour l’instant : à toi de proposer !' : onglet === 'bug' ? 'Aucun bug signalé.' : 'Aucune idée pour l’instant. Lance la première !')]));
  }

  const isOpen = () => !el.classList.contains('hidden');
  function open(k = 'idee') {
    if (!state.auth || (state.overlayOpen && !isOpen())) return;
    onglet = k; err.textContent = '';
    el.classList.remove('hidden');
    state.overlayOpen = true;
    document.exitPointerLock?.();
    rendre();
    charger().catch((e) => { err.textContent = e.message; });
  }
  function close() { if (!isOpen()) return; el.classList.add('hidden'); state.overlayOpen = false; }

  el.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { onglet = b.dataset.k; err.textContent = ''; rendre(); }; });
  $('#idees-close').onclick = close;
  el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
  $('#idees-form').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    err.textContent = ''; btn.disabled = true;
    try {
      await apiFetch('/idees', { method: 'POST', body: JSON.stringify({ kind: onglet, text: zone.value, info: onglet === 'bug' ? getInfo?.() : '' }) });
      zone.value = '';
      ui.toast(onglet === 'bug' ? '🐛 Bug envoyé, merci ! Tu seras prévenu quand il sera corrigé.' : '💡 Idée envoyée ! Tu seras prévenu si elle arrive dans le jeu.', 6000);
      await charger();
    } catch (x) { err.textContent = x.message; }
    btn.disabled = false;
  };
  $('#idees-copier').onclick = async () => {
    const t = liste.map((x) => `[${x.kind}] +${x.pour}/−${x.contre} · ${x.status} · ${x.auteur} · ${x.text}${x.info ? ` (${x.info})` : ''}`).join('\n');
    try { await navigator.clipboard.writeText(t); ui.toast('📋 Liste copiée.'); } catch { err.textContent = 'Copie refusée par le navigateur.'; }
  };

  // --- Avis : ta proposition est retenue, réalisée…
  const file = [];
  let avis = null;
  function montrer() {
    if (avis || !file.length) return;
    const a = file.shift();
    avis = E('div'); avis.id = 'avis';
    const t = E('b', '', a.title), p = E('p', '', a.text), b = E('button', '', 'Super !');
    p.dataset.noi18n = '';
    b.onclick = (e) => { e.stopPropagation(); avis.remove(); avis = null; apiFetch(`/me/avis/${a.id}`, { method: 'POST', body: '{}' }).catch(() => {}); montrer(); };
    avis.append(t, p, b);
    document.body.append(avis);
    audio?.reward?.();
  }
  const vus = new Set();
  net.on('avis', (m) => { if (vus.has(m.id)) return; vus.add(m.id); file.push(m); montrer(); });

  // panneaux de la salle : relus quand on s'en approche, puis à chaque changement
  net.on('idees', () => { vieux = true; if (isOpen()) charger().catch(() => {}); });
  let tk = 0;
  ctx.updatables.push((dt) => {
    if ((tk -= dt) > 0) return;
    tk = 4;
    const r = ctx.arcadeRepere, p = ctx.playerPos?.();
    if (!vieux || !state.auth || !r || !p) return;
    const [x, z] = r.monde(0, r.d / 2);
    if (Math.hypot(p.x - x, p.z - z) < 70) charger().catch(() => { tk = 30; });
  });
  addEventListener('lyon:idees', () => open());
  return { open, close, isOpen, surChange: (f) => { change = f; } };
}
