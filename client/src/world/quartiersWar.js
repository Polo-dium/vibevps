// GUERRE DES QUARTIERS — côté client (règles : server/src/territory.js).
// - Bandeau discret quand on change de quartier (nom, crew qui le tient).
// - Calque de la carte (M) : chaque quartier teinté à la couleur du crew qui
//   le tient, noms aux centres, couronne du « Roi de Lyon ».
// - Panneau « Quartiers » (bouton de la carte, touche ; ou menu ☰) : choix
//   de son crew (une fois par semaine), qui tient quoi, classement.
// État : GET /api/quartiers au démarrage puis message `qz` (diffusé à chaque
// changement de propriétaire, recalculé au plus toutes les 3 s).
import { QUARTIERS, QUARTIER, quartierAt } from '../../../shared/quartiers.js';
import { vol } from '../render/instlod.js';
import { state, apiFetch } from '../state.js';

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RIVES = { o: 'Rive droite de la Saône', p: 'Presqu’île et Croix-Rousse', e: 'Rive gauche du Rhône' };

// où se trouve le panneau : menu ☰ en tactile, carte M au clavier
const WHERE = globalThis.matchMedia?.('(pointer: coarse)').matches ? 'menu ☰ → SOCIAL' : 'carte M → QUARTIERS';

export function createQuartiersWar(ctx, { net, ui, controls }) {
  let qs = { o: {}, s: {}, m: {}, k: null };
  let myCrew = null;
  ctx.myCrew = () => myCrew; // (carte : rendez-vous partagé avec son crew)
  let here = undefined;

  apiFetch('/quartiers').then((s) => { qs = s; refresh(); }).catch(() => {});
  apiFetch('/me').then((me) => { myCrew = me.crew ?? null; refresh(); maybeNudge(); }).catch(() => {});
  net.on('qz', (msg) => {
    const before = qs.o ?? {};
    qs = msg;
    // prise ou perte d'un quartier qui concerne son crew : on le dit
    for (const q of QUARTIERS) {
      const a = before[q.id] ?? null, b = msg.o?.[q.id] ?? null;
      if (a === b || !myCrew) continue;
      if (b === myCrew) ui.toast(`🏴 Ton crew ${QUARTIER[myCrew].nom} prend ${q.nom} !`);
      else if (a === myCrew) ui.toast(`⚠️ ${q.nom} est tombé aux mains de ${b ? QUARTIER[b].nom : 'personne'} !`);
    }
    refresh();
  });

  // --- Bandeau d'entrée de quartier ------------------------------------------------
  const banner = document.createElement('div');
  banner.id = 'qz-banner';
  document.body.appendChild(banner);
  let bannerT = null;
  function showBanner(id) {
    const q = QUARTIER[id];
    if (!q) { banner.classList.remove('on'); return; }
    const owner = qs.o?.[id];
    const tenu = owner
      ? `tenu par <b style="color:${QUARTIER[owner].couleur}">${esc(QUARTIER[owner].nom)}</b>${owner === myCrew ? ' (ton crew : XP × 1,5)' : ''}`
      : '<i>à prendre</i>';
    banner.innerHTML = `<span class="qz-dot" style="background:${q.couleur}"></span><b>${esc(q.nom)}</b> · ${tenu}`;
    banner.classList.add('on');
    clearTimeout(bannerT);
    bannerT = setTimeout(() => banner.classList.remove('on'), 4200);
  }
  let checkT = 0;
  function update(dt) {
    checkT -= dt;
    if (checkT > 0) return;
    checkT = 0.5;
    const p = controls.position;
    const id = ctx.ville || ctx.inHiFi || ctx.inPocket?.(p.x, p.z) ? null : quartierAt(p.x, p.z); // pas de quartiers lyonnais en montagne
    if (id !== here) {
      const first = here === undefined;
      here = id;
      if (!first && id && !state.overlayOpen && !(vol.h > 250)) showBanner(id); // (d'avion on en traverse un par seconde)
    }
  }

  // --- Calque de la carte ------------------------------------------------------------
  // Grille de quartiers calculée une fois (cellules de 24 unités), teintée à
  // chaque dessin selon le propriétaire.
  let grid = null;
  const CELL = 24;
  function buildGrid(B) {
    grid = [];
    for (let z = -B; z < B; z += CELL) {
      for (let x = -B; x < B; x += CELL) {
        const id = quartierAt(x + CELL / 2, z + CELL / 2);
        if (id) grid.push([x, z, id]);
      }
    }
  }
  const hexA = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  };
  (ctx.mapUnderlays ??= []).push((g, sx, sz, view) => {
    if (ctx.ville) return; // (hors de Lyon : pas de quartiers)
    if (!grid) buildGrid((ctx.worldBound ?? 1000) + 10);
    const w = Math.max(1, sx(CELL) - sx(0)) + 0.6;
    for (const [x, z, id] of grid) {
      const owner = qs.o?.[id];
      g.fillStyle = owner ? hexA(QUARTIER[owner].couleur, 0.24) : 'rgba(255,255,255,0.025)';
      g.fillRect(sx(x), sz(z), w, w);
    }
  });
  (ctx.mapOverlays ??= []).push((g, sx, sz, view, pris = []) => {
    if (ctx.ville) return;
    g.textAlign = 'center';
    for (const q of QUARTIERS) {
      const owner = qs.o?.[q.id];
      const X = sx(q.x), Z = sz(q.z);
      g.font = '700 11px system-ui, sans-serif';
      g.fillStyle = 'rgba(8,12,18,0.75)';
      const label = `${qs.k && owner === qs.k ? '👑 ' : ''}${q.nom}`;
      const tw = g.measureText(label).width + 10;
      if (pris.some((r) => X - tw / 2 < r[2] && X + tw / 2 > r[0] && Z - 9 < r[3] && Z + 5 > r[1])) continue; // (le nom d'un grand lieu est écrit là)
      g.fillRect(X - tw / 2, Z - 9, tw, 14);
      g.fillStyle = owner ? QUARTIER[owner].couleur : '#9aa6b8';
      g.fillText(label, X, Z + 2);
      if (q.id === myCrew) {
        g.strokeStyle = q.couleur;
        g.lineWidth = 1.5;
        g.strokeRect(X - tw / 2 - 1.5, Z - 10.5, tw + 3, 17);
      }
    }
  });

  // --- Panneau ---------------------------------------------------------------------------
  const el = document.createElement('div');
  el.className = 'overlay hidden';
  el.id = 'qz-panel';
  el.innerHTML = `<div class="panel qz-panel">
    <h2>🏴 GUERRE DES QUARTIERS</h2>
    <p class="sub" id="qz-me"></p>
    <details class="qz-help"><summary>Comment ça marche ?</summary><p class="qz-rules">Tes tags pèsent pour ton quartier là où tu les poses. Un quartier appartient au crew qui y pèse le plus :
      chaque joueur compte (4 points max par joueur et par quartier), les tags s’effacent de moitié tous les 3 jours,
      et ton quartier d’origine compte × 1,5 quand tu le défends. Dans un quartier tenu par ton crew : XP × 1,5 et tes tags
      résistent à 7 balles au lieu de 4. Le crew qui tient le plus de quartiers est 👑 Roi de Lyon.</p></details>
    <div id="qz-rank"></div>
    <div id="qz-list"></div>
    <div class="err" id="qz-err"></div>
    <div style="text-align:right"><button class="ghost" id="qz-close">Fermer (Échap)</button></div>
  </div>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s);

  function refresh() {
    if (el.classList.contains('hidden')) return;
    $('#qz-me').innerHTML = myCrew
      ? `Ton crew : <b style="color:${QUARTIER[myCrew].couleur}">${esc(QUARTIER[myCrew].nom)}</b>`
      : '<b>Rejoins un crew</b> : touche « Rejoindre » à côté de ton quartier (ou de celui que tu veux défendre). Tes tags compteront pour lui. Un changement par semaine.';
    // classement : quartiers tenus par crew
    const held = {};
    for (const c of Object.values(qs.o ?? {})) held[c] = (held[c] ?? 0) + 1;
    const rank = Object.entries(held).sort((a, b) => b[1] - a[1]).slice(0, 5);
    $('#qz-rank').innerHTML = rank.length
      ? `<div class="qz-rank">${rank.map(([c, n], i) => `<span style="color:${QUARTIER[c].couleur}">${i === 0 && qs.k === c ? '👑' : `${i + 1}.`} ${esc(QUARTIER[c].nom)} <b>${n}</b></span>`).join('')}</div>`
      : '<p class="sub">Aucun quartier n’est encore tenu : à vos bombes !</p>';
    let html = '';
    for (const r of ['o', 'p', 'e']) {
      html += `<h3 class="qz-rive">${RIVES[r]}</h3>`;
      for (const q of QUARTIERS.filter((x) => x.rive === r)) {
        const owner = qs.o?.[q.id];
        const sc = (qs.s?.[q.id] ?? []).map(([c, v]) => `<span style="color:${QUARTIER[c]?.couleur}">${esc(QUARTIER[c]?.nom ?? c)} ${v}</span>`).join(' · ');
        html += `<div class="qz-row${q.id === myCrew ? ' mine' : ''}">
          <span class="qz-dot" style="background:${q.couleur}"></span>
          <span class="qz-name">${esc(q.nom)}<small>${qs.m?.[q.id] ?? 0} membre(s)</small></span>
          <span class="qz-own">${owner ? `tenu par <b style="color:${QUARTIER[owner].couleur}">${esc(QUARTIER[owner].nom)}</b>` : '<i>libre</i>'}${sc ? `<small>${sc}</small>` : ''}</span>
          ${q.id === myCrew ? '<span class="qz-tag">MON CREW</span>' : `<button data-q="${q.id}">Rejoindre</button>`}
        </div>`;
      }
    }
    $('#qz-list').innerHTML = html;
    $('#qz-list').querySelectorAll('button[data-q]').forEach((b) => {
      b.onclick = async () => {
        const q = QUARTIER[b.dataset.q];
        if (myCrew && !confirm(`Quitter ${QUARTIER[myCrew].nom} pour ${q.nom} ? (un changement par semaine)`)) return;
        $('#qz-err').textContent = '';
        try {
          await apiFetch('/me/crew', { method: 'POST', body: JSON.stringify({ crew: q.id }) });
          myCrew = q.id;
          ui.toast(`🏴 Bienvenue dans le crew ${q.nom} ! Tague pour ton quartier.`);
          refresh();
        } catch (err) { $('#qz-err').textContent = err.message; }
      };
    });
  }

  function open() {
    if (state.overlayOpen && el.classList.contains('hidden')) ctx.closeMap?.();
    if (state.overlayOpen && el.classList.contains('hidden')) return;
    el.classList.remove('hidden');
    state.overlayOpen = true;
    document.exitPointerLock?.();
    refresh();
  }
  function close() {
    if (el.classList.contains('hidden')) return;
    el.classList.add('hidden');
    state.overlayOpen = false;
  }
  $('#qz-close').onclick = close;
  el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });

  // Rappel unique si le joueur n'a pas encore de crew
  function maybeNudge() {
    if (myCrew) return;
    setTimeout(() => {
      if (!myCrew) ui.toast(`🏴 Guerre des quartiers : choisis ton crew (${WHERE}) pour que tes tags comptent !`);
    }, 45_000);
  }

  // Réponse du serveur à un tag posé
  function onTagSaved(res) {
    if (!res?.quartier || !QUARTIER[res.quartier]) return;
    if (!res.crew) ui.toast(`🎨 Tag à ${QUARTIER[res.quartier].nom} — rejoins un crew (${WHERE}) pour qu’il compte !`);
    else if (res.bonus) { ctx.policeQuartier?.complice(); ui.toast(`🏴 +XP × 1,5 : ${QUARTIER[res.quartier].nom} est à ton crew`); }
  }

  return {
    update, open, close, isOpen: () => !el.classList.contains('hidden'), onTagSaved, get crew() { return myCrew; },
    tenu: (q) => qs.o?.[q] ?? null, // le crew qui tient ce quartier (policeQuartier.js)
    crewInfo: () => (myCrew ? QUARTIER[myCrew] : null), // menu ☰ → Social
  };
}
