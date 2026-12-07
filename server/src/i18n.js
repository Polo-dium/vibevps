// VERSION ANGLAISE (07/12/2026, demande de Polo : interface + PNJ d'abord).
// Le jeu est écrit en français ; le client anglais (client/src/i18n.js)
// envoie les textes de l'interface qu'il ne connaît pas encore, Claude Haiku
// les traduit UNE fois, et la traduction est gardée en base pour tous les
// joueurs (GET /api/i18n/en renvoie tout le dictionnaire au démarrage).
// Nombres remplacés par {0}, {1}… côté client : « 3 élim. » et « 12 élim. »
// partagent la même entrée. Plafonds : 40 textes par requête, 30 requêtes
// par minute et par adresse, I18N_DAILY_CAP textes neufs par jour.
import { db } from './db.js';
import { aiAvailable, anthropic } from './ai.js';

const MODEL = process.env.AI_MODEL_I18N || process.env.AI_MODEL_PNJ || 'claude-haiku-5-5';
const DAILY_CAP = Number(process.env.I18N_DAILY_CAP ?? 4000);
export const LANGS = { en: 'English' };

db.exec(`CREATE TABLE IF NOT EXISTS i18n (
  lang TEXT NOT NULL, src TEXT NOT NULL, dst TEXT NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (lang, src)
)`);
const st = {
  all: db.prepare(`SELECT src, dst FROM i18n WHERE lang = ?`),
  get: db.prepare(`SELECT dst FROM i18n WHERE lang = ? AND src = ?`),
  put: db.prepare(`INSERT OR REPLACE INTO i18n (lang, src, dst, created_at) VALUES (?, ?, ?, ?)`),
};

let dictCache = {}; // lang → { json, n } (servi tel quel, invalidé à chaque ajout)
export function dictionary(lang) {
  if (!LANGS[lang]) return null;
  if (!dictCache[lang]) {
    const d = {};
    for (const r of st.all.all(lang)) d[r.src] = r.dst;
    dictCache[lang] = d;
  }
  return dictCache[lang];
}

const SYSTEM = `You translate the user interface of "Lyon Arcade", a playful multiplayer 3D game
set in a low-poly version of Lyon, France (graffiti tags, shooting arena, arcade
machines, talking NPCs, Lyon humour). Translate each French UI string into natural,
short, punchy game-UI English.
RULES:
- Keep emojis, punctuation style, capitalisation style (ALL CAPS stays ALL CAPS)
  and placeholders like {0} {1} exactly.
- Keep proper nouns of Lyon (Bellecour, Fourvière, Croix-Rousse, Vieux Lyon,
  Saint-Jean, Part-Dieu, la Saône, le Rhône, Guignol, Gnafron, place Carnot…),
  player names and game names. Keep Lyon slang as flavour when it is a word
  ("gone" = Lyon kid/buddy: keep "gone"; "quenelle" stays "quenelle").
- Keyboard keys: the French text names keys by their AZERTY position; write the
  QWERTY name: Z→W, Q→A, A→Q, W→Z for single-letter keys (other letters stay),
  ZQSD→WASD, Maj→Shift, Échap→Esc, Entrée→Enter, Espace→Space, Suppr→Del,
  clic gauche→left click, clic droit→right click, molette→mouse wheel.
- "élim." = kill(s), "manche" = round, "PV" = HP, "crew" stays crew.
- If a string is already English, a name, a number or a symbol, return it unchanged.
Return ONLY a JSON array of strings, same order and same length as the input.`;

let day = '', dayCount = 0;
const rate = new Map(); // adresse → { t, n }

// Traduit (et garde) les textes inconnus → { src: dst }
export async function translate(lang, texts, ip) {
  if (!LANGS[lang]) throw httpError(400, 'Langue inconnue.');
  const now = Date.now();
  const r = rate.get(ip) ?? { t: now, n: 0 };
  if (now - r.t > 60_000) { r.t = now; r.n = 0; }
  if (++r.n > 30) throw httpError(429, 'Trop de demandes.');
  rate.set(ip, r);
  const want = [...new Set((Array.isArray(texts) ? texts : [])
    .map((t) => String(t ?? '').trim())
    .filter((t) => t.length > 0 && t.length <= 400 && /\p{L}/u.test(t)))].slice(0, 40);
  const out = {};
  const missing = [];
  for (const t of want) {
    const hit = st.get.get(lang, t);
    if (hit) out[t] = hit.dst; else missing.push(t);
  }
  if (!missing.length || !aiAvailable()) return out;
  const today = new Date(now).toISOString().slice(0, 10);
  if (today !== day) { day = today; dayCount = 0; }
  if (dayCount + missing.length > DAILY_CAP) return out;
  dayCount += missing.length;
  try {
    const res = await anthropic().messages.create({
      model: MODEL,
      max_tokens: 4000,
      thinking: { type: 'disabled' },
      output_config: { effort: 'low' },
      system: SYSTEM.replace('English', LANGS[lang]),
      messages: [{ role: 'user', content: JSON.stringify(missing) }],
    });
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    const arr = JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
    if (Array.isArray(arr) && arr.length === missing.length) {
      const put = db.transaction(() => {
        missing.forEach((src, i) => {
          const dst = String(arr[i] ?? '').slice(0, 600);
          if (!dst) return;
          st.put.run(lang, src, dst, now);
          out[src] = dst;
          if (dictCache[lang]) dictCache[lang][src] = dst;
        });
      });
      put();
    }
  } catch (err) {
    dayCount -= missing.length;
    console.error('Traduction :', err?.status ?? '', err?.message ?? err);
  }
  return out;
}

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}
