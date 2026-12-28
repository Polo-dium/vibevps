import { tenue } from '../tenues.js';
import { state } from '../state.js';
import { audio } from '../audio.js';
import { EMOTES, suivant, codeEmote } from '../../../shared/emotes.js';
import { createRoue } from '../ui/roue.js';

// MES EMOTES (24/12/2026). Le geste part aux autres par l'état réseau (`em`, controls.js) ;
// chez soi, hors de l'arène, on passe en VUE DE DOS le temps du geste (player/chase.js) :
// le corps garde son cap, la caméra tourne autour. Dans l'arène on reste à la première
// personne (une caméra déportée verrait par-dessus un conteneur) : les autres voient le geste.
// Bouger, sauter, s'accroupir, tirer ou monter quelque part l'arrête.
export function createEmotes(ctx, { controls, weapon, selfBody, ui }) {
  let e = null, dernier = codeEmote('doigt'), code = 0, dernierA = 0;
  const libre = () => !controls.vehicle && !state.driving && !controls.flying && !controls.parachuteOpen && !state.killcam && !state.photoMode &&
    !state.tagMode && !state.peche && !state.zDown && !ctx.hideSelfBody && !ctx.dansCoco && !ctx.courseVtt && !state.tournage &&
    (!ctx.selfPose || ctx.selfPose === e?.pose) && !state.engin;
  function jouer(n) {
    const E = EMOTES[n];
    if (!E || performance.now() - dernierA < 350) return false;
    if (tenue().sobre && !['salut', 'bravo', 'montrer', 'assis'].includes(E.id)) { ui.toast('Pas dans cette tenue.'); return false; } // (le poilu ne plaisante pas)
    if (!libre() || !controls.onGround) { ui.toast('😜 Les emotes, c’est les deux pieds par terre.'); return false; }
    arreter(false);
    dernierA = performance.now();
    dernier = n;
    code = suivant(n, code);
    const arme = !ctx.inHiFi && state.weaponEquipped;
    if (arme) weapon.toggle(false); // on la reprend dès qu'on bouge
    e = { E, n, code, t0: performance.now(), yaw: controls.yaw, accroupi: controls.crouched, arene: !!ctx.inHiFi, arme };
    if (!e.arene) { selfBody.load(); e.pose = { yaw: e.yaw, emote: code, crouch: false }; ctx.selfPose = e.pose; }
    else if (E.id === 'doigt') ctx.flipOff?.();
    else ui.toast(`${E.emoji} Les autres te voient faire.`);
    state.emote = { em: code, yaw: e.yaw };
    navigator.vibrate?.(10);
    return true;
  }
  function arreter(rendreArme = true) {
    if (!e) return;
    if (ctx.selfPose === e.pose) ctx.selfPose = null;
    if (rendreArme && e.arme && !state.weaponEquipped && libre()) weapon.toggle(true);
    e = null;
    state.emote = null;
  }
  const roue = createRoue({ choisir: jouer });
  function update() {
    if (roue.ouverte && (state.overlayOpen || !libre())) roue.fermer();
    if (!e) return;
    const t = (performance.now() - e.t0) / 1000;
    const bouge = controls.moveIntent() || controls.isMoving() || !controls.onGround || controls.crouched !== e.accroupi;
    const tire = state.weaponEquipped && (!e.arene || weapon.ads > 0.1 || state.tireA > e.t0);
    if ((t > 0.12 && (bouge || tire)) || !libre() || (e.E.duree && t > e.E.duree) || !!ctx.inHiFi !== e.arene) arreter();
  }
  return {
    jouer, arreter, update, roue,
    repeter: () => jouer(dernier),
    get enCours() { return e?.E ?? null; },
    /** vue de dos voulue par le geste en cours */
    get vue() { return !!e && !e.arene; },
  };
}
