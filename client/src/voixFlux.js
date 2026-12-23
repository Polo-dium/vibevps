// UNE VOIX JOUÉE PENDANT QU'ELLE SE FABRIQUE (23/12/2026) : le serveur envoie le
// son brut (16 bits, mono) au fil de l'eau (/api/tts/:id?flux). On garde un quart
// de seconde d'avance, puis chaque morceau se cale au bout du précédent ; un
// réseau qui hoquette fait une pause, jamais un craquement.
const AVANCE = 0.25;

// → { jouer(sortie) } dès que l'avance est là (ou que tout est arrivé)
export async function recevoirFlux(res, ac) {
  const cadence = Number(res.headers.get('X-Cadence')) || 24000;
  const lecteur = res.body.getReader();
  let pcm = new Float32Array(cadence * 8), n = 0, reste = null, complet = false, surSon = null, pretAJouer;
  const assez = new Promise((r) => { pretAJouer = r; });
  const ranger = (octets) => {
    let o = octets;
    if (reste) { o = new Uint8Array(reste.length + octets.length); o.set(reste); o.set(octets, reste.length); }
    const k = o.length >> 1;
    reste = o.length & 1 ? o.slice(-1) : null;
    if (n + k > pcm.length) { const g = new Float32Array(Math.max(pcm.length * 2, n + k)); g.set(pcm.subarray(0, n)); pcm = g; }
    const v = new DataView(o.buffer, o.byteOffset, k * 2);
    for (let i = 0; i < k; i++) pcm[n + i] = v.getInt16(i * 2, true) / 32768;
    n += k;
  };
  (async () => {
    try {
      for (;;) {
        const { value, done } = await lecteur.read();
        if (done) break;
        ranger(value);
        if (n > AVANCE * cadence) pretAJouer();
        surSon?.();
      }
    } catch { /* coupé : on dit ce qu'on a */ }
    complet = true;
    pretAJouer();
    surSon?.();
  })();
  await assez;
  if (!n) throw Error('voix vide');
  return {
    jouer(sortie) {
      const sources = new Set();
      let joues = 0, t0 = 0, fin = 0, arrete = false, resoudre;
      const fini = new Promise((r) => { resoudre = r; });
      const clore = () => { if (arrete || (complet && joues === n && !sources.size)) resoudre(); };
      surSon = () => {
        if (arrete) return;
        const k = n - joues;
        if (k && (complet || k > cadence * 0.06)) {
          const b = ac.createBuffer(1, k, cadence);
          b.getChannelData(0).set(pcm.subarray(joues, n));
          const src = ac.createBufferSource();
          src.buffer = b;
          src.connect(sortie);
          const t = Math.max(fin, ac.currentTime + 0.02);
          if (!joues) t0 = t; else t0 += t - fin; // une pause du réseau ne décale pas les lèvres
          src.start(t);
          fin = t + k / cadence;
          joues = n;
          sources.add(src);
          src.onended = () => { sources.delete(src); clore(); };
        }
        clore();
      };
      surSon();
      return {
        fini,
        horloge: () => ac.currentTime - t0,
        // tant qu'il en arrive encore : durée estimée, sinon la vraie
        duree: () => (complet ? n / cadence : Math.max(3, (n / cadence) * 1.3)),
        tampon: { get length() { return n; }, sampleRate: cadence, getChannelData: () => pcm.subarray(0, n) },
        src: { stop() { arrete = true; for (const x of sources) { try { x.stop(); } catch { /* fini */ } } lecteur.cancel().catch(() => {}); clore(); } },
      };
    },
  };
}
