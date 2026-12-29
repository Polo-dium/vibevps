// À ESSAYER (/essais.html, 29/12/2026, demande de Polo : « une page avec tous les tests que tu veux me faire, avec des onglets »).
// Ce qui ne se juge pas dans une conversation : voix, sons, modèles, couleurs. Chaque essai = une carte de `ESSAIS` : on y
// ajoute ce qu'on veut lui montrer, on retire ce qui est tranché. Ses choix restent sur l'appareil ; « Copier mes réponses »
// les met en texte pour les coller dans la conversation.
//   { id, titre, dit, sons: [[nom, fn]], choix: [nom…], vues: [[nom, réglage]], curseurs: [[id, nom, min, max, défaut]] }
import { audio, getAudioGraph } from './audio.js';

const lire = (f) => { arreter(); const a = new Audio(f); a.play().catch(() => {}); enCours = () => a.pause(); }; let enCours = null; const arreter = () => { enCours?.(); enCours = null; };
const moteur = (bord) => { arreter(); getAudioGraph().ctx.resume(); audio.engineStart('helico'); audio.engineCabine(bord, 1); const t = setInterval(() => audio.engineUpdate(0.4, 0.55), 60), f = setTimeout(arreter, 9000); enCours = () => { clearInterval(t); clearTimeout(f); audio.engineStop(); }; };
export const ESSAIS = {
  'Voix': [{ id: 'voix-claude', titre: 'La voix de Claude dans le téléphone', dit: 'La même phrase, trois timbres. Q est celle du jeu aujourd’hui.', sons: [['▶ Q', () => lire('/voix/essais/claude-Q.mp3')], ['▶ X (plus grave)', () => lire('/voix/essais/claude-X.mp3')], ['▶ Y (plus claire)', () => lire('/voix/essais/claude-Y.mp3')]], choix: ['Q', 'X', 'Y', 'Aucune'] }],
  'Sons': [
    { id: 'sirene', titre: 'La sirène de l’hélicoptère de police', dit: 'Celle que les autres joueurs entendent, de près puis de loin.', sons: [['▶ De près', () => { getAudioGraph().ctx.resume(); audio.siren(0.7, 3.6); }], ['▶ De loin', () => { getAudioGraph().ctx.resume(); audio.siren(0.12, 3.6); }]], choix: ['Bien', 'Trop forte', 'Trop faible', 'À refaire'] },
    { id: 'helico-bord', titre: 'À bord d’un hélicoptère', dit: 'Portes ouvertes, on doit entendre bien plus le rotor.', sons: [['▶ Portes fermées', () => moteur(true)], ['▶ Portes ouvertes', () => moteur(false)], ['■ Stop', arreter]], choix: ['Bien', 'Trop fort', 'Trop faible'] },
  ],
  '3D': [{ id: 'places', titre: 'Les places à bord', dit: 'Glisse sur l’image pour tourner. Dans le Tigre, le tireur est derrière le pilote, comme en vrai.', vues: [['Police, dehors', { h: 'police', o: 9, passagers: 1 }], ['À la porte', { h: 'police', place: 'soute', oeil: [-0.5, 2.36, -1.18], cap: 1.57 }], ['Copilote', { h: 'police', place: 'copilote', oeil: [-0.56, 2.28, -2.93], cap: -0.2 }], ['Tigre, dehors', { h: 'tigre', o: 10 }], ['Tireur', { h: 'tigre', place: 'tireur', oeil: [0, 2.62, -1.45], cap: 0 }]], choix: ['Bien', 'À revoir'] }],
  'Couleurs': [{ id: 'lumiere', titre: 'Lumière et couleurs', dit: 'Règle jusqu’à ce que ça te plaise, puis copie tes réponses : je reprendrai les valeurs.', vues: [['Police', { h: 'police', o: 9 }], ['Tigre', { h: 'tigre', o: 10 }]], curseurs: [['expo', 'Exposition', 0.4, 2, 1], ['soleil', 'Soleil', 0, 5, 2.4], ['ciel', 'Lumière du ciel', 0, 3, 1.6], ['chaleur', 'Chaleur', -1, 1, 0], ['sature', 'Saturation', 0, 2, 1]] }],
};

const $ = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
let R = {}; try { R = JSON.parse(localStorage.getItem('essais_reponses') || '{}') || {}; } catch { /* rien */ }
const garder = () => { try { localStorage.setItem('essais_reponses', JSON.stringify(R)); } catch { /* plein */ } };
const nav = document.getElementById('onglets'), app = document.getElementById('app'), boite = document.getElementById('vue3d'); let V = null;
async function vue() { return (V ??= (await import('./essaisVue.js')).creerVue(document.getElementById('vue'))); }

function carte(E) {
  const c = $('section', 'carte'), r = (R[E.id] ??= {}); c.append($('h3', '', E.titre), $('p', '', E.dit));
  if (E.sons) { const d = $('div', 'rang'); for (const [n, f] of E.sons) { const b = $('button', '', n); b.onclick = f; d.append(b); } c.append(d); }
  if (E.vues) { const d = $('div', 'rang'); E.vues.forEach(([n, v], i) => { const b = $('button', '', n); b.onclick = async () => { for (const x of d.children) x.classList.toggle('on', x === b); document.getElementById('etat').textContent = 'Chargement…'; await (await vue()).montrer(v); document.getElementById('etat').textContent = ''; }; d.append(b); if (!i) setTimeout(() => b.click(), 60); }); c.append(d); }
  for (const [k, n, a, z, d0] of E.curseurs ?? []) { const l = $('label'), i = $('input'), o = $('span'); Object.assign(i, { type: 'range', min: a, max: z, step: 0.01 }); i.value = r[k] ?? d0; const f = () => { o.textContent = (+i.value).toFixed(2); r[k] = +i.value; garder(); vue().then((v) => v.regler(k, +i.value)); }; i.oninput = f; l.append($('span', '', n), i, o); c.append(l); f(); }
  if (E.choix) { const d = $('div', 'rang'); for (const n of E.choix) { const b = $('button', r.choix === n ? 'on' : '', n); b.onclick = () => { r.choix = r.choix === n ? null : n; for (const x of d.children) x.classList.toggle('on', x.textContent === r.choix); garder(); }; d.append(b); } c.append($('p', '', 'Ton avis :'), d); }
  const t = $('textarea'); t.placeholder = 'Une remarque ?'; t.value = r.note ?? ''; t.oninput = () => { r.note = t.value; garder(); }; c.append(t); return c;
}
function ouvrir(n) { arreter(); for (const b of nav.children) b.classList.toggle('on', b.textContent === n); app.replaceChildren(...ESSAIS[n].map(carte)); boite.classList.toggle('cache', !ESSAIS[n].some((E) => E.vues)); if (n === 'Voix') { const p = $('p'); p.innerHTML = 'Les 50 voix candidates de l’autre jour : <a href="/voix.html">page des voix</a>.'; app.append(p); } if (n === 'Sons') { const p = $('p'); p.innerHTML = 'Tous les autres bruits du jeu : <a href="/sons.html">page des sons</a>.'; app.append(p); } }
for (const n of Object.keys(ESSAIS)) { const b = $('button', '', n); b.onclick = () => ouvrir(n); nav.append(b); } ouvrir(decodeURIComponent(location.hash.slice(1)) in ESSAIS ? decodeURIComponent(location.hash.slice(1)) : Object.keys(ESSAIS)[0]);
document.getElementById('copier').onclick = async () => {
  const l = Object.values(ESSAIS).flat().map((E) => { const r = R[E.id] ?? {}, c = (E.curseurs ?? []).map(([k, n, , , d]) => `${n} ${(r[k] ?? d).toFixed(2)}`); return [E.titre, r.choix, c.join(', '), r.note].filter(Boolean).join(' — '); });
  const t = `Mes réponses aux essais :\n${l.map((x) => `- ${x}`).join('\n')}`; let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch { const z = $('textarea'); z.value = t; document.body.append(z); z.select(); ok = document.execCommand('copy'); z.remove(); }
  document.getElementById('etat').textContent = ok ? 'Copié, colle-le dans la conversation.' : 'Copie refusée par le navigateur.';
};
