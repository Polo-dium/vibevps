// MUSICIENS DE RUE (28/12/2026, demande de Polo : « un PNJ qui joue de l'instrument avec une musique qu'on aura
// faite, mais il y aura que son instrument ; s'ils sont plusieurs, qu'il y ait plusieurs »). Morceaux ORIGINAUX,
// une piste par instrument (tools/sons/musiciens.py), chacune entendue de là où est celui qui la joue, toutes
// calées sur Date.now() : la même mesure chez tous les joueurs. Les gestes suivent la vraie partition
// (musiciensPartitions.js) : la main droite attaque à l'instant de la note, la gauche va à la bonne case.
import * as THREE from 'three';
import { audio, getAudioGraph } from '../audio.js';
import { MORCEAUX } from './musiciensPartitions.js';
import { accordeon, bretelles, contrebasse, etui, guitare, tabouret } from './instruments.js';
import { avatarsEnabled, buildAvatar, garderVisage } from './avatars.js';
import { visageDe } from './visages.js';
import { rainAmount } from './weather.js';

const PAUSE = 11, PORTEE = 46, CHARGE = 75; // s entre deux fois ; on entend à ; tout se prépare à
const notes = (txt) => txt.split(' ').map((q) => { const m = /^(-?\d+)([a-z])(-?\d+)$/.exec(q); return [m[1] / 100, m[2], +m[3]]; });
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// --- tenue de chaque instrument : place dans le repère du musicien (−z devant, +x à sa droite) ----------------
function cale(o, p, x, z) { const X = V(...x).normalize(), Z = V(...z); Z.addScaledVector(X, -Z.dot(X)).normalize(); const Y = Z.clone().cross(X); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); o.position.set(...p); o.updateMatrix(); }
const _a = V(), _b = V();
const poser = (m, c, p, f, s) => { const q = (m[c] ??= new Array(9)); p.toArray(q, 0); f.toArray(q, 3); s.toArray(q, 6); };
/** curseur dans une piste : `avant` = la dernière note jouée, `depuis` = depuis combien de temps, `apres` = la suivante */
function lecteur(liste) { let i = 0; return (t) => { if (i >= liste.length || liste[i][0] > t) i = 0; while (i + 1 < liste.length && liste[i + 1][0] <= t) i++; const n = liste[i], ok = n[0] <= t; return { avant: ok ? n : null, depuis: ok ? t - n[0] : 9, apres: liste[ok ? i + 1 : i] ?? null }; }; }

export const TENUES = {
  guitare(h, L) {
    const g = guitare(); cale(g, [0.27, 0.72, -0.235], [-0.93, 0.36, -0.1], [-0.05, 0.16, -1]); h.group.add(g); const lire = lecteur(L), M = { coude: [0.9, -0.75, 0.5], prise: 0.8 }; let cas = 2, bat = 0, sens = 1, der = null;
    const loc = (x, y, z) => _a.set(x, y, z).applyMatrix4(g.matrix).clone(), dir = (x, y, z) => _b.set(x, y, z).applyQuaternion(g.quaternion).clone();
    return { objet: g, mains: M, tic(t, dt, joue) {
      const n = lire(t), vise = joue ? (n.apres && n.apres[0] - t < 0.16 ? n.apres : n.avant)?.[2] ?? 2 : 2; cas += (vise - cas) * Math.min(1, dt * 14);
      if (joue && n.avant && n.avant !== der) { der = n.avant; sens = n.avant[1] === 'p' ? 1 : -sens; bat = 1; } bat = Math.max(0, bat - dt * 5.5);
      const large = n.avant?.[1] === 'p' ? 0.05 : 0.012, c = joue ? Math.cos(Math.min(1, n.depuis * 5) * Math.PI) * large * (n.avant?.[1] === 'p' ? 1 : sens) : 0; // (pompe : aller franc vers le bas ; picking : les doigts)
      poser(M, 'r', loc(0.205, 0.115 + c, 0.055 - 0.006 * bat), dir(0.6, -0.76, -0.2 - 0.12 * bat), dir(0.78, 0.6, 0));
      const x = 0.15 + 0.65 * 2 ** (-cas / 12) + 0.02, N = loc(x, 0, 0); N.y -= 0.078; N.z -= 0.026; poser(M, 'l', N, V(0.06, 0.88, 0.42), V(-1, 0.1, 0.02));
    } };
  },
  contrebasse(h, L) {
    const g = contrebasse(); cale(g, [-0.32, 0.25, -0.47], [0.075, 1, 0.12], [0.34, 0, -1]); h.group.add(g); const lire = lecteur(L), M = { coude: [0.9, -0.5, 0.3], prise: 0.62 }; let haut = 1.32, bat = 0, der = null; const loc = (x, y, z) => _a.set(x, y, z).applyMatrix4(g.matrix).clone(), dir = (x, y, z) => _b.set(x, y, z).applyQuaternion(g.quaternion).clone();
    return { objet: g, mains: M, tic(t, dt, joue) {
      const n = lire(t), m = joue ? (n.apres && n.apres[0] - t < 0.2 ? n.apres : n.avant)?.[2] ?? 33 : 33, vise = 1.4 - ((m - 28) % 5) * 0.055; haut += (vise - haut) * Math.min(1, dt * 11);
      if (joue && n.avant && n.avant !== der) { der = n.avant; bat = 1; } const tire = joue && n.apres && n.apres[0] - t < 0.14 ? 1 - (n.apres[0] - t) / 0.14 : 0; bat = Math.max(0, bat - dt * 4.5);
      poser(M, 'r', loc(0.79 - 0.02 * bat, -0.088 - 0.03 * bat + 0.015 * tire, 0.15 + 0.03 * bat), dir(-0.62, 0.76, -0.22), dir(0.76, 0.62, 0));
      poser(M, 'l', loc(haut, 0.088, 0.035), dir(0.15, -0.86, 0.42), dir(1, 0.15, 0.05));
    } };
  },
  accordeon(h, L) {
    const g = accordeon(); g.position.set(0.03, 1.13, -0.245); g.rotation.set(-0.12, 0, 0); h.group.add(g); g.updateMatrix(); const lire = lecteur(L), M = { coude: [0.95, -0.7, 0.3], prise: 0.6 }; let k = 0.4, s = 1, yy = 0, der = null, bat = 0; const loc = (o, x, y, z) => { o.updateMatrix(); _a.set(x, y, z).applyMatrix4(o.matrix); if (o !== g) _a.applyMatrix4(g.matrix); return _a.clone(); };
    h.group.add(bretelles()); return { objet: g, mains: M, tic(t, dt, joue, mesure) {
      const n = lire(t); s = Math.floor(t / (mesure * 2)) % 2 ? -1 : 1; const actif = joue && n.avant && (n.depuis < 0.7 || (n.apres && n.apres[0] - t < 0.05)); if (actif) k = Math.min(1, Math.max(0.12, k + s * dt * 0.42)); else k += (0.35 - k) * Math.min(1, dt * 1.2); g.userData.ouvrir(k);
      if (joue && n.avant && n.avant !== der) { der = n.avant; bat = 1; } bat = Math.max(0, bat - dt * 9); yy += (((n.avant?.[2] ?? 72) - 74) * -0.0075 - yy) * Math.min(1, dt * 12);
      poser(M, 'r', loc(g, 0.17 - 0.008 * bat, yy - 0.02, 0.13), V(-0.16, 0.12, -1), V(0, 1, 0.12)); poser(M, 'l', loc(g.userData.gauche, -0.125, -0.02, 0.1), V(0.12, 0.08, -1), V(0, 1, 0.08));
    } };
  },
};

/** un musicien : `o` = { avatar, instrument, piste, assis } */
export async function musicien(o, liste) {
  garderVisage(o.avatar); const h = await buildAvatar(o.avatar, { seated: !!o.assis }), t = TENUES[o.instrument](h, liste); h.group.name = `musicien-${o.instrument}`; h.group.userData.noTile = h.group.userData.noCull = true; h.group.userData.mains = t.mains; let ph = Math.random() * 6;
  if (o.assis) { const s = tabouret(); s.position.set(0, o.siege ?? 0, o.recul ?? 0.02); h.group.add(s); }
  const tete = h.bone('Bip01_Head'), ax = V(), q = new THREE.Quaternion(), qg = new THREE.Quaternion(), qp = new THREE.Quaternion();
  const pencher = (b, x, y, z, a) => { if (!b) return; b.parent.updateWorldMatrix(true, false); h.group.getWorldQuaternion(qg); ax.set(x, y, z).applyQuaternion(qg); q.setFromAxisAngle(ax, a); b.getWorldQuaternion(qg).premultiply(q); b.parent.getWorldQuaternion(qp).invert(); b.quaternion.copy(qp.multiply(qg)); };
  return { h, o, tic(temps, dt, joue, M) { // `temps` : dans le morceau
    const b = joue ? (temps - M.debut) / M.temps : 0; ph += dt; t.tic(temps, dt, joue, M.mesure * M.temps); h.animate(0, 0);
    const coup = joue ? Math.exp(-((b % 1) + 1) % 1 * 4) : 0, bal = joue ? Math.sin((b / M.mesure) * Math.PI) : Math.sin(ph * 0.5) * 0.4; pencher(tete, 1, 0, 0, -0.1 - 0.07 * coup + (o.regarde ?? 0)); pencher(tete, 0, 0, 1, 0.06 * bal + (o.incline ?? 0)); pencher(h.bone('Bip01_Spine1'), 0, 0, 1, 0.035 * bal);
  } };
}

// --- le son : une source par instrument, toutes parties au même instant ---------------------------------------
const tampons = new Map();
function charger(nom) { // décodé à 24 kHz : la moitié de la mémoire, rien d'audible perdu dehors
  if (!tampons.has(nom)) tampons.set(nom, fetch(`/sons/musique-${nom}.mp3`).then((r) => { if (!r.ok) throw Error(nom); return r.arrayBuffer(); }).then((b) => new (window.OfflineAudioContext ?? window.webkitOfflineAudioContext)(1, 1, 24000).decodeAudioData(b)));
  return tampons.get(nom);
}

/** un groupe installé quelque part : `S` = { id, nom, emoji, morceau, x, y, z, cap, gens: [{ avatar, instrument, d: [x, z], cap }], etui: [x, z, cap] } */
export function poserGroupe(ctx, S, { parle = () => false, dire = null } = {}) {
  const M = MORCEAUX[S.morceau], cycle = M.duree + PAUSE, cs = Math.cos(S.cap), sn = Math.sin(S.cap), monde = (x, z) => [S.x + cs * x + sn * z, S.z - sn * x + cs * z], racine = new THREE.Group(); racine.name = `groupe-${S.id}`; racine.userData.noTile = racine.userData.noCull = true; racine.visible = false; ctx.scene.add(racine);
  let gens = null, demande = false, sources = null, dep = 0, essais = 0, tic = 0, present = true, der = 0; const fwd = V();
  const instant = () => ((Date.now() / 1000 + (S.decalage ?? 0)) % cycle + cycle) % cycle;
  const et = etui(...(S.etuiTaille ?? [1.05, 0.42])); { const [x, z] = monde(S.etui[0], S.etui[1]); et.position.set(x, ctx.terrainHeight?.(x, z) ?? S.y, z); et.rotation.y = S.cap + Math.PI + (S.etui[2] ?? 0); racine.add(et); }
  const it = { x: et.position.x, y: et.position.y + 0.3, z: et.position.z, r: 2.4, label: 'E — Donner une pièce', when: () => racine.visible && gens && !parle(), action() { audio.piece(); lancerPiece(ctx, et.position); const g = gens[S.chef ?? 0]; visageDe(g.h.group).then((v) => { v?.exprimer('joie'); setTimeout(() => v?.exprimer('neutre'), 3500); }); setTimeout(() => dire?.(S.merci, g.h.group), 500); } }; ctx.interactables?.push(it);
  if (S.poi !== false) ctx.pois?.push({ id: S.id, nom: S.nom, emoji: S.emoji, x: S.x, z: S.z });
  function taire() { if (!sources) return; const { ctx: ac } = getAudioGraph(); for (const s of sources) { s.g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.12); try { s.src.stop(ac.currentTime + 0.6); } catch { /* finie */ } } sources = null; }
  async function sonner(p) {
    if (sources || essais > 3 || !(getAudioGraph().ctx?.state === 'running')) return; const jeton = sources = []; const { ctx: ac, master } = getAudioGraph();
    try {
      const B = await Promise.all(S.gens.map((g) => charger(`${S.morceau}-${g.piste ?? g.instrument}`))); if (sources !== jeton) return; const t = instant() + 0.06; if (t > M.duree - 0.5) { sources = null; return; } dep = ac.currentTime + 0.06 - t;
      B.forEach((b, i) => { const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), pan = ac.createStereoPanner(); src.buffer = b; f.type = 'lowpass'; g.gain.value = 0; src.connect(f).connect(g).connect(pan).connect(master); src.start(ac.currentTime + 0.06, t); jeton.push({ src, f, g, pan, i }); }); situer(p);
    } catch (e) { essais++; sources = null; console.warn('Musique de rue indisponible :', e?.message ?? e); }
  }
  function situer() { // volume, côté et distance de CHACUN : on peut s'approcher de la contrebasse
    const { ctx: ac } = getAudioGraph(), cam = ctx.camera, o = _a.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(fwd); const n = Math.hypot(fwd.x, fwd.z) || 1, k = parle() ? 0.14 : 1;
    for (const s of sources) { const [x, z] = monde(...S.gens[s.i].d), dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz, (S.y + 1 - o.y) * 1.4), v = Math.min(1, 3.2 / Math.max(1, d)) ** 0.8 * Math.max(0, 1 - d / PORTEE) * 0.85 * (S.gens[s.i].volume ?? 1) * k; s.g.gain.setTargetAtTime(v, ac.currentTime, 0.09); s.pan.pan.setTargetAtTime((dz * fwd.x - dx * fwd.z) / ((Math.hypot(dx, dz) || 1) * n) * Math.min(1, d / 3) * 0.75, ac.currentTime, 0.09); s.f.frequency.setTargetAtTime(Math.max(1800, 12000 - d * 210), ac.currentTime, 0.2); }
  }
  async function installer() {
    demande = true; try { gens = []; for (const g of S.gens) { const m = await musicien(g, notes(M.pistes[g.piste ?? g.instrument])), [x, z] = monde(...g.d), y = ctx.terrainHeight?.(x, z) ?? S.y; m.h.group.position.set(x, y, z); m.h.group.userData.baseY = y; m.h.group.rotation.y = S.cap + (g.cap ?? 0); racine.add(m.h.group); gens.push(m); visageDe(m.h.group).then((v) => v?.regarder(() => (ctx.playerPos().distanceTo(m.h.group.position) < 5 && Math.sin(performance.now() / 2900 + x) > 0.2 ? ctx.camera?.position : null))).catch(() => {}); } } catch (e) { console.warn('Musiciens indisponibles :', e?.message ?? e); }
  }
  ctx.updatables.push((dt) => {
    const p = ctx.playerPos?.(); if (!p || !avatarsEnabled()) return; const d = Math.hypot(p.x - S.x, p.z - S.z, (p.y - S.y) * 0.7), dehors = ctx.inHiFi || ctx.inPocket?.(p.x, p.z);
    if (!demande && d < CHARGE && performance.now() > 9000) installer(); if (!gens) return;
    // il pleut : on arrête, et on s'en va dès que personne ne regarde ; au sec, on revient de la même façon
    const sec = rainAmount() < 0.12; if (present !== sec) { ctx.camera?.getWorldDirection(fwd); const vu = d < 70 && (S.x - p.x) * fwd.x + (S.z - p.z) * fwd.z > 0; if (!vu || d > 45) present = sec; }
    racine.visible = present && d < 130 && !dehors; if (!racine.visible) { taire(); ctx.musiqueVive = ctx.musiqueVive === S.id ? null : ctx.musiqueVive; return; }
    const t = instant(), joue = sec && t < M.duree - 0.3; ctx.musiqueVive = d < 24 && joue ? S.id : ctx.musiqueVive === S.id ? null : ctx.musiqueVive;
    if ((tic -= dt) <= 0) { tic = 0.1; if (d < PORTEE && joue && !ctx.sousVoute) { if (!sources) sonner(p); else if (sources.length) { const ac = getAudioGraph().ctx; if (Math.abs(ac.currentTime - dep - t) > 0.25) taire(); else situer(p); } } else taire(); }
    if (d > 70) return; for (const g of gens) if (g.h.model.visible || (der++ & 15) === 0) g.tic(t, Math.min(0.1, dt), joue, M);
  });
  return { id: S.id, racine, get gens() { return gens; }, get son() { return sources?.length ?? 0; }, instant, S };
}

// une pièce lancée : elle tourne et tombe où il faut
let sous = null;
export function lancerPiece(ctx, but) {
  if (!sous) { const g = new THREE.CylinderGeometry(0.016, 0.016, 0.003, 12), m = new THREE.MeshPhongMaterial({ color: 0xe0b04a, specular: 0xfff0c0, shininess: 90 }); m.defines = { NO_SNOW: '' }; sous = Array.from({ length: 4 }, () => { const o = new THREE.Mesh(g, m); o.visible = false; o.name = 'piece'; o.userData.noCull = o.userData.noTile = true; ctx.scene.add(o); return { o, t: 9, a: V(), b: V() }; }); ctx.updatables.push((dt) => { for (const s of sous) { if (s.t > 0.62) { s.o.visible = false; continue; } s.t += dt; const k = Math.min(1, s.t / 0.55); s.o.position.lerpVectors(s.a, s.b, k); s.o.position.y += 1.5 * k * (1 - k); s.o.rotation.set(s.t * 21, s.t * 5, 0); } }); }
  const s = sous.find((q) => q.t > 0.62) ?? sous[0], c = ctx.camera; c.getWorldDirection(s.b); s.a.setFromMatrixPosition(c.matrixWorld).addScaledVector(s.b, 0.4); s.a.y -= 0.22; s.b.copy(but); s.b.y += 0.05; s.t = 0; s.o.visible = true;
}
