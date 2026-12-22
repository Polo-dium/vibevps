// LES SENS DES ZOMBIES (22/12/2026, d'après le kit « Horde de test » de Polo) :
// un zombie ne connaît plus la position du joueur, il la PERÇOIT. Il voit devant
// lui (murs et voitures cachent), entend les tirs, la course, les moteurs et le
// klaxon, sent à deux pas. Quand il perd sa proie il va là où il l'a vue pour la
// dernière fois, continue dans la direction où elle filait, fouille, puis erre.
// Celui qui repère grogne et rameute ses voisins.
//   errer → chercher (bruit, alerte) → chasser (vu) → chercher (perdu) → errer
// Module pur (ni three.js ni DOM). Cap comme les humains du jeu : regard vers −z.
export const SENS = {
  vue: 26, vueAccroupi: 11, fov: 2.1, // rad (~120°)
  vueChasse: 1.35, fovChasse: 4.2, // en chasse il ne lâche pas pour un pas de côté
  odorat: 2.6,
  fouille: 9, // s à fouiller sur place avant d'abandonner
  piste: 45, // s au plus pour suivre une piste
  alerte: 15, // m : portée du grognement qui rameute
};
const TAU = Math.PI * 2;
const ecart = (a) => { const r = (((a + Math.PI) % TAU) + TAU) % TAU; return r - Math.PI; };
export const capVers = (dx, dz) => Math.atan2(-dx, -dz);

export function nouvelEsprit(rand = Math.random) {
  return {
    etat: 'errer', vu: null, but: null, premier: false, note: 0, doute: 0, age: 0,
    react: 0.15 + rand() * 0.55, // chacun ses réflexes
    pause: 0, reflexion: rand() * 0.3, erre: 0, cri: 0,
  };
}

// un bruit (ou l'odeur au loin, au moment de sortir) : plus c'est loin, moins il
// situe bien l'origine
export function entendre(m, pos, x, z, portee, rand = Math.random, flou = 0.22) {
  const d = Math.hypot(x - pos.x, z - pos.z);
  if (d > portee || m.etat === 'chasser') return false;
  const a = rand() * TAU, e = d * flou * Math.sqrt(rand());
  m.vu = { x: x + Math.cos(a) * e, z: z + Math.sin(a) * e, vx: 0, vz: 0 };
  m.but = { x: m.vu.x, z: m.vu.z };
  // déjà sur une piste : il change de cap sans s'arrêter à chaque bruit
  if (m.etat === 'errer') m.pause = m.react * (0.5 + rand());
  m.etat = 'chercher'; m.premier = true; m.doute = 0; m.age = 0; m.erre = 0;
  return true;
}

// proie : { x, z, accroupi } ; ligneLibre() n'est appelée que si tout le reste passe
export function voit(m, pos, cap, proie, ligneLibre) {
  const dx = proie.x - pos.x, dz = proie.z - pos.z, d = Math.hypot(dx, dz);
  const chasse = m.etat === 'chasser';
  if (d > (proie.accroupi ? SENS.vueAccroupi : SENS.vue) * (chasse ? SENS.vueChasse : 1)) return false;
  if (d > SENS.odorat && Math.abs(ecart(capVers(dx, dz) - cap)) > (chasse ? SENS.fovChasse : SENS.fov) / 2) return false;
  return ligneLibre();
}

// une réflexion (toutes les ~0,25 s, étalées) ; rend 'repere' quand il vient de
// repérer la proie, 'perdu' quand il vient de la perdre
export function reflechir(m, pos, cap, proie, dt, ligneLibre, rand = Math.random) {
  let ev = null;
  if (m.cri > 0) m.cri -= dt;
  if (voit(m, pos, cap, proie, ligneLibre)) {
    m.note += dt;
    if (m.etat === 'chasser' || m.note >= m.react) {
      const p = m.etat === 'chasser' ? m.vu : null;
      // la vitesse vue sert à deviner la suite quand il la perd
      m.vu = {
        x: proie.x, z: proie.z,
        vx: p ? p.vx * 0.5 + ((proie.x - p.x) / dt) * 0.5 : 0,
        vz: p ? p.vz * 0.5 + ((proie.z - p.z) / dt) * 0.5 : 0,
      };
      if (m.etat !== 'chasser') { m.etat = 'chasser'; ev = 'repere'; }
      m.but = { x: proie.x, z: proie.z };
      m.doute = 0; m.age = 0; m.pause = 0; m.erre = 0;
    }
    return ev;
  }
  m.note = Math.max(0, m.note - dt);
  if (m.etat === 'chasser') {
    m.etat = 'chercher'; m.premier = true; m.doute = 0; m.age = 0;
    m.but = { x: m.vu.x, z: m.vu.z };
    ev = 'perdu';
  }
  const arrive = !m.but || Math.hypot(m.but.x - pos.x, m.but.z - pos.z) < 1.6;
  if (m.etat === 'chercher') {
    m.age += dt;
    if (!m.premier) m.doute += dt;
    if (m.doute > SENS.fouille || m.age > SENS.piste) {
      m.etat = 'errer'; m.vu = null; m.but = null; m.erre = 0; m.pause = 1 + rand() * 1.5;
    } else if (arrive) {
      const v = Math.hypot(m.vu.vx, m.vu.vz);
      const suit = m.premier && v > 1;
      const a = suit ? Math.atan2(m.vu.vz, m.vu.vx) + (rand() - 0.5) * 0.7 : rand() * TAU;
      const d = suit ? 7 : 3 + rand() * 4;
      m.but = { x: pos.x + Math.cos(a) * d, z: pos.z + Math.sin(a) * d };
      m.premier = false;
      m.pause = 0.2 + rand() * 0.6;
    }
  } else {
    m.erre += dt;
    if (arrive || rand() < 0.03) {
      const a = cap + (rand() - 0.5) * 2.5, d = 4 + rand() * 6;
      m.but = { x: pos.x - Math.sin(a) * d, z: pos.z - Math.cos(a) * d };
      if (rand() < 0.5) m.pause = 0.5 + rand() * 2;
    }
  }
  return ev;
}

// but hors d'atteinte (mur, cour fermée) : il en change à la prochaine réflexion
export function renoncer(m) { m.but = null; m.premier = false; }

export const ALLURE = { errer: 0.42, chercher: 0.8, chasser: 1 };
