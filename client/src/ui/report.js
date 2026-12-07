// SIGNALER (touche U, menu ☰ → Signaler) — mécanisme de notification exigé
// par le DSA et par Steam : le tag visé, un joueur proche, une réplique de
// PNJ (bouton ⚑ dans le dialogue, voir talk.js) ou une contestation d'une
// décision (tag retiré, silence…). Tout part vers POST /api/report ; un
// humain tranche dans le panneau admin (touche P).
import { state, apiFetch } from '../state.js';

const REASONS = [
  ['haine', 'Haine, racisme, nazisme'],
  ['sexuel', 'Contenu sexuel'],
  ['harcelement', 'Harcèlement, menaces'],
  ['mineur', 'Mise en danger d’un mineur'],
  ['triche', 'Triche'],
  ['spam', 'Spam'],
  ['autre', 'Autre'],
];

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createReport({ ui, spray, remotes, controls }) {
  const el = document.createElement('div');
  el.className = 'overlay hidden';
  el.id = 'report';
  el.innerHTML = `
    <div class="panel report-panel">
      <h2>⚑ SIGNALER</h2>
      <p class="sub">Un humain lit chaque signalement. Merci de garder Lyon Arcade vivable.</p>
      <label class="report-l">Motif
        <select id="report-reason">${REASONS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
      </label>
      <div id="report-tag" class="report-box hidden"></div>
      <div class="report-box">
        <b>Joueurs autour de toi</b>
        <div id="report-players" class="report-list"></div>
      </div>
      <label class="report-l">Précisions (facultatif)
        <textarea id="report-note" maxlength="300" rows="2" placeholder="Ce qui s’est passé…"></textarea>
      </label>
      <details class="report-box">
        <summary><b>Contester une décision</b> (tag retiré, silence, bombe confisquée)</summary>
        <textarea id="report-appeal" maxlength="300" rows="2" placeholder="Explique pourquoi c’est une erreur…"></textarea>
        <button id="report-appeal-go" class="ghost">Envoyer la contestation</button>
      </details>
      <div class="err" id="report-err"></div>
      <p class="report-legal">Contenu illégal grave (pédocriminalité, terrorisme, menaces) : signale-le aussi sur
        <a href="https://www.internet-signalement.gouv.fr" target="_blank" rel="noopener">internet-signalement.gouv.fr</a> (Pharos).</p>
      <div style="text-align:right"><button class="ghost" id="report-close">Fermer (Échap)</button></div>
    </div>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const errEl = $('#report-err');

  async function send(body, btn) {
    errEl.textContent = '';
    if (btn) btn.disabled = true;
    try {
      const out = await apiFetch('/report', {
        method: 'POST',
        body: JSON.stringify({ reason: $('#report-reason').value, note: $('#report-note').value, ...body }),
      });
      ui.toast(`⚑ ${out.message}`);
      close();
    } catch (err) {
      errEl.textContent = err.message;
      if (btn) btn.disabled = false;
    }
  }

  function open() {
    if (!state.auth || (state.overlayOpen && el.classList.contains('hidden'))) return;
    errEl.textContent = '';
    $('#report-note').value = '';
    $('#report-appeal').value = '';
    // Tag visé
    const tag = spray.aimedTag?.(30);
    const tagBox = $('#report-tag');
    tagBox.classList.toggle('hidden', !tag);
    if (tag) {
      tagBox.innerHTML = `<b>Le tag que tu vises</b>
        <div class="report-tag"><img alt="" src="${esc(tag.image)}"><span>par ${esc(tag.author || '?')}</span>
        <button id="report-tag-go">Signaler ce tag</button></div>`;
      $('#report-tag-go').onclick = (e) => send({ kind: 'tag', target: tag.id }, e.currentTarget);
    }
    // Joueurs à moins de 80 m (les plus proches d'abord)
    const p = controls.position;
    const near = remotes.list()
      .map((r) => ({ ...r, d: Math.hypot(r.x - p.x, r.z - p.z) }))
      .filter((r) => r.d < 80 && r.name && !/^🧟/.test(r.name))
      .sort((a, b) => a.d - b.d).slice(0, 8);
    const list = $('#report-players');
    list.innerHTML = near.length
      ? near.map((r, i) => `<div class="report-row"><span style="color:${r.color}">●</span> ${esc(r.name)} <i>${Math.round(r.d)} m</i><button data-i="${i}">Signaler</button></div>`).join('')
      : '<i>Personne à moins de 80 m.</i>';
    list.querySelectorAll('button').forEach((b) => {
      b.onclick = () => send({ kind: 'joueur', target: near[Number(b.dataset.i)].name }, b);
    });
    el.classList.remove('hidden');
    state.overlayOpen = true;
    document.exitPointerLock?.();
  }

  function close() {
    if (el.classList.contains('hidden')) return;
    el.classList.add('hidden');
    state.overlayOpen = false;
  }

  $('#report-close').onclick = close;
  $('#report-appeal-go').onclick = (e) => {
    const note = $('#report-appeal').value.trim();
    if (!note) { errEl.textContent = 'Explique en quelques mots ce que tu contestes.'; return; }
    send({ kind: 'appel', note }, e.currentTarget);
  };
  el.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') close();
  });

  return { open, close, isOpen: () => !el.classList.contains('hidden') };
}
