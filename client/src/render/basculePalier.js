import { compilerLot } from './prechauffe.js';

// CHANGER DE PALIER SANS GELER (28/12/2026, boîte noire de Polo : 8,2 s d'image figée à 234 km/h). Du palier Élevé au
// Moyen la scène quitte la cible HDR pour l'écran : une AUTRE variante de chaque shader (sortie, ton). Elles se
// compilaient toutes au premier dessin. Ici on les demande d'avance, ~3 ms par image, le pilote travaille en
// parallèle, et le palier ne change qu'une fois tout prêt (ou au bout de `ATTENTE`).
const PAR_IMAGE = 3, LOT = 24, ATTENTE = 30000;
export function creerBascule({ renderer, scene, camera, quality, cible, soleil, presets = (n) => quality.presetDe(n) }) {
  let q = null, i = 0, progs = null, fin = null, t0 = 0; const B = { vers: null, stats: null };
  const annuler = B.annuler = () => { q = progs = fin = null; B.vers = null; };
  B.preparer = (niveau, fait) => {
    if (niveau === quality.level) return; q = []; i = 0; progs = new Set(); fin = fait; t0 = performance.now(); B.vers = niveau; B.stats = { objets: 0, programmes: 0, ms: 0, attente: 0 };
    // un représentant par matériau et par sorte d'objet : les variantes ne dépendent de rien d'autre
    const vus = new Map(); scene.traverse((o) => {
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return; const g = o.geometry, sorte = `${o.isInstancedMesh ? 'i' : ''}${o.instanceColor ? 'c' : ''}${o.isBatchedMesh ? 'b' : ''}${o.isSkinnedMesh ? 's' : ''}${o.receiveShadow ? 'r' : ''}${g?.attributes?.color ? g.attributes.color.itemSize : ''}${g?.attributes?.tangent ? 't' : ''}${g?.morphAttributes?.position ? 'm' : ''}`;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) { let S = vus.get(m); if (!S) vus.set(m, (S = new Set())); if (!S.has(sorte)) { S.add(sorte); q.push(o); } }
    }); B.stats.objets = q.length;
  };
  B.image = () => {
    if (!B.vers) return; const a = performance.now(), preset = presets(B.vers);
    if (i < q.length) {
      const rt = renderer.getRenderTarget(), sm = renderer.shadowMap.enabled, cs = soleil.castShadow;
      renderer.setRenderTarget(cible(preset)); renderer.shadowMap.enabled = preset.shadows; soleil.castShadow = preset.shadows;
      try { while (i < q.length && performance.now() - a < PAR_IMAGE) { compilerLot(renderer, q.slice(i, i + LOT), camera, scene, progs); i += LOT; } } finally { renderer.setRenderTarget(rt); renderer.shadowMap.enabled = sm; soleil.castShadow = cs; }
      B.stats.ms += performance.now() - a; B.stats.programmes = Math.max(B.stats.programmes, progs.size); return;
    }
    // `isReady` interroge le pilote : quelques programmes par image
    if (renderer.extensions.has('KHR_parallel_shader_compile') && a - t0 < ATTENTE) { let n = 0; for (const p of progs) { if (p.isReady()) progs.delete(p); else if (++n > 3) break; } if (progs.size) return; }
    B.stats.attente = Math.round(performance.now() - t0); const v = B.vers, f = fin; annuler(); quality.set(v); f?.();
  };
  return B;
}
