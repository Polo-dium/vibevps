// Rejoindre un joueur en vol (faux joueur) puis le suivre : banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-escorte.js
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [], Eu = g.camera.rotation.constructor; window.__photos = {};
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.9); ok(); }; });
  x.versChamonix.passe = 9; await x.alpes.charger(); x.versChamonix.arriver({ p: [-4000, 3300, 6500], jet: true, v: 220, g: 0.6, cap: -1.2, o: [0, 0, 0, 1] }); await att(300); const v = c.vehicle; if (!v) return 'pas aux commandes';
  // horloge virtuelle : la machine de dev n'affiche qu'une image ou deux par seconde
  const vrai = performance.now.bind(performance), base = vrai(); let decal = 0; performance.now = () => base + decal; // (figée entre deux `sim`)
  const L = { p: [-1500, 3700, 6000], cap: -1.2, r: 0, s: 190 }, lignes = () => { const t = Math.round(performance.now()) % 1000000; g.net.inject({ t: 'states', s: [['ami', ...L.p.map((k) => Math.round(k * 100) / 100), L.cap, 0, 2, Math.round(L.cap * 1000) / 1000, 0, 0, L.r, 1, 0, 0, 0, 0, 0, 0, 0, 0, t]] }); };
  g.net.inject({ t: 'pjoin', id: 'ami', name: 'Copilote', color: 0x8899aa, p: L.p, ry: 0 });
  let der = 0, T = 0; const sim = (s, vit, vire) => { const n = Math.round(s * 60); for (let i = 0; i < n; i++) { decal += 1000 / 60; T += 1 / 60; L.s += (vit - L.s) * (1 / 60) * 0.4; L.cap += vire / 60; L.r += (vire * 3 - L.r) * 0.03; L.p[0] -= Math.sin(L.cap) * L.s / 60; L.p[2] -= Math.cos(L.cap) * L.s / 60; if (T - der > 0.066) { der = T; lignes(); } g.remotes.update(); c.update(1 / 60); } };
  const ecart = () => { const q = g.remotes.getPos('ami'); return Math.hypot(q.x - c.position.x, q.y - c.position.y, q.z - c.position.z); };
  v.thirdPerson = true; sim(1, 190, 0); await att(2500); sim(0.3, 190, 0); await att(2500); out.push(`en vol : ${JSON.stringify(x.escorte.autres().map((r) => [r.nom, r.v.map(Math.round), r.p.map(Math.round)]))}`, `bouton : ${document.getElementById('escorte').innerText.replace(/\n/g, ' | ')} ${document.getElementById('escorte').style.display}`);
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX' })); out.push(`avec ${x.escorte.avec?.nom}`); await att(300);
  for (let i = 0; i < 12 && x.escorte.etat?.phase !== 'patrouille'; i++) { sim(3, 190, 0); out.push(`${T.toFixed(0)} s : ${x.escorte.etat?.phase} ${Math.round(x.escorte.etat?.d)} m, ${Math.round(v.speed * 3.6)} km/h, gaz ${v.throttle.toFixed(2)}`); if (i === 1) { await att(300); await photo('approche'); } }
  sim(4, 190, 0); await att(700); await photo('patrouille'); out.push(`bouton : ${document.getElementById('escorte').innerText.replace(/\n/g, ' | ')}`, `écart ${ecart().toFixed(1)} m`);
  let pire = 0, sec = 0, av = null; for (let i = 0; i < 300; i++) { sim(1 / 60, 250, 0.12); const q = g.remotes.getPos('ami'), d = [q.x - c.position.x, q.y - c.position.y, q.z - c.position.z]; if (av) sec = Math.max(sec, Math.hypot(...d.map((k, j) => k - av[j]))); av = d; pire = Math.max(pire, ecart()); }
  out.push(`virage + accélération : écart au pire ${pire.toFixed(1)} m, plus gros saut d'une image à l'autre ${(sec * 100).toFixed(0)} cm`); await photo('virage'); v.thirdPerson = false; sim(0.5, 250, 0.1); await att(500); await photo('bord'); v.thirdPerson = true;
  g.state.pointerLocked = true; sim(5, 250, 0); const u0 = !!x.escorte.avec; dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp' })); sim(0.6, 250, 0); dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp' })); out.push(`manche touché : ${u0} → ${!!x.escorte.avec}, ${Math.round(v.speed * 3.6)} km/h, gaz ${v.throttle.toFixed(2)}`);
  performance.now = vrai; return out.join('\n');
})()
