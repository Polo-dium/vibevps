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

const L = (fr, en) => (EN ? en : fr);
const LINES = {
  gaspard0: [
    L('J’ai deux cartes postales de Lyon. Sur chacune, le même gone à la fenêtre. Tu me diras comment il fait pour habiter à deux endroits ?',
      'I’ve got two postcards of Lyon. On each one, the same kid at a window. Tell me, how does he manage to live in two places?'),
    L('Regarde-moi ça : deux cartes, deux murs, et le même gamin en maillot vert à la fenêtre. Il a le don d’ubiquité, ce gone ?',
      'Look at this: two cards, two walls, and the same lad in a green shirt at the window. Can that kid be in two places at once?'),
  ],
  gaspardYes: [
    L('Tiens, je te les prête. Va donc les comparer devant les murs : la Fresque des Lyonnais, quai Saint-Vincent, et le Mur des Canuts, à la Croix-Rousse.',
      'Here, borrow them. Go and compare them in front of the walls: the Fresque des Lyonnais on quai Saint-Vincent, and the Mur des Canuts up in Croix-Rousse.'),
    L('Prends-les, mais tu me les rends pas écornées ! Une à la Fresque des Lyonnais, quai Saint-Vincent, l’autre au Mur des Canuts, à la Croix-Rousse.',
      'Take them, but don’t bring them back dog-eared! One is the Fresque des Lyonnais on quai Saint-Vincent, the other the Mur des Canuts in Croix-Rousse.'),
  ],
  gaspardNo: [
    L('Comme tu veux. Elles vont pas s’envoler, mes cartes.', 'As you like. My postcards aren’t going anywhere.'),
    L('Repasse quand tu veux, gone. Le mystère attendra.', 'Come back whenever, kid. The mystery can wait.'),
  ],
  gaspard1: [
    L('Alors, ces murs ? La Fresque est quai Saint-Vincent, le Mur des Canuts boulevard des Canuts.',
      'So, those walls? The Fresque is on quai Saint-Vincent, the Mur des Canuts on boulevard des Canuts.'),
    L('Tu les as comparées, mes cartes ? Regarde bien au dos, des fois…', 'Have you compared my postcards yet? Have a good look at the back, you never know…'),
  ],
  gaspard2: [
    L('Une signature ? Montre-la donc à quelqu’un qui connaît les murs… et les marionnettes.',
      'A signature? Show it to someone who knows the walls… and the puppets.'),
    L('« G… NOL » ? Moi je vends des livres, pas des devinettes. Va voir du côté du castelet.',
      '“G… NOL”? I sell books, not riddles. Try over by the puppet theatre.'),
  ],
  guignol2: [
    L('G. NOL. Ah ben bravo, Sherlock de la Saône ! C’est moi qui les ai dessinés, ces gones. Tu gardes ça pour toi, ou tu vas cancaner au café ?',
      'G. NOL. Well done, Sherlock of the Saône! I painted those kids myself. Will you keep it to yourself, or go gossiping at the café?'),
    L('Fais voir… G… NOL. Bon, bon, bon. Oui, c’est moi le peintre ! Un gone sur deux murs, ça fait toujours rire. Tu sais tenir ta langue ?',
      'Let’s see… G… NOL. Alright, alright. Yes, I’m the painter! One kid on two walls always gets a laugh. Can you hold your tongue?'),
  ],
  guignolSecret: [
    L('Merci gone. T’es un vrai Lyonnais : tu sais tenir ta langue… et ton pot.', 'Thanks, kid. You’re a true Lyonnais: you can hold your tongue… and your wine.'),
    L('Motus et bouche cousue, comme Gnafron devant un pot vide. Je m’en souviendrai.', 'Mum’s the word, like Gnafron in front of an empty jug. I won’t forget it.'),
  ],
  guignolParle: [
    L('Ah le cafard ! Va donc le dire à la Mère Fanchon, tu verras ce que ça donne.', 'You snitch! Go on, tell Mother Fanchon, and see what comes of it.'),
    L('Bavard comme une pie de la Croix-Rousse ! Va, va, le café en fera des gorges chaudes.', 'Chatty as a Croix-Rousse magpie! Off you go, the café will have a field day.'),
  ],
  guignol3: [
    L('Mes gones peints ? Chut… enfin, ça dépend de toi maintenant.', 'My painted kids? Shh… well, that’s up to you now.'),
    L('Le peintre se repose. Va donc voir la Mère Fanchon, un de ces jours.', 'The painter is resting. Drop in on Mother Fanchon one of these days.'),
  ],
  fanchonParle: [
    L('Ton gone, il a déjà trois appartements et la mairie lui réclame la taxe sur les logements vacants !',
      'Your kid already has three flats, and the town hall wants the empty-homes tax off him!'),
    L('Depuis que t’as parlé, tout le quartier cherche le gone aux deux adresses. Y en a même un qui veut lui louer sa cave !',
      'Since you talked, the whole neighbourhood is hunting the kid with two addresses. Someone even wants to rent him their cellar!'),
  ],
  fanchonSecret: [
    L('Guignol t’a laissé une enveloppe. Ça fait trente ans que je le connais, c’est la première fois qu’il ferme quelque chose.',
      'Guignol left you an envelope. I’ve known him thirty years, it’s the first time he’s ever kept anything shut.'),
    L('Tiens, une enveloppe de Guignol pour toi. Lui qui a toujours la bouche ouverte, voilà qu’il cachette ses lettres !',
      'Here, an envelope from Guignol for you. Him with his mouth always open, and now he’s sealing his letters!'),
  ],
};
const seen = {};
function say(key) { // pas deux fois la même variante d'affilée
  const v = LINES[key];
  seen[key] = ((seen[key] ?? Math.floor(Date.now() / 60000)) + 1) % v.length;
  return v[seen[key]];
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

  // Repères de la carte : les deux murs tant qu'ils ne sont pas comparés
  const poi = (id) => (ctx.pois ?? []).find((p) => p.id === id);
  function syncMarks() {
    ctx.mapMarks ??= [];
    for (const [wall, bit, id] of [['fresque', 1, 'fresque'], ['canuts', 2, 'mur-canuts']]) {
      const p = poi(id);
      if (!p) continue;
      if (!marks[wall]) { marks[wall] = { x: p.x, z: p.z, emoji: '🃏', label: p.nom, color: '#7dffb0', hidden: true }; ctx.mapMarks.push(marks[wall]); }
      marks[wall].hidden = !(st?.step === 1 && !(st.flags & bit));
    }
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
            if (out.state.step === 2) {
              setTimeout(() => ctx.notify?.(L('🎭 « G… NOL » ? Ça te rappelle un certain marionnettiste du castelet…', '🎭 “G… NOL”? Rings a bell… a certain puppeteer at the puppet theatre.')), 3500);
            }
          } catch (err) { ctx.notify?.(err.message); }
        },
      });
    }
    syncMarks();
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
              return [say('gaspardYes'), { sys: L('🃏 Deux cartes postales prêtées : compare-les devant les deux murs peints (repères 🃏 sur la carte, M).', '🃏 Two postcards lent to you: compare them in front of both painted walls (🃏 markers on the map, M).') }];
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
  const api = { beat, has, icon, load, state: () => st };
  ctx.goneQuest = api;
  return api;
}
