// Accessoires de bande dessinée. Le dernier nombre règle le rythme du rebond.
export const gags = {
  ak: ['🥖', 'Pas trop cuite !', 2],
  pompe: ['🦆', 'COIN COIN', 3],
  minigun: ['🌀', 'Essorage 1 200 tours', 6],
  bazooka: ['🚀', 'Prochain arrêt… la Lune', 1],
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
// canJam() : la panne n'arrive que hors match (jamais dans l'arène : une
// mort imposée au hasard en pleine manche).
export function createInterlude(view, onDeath, random = Math.random, canJam = () => true) {
  let learned = false, phase = 'idle', special = false, id, timer = 0;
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
    timer = retry ? 0.42 : 0.65;
    view.card(retry, id === 'm16' || id === 'm4');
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
      if (complete && canJam() && random() < 0.01) {
        phase = 'choice';
        view.prompt(learned, choose);
      }
    },
    tick(dt) {
      if (phase !== 'cut' && phase !== 'reset') return;
      timer -= dt;
      if (timer > 0) return;
      const lost = phase === 'cut';
      cancel();
      if (lost) onDeath();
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
