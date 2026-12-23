// VOITURE OU MOTO ARRIVÉE D'UN AUTRE MONDE (cadre.js) : la machine avec
// laquelle on sort d'un tunnel de passage — même modèle, même teinte. On peut
// en descendre (elle reste là) et y remonter (E). Sert à Chamonix et à Lyon ;
// la route des Alpes a sa propre grille de départ.
import { creerMachine, lancer, TEINTE_MOTO } from './machine.js';

export function voitureArrivee(ctx, { vmax = 1, acc = 1 } = {}) {
  const M = creerMachine(ctx, { vmax, acc });
  let car = null;
  const cur = { x: 0, y: 0, z: 0, yaw: 0 };
  const monter = () => {
    if (car || !M.prete || ctx.isDriving?.()) return;
    ctx.glisse?.retirer?.();
    car = M.prendre(cur);
    ctx.startDrive?.(car, M.ancre);
  };
  const descendre = () => {
    if (!car) return;
    const q = ctx.playerPos?.(), c = car;
    if (q) { cur.x = q.x; cur.y = q.y; cur.z = q.z; }
    cur.yaw = c.heading;
    car = null;
    M.lacher(cur);
    ctx.stopDrive?.(c, M.ancre);
    // (à Lyon, une autre voiture conduite entre-temps reprend le modèle partagé)
    if (M.enScene) M.garer(cur);
  };
  ctx.abortRides?.push(() => { if (car) descendre(); });
  const gate = { x: 0, z: 0, r: 4, label: '', when: () => M.prete && (!!car || !ctx.isDriving?.()), action: () => (car ? descendre() : monter()) };
  ctx.interactables.push(gate);
  ctx.updatables.push(() => {
    if (!M.prete) return;
    if (car) { const q = ctx.playerPos?.(); if (q) { gate.x = q.x; gate.z = q.z; } gate.label = M.moto ? 'E — Descendre de la moto' : 'E — Couper le moteur et sortir'; }
    else { gate.x = cur.x; gate.z = cur.z; gate.label = M.moto ? 'E — 🏍️ Reprendre ta moto' : 'E — 🏎️ Reprendre ta voiture'; }
  });
  return {
    get car() { return car; },
    get aide() { return M.aide; },
    // reposé au volant dans le tube : a = tube.arrivee(e), e = état transmis
    entrer(e, a) {
      if (car) descendre();
      const type = typeof e.type === 'string' ? e.type : 'berline';
      M.choisir(type, Number.isFinite(e.teinte) ? e.teinte : type === 'moto' ? TEINTE_MOTO : 0xc8102e);
      cur.x = a.x; cur.y = a.y; cur.z = a.z; cur.yaw = a.yaw;
      M.garer(cur);
      monter();
      if (!car) return null;
      ctx.teleportVehicle?.(a.x, cur.y, a.z);
      lancer(car, a);
      if (e.tp != null) car.thirdPerson = !!e.tp;
      ctx.tenirGaz?.(3000);
      return car;
    },
  };
}
