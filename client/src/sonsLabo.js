// LABO DES SONS (/sons.html) : tous les bruits du jeu, un bouton chacun, et
// l'ambiance (ambiance.js) jouée sur une FAUSSE scène pilotée par des curseurs
// (arbres autour, voitures qui passent, eau, vitesse, nuit) — le vrai code,
// sans la carte.
import { creerPilote, majPilote, creerSouffle, majSouffle } from './player/chargeG.js';
import { creerSons } from './world/foret/sons.js';
import { audio, getAudioGraph, echantillon } from './audio.js';
import { createAmbiance, ventAt } from './ambiance.js';
import { setRoadWetness } from './render/road.js';
import { STATIONS } from './radios.js';
import { TEXTES, VOIX } from '../../shared/coco-textes.js';
import { TEXTES as TEXTES_PNJ } from '../../shared/pnj-textes.js';
import { TEXTES as TEXTES_CANUTS } from '../../shared/canuts-textes.js';
import { TEXTES as TEXTES_GARDE } from '../../shared/garde-textes.js';
import { TEXTES as TEXTES_CRISTAUX } from '../../shared/cristaux-textes.js';
import { DE, POLICE } from '../../shared/police-textes.js';
import { TEXTES as TEXTES_GONE, VOIX as VOIX_GONE } from '../../shared/gone-textes.js';

const app = document.getElementById('app');
const FICHIERS = ['tonnerre-proche-0', 'tonnerre-proche-1', 'tonnerre-loin-0', 'tonnerre-loin-1', 'passe-0', 'passe-1', 'passe-mouille', 'cloche', 'coq', 'tir-ak', 'tir-pompe', 'tir-pistolet', 'tir-sniper', 'tir-fusil', 'tir-smg', 'tir-kar', 'roquette', 'explosion-0', 'explosion-1', 'recharge', 'klaxon', 'choc', 'choc-fort-0', 'choc-fort-1', 'choc-fort-2', 'choc-tole-0', 'choc-tole-1', 'choc-tole-2', 'choc-petit-0', 'choc-petit-1', 'choc-frotte', 'casse-bois-0', 'casse-bois-1', 'casse-bois-2', 'casse-metal-0', 'casse-metal-1', 'casse-metal-2', 'arbre-craque', 'arbre-chute', 'lame', 'lame-touche', 'pas-0', 'pas-1', 'pas-2', 'pas-3', 'chargeur-ak-sort', 'chargeur-ak-entre', 'culasse-ak', 'chargeur-sort', 'chargeur-entre', 'culasse-claque', 'culasse-ar', 'cartouche-tube', 'pompe-recule', 'pompe-avance'];
let charge = false;
const debloquer = () => { const g = getAudioGraph(); if (g.ctx.state !== 'running') g.ctx.resume(); if (!charge) { charge = true; FICHIERS.forEach((n) => echantillon(n)); } return g; };
addEventListener('pointerdown', debloquer, { once: true }); // les fichiers se chargent au premier toucher
function section(titre, note) {
  const h = document.createElement('h2'); h.textContent = titre; app.append(h);
  if (note) { const p = document.createElement('p'); p.textContent = note; app.append(p); }
  const d = document.createElement('div'); d.className = 'g'; app.append(d);
  return d;
}
function bouton(dans, nom, fn) {
  const b = document.createElement('button'); b.textContent = nom;
  b.addEventListener('click', () => { debloquer(); try { fn(b); } catch (e) { b.textContent = nom + ' ⚠ ' + e.message; } });
  dans.append(b); return b;
}
// bouton à deux états (boucles)
function bascule(dans, nom, on, off) {
  let etat = false;
  const b = bouton(dans, nom, () => { etat = !etat; b.classList.toggle('on', etat); (etat ? on : off)(); });
  arrets.push(() => { if (etat) { etat = false; b.classList.remove('on'); off(); } });
  return b;
}
function curseur(dans, nom, min, max, val, fn, pas = 0.01) {
  const l = document.createElement('label');
  l.innerHTML = `<span>${nom}</span><input type="range" min="${min}" max="${max}" step="${pas}" value="${val}"><output>${val}</output>`;
  const i = l.querySelector('input'), o = l.querySelector('output');
  i.addEventListener('input', () => { debloquer(); o.textContent = i.value; fn(+i.value); });
  dans.append(l); fn(val);
  return i;
}
const arrets = [];

// --- TONNERRE
let s = section('⛈️ Tonnerre', 'Proche = claquement sec puis roulement ; lointain = grondement seul.');
bouton(s, 'Tout proche', () => audio.thunder(1));
bouton(s, 'Proche', () => audio.thunder(0.7));
bouton(s, 'Moyen', () => audio.thunder(0.4));
bouton(s, 'Lointain', () => audio.thunder(0.1));

// --- AMBIANCE sur une fausse scène
const F = { arbres: 0, persist: 0.3, autos: 0, vAutos: 10, eau: 0, vit: 0, nuit: 0, haut: 0, mouille: 0, bois: 0, on: false };
const pos = { x: 0, y: 1.7, z: 0 };
const cars = [];
for (let i = 0; i < 6; i++) cars.push({ x: 0, z: 0, y: -60, ry: 0, speed: 0, s: i * 47 - 140, cote: i % 2 ? 1 : -1 });
const faux = {
  arbresSon: new Float32Array(0), trafficMoving: cars, pois: [],
  terrainHeight: () => pos.y - 1.7 - F.haut,
  waterDistance: () => (F.eau > 0 ? (1 - F.eau) * 26 : Infinity),
  foretAt: () => F.bois,
};
const env = { night: 0, storm: 0 }, etat = { driving: false };
let amb = null;
function semer() { // nuage d'arbres autour du point d'écoute, selon le curseur
  const n = Math.round(F.arbres * 60), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const r = 4 + (i * 7.3) % 36, t = i * 2.399; a[i * 3] = pos.x + Math.cos(t) * r; a[i * 3 + 1] = pos.z + Math.sin(t) * r; a[i * 3 + 2] = (i % 10) < F.persist * 10 ? 1 : 0; }
  faux.arbresSon = a;
  amb ??= createAmbiance(faux, { controls: { position: pos, yaw: 0, vehicle: null }, env, state: etat });
  amb.regrille?.();
}
let der = performance.now();
function tour() {
  const t = performance.now(), dt = Math.min(0.1, (t - der) / 1000); der = t;
  if (F.on && amb) {
    pos.x += F.vit * dt; // on « roule » vers +x : les arbres suivent
    if (F.vit > 0 && faux.arbresSon.length) for (let i = 0; i < faux.arbresSon.length; i += 3) faux.arbresSon[i] += F.vit * dt;
    etat.driving = F.vit > 1;
    env.night = F.nuit;
    setRoadWetness(F.mouille);
    cars.forEach((c, i) => { // rue devant soi (z = -7 / -10), dans les deux sens
      if (i >= F.autos) { c.y = -60; return; }
      c.s += F.vAutos * dt * c.cote;
      if (c.s > 150) c.s = -150; if (c.s < -150) c.s = 150;
      c.x = pos.x + c.s; c.z = pos.z - (c.cote > 0 ? 7 : 10.5); c.y = 0;
    });
    amb.update(dt);
    const st = document.getElementById('stats');
    if (st) st.textContent = `vent ${ventAt().toFixed(2)} (rafales, suit l'horloge) · ${JSON.stringify(amb.stats)}`;
  }
  requestAnimationFrame(tour);
}
s = section('🌳 Ambiance (arbres, trafic, eau, ville)', 'Appuie sur « Ambiance », puis règle la scène. Le bruissement suit des rafales : attends quelques secondes. Saison : ajoute ?saison=ete (ou automne, hiver, printemps) à l\'adresse.');
bascule(s, '▶ Ambiance', () => { semer(); F.on = true; }, () => {
  F.on = false; const g = getAudioGraph(); audio.wind(0);
  // couper les boucles : on rejoue un tour « dans une poche » (tout à zéro)
  etat.driving = false; faux.inPocket = () => true; amb?.update(1); amb?.update(1); faux.inPocket = null;
  void g;
});
const zone = document.createElement('div'); app.append(zone);
curseur(zone, 'Arbres autour', 0, 1, 0.6, (v) => { F.arbres = v; if (F.on) semer(); });
curseur(zone, 'dont persistants', 0, 1, 0.3, (v) => { F.persist = v; if (F.on) semer(); });
curseur(zone, 'En forêt (chouette)', 0, 1, 0, (v) => { F.bois = v; });
curseur(zone, 'Voitures qui passent', 0, 6, 0, (v) => { F.autos = v; }, 1);
curseur(zone, 'Leur vitesse (m/s)', 2, 25, 10, (v) => { F.vAutos = v; }, 1);
curseur(zone, 'Chaussée mouillée', 0, 1, 0, (v) => { F.mouille = v; });
curseur(zone, 'Bord de l\'eau', 0, 1, 0, (v) => { F.eau = v; });
curseur(zone, 'Ma vitesse (m/s)', 0, 60, 0, (v) => { F.vit = v; }, 1);
curseur(zone, 'Hauteur (m)', 0, 300, 0, (v) => { F.haut = v; }, 5);
curseur(zone, 'Nuit', 0, 1, 0, (v) => { F.nuit = v; });
const st = document.createElement('p'); st.id = 'stats'; app.append(st);
s = section('🐦 Sons ponctuels de l\'ambiance', 'Lance d\'abord « Ambiance » une fois (ils passent par son bus).');
for (const k of ['oiseau', 'corneille', 'chouette', 'cloche']) bouton(s, k, () => { if (!amb) semer(); F.on = true; amb.update(1); amb.test[k](); });

// --- MUSICIENS DE RUE : chaque instrument seul, ou l'orchestre (tools/sons/musiciens.py)
s = section('🌳 Le val des Veilleurs', 'Forêt fantastique et nage : bêtes, eau, et les cinq boucles (torrent, chute, grotte, sous l’eau, galop).');
for (const [n, nom] of [['grogne-0', 'Veilleur : il baisse les cornes'], ['grogne-1', 'Veilleur : souffle'], ['rugit', 'Veilleur : charge'], ['douce', 'Oreille-de-lune'], ['insecte', 'Araignée'], ['visqueux', 'Plante, Pistil-Pop'], ['plongeon', 'Plongeon'], ['brasse-0', 'Brasse 1'], ['brasse-1', 'Brasse 2'], ['brasse-2', 'Brasse 3']]) bouton(s, nom, () => { if (!audio.joue(`foret-${n}`, { vol: 0.8 })) setTimeout(() => audio.joue(`foret-${n}`, { vol: 0.8 }), 500); });
{ let S = null; const B = {}; for (const n of ['torrent', 'chute', 'gouttes', 'sous-eau', 'galop', 'repit']) bascule(s, n === 'repit' ? 'musique du val' : n, () => { S ??= creerSons(); B[n] = 1; S.regler(B); }, () => { B[n] = 0; S?.regler(B); }); setInterval(() => S?.maj(0.1, false), 100); }
s = section('🎸 Artistes de la rue', 'Musique écrite pour le jeu. Chaque instrument a sa piste ; lancés ensemble, ils jouent ensemble.');
{
  const joues = new Map(), lancer = (n) => { const el = new Audio(`/sons/musique-${n}.mp3`), autre = [...joues].find(([k]) => k.startsWith('valse') && n.startsWith('valse'))?.[1]; el.volume = 0.7; if (autre) el.currentTime = autre.currentTime; joues.set(n, el); el.play().catch(() => {}); }, couper = (n) => { joues.get(n)?.pause(); joues.delete(n); };
  for (const [nom, n] of [['Quai du soir (guitare seule)', 'quai-guitare'], ['Valse : accordéon', 'valse-accordeon'], ['Valse : guitare', 'valse-guitare'], ['Valse : contrebasse', 'valse-contrebasse']]) bascule(s, nom, () => lancer(n), () => couper(n));
  bouton(s, 'Une pièce', () => audio.piece()); bouton(s, 'La statue (un cran)', () => audio.cliquet(0.5));
}

// --- POLICE DE QUARTIER (shared/police-textes.js)
s = section('👮 Police de quartier', 'En face, ou à la radio : l’annonce de la patrouille puis ce qu’elle voit.');
{
  const suite = async (noms, tel) => { if (tel) audio.radioClic(); for (const n of noms) { const o = await audio.parole(`police/${n}`, 0.9, 0, { tel }); if (o) await new Promise((r) => setTimeout(r, o.duree * 1000 + 60)); } if (tel) audio.radioClic(0.6); };
  for (const [m, L] of Object.entries(POLICE)) L.forEach(([, fr], i) => bouton(s, `${m} ${i + 1} · ${fr.slice(0, 34)}…`, () => (m.startsWith('radio') ? suite([`ici_${Object.keys(DE)[Math.floor(Math.random() * 20)]}`, `${m}_${i}`], true) : suite([`${m}_${i}`]))));
}
// --- MOTEURS (boucles)
s = section('🚗 Moteurs', 'Démarre un moteur puis joue avec régime et gaz.');
let moteur = null; const M = { k: 0.2, gaz: 0.5 };
for (const [nom, kind] of [['Voiture', 'car'], ['Hypersportive (V12)', 'hyper'], ['GT (plus grave)', 'gt'], ['Formule 1 azur (V10 de 2003)', 'f1'], ['Formule 1 rouge (V8)', 'f1v8'], ['Moto', 'moto'], ['Motoneige', 'deuxtemps'], ['Char Leclerc', 'char'], ['Avion à hélice', 'prop'], ['Rafale (vu du dehors)', 'jet'], ['Tigre (vu du dehors)', 'helico']]) {
  bascule(s, nom, () => { audio.engineStop(); moteur = kind; audio.engineStart(kind === 'moto' ? 'car' : kind === 'gt' ? 'hyper' : kind); if (kind === 'jet') audio.engineCabine(false); audio.engineTon(kind === 'moto' ? 1.38 : kind === 'gt' ? 0.8 : 1); }, () => { if (moteur === kind) { audio.engineStop(); moteur = null; } });
}
{ // Tigre : à bord
  bascule(s, 'Tigre (à bord)', () => { audio.engineStop(); moteur = 'tigre'; audio.engineStart('helico'); audio.engineCabine(true); }, () => { if (moteur === 'tigre') { audio.engineStop(); moteur = null; } });
}
{ // Rafale : dedans / dehors, et la respiration selon la charge
  bascule(s, 'Rafale (dans le cockpit)', () => { audio.engineStop(); moteur = 'rafale'; audio.engineStart('jet'); audio.engineCabine(true); }, () => { if (moteur === 'rafale') { audio.engineStop(); moteur = null; } });
  const p = creerPilote(), r = creerSouffle(); let id = 0, G = 1;
  for (const q of ['inspire', 'expire']) bouton(s, `Masque : ${q}`, () => audio.masque({ quoi: q, force: 0.8, place: 2 }));
  bascule(s, 'Respiration du pilote', () => { id = setInterval(() => { majPilote(p, 0.033, G); if (moteur === 'rafale') audio.engineCabine(true, p.sang); const e = majSouffle(r, 0.033, p); if (e) audio.masque(e); }, 33); }, () => clearInterval(id));
  const z = document.createElement('div'); app.append(z); curseur(z, 'Charge du pilote (G)', -3, 10, 1, (v) => { G = v; }, 0.5);
}
{ let t = 0; bascule(s, 'Vélo (roue libre)', () => { t = setInterval(() => audio.roueLibre(8, false, 0.033), 33); }, () => clearInterval(t)); }
const zm = document.createElement('div'); app.append(zm);
curseur(zm, 'Vitesse / régime', 0, 1, 0.2, (v) => { M.k = v; });
curseur(zm, 'Gaz', 0, 1, 0.5, (v) => { M.gaz = v; });
setInterval(() => { if (moteur) audio.engineUpdate(M.k, M.gaz); }, 33);
s = section('🛞 Voiture : le reste');
bouton(s, 'Voiture qui passe (gauche → droite)', () => audio.passage(0.6, -0.9));
bouton(s, 'Voiture qui passe (droite → gauche)', () => audio.passage(0.6, 0.9));
bouton(s, 'Passe sur chaussée mouillée', () => audio.passage(0.6, -0.9, true));
bouton(s, 'Klaxon', () => audio.horn());
bouton(s, 'Choc : mur, violent', () => audio.crash({ k: 15 }));
bouton(s, 'Choc : mur, moyen', () => audio.crash({ k: 8 }));
bouton(s, 'Choc : contre une voiture', () => audio.crash({ k: 11, voiture: true }));
bouton(s, 'Choc : petit coup', () => audio.crash({ k: 4 }));
bouton(s, 'Choc : tôle qui frotte', () => audio.crash({ k: 5, frole: true }));
{ const z = document.createElement('div'); app.append(z);
  curseur(z, 'Crissement des pneus', 0, 1, 0, (v) => audio.skid(v));
  curseur(z, 'Vent (vitesse, ski)', 0, 1, 0, (v) => audio.wind(v));
  arrets.push(() => { audio.skid(0); audio.wind(0); z.querySelectorAll('input').forEach((i) => { i.value = 0; i.nextElementSibling.textContent = 0; }); }); }
s = section('🚀 Jetpack');
bascule(s, 'Jetpack', () => audio.jetStart(), () => audio.jetStop());
bouton(s, 'Poussée ON', () => audio.jetThrust(true));
bouton(s, 'Poussée OFF', () => audio.jetThrust(false));

// --- ARMES
const ARMES = ['ak', 'marteau', 'pompe', 'minigun', 'bazooka', 'akimbo', 'baton', 'sniper', 'couteau', 'mp5', 'm16', 'm4', 'famas', 'kar98k', 'epee', 'dagues', 'lance', 'kar98ks'];
s = section('🔫 Tirs (une balle)');
for (const id of ARMES) bouton(s, id, () => audio.shotOf(id));
s = section('🔫 Tirs entendus de loin', 'Le même tir à volume réduit (autre joueur à ~60 m).');
for (const id of ['ak', 'mp5', 'm4', 'famas', 'pompe', 'sniper']) bouton(s, id, () => audio.shotOf(id, 0.3));
s = section('🗡️ Armes blanches et maniement');
for (const id of ['couteau', 'papillon', 'karambit', 'epee', 'dagues', 'lance', 'marteau', 'baton']) bouton(s, 'coup ' + id, () => audio.swingOf(id));
for (const id of ['couteau', 'papillon', 'karambit']) bouton(s, 'jeu ' + id, () => audio.lameJouee(id));
const UNS = {
  'lame au but': () => audio.bladeHit(), 'bouclier': () => audio.shieldBlock(), 'rechargement': () => audio.reload(), 'pompe actionnée': () => audio.pompe(), 'AK : chargeur chassé': () => audio.geste('ak-sort'), 'AK : chargeur calé': () => audio.geste('ak-entre'), 'AK : levier d’armement': () => audio.geste('ak-culasse'), 'chargeur qui sort': () => audio.geste('sort'), 'chargeur qui entre': () => audio.geste('entre'), 'culasse qui claque': () => audio.geste('culasse'), 'culasse tirée': () => audio.geste('culasse-ar'), 'cartouche au tube': () => audio.geste('cartouche'), 'pompe en arrière': () => audio.geste('pompe-recule'), 'pompe en avant': () => audio.geste('pompe-avance'), 'roquette enfilée': () => audio.rechargeRoquette(),
  'chargeur au sol': () => audio.magDrop(), 'cartouche': () => audio.roundIn(), 'tir (ancien)': () => audio.gunshot(), 'pompe (ancien)': () => audio.shotgun(),
  'touche': () => audio.hitmarker(false), 'touche tête': () => audio.hitmarker(true), 'élimination': () => audio.kill(false), 'élimination tête': () => audio.kill(true),
};
for (const [n, f] of Object.entries(UNS)) bouton(s, n, f);

s = section('💥 Explosions et arène');
const EXP = {
  explosion: () => audio.explosion(), roquette: () => audio.rocket(), 'gravats (petit)': () => audio.rubble(0.2), 'gravats (gros)': () => audio.rubble(1),
  mortier: () => audio.mortarThump(), 'canon du Leclerc': () => audio.tirChar(1), 'marcheur endormi': () => audio.ronfle(1), 'tir refusé': () => audio.dud(), 'corne de la frappe': () => audio.corne(), 'alarme : appareil en feu': () => audio.alarmeFeu(), 'bip du compte à rebours': () => audio.bip(2), 'grande explosion': () => audio.cataclysme(), sifflement: () => audio.whistle(), 'laser posé': () => audio.bipLaser(0), 'laser allié': () => audio.bipLaser(1), 'fenêtre de largage': () => audio.bipLaser(2), 'missile : acquisition': () => audio.bipVerrou(0), 'missile : verrouillé': () => audio.bipVerrou(1), 'alerte : on te vise': () => audio.alerteMissile(1), 'alerte : verrouillé': () => audio.alerteMissile(2), 'alerte : missile qui approche (5 s)': () => { let t = 5; const f = () => { audio.alerteMissile(3, t); const p = Math.max(0.07, Math.min(0.3, 0.055 + t * 0.045)); if ((t -= p) > 0) setTimeout(f, p * 1000); else audio.explosionLoin(1); }; f(); }, 'missile qui part': () => audio.missile(1), leurres: () => audio.leurres(1), 'néon cassé': () => audio.neonPop(), 'bouteille brisée': () => audio.verre(1), 'alarme de voiture': () => audio.alarme(1), acouphène: () => audio.tinnitus(1),
  'marquage': () => audio.ping(false), 'marquage ennemi': () => audio.ping(true), sirène: () => audio.siren(1, 4), 'choc sourd': () => audio.thud(),
  'bombe de peinture ▶': () => audio.hissStart(), 'bombe ⏹': () => audio.hissStop(),
};
for (const [n, f] of Object.entries(EXP)) bouton(s, n, f);
arrets.push(() => audio.hissStop());

s = section('🧟 Zombies et cris');
for (let v = 0; v < 5; v++) bouton(s, 'zombie ' + v, () => audio.zombieGroan(1, 0, v));
for (let v = 0; v < 5; v++) bouton(s, 'cri ' + v, () => audio.scream(1, v));
for (const [n, f] of Object.entries({ planche: () => audio.plank(false), clou: () => audio.plank(true), bonus: () => audio.powerUp(), 'nouvelle vague': () => audio.zWave(), cymbales: () => audio.cymbal() })) bouton(s, n, f);

s = section('🚶 Pas');
bouton(s, 'mon pas', () => audio.footstep(1));
bouton(s, 'pas d\'un autre (gauche)', () => audio.stepAt(1, -0.8, 0, false));
bouton(s, 'pas d\'un autre (droite, derrière)', () => audio.stepAt(1, 0.8, 1, false));
bouton(s, '❄️ mon pas, neige de montagne', () => audio.footstep(0.6, 2));
bouton(s, '❄️ mon pas, neige fine en ville', () => audio.footstep(0.6, 1));
bouton(s, '❄️ course dans la neige (3 s)', () => { for (let i = 0; i < 9; i++) setTimeout(() => audio.footstep(1, 2), i * 340); });
bouton(s, 'pas sur métal', () => audio.stepAt(1, 0, 0, true));

s = section('🚆 Train, pêche, ville');
const DIV = {
  'carillon de gare': () => audio.trainChime(), 'portes du train': () => audio.trainDoors(), 'rail': () => audio.railClack(),
  'lancer de canne': () => audio.castWhoosh(), plouf: () => audio.plouf(), moulinet: () => audio.reelClick(), 'ligne cassée': () => audio.lineSnap(), 'poisson qui saute': () => audio.fishSplash(),
  traboule: () => audio.traboule(),
};
for (const [n, f] of Object.entries(DIV)) bouton(s, n, f);

s = section('📻 Radios de Vibe Lyon', 'Les morceaux de Polo, rangés par station. « Vitres fermées » = ce qu\'on entend d\'une voiture qui passe, « murs » = Le Sucre depuis le quai.');
{
  let el = null, filtre = null, enCours = null;
  const jouer = (b, fichier) => {
    const g = debloquer();
    if (!el) {
      el = new Audio();
      filtre = g.ctx.createBiquadFilter(); filtre.type = 'lowpass'; filtre.frequency.value = coupe;
      const v = g.ctx.createGain(); v.gain.value = 0.34; // niveau de l'autoradio
      g.ctx.createMediaElementSource(el).connect(filtre).connect(v).connect(g.master);
    }
    enCours?.classList.remove('on');
    if (enCours === b) { el.pause(); enCours = null; return; }
    enCours = b; b.classList.add('on');
    el.src = `/radios/${fichier}`; el.play();
  };
  let coupe = 18000;
  arrets.push(() => { el?.pause(); enCours?.classList.remove('on'); enCours = null; });
  for (const [nom, hz] of [['🔊 franc', 18000], ['🚗 vitres fermées', 1500], ['🧱 murs', 260]]) bouton(s, nom, () => { coupe = hz; if (filtre) filtre.frequency.value = hz; });
  for (const st of STATIONS) {
    if (!st.titres.length) continue;
    const d = section(`${st.emoji} ${st.nom} — ${st.genre}`);
    for (const [titre, fichier] of st.titres) bouton(d, titre, (b) => jouer(b, fichier));
  }
}

s = section('🌸 La fleur de Couzon (acte II du fort)', 'Quatre notes (sol, la, si, ré), puis la guitare de Zéphyrin.');
[['Sol', 392], ['La', 440], ['Si', 493.88], ['Ré', 587.33]].forEach(([n, f]) => bouton(s, n, () => audio.fleur(f, 0.5, 0.55)));
bouton(s, 'Elle chante', () => [392, 440, 493.88, 587.33, 493.88, 587.33].forEach((f, i) => setTimeout(() => audio.fleur(i > 3 ? f * 2 : f, 0.4, 1.6), i * 520)));
bouton(s, 'Guitare', () => audio.guitare([392, 493.88, 587.33, 783.99], 0.5));
s = section('🥥 Laboratoire de coco.png', 'La musique d\'attente se dérègle avec l\'absurdité ; « finale » = la fin, rejouée juste.');
{
  let k = null, m = null, minuteur = 0;
  const lancer = async () => { debloquer(); m ??= await import('./cocoSon.js'); if (!k) { k = m.creerSonCoco(); minuteur = setInterval(() => k?.maj(), 50); } return k; };
  const couper = () => { clearInterval(minuteur); k?.arreter(); k = null; };
  const regle = (o) => () => lancer().then((q) => q.regler(o));
  bascule(s, 'attente (sas)', regle({ mus: 0.8, derive: 0, coco: 0, mach: 0.5, grand: 0 }), couper);
  for (const [n, o] of [['absurde 35 %', 0.35], ['absurde 70 %', 0.7], ['absurde 100 %', 1]]) bouton(s, n, regle({ mus: 0.8, grand: 0, derive: o, coco: o, mach: 0.5 + 0.3 * o }));
  bouton(s, 'cabine : sonnerie', () => { debloquer(); echantillon('tel-cloche').then(() => audio.tel('cloche', 0.5)); });
  bouton(s, 'cabine : décrocher', () => { debloquer(); echantillon('tel-decroche').then(() => audio.tel('decroche', 0.8)); });
  bouton(s, 'cabine : raccrocher', () => { debloquer(); echantillon('tel-raccroche').then(() => audio.tel('raccroche', 0.8)); });
  for (const [n, t] of [['chaise', 'tirer la chaise'], ['assiette', 'poser le plat'], ['couvert', 'la fourchette'], ['verse', 'verser le rouge'], ['verre', 'poser le verre'], ['gorgee', 'une gorgée']]) bouton(s, `chez Dédé : ${t}`, () => { debloquer(); audio.chargerRepas(); setTimeout(() => audio.repas(n, 0.9), 250); });
  bouton(s, 'porte de service : interphone', () => { debloquer(); echantillon('interphone').then(() => audio.interphone(0.5)); });
  bouton(s, 'finale', regle({ mus: 1, grand: 1, derive: 0, coco: 0, mach: 0.35 }));
  for (const [n, f] of Object.entries({ 'lampe (clac)': (q) => q.lampe(), 'coupure de courant': (q) => q.coupure(), 'dalle stable': (q) => q.dalle(2), 'bon levier': (q) => q.levier(true), 'mauvais levier': (q) => q.levier(false), 'le mur s\'ouvre': (q) => q.battants(), 'on nous regarde': (q) => q.geante(), 'dalle qui cède': (q) => q.dalleCede(), 'chute (2,2 s)': (q) => q.chute(2.2), 'fond de la fosse': (q) => q.impact(), serpent: (q) => q.siffle(), 'porte rouillée': (q) => q.grince(), tigre: (q) => q.grogne(1.2), morsure: (q) => q.mord(), 'dalles réveillées': (q) => q.arme(), 'corde en tas': (q) => q.tasDeCorde(), 'trop tard': (q) => q.mort(), corde: (q) => q.corde(), 'porte timide ose': (q) => q.timide(true), 'porte timide se ferme': (q) => q.timide(false), 'pièce qui se retourne': (q) => q.tourne(), 'tout en négatif': (q) => q.negatif(true), 'ordinateur qui avale': (q) => q.avale(), 'supprimer ?': (q) => q.question(), 'Gardien à plat': (q) => q.plat(), 'il tombe': (q) => q.tombe() })) bouton(s, n, () => lancer().then((q) => { q.maj(); f(q); }));
}

for (const [k, v] of Object.entries(VOIX)) {
  s = section(`🗣️ ${v.nom} (coco.png)`, 'Voix générées hors du jeu (tools/voix), une par réplique écrite.');
  for (const [id, [qui, texte]] of Object.entries(TEXTES)) if (qui === k) bouton(s, texte.length > 46 ? `${texte.slice(0, 44)}…` : texte, () => { debloquer(); audio.chargerVoix(`coco/${id}`).then(() => audio.voix(`coco/${id}`, { tel: /^[vi]_/.test(id) })); });
}
for (const [k, v] of Object.entries(VOIX_GONE)) {
  s = section(`🗣️ ${v.nom} (Le gone de trop)`, 'Voix générées hors du jeu (tools/voix), une par réplique écrite.');
  for (const [id, [qui, texte]] of Object.entries(TEXTES_GONE)) if (qui === k) bouton(s, texte.length > 46 ? `${texte.slice(0, 44)}…` : texte, () => { debloquer(); audio.chargerVoix(`gone/${id}`).then(() => audio.voix(`gone/${id}`)); });
}

// --- L'ATELIER DES CANUTS
s = section('🪡 L’atelier des canuts', 'Le vrai métier à bras (échantillons CC0). « de la rue » = ce qu’on entend sous une fenêtre éclairée. Puis les répliques du Père Joannès.');
['BIS (la pédale)', 'TAN (le battant repoussé)', 'CLAQUE (la navette)', 'PAN (le battant tasse)'].forEach((n, k) => bouton(s, n, () => audio.metier(k)));
{ let t = null; bascule(s, 'bistanclaque-pan', () => { let k = 0; t = setInterval(() => audio.metier(k++ % 4), 400); }, () => clearInterval(t)); }
{ let src = null; bascule(s, 'de la rue', async () => { const g = debloquer(), buf = await g.echantillon('metier-loin'); if (!buf?.duration) return; src = g.ctx.createBufferSource(); const f = g.ctx.createBiquadFilter(), v = g.ctx.createGain(); src.buffer = buf; src.loop = true; src.loopStart = 0.3; src.loopEnd = buf.duration - 0.3; f.type = 'lowpass'; f.frequency.value = 1500; v.gain.value = 0.4; src.connect(f).connect(v).connect(g.master); src.start(0, 0.3); }, () => { src?.stop(); src = null; }); }
for (const [id, [, texte]] of Object.entries(TEXTES_CANUTS)) bouton(s, texte.length > 46 ? `${texte.slice(0, 44)}…` : texte, () => { debloquer(); audio.chargerVoix(`canuts/${id}`).then(() => audio.voix(`canuts/${id}`)); });

// --- LES CRISTAUX DE CHAMONIX
s = section('💎 Les cristaux de Chamonix', 'Burin, four et cristaux : enregistrements CC0. Puis les répliques de Séraphine (timbre de Josette).');
['coutelier : petit marteau', 'coutelier : lime', 'coutelier : la pierre se cale'].forEach((n, k) => bouton(s, n, () => audio.sertir(k)));
['1er coup', '2e coup', '3e coup'].forEach((n, k) => bouton(s, `burin, ${n}`, () => audio.burin(k)));
bouton(s, 'burin, à côté', () => audio.burin(1, false)); bouton(s, 'le four s’ouvre', () => audio.fourOuvre()); bouton(s, 'la pointe sort', () => audio.cristal()); bouton(s, 'un éclat repéré', () => audio.eclat());
for (const [id, [, texte]] of Object.entries(TEXTES_CRISTAUX)) bouton(s, texte.length > 46 ? `${texte.slice(0, 44)}…` : texte, () => { debloquer(); audio.chargerVoix(`cristaux/${id}`).then(() => audio.voix(`cristaux/${id}`)); });

s = section('👑 Garde royale de Bellecour', 'Le sergent La Tulipe et le garde La Violette, quand on tire sur Louis XIV.');
for (const [id, [, texte]] of Object.entries(TEXTES_GARDE)) bouton(s, texte.length > 46 ? `${texte.slice(0, 44)}…` : texte, () => { debloquer(); audio.chargerVoix(`garde/${id}`).then(() => audio.voix(`garde/${id}`)); });

s = section('🏆 Interface');
s = section('🗣️ Bonjours des PNJ', 'Timbres imaginés pour chacun (Qwen3-TTS). Les réponses libres n’ont pas encore ces voix.');
for (const [id, [, texte]] of Object.entries(TEXTES_PNJ)) bouton(s, `${id.split('_')[0]} : ${texte.length > 34 ? `${texte.slice(0, 32)}…` : texte}`, () => { debloquer(); audio.chargerVoix(`pnj/${id}`).then(() => audio.voix(`pnj/${id}`)); });
const UI = { récompense: () => audio.reward(), niveau: () => audio.levelUp(), trophée: () => audio.trophy(), 'borne tic': () => audio.arcadeTick(), 'borne clic': () => audio.arcadeClick('a'), 'borne clic 2': () => audio.arcadeClick('b'), annonce: () => audio.announce('Doublé de gone'), 'voix PNJ': () => audio.npcSay('Bonjour mon gone !') };
for (const [n, f] of Object.entries(UI)) bouton(s, n, f);

// --- barre du bas
document.getElementById('vol').addEventListener('input', (e) => { const g = debloquer(); g.master.gain.value = +e.target.value; });
document.getElementById('stop').addEventListener('click', () => { for (const f of arrets) f(); audio.engineStop(); moteur = null; try { audio.jetStop(); } catch { /* pas lancé */ } });
requestAnimationFrame(tour);
