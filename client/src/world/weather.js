import { loupeDe } from '../player/fov.js';
import * as THREE from 'three';
import { ARENA_FOG } from './arenaNeon.js';
import { currentSeason } from './seasons.js';
import { meteoEnBas } from './hauteur.js';
import { creerPrecipitations } from './precipitations.js';
import { WATER_Y } from './city.js';
import { setSnowCover, setFogShape } from '../render/atmosphere.js';

// Pluie lyonnaise partagée 🌧 : les averses sont calées sur Date.now(),
// comme le cycle jour/nuit et le silure — même météo chez tous les joueurs,
// zéro trafic réseau. Chaque cycle de 40 min contient deux fenêtres de
// pluie déterministes (la graine est le numéro de cycle) : ~20 % du temps
// sous l'averse, jamais deux cycles identiques.
const CYCLE_MS = 40 * 60 * 1000;

// Plancher local de pluie : l'arène de Bellecour (world/hifi.js) vit sous un
// orage permanent — même météo pour tous ceux qui s'y trouvent, la ville
// garde son averse partagée.
let rainFloor = 0;
export function setRainFloor(v) { rainFloor = Math.max(0, Math.min(1, v || 0)); }

// MÉTÉO DU JOUR (07/12/2026) : chaque jour a son temps, tiré du numéro du
// jour (même ciel chez tous, aucun trafic) et de la saison : clair, brume,
// pluie, orage (été), NEIGE (hiver, pas tous les jours). Les fenêtres
// d'averse du cycle de 40 min restent ; le type du jour les allonge, les
// efface ou les change en neige. `?meteo=neige|pluie|orage|brume|clair`
// impose un temps (essais, captures).
const DAY_MS = 86_400_000;
const FORCED = (() => {
  try { return new URLSearchParams(location.search).get('meteo'); } catch { return null; }
})();
// MODE TOURNAGE seulement (tournage.js) : temps imposé le temps des prises,
// pour des images reproductibles. Jamais posé hors ?tournage.
let imposee = null;
export function setMeteoImposee(type) { imposee = type || null; cover = null; }
const forced = () => imposee ?? FORCED;
export function dayWeather(now = Date.now()) {
  if (forced()) return forced();
  const d = Math.floor((now + 3_600_000) / DAY_MS); // jour de Paris (à l'heure d'hiver)
  const h = (((d * 2654435761) >>> 0) % 1000) / 1000;
  const season = currentSeason(new Date(now));
  // « gris » = le ciel bas lyonnais : couvert, sans pluie, collines dans la
  // brume, chaussée humide (10/12/2026, d'après la photo de Polo)
  if (season === 'hiver') return h < 0.2 ? 'neige' : h < 0.4 ? 'pluie' : h < 0.66 ? 'gris' : h < 0.78 ? 'brume' : 'clair';
  if (season === 'automne') return h < 0.3 ? 'pluie' : h < 0.52 ? 'gris' : h < 0.64 ? 'brume' : 'clair';
  if (season === 'printemps') return h < 0.3 ? 'pluie' : h < 0.38 ? 'gris' : h < 0.45 ? 'brume' : 'clair';
  return h < 0.14 ? 'orage' : h < 0.24 ? 'pluie' : 'clair';
}
const DAY_LABEL = { clair: '☀️ grand beau', brume: '🌫️ brume', pluie: '🌧️ averses', orage: '⛈️ orages', neige: '❄️ neige', gris: '☁️ gris lyonnais' };
export const dayWeatherLabel = (now) => DAY_LABEL[dayWeather(now)] ?? '';

// Précipitations du moment (0..1), pluie ou neige selon le jour
function precip(now) {
  const type = dayWeather(now);
  if (type === 'clair' || type === 'gris') return 0;
  if (forced()) return type === 'brume' ? 0 : 0.8; // ?meteo= : chute continue
  const k = type === 'brume' ? 0.5 : type === 'orage' ? 1.6 : 2.2; // longueur des averses
  return sharedRain(now, k);
}
export function rainAmount(now = Date.now()) {
  return Math.max(rainFloor, dayWeather(now) === 'neige' ? 0 : precip(now));
}
export function snowAmount(now = Date.now()) {
  return rainFloor > 0 || dayWeather(now) !== 'neige' ? 0 : precip(now);
}
// Brume du jour : la vue reste dégagée (× 1,45 au plus)
export function mistFactor(now = Date.now()) {
  const t = dayWeather(now);
  return t === 'brume' ? 1.35 : t === 'gris' ? 1.2 : 1;
}
// Ciel couvert du jour (0..1) : plafond gris clair, lumière diffuse, sans
// averse (main.js updateEnvironment). Les averses ont leur propre ciel d'orage.
export function overcastAmount(now = Date.now()) {
  const t = dayWeather(now);
  return t === 'gris' ? 1 : t === 'brume' ? 0.5 : t === 'neige' ? 0.55 + 0.4 * snowAmount(now) : t === 'pluie' ? 0.45 : 0;
}
// Chaussée humide sans pluie (couvert lyonnais) : plancher de mouillé
export function dampFloor(now = Date.now()) {
  return dayWeather(now) === 'gris' ? 0.45 : 0;
}
// Couverture de neige au sol (0..0,85) : monte en ~4 min de chute, fond en
// ~15 min. Intégrée sur les 40 dernières minutes au premier appel, puis au
// fil des images : la même chez tous.
let cover = null, coverAt = 0;
export function snowCover(now = Date.now()) {
  if (imposee) return imposee === 'neige' ? 0.85 : 0; // (mode tournage)
  const step = (from, to) => {
    for (let t = from; t < to; t += 5000) {
      const s = snowAmount(t);
      cover = s > 0.15 ? Math.min(0.85, cover + (0.85 / 240) * 5 * s) : Math.max(0, cover - (0.85 / 900) * 5);
    }
  };
  if (cover === null || now - coverAt > 120_000) {
    cover = 0;
    step(now - 40 * 60_000, now);
    coverAt = now;
  } else if (now - coverAt >= 5000) {
    step(coverAt, now);
    coverAt = now - ((now - coverAt) % 5000);
  }
  return cover;
}

function sharedRain(now, k = 1) {
  const cycle = Math.floor(now / CYCLE_MS);
  const t = (now % CYCLE_MS) / CYCLE_MS;
  const h1 = ((cycle * 2654435761) >>> 16 & 1023) / 1023;
  const h2 = ((cycle * 1597334677) >>> 16 & 1023) / 1023;
  const a = 0.06 + h1 * 0.28; // première fenêtre, dans la 1re moitié
  const b = 0.55 + h2 * 0.3; // seconde fenêtre, dans la 2de moitié
  const win = (t0, len) => {
    if (t < t0 || t > t0 + len) return 0;
    const u = (t - t0) / len;
    return Math.min(1, Math.min(u, 1 - u) * 6); // fondu d'entrée/sortie
  };
  return Math.max(win(a, 0.13 * k), win(b, 0.08 * k));
}

export function createWeather(ctx, { audio, camera, renderer, palier, habitacle } = {}) {
  // Les jours de NEIGE (dayWeather), l'averse devient flocons blancs qui
  // tombent lentement, sans bruit ; le type du jour est relu à chaque image.
  let snow = dayWeather() === 'neige';
  const chutes = creerPrecipitations(ctx.scene), _fwd = new THREE.Vector3(), taille = new THREE.Vector2(); // gouttes, flocons, impacts (precipitations.js)
  const eauY = WATER_Y + 0.03, solIci = { y: 0, eau: false };
  function sol(x, z) { // où tombe la goutte : sol, chaussée, eau, dalle de l'arène ; rien sous un toit
    if (ctx.inHiFi) { solIci.y = 0.05; solIci.eau = false; return solIci; }
    const y = ctx.terrainHeight?.(x, z) ?? 0; solIci.eau = !!ctx.waterMask?.isWater?.(x, z) && y < eauY; solIci.y = solIci.eau ? eauY : y + 0.03; return solIci;
  }

  // Gros nuages d'averse : des sprites doux gris sombre très haut, en
  // grappes — 30 sprites au total, coût GPU dérisoire. Ils se lèvent avec
  // la pluie (opacité = amount) et dérivent lentement.
  const cloudTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    for (const [cx2, cy2, r] of [[46, 74, 42], [82, 66, 46], [64, 52, 38]]) {
      const grad = g.createRadialGradient(cx2, cy2, 6, cx2, cy2, r);
      grad.addColorStop(0, 'rgba(74,80,90,0.55)');
      grad.addColorStop(1, 'rgba(74,80,90,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(c);
  })();
  const clouds = [];
  const bound = ctx.worldBound ?? 200;
  let cseed = 4807; // le sommet du Mont Blanc, forcément
  const crand = () => { cseed = (cseed * 1664525 + 1013904223) >>> 0; return cseed / 4294967296; };
  for (let i = 0; i < 10; i++) {
    const gx = (crand() * 2 - 1) * bound * 0.9;
    const gz = (crand() * 2 - 1) * bound * 0.9;
    for (let j = 0; j < 3; j++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: cloudTex, transparent: true, opacity: 0, depthWrite: false,
      }));
      const s = 90 + crand() * 120;
      sp.scale.set(s * (1.3 + crand() * 0.6), s * 0.5, 1);
      sp.position.set(gx + (crand() * 2 - 1) * 70, 185 + crand() * 45, gz + (crand() * 2 - 1) * 70);
      sp.userData.noShadow = true;
      ctx.scene.add(sp);
      clouds.push({ sp, drift: 1.2 + crand() * 1.6 });
    }
  }

  // La brume se resserre sous l'averse : on garde la densité d'origine et
  // on la module (le fog est posé par main.js selon la taille de la carte).
  let baseFog = null;

  ctx.updatables.push((dt) => {
    const now = Date.now();
    // en montagne, l'averse de la vallée tombe en flocons plus haut (limite de la saison)
    const M = ctx.montagne, neigeux = dayWeather(now) === 'neige';
    const haut = !neigeux && M?.snowLine !== undefined && camera.position.y > Math.max(1500, M.snowLine - 150);
    snow = !ctx.inHiFi && (neigeux || haut); ctx.tombeNeige = snow;
    const bas = meteoEnBas(ctx.auDessus), amount = (snow && !haut ? snowAmount(now) : rainAmount(now)) * bas; // (au-dessus des nuages : rien ne tombe)
    // neige au sol (patch global de la brume, render/atmosphere.js)
    const day = ctx.env?.daylight ?? 1;
    // à couvert (basilique, traboules, crypte) : ni neige au sol, ni pluie
    const abri = ctx.sousVoute || ctx.inPocket?.(camera.position.x, camera.position.z);
    setSnowCover(ctx.inHiFi || abri ? 0 : snowCover(now), (0.22 + 0.78 * day) * (1 - 0.26 * Math.max(ctx.env?.overcast ?? 0, ctx.env?.storm ?? 0)));
    audio?.rain?.(snow ? 0 : amount); // la neige tombe en silence

    // La pluie épaissit la brume PAR-DESSUS la densité du palier de qualité.
    // Cette densité de base change quand le joueur change de palier (portée
    // de vue) : on la relit à chaque fois au lieu de la figer une fois pour
    // toutes, sinon la pluie verrouille la brume d'un ancien palier.
    if (ctx.scene.fog?.isFogExp2) {
      const base = (ctx.fogAltitude ?? 1) * ctx.fogBaseDensity || (baseFog ??= ctx.scene.fog.density);
      // arène : brume épaisse de la nuit néon (world/arenaNeon.js)
      ctx.scene.fog.density = ctx.inHiFi ? ARENA_FOG * (ctx.arenaFogMul ?? 1) : base * (1 + (mistFactor(now) - 1) * bas) * (1 + amount * (snow ? 0.8 : 1.4));
      setFogShape(ctx.inHiFi ? 0 : 1); // ville : brume en d³ (render/atmosphere.js)
    }
    for (const c of clouds) {
      // jours couverts : quelques nuages restent même entre deux averses
      const over = ctx.inHiFi ? 0 : ({ pluie: 0.25, orage: 0.3, neige: 0.3, brume: 0.15 }[dayWeather(now)] ?? 0);
      c.sp.material.opacity = Math.max(amount, over) * 0.6 * (1 - smooth(70, 150, camera.position.y)); // (en vol, les nuages en volume)
      c.sp.visible = c.sp.material.opacity > 0.006;
      if (c.sp.visible) {
        c.sp.position.x += c.drift * dt;
        if (c.sp.position.x > bound * 1.1) c.sp.position.x = -bound * 1.1;
      }
    }
    if (amount <= 0.01 || abri) return chutes.couper();
    camera.getWorldDirection(_fwd); renderer?.getDrawingBufferSize(taille); const pieds = ctx.playerPos?.() ?? camera.position, v = habitacle?.(), H = ctx.cityShadows?.hauteurs;
    chutes.maj(dt, { palier: palier?.() ?? 'moyen', k: amount, neige: snow, jour: ctx.inHiFi ? 0.35 : day, pieds, avant: _fwd, vitesse: ctx.vitesseMonde, habitacle: v ?? 0, loupe: v ? loupeDe() : 1, cone: ctx.inHiFi ? 0.78 : 0.25,
      carte: ctx.inHiFi ? null : H, hauteur: taille.y || innerHeight, sol, impacts: ctx.inHiFi || pieds.y - (ctx.terrainHeight?.(pieds.x, pieds.z) ?? 0) < 45 });
  });
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
