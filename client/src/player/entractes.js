import * as THREE from 'three';
// Accessoires de bande dessinée. Le dernier nombre règle le rythme du rebond.
export const gags = {
  ak: ['🥖', 'Pas trop cuite !', 2],
  pompe: ['🦆', 'COIN COIN', 3],
  minigun: ['🌀', 'Essorage 1 200 tours', 6],
  bazooka: ['🚀', 'Prochain arrêt… la Lune', 1],
  pistolet: ['🧤', 'Il en manque un…', 4],
  akimbo: ['🧦🧦', 'Enfin une paire !', 4],
  sniper: ['🐦', 'Pigeon photobomb', 2],
  mp5: ['🪩', 'Macarena express', 5],
  m16: ['📋', 'Formulaire B‑12 perdu', 3],
  m4: ['🚋', 'Titre TCL non valide', 2],
  famas: ['🥐', 'Pur beurre certifié', 1],
  kar98k: ['⏰', 'Encore cinq minutes…', 4],
  kar98ks: ['🪐', 'Zoom un peu fort', 1],
};

const key = 'lyon_entracte_v1';
// « Regarder dans le canon » (14/12/2026, demande de Polo) : l'arme se
// retourne face à l'œil (TURN), on regarde dedans en la penchant (PEER),
// BANG, carton noir, puis la mort (et la réapparition habituelle).
export const CUT = { turn: 0.85, bang: 1.85, end: 2.45 };
const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _p = new THREE.Vector3();
// canJam() : la panne n'arrive que hors match (jamais dans l'arène : une
// mort imposée au hasard en pleine manche).
export function createInterlude(view, onDeath, random = Math.random, canJam = () => true, onBang = () => {}) {
  let learned = false, phase = 'idle', special = false, id, timer = 0, cutT = 0, banged = false;
  try { learned = localStorage.getItem(key) === '1'; } catch { /* session seule */ }

  function cancel() {
    if (phase !== 'idle') view.clear();
    phase = 'idle';
    special = false;
  }
  function choose(retry) {
    if (phase !== 'choice') return;
    if (!retry) {
      learned = true;
      try { localStorage.setItem(key, '1'); } catch { /* navigation privée */ }
    }
    phase = retry ? 'reset' : 'cut';
    timer = 0.42;
    cutT = 0;
    banged = false;
    if (retry) view.card(retry, id === 'm16' || id === 'm4');
    else view.clear(); // on retire les boutons : la suite se joue sur l'arme
  }
  return {
    cancel,
    // Une coupure déjà choisie va à son terme, même si on change d’objet.
    hide() { if (phase === 'choice' || phase === 'playing') cancel(); },
    pause(hidden) {
      if (phase === 'choice') cancel();
      else if (special) view.pause(hidden);
    },
    get blocked() { return phase === 'choice' || phase === 'cut' || phase === 'reset'; },
    get cutting() { return phase === 'cut'; },
    // 0 → 1 : on se penche sur le canon (le champ se resserre), retombe au coup
    get cutPeer() {
      if (phase !== 'cut') return 0;
      return ease((cutT - CUT.turn * 0.7) / (CUT.bang - CUT.turn * 0.7)) * (cutT < CUT.bang ? 1 : 0.4);
    },
    start(name) {
      cancel();
      id = name;
      phase = 'playing';
      special = !!gags[id] && random() < 1 / 15;
      if (special) view.show(gags[id]);
    },
    finish(complete) {
      if (phase !== 'playing') return;
      cancel();
      if (complete && canJam() && (random() < 0.01 || globalThis.__jamNow)) {
        globalThis.__jamNow = false; // (banc d'essai : panne forcée une fois)
        phase = 'choice';
        view.prompt(learned, choose);
      }
    },
    tick(dt) {
      if (phase === 'cut') {
        cutT = globalThis.__jamCutT ?? cutT + dt; // (banc : figer la coupure)
        if (!banged && cutT >= CUT.bang) {
          banged = true;
          onBang();
          view.card(false, false);
        }
        if (cutT >= CUT.end) { cancel(); onDeath(); }
        return;
      }
      if (phase !== 'reset') return;
      timer -= dt;
      if (timer > 0) return;
      cancel();
    },
    // Pose de la coupure, appliquée APRÈS la pose normale du porte-arme
    // (repère caméra). `muzzle` = bouche du modèle dans le repère du
    // porte-arme : l'arme pivote d'un demi-tour pour que le canon regarde
    // l'œil, la bouche vient à ~20 cm, se penche, puis le coup part.
    cutPose(holder, sc, muzzle) {
      if (phase !== 'cut' || !muzzle) return;
      const t = cutT;
      const w = ease(t / CUT.turn);
      const peer = ease((t - CUT.turn * 0.7) / (CUT.bang - CUT.turn * 0.7));
      // secousses de l'arme enrayée (on tape dessus) pendant le retournement
      const shake = t < CUT.turn ? Math.sin(t * 46) * 0.04 * (1 - w) : 0;
      // en regardant dedans : on la penche d'un côté puis de l'autre
      const tilt = Math.sin(peer * Math.PI * 1.5) * 0.22 * (1 - Math.max(0, (t - CUT.bang + 0.25) / 0.25));
      const after = Math.max(0, t - CUT.bang); // recul du coup
      _e.set(0.05 + shake - after * 1.6, Math.PI + 0.04 * Math.sin(t * 2.1), tilt + shake * 0.5);
      _q.setFromEuler(_e);
      const d = 0.32 - 0.19 * peer + after * 0.5; // la bouche approche de l'œil (13 cm, au-dessus du plan proche)
      _v.set(0, -0.012 - 0.01 * peer, -d);
      _p.copy(muzzle).multiplyScalar(sc).applyQuaternion(_q);
      _v.sub(_p); // position du porte-arme qui met la bouche au point voulu
      holder.position.lerp(_v, w);
      holder.quaternion.slerp(_q, w);
    },
    animate(holder, p, scale) {
      // Même horloge pour le dessin, les mains et l'objet. Vitesse nulle aux extrémités.
      const envelope = Math.sin(Math.PI * p) ** 2;
      const angle = 2 * Math.PI * p;
      holder.rotation.z += 0.055 * envelope * Math.sin(angle);
      holder.position.y += 0.012 * scale * envelope * Math.cos(angle);
      if (!special) return;
      const beat = angle * gags[id][2];
      const sway = Math.sin(beat) * envelope;
      const bounce = (1 - Math.cos(beat)) * envelope;
      holder.rotation.z += sway * 0.21;
      holder.position.y += bounce * 0.043 * scale;
      view.move(p, sway, bounce, id);
    },
  };
}
