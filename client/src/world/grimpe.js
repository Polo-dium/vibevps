// ESCALADE (24/12/2026, demande de Polo : « un mur d'escalade des deux côtés ») — on grimpe À MAIN NUE,
// n'importe où sur les parois de la carrière (couzonRelief.js : colonnes × hauteur, avec leurs bancs et
// leurs surplombs). Avancer = monter, reculer = descendre, côtés = traverser ; les mains se posent l'une
// après l'autre sur la roche. Les DOIGTS fatiguent en grimpant (deux fois plus vite sous un surplomb) et
// se refont à l'arrêt ; vides, on lâche. Trois VOIES équipées (corde de couleur, dégaines, relais) : la
// corde retient la chute, on est chronométré du pied au sommet, et on redescend en rappel. Tout est local.
import * as THREE from 'three';
import { state } from '../state.js';
import { audio } from '../audio.js';

const V_HAUT = 1.3, V_COTE = 1.05, OEIL = 1.5;
const COUT = 3.4, REPOS = 11; // doigts perdus / repris par seconde

export const VOIES = [
  { id: 'debout', nom: 'Le Bloc debout', cote: '5b', mur: 'bloc', x: 2276.6, z: -1712, coul: 0xff5a36, texte: 'face est, au soleil du matin' },
  { id: 'fissure', nom: 'La Fissure', cote: '5c', mur: 'bloc', x: 2259.6, z: -1708, coul: 0x36b6ff, texte: 'face cachée, à l’ombre' },
  { id: 'soixante', nom: 'Soixante mètres de vide', cote: '6a', mur: 'falaise', x: 2272.5, z: -1748, coul: 0xffd23c, texte: 'la grande paroi, deux fois le bloc' },
];
const chrono = (s) => `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')} s`;

export function createGrimpe(ctx, site, H) {
  const murs = { bloc: site.bloc, falaise: site.falaise };
  let g = null, prises = null, corps = null;
  const lire = () => { try { return JSON.parse(localStorage.getItem('lyon_grimpe') ?? '{}'); } catch { return {}; } };
  const garder = (o) => { try { localStorage.setItem('lyon_grimpe', JSON.stringify(o)); } catch { /* stockage indisponible */ } };

  // ---------- voies équipées : corde fixe, dégaines, relais, plaque au pied
  const G = new THREE.Group(); G.name = 'couzon-voies'; ctx.scene.add(G);
  const metal = new THREE.MeshLambertMaterial({ color: 0xb9bec4 });
  for (const V of VOIES) {
    const P = V.P = murs[V.mur], S = V.S = P.proche(V.x, V.z).S, c = P.cadre(S), pts = [];
    V.haut = c.yt; V.bas = c.yb;
    const surf = (y, d) => { const q = P.point(S + 0.6 / (P.s[1] || 1), y); return new THREE.Vector3(q[0] + c.nx * d, y, q[2] + c.nz * d); };
    for (let y = c.yb + 1; y < c.yt - 0.3; y += 1.1) pts.push(surf(y, 0.12));
    pts.push(surf(c.yt - 0.35, 0.10));
    const corde = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.012, 5), new THREE.MeshLambertMaterial({ color: V.coul }));
    corde.name = 'couzon-corde'; G.add(corde);
    const n = Math.floor((c.yt - c.yb - 3) / 3.2), sangle = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.24, 0.02), new THREE.MeshLambertMaterial({ color: V.coul }), n), anneau = new THREE.InstancedMesh(new THREE.TorusGeometry(0.045, 0.011, 5, 10), metal, n * 2), M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(c.nx, c.nz)), un = new THREE.Vector3(1, 1, 1);
    V.points = [];
    for (let i = 0; i < n; i++) {
      const y = c.yb + 3 + i * 3.2, p = surf(y, 0.06);
      V.points.push(y);
      sangle.setMatrixAt(i, M.compose(p, q, un));
      anneau.setMatrixAt(i * 2, M.compose(p.clone().setY(y + 0.15), q, un)); anneau.setMatrixAt(i * 2 + 1, M.compose(p.clone().setY(y - 0.15), q, un));
    }
    G.add(sangle, anneau);
    // plaque peinte au pied
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160;
    const k = cv.getContext('2d'); k.fillStyle = '#efe6cf'; k.fillRect(0, 0, 256, 160); k.fillStyle = '#' + V.coul.toString(16).padStart(6, '0'); k.fillRect(0, 0, 256, 26);
    k.fillStyle = '#2b2620'; k.textAlign = 'center'; k.font = '800 30px Georgia, serif'; k.fillText(V.nom, 128, 74, 236); k.font = '700 26px Georgia, serif'; k.fillText(`${V.cote} · ${Math.round(c.yt - c.yb)} m`, 128, 116);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.45), new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }));
    const lat = [-c.nz, c.nx], d = P.recul(S, c.yb + 1.5) + 0.35;
    pl.position.set(c.x + c.nx * d - lat[0] * 1.1, c.yb + 1.45, c.z + c.nz * d - lat[1] * 1.1); pl.rotation.y = Math.atan2(c.nx, c.nz);
    G.add(pl);
    // relais : on repart en rappel
    const r = surf(c.yt - 0.2, 0.05); V.relais = { x: r.x - c.nx * 0.9, z: r.z - c.nz * 0.9 };
    const pied = c;
    ctx.interactables.push({ x: V.relais.x, z: V.relais.z, r: 2.1, y: c.yt + 0.3, y0: c.yt - 2.5, y1: c.yt + 3.5, when: () => !g, label: `E — Descendre en rappel (${V.nom})`, action: () => entrer(P, S, pied.yt - 1.6, { voie: V, rappel: true }) });
  }
  G.traverse((o) => { if (o.isMesh) { o.userData.noTile = o.userData.noCull = true; o.castShadow = false; o.userData.noShadow = true; } });

  // ---------- encart
  const hud = document.createElement('div');
  hud.id = 'grimpe-hud'; hud.hidden = true;
  hud.style.cssText = 'position:fixed;left:50%;top:calc(16px + env(safe-area-inset-top));transform:translateX(-50%);z-index:12;pointer-events:none;color:#fff;text-align:center;font:700 14px system-ui,sans-serif;text-shadow:0 1px 3px #000';
  hud.innerHTML = '<div class="gt"></div><div style="width:190px;height:7px;border-radius:4px;background:rgba(0,0,0,.45);margin:5px auto 4px;overflow:hidden"><i style="display:block;height:100%;width:100%;background:#ffd98a"></i></div><div class="ga" style="font-weight:500;font-size:12px;opacity:.85"></div>';
  const st = document.createElement('style'); st.textContent = 'body.grimpe #course-hud,body.grimpe #intro-mission{display:none!important}';
  document.body.append(hud, st);
  const [hTxt, hJauge, hAide] = [hud.querySelector('.gt'), hud.querySelector('i'), hud.querySelector('.ga')];

  // ---------- saisir, lâcher
  const recul = (P, S, y) => Math.max(P.recul(S, y + 0.25), P.recul(S, y + 0.9), P.recul(S, y + 1.45), P.recul(S, y + 1.85));
  function entrer(P, S, y, { voie = null, rappel = false } = {}) {
    const c = P.cadre(S);
    ctx.rangerArme?.();
    g = { P, S, y, d: recul(P, S, y) + 0.5, e: 100, t: 0, voie, rappel, t0: performance.now(), bond: 0, saut: true, fin: null };
    const pas = P.s[1] || 1;
    g.pas = pas;
    prises = { l: null, r: null, tour: 'r', bouge: null };
    ctx.grimpe = g;
    ctx.setLook?.(Math.atan2(c.nx, c.nz), rappel ? -0.5 : 0.18);
    ctx.rideFollow(suivre);
    hud.hidden = false; document.body.classList.add('grimpe');
    if (!rappel && voie && y < c.yb + 1.5) ctx.notify?.(`🧗 ${voie.nom} (${voie.cote}) : ${voie.texte}. Le chrono tourne !`);
  }
  function sortir(x, y, z) {
    g = null; prises = null; ctx.grimpe = null; ctx.armsHold = null; hud.hidden = true; document.body.classList.remove('grimpe');
    ctx.rideFollow(null);
    if (x != null) ctx.teleport(x, y, z, ctx.lookYaw());
  }
  function lacher(message) {
    const c = g.P.cadre(g.S), d = g.d + 0.35;
    sortir(c.x + c.nx * d, g.y, c.z + c.nz * d);
    if (message) ctx.notify?.(message);
  }
  ctx.abortRides?.push(() => { if (g) sortir(); });
  corps = [0, 0, 0];
  const suivre = () => g && { x: corps[0], y: corps[1], z: corps[2], eye: OEIL, roll: g.roulis ?? 0 };
  const placer = () => { const c = g.P.cadre(g.S); corps[0] = c.x + c.nx * g.d; corps[1] = g.y; corps[2] = c.z + c.nz * g.d; return c; };

  // ---------- la paroi à portée de main : UNE interaction, reposée 8 fois par seconde
  const prise = { x: 0, z: 0, y: 0, r: 0, label: 'E — Grimper', when: () => !g && prise.r > 0, action: () => {
    const { P, S, y } = prise.vise, v = VOIES.find((V) => V.P === P && Math.abs(V.S - S) * P.s[1] < 2.2 && y < V.bas + 2) ?? null;
    entrer(P, S, Math.max(y, P.cadre(S).yb + 0.1), { voie: v });
  } };
  ctx.interactables.push(prise);
  let att = 0;
  const chercher = () => {
    prise.r = 0;
    const p = ctx.playerPos(), y = p.y; // pieds
    if (p.x < 1990 || p.x > 2510 || p.z < -2150 || p.z > -1450) return;
    const yaw = ctx.lookYaw(), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let best = 2.1;
    for (const P of [murs.bloc, murs.falaise]) {
      const { S, d } = P.proche(p.x, p.z);
      if (d > 14) continue;
      const c = P.cadre(S), ecart = (p.x - c.x) * c.nx + (p.z - c.z) * c.nz - P.recul(S, y + 1.2);
      if (ecart < -0.7 || ecart > best || y < c.yb - 1.5 || y > c.yt - 2.2 || fx * c.nx + fz * c.nz > -0.3) continue;
      best = ecart;
      const q = P.point(S, y + 1.35);
      Object.assign(prise, { x: q[0], y: q[1], z: q[2], r: 2.8, vise: { P, S, y } });
    }
  };

  // ---------- chaque image
  const poser = (m, S, y) => { const q = g.P.point(S, y), c = g.P.cadre(S); m.S = S; m.y = y; m.p = [q[0] + c.nx * 0.05, y, q[2] + c.nz * 0.05]; };
  function mains(dt, c) {
    const P = g.P, L = 0.27 / g.pas;
    if (!prises.l) { prises.l = {}; prises.r = {}; poser(prises.l, g.S - L, g.y + 1.42); poser(prises.r, g.S + L, g.y + 1.68); }
    const b = prises.bouge;
    if (b) {
      b.t = Math.min(1, b.t + dt / 0.2);
      const k = b.t * b.t * (3 - 2 * b.t), o = Math.sin(b.t * Math.PI) * 0.13;
      b.m.p = b.a.map((v, i) => v + (b.b[i] - v) * k + [c.nx, 0, c.nz][i] * o);
      if (b.t >= 1) { prises.bouge = null; audio.footstep?.(0.35); }
    } else {
      const s = prises.tour === 'r' ? 1 : -1, m = prises[prises.tour], a = prises[prises.tour === 'r' ? 'l' : 'r'];
      const sens = g.dy < 0 ? 1.25 : 1.74, vy = g.y + sens, vS = g.S + s * L + (g.dS ?? 0) * 0.25;
      if (Math.abs(vy - m.y) > 0.34 || Math.abs(m.S - vS) * g.pas > 0.34) {
        const de = m.p.slice(); poser(m, vS, vy);
        prises.bouge = { m, a: de, b: m.p, t: 0 }; m.p = de;
        prises.tour = prises.tour === 'r' ? 'l' : 'r';
      } else if (Math.abs(vy - a.y) > 0.5 || Math.abs(a.S - (g.S - s * L)) * g.pas > 0.5) prises.tour = prises.tour === 'r' ? 'l' : 'r';
    }
    ctx.armsHold = { l: prises.l.p, r: prises.r.p, axe: [-c.nz, 0, c.nx] };
  }
  function update(dt) {
    if (!g) { if ((att -= dt) < 0) { att = 0.125; chercher(); } return; }
    dt = Math.min(dt, 0.1);
    const { P } = g, a = ctx.moveAxes(), saut = ctx.jumpHeld();
    g.t += dt;
    if (g.fin) { // rétablissement au sommet : on se hisse, puis on pose les pieds
      g.fin.t = Math.min(1, g.fin.t + dt / 0.75);
      const k = g.fin.t, h = Math.min(1, k * 1.6), v = Math.max(0, (k - 0.35) / 0.65);
      corps = [0, 1, 2].map((i) => g.fin.a[i] + (g.fin.b[i] - g.fin.a[i]) * (i === 1 ? h : v * v * (3 - 2 * v)));
      if (k >= 1) { const { b, voie, temps } = g.fin; sortir(b[0], b[1] + 0.05, b[2]); if (voie) arriver(voie, temps); }
      return;
    }
    if (saut && !g.saut) { lacher(g.voie && !g.rappel ? 'Tu as lâché la voie.' : null); return; }
    g.saut = saut;
    const c0 = P.cadre(g.S);
    if (g.rappel) { // on se laisse filer, en rebondissant sur la roche ; avancer freine
      const v = a.fwd > 0.2 ? 0 : a.fwd < -0.2 ? 8 : 4.6;
      g.bond += dt * (v ? 2.6 : 0); g.y -= v * dt;
      g.d += (recul(P, g.S, g.y) + 0.55 + Math.abs(Math.sin(g.bond)) * 1.1 - g.d) * (1 - Math.exp(-9 * dt));
      placer();
      const h = [corps[0] - c0.nx * 0.42, corps[1], corps[2] - c0.nz * 0.42];
      ctx.armsHold = { l: [h[0], h[1] + 1.55, h[2]], r: [h[0] + c0.nz * 0.12, h[1] + 0.95, h[2] - c0.nx * 0.12], axe: [0, 1, 0] };
      hTxt.textContent = `🪢 ${Math.max(0, Math.round(g.y - c0.yb))} m du sol`; hJauge.style.width = `${Math.max(0, Math.min(100, ((g.y - c0.yb) / (c0.yt - c0.yb)) * 100))}%`;
      hAide.textContent = 'reculer : plus vite · avancer : s’arrêter';
      if (g.y <= c0.yb + 0.25) { const d = P.dExt[P.N(Math.round(g.S))] + 0.9, x = c0.x + c0.nx * d, z = c0.z + c0.nz * d; sortir(x, H(x, z) + 0.05, z); }
      return;
    }
    const surplomb = P.recul(g.S, g.y + 1.7) - P.recul(g.S, g.y + 0.5) > 0.45, bouge = Math.min(1, Math.hypot(a.fwd, a.strafe));
    const k = g.e > 0 ? 1 : 0;
    g.dy = a.fwd * V_HAUT * k; g.dS = (a.strafe * V_COTE * k) / g.pas;
    g.y += g.dy * dt; g.S += g.dS * dt;
    if (!P.ferme) g.S = Math.max(4, Math.min(P.n - 5, g.S));
    const montee = Math.max(0, a.fwd) + Math.abs(a.strafe) * 0.7 + Math.max(0, -a.fwd) * 0.4;
    g.e = Math.max(0, Math.min(100, g.e + (bouge > 0.12 ? -COUT * Math.min(1, montee) * (surplomb ? 2 : 1) : REPOS * (surplomb ? 0.4 : 1)) * dt));
    g.roulis = Math.sin(g.y * 3.6) * 0.012 * bouge + (g.e < 22 ? Math.sin(g.t * 31) * 0.004 : 0);
    g.d += (recul(P, g.S, g.y) + 0.46 - g.d) * (1 - Math.exp(-10 * dt));
    const c = placer();
    mains(dt, c);
    const reste = c.yt - g.y;
    hTxt.textContent = `🧗 ${Math.max(0, Math.round(g.y - c.yb))} m${g.voie ? ` · ${chrono((performance.now() - g.t0) / 1000)}` : ''}`;
    hJauge.style.width = `${g.e}%`; hJauge.style.background = g.e < 25 ? '#ff6a4d' : '#ffd98a';
    hAide.textContent = g.e < 25 ? 'Repose tes doigts : arrête-toi !' : `encore ${Math.max(0, Math.round(reste))} m · sauter : lâcher`;
    if (g.e <= 0) {
      const pt = g.voie && [...g.voie.points].reverse().find((y) => y < g.y + 1);
      if (pt != null && Math.abs(g.S - g.voie.S) * g.pas < 5) { g.y = Math.max(c.yb + 0.3, pt - 1.8); g.S = g.voie.S; g.e = 45; prises.l = prises.r = null; prises.bouge = null; audio.landing?.(); ctx.notify?.('Les doigts ont lâché : la corde t’a retenu.'); } else lacher('Tu n’as plus de doigts ! Arrête-toi de temps en temps pour les reposer.');
      return;
    }
    if (g.y <= c.yb + 0.08 && a.fwd < -0.1) { const d = P.dExt[P.N(Math.round(g.S))] + 0.7, x = c.x + c.nx * Math.max(d, g.d), z = c.z + c.nz * Math.max(d, g.d); sortir(x, H(x, z) + 0.05, z); return; }
    g.y = Math.max(c.yb, g.y);
    if (reste < 1.15 && a.fwd > 0.1) {
      const d = P.dInt[P.N(Math.round(g.S))] - 1.1, x = c.x + c.nx * d, z = c.z + c.nz * d;
      g.fin = { t: 0, a: corps.slice(), b: [x, H(x, z), z], voie: g.voie && Math.abs(g.S - g.voie.S) * g.pas < 9 ? g.voie : null, temps: (performance.now() - g.t0) / 1000 };
      ctx.armsHold = null;
    }
  }
  function arriver(V, t) {
    const o = lire(), avant = o[V.id];
    if (avant == null || t < avant) { o[V.id] = Math.round(t * 10) / 10; garder(o); }
    ctx.notify?.(`🧗 ${V.nom} : au sommet en ${chrono(t)}${avant == null ? ' !' : t < avant ? ' — nouveau record !' : ` (ton record : ${chrono(avant)})`}`);
    audio.reward?.();
  }
  ctx.updatables.push(update);
  return { get etat() { return g; }, entrer, sortir, lacher, voies: VOIES, prise, chercher, groupe: G, avancer: update };
}
