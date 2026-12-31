// LE TÉLÉPHONE PLIABLE (28/12/2026, idée de Polo) — trois tenues :
//   petit : plié, dans la main droite (le GPS, un appel) ; bas : ouvert, à plat devant soi, on marche, on parle, on voit
//   les gens ; haut : ouvert, il prend l'écran. L'objet et les mains : player/pliable.js ; la page HTML est calée sur le
//   verre. Mains prises (arme, volant, vol, arène) : la même page, à plat sur l'écran, sans l'objet.
// Applications : la carte (ui/map.js, déplacée ici), le crew (qui est en ligne, où, l'appeler), des raccourcis. Appels :
// sonnerie par le serveur (server/src/telephone.js), voix par player/voice.js, « Rejoindre » = GPS vers quelqu'un qui bouge.
import { createClaudeTel } from './claudeTel.js';
import './telephone.css';
import * as net from '../net.js';
import { state } from '../state.js';
import { audio, getAudioGraph } from '../audio.js';
import { creerPliable, PROPORTION, TEL } from '../player/pliable.js';
import { EQ_TELEPHONE } from '../player/enginCodes.js';
import { QUARTIER, quartierAt } from '../../../shared/quartiers.js';
import { duree, lieuDemande, memeMonde, metres } from '../../../shared/telephone.js';

const SILENCE = 'lyon_tel_silence', APPLIS = { accueil: 'Accueil', carte: 'Carte', crew: 'Mon crew', claude: 'Claude' };
const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createTelephone(ctx, { camera, controls, carte, voice, getPos, colorOf, toast, raccourcis = [], occupe = () => false, isTouch = false }) {
  const tel = creerPliable(camera); let mode = 'range', appli = 'accueil', appel = null, entrant = null, en3d = false, membres = null, plat = false;
  const grand = el(`<div id="tel" class="tel hidden"><header><button data-a="accueil" aria-label="Accueil">⌂</button><time data-noi18n></time><b class="tel-titre"></b><button class="tel-pose" aria-label="Baisser ou lever le téléphone"></button><button data-a="fermer" aria-label="Ranger le téléphone">✕</button></header>
    <section class="tel-appel hidden"></section><main><div class="tel-app" data-app="accueil"><div class="tel-grille"></div></div><div class="tel-app" data-app="carte"></div><div class="tel-app" data-app="crew"></div><div class="tel-app" data-app="claude"></div></main></div>`);
  const mini = el('<div id="tel-mini" class="tel hidden"><header><time data-noi18n></time><button data-a="ouvrir" aria-label="Ouvrir en grand">⤢</button><button data-a="fermer" aria-label="Ranger le téléphone">✕</button></header><section class="tel-appel hidden"></section><main class="tel-gps"></main></div>');
  document.body.append(grand, mini);
  const $ = (q, r = grand) => r.querySelector(q), page = (a) => $(`.tel-app[data-app="${a}"]`), silencieux = () => { try { return localStorage.getItem(SILENCE) === '1'; } catch { return false; } };

  // ---------- accueil ----------
  const icones = [{ emoji: '💬', nom: 'Claude', run: () => montrer('claude') }, { emoji: '🗺️', nom: 'Carte', run: () => montrer('carte') }, { emoji: '📞', nom: 'Mon crew', run: () => montrer('crew') }, { emoji: '🎟️', nom: 'Activités', run: () => { montrer('carte'); carte.activites(); } }, ...raccourcis.map((r) => ({ ...r, run: () => { poser('range'); setTimeout(r.run, 60); } }))];
  for (const i of icones) { const b = el(`<button><i>${i.emoji}</i><span></span></button>`); b.lastChild.textContent = i.nom; b.onclick = i.run; $('.tel-grille').append(b); }

  // ---------- pages ----------
  function montrer(a) {
    if (a !== 'carte') carte.ouvrir(false); appli = a; for (const p of grand.querySelectorAll('.tel-app')) p.classList.toggle('on', p.dataset.app === a);
    $('.tel-titre').textContent = APPLIS[a]; if (a === 'carte') carte.ouvrir(true, page('carte')); if (a === 'crew') { demander(); crew(); } if (a === 'claude') claude.page();
  }
  // ---------- tenue ----------
  const aGps = () => !!mini.querySelector('#guide-hud'), utile = () => aGps() || appel || entrant;
  function poser(m) {
    if (m === 'petit' && !utile()) m = 'range'; if (m === mode) return; const avant = mode; mode = m;
    if ((m === 'haut' || m === 'bas') && avant !== 'haut' && avant !== 'bas') { if (!occupe()) ctx.rangerArme?.(); montrer(appli); }
    if (m !== 'haut' && m !== 'bas' && carte.open) carte.ouvrir(false);
    if (avant === 'haut') state.overlayOpen = false; if (m === 'haut') { state.overlayOpen = true; document.exitPointerLock?.(); }
    $('.tel-pose').textContent = m === 'haut' ? '▾' : '▴'; if (avant === 'range') Object.assign(P, { ...cible(), cy: innerHeight * 1.35, ouv: 0 }); audio.footstepTel?.(); taille = '';
    document.body.classList.toggle('tel-ouvert', m === 'haut' || m === 'bas'); document.body.classList.toggle('tel-haut', m === 'haut'); document.body.classList.toggle('tel-petit', m === 'petit');
  }
  // ---------- place à l'écran : entre le joystick et les boutons ----------
  const P = { cx: 0, cy: 1e4, h: 100, pitch: 0, yaw: 0, ouv: 0 }; let B = null, tB = 0, taille = '', basse = null;
  function bande() { // bord droit libre (les boutons tactiles), relevé une fois par seconde
    const W = innerWidth, H = innerHeight; let d = W - 12, g = isTouch ? W * 0.24 : 12;
    for (const b of document.querySelectorAll('#touch-ui button, .car-pedals button, .moto-btn, .vtt-btn')) { const r = b.getBoundingClientRect(); if (r.width && r.left > W * 0.42 && r.bottom > H * 0.45 && r.top < H - 8) d = Math.min(d, r.left); }
    return { g, d: d - 10 };
  }
  /** la colonne libre à gauche de l'écran : sous les infos (et l'encart de quête), au-dessus des jauges et du joystick */
  let G = null; function gauche() {
    const R = (q) => [...document.querySelectorAll(q)].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height && r.left < innerWidth * 0.3), H = innerHeight;
    const haut = Math.max(8, ...R('#hud-info, #hud-quest').map((r) => r.bottom)), bas = Math.min(H * 0.8, ...R('#hud-xp, #hud-hp, #hud-argent, .touch-stick, #touch-stick').map((r) => r.top).filter((t) => t > haut + 60));
    return { x: Math.max(12, ...R('#hud-info').map((r) => r.left)), a: haut + 8, b: bas - 8 };
  }
  function cible() {
    const W = innerWidth, H = innerHeight, RO = (2 * TEL.l) / TEL.h, RF = TEL.l / TEL.h; B ??= bande();
    if (mode === 'haut') { const h = Math.min(H * 0.96, (W * 0.94) / RO); return { cx: W / 2, cy: H / 2, h, pitch: 0, yaw: 0, ouv: 1 }; }
    if (mode === 'bas') {
      if (plat) { const l = Math.min((B.d - B.g) * 0.96, H * 0.62), h = l / RO; return { cx: Math.max(B.g + l / 2, Math.min(B.d - l / 2, W * 0.5)), cy: H - h / 2 - 8, h, pitch: 0, yaw: 0, ouv: 1 }; }
      const cle = `${B.g | 0}|${B.d | 0}|${W}|${H}|${camera.fov | 0}`; if (basse?.cle === cle) return basse.q; const q = { cx: W * 0.5, cy: H * 0.75, h: H * 0.6, pitch: -0.62, yaw: 0, ouv: 1 };
      for (let i = 0; i < 14; i++) { const m = tel.mesurer(q), k = Math.min((B.d - B.g) / (m.d - m.g), (H * 0.52) / (m.bas - m.haut)); q.h *= k ** 0.5; q.cy += (H - 5 - m.bas) * 0.5; const w = (m.d - m.g) * k; q.cx += (Math.max(B.g + w / 2, Math.min(B.d - w / 2, W / 2)) - (m.d + m.g) / 2) * 0.5; } // (amorti : la taille dépend aussi de la hauteur)
      basse = { cle, q }; return q;
    }
    // AU VOLANT (31/12/2026, Polo : « le téléphone restait devant la F1, très embêtant ») : en haut à gauche, entre les infos et les jauges, jamais sur la route
    if (mode === 'petit' && controls.vehicle) {
      G ??= gauche(); const h = Math.max(120, Math.min(232, H * 0.42, G.b - G.a)), l = h * RF; return { cx: G.x + l / 2, cy: G.a + h / 2, h, pitch: 0, yaw: 0, ouv: 0 };
    }
    const h = Math.min(262, H * 0.56), l = h * RF, x = Math.min(W * 0.62 - l / 2, B.d - l - 4), bas = x > W * 0.36;
    return { cx: bas ? x + l / 2 : W * 0.5, cy: mode === 'range' ? H * 1.4 : bas ? H - h / 2 - 8 : 76 + h / 2, h, pitch: -0.14, yaw: 0.06, ouv: 0 };
  }
  function image(dt) {
    if ((tB -= dt) < 0) { tB = 1; B = bande(); G = null; } const v = controls.vehicle, C = cible(), libre = !occupe() && !v && !controls.flying && !state.weaponEquipped && !state.tagMode && !ctx.hideSelfBody && !ctx.armsHold;
    if (en3d && state.weaponEquipped && mode !== 'petit' && mode !== 'range') { poser('petit'); return; } // une arme sort : il se range
    plat = !libre; const k = 1 - Math.exp(-dt * 11); for (const c of ['cx', 'cy', 'h', 'pitch', 'yaw']) P[c] += (C[c] - P[c]) * k; P.ouv += Math.sign(C.ouv - P.ouv) * Math.min(Math.abs(C.ouv - P.ouv), dt * 3.4);
    const dehors = mode === 'range' && P.cy > innerHeight * 1.2; en3d = libre && !dehors; tel.visible = en3d; state.telEq = mode !== 'range' && !v && !controls.flying ? EQ_TELEPHONE : 0;
    const ouvert = P.ouv > 0.5, pret = mode !== 'range' && (ouvert ? P.ouv > 0.985 && C.ouv === 1 : P.ouv < 0.015 && C.ouv === 0), D = ouvert ? grand : mini; if (en3d) { tel.placer(P); tel.allumer(pret ? 0 : 1); }
    grand.classList.toggle('hidden', !(pret && ouvert)); mini.classList.toggle('hidden', !(pret && !ouvert) || (mode === 'petit' && state.overlayOpen)); if (!pret) return; // (un panneau ouvert : il passe derrière)
    // page : à l'échelle de l'écran levé ; plus petite (donc écrite plus gros) quand il est tenu bas
    const h = Math.round(mode === 'bas' ? Math.max(210, C.h * 0.8) : mode === 'haut' ? C.h * 0.955 : Math.max(196, C.h * 0.94)), l = Math.round(h * (ouvert ? PROPORTION.ouvert : PROPORTION.ferme)), t = `${mode}${l}x${h}`;
    if (t !== taille) { taille = t; D.style.width = `${l}px`; D.style.height = `${h}px`; if (carte.open) carte.resize(); }
    for (const e of [grand, mini]) e.classList.toggle('plat', plat);
    if (plat) { const q = C.h / h * 0.955; D.style.transform = `translate(${(C.cx - (l * q) / 2).toFixed(1)}px, ${(C.cy - (h * q) / 2).toFixed(1)}px) scale(${q.toFixed(3)})`; } else D.style.transform = tel.calage(l, h);
  }

  // ---------- crew ----------
  let tListe = 0; const demander = () => { tListe = 0; net.send({ t: 'tel', a: 'liste' }); };
  const ou = (id) => { const p = getPos(id), moi = controls.position; if (!p) return { txt: '…' }; if (!memeMonde(p)) return { txt: 'dans les Alpes', loin: true }; const q = QUARTIER[quartierAt(p.x, p.z)], d = Math.hypot(p.x - moi.x, p.z - moi.z); return { p, d, txt: `${Math.max(Math.abs(p.x), Math.abs(p.z)) < 3600 && q ? q.nom + ' · ' : ''}${metres(d)}` }; };
  function crew() {
    const A = page('crew'), c = ctx.quartiers?.crewInfo?.(); if (!A.classList.contains('on')) return;
    if (!c) { A.innerHTML = '<p>Tu n’as pas encore de quartier. Choisis le tien : ses membres seront dans ton répertoire.</p><button class="tel-gros">🏴 Choisir mon quartier</button>'; A.lastChild.onclick = () => { poser('range'); setTimeout(() => ctx.quartiers?.open(), 60); }; return; }
    const L = (membres ?? []).map((m) => ({ id: m[0], nom: m[1], pris: m[2], ...ou(m[0]) })).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9)), haut = A.scrollTop;
    A.innerHTML = `<div class="tel-crew"><b style="color:${c.couleur}">🏴 ${esc(c.nom)}</b><button class="tel-tous"${L.length ? '' : ' disabled'}>📞 Tout le monde</button></div><ul></ul><label><input type="checkbox"> Ne pas me déranger</label>`; const ul = $('ul', A);
    if (!L.length) ul.innerHTML = `<li class="tel-vide">${membres ? 'Personne d’autre de ton quartier n’est en ligne.' : 'Je cherche…'}</li>`;
    for (const m of L) {
      const li = el(`<li><i style="background:#${(colorOf(m.id) ?? 0x5a6b7c).toString(16).padStart(6, '0')}">${esc([...m.nom.replace(/^\P{L}+/u, '')][0] ?? '?')}</i><span><b data-noi18n>${esc(m.nom)}</b><small>${esc(m.txt)}${m.pris ? ' · au téléphone' : ''}</small></span><button aria-label="Rejoindre">🧭</button><button aria-label="Appeler"${m.pris ? ' disabled' : ''}>📞</button></li>`), [r, a] = li.querySelectorAll('button');
      r.onclick = () => rejoindre(m.id, m.nom); a.onclick = () => appeler(m.id); ul.append(li);
    }
    $('.tel-tous', A).onclick = () => appeler('crew'); const s = $('input', A); s.checked = silencieux(); s.onchange = () => { try { localStorage.setItem(SILENCE, s.checked ? '1' : '0'); } catch { /* */ } }; A.scrollTop = haut;
  }
  // ---------- rejoindre quelqu'un qui bouge ----------
  function rejoindre(id, nom) {
    const o = ou(id); if (!o.p) { toast(o.loin ? `🏔️ ${nom} est dans les Alpes : prends le train ou la route pour l’y retrouver.` : `Je ne sais pas encore où est ${nom}, réessaie dans un instant.`); return; }
    if (appel?.dans.some(([i]) => i === id)) net.send({ t: 'tel', a: 'rejoint', to: id });
    const v = ctx.voyages?.vers(o.p.x, o.p.z); if (v && o.d > 3000) { poser('petit'); ctx.voyages.aller(v); return; }
    ctx.guide?.go({ x: o.p.x, z: o.p.z, label: nom, phone: true, suivre: () => { const p = getPos(id); return memeMonde(p) ? p : null; } }); toast(`🧭 En route vers ${nom}`); poser('petit'); cartes();
  }
  // ---------- appels ----------
  function appeler(to) { if (!appel) { const n = to === 'crew' ? 'Ton crew' : membres?.find((m) => m[0] === to)?.[1] ?? '…'; appel = { n: 0, dans: [], sonne: [[to, n]], t0: 0, muet: false }; } net.send({ t: 'tel', a: 'appel', to }); cartes(); }
  function repondre(oui) { if (!entrant) return; const e = entrant; entrant = null; if (oui) { appel = { n: e.n, dans: [], sonne: [], t0: 0, muet: false }; net.send({ t: 'tel', a: 'ok' }); } else net.send({ t: 'tel', a: 'non' }); cartes(); if (!oui && mode === 'petit') { const p = mode; mode = ''; poser(p); } }
  function raccrocher(dire = true) { if (!appel && !entrant) return; if (dire) net.send({ t: 'tel', a: 'fin' }); appel = entrant = null; voice.enAppel([]); audio.tel?.('raccroche', 0.4); cartes(); if (mode === 'petit') { mode = ''; poser('petit'); } }
  function cartes() { // la carte d'appel, sur les deux écrans
    for (const [D, petit] of [[$('.tel-appel'), false], [$('.tel-appel', mini), true]]) {
      const la = !!(appel || entrant); D.classList.toggle('hidden', !la); mini.classList.toggle('en-appel', la); if (!la) continue; D.innerHTML = '';
      if (entrant) {
        D.append(el(`<div class="tel-qui"><i>📞</i><span><b data-noi18n>${esc(entrant.nom)}</b><small>${entrant.crew ? 'appelle tout le crew' : 't’appelle'}</small></span></div>`), el('<div class="tel-btns"><button class="oui">Répondre</button><button class="non">Refuser</button></div>'));
        $('.oui', D).onclick = () => repondre(true); $('.non', D).onclick = () => repondre(false); if (!isTouch) D.append(el('<small class="tel-touches">7 répondre · 8 refuser</small>')); continue;
      }
      const suivi = petit && ctx.guide?.active?.suivre, autres = appel.dans.filter(([i]) => i !== ctx.monId?.()), en = autres.length > 0;
      D.append(el(`<div class="tel-qui"><i>${en ? '🟢' : '📞'}</i><span><b data-noi18n>${esc((en ? autres : appel.sonne).map((x) => x[1]).slice(0, 3).join(', ') || '…')}</b><small class="tel-temps">${en ? '' : 'ça sonne…'}</small></span></div>`));
      const b = el(`<div class="tel-btns"><button class="muet${appel.muet ? ' on' : ''}" aria-label="Couper mon micro">${appel.muet ? '🔇' : '🎤'}</button><button class="rej${suivi ? ' hidden' : ''}"${en ? '' : ' disabled'}>🧭 Rejoindre</button><button class="non" aria-label="Raccrocher">✕</button></div>`); D.append(b);
      $('.muet', b).onclick = () => { appel.muet = !appel.muet; voice.enAppel(autres.map((x) => x[0]), appel.muet); cartes(); }; $('.non', b).onclick = () => raccrocher();
      $('.rej', b).onclick = () => { const p = autres.map(([i, n]) => ({ i, n, d: ou(i).d ?? 1e9 })).sort((x, y) => x.d - y.d)[0]; if (p) rejoindre(p.i, p.n); };
    }
  }
  const POURQUOI = { refuse: (n) => `📞 ${n ?? 'Ton correspondant'} ne peut pas répondre.`, absent: (n) => (n ? `📞 ${n} ne répond pas.` : '📞 Personne ne répond.'), occupe: (n) => `📞 ${n ?? 'Tout le monde'} est déjà en ligne.`, parti: (n) => (n ? `📞 ${n} a raccroché.` : null), raccroche: () => null, sanscrew: () => '🏴 Choisis d’abord ton quartier : on appelle les gens de son crew.' };
  net.on('tel', (m) => {
    if (m.a === 'liste') { membres = m.l; crew(); }
    else if (m.a === 'sonne') { if (silencieux()) { net.send({ t: 'tel', a: 'non' }); toast(`📵 ${m.nom} a essayé de t’appeler.`); return; } entrant = m; if (mode === 'range') poser('petit'); cartes(); sonnerie(true); }
    else if (m.a === 'etat') { const A = appel ??= { t0: 0, muet: false }; const avant = A.dans?.length ?? 0; Object.assign(A, { n: m.n, dans: m.dans, sonne: m.sonne }); if (m.dans.length > 1 && !A.t0) { A.t0 = performance.now(); audio.tel?.('decroche', 0.3); } if (mode === 'range') poser('petit'); if (m.dans.length !== avant) voice.enAppel(m.dans.map((x) => x[0]).filter((i) => i !== ctx.monId?.()), A.muet).then((ok) => { if (ok === false && appel === A) { A.muet = true; cartes(); } }); cartes(); }
    else if (m.a === 'info') { const t = POURQUOI[m.m]?.(m.nom); if (t) toast(t); if (['occupe', 'absent', 'sanscrew'].includes(m.m) && appel && !appel.n) raccrocher(false); }
    else if (m.a === 'fini') { if (entrant) toast(m.m === 'manque' ? `📵 Appel manqué de ${entrant.nom}.` : `📵 ${entrant.nom} a raccroché.`); raccrocher(false); }
    else if (m.a === 'rejoint') { const o = ou(m.de); toast(`🧭 ${m.nom} te rejoint${o.d ? ` (${metres(o.d)})` : ''}. Reste dans le coin !`); }
  });
  // sonnerie (quatre notes de marimba, à nous) et tonalité d'attente française (440 Hz, 1,5 s sur 5 s)
  let tSon = 0; const note = (f, t, d, v, type = 'sine') => { const { ctx: ac, master } = getAudioGraph(), o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, ac.currentTime + t); g.gain.linearRampToValueAtTime(v, ac.currentTime + t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, ac.currentTime + t + d); o.connect(g).connect(master); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + d + 0.05); };
  function sonnerie(maintenant) { try { if (maintenant) tSon = 0; [659, 784, 988, 784, 1175].forEach((f, i) => { note(f, i * 0.17, 0.5, 0.11); note(f * 4, i * 0.17, 0.09, 0.03); }); navigator.vibrate?.([180, 90, 180]); } catch { /* pas de son */ } }
  function tonalite() { try { note(440, 0, 1.5, 0.03); } catch { /* pas de son */ } }

  // ---------- boutons, touches ----------
  for (const D of [grand, mini]) { D.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'accueil') montrer('accueil'); else if (a === 'ouvrir') poser('haut'); else if (a === 'fermer') fermer(); }); for (const t of ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'wheel', 'mousedown']) D.addEventListener(t, (e) => e.stopPropagation(), { passive: true }); }
  $('.tel-pose').onclick = () => poser(mode === 'haut' ? 'bas' : 'haut');
  const header = $('header'); let y0 = null; header.addEventListener('pointerdown', (e) => { y0 = e.clientY; }); addEventListener('pointerup', (e) => { if (y0 == null) return; const d = e.clientY - y0; y0 = null; if (d > 34) poser(mode === 'haut' ? 'bas' : 'petit'); else if (d < -34) poser('haut'); }); // glisser la barre : baisser, lever
  function fermer() { if (mode === 'petit' && aGps() && !appel && !entrant) ctx.guide?.stop(); if (mode === 'petit') poser('range'); else poser('petit'); }
  let tenu = 0; const ecrit = () => state.chatOpen || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '');
  addEventListener('keydown', (e) => {
    if (ecrit()) return; if (e.code === 'Digit8' && entrant) { e.stopImmediatePropagation(); return repondre(false); }
    if (e.code === 'Escape' && mode === 'haut') { e.stopImmediatePropagation(); return fermer(); } if (e.code !== 'Digit7' || e.repeat || (state.overlayOpen && mode !== 'haut')) return;
    e.stopImmediatePropagation(); if (entrant) return repondre(true); tenu = setTimeout(() => { tenu = 0; poser('range'); }, 380);
  }, true);
  addEventListener('keyup', (e) => { if (e.code !== 'Digit7' || !tenu) return; clearTimeout(tenu); tenu = 0; poser(mode === 'haut' ? 'bas' : 'haut'); }, true);

  // Claude (ui/claudeTel.js) : sa page, et ce qu'il sait ouvrir d'ici
  const ouvrirApp = (nom) => { const x = raccourcis.find((q) => q.nom === nom); return x && (() => { poser('range'); setTimeout(x.run, 60); }); };
  const faire = Object.fromEntries(Object.entries({ banque: ouvrirApp('Banque'), photo: ouvrirApp('Photo'), quartiers: ouvrirApp('Quartiers'), tomber: ouvrirApp('Où tomber ?'), classements: ouvrirApp('Classements'), activites: () => { if (mode !== 'haut') poser('haut'); montrer('carte'); carte.activites(); }, crew: () => { if (mode === 'range') { appli = 'crew'; poser('bas'); } else montrer('crew'); appeler('crew'); } }).filter(([, f]) => f));
  const claude = createClaudeTel(ctx, { faire, position: () => controls.position, tel: { page: () => page('claude'), poser, montrer, mode: () => mode, appli: () => appli } });

  let t1 = 0;
  ctx.updatables.push((dt) => {
    if (mode === 'range' && !entrant && P.cy > innerHeight * 1.3) { if (tel.visible) { tel.visible = false; en3d = false; grand.classList.add('hidden'); mini.classList.add('hidden'); } if (state.telEq) state.telEq = 0; return; }
    if (state.tournage || state.killcam || state.photoMode) { tel.visible = false; grand.classList.add('hidden'); mini.classList.add('hidden'); return; }
    if (mode === 'haut' && !state.overlayOpen) state.overlayOpen = true; image(Math.min(dt, 0.05));
    if ((t1 += dt) < 0.5) return; tSon += t1; t1 = 0; const h = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); for (const t of document.querySelectorAll('.tel time')) t.textContent = h;
    if (appel?.t0) for (const t of document.querySelectorAll('.tel-temps')) t.textContent = duree(performance.now() - appel.t0);
    if (entrant && tSon >= 2.6) { tSon = 0; sonnerie(); } else if (appel && !appel.t0 && tSon >= 5) { tSon = 0; tonalite(); }
    if (appli === 'crew' && (mode === 'haut' || mode === 'bas') && ++tListe > 5) demander(); if (mode === 'petit' && !utile()) poser('range');
  });

  return ctx.telephone = {
    poser, montrer, appeler, repondre, raccrocher, rejoindre, get mode() { return mode; }, get en3d() { return en3d; }, get appel() { return appel; }, get entrant() { return entrant; }, etat: P, objet: tel,
    /** la carte (touche M, menu) : téléphone levé sur la carte ; false : il se replie */
    carte(oui = !(mode === 'haut' && appli === 'carte')) { if (!oui) return fermer(); appli = 'carte'; if (mode === 'haut' || mode === 'bas') { if (!carte.open) montrer('carte'); poser('haut'); } else poser('haut'); },
    basculer: () => (entrant ? poser('petit') : mode === 'haut' ? fermer() : poser('haut')),
    /** le bandeau du guidage s'installe sur le petit écran (world/guide.js) ; rend faux s'il n'y est pas */
    gps(hud, oui) {
      const la = hud.parentElement === $('.tel-gps', mini); if (oui && !la) { $('.tel-gps', mini).append(hud); if (mode === 'range') poser('petit'); } else if (!oui && la) { document.body.append(hud); if (mode === 'petit') { mode = ''; poser('petit'); } }
      return oui;
    },
    /** un passant montre un endroit sur ton téléphone : il s'ouvre bas, la carte glisse, l'épingle tombe, le GPS part */
    lieuDemande: (texte) => { const p = lieuDemande(texte, ctx.pois ?? []); return p && { id: p.id, nom: p.nom, x: p.x, z: p.z, label: `${p.emoji ?? '📍'} ${p.nom}`, m: Math.hypot(p.x - controls.position.x, p.z - controls.position.z) }; },
    async montrerLieu(L) {
      if (mode !== 'haut') { appli = 'carte'; if (mode === 'bas') montrer('carte'); else poser('bas'); } else if (appli === 'claude') { montrer('carte'); poser('bas'); } await new Promise((r) => setTimeout(r, 700)); if (!carte.open) return;
      if (!await carte.voler({ x: L.x, z: L.z, label: L.label, gpsId: `poi:${L.id}` })) return; await new Promise((r) => setTimeout(r, 1500)); if (mode === 'range' || !carte.open || ctx.voyages?.vers(L.x, L.z)) return;
      ctx.guide?.go({ x: L.x, z: L.z, label: L.nom, phone: true }); toast(`🧭 Guidage : ${L.label}`); poser('petit');
    },
  };
}
