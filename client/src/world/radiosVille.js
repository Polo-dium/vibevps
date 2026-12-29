import { creerPoste } from '../radioSource.js';
import { STATIONS, MUS_RADIO, stationDe, stationVoiture, stationBar, hachage, enOnde, enAntenne, stationApres } from '../radios.js';
import { lyonXZ } from './squares.js';

// LES RADIOS DANS LE JEU (22/12/2026, demande de Polo) :
// - AUTORADIO de toutes les voitures conduites (B ou 📻) : station de la
//   voiture, ou celle qu'on a choisie (gardée d'une fois sur l'autre) ; les
//   autres joueurs l'entendent (champ réseau `mus` existant). COUPER / REMETTRE
//   (24/12/2026, demande de Polo) : 📻 ou B maintenu, ou le bouton du bandeau ;
//   retenu d'une voiture à l'autre, un appui bref la rallume ;
// - VOITURES DES PNJ : une sur deux environ a la radio, étouffée par les
//   vitres, on l'entend quand elle passe ou attend au feu ;
// - TERRASSES et Café des Gones : bouchon le jour, blues le soir ;
// - LE SUCRE (toit de la Sucrière) : techno la nuit, sourde à travers les
//   murs depuis le quai, franche sur le toit.
// Trois postes au plus (soi, une voiture, un lieu), les stations étant calées
// sur l'horloge commune. Rien dans l'arène, les traboules, au tournage.

const NIVEAU = { moi: 0.34, voiture: 0.2, terrasse: 0.24, cafe: 0.28, sucre: 0.42 };
const R_VOITURE = 26, R_TERRASSE = 24, R_SUCRE = 130;
const lire = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch { /* stockage refusé */ } };

export function createRadiosVille(ctx, { controls, state, env, ville, parle: enTrainDeParler }) {
  const moi = creerPoste(), auto = creerPoste(), lieu = creerPoste();
  // `lyon_radio` : station choisie, '0' = coupée ; `lyon_radio_avant` : celle d'avant la coupure
  const valide = (v) => (enAntenne(+v) ? +v : null);
  let coupee = lire('lyon_radio') === '0', choix = valide(lire('lyon_radio')) ?? valide(lire('lyon_radio_avant')); // null = station de la voiture
  const retenir = () => { ecrire('lyon_radio', coupee ? '0' : String(choix ?? '')); ecrire('lyon_radio_avant', String(choix ?? '')); document.body.classList.toggle('radio-coupee', coupee); };
  document.body.classList.toggle('radio-coupee', coupee);
  let rue = lire('lyon_radios_rue') !== '0';
  let vehicule = null, maStation = 0, tick = 0;
  let suivie = null, endroit = null, titreVu = '';

  // --- Affichage : station et titre, quelques secondes ---------------------
  const hud = document.createElement('div');
  hud.id = 'radio-hud';
  hud.dataset.noi18n = '';
  document.body.appendChild(hud);
  let cache = 0;
  function montrer(st, titre) {
    hud.textContent = '';
    const b = document.createElement('b'), s = document.createElement('span');
    b.textContent = st ? `${st.emoji} ${st.nom}` : '🔇 Radio coupée';
    s.textContent = st ? `${titre} · ${st.genre}` : '';
    const c = document.createElement('button');
    c.textContent = st ? '🔇 Couper' : '📻 Rallumer';
    c.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true }); // (ni regard ni volant pour ce doigt)
    c.onclick = () => basculer();
    const t = document.createElement('i');
    t.textContent = st ? 'B : suivante · B maintenu : couper' : 'B : rallumer';
    hud.append(b, s, c, t);
    hud.classList.add('on');
    clearTimeout(cache);
    cache = setTimeout(() => hud.classList.remove('on'), 4500);
  }

  const enVoiture = () => {
    const v = controls.vehicle;
    return state.driving && v && !v.plane && !v.bike && !v.moto && !v.remoteControl ? v : null;
  };
  const parDefaut = (v) => stationVoiture(hachage(v.rig?.paint ?? 7, (v.kind ?? '').length * 31), { nuit: env.night > 0.5, montagne: !!ville });

  const voulue = (v) => (coupee ? 0 : choix ?? parDefaut(v));
  function mettre(v, recherche) {
    retenir();
    maStation = voulue(v);
    const o = moi.regler(maStation, maStation ? NIVEAU.moi : 0, { recherche });
    titreVu = o?.titre ?? '';
    montrer(stationDe(maStation), titreVu);
    return true;
  }
  // Station suivante (… → 10 → 1) ; radio coupée : on la rallume où elle était
  function suivante() {
    const v = enVoiture();
    if (!v) return false;
    if (coupee) return basculer();
    choix = stationApres(maStation);
    return mettre(v, true);
  }
  // Couper / remettre, tout de suite
  function basculer() {
    const v = enVoiture();
    if (!v) return false;
    coupee = !coupee;
    navigator.vibrate?.(14);
    return mettre(v, false);
  }

  // --- Lieux fixes -----------------------------------------------------------
  let sucre = null;
  if (!ville && ctx.terraceSpots) { // vraie carte seulement
    const [x, z] = lyonXZ(45.73724, 4.81505, ctx.osmScale ?? 1); // milieu de la Sucrière
    sucre = { x, z, toit: Math.max(0, ctx.terrainHeight?.(x, z) ?? 0) + 9 };
    ctx.pois?.push({ id: 'sucre', nom: 'Le Sucre (toit de la Sucrière)', emoji: '🎧', x, z });
  }

  function chercheVoiture(p) {
    let best = null, bd = R_VOITURE;
    const cars = ctx.trafficMoving ?? [];
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c.x == null || c.y < -30 || hachage(i, 11) % 100 >= 48) continue;
      const d = Math.hypot(c.x - p.x, (c.y - p.y) * 2, c.z - p.z) - (c === suivie?.c ? 5 : 0);
      if (d < bd) { bd = d; best = { c, i }; }
    }
    return best;
  }
  function chercheLieu(p) {
    const salle = ctx.cafeSalle;
    if (salle && Math.abs(p.y - salle.y) < 6 && Math.abs(p.x - salle.ox) < 9 && p.z > salle.oz - 2 && p.z < salle.oz + 20) {
      return { cle: 'cafe', n: stationBar(0, env.night > 0.5), vol: () => NIVEAU.cafe, coupe: 7000, x: salle.ox, z: salle.oz + 8 };
    }
    if (ctx.inPocket?.(p.x, p.z)) return null;
    const bouchon = ctx.bouchonSalle; // le Bouchon des Gones : franc dedans, étouffé par les vitres dehors
    if (bouchon && Math.hypot(p.x - bouchon.x, p.z - bouchon.z) < 20 && Math.abs(p.y - bouchon.y) < 5) {
      const dedans = bouchon.dedans(p);
      return { cle: 'bouchon', n: 3, x: bouchon.x, z: bouchon.z, coupe: dedans ? 7000 : 900, vol: (d) => (dedans ? NIVEAU.cafe : NIVEAU.terrasse * Math.max(0, 1 - d / 20)) };
    }
    if (sucre && env.night > 0.45 && Math.hypot(p.x - sucre.x, p.z - sucre.z) < R_SUCRE) {
      const surLeToit = p.y > sucre.toit && Math.hypot(p.x - sucre.x, p.z - sucre.z) < 60;
      return {
        cle: 'sucre', n: 8, x: sucre.x, z: sucre.z, coupe: surLeToit ? 16000 : 260,
        vol: (d) => (surLeToit ? NIVEAU.sucre : NIVEAU.sucre * 1.3 * Math.max(0, 1 - d / R_SUCRE) ** 1.5),
      };
    }
    if (ctx.musiqueVive) return null; // (des musiciens jouent tout près : les terrasses se taisent, world/musiciens.js)
    if (p.y - Math.max(0, ctx.terrainHeight?.(p.x, p.z) ?? 0) > 14) return null;
    let best = null, bd = R_TERRASSE;
    for (const s of ctx.terraces?.kept ?? []) {
      const dx = s.x - p.x, dz = s.z - p.z;
      if (Math.abs(dx) > R_TERRASSE || Math.abs(dz) > R_TERRASSE) continue;
      const h = hachage(Math.round(s.x), Math.round(s.z));
      if (h % 100 >= 55) continue; // toutes ne mettent pas la musique
      const d = Math.hypot(dx, dz) - (endroit?.s === s ? 4 : 0);
      if (d < bd) { bd = d; best = { s, h }; }
    }
    return best && {
      cle: best.s, s: best.s, x: best.s.x, z: best.s.z, n: stationBar(best.h >>> 8, env.night > 0.5), coupe: 6500,
      vol: (d) => NIVEAU.terrasse * Math.max(0, 1 - d / R_TERRASSE) ** 1.4,
    };
  }
  // panoramique : côté de la source par rapport au regard
  const cote = (p, x, z) => {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1, y = controls.yaw;
    return ((dx * Math.cos(y) - dz * Math.sin(y)) / d) * Math.min(1, d / 6) * 0.8;
  };

  function update(dt) {
    tick -= dt;
    if (tick > 0) return;
    tick = 0.12;
    const p = controls.position;
    const muet = ctx.inHiFi || state.tournage;
    // on parle à un PNJ : la musique s'efface (et le micro ne l'entend plus)
    const parle = enTrainDeParler?.() ? 0.12 : 1;

    // --- mon autoradio ---
    const v = enVoiture();
    if (v !== vehicule) {
      vehicule = v;
      maStation = v ? voulue(v) : 0;
      titreVu = '';
    }
    // l'enceinte portable, si elle joue déjà, garde la place
    const allumee = v && maStation && !state.boombox && !muet;
    const o = moi.regler(allumee ? maStation : 0, allumee ? NIVEAU.moi * parle : 0);
    state.radioAuto = allumee ? MUS_RADIO + maStation : 0; // envoyé aux autres (controls.js)
    if (o && o.titre !== titreVu) { titreVu = o.titre; montrer(o.station, o.titre); }

    // --- la rue ---
    const dehors = rue && !muet && !v && !state.boombox;
    const c = dehors && !ctx.inPocket?.(p.x, p.z) ? chercheVoiture(p) : null;
    // on change de voiture en deux temps : l'ancienne s'éteint d'abord
    if (suivie && c?.c !== suivie.c) { suivie = null; auto.regler(auto.station, 0); } else suivie = c;
    if (suivie) {
      const d = Math.hypot(suivie.c.x - p.x, suivie.c.y - p.y, suivie.c.z - p.z);
      const k = Math.max(0, 1 - d / (R_VOITURE + 5));
      auto.regler(stationVoiture(hachage(suivie.i, 5), { nuit: env.night > 0.5 }), NIVEAU.voiture * k ** 1.6 * parle,
        { coupe: 700 + 1500 * k, cote: cote(p, suivie.c.x, suivie.c.z) });
    } else auto.regler(auto.station, 0);

    const l = dehors ? chercheLieu(p) : null;
    if (endroit && l?.cle !== endroit.cle) { endroit = null; lieu.regler(lieu.station, 0); } else endroit = l;
    if (endroit) {
      const d = Math.hypot(endroit.x - p.x, endroit.z - p.z);
      lieu.regler(endroit.n, endroit.vol(d) * parle, { coupe: endroit.coupe, cote: endroit.cle === 'cafe' || (endroit.cle === 'bouchon' && ctx.sousBouchon) ? 0 : cote(p, endroit.x, endroit.z) });
    } else lieu.regler(lieu.station, 0);
  }

  return {
    update, suivante, basculer, enVoiture: () => !!enVoiture(),
    get rue() { return rue; },
    basculerRue() { rue = !rue; ecrire('lyon_radios_rue', rue ? '1' : '0'); return rue; },
    /** ce que l'autoradio du joueur affiche sur un écran de bord (null = éteint) */
    surEcran() { const st = enVoiture() && maStation ? STATIONS[maStation - 1] : null; return st ? { nom: st.nom, titre: enOnde(maStation)?.titre } : null; },
    // bancs d'essai
    get etat() {
      const f = (po) => (po.element ? { n: po.station, src: po.element.src.split('/').pop(), t: +po.element.currentTime.toFixed(1), joue: !po.element.paused } : null);
      return { moi: f(moi), auto: f(auto), lieu: f(lieu), maStation, mus: state.radioAuto, endroit: endroit && (endroit.s ? 'terrasse' : endroit.cle), sucre };
    },
  };
}
