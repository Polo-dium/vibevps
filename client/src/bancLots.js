// BANC DES LOTS SUR TÉLÉPHONE (`?banc=lots`, 12/12/2026, défi de la PR #29) :
// mesure sur l'appareil lui-même si le regroupement du palier Moyen
// (render/tileBatches.js) rend les IMAGES LES PLUS LENTES plus rapides, pas
// seulement la moyenne. Même caméra fixe à Bellecour, même heure, définition
// et portée de vue figées (la résolution dynamique et la baisse automatique
// de palier sont suspendues), lots activés / désactivés en alternance A B B A
// A B après un préchauffage des deux modes (compilation des shaders et envoi
// des tampons hors mesure). Un passage pendant lequel l'onglet perd le focus
// est rejoué. Rien n'est envoyé : les résultats s'affichent et se copient.

const WARM_MS = 4000;    // préchauffage par mode
const SETTLE_MS = 1500;  // après chaque bascule, avant de mesurer
const PASS_MS = 8000;    // durée d'un passage mesuré
const ORDER = [true, false, false, true, true, false]; // lots activés ?

const median = (a) => quantile(a, 0.5);
function quantile(a, q) {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}
const r1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '—');
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

export function startBancLots({ controls, camera, renderer, quality, freezer, ctx, scene, gpuName, figer, countCalls }) {
  const gl = renderer.getContext();
  const multiDraw = renderer.extensions.has('WEBGL_multi_draw');
  let nBatches = 0;
  scene.traverse((o) => { if (o.isBatchedMesh) nBatches += 1; });

  // --- Panneau ---------------------------------------------------------
  const el = document.createElement('div');
  el.id = 'banc-lots';
  el.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:9999;max-height:80vh;overflow:auto;'
    + 'background:rgba(10,14,22,.88);color:#e8f1ff;font:13px/1.4 system-ui,sans-serif;'
    + 'border:1px solid #3b6;border-radius:10px;padding:10px 12px;';
  document.body.appendChild(el);
  const status = (html) => { el.innerHTML = html; };

  // --- Compteur d'appels de dessin par image (toutes les passes) ----------
  // countCalls(true) : main.js laisse s'accumuler renderer.info ; on le lit
  // et on le remet à zéro à chaque image.
  const takeCalls = () => { const n = renderer.info.render.calls; renderer.info.reset(); return n; };

  // --- Caméra fixe à Bellecour --------------------------------------------
  const roi = ctx.pois?.find((p) => p.id === 'roi') ?? { x: 0, z: 0 };
  const px = roi.x + 55, pz = roi.z + 40;
  const py = (ctx.terrainHeight?.(px, pz) ?? 0) + 1.7;
  const yaw = Math.atan2(px - roi.x, pz - roi.z); // regarde Louis XIV, Fourvière derrière
  let hold = false;
  const majFreezer = freezer.update.bind(freezer);
  freezer.update = () => {
    if (hold) {
      camera.position.set(px, py, pz);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(-0.02, yaw, 0);
      camera.updateMatrixWorld(true);
    }
    majFreezer();
  };

  // --- Mesure d'un passage (temps entre images, appels par image) --------
  let lost = false;
  const onHide = () => { if (document.hidden) lost = true; };
  const onBlur = () => { lost = true; };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('blur', onBlur);

  function measure(ms) {
    return new Promise((ok) => {
      const dts = [], calls = [];
      let last = performance.now();
      const t0 = last;
      takeCalls();
      const tick = (now) => {
        dts.push(now - last);
        calls.push(takeCalls());
        last = now;
        if (now - t0 < ms) requestAnimationFrame(tick);
        else ok({ dts: dts.slice(1), calls: calls.slice(1) }); // 1re mesure = demi-image
      };
      requestAnimationFrame(tick);
    });
  }

  async function run() {
    if (!multiDraw || !nBatches) {
      status(`<b>Banc des lots</b><br>${!multiDraw
        ? 'Cet appareil n’a pas l’extension <code>WEBGL_multi_draw</code> : les lots ne sont pas utilisés, le jeu dessine tout un par un. Rien à comparer.'
        : `Aucun lot construit : la ville a été construite au palier « ${quality.label} ». Les lots n’existent qu’au palier Moyen (touche O ou menu Réglages, puis recharge la page avec <code>?banc=lots</code>).`}`
        + `<br><small>GPU : ${gpuName} · palier ${quality.label}</small><br><button data-x>Fermer</button>`);
      el.querySelector('[data-x]').onclick = stop;
      return;
    }
    figer(true);
    countCalls(true);
    hold = true;
    const phase0 = globalThis.__forcePhase;
    globalThis.__forcePhase = 0.3; // plein jour, la même lumière pour tous les passages
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const res = { true: { dts: [], calls: [], passes: [] }, false: { dts: [], calls: [], passes: [] } };
    try {
      status('<b>Banc des lots</b> — ne touche plus à l’écran pendant ~1 min 30.<br>Préchauffage…');
      for (const on of [true, false]) {
        ctx.noBatches = !on;
        await wait(WARM_MS);
      }
      let i = 0, retries = 0;
      while (i < ORDER.length) {
        const on = ORDER[i];
        ctx.noBatches = !on;
        status(`<b>Banc des lots</b> — ne touche à rien.<br>Passage ${i + 1} / ${ORDER.length} : lots ${on ? 'ACTIVÉS' : 'désactivés'}…`);
        await wait(SETTLE_MS);
        lost = document.hidden;
        const m = await measure(PASS_MS);
        if (lost) { // focus perdu : passage rejoué (deux fois au plus)
          if (++retries > 2 * ORDER.length) throw new Error('trop de passages interrompus (onglet en arrière-plan ?)');
          continue;
        }
        res[on].dts.push(...m.dts);
        res[on].calls.push(...m.calls);
        res[on].passes.push({ med: median(m.dts), p95: quantile(m.dts, 0.95), n: m.dts.length });
        i += 1;
      }
    } catch (err) {
      status(`<b>Banc des lots</b> — interrompu : ${err.message}<br><button data-x>Fermer</button>`);
      el.querySelector('[data-x]').onclick = stop;
      return;
    } finally {
      ctx.noBatches = false;
      globalThis.__forcePhase = phase0;
      hold = false;
      countCalls(false);
      figer(false);
    }
    report(res, w, h);
  }

  function report(res, w, h) {
    const row = (on) => {
      const r = res[on];
      const fps = 1000 / (r.dts.reduce((a, b) => a + b, 0) / r.dts.length);
      return { med: median(r.dts), p95: quantile(r.dts, 0.95), p99: quantile(r.dts, 0.99), fps, calls: median(r.calls), n: r.dts.length, passes: r.passes };
    };
    const A = row(true), B = row(false);
    const gain = (a, b) => (Number.isFinite(a) && b > 0 ? `${((1 - a / b) * 100).toFixed(0)} %` : '—');
    const lines = [
      'Banc des lots (Lyon Arcade, ?banc=lots)',
      `Appareil : ${navigator.userAgent}`,
      `GPU : ${gpuName} · WEBGL_multi_draw : ${multiDraw ? 'oui' : 'non'} · lots : ${nBatches}`,
      `Palier : ${quality.label} · image ${w} × ${h} (rapport ${renderer.getPixelRatio().toFixed(2)})`,
      `Mode        | médiane ms | p95 ms | p99 ms | i/s  | appels`,
      `Lots activés | ${r1(A.med)} | ${r1(A.p95)} | ${r1(A.p99)} | ${r1(A.fps)} | ${A.calls}`,
      `Désactivés  | ${r1(B.med)} | ${r1(B.p95)} | ${r1(B.p99)} | ${r1(B.fps)} | ${B.calls}`,
      `Gain (temps d'image) : médiane ${gain(A.med, B.med)}, p95 ${gain(A.p95, B.p95)}, p99 ${gain(A.p99, B.p99)}`,
      `Passages activés  (médiane/p95) : ${A.passes.map((p) => `${r1(p.med)}/${r1(p.p95)}`).join(' · ')}`,
      `Passages désactivés (médiane/p95) : ${B.passes.map((p) => `${r1(p.med)}/${r1(p.p95)}`).join(' · ')}`,
    ];
    const capped = A.med < 17.5 && B.med < 17.5;
    status(`<b>Banc des lots — résultats</b>
      <table style="border-collapse:collapse;margin:6px 0;font-variant-numeric:tabular-nums">
        <tr><th></th><th>médiane</th><th>p95</th><th>p99</th><th>i/s</th><th>appels</th></tr>
        <tr><td>Lots activés</td><td>${r1(A.med)} ms</td><td>${r1(A.p95)} ms</td><td>${r1(A.p99)} ms</td><td>${r1(A.fps)}</td><td>${A.calls}</td></tr>
        <tr><td>Désactivés</td><td>${r1(B.med)} ms</td><td>${r1(B.p95)} ms</td><td>${r1(B.p99)} ms</td><td>${r1(B.fps)}</td><td>${B.calls}</td></tr>
      </table>
      Gain : médiane <b>${gain(A.med, B.med)}</b>, p95 <b>${gain(A.p95, B.p95)}</b>, p99 <b>${gain(A.p99, B.p99)}</b><br>
      <small>${gpuName} · ${w} × ${h} · ${nBatches} lots · ${A.n + B.n} images mesurées</small>
      ${capped ? '<br><small>⚠️ Les deux modes tiennent ~60 i/s : l’écran plafonne, le gain ne peut pas se voir ici.</small>' : ''}
      <div style="margin-top:8px;display:flex;gap:8px"><button data-c>📋 Copier</button><button data-r>↻ Relancer</button><button data-x>Fermer</button></div>`);
    el.querySelector('[data-c]').onclick = async () => {
      try { await navigator.clipboard.writeText(lines.join('\n')); el.querySelector('[data-c]').textContent = '✓ Copié'; }
      catch { prompt('Copie ces résultats :', lines.join(' / ')); }
    };
    el.querySelector('[data-r]').onclick = () => run();
    el.querySelector('[data-x]').onclick = stop;
    console.info(lines.join('\n'));
  }

  function stop() {
    freezer.update = majFreezer;
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('blur', onBlur);
    el.remove();
  }

  // laisser la ville finir de s'installer (tuiles, avatars, ville lointaine)
  controls.teleport?.(px, py - 1.7 + 0.05, pz, yaw);
  status('<b>Banc des lots</b> — installation à Bellecour…');
  setTimeout(run, 6000);
}
