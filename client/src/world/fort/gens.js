// LES GENS DU FORT (24/12/2026) : six personnages qui parlent, quelques-uns qui travaillent. Leurs corps
// ne sont chargés qu'avec leur salle. `jouer(scene)` enchaîne des répliques écrites (shared/fort-textes.js) :
// voix enregistrée, lèvres, mine, sous-titre ; `causer(id)` ouvre la conversation libre.
import { varier } from '../variantes.js';
import { YA, YB, YR, AX, CZ, RADOME } from './plan.js';
import { buildHuman } from '../human.js';
import { garderVisage, swapForAvatar } from '../avatars.js';
import { donnerVisage } from '../visages.js';
import { makeLabelSprite, setLabel } from '../missions.js';
import { audio } from '../../audio.js';
import { EN } from '../../i18n.js';
import { GENS, SALUTS, SCENES } from '../../../../shared/fort-textes.js';
import { sousTitre } from './textes.js';

const E = Math.PI / 2, TENUE = { shirt: 0x33454f, pants: 0x33454f, hair: 0x2a2320 };
// salle, corps, place [x, y, z, cap], tenue du repli sculpté (palier Bas)
const POSTES = {
  mornant: { piece: 'haut', corps: 'fort_male_01', p: [-332.6, YA, CZ + 3.4, E], look: { ...TENUE, style: 'casquette' } },
  brindas: { piece: 'commande', corps: 'fort_male_04', p: [AX + 3.6, YB, -295.9, Math.PI], look: { shirt: 0x1f2f55, pants: 0x1f2f55, hair: 0xc9c5bd, veste: true, style: 'court' } },
  zita: { piece: 'hangar', corps: 'fort_female_02', p: [AX + 7.4, YB, -163.5, 0.5], look: { shirt: 0xe8c62c, pants: 0x1c4f96, hair: 0xc9a56a, fem: true, jupe: false, style: 'court' } },
  octave: { piece: 'boule', corps: 'male_adult_11', p: [RADOME.x + 1.2, YR, CZ - 5.6, 2.2], look: { shirt: 0x2b2a28, pants: 0x4d6d8c, hair: 0x8a5a35 } },
  vernaison: { piece: 'labo', corps: 'fort_male_02', p: [-151.8, YB, -276.9, 2.7], look: { shirt: 0xe9ebe6, pants: 0x2b2b28, hair: 0xb8b6b0, veste: true, style: 'chauve' } },
  soucieu: { piece: 'infirmerie', corps: 'fort_male_03', p: [-160.4, YB, -253.4, -0.6], look: { shirt: 0xe9ebe6, pants: 0xe2e4de, hair: 0xb8b6b0, veste: true } },
};
const INVITES = { mornant: 'Parler à l’adjudant-chef', brindas: 'Parler au général', zita: 'Parler à Zita', octave: 'Parler à Octave', vernaison: 'Parler au professeur', soucieu: 'Parler au docteur' };
// ceux qui travaillent, sans rien dire : [salle, corps, x, y, z, cap, posture]
const FIGURANTS = [
  ['commande', 'fort_male_01', AX - 14.2, YB - 0.45, -298.65, -0.5, 'assis'],
  ['commande', 'fort_male_01', AX + 8.8, YB - 0.9, -303.15, 0.25, 'assis'],
  ['commande', 'fort_female_01', AX - 5.9, YB, -295.6, 0.35, 'debout'],
  ['galerie', 'fort_male_01', -262, YB, CZ - 3.4, -E, 'ronde'],
  ['hangar', 'aviateur', AX - 3.6, YB, -153.2, -2.4, 'debout'], // (les deux modèles de Polo, 28/12/2026)
  ['haut', 'soldat', -345.5, YA, CZ - 3.6, E, 'debout'],
  ['mess', 'fort_male_01', -126.4, YB, -276, 0, 'debout'],
];

export function peuplerFort(ctx, fort) {
  const gens = {}, muets = new Set(), pos = () => ctx.playerPos?.();
  const poser = (g, look, corps, [x, y, z, cap], seated) => {
    const B = buildHuman({ ...look, seated }), h = B.group; h.position.set(x, y, z); h.rotation.y = cap; h.userData.baseY = y; g.add(h);
    const o = { g: h, av: null, get corps() { return this.av ?? B; }, get groupe() { return h.userData.avatar?.group ?? h; } };
    swapForAvatar(ctx, h, garderVisage(corps), { seated, pret: (a) => { o.av = a; a.group.traverse((m) => { m.userData.noShadow = true; }); if (corps === 'soldat') varier(a, corps, 2).catch(() => {}); } });
    return o;
  };
  const rondes = [], soldats = []; // (soldats : ceux qu'on peut toucher, alerte.js)
  const arriver = (piece) => {
    const g = fort.pieces[piece].g;
    for (const [id, P] of Object.entries(POSTES)) if (P.piece === piece) {
      const o = poser(g, P.look, P.corps, P.p); gens[id] = Object.assign(o, { id, P, cap: P.p[3] });
      const m = makeLabelSprite('❗', 0.55); m.position.set(P.p[0], P.p[1] + 2.15, P.p[2]); m.userData.repereJeu = true; m.visible = false; g.add(m); o.bulle = m; if (signes[id]) signaler(id, signes[id]);
      donnerVisage(ctx, `fort_${id}`, () => o.av?.group ?? null);
      ctx.interactables.push({ x: P.p[0], z: P.p[2], y: P.p[1] + 1.45, y0: P.p[1] - 1.2, y1: P.p[1] + 2.4, r: 3.2, when: () => !muets.has(id) && !fort.rouge?.actif, get label() { return parle?.qui === id ? 'E — …' : `E — ${INVITES[id]}`; }, action: () => { const autre = parle && parle.qui !== id && !fort.histoire?.enScene(); if (parle && !autre) return passer(); if (autre) passer(); setTimeout(() => fort.emettre('parler', id), autre ? 220 : 0); } });
    }
    for (const [p, corps, x, y, z, cap, posture] of FIGURANTS) if (p === piece) { const o = Object.assign(poser(g, { ...TENUE, fem: /female/.test(corps), jupe: false }, corps, [x, y, z, cap], posture === 'assis'), { piece, posture, ou: [x, y, z, cap], hors: false }); soldats.push(o); if (posture === 'ronde') rondes.push(Object.assign(o, { x0: -270, x1: -218, s: 1, pause: 0 })); }
  };
  for (const p of Object.keys(fort.pieces)) arriver(p);
  fort.sur('piece', arriver);

  // ---------- parler
  let parle = null, fini = null, suite = 0;
  const visage = (id) => ctx.visages?.[`fort_${id}`]?.().catch(() => null) ?? Promise.resolve(null);
  const passer = () => { const f = fini; if (f) { audio.taire(); f(); } };
  /** une réplique ; `radio` : entendue dans un haut-parleur, où que soit celui qui parle */
  async function dire(qui, texte, voix, mine = 'neutre', radio = false) {
    const n = ++suite; parle = { qui }; let ms = 1300 + texte.length * 62, s = 0;
    if (voix && !EN) { // (au plus une seconde d'attente : la réplique s'affiche de toute façon)
      await Promise.race([Promise.resolve(audio.chargerVoix(`fort/${voix}`)).catch(() => null), new Promise((r) => setTimeout(r, 1000))]);
      if (n !== suite) return; s = audio.voix(`fort/${voix}`, { tel: !!radio }) || 0; if (s) ms = s * 1000 + 260;
    }
    sousTitre(GENS[qui].nom.split(',')[0], texte, ms + 250, radio ? '#8ff0d8' : '#ffd9a0');
    const f = radio ? null : await visage(qui); gens[qui]?.av?.talk?.(true);
    if (f && n === suite) { f.montrer(); f.exprimer(mine); f.parler(s ? audio.signalVoix() : () => 0.25 + 0.25 * Math.sin(performance.now() / 70)); }
    await new Promise((ok) => { fini = ok; setTimeout(ok, ms); });
    if (f) f.parler(null); gens[qui]?.av?.talk?.(false); if (n === suite) { parle = null; fini = null; }
  }
  /** une scène écrite, réplique après réplique ; `avant(i)` : ce qui se passe quand la i-ème commence */
  async function jouer(nom, avant) {
    const l = SCENES[nom]; for (let i = 0; i < l.length; i++) audio.chargerVoix?.(`fort/${nom}_${i}`);
    for (let i = 0; i < l.length; i++) { avant?.(i); const [qui, fr, en, mine, radio] = l[i]; await dire(qui, EN ? en : fr, `${nom}_${i}`, mine, radio); await new Promise((r) => setTimeout(r, 160)); }
    for (const q of new Set(l.map((r) => r[0]))) visage(q).then((f) => { if (parle?.qui !== q) f?.masquer(); });
  }
  const dernier = {};
  const salut = (id) => { const l = SALUTS[id], i = dernier[id] = dernier[id] === undefined ? 0 : (dernier[id] + 1) % l.length, [fr, en, mine] = l[i]; return { texte: EN ? en : fr, voix: EN ? null : `fort/${id}_${i}`, mine, i }; };
  function causer(id) {
    if (ctx.talkTo?.(`fort_${id}`, { title: GENS[id].nom, emoji: GENS[id].emoji, timbre: GENS[id].timbre, sansMission: true, salut: () => salut(id), fallback: () => salut(id).texte })) return;
    const s = salut(id); dire(id, s.texte, `${id}_${s.i}`, s.mine);
  }
  // ---------- signes au-dessus des têtes (❗ on t'attend, 💬 rien de spécial)
  const signes = {};
  const signaler = (id, signe) => { signes[id] = signe; const b = gens[id]?.bulle; if (!b) return; b.visible = !!signe; if (signe) setLabel(b, signe); };

  ctx.updatables.push((dt) => {
    const q = pos(); if (!q || !fort.dedans) return;
    for (const o of Object.values(gens)) { // il se tourne vers qui lui parle
      const G = o.groupe, [x, y, z, cap] = o.P.p; if (Math.abs(q.y - y) > 3) continue;
      const d = Math.hypot(q.x - x, q.z - z), vise = o.regarde ?? (d < 4.2 || (parle?.qui === o.id && d < 14) ? Math.atan2(-(q.x - x), -(q.z - z)) : cap);
      let e = vise - G.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); if (Math.abs(e) > 0.03) G.rotation.y += e * (1 - Math.exp(-dt * 4));
      if (o.bulle?.visible) o.bulle.position.y = y + 2.15 + 0.05 * Math.sin(performance.now() / 380);
    }
    for (const o of rondes) { // le factionnaire de la galerie
      const G = o.groupe; if (o.hors || fort.rouge?.actif) { G.userData.allure = 0; continue; } if (o.pause > 0) { o.pause -= dt; G.userData.allure = 0; continue; }
      if (Math.hypot(q.x - G.position.x, q.z - G.position.z) < 1.8 && Math.abs(q.y - G.position.y) < 2) { G.userData.allure = 0; continue; } // (il te laisse passer)
      const vx = 1.15 * o.s; G.position.x += vx * dt; G.rotation.y = o.s > 0 ? -E : E; G.userData.allure = 1.15 * 2.6; if ((o.s > 0 && G.position.x > o.x1) || (o.s < 0 && G.position.x < o.x0)) { o.s = -o.s; o.pause = 4; }
    }
  });
  return { gens, soldats, muets, dire, jouer, causer, signaler, passer, occupe: () => !!parle, POSTES, FIGURANTS };
}
