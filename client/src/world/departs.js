// LES DÉPARTS (23/12/2026, demande de Polo) : dans la salle d'arcade, les
// bornes de VOYAGE — arène, courses, défis, montagne — à part des bornes sur
// lesquelles on joue sur place. Chacune ouvre un choix, puis « m'y emmener » ou
// « me guider ». Les anneaux de départ posés dans la ville ont disparu : on part
// d'ici (les activités restent aussi sur la carte M). Les courses s'annoncent
// dans `ctx.courses` (race.js, airrace.js, parkour.js, choulans.js) ; tout est lu
// au moment d'ouvrir, bien après la construction de la salle.
import { ouvrirChoix } from '../ui/choix.js';
import { voitureArrivee } from './voitureArrivee.js';

/** le monde des Monts d'Or (world/montsdor.js) remplace Lyon : la page se recharge */
export function partirMontsDor() {
  const q = new URLSearchParams(location.search);
  q.set('ville', 'montsdor'); q.delete('arrivee');
  try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* rien */ }
  location.search = q.toString();
}

export function creerDeparts(ctx) {
  const poi = (id) => ctx.pois?.find((p) => p.id === id);
  const loin = (x, z) => { const p = ctx.playerPos(), d = Math.hypot(p.x - x, p.z - z); return d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`; };
  const sol = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  const aller = (x, z, ry) => ctx.teleport(x, sol(x, z) + 0.2, z, ry);
  const guider = (nom, x, z) => ctx.guide?.go({ x, z, label: nom, phone: true });
  // une destination → « m'y emmener » / « me guider »
  const partir = (d) => {
    if (d.direct) return d.direct();
    const options = [{ label: d.emmener ?? 'M’y emmener tout de suite', action: d.aller }];
    if (d.x != null) options.push({ label: `Me guider jusque-là (${loin(d.x, d.z)})`, action: () => guider(d.nom, d.x, d.z) });
    ouvrirChoix({ titre: d.nom, texte: d.texte, options });
  };
  const choisir = (titre, texte, liste) => {
    const l = liste.filter(Boolean);
    if (!l.length) return ctx.notify?.('Rien à lancer ici pour le moment.');
    ouvrirChoix({ titre, texte, options: l.map((d) => ({ label: d.menu ?? d.nom, action: () => partir(d) })) });
  };
  // un lieu de la carte où l'on joue sur place (stand, pétanque, pêche)
  const lieu = (id, nom, texte, dz = 2.5) => { const p = poi(id); return p && { nom, texte, x: p.x, z: p.z, aller: () => aller(p.x, p.z + dz, 0) }; };

  let voiture = null;
  const choulans = () => {
    const c = ctx.courses?.choulans;
    if (!c) return null;
    return {
      nom: '🏎️ La Choulans', texte: 'La montée de Choulans, chrono ou drift, en voiture.', x: c.x, z: c.z,
      emmener: 'M’y emmener, au volant',
      aller: () => { // avant la ligne, dans l'axe de la route, sur le tablier du pont
        ctx.guide?.stop?.();
        voiture ??= voitureArrivee(ctx);
        const y0 = sol(c.x, c.z);
        let d = 8;
        while (d < 34 && Math.abs(sol(c.x - c.dx * (d + 2), c.z - c.dz * (d + 2)) - y0) < 1.2) d += 2;
        voiture.entrer({ type: 'coupe', teinte: 0xc8102e, tp: true }, { x: c.x - c.dx * d, z: c.z - c.dz * d, yaw: Math.atan2(-c.dx, -c.dz), vx: 0, vz: 0, vF: 0 });
      },
    };
  };

  return [
    {
      id: 'arene', titre: 'ARÈNE', sous: ['Bellecour sous l’orage', 'Bots, équipes, zombies'], emoji: '⛈️', couleur: '#ff5a4d',
      label: 'E — ⛈️ Entrer dans l’arène', ouvrir: () => ctx.entrerArene?.(),
    },
    {
      id: 'vtt', titre: 'VTT', sous: ['Trois descentes', 'à travers Lyon'], emoji: '🚵', couleur: '#4fd07a',
      label: 'E — 🚵 Descentes à VTT',
      ouvrir: () => choisir('🚵 Descentes à VTT', 'Quelle descente ?', (ctx.vtt?.courses ?? []).map((c, i) => {
        const [x, z] = c.rack ?? c.T.point(c.dep);
        return { menu: `${c.nom} · ${Math.round(c.T.L / 10) * 10} m`, nom: `🚵 ${c.nom}`, texte: c.texte, x, z, emmener: 'M’y emmener, vélo en main', aller: () => { aller(x, z); ctx.vtt.enfourcher(i); } };
      })),
    },
    {
      id: 'voiture', titre: 'VOITURE', sous: ['Choulans, Monts d’Or', 'La route du Mont Blanc'], emoji: '🏎️', couleur: '#ffb02e',
      label: 'E — 🏎️ Courses en voiture',
      ouvrir: () => {
        const t = ctx.voyage?.depart;
        choisir('🏎️ Courses en voiture', 'Laquelle ?', [
          choulans(),
          { nom: '🍇 Course de côte des Monts d’Or', texte: '3 km de virages au-dessus de Limonest, jusqu’au Mont Verdun. En voiture ou à moto.', emmener: 'Partir pour Limonest', aller: () => partirMontsDor() },
          ctx.courses?.a40 && { nom: '🏁 Bellecour – Chamonix par l’autoroute', menu: 'Bellecour – Chamonix · la vraie autoroute, 221 km', direct: () => ctx.courses.a40.choisir() },
          ctx.voyage && { nom: '🏔️ Lyon → Mont Blanc', texte: '12 km de route des Alpes, trois tunnels. En voiture ou à moto : sur la grille, le panneau « Choisir » propose les deux.', x: t?.x, z: t?.z, emmener: 'Aller à la ligne de départ', aller: () => ctx.voyage.partir('route', 'Lyon') },
        ]);
      },
    },
    {
      id: 'grand-prix', titre: 'GRAND PRIX', sous: ['Au sol ou dans le ciel', 'Contre la montre'], emoji: '🏁', couleur: '#5ab8ff',
      label: 'E — 🏁 Grands Prix de Lyon',
      ouvrir: () => {
        const g = ctx.courses?.grandPrix, a = ctx.airport;
        choisir('🏁 Grands Prix', 'Lequel ?', [
          g && { nom: '🏁 Grand Prix de Lyon', menu: 'Grand Prix de Lyon · à pied, en jetpack ou en voiture', direct: () => { ctx.guide?.stop?.(); aller(g.x, g.z, g.ry); g.partir(); } },
          a && { nom: '✈️ Grand Prix du ciel', menu: 'Grand Prix du ciel · en avion', texte: a.bron ? 'Prends un avion à Bron et file vers Lyon : l’anneau de départ, doré, flotte à l’est de la ville.' : 'Décolle : l’anneau de départ apparaît au-dessus de la piste.', x: a.x, z: a.z, emmener: 'M’emmener à l’aérodrome', aller: () => (a.bron && ctx.voyages ? ctx.voyages.aller('bron') : aller(a.x, a.z + 12, 0)) },
        ]);
      },
    },
    {
      id: 'defis', titre: 'DÉFIS', sous: ['Toits, tir, pétanque', 'et pêche'], emoji: '🎯', couleur: '#d58bff',
      label: 'E — 🎯 Défis de Lyon',
      ouvrir: () => {
        const k = ctx.courses?.parkour;
        choisir('🎯 Défis', 'Lequel ?', [
          k && { nom: '🏃 Parkour des toits', texte: 'D’un toit à l’autre, sans jetpack.', x: k.x, z: k.z, emmener: 'M’y emmener et lancer la course', aller: () => { aller(k.x, k.z, 0); k.partir(); } },
          lieu('stand', '🎯 Stand de tir', 'Une minute, des cibles.'),
          lieu('petanque', '⚫ Pétanque contre Dédé', 'En tête-à-tête, premier à 13.'),
          lieu('peche', '🎣 Coin de pêche', 'Concours du plus gros poisson.', 0),
        ]);
      },
    },
    {
      id: 'montagne', titre: 'CHAMONIX', sous: ['Ski, parapente', 'et motoneige'], emoji: '🏔️', couleur: '#e8f4ff',
      label: 'E — 🏔️ Partir pour Chamonix',
      ouvrir: () => ouvrirChoix({ titre: '🏔️ Chamonix', texte: 'Le train part tout de suite.', options: [{ label: 'Partir à la montagne', action: () => ctx.voyage?.partir('chamonix', 'Lyon-Part-Dieu') }] }),
    },
  ];
}

// ABANDONNER : les courses à anneaux n'ont plus de portique où revenir. Un
// bouton (Retour arrière au clavier) s'affiche tant qu'une course est en cours.
export function boutonAbandon(ctx) {
  const b = document.createElement('button');
  b.id = 'abandon-course'; b.className = 'hidden';
  b.textContent = '✕ Abandonner la course';
  const enCours = () => Object.values(ctx.courses ?? {}).find((c) => c.enCours?.());
  const stop = () => enCours()?.abandonner();
  b.addEventListener('click', (e) => { e.stopPropagation(); stop(); });
  document.body.append(b);
  addEventListener('keydown', (e) => {
    if (e.code !== 'Backspace' || e.repeat || /INPUT|TEXTAREA/.test(e.target?.tagName ?? '')) return;
    if (enCours()) { e.preventDefault(); stop(); }
  });
  let t = 0;
  ctx.updatables.push((dt) => { if ((t -= dt) > 0) return; t = 0.25; b.classList.toggle('hidden', !enCours()); });
}
