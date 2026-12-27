import * as THREE from 'three';
import { ARENA_FOG } from './arenaNeon.js';
import { currentSeason } from './seasons.js';
import { meteoEnBas } from './hauteur.js';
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
  return t === 'gris' ? 1 : t === 'brume' ? 0.5 : t === 'neige' ? 0.55 : t === 'pluie' ? 0.45 : 0;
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

const DROPS = 460; // gouttes simultanées (boîte locale autour de la caméra)
const BOX = 38; // demi-largeur de la boîte de pluie
const H = 26; // hauteur balayée

export function createWeather(ctx, { audio, camera } = {}) {
  // Les jours de NEIGE (dayWeather), l'averse devient flocons blancs qui
  // tombent lentement, sans bruit ; le type du jour est relu à chaque image.
  let snow = dayWeather() === 'neige';
  const positions = new Float32Array(DROPS * 2 * 3);
  const drops = [];
  for (let i = 0; i < DROPS; i++) {
    drops.push({
      x: (Math.random() * 2 - 1) * BOX,
      y: Math.random() * H,
      z: (Math.random() * 2 - 1) * BOX,
      r: Math.random(),
      sway: Math.random() * Math.PI * 2,
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  // alpha par goutte : moins de pluie au CENTRE du regard (17/12/2026,
  // Polo : les traits passaient devant la cible), intacte sur les côtés
  const fades = new Float32Array(DROPS * 2 * 4).fill(1);
  geo.setAttribute('color', new THREE.BufferAttribute(fades, 4));
  const mat = new THREE.LineBasicMaterial({
    color: snow ? 0xeef4fb : 0xaec4d4, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: true,
  });
  const _fwd = new THREE.Vector3();
  const rain = new THREE.LineSegments(geo, mat);
  rain.frustumCulled = false;
  rain.visible = false;
  rain.userData.noShadow = true;
  ctx.scene.add(rain);

  // Éclaboussures au sol : 70 petites couronnes pâles (Points, 1 draw call)
  const SPLASH = 70;
  const sPos = new Float32Array(SPLASH * 3);
  const sLife = new Float32Array(SPLASH);
  const splashGeo = new THREE.BufferGeometry();
  splashGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const splashTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 3;
    g.beginPath(); g.ellipse(16, 20, 11, 5, 0, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.fillRect(15, 6, 2, 9);
    return new THREE.CanvasTexture(c);
  })();
  const splashMat = new THREE.PointsMaterial({
    size: 0.22, map: splashTex, color: 0xcfe0ee, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  const splash = new THREE.Points(splashGeo, splashMat);
  splash.frustumCulled = false;
  splash.visible = false;
  splash.userData.noShadow = true;
  ctx.scene.add(splash);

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
    snow = !ctx.inHiFi && (neigeux || haut);
    const bas = meteoEnBas(ctx.auDessus), amount = (snow && !haut ? snowAmount(now) : rainAmount(now)) * bas; // (au-dessus des nuages : rien ne tombe)
    mat.color.setHex(snow ? 0xeef4fb : 0xaec4d4);
    // neige au sol (patch global de la brume, render/atmosphere.js)
    const day = ctx.env?.daylight ?? 1;
    // à couvert (basilique, traboules, crypte) : ni neige au sol, ni pluie
    const abri = ctx.sousVoute || ctx.inPocket?.(camera.position.x, camera.position.z);
    setSnowCover(ctx.inHiFi || abri ? 0 : snowCover(now), 0.22 + 0.78 * day);
    audio?.rain?.(snow ? 0 : amount); // la neige tombe en silence

    // La pluie épaissit la brume PAR-DESSUS la densité du palier de qualité.
    // Cette densité de base change quand le joueur change de palier (portée
    // de vue) : on la relit à chaque fois au lieu de la figer une fois pour
    // toutes, sinon la pluie verrouille la brume d'un ancien palier.
    if (ctx.scene.fog?.isFogExp2) {
      const base = (ctx.fogAltitude ?? 1) * ctx.fogBaseDensity || (baseFog ??= ctx.scene.fog.density);
      // arène : brume épaisse de la nuit néon (world/arenaNeon.js)
      ctx.scene.fog.density = ctx.inHiFi ? ARENA_FOG * (ctx.arenaFogMul ?? 1) : base * (1 + (mistFactor(now) - 1) * bas) * (1 + amount * (snow ? 0.8 : 1.4)) * (1 + 90 * (ctx.dansNuage ?? 0) ** 2 * (ctx.fogAltitude ?? 1)); // (dansNuage : on traverse la couche)
      setFogShape(ctx.inHiFi ? 0 : 1); // ville : brume en d³ (render/atmosphere.js)
    }
    for (const c of clouds) {
      // jours couverts : quelques nuages restent même entre deux averses
      const over = ctx.inHiFi ? 0 : ({ pluie: 0.25, orage: 0.3, neige: 0.3, brume: 0.15 }[dayWeather(now)] ?? 0);
      c.sp.material.opacity = Math.max(amount, over) * 0.6;
      c.sp.visible = c.sp.material.opacity > 0.006;
      if (c.sp.visible) {
        c.sp.position.x += c.drift * dt;
        if (c.sp.position.x > bound * 1.1) c.sp.position.x = -bound * 1.1;
      }
    }
    if (amount <= 0.01 || abri) {
      splash.visible = false;
      rain.visible = false;
      return;
    }
    rain.visible = true;
    mat.opacity = (snow ? 0.55 : 0.36) * amount;
    // Éclaboussures : les gouttes éclatent au sol autour du joueur
    splash.visible = !snow;
    if (!snow) {
      const pp = ctx.playerPos?.() ?? camera.position;
      splashMat.opacity = 0.5 * amount;
      for (let i = 0; i < SPLASH; i++) {
        sLife[i] -= dt;
        if (sLife[i] <= 0) {
          sLife[i] = 0.12 + Math.random() * 0.16;
          const a = Math.random() * Math.PI * 2, r = 1 + Math.sqrt(Math.random()) * 13;
          const x = pp.x + Math.cos(a) * r, z = pp.z + Math.sin(a) * r;
          // sol : relief en ville, dalle de l'arène (carte hors relief) sinon
          const y = ctx.inHiFi ? 0.06 : (ctx.terrainHeight?.(x, z) ?? 0);
          sPos[i * 3] = x; sPos[i * 3 + 1] = y + 0.05; sPos[i * 3 + 2] = z;
        }
      }
      splashGeo.attributes.position.needsUpdate = true;
    }
    // Gouttes et flocons ANCRÉS DANS LE MONDE (10/12/2026, remarque de Polo :
    // ils suivaient la caméra, sans parallaxe quand on se déplace) : chaque
    // particule vit en coordonnées monde (d.x, d.y, d.z) et tombe dans un
    // vent commun ; seul l'AFFICHAGE est replié dans une boîte de 2·BOX
    // autour de l'œil (modulo), si bien qu'en marchant on les traverse.
    const cam = camera.position;
    const y0 = cam.y - H * 0.45;
    rain.position.set(cam.x, y0, cam.z);
    const wrap = (v, n) => ((v % n) + n) % n;
    const tw = Date.now() / 1000;
    // vent : la neige dérive et ondule, la pluie tombe un peu en biais
    const wx = snow ? 0.9 + 0.5 * Math.sin(tw * 0.13) : 2.4, wz = snow ? 0.4 * Math.cos(tw * 0.11) : 0.8;
    camera.getWorldDirection(_fwd);
    const ey = cam.y - y0; // hauteur de l'œil dans la boîte
    for (let i = 0; i < DROPS; i++) {
      const d = drops[i];
      const vy = snow ? 1.1 + d.r * 0.8 : 34 + d.r * 14;
      d.y -= vy * dt;
      d.x += wx * dt;
      d.z += wz * dt;
      if (snow) { d.sway += dt * 1.3; d.x += Math.cos(d.sway) * 0.35 * dt; d.z += Math.sin(d.sway * 0.7) * 0.25 * dt; }
      // repli autour de l'œil (une particule qui sort par un côté rentre par l'autre)
      const lx = wrap(d.x - cam.x + BOX, 2 * BOX) - BOX;
      const lz = wrap(d.z - cam.z + BOX, 2 * BOX) - BOX;
      const ly = wrap(d.y - y0, H);
      // trait orienté selon la vitesse (pluie : 0,7 m ; flocon : point court)
      const k = snow ? 0.12 / vy : 0.7 / vy;
      const o = i * 6;
      positions[o] = lx; positions[o + 1] = ly; positions[o + 2] = lz;
      positions[o + 3] = lx - wx * k; positions[o + 4] = ly + vy * k; positions[o + 5] = lz - wz * k;
      // dans un cône de ~20° autour du regard et à moins de ~25 m : effacée
      // aux trois quarts (la neige garde tout : elle ne gêne pas la visée)
      let fa = 1;
      if (!snow) {
        const ry = ly - ey, dd = Math.hypot(lx, ry, lz) || 1;
        const cosA = (lx * _fwd.x + ry * _fwd.y + lz * _fwd.z) / dd;
        fa = 1 - 0.78 * smooth(0.93, 0.995, cosA) * (1 - smooth(10, 28, dd));
      }
      const q = i * 8;
      fades[q + 3] = fa; fades[q + 7] = fa;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  });
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
