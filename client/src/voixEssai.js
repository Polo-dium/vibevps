// Page d'écoute des voix candidates pour les PNJ (/voix.html, 23/12/2026,
// demande de Polo : « que je puisse te dire 1, 2, 3, 4, 5 »). Les numéros sont
// ceux de voixEssai.json et de public/voix/essai/NN.mp3 : ne pas les réordonner.
import VOIX from './voixEssai.json';

const FAMILLES = {
  A: ['Moteur en place', 'Rapide : elle répond presque tout de suite. La même phrase pour toutes.'],
  B: ['Autre moteur, à l’essai', 'La même phrase. Environ une seconde d’attente de plus avant de répondre.'],
  C: ['Voix imaginées pour chaque personnage', 'Fabriquées d’avance : c’est ce qu’on viserait. Le rendu en direct pourrait être un peu différent.'],
  D: ['Ces mêmes voix, en direct', 'Ce que donneraient vraiment les réponses dans le jeu, sans attente en plus.'],
};
const AVIS = { bien: '👍', accent: '🗺️ accent', non: '👎' };
const CLE = 'lyon_avis_voix';
let notes = {};
try { notes = JSON.parse(localStorage.getItem(CLE)) ?? {}; } catch { /* pas de stockage */ }
const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(notes)); } catch { /* */ } };

const son = new Audio();
const liste = document.getElementById('liste'), lignes = new Map();
let encours = null, enchaine = false;
const suite = document.getElementById('suite');

function arreter() {
  son.pause();
  lignes.get(encours)?.maj(false);
  encours = null;
}
function jouer(n) {
  arreter();
  encours = n;
  son.src = `/voix/essai/${String(n).padStart(2, '0')}.mp3?v=2`;
  son.play().catch(() => { arreter(); chaine(false); });
  lignes.get(n).maj(true);
}
function chaine(on) {
  enchaine = on;
  suite.textContent = on ? '■ Arrêter' : '▶ Tout enchaîner';
}
son.onended = () => {
  const n = encours;
  arreter();
  if (enchaine && lignes.has(n + 1)) { jouer(n + 1); lignes.get(n + 1).el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } else chaine(false);
};
son.onerror = () => { if (encours) { arreter(); chaine(false); } };

const el = (nom, classe, texte) => Object.assign(document.createElement(nom), { className: classe ?? '', textContent: texte ?? '' });
let fam = '';
for (const v of VOIX) {
  if (v.fam !== fam) { fam = v.fam; liste.append(el('h2', '', FAMILLES[fam][0]), el('p', '', FAMILLES[fam][1])); }
  const d = el('div', 'v'), b = el('button', 'ecouter', `▶ ${v.n}`), avis = el('div', 'avis');
  b.setAttribute('aria-label', `Écouter la voix ${v.n}`);
  b.onclick = () => { const stop = encours === v.n; chaine(false); if (stop) arreter(); else jouer(v.n); };
  const boutons = Object.entries(AVIS).map(([k, t]) => {
    const x = el('button', '', t);
    x.onclick = () => { if (notes[v.n] === k) delete notes[v.n]; else notes[v.n] = k; garder(); peindre(); };
    avis.append(x);
    return [k, x];
  });
  const peindre = () => { for (const [k, x] of boutons) x.setAttribute('aria-pressed', notes[v.n] === k); };
  peindre();
  d.append(b, el('span', 'info', [v.g === 'h' ? 'homme' : 'femme', v.jeu && `en jeu : ${v.jeu}`, v.note].filter(Boolean).join(' · ')), avis);
  liste.append(d);
  lignes.set(v.n, { el: d, maj(on) { d.classList.toggle('joue', on); b.textContent = `${on ? '■' : '▶'} ${v.n}`; } });
}
suite.onclick = () => { if (enchaine) { chaine(false); arreter(); } else { chaine(true); jouer(encours ?? 1); } };

const mot = document.getElementById('mot'), copier = document.getElementById('copier');
mot.value = notes.mot ?? '';
mot.oninput = () => { notes.mot = mot.value; garder(); };
copier.onclick = async () => {
  const de = (k) => VOIX.filter((v) => notes[v.n] === k).map((v) => v.n).join(', ') || 'aucune';
  const t = `Voix — bien : ${de('bien')} ; accent : ${de('accent')} ; non : ${de('non')}.${mot.value.trim() ? ` ${mot.value.trim()}` : ''}`;
  try { await navigator.clipboard.writeText(t); copier.textContent = 'Copié ✓'; } catch { mot.value = t; mot.select(); copier.textContent = 'À copier ci-dessus'; }
  setTimeout(() => { copier.textContent = 'Copier mes avis'; }, 2500);
};
