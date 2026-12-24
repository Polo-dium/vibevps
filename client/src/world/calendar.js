// CALENDRIER DE LYON (07/12/2026, demande de Polo) : les fêtes de la ville
// suivent la VRAIE date du joueur — décor posé au chargement s'il est de
// saison, annoncé dans « Aujourd'hui à Lyon ». Même règle que le reste du
// monde partagé : la date suffit, aucun trafic réseau.
// Ajouter une fête : une entrée de shared/fetes.js (les PNJ la connaissent alors aussi),
// et son constructeur(ctx, scale) dans DECORS.
import { buildMarcheNoel } from './noel.js';
import { dayWeatherLabel } from './weather.js';
import { FETES_LYON, dansPlage } from '../../../shared/fetes.js';

// à venir : décors de la Vogue des marrons et de la Fête des Lumières
const DECORS = { 'marche-noel': buildMarcheNoel };
const EVENTS = FETES_LYON.map((f) => [...f, DECORS[f[0]] ?? null]);

const md = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function activeEvents(date = new Date()) {
  // ?fete=marche-noel force une fête (essais, captures)
  let forced = null;
  try { forced = new URLSearchParams(location.search).get('fete'); } catch { /* */ }
  const day = md(date);
  return EVENTS
    .filter(([id, , , a, b]) => id === forced || dansPlage(day, a, b))
    .map(([id, nom, emoji, , , lieu, build]) => ({ id, nom, emoji, lieu, build }));
}

// Pose le décor des fêtes du jour (ville OSM)
export function buildCalendarEvents(ctx, scale = 0.5) {
  const built = [];
  for (const ev of activeEvents()) {
    if (!ev.build) continue;
    try { ev.build(ctx, scale); built.push(ev); } catch (err) { console.error(`Fête ${ev.id} :`, err); }
  }
  ctx.todayEvents = built;
  return built;
}

// Une ligne pour l'accueil : « Aujourd'hui à Lyon : 🎄 Marché de Noël
// (place Carnot) · ❄️ neige »
export function todayLine(ctx) {
  const parts = (ctx.todayEvents ?? []).map((e) => `${e.emoji} ${e.nom} (${e.lieu})`);
  const w = dayWeatherLabel();
  if (w) parts.push(`météo : ${w}`);
  return parts.length ? `📅 Aujourd’hui à Lyon : ${parts.join(' · ')}` : '';
}
