// UNE CARTE GRAPHIQUE POUR DEUX PAGES (30/12/2026, boîte noire de Polo : 7,1 s figées en Rafale pendant que Lyon se préparait derrière) :
// même dans son propre processus, la page cachée remplit la file d'attente de la carte graphique, et le monde visible attend derrière.
// Ici, un seul lot de travail à la fois : on le pose, on attend que la carte l'ait FINI, puis on la laisse à l'autre page un peu plus
// longtemps que ce qu'il a coûté.
export function creerCadence(renderer, { repos = 1.5, repit = 30, max = 1200 } = {}) {
  const gl = renderer.getContext(), C = { lots: 0, pire: 0, ms: 0 };
  let f = null, t0 = 0, apres = 0;
  /** la carte a fini le dernier lot, et l'autre page a eu son tour */
  C.libre = () => {
    if (f) {
      const s = gl.isContextLost() ? 0 : gl.clientWaitSync(f, 0, 0), d = performance.now() - t0;
      if (s === gl.TIMEOUT_EXPIRED && d < 20000) return false;
      gl.deleteSync(f); f = null; C.pire = Math.max(C.pire, Math.round(d)); C.ms += d;
      apres = performance.now() + Math.min(max, repit + d * repos);
    }
    return performance.now() >= apres;
  };
  /** à appeler juste après avoir envoyé un lot */
  C.pose = () => { if (f || !gl.fenceSync || gl.isContextLost()) return; f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); t0 = performance.now(); C.lots++; };
  return C;
}
