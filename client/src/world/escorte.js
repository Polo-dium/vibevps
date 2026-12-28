// REJOINDRE UN JOUEUR EN VOL ET LE SUIVRE EN PATROUILLE (28/12/2026, demande de Polo) : l'étiquette, la touche X,
// l'accord de l'autre côté. Le calcul est dans player/escorte.js, le vol dans controls.js (`vehicle.guide`).
// Toucher le manche plus d'un quart de seconde rend la main.
import * as THREE from 'three';
import { creerEscorte, pasEscorte } from '../player/escorte.js';
import * as VOL from '../player/vol.js';
import { EN } from '../i18n.js';
import { state } from '../state.js';
import '../ui/escorte.css';

const T = (fr, en) => (EN ? en : fr), dit = (d) => (d >= 1000 ? `${(d / 1000).toFixed(1).replace('.', EN ? '.' : ',')} km` : `${Math.round(d / 10) * 10} m`);
export function createEscorte(ctx, { controls, net, ui, audio, remotes, isTouch }) {
  const sol = (x, z) => ctx.terrainHeight?.(x, z) ?? 0, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), e = new THREE.Euler();
  const b = document.createElement('button'); b.id = 'escorte'; b.type = 'button'; b.dataset.noi18n = ''; b.innerHTML = '<b></b><small></small>'; document.body.append(b);
  let avec = null, S = null, main = 0, perdu = 0, choix = 0, t = 0, R = null, vu = '', parle = 0;
  const avion = () => { const v = controls.vehicle; return v?.plane && v.orientation && !v.remoteControl && !v.helico && !ctx.inHiFi && !ctx.ejection?.enCours ? v : null; };
  const enAir = () => controls.position.y - sol(controls.position.x, controls.position.z) > 25;
  const autres = () => remotes.enVol().filter((r) => r.p[1] - sol(r.p[0], r.p[2]) > 12).sort((a, c) => Math.hypot(a.p[0] - controls.position.x, a.p[2] - controls.position.z) - Math.hypot(c.p[0] - controls.position.x, c.p[2] - controls.position.z));

  function rejoindre(id) {
    const v = avion(); if (!v) { ui.toast(T('✈️ Il faut être aux commandes d’un avion pour rejoindre quelqu’un.', '✈️ You need to be flying a plane to join someone.')); return false; }
    if (!enAir()) { ui.toast(T('✈️ Décolle d’abord : le pilote automatique prend la suite en vol.', '✈️ Take off first: the autopilot takes over in the air.')); return false; }
    const l = autres(), c = l.find((r) => r.id === id) ?? l[choix % Math.max(1, l.length)]; if (!c) { ui.toast(T('Personne d’autre n’est en vol pour l’instant.', 'Nobody else is flying right now.')); return false; }
    // du côté où l'on se trouve déjà par rapport à sa route
    const cote = (controls.position.x - c.p[0]) * -c.v[2] + (controls.position.z - c.p[2]) * c.v[0] >= 0 ? 1 : -1;
    avec = { id: c.id, nom: c.nom }; S = creerEscorte(cote); main = perdu = 0; v.guide = guider; net.send({ t: 'patr', id: c.id, on: 1 }); audio.click?.();
    ui.toast(T(`🤝 Pilote automatique : on rejoint ${c.nom}. Touche le manche pour reprendre la main.`, `🤝 Autopilot: joining ${c.nom}. Move the stick to take back control.`), 4500); return true;
  }
  function rompre(pourquoi) {
    if (!avec) return; const v = controls.vehicle; if (v?.guide === guider) { v.guide = null; if (v.jet) { const h = Math.max(0, controls.position.y - sol(controls.position.x, controls.position.z)); let g = 0; while (g < 1 && VOL.visee(g, h) < v.speed) g += 0.02; v.throttle = Math.min(1, g); } else v.throttle = Math.min(1, v.speed / (v.maxSpeed ?? 68)); }
    net.send({ t: 'patr', id: avec.id, on: 0 }); avec = S = R = null; if (pourquoi) ui.toast(pourquoi, 3500);
  }
  /** appelé par controls.js à la place des commandes : pose vitesse et assiette ; false = je rends la main */
  function guider(dt, p, v, vel, cmd, active) {
    if (!avec || !avion()) { rompre(); return false; }
    main = active && Math.max(Math.abs(cmd.tangage), Math.abs(cmd.roulis), Math.abs(cmd.lacet)) > 0.35 ? main + dt : 0;
    if (main > 0.25) { rompre(T('🕹️ Tu as la main.', '🕹️ You have control.')); return false; }
    const c = remotes.enVol(avec.id)[0];
    if (!c) { if ((perdu += dt) > 4) { rompre(T(`${avec.nom} n’est plus en vol : à toi.`, `${avec.nom} is no longer flying: your aircraft.`)); return false; } vel.y += (0 - vel.y) * dt; v.speed = vel.length(); return true; } perdu = 0;
    e.set(c.tangage, c.cap, c.roulis, 'YXZ'); y.set(0, 1, 0).applyEuler(e);
    const h = Math.max(0, p.y - sol(p.x, p.z)), max = v.jet ? VOL.pointe(h) : v.maxSpeed ?? 68;
    R = pasEscorte(S, { p: [p.x, p.y, p.z], v: [vel.x, vel.y, vel.z] }, { p: c.p, v: c.v, cap: c.cap, haut: y.toArray() }, dt, { max, min: v.jet ? 78 : 17, plafond: v.ceiling, sol });
    vel.fromArray(R.v); v.speed = vel.length();
    z.copy(vel).divideScalar(-(v.speed || 1)); y.fromArray(R.haut); x.crossVectors(y, z); if (x.lengthSq() < 1e-4) return true; x.normalize(); y.crossVectors(z, x); q.setFromRotationMatrix(m4.makeBasis(x, y, z));
    v.orientation.slerp(q, 1 - Math.exp(-7 * dt)).normalize();
    v.throttle = v.jet ? Math.min(1, v.speed / VOL.pointe(h)) : Math.min(1, v.speed / (v.maxSpeed ?? 68)); // (moteur et postcombustion suivent)
    return true;
  }
  function maj(dt) {
    if ((t -= dt) > 0) return; t = 0.2;
    const v = avion(); if (avec && !v) rompre();
    const l = v && !avec && enAir() ? autres() : null, montre = (avec || l?.length) && !state.photoMode && !state.overlayOpen;
    if (avec && R) {
      if (R.phase === 'patrouille' && !S.fait) { S.fait = true; audio.reward?.(); ui.toast(T(`🤝 En patrouille avec ${avec.nom}. Profite de la vue !`, `🤝 In formation with ${avec.nom}. Enjoy the view!`), 4000); }
      if ((R.tropVite || R.tropLent) && performance.now() - parle > 15000) { parle = performance.now(); ui.toast(R.tropVite ? T(`💨 ${avec.nom} va plus vite que toi : demande-lui de lever le pied.`, `💨 ${avec.nom} is faster than you: ask them to slow down.`) : T(`🐢 ${avec.nom} vole trop lentement pour ton avion.`, `🐢 ${avec.nom} is flying too slowly for your plane.`), 4000); }
    }
    const mot = !montre ? '' : avec ? `${R?.phase === 'patrouille' ? T('🤝 En patrouille avec', '🤝 In formation with') : T('🤝 On rejoint', '🤝 Joining')} ${avec.nom}` : `${T('🤝 Rejoindre', '🤝 Join')} ${l[choix % l.length].nom}`;
    const bas = !montre ? '' : avec ? `${R && R.phase !== 'patrouille' ? `${dit(R.d)} · ` : ''}${isTouch ? T('toucher : rompre', 'tap: break off') : T('X : rompre', 'X: break off')}` : `${dit(Math.hypot(...l[choix % l.length].p.map((c, i) => c - controls.position.getComponent(i))))}${isTouch ? '' : ' · X'}`;
    const cle = `${mot}|${bas}`; if (cle === vu) return; vu = cle; b.style.display = montre ? 'block' : 'none'; b.classList.toggle('actif', !!avec); b.children[0].textContent = mot; b.children[1].textContent = bas;
  }
  const appui = () => (avec ? rompre(T('🕹️ Tu as la main.', '🕹️ You have control.')) : rejoindre());
  for (const n of ['pointerdown', 'touchstart']) b.addEventListener(n, (ev) => { ev.stopPropagation(); if (n === 'pointerdown') { ev.preventDefault(); appui(); } }, { passive: n === 'touchstart' });
  addEventListener('keydown', (ev) => { if (ev.code !== 'KeyX' || ev.repeat || !avion() || (!avec && !enAir()) || state.overlayOpen || /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '')) return; if (!avec && !autres().length) return; ev.preventDefault(); ev.stopImmediatePropagation(); appui(); }, true);
  addEventListener('lyon:escorte', () => (avec ? appui() : rejoindre()));
  net.on('patr', (m) => {
    const nom = remotes.nom(m.id) ?? m.name ?? '?';
    if (m.on && avec?.id === m.id) { rompre(T(`${nom} te suit déjà : c’est toi qui mènes.`, `${nom} is already following you: you lead.`)); return; } // (deux pilotes automatiques qui se suivent tourneraient en rond)
    ui.toast(m.on ? T(`🤝 ${nom} arrive se mettre en patrouille avec toi. Vole régulier !`, `🤝 ${nom} is joining your formation. Fly steady!`) : T(`${nom} quitte la patrouille.`, `${nom} leaves the formation.`), 3500);
  });
  ctx.updatables.push(maj);
  return (ctx.escorte = { rejoindre, rompre, autres, get avec() { return avec; }, get etat() { return R; } });
}
