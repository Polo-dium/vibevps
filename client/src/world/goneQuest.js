// « LE GONE DE TROP » (12/12/2026, d'après le ticket #27) : le même gone
// (maillot vert, ballon) est peint à une fenêtre de la Fresque des Lyonnais
// ET du Mur des Canuts. Monsieur Gaspard prête deux cartes postales, on les
// compare devant les deux murs (une moitié de signature chacune), Guignol
// avoue et demande le secret, puis la Mère Fanchon raconte la suite au Café
// des Gones quelques heures plus tard. Le serveur valide chaque étape
// (server/src/quests.js) ; ici, les répliques FIXES en français et en anglais
// (2 variantes, jamais deux fois la même d'affilée) : la quête se joue
// entière sans IA, sans clé, ou pour les moins de 16 ans.
import { state, apiFetch } from '../state.js';
import { EN } from '../i18n.js';
import { REPLIQUES, MINES } from '../../../shared/gone-textes.js';
import { ouvrirChoix } from '../ui/choix.js';
import { makeLabelSprite, setLabel } from './missions.js';

const L = (fr, en) => (EN ? en : fr);
const seen = {};
// → { texte, voix (enregistrée, française), mine }, joué par ui/talk.js
function say(key) { // pas deux fois la même variante d'affilée
  const v = REPLIQUES[key], i = seen[key] = ((seen[key] ?? Math.floor(Date.now() / 60000)) + 1) % v.length;
  return { texte: v[i][EN ? 1 : 0], voix: EN ? null : `gone/${key}_${i}`, mine: MINES[key] };
}

export function createGoneQuest(ctx, { onXp } = {}) {
  let st = null; // { step, flags, choice, ready, readyIn }
  let snoozeUntil = 0; // « Une autre fois » : Gaspard n'en reparle pas avant 10 min
  let fetchedAt = 0;
  const marks = {};
  const load = () => {
    if (!state.auth) return Promise.resolve(null);
    return apiFetch('/quests').then((r) => { st = r.gone; fetchedAt = Date.now(); syncMarks(); return st; }).catch(() => null);
  };
  async function act(action, extra = {}) {
    const out = await apiFetch('/quests/gone', { method: 'POST', body: JSON.stringify({ action, ...extra }) });
    st = out.state; fetchedAt = Date.now();
    if (out.xpGain) onXp?.(out.xp);
    if (out.item && !state.inventory.includes(out.item)) state.inventory.push(out.item);
    syncMarks();
    return out;
  }
  // « prête » vue côté client (le serveur re-vérifie à la remise)
  const ready = () => st?.step === 3 && (st.ready || Date.now() - fetchedAt >= (st.readyIn ?? Infinity));

  const poi = (id) => (ctx.pois ?? []).find((p) => p.id === id);
  const cafe = () => {
    const p = ctx.playerPos?.() ?? { x: 0, z: 0 };
    return (ctx.pois ?? []).filter((q) => q.id.startsWith('cafe-'))
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  };
  const attente = () => Math.max(1, Math.ceil(((st?.readyIn ?? 0) - (Date.now() - fetchedAt)) / 60000)); // minutes

  // OÙ, QUOI, QUAND (23/12/2026, Polo : « je vois pas où, quoi, quand ») : ce
  // qu'il reste à faire à l'étape en cours. Seule source de la carte, de
  // l'encart, du menu « Enquête » et du guidage.
  // → { texte, buts: [{ id, nom, lieu }] }
  function suite() {
    if (!st) return null;
    const GASPARD = L('Monsieur Gaspard, bouquiniste', 'Monsieur Gaspard, bookseller');
    if (st.step === 0) {
      return {
        texte: L('Monsieur Gaspard a deux vieilles cartes postales et une drôle d’énigme. Il est aux boîtes vertes du quai de la Pêcherie, au bord de la Saône, jour et nuit.',
          'Monsieur Gaspard has two old postcards and a strange riddle. Find him by the green boxes on quai de la Pêcherie, along the Saône, day and night.'),
        buts: [{ id: 'gaspard', nom: GASPARD, lieu: poi('bouquinistes') }],
      };
    }
    if (st.step === 1) {
      const buts = [];
      if (!(st.flags & 1)) buts.push({ id: 'fresque', nom: 'Fresque des Lyonnais', lieu: poi('fresque') });
      if (!(st.flags & 2)) buts.push({ id: 'canuts', nom: 'Mur des Canuts', lieu: poi('mur-canuts') });
      return { texte: L('Compare les cartes postales de Gaspard aux vrais murs peints : approche-toi du mur, puis E.', 'Compare Gaspard’s postcards with the real painted walls: walk up to the wall, then E.'), buts };
    }
    if (st.step === 2) return { texte: L('Au dos des cartes : « G… NOL ». Va demander à Guignol, devant son castelet.', 'On the back of the cards: “G… NOL”. Go and ask Guignol, at his puppet theatre.'), buts: [{ id: 'guignol', nom: 'Guignol', lieu: poi('guignol') }] };
    if (st.step === 3) {
      if (ready()) return { texte: L('La Mère Fanchon a des nouvelles pour toi, au Café des Gones.', 'Mother Fanchon has news for you at the Café des Gones.'), buts: [{ id: 'fanchon', nom: L('Mère Fanchon, Café des Gones', 'Mother Fanchon, Café des Gones'), lieu: cafe() }] };
      const m = attente();
      return { texte: L(`Laisse courir la rumeur : la Mère Fanchon (Café des Gones) aura des nouvelles dans ${m > 59 ? `${Math.floor(m / 60)} h ${m % 60 || ''}`.trim() : `${m} min`}.`, `Let the rumour spread: Mother Fanchon (Café des Gones) will have news in ${m} min.`), buts: [] };
    }
    return { texte: L('Affaire classée : tu sais qui a peint le gone de trop.', 'Case closed: you know who painted the extra kid.'), buts: [] };
  }
  const guider = (b) => b?.lieu && ctx.guide?.go({ x: b.lieu.x, z: b.lieu.z, label: b.nom, phone: true });
  // d'une étape à la suivante le guidage continue tout seul, sauf si l'on suit déjà autre chose
  const enchainer = () => {
    const p = ctx.playerPos?.(), buts = suite()?.buts.filter((b) => b.lieu) ?? [];
    if (!p || !buts.length || ctx.guide?.active) return;
    guider(buts.sort((a, b) => Math.hypot(a.lieu.x - p.x, a.lieu.z - p.z) - Math.hypot(b.lieu.x - p.x, b.lieu.z - p.z))[0]);
  };
  function montrer() {
    const s = suite();
    if (!s) { ctx.notify?.(L('🃏 Connecte-toi pour suivre l’enquête.', '🃏 Log in to follow the investigation.')); return; }
    ouvrirChoix({
      titre: L('🃏 Le gone de trop', '🃏 One kid too many'), texte: s.texte,
      options: s.buts.filter((b) => b.lieu).map((b) => ({ label: L(`🧭 M’y guider : ${b.nom}`, `🧭 Guide me: ${b.nom}`), action: () => guider(b) })),
      annuler: L('Fermer', 'Close'),
    });
  }
  addEventListener('lyon:enquete', montrer);
  function syncMarks() {
    ctx.mapMarks ??= [];
    const s = suite();
    const buts = s?.buts.filter((b) => b.lieu) ?? [];
    for (const b of buts) {
      if (!marks[b.id]) { marks[b.id] = { emoji: '🃏', color: '#7dffb0' }; ctx.mapMarks.push(marks[b.id]); }
      Object.assign(marks[b.id], { x: b.lieu.x, z: b.lieu.z, label: b.nom });
    }
    for (const id in marks) marks[id].hidden = !buts.some((b) => b.id === id);
    // encart : une fois l'enquête acceptée, tant qu'il y a quelque chose à faire
    ctx.setGoneQuest?.(st?.step >= 1 && buts.length ? {
      icon: '🃏', title: L('Le gone de trop', 'One kid too many'),
      items: [
        { label: 'Fresque des Lyonnais', done: st.step > 1 || !!(st.flags & 1) },
        { label: 'Mur des Canuts', done: st.step > 1 || !!(st.flags & 2) },
        // (la suite ne s'affiche qu'une fois découverte : pas de divulgâchage)
        ...(st.step >= 2 ? [{ label: 'Guignol', done: st.step > 2 }] : []),
        ...(st.step >= 3 ? [{ label: 'Café des Gones', done: false }] : []),
      ],
      hint: s.texte,
    } : null);
  }

  // Comparer la carte devant chaque mur (posé à la 1re frame : les POI des
  // murs existent alors)
  let placed = false, retry = 0;
  ctx.updatables.push((dt) => {
    // connexion faite après la création : premier chargement de l'état
    if (!st && state.auth && (retry -= dt) <= 0) { retry = 5; load(); }
    if (placed) return;
    placed = true;
    for (const [wall, bit, id] of [['fresque', 1, 'fresque'], ['canuts', 2, 'mur-canuts']]) {
      const p = poi(id);
      if (!p) continue;
      ctx.interactables.push({
        x: p.x, z: p.z, r: 14, label: L('E — Comparer la carte postale', 'E — Compare the postcard'),
        when: () => st?.step === 1 && !(st.flags & bit),
        action: async () => {
          try {
            const out = await act('half', { wall });
            ctx.notify?.(wall === 'fresque'
              ? L('🃏 Le même gone, à la même fenêtre ! Au dos de la carte, une moitié de signature : « G… »', '🃏 Same kid, same window! On the back of the card, half a signature: “G…”')
              : L('🃏 Le même gone, à la même fenêtre ! Au dos de la carte, une moitié de signature : « …NOL »', '🃏 Same kid, same window! On the back of the card, half a signature: “…NOL”'));
            setTimeout(enchainer, 600);
            if (out.state.step === 2) {
              setTimeout(() => ctx.notify?.(L('🎭 « G… NOL » ? Ça te rappelle un certain marionnettiste du castelet…', '🎭 “G… NOL”? Rings a bell… a certain puppeteer at the puppet theatre.')), 3500);
            }
          } catch (err) { ctx.notify?.(err.message); }
        },
      });
    }
    syncMarks();
  });

  // Bulle au-dessus de Gaspard et de Fanchon quand ils ont quelque chose à dire
  // (Guignol a déjà la sienne, missions.js)
  const bulles = {};
  let pret = false, tb = 0, annonce = 75;
  ctx.updatables.push((dt) => {
    const p = ctx.playerPos?.();
    if (!p || !st) return;
    // une fois par visite, tant que l'enquête n'est pas commencée
    if (annonce > 0 && (annonce -= dt) <= 0 && st.step === 0 && !ctx.inHiFi && !ctx.ville && !state.tournage && !ctx.guide?.active) {
      ctx.notify?.(L('🃏 Une énigme t’attend : Monsieur Gaspard, le bouquiniste du quai de la Pêcherie. Menu → Enquête pour t’y faire guider.', '🃏 A riddle awaits: Monsieur Gaspard, the bookseller on quai de la Pêcherie. Menu → Investigation to be guided there.'));
    }
    if ((tb += dt) < 0.25) return;
    tb = 0;
    if (ready() !== pret) { // Fanchon vient d'avoir des nouvelles
      pret = ready();
      syncMarks();
      if (pret) ctx.notify?.(L('☕ La Mère Fanchon a des nouvelles pour toi, au Café des Gones !', '☕ Mother Fanchon has news for you at the Café des Gones!'));
    }
    for (const [id, tete] of Object.entries(ctx.tetesPnj ?? {})) {
      const quoi = icon(id), b = bulles[id];
      const la = !!quoi && Math.hypot(p.x - tete.x, p.z - tete.z) < 60 && !state.tournage;
      if (b) b.visible = la;
      else if (la) {
        const n = bulles[id] = makeLabelSprite(quoi, 0.9);
        n.position.set(tete.x, tete.y + 2.45, tete.z);
        n.userData.repereJeu = n.userData.quoi = quoi;
        ctx.scene.add(n);
      }
      if (b && la && b.userData.quoi !== quoi) setLabel(b, b.userData.quoi = quoi);
    }
  });

  // Ce que dit un PNJ à l'ouverture du dialogue, et les boutons proposés.
  // Une action renvoie les répliques à afficher ensuite.
  function beat(npc) {
    if (!st) return null;
    const s = st.step;
    if (npc === 'bouquiniste') {
      if (s === 0 && performance.now() < snoozeUntil) return null;
      if (s === 0) {
        return {
          lines: [say('gaspard0')],
          acts: [
            { label: L('🖼️ Voir les cartes', '🖼️ See the postcards'), run: async () => {
              await act('cards');
              setTimeout(enchainer, 600);
              return [say('gaspardYes'), { sys: L('🃏 Deux cartes postales prêtées : compare-les devant les deux murs peints. Le GPS t’y emmène ; le menu 🃏 Enquête te rappelle où tu en es.', '🃏 Two postcards lent to you: compare them in front of both painted walls. The GPS takes you there; the 🃏 menu entry reminds you where you are.') }];
            } },
            { label: L('Une autre fois', 'Another time'), run: async () => { snoozeUntil = performance.now() + 600_000; return [say('gaspardNo')]; } },
          ],
        };
      }
      if (s === 1) return { lines: [say('gaspard1')], acts: [] };
      if (s === 2) return { lines: [say('gaspard2')], acts: [] };
      return null;
    }
    if (npc === 'guignol') {
      if (s === 2) {
        const choose = (choice) => async () => {
          const out = await act('choose', { choice });
          const h = Math.max(1, Math.round((out.state.readyIn ?? 0) / 3600000));
          return [say(choice === 'secret' ? 'guignolSecret' : 'guignolParle'),
            { sys: `⭐ +${out.xpGain} XP` },
            { sys: L(`☕ Repasse au Café des Gones d’ici ${h} h : la Mère Fanchon aura des nouvelles.`, `☕ Drop by the Café des Gones in about ${h} h: Mother Fanchon will have news.`) }];
        };
        return {
          lines: [say('guignol2')],
          acts: [
            { label: L('🤐 Garder le secret', '🤐 Keep the secret'), run: choose('secret') },
            { label: L('☕ Le raconter au café', '☕ Tell them at the café'), run: choose('parle') },
          ],
        };
      }
      if (s === 3) return { lines: [say('guignol3')], acts: [] };
      return null;
    }
    if (npc === 'patronne' && s === 3 && ready()) {
      const secret = st.choice === 'secret';
      return {
        lines: [say(secret ? 'fanchonSecret' : 'fanchonParle')],
        acts: [{
          label: secret ? L('✉️ Ouvrir l’enveloppe', '✉️ Open the envelope') : L('😄 Éclater de rire', '😄 Burst out laughing'),
          run: async () => {
            const out = await act('finish');
            const r = [{ sys: `⭐ +${out.xpGain} XP` }];
            if (out.item) r.unshift({ sys: L('🎴 Une carte dédicacée : « Au seul gone qui sait tenir sa langue. — G. » (inventaire)', '🎴 A signed card: “To the only kid who can hold his tongue. — G.” (inventory)') });
            return r;
          },
        }],
      };
    }
    return null;
  }

  // Bulle ❗ au-dessus du PNJ qui a quelque chose à dire
  const icon = (npc) => {
    const s = st?.step;
    if (npc === 'bouquiniste') return s === 0 ? '❔' : null;
    if (npc === 'guignol') return s === 2 ? '❗' : null;
    if (npc === 'patronne') return ready() ? '❗' : null;
    return null;
  };

  load();
  setInterval(() => { if (st?.step === 3 && !st.ready) load(); }, 5 * 60_000);
  // même condition que beat(), sans tirer de réplique (talkTo l'appelle)
  const has = (npc) => {
    const s = st?.step;
    if (s == null) return false;
    if (npc === 'bouquiniste') return s <= 2 && !(s === 0 && performance.now() < snoozeUntil);
    if (npc === 'guignol') return s === 2 || s === 3;
    return npc === 'patronne' && ready();
  };
  const api = { beat, has, icon, load, montrer, suite, state: () => st };
  ctx.goneQuest = api;
  return api;
}
