// CALENDRIER DE LYON (07/12/2026, demande de Polo) : les fêtes de la ville
// suivent la VRAIE date du joueur — décor posé au chargement s'il est de
// saison, annoncé dans « Aujourd'hui à Lyon ». Même règle que le reste du
// monde partagé : la date suffit, aucun trafic réseau.
// Ajouter une fête : une entrée [id, nom, emoji, début 'MM-JJ', fin 'MM-JJ',
// lieu, constructeur(ctx, scale) ou null tant qu'elle n'est pas bâtie].
import { buildMarcheNoel } from './noel.js';
import { dayWeatherLabel } from './weather.js';

const EVENTS = [
  ['marche-noel', 'Marché de Noël', '🎄', '11-20', '12-27', 'place Carnot', buildMarcheNoel],
  // à venir : la Vogue des marrons (boulevard de la Croix-Rousse), la Fête
  // des Lumières (projections sur les façades, lumignons aux fenêtres)
  ['vogue-marrons', 'Vogue des marrons', '🌰', '10-01', '11-11', 'boulevard de la Croix-Rousse', null],
  ['fete-lumieres', 'Fête des Lumières', '🕯️', '12-05', '12-08', 'toute la ville', null],
];

const md = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function inRange(day, a, b) {
  return a <= b ? day >= a && day <= b : day >= a || day <= b; // fêtes à cheval sur le 1er janvier
}

export function activeEvents(date = new Date()) {
  // ?fete=marche-noel force une fête (essais, captures)
  let forced = null;
  try { forced = new URLSearchParams(location.search).get('fete'); } catch { /* */ }
  const day = md(date);
  return EVENTS
    .filter(([id, , , a, b]) => id === forced || inRange(day, a, b))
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
