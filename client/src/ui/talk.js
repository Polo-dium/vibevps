// Conversation libre avec un PNJ : panneau de dialogue, réponses de Claude
// (serveur /api/npc/talk), voix Piper si le serveur l'a, sinon synthèse du
// navigateur. Sans clé API côté serveur, ctx.talkTo renvoie false et les PNJ
// gardent leurs répliques fixes.
import { state, apiFetch } from '../state.js';
import { EN } from '../i18n.js';
import { audio, getAudioGraph } from '../audio.js';
import { rainAmount } from '../world/weather.js';
import { emotionA } from '../../../shared/emotions.js';
import { phrases } from '../../../shared/phrases.js';
import { BONJOURS } from '../../../shared/pnj-textes.js';
import { lieuxProches, ordre } from '../../../shared/claude-tel.js';
import { recoller, choisir, corriger, finie } from '../../../shared/micro.js';
import { enveloppe, rythme, retardAudio } from '../voixSignal.js';
import { recevoirFlux } from '../voixFlux.js';

// Repli speechSynthesis : une hauteur de voix par PNJ
const PITCH = { marchande: 1.15, patron: 0.6, patronne: 1.25, marchand: 0.9, bouquiniste: 0.7, guide: 1.2, guignol: 1.1, conducteur: 0.75, supporter: 1.0, claude: 0.95 };

// Reconnaissance vocale NATIVE (Chrome Android/PC, Safari) : texte en direct,
// rien à envoyer au serveur. Sinon repli whisper.cpp (/api/stt).
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

const TACTILE = !!window.matchMedia?.('(pointer: coarse)').matches;
// Écoute CONTINUE sur ordinateur (c'est nous qui jugeons la phrase finie, au silence) ;
// sur Android elle répète tout, sur iOS elle ne rend rien : une phrase à la fois, qu'on relance.
const CONTINU = !TACTILE && !/Android|iPhone|iPad/i.test(navigator.userAgent);
const SILENCE = 1100, SILENCE_SUSPENS = 2600, ECOUTE_MAX = 25000; // ms
// banc : `?voixtest` fait comme si l'IA du serveur était là (la barre du mode voix s'affiche sans clé)
const BANC_VOIX = new URLSearchParams(location.search).has('voixtest');

export function createTalk(ctx) {
  let available = BANC_VOIX, sttOn = false;
  const canRecord = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  // Mode conversation (micro natif) : on parle, le PNJ répond à voix haute,
  // puis le micro se rouvre tout seul. Mémorisé d'une conversation à l'autre.
  let handsFree = false;
  try { handsFree = !!SR && localStorage.getItem('lyon_talk_voice') === '1'; } catch { /* stockage indisponible */ }
  apiFetch('/npc/status').then((s) => {
    available = !!s.ai || BANC_VOIX;
    sttOn = !!s.stt && canRecord;
    mic.classList.toggle('hidden', !(SR || sttOn));
    voixBtn.classList.toggle('hidden', !(SR && available));
    if (SR || sttOn) input.placeholder = idleHint();
  }).catch(() => {});
  const idleHint = () => (npc?.hote ? (SR || sttOn ? 'Écris, ou touche 🎤' : 'Écris à Claude') : SR
    ? (handsFree ? 'Parle, je t’écoute… (🎤 pour couper la voix)' : 'Dis-lui quelque chose… (Entrée, ou 🎤 / Tab pour parler)')
    : 'Dis-lui quelque chose… (Entrée, ou 🎤 / Tab pour parler)');

  const el = document.createElement('div');
  el.id = 'talk';
  el.className = 'hidden';
  el.innerHTML = `
    <div class="talk-head"><span class="talk-who"></span><span class="talk-ai" title="Les réponses de ce personnage sont générées par une IA (Claude, d’Anthropic). ⚑ sous une réplique pour la signaler. Voix de synthèse : Pocket TTS, Kyutai (CC BY 4.0).">🤖 IA</span><button class="talk-quest hidden" title="Demander une mission">📜 Mission</button><button class="talk-voix hidden" title="Mode voix : lui parler sans ce panneau">🗣️ Voix</button><button class="talk-close" title="Partir (Échap)">✕</button></div>
    <div class="talk-log"></div>
    <div class="talk-acts hidden"></div>
    <div class="talk-gate hidden">
      <p>🤖 Ce personnage te répond grâce à une <b>intelligence artificielle</b> (Claude, d’Anthropic) : ce n’est pas un humain, et il peut se tromper.</p>
      <p>Les dialogues IA sont réservés aux <b>16 ans et plus</b>. Sinon, il te répondra avec ses phrases toutes faites.</p>
      <div class="talk-gate-btns"><button class="talk-gate-yes">J’ai 16 ans ou plus</button><button class="ghost talk-gate-no">Non</button></div>
    </div>
    <form class="talk-form">
      <input type="text" maxlength="240" autocomplete="off" placeholder="Dis-lui quelque chose… (Entrée)">
      <button type="button" class="talk-mic hidden" title="Parler au micro (Tab)">🎤</button>
      <button type="submit">➤</button>
    </form>`;
  document.body.appendChild(el);
  const who = el.querySelector('.talk-who');
  const log = el.querySelector('.talk-log');
  const form = el.querySelector('.talk-form');
  const input = form.querySelector('input');
  const mic = form.querySelector('.talk-mic');
  const questBtn = el.querySelector('.talk-quest');
  const acts = el.querySelector('.talk-acts');

  // VISAGES (world/visages.js) : le personnage à qui l'on parle suit sa voix, te
  // regarde, change de mine. `?visage=dede` : à la place, l'essai du portrait
  // GNM au-dessus du dialogue (un contexte WebGL, rendu une minute après lui).
  const portraitDede = new URLSearchParams(location.search).get('visage') === 'dede';
  const DELAI_PORTRAIT = 60_000;
  let chargement = null, vue = null, niveau = null, repos = 0;
  const gnm = (cur) => portraitDede && cur?.id === 'patron';
  const aVisage = (cur) => !!cur && (gnm(cur) || !!ctx.visages?.[cur.id]);
  const hoteVisage = () => (barOpen ? bar : el);
  function montrerVisage(cur) {
    clearTimeout(repos);
    const essai = !gnm(cur) ? ctx.visages[cur.id]()
      : chargement ??= import('../gnm/portrait.js').then((m) => m.portrait('Dédé', { surPerte: () => { chargement = vue = null; } }));
    essai.then((visage) => {
      if (npc !== cur) return;
      vue = visage;
      vue.montrer(hoteVisage());
      vue.exprimer?.(mine);
      cadrer();
      vue.parler(niveau);
    }).catch(() => { if (chargement === essai) chargement = null; });
  }
  // Le panneau cache le bas de l'image : on tourne le regard une fois pour poser
  // son visage au-dessus (en mode voix rien ne le cache, on ne touche à rien).
  function cadrer() {
    const q = !barOpen && vue?.tete?.(), o = ctx.camera?.position;
    if (!q || !o) return;
    const dx = q.x - o.x, dz = q.z - o.z, d = Math.hypot(dx, dz);
    if (d > 6) return;
    const f = Math.tan((ctx.camera.fov * Math.PI) / 360) / (ctx.camera.zoom || 1);
    ctx.setLook?.(Math.atan2(-dx, -dz), Math.atan2(q.y - o.y, d) - Math.atan(f * 0.52));
  }
  function cacherVisage() {
    vue?.masquer();
    vue = null;
    clearTimeout(repos);
    const essai = chargement;
    if (essai) repos = setTimeout(() => {
      if (chargement !== essai) return;
      chargement = null;
      essai.then((v) => v.liberer()).catch(() => {});
    }, DELAI_PORTRAIT);
  }
  let mine = 'neutre'; // gardée : le visage peut arriver après le début de la réplique
  function exprimer(nom) { mine = nom; vue?.exprimer?.(nom); }
  function animer(fn) {
    niveau = fn;
    vue?.parler(fn);
  }
  let duo = 0; // suite de répliques à deux voix en cours
  let npc = null, busy = false, source = null, numero = 0, paroles = 0;
  // MODE VOIX (18/12/2026, Polo : « lui parler directement, sans la grosse
  // interface avec tout le texte devant ») : avec le micro natif, on parle au
  // personnage comme à quelqu'un — pas de panneau, le jeu continue (regard
  // libre, pas de curseur), juste une petite barre en bas : qui parle, un
  // sous-titre, 🎤 (parler / lui couper la parole), 📝 (le panneau complet,
  // pour lire ou écrire), ✕. On s'éloigne : la conversation s'arrête.
  let compact = !!SR, barOpen = false, speaking = false, relance = 0, depart = null, veille = 0;
  try { if (localStorage.getItem('lyon_talk_compact') === '0') compact = false; } catch { /* */ }
  const bar = document.createElement('div');
  bar.id = 'talk-voix';
  bar.className = 'hidden';
  bar.innerHTML = `
    <div class="tv-etat"><span class="tv-pastille"></span><span class="tv-qui" data-noi18n></span><span class="tv-quoi"></span></div>
    <div class="tv-sub" data-noi18n></div>
    <div class="tv-btns"><button class="tv-mic" title="Parler / lui couper la parole (Tab)">🎤</button><button class="tv-texte" title="Voir le texte, écrire, missions">📝</button><button class="tv-fin" title="Partir (Échap)">✕</button></div>`;
  document.body.appendChild(bar);
  const tvQui = bar.querySelector('.tv-qui'), tvQuoi = bar.querySelector('.tv-quoi'), tvSub = bar.querySelector('.tv-sub');
  const voix = () => handsFree || barOpen;
  function barState() {
    if (!barOpen) return;
    const e = recog ? 'ecoute' : busy ? 'pense' : speaking ? 'parle' : 'repos';
    bar.dataset.etat = e;
    tvQuoi.textContent = e === 'ecoute' ? 'je t’écoute…' : e === 'pense' ? 'réfléchit…' : e === 'parle' ? 'te parle' : (TACTILE ? 'touche 🎤 pour parler' : '🎤 ou Tab pour parler');
  }
  function sousTitre(cls, text) {
    if (!barOpen) return;
    tvSub.className = 'tv-sub ' + cls;
    tvSub.textContent = text;
  }
  function setCompact(on) {
    if (npc?.hote) { if (on) montrerBarre(); else montrerPanneau(); return; } // (le choix fait pour les habitants ne bouge pas)
    compact = on;
    try { localStorage.setItem('lyon_talk_compact', on ? '1' : '0'); } catch { /* */ }
    if (!npc) return;
    if (on) montrerBarre(); else montrerPanneau();
  }
  function montrerBarre(guide = false) {
    barOpen = true;
    el.classList.add('hidden');
    input.blur();
    if (npc.hote) npc.enBarre(guide); else state.overlayOpen = false; // (le téléphone se range, la causerie continue en marchant)
    tvQui.textContent = `${npc.emoji ?? '💬'} ${npc.title}`;
    bar.classList.remove('hidden');
    if (vue?.visible()) vue.montrer(bar);
    const p = ctx.playerPos?.();
    depart = p ? [p.x, p.z] : null;
    clearInterval(veille);
    veille = setInterval(() => { // on s'éloigne (ou un autre panneau s'ouvre) : fin
      const q = ctx.playerPos?.();
      if (!barOpen) { clearInterval(veille); return; }
      if (npc?.hote) return;
      if (state.overlayOpen || (q && depart && Math.hypot(q.x - depart[0], q.z - depart[1]) > 7)) close();
    }, 300);
    barState();
    if (!recog && !busy && !speaking) setTimeout(() => { if (barOpen && !recog && !busy && !speaking) listenNative(); }, 250);
  }
  // CLAUDE DANS LE TÉLÉPHONE (ui/claudeTel.js) : le même panneau, posé dans la page du téléphone (`hote()`), qui gère lui-même
  // l'écran et la souris ; la conversation reste écrite d'une ouverture à l'autre (`memoire`)
  const journaux = {};
  new ResizeObserver(() => { if (npc?.hote) log.scrollTop = log.scrollHeight; }).observe(log); // (le téléphone change de taille)
  function loger() { const h = npc?.hote?.() ?? document.body; if (el.parentElement !== h) h.append(el); el.classList.toggle('dans-tel', h !== document.body); log.scrollTop = log.scrollHeight; }
  function montrerPanneau() {
    barOpen = false;
    clearInterval(veille);
    bar.classList.add('hidden');
    el.classList.remove('hidden');
    if (npc?.hote) { loger(); npc.enPage(); micState(); return; }
    if (vue?.visible()) vue.montrer(el);
    state.overlayOpen = true;
    document.exitPointerLock?.();
    micState();
  }
  bar.querySelector('.tv-mic').onclick = () => {
    if (recog) { recog.voulu = true; try { recog.stop(); } catch { /* */ } return; } // fini de parler : envoi
    duo++; stopVoice(); speaking = false; relance = 0;
    listenNative();
  };
  bar.querySelector('.tv-texte').onclick = () => setCompact(false);
  bar.querySelector('.tv-fin').onclick = () => close();
  window.addEventListener('keydown', (e) => {
    if (!barOpen) return;
    if (e.code === 'Tab') { e.preventDefault(); e.stopPropagation(); bar.querySelector('.tv-mic').onclick(); }
    else if (e.code === 'Escape') close();
  }, true);
  const gate = el.querySelector('.talk-gate'), GATE = gate.querySelector('p').innerHTML;
  let ageNo = false;
  try { ageNo = localStorage.getItem('lyon_age16') === '0'; } catch { /* */ }
  let enSuspens = null;
  function showGate(on) {
    if (on) gate.querySelector('p').innerHTML = npc?.hote ? '🤖 Claude est une <b>intelligence artificielle</b> d’Anthropic : ce n’est pas un humain, et il peut se tromper.' : GATE;
    gate.classList.toggle('hidden', !on);
    form.classList.toggle('hidden', on);
  }
  el.querySelector('.talk-gate-yes').onclick = async () => {
    try {
      await apiFetch('/me/age16', { method: 'POST', body: '{}' });
      state.age16 = true;
      try { localStorage.setItem('lyon_age16', '1'); } catch { /* */ }
      showGate(false);
      if (npc?.hote && enSuspens) { input.value = enSuspens; enSuspens = null; log.lastChild?.remove(); log.lastChild?.remove(); form.requestSubmit(); return; } // (la question qui a fait venir la case)
      if (!npc?.hote) setTimeout(() => input.focus(), 30);
    } catch (err) { line('sys', err.message); }
  };
  el.querySelector('.talk-gate-no').onclick = () => {
    ageNo = true;
    try { localStorage.setItem('lyon_age16', '0'); } catch { /* */ }
    if (npc?.autonome) { showGate(false); return; } // (il continue avec ses réponses à lui)
    close(); // il répondra avec ses répliques fixes au prochain E
  };

  // ⚑ sous chaque réplique générée : signalement de la réplique (journal serveur)
  function flagLine(d, cur, text) {
    const b = document.createElement('button');
    b.className = 'talk-flag';
    b.title = 'Signaler cette réplique';
    b.textContent = '⚑';
    b.onclick = async () => {
      b.disabled = true;
      try {
        const out = await apiFetch('/report', { method: 'POST', body: JSON.stringify({ kind: 'pnj', target: cur.id, reply: text, reason: 'autre' }) });
        b.textContent = '✓';
        line('sys', out.message);
      } catch (err) { b.disabled = false; line('sys', err.message); }
    };
    d.appendChild(b);
  }

  function line(cls, text) {
    const d = document.createElement('div');
    d.className = 'talk-line ' + cls;
    d.textContent = text;
    if (cls.startsWith('npc') || cls === 'me') d.dataset.noi18n = ''; // déjà dans la langue du joueur
    log.appendChild(d);
    while (log.children.length > 30) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    if (!cls.includes('wait')) sousTitre(cls.split(' ')[0], text);
    return d;
  }

  function stopVoice() {
    numero++; // les phrases qui restaient à dire ne partiront pas
    animer(null);
    try { source?.stop(); } catch { /* déjà fini */ }
    source = null;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }

  // Résolue quand le PNJ a fini de parler (le micro peut alors se rouvrir)
  async function sayAloud(text, tts, emotions, fichier) {
    speaking = true; relance = 0; barState();
    const n = ++paroles;
    try { await dire(text, tts, emotions, fichier); } finally { if (n === paroles) { speaking = false; barState(); } } // (coupée par la suivante : celle-ci parle encore)
  }
  // Les jumeaux (world/jumeaux.js) : chacun sa réplique, l'une après l'autre ; leur couper la parole arrête la suite
  async function direDuo(cur, out) {
    const moi = ++duo;
    for (const l of out.duo) {
      if (npc !== cur || moi !== duo) return;
      cur.parleur?.(l.qui); cur.timbre = l.qui === 'R' ? 'supporter' : 'guide'; // (R : Rodolphe, S : Solène)
      flagLine(line('npc', `${l.qui === 'R' ? 'Rodolphe' : 'Solène'} : ${l.texte}`), cur, out.reply); await sayAloud(l.texte, l.tts, l.emotions);
    }
    if (npc === cur && moi === duo && voix()) listenNative();
  }
  // Une réplique de quête : texte écrit, voix ENREGISTRÉE (public/voix, en français), mine
  const direEcrite = (l) => sayAloud(l.texte, null, l.mine ? [[0, l.mine]] : undefined, l.voix && `/voix/${l.voix}.mp3`);
  // Le bonjour (shared/pnj-textes.js) : voix enregistrée, elle part tout de suite.
  // Jamais deux fois le même d'affilée.
  const vus = {};
  function bonjour(id) {
    const v = BONJOURS[id];
    if (!v) return null;
    const i = vus[id] = ((vus[id] ?? Math.floor(Math.random() * v.length)) + 1) % v.length;
    return { texte: v[i][EN ? 1 : 0], voix: EN ? null : `pnj/${id}_${i}`, mine: v[i][2] };
  }
  const tour = () => { // une fermeture ou une nouvelle réplique annule ce qui se charge encore
    const cur = npc, n = numero;
    return () => npc === cur && !!npc && n === numero;
  };
  const lire = async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw Error(`voix ${res.status}`);
    // phrase encore en fabrication : son brut, joué au fil de l'eau (voixFlux.js)
    if (res.headers.get('Content-Type')?.startsWith('audio/l16')) return recevoirFlux(res, getAudioGraph().ctx);
    return getAudioGraph().ctx.decodeAudioData(await res.arrayBuffer());
  };
  // `tts` : un identifiant par phrase (server/src/tts.js). La première est dite
  // dès qu'elle est prête, les suivantes se fabriquent pendant ce temps.
  async function dire(text, tts, emotions, fichier) {
    stopVoice();
    exprimer(emotionA(emotions, 0)); // la mine d'abord, la voix ensuite
    const cur = npc, mienne = tour(); // la voix de l'un ne doit pas sortir dans le dialogue d'un autre
    const urls = fichier ? [fichier] : EN ? [] : [tts ?? []].flat().map((id) => `/api/tts/${id}?flux`); // (voix françaises seulement)
    if (urls.length) {
      const bouts = phrases(text), total = Math.max(1, text.length);
      const parts = bouts.length === urls.length ? bouts.map((b) => b.length / total) : urls.map(() => 1 / urls.length);
      const sons = urls.map((u) => lire(u).catch(() => null));
      let debut = 0, dit = false;
      for (let i = 0; i < sons.length; i++) {
        const buf = await sons[i];
        if (!mienne()) return; // parti entre-temps, ou coupé
        if (buf) { dit = true; await jouerVoix(buf, cur, fichier ? 1 : 1.25, emotions, debut, parts[i]); }
        else if (!dit) break; // pas de voix du serveur : celle du navigateur
        if (!mienne()) return;
        debut += parts[i];
      }
      if (dit) return;
    }
    if (!mienne()) return;
    const approximation = aVisage(cur) ? () => (window.speechSynthesis?.speaking ? rythme() : 0) : null;
    if (approximation) animer(approximation);
    audio.speak(text, { pitch: PITCH[npc?.timbre ?? npc?.id] ?? 1, rate: 1.02, volume: 1, lang: EN ? 'en' : 'fr' });
    // synthèse du navigateur : on attend qu'elle se taise
    await new Promise((r) => setTimeout(r, 300));
    while ('speechSynthesis' in window && speechSynthesis.speaking) await new Promise((r) => setTimeout(r, 200));
    if (approximation && niveau === approximation) animer(null);
  }
  // Un morceau de réplique ; `debut` et `part` : sa place dans la réplique (0 à 1)
  async function jouerVoix(buf, cur, volume, emotions, debut, part) {
    const { ctx: ac, master } = getAudioGraph();
    const g = ac.createGain();
    g.gain.value = volume;
    g.connect(master);
    let src, fini, horloge, tampon = buf, duree = () => buf.duration;
    if (buf.jouer) ({ src, fini, horloge, tampon, duree } = buf.jouer(g));
    else {
      src = ac.createBufferSource();
      src.buffer = buf;
      src.connect(g);
      fini = new Promise((r) => { src.onended = r; });
      const t0 = ac.currentTime;
      horloge = () => ac.currentTime - t0;
      src.start();
    }
    source = src;
    if (aVisage(cur)) {
      const entendu = () => horloge() - retardAudio(ac);
      let niveauVoix = null, vus = 0;
      // l'expression change au bon moment de la phrase (un peu avant le mot)
      animer(() => {
        if (tampon.length > vus * 1.25) { vus = tampon.length; niveauVoix = enveloppe(tampon, entendu); } // (un flux grandit)
        const m = emotionA(emotions, debut + part * Math.min(1, (entendu() + 0.15) / duree()));
        if (m !== mine) exprimer(m);
        return niveauVoix?.() ?? 0;
      });
    }
    await fini;
    g.disconnect();
    if (source === src) { source = null; animer(null); }
  }

  // --- Micro NATIF : résultats intermédiaires écrits en direct dans le
  // champ, envoi automatique à la fin de la phrase. `shared/micro.js` recolle
  // les morceaux, choisit la meilleure écoute et rattrape les noms d'ici.
  let recog = null, oral = null; // oral : { texte, autres } de la phrase dite, tant qu'on n'y touche pas
  input.addEventListener('input', () => { oral = null; }); // retouchée au clavier : c'est du texte
  // noms propres du moment : à qui l'on parle, et les lieux voisins
  function contexte() {
    const p = ctx.playerPos?.(), l = [npc?.title?.replace(/^(?:La |Le |Monsieur |Mère )+/i, '') ?? ''];
    if (p) l.push(...(ctx.pois ?? []).map((q) => [Math.hypot(q.x - p.x, q.z - p.z), q.nom]).filter((q) => q[0] < 900 && q[1] && q[1].length < 34).sort((a, b) => a[0] - b[0]).slice(0, 14).map((q) => q[1].replace(/\s*\(.*$/, '')));
    return l.filter(Boolean);
  }
  function listenNative(avant = '', relances = 0) {
    if (!SR || recog || busy || !npc) return;
    stopVoice();
    audio.discret(true);
    const r = new SR(), noms = EN ? [] : contexte();
    recog = r;
    r.lang = EN ? 'en-US' : 'fr-FR';
    r.interimResults = true;
    r.continuous = CONTINU;
    r.maxAlternatives = 5;
    const arret = () => { try { r.stop(); } catch { /* */ } };
    let texte = avant, autres = [], silence = avant ? setTimeout(arret, 3500) : 0; // (relancée : il avait peut-être fini)
    const fin = setTimeout(arret, ECOUTE_MAX);
    r.onresult = (e) => {
      // tout relire à chaque fois : Android renvoie la phrase entière dans chaque morceau
      const seg = [], sur = [];
      for (const q of e.results) {
        const alts = Array.from(q, (x) => ({ t: x.transcript, c: x.confidence }));
        if (!alts.length) continue;
        const m = EN || !q.isFinal ? { texte: alts[0].t.trim(), autres: [] } : choisir(alts, noms);
        seg.push(m.texte); sur.push(m);
      }
      texte = recoller([avant, ...seg]);
      if (!EN) texte = corriger(texte, noms);
      // les autres écoutes ne valent que pour une phrase d'un seul tenant
      autres = sur.length === 1 && !avant ? sur[0].autres : [];
      input.value = texte.slice(0, 240);
      sousTitre('me', input.value);
      clearTimeout(silence);
      if (CONTINU) silence = setTimeout(arret, finie(texte) ? SILENCE : SILENCE_SUSPENS);
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        if (barOpen) montrerPanneau(); // sans micro : le panneau, pour écrire (le choix du mode voix reste)
        line('sys', 'Micro refusé par le navigateur.');
        setHandsFree(false);
      }
    };
    r.onend = () => {
      clearTimeout(fin); clearTimeout(silence);
      if (recog === r) recog = null;
      const dit = input.value.trim();
      // coupé au milieu (« je voudrais aller à… ») : on réécoute la suite, deux fois au plus
      if (npc && !busy && dit && !r.voulu && !CONTINU && !EN && !finie(dit) && dit !== avant && relances < 2) { listenNative(dit, relances + 1); return; }
      audio.discret(false);
      micState();
      if (npc && !busy && dit) { oral = { texte: dit, autres }; form.requestSubmit(); }
      // mode voix : rien entendu → on réécoute une fois, puis on attend le 🎤
      else if (barOpen && npc && !busy && !speaking && relance++ < 1) setTimeout(() => { if (barOpen && !recog && !busy && !speaking) listenNative(); }, 200);
    };
    try { r.start(); } catch { recog = null; audio.discret(false); }
    micState();
  }
  function setHandsFree(on) {
    handsFree = on;
    try { localStorage.setItem('lyon_talk_voice', on ? '1' : '0'); } catch { /* stockage indisponible */ }
    if (!on && recog) { recog.onend = null; recog.abort(); recog = null; audio.discret(false); }
    micState();
  }
  function micState() {
    mic.classList.toggle('rec', !!recog || !!rec);
    mic.classList.toggle('on', handsFree);
    input.placeholder = recog ? '🔴 Je t’écoute…' : idleHint();
    barState();
  }

  // --- Micro : MediaRecorder → PCM 16 kHz mono (OfflineAudioContext) → WAV
  // → /api/stt (whisper.cpp) → texte envoyé comme une réplique tapée.
  let rec = null;
  async function startRec() {
    if (rec || busy) return;
    stopVoice();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      line('sys', 'Micro refusé par le navigateur.');
      return;
    }
    if (!npc) { stream.getTracks().forEach((t) => t.stop()); return; }
    const mr = new MediaRecorder(stream);
    const chunks = [];
    mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise((r) => { mr.onstop = r; });
    mr.start();
    rec = { mr, stream, chunks, done, timer: setTimeout(() => stopRec(), 12000) };
    mic.classList.add('rec');
    mic.textContent = '⏹';
    input.placeholder = '🔴 Je t’écoute… (Tab ou ⏹ pour envoyer)';
  }

  async function stopRec(cancel = false) {
    if (!rec) return;
    const { mr, stream, chunks, done, timer } = rec;
    rec = null;
    clearTimeout(timer);
    mr.stop();
    await done;
    stream.getTracks().forEach((t) => t.stop());
    mic.classList.remove('rec');
    mic.textContent = '🎤';
    input.placeholder = 'Dis-lui quelque chose… (Entrée, ou 🎤 / Tab pour parler)';
    if (cancel || !npc || !chunks.length) return;
    const wait = line('me wait', '🎤 …');
    try {
      const wav = await toWav16k(new Blob(chunks, { type: mr.mimeType }));
      if (!wav) { wait.remove(); line('sys', 'Je t’ai pas entendu, parle plus fort !'); return; }
      const res = await fetch('/api/stt', {
        method: 'POST',
        headers: { 'Content-Type': 'audio/wav', Authorization: `Bearer ${state.auth?.token}` },
        body: wav,
      });
      const out = await res.json().catch(() => ({}));
      wait.remove();
      if (!res.ok) { line('sys', out.error ?? 'Micro indisponible.'); return; }
      if (!out.text) { line('sys', 'Je t’ai pas compris, réessaie.'); return; }
      input.value = EN ? out.text : corriger(out.text, contexte());
      oral = { texte: input.value, autres: [] };
      form.requestSubmit();
    } catch {
      wait.remove();
      line('sys', 'Je t’ai pas compris, réessaie.');
    }
  }

  async function toWav16k(blob) {
    const { ctx: ac } = getAudioGraph();
    const src = await ac.decodeAudioData(await blob.arrayBuffer());
    const n = Math.min(Math.ceil(src.duration * 16000), 16000 * 14);
    if (n < 4000) return null; // moins d'un quart de seconde
    const off = new OfflineAudioContext(1, n, 16000);
    const s = off.createBufferSource();
    s.buffer = src;
    s.connect(off.destination);
    s.start();
    const pcm = (await off.startRendering()).getChannelData(0);
    let sum = 0, peak = 0;
    for (let i = 0; i < n; i++) { sum += pcm[i] * pcm[i]; peak = Math.max(peak, Math.abs(pcm[i])); }
    if (Math.sqrt(sum / n) < 0.004) return null; // silence
    const gain = peak > 0 ? Math.min(4, 0.9 / peak) : 1; // normalisation douce
    const buf = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buf);
    const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      const x = Math.max(-1, Math.min(1, pcm[i] * gain));
      v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
    }
    return buf;
  }

  // Natif : 🎤 allume/éteint le mode conversation. Repli : enregistrement
  // manuel envoyé à whisper (/api/stt).
  function micToggle() {
    if (SR) {
      if (handsFree) setHandsFree(false);
      else { setHandsFree(true); listenNative(); }
    } else if (rec) stopRec();
    else startRec();
  }
  mic.addEventListener('click', micToggle);

  // Missions (world/missions.js) : bouton 📜 = demander une course ; en
  // revenant avec l'objet, la remise se fait dès l'ouverture du dialogue.
  function questState() {
    const m = ctx.missions?.current();
    const mine = m && m.mission.npc === npc?.id;
    questBtn.classList.toggle('hidden', !ctx.missions || !state.auth || npc?.passant || npc?.sansMission || (m && !mine));
    questBtn.textContent = mine ? '📜 Ma mission' : '📜 Mission';
  }
  questBtn.addEventListener('click', async () => {
    if (!npc || busy) return;
    const cur = npc;
    const m = ctx.missions.current();
    if (m && m.mission.npc === cur.id) {
      line('npc', m.stage === 'back' ? m.mission.demande : `Alors, ${m.mission.objet} ? C’est à ${m.mission.placeNom}, suis la balise !`);
      return;
    }
    busy = true;
    const wait = line('npc wait', '…');
    try {
      const out = await ctx.missions.ask(cur.id);
      wait.remove();
      if (npc !== cur) return;
      line('npc', out.demande);
      line('sys', `📜 Mission : ${out.emoji} ${out.objet} — ${out.placeNom}`);
      sayAloud(out.demande, out.tts);
    } catch (err) {
      wait.remove();
      if (npc === cur) line('sys', err.message);
    } finally {
      busy = false;
      questState();
    }
  });
  async function giveBack(cur, p) {
    busy = true;
    const wait = line('npc wait', '…');
    try {
      const res = await p;
      wait.remove();
      if (npc !== cur) return;
      line('npc', res.merci);
      line('sys', `⭐ +${res.xpGain} XP`);
      sayAloud(res.merci, res.tts);
    } catch (err) {
      wait.remove();
      if (npc === cur) line('sys', err.message);
    } finally {
      busy = false;
      questState();
    }
  }

  // Étapes de quête à répliques fixes (world/goneQuest.js) : répliques du PNJ
  // + boutons de choix, jouables sans IA
  function showBeat(cur, b) {
    acts.innerHTML = '';
    for (const l of b.lines ?? []) { line('npc', l.texte); direEcrite(l); }
    acts.classList.toggle('hidden', !b.acts?.length);
    for (const a of b.acts ?? []) {
      const btn = document.createElement('button');
      btn.textContent = a.label;
      btn.onclick = async () => {
        if (busy || npc !== cur) return;
        busy = true;
        acts.querySelectorAll('button').forEach((x) => { x.disabled = true; });
        try {
          const out = await a.run();
          if (npc !== cur) return;
          acts.innerHTML = '';
          acts.classList.add('hidden');
          for (const l of out ?? []) {
            if (l.texte) { line('npc', l.texte); direEcrite(l); } else line('sys', l.sys);
          }
        } catch (err) {
          if (npc === cur) { line('sys', err.message); acts.querySelectorAll('button').forEach((x) => { x.disabled = false; }); }
        } finally {
          busy = false;
        }
      };
      acts.appendChild(btn);
    }
  }

  // Réponse toute prête { texte, voix, mine, fiche, action: { label, run, doux } } : dite, écrite, et un bouton qui ouvre le
  // bon menu. En mode voix (pas de bouton), une action `doux` part d'elle-même une fois la phrase finie.
  function repondre(r, question) {
    const cur = npc;
    if (question) line('me', question);
    line('npc', r.texte);
    if (r.fiche) {
      const d = line('sys fiche', r.fiche); d.dataset.noi18n = '';
      if (r.action) { const b = document.createElement('button'); b.textContent = r.action.label; b.onclick = () => { if (!cur.hote) close(); setTimeout(r.action.run, 30); }; d.append(b); log.scrollTop = log.scrollHeight; }
    }
    (r.muet ? Promise.resolve() : direEcrite(r)).then(() => {
      if (npc !== cur) return;
      if (barOpen && r.action?.doux) { close(); setTimeout(r.action.run, 30); } else if (voix() && !busy && !speaking) listenNative();
    });
  }

  function open(id, opts) {
    npc = { id, ...opts };
    mine = 'neutre';
    if (aVisage(npc)) montrerVisage(npc);
    who.textContent = `${opts.emoji ?? '💬'} ${opts.title}`;
    el.querySelector('.talk-ai').classList.toggle('hidden', !available && !!opts.autonome); // (ses réponses à lui sont écrites)
    log.innerHTML = '';
    const suite = opts.memoire && journaux[id]; if (suite) log.append(...suite);
    loger();
    if (!opts.passant) ctx.missions?.noteNpc(id);
    if (available && !EN) apiFetch('/npc/open', { method: 'POST', body: JSON.stringify({ npc: id }) }).catch(() => {}); // réveille la voix
    const back = ctx.missions?.handIn(id);
    const beat = !back && ctx.goneQuest?.beat(id);
    acts.innerHTML = '';
    acts.classList.add('hidden');
    if (back) giveBack(npc, back);
    else if (beat) showBeat(npc, beat);
    if (!back && !beat && !suite) for (const d of opts.demandes ?? []) { // les mêmes demandes, au bouton
      const btn = document.createElement('button'); btn.textContent = d.label; btn.onclick = () => { if (d.dire) { if (!busy) { input.value = d.dire; form.requestSubmit(); } } else if (d.reponse) { if (!busy) repondre(d.reponse(), d.label); } else { close(); d.run(); } };
      acts.append(btn); acts.classList.remove('hidden');
    }
    const salut = !back && !beat && !suite && (available || opts.autonome) ? (opts.salut ? opts.salut() : bonjour(id)) : null;
    if (salut) {
      line('npc', salut.texte);
      const cur = npc;
      // muet sans fichier (anglais) ; ensuite, en mode voix, à toi de parler
      (salut.voix ? direEcrite(salut) : Promise.resolve()).then(() => { if (npc === cur && voix() && !busy && !speaking) listenNative(); });
    }
    questState();
    showGate(available && !state.age16 && !opts.autonome);
    // sans IA (ou moins de 16 ans), le panneau ne sert qu'à la quête : pas de saisie
    if (!opts.autonome && (!available || (ageNo && !state.age16))) { form.classList.add('hidden'); gate.classList.add('hidden'); }
    // MODE VOIX : conversation libre seulement (une remise de mission ou une
    // étape de quête à boutons se lit dans le panneau)
    if (opts.hote) { // (dans le téléphone : rien ne s'écoute tant qu'on ne touche pas 🎤)
      el.classList.remove('hidden'); micState(); log.scrollTop = log.scrollHeight;
      if (handsFree && state.age16) { if (!salut) setTimeout(listenNative, 250); } // (sinon, quand il a fini son bonjour)
      else if (state.overlayOpen && !TACTILE) setTimeout(() => input.focus(), 30);
      return;
    }
    if (compact && SR && (opts.autonome || (available && state.age16)) && !back && !beat) {
      montrerBarre();
      if (salut) sousTitre('npc', salut.texte);
      return;
    }
    el.classList.remove('hidden');
    state.overlayOpen = true;
    document.exitPointerLock?.();
    micState();
    // mode conversation : on écoute tout de suite (pas de clavier sur mobile)
    if (!state.age16 && available && !opts.autonome) return; // la case d'âge d'abord
    if (handsFree) { if (!speaking) setTimeout(listenNative, 250); }
    else setTimeout(() => input.focus(), 30);
  }

  function close() {
    if (!npc) return;
    if (recog) { recog.onend = null; recog.abort(); recog = null; }
    audio.discret(false); oral = null;
    stopRec(true);
    stopVoice();
    el.classList.add('hidden');
    input.value = '';
    input.blur();
    cacherVisage();
    const fin = npc.fin, enTel = !!npc.hote;
    if (npc.memoire) journaux[npc.id] = [...log.childNodes].filter((d) => !d.classList.contains('wait'));
    npc = null;
    if (enTel) { document.body.append(el); el.classList.remove('dans-tel'); }
    fin?.(); // (un passant reprend sa route)
    if (barOpen) { barOpen = false; clearInterval(veille); bar.classList.add('hidden'); tvSub.textContent = ''; } // (overlayOpen n'était pas à nous)
    else if (!enTel) state.overlayOpen = false;
  }

  // un personnage qui ne bouge pas peut montrer le chemin d'un vrai lieu sur le téléphone (shared/promesses.js)
  let chemin = null; const lieuxAutour = () => { const p = ctx.playerPos?.(); return p && ctx.telephone && !ctx.ville ? { lieux: lieuxProches(ctx.pois, p.x, p.z, 24) } : {}; };
  const cheminPropose = (g) => { const q = g.a === 'gps' && (ctx.pois ?? []).find((o) => o.nom === g.nom && !o.secret); if (!q) return null; const p = ctx.playerPos(); chemin = { label: EN ? `🧭 Show me the way: ${q.nom}` : `🧭 Me montrer le chemin : ${q.nom}`, run: () => { chemin = null; ctx.telephone.montrerLieu({ id: q.id, nom: q.nom, x: q.x, z: q.z, label: `${q.emoji ?? '📍'} ${q.nom}`, m: Math.hypot(q.x - p.x, q.z - p.z) }); } }; return chemin; };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || busy || !npc) return;
    duo++;
    if (npc.hote) { acts.classList.add('hidden'); const geste = npc.demande(text); if (geste) { input.value = ''; oral = null; line('me', text); close(); geste(); return; } }
    // il sait répondre seul (Jean-Mi, world/geek.js) : réplique enregistrée, fiche écrite, bouton ; le modèle de langue
    // ne sert qu'au reste, s'il est là et permis
    if (npc.repondre) {
      const r = npc.repondre(text), libre = available && state.age16;
      if (r || !libre) {
        input.value = ''; oral = null; repondre(r ?? npc.joker(), text);
        if ((!r || r.libre) && available && !ageNo && !barOpen) { enSuspens = text; showGate(true); } // (pour causer librement)
        return;
      }
    }
    // « vous avez des armes ? » : reconnu sans modèle de langue, le vendeur répond et montre (shared/boutiques-demandes.js)
    const vise = npc.demande?.(text) ?? (chemin && !npc.proposer && ordre(text, [], { a: 'oui' })?.a === 'oui' ? chemin.run : null); chemin = null;
    if (vise) { input.value = ''; close(); vise(); return; }
    const dit = oral?.texte === text ? oral : null; // (dite au micro : le modèle le sait, avec les autres écoutes)
    oral = null;
    input.value = '';
    line('me', text);
    ctx.surParole?.(npc.id, text); // (« un rouge ! », world/repas.js)
    const wait = line('npc wait', '…');
    busy = true; barState();
    const cur = npc, endroit = cur.lieu ? cur.lieu(text) : cur.passant ? ctx.telephone?.lieuDemande(text) : null; // (il le montrera sur ton téléphone)
    try {
      const out = await apiFetch('/npc/talk', {
        method: 'POST',
        body: JSON.stringify({
          npc: cur.id, message: text, lang: EN ? 'en' : 'fr',
          visage: aVisage(cur) && !gnm(cur), // jeu de scène demandé au modèle
          ...(dit ? { micro: true, autres: dit.autres } : {}),
          scene: { ...(endroit ? { lieu: { nom: endroit.nom, m: Math.round(endroit.m) } } : {}), ...(cur.appareil ? { appareil: cur.appareil() } : {}), ...(cur.scene ? cur.scene() : lieuxAutour()), nuit: (ctx.env?.daylight ?? 1) < 0.35, pluie: rainAmount() > 0.3, x: ctx.playerPos?.()?.x, z: ctx.playerPos?.()?.z, ...(cur.id === 'patron' && ctx.sceneRepas?.() ? { table: ctx.sceneRepas() } : {}) },
        }),
      });
      wait.remove();
      if (npc !== cur) return;
      if (out.duo) { direDuo(cur, out); return; }
      const bulle = line('npc', out.reply); flagLine(bulle, cur, out.reply);
      const g = out.geste && (cur.proposer ?? cheminPropose)(out.geste); // (un geste du téléphone : un bouton, ou « oui » à la voix)
      if (g) { const b = document.createElement('button'); b.className = 'talk-geste'; b.textContent = g.label; b.onclick = () => { b.disabled = true; g.run(); }; bulle.append(b); log.scrollTop = log.scrollHeight; }
      ctx.surReponse?.(cur.id, out.reply);
      if (endroit) { if (!barOpen && SR && (!cur.hote || handsFree)) montrerBarre(true); ctx.telephone.montrerLieu(endroit); }
      sayAloud(out.reply, out.tts, out.emotions).then(() => {
        if (voix() && npc === cur) listenNative(); // à toi de répondre
      });
    } catch (err) {
      wait.remove();
      if (npc !== cur) return;
      // IA coupée côté serveur : on retombe sur les répliques fixes
      if (/désactivés/.test(err.message)) available = false;
      if (barOpen) montrerPanneau(); // une erreur se lit
      if (/16 ans/.test(err.message)) { state.age16 = false; showGate(true); }
      line('sys', err.message);
      if (cur.fallback) line('npc', cur.fallback());
    } finally {
      busy = false; barState();
    }
  });
  input.addEventListener('keydown', (e) => {
    e.stopPropagation(); // ZQSD, E, F… ne pilotent pas le jeu pendant la saisie
    if (e.key === 'Escape') close();
    else if (recog && e.key.length === 1) { // on tape : le micro se tait
      recog.onend = null; recog.abort(); recog = null; micState();
    }
    else if (e.key === 'Tab' && (SR || sttOn)) { e.preventDefault(); micToggle(); }
  });
  el.querySelector('.talk-close').addEventListener('click', close);
  const voixBtn = el.querySelector('.talk-voix');
  voixBtn.addEventListener('click', () => { if (npc && !busy && (npc.autonome || (state.age16 && available))) { acts.classList.add('hidden'); setCompact(true); } });

  ctx.iaPnj = () => available;
  ctx.causerie = () => !!npc;
  ctx.causeAvec = () => (npc ? { id: npc.id, barre: barOpen, occupe: busy || speaking, ecoute: !!recog || !!rec } : null);
  ctx.enPageTalk = () => montrerPanneau();
  ctx.finCauserie = close;
  ctx.pnjParle = () => speaking; // qui l'anime gesticule pendant sa réplique
  // `salut()` → son bonjour, `fin()` à la fermeture, `timbre` (voix de repli),
  // `passant` : ni mission, ni place retenue (world/passersby.js)
  // ctx.talkTo('patron', { title, emoji, greet, fallback }) → true si ouvert
  ctx.talkTo = (id, opts) => {
    if (npc && (barOpen || npc.hote)) { const meme = npc.id === id; close(); if (meme && !opts.hote) return true; } // E de nouveau : au revoir
    if (!state.auth || (state.overlayOpen && !opts.hote)) return false;
    // sans IA, le panneau ne s'ouvre que pour rendre une mission ou jouer
    // une étape de quête à répliques fixes
    const m = ctx.missions?.current();
    const fixed = (m && m.stage === 'back' && m.mission.npc === id) || !!ctx.goneQuest?.has(id);
    if (!available && !fixed && !opts.autonome) return false;
    // a répondu « moins de 16 ans » : répliques fixes (sauf mission / quête)
    if (ageNo && !state.age16 && !fixed && !opts.autonome) return false;
    open(id, opts);
    return true;
  };
  return { close, isOpen: () => !!npc };
}
