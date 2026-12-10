// Essais scriptés de la conduite (carPhysics.js), 60 images/s
import { stepCar, impactCar } from '/home/claude/vibevps/client/src/player/carPhysics.js';

const deg = (r) => Math.round((r * 180) / Math.PI);
function run(name, v, script, every = 0.25) {
  const dt = 1 / 60;
  let t = 0, next = 0;
  const rows = [];
  for (const [dur, input] of script) {
    const end = t + dur;
    while (t < end - 1e-9) {
      stepCar(v, dt, input);
      t += dt;
      if (t >= next) {
        rows.push(`${t.toFixed(2).padStart(5)}s  v=${v.speed.toFixed(1).padStart(5)} m/s  glisse=${String(deg(v.slip)).padStart(4)}°  cap=${String(deg(v.heading)).padStart(5)}°  ${v.drifting ? 'DRIFT' : ''}`);
        next += every;
      }
    }
  }
  console.log(`\n== ${name}`);
  console.log(rows.join('\n'));
  return v;
}
const berline = () => ({ heading: 0, speed: 0, maxSpeed: 38, acceleration: 18, grip: 8.5, driftGrip: 1.45, turn: 2.1 });

run('A. plein gaz en ligne droite', berline(), [[6, { fwd: 1 }]], 1);
run('B. virage serré à 25 m/s sans frein à main', { ...berline(), speed: 25 }, [[2, { fwd: 0.6, steer: 1 }], [1, { fwd: 0.6 }]], 0.25);
run('C. drift : frein à main + volant, puis contre-braquage aux gaz, puis volant lâché', { ...berline(), speed: 24 }, [
  [0.5, { fwd: 0.5, steer: 1, handbrake: true }],
  [2.0, { fwd: 1, steer: -0.35 }],
  [2.0, { fwd: 0.6 }],
], 0.25);
run('D. drift tenu en rond (gaz + volant à fond après le frein à main)', { ...berline(), speed: 22 }, [
  [0.4, { fwd: 0.5, steer: 1, handbrake: true }],
  [3.0, { fwd: 1, steer: 0.6 }],
], 0.5);
run('E. marche arrière + braquage', berline(), [[2, { fwd: -1 }], [1.5, { fwd: -1, steer: 1 }]], 0.5);
run('F. Vélo\'v : frein à main = freinage, pas de glisse', { heading: 0, speed: 10, bike: true, maxSpeed: 11, acceleration: 9, maxReverse: 3 }, [[1, { fwd: 1, steer: 1, handbrake: true }]], 0.25);
const w = { ...berline(), speed: 20 };
stepCar(w, 1 / 60, { fwd: 1 });
const hit = impactCar(w, 0, 1, { offset: 1.2 }); // mur droit devant (normale vers l'arrière)
console.log(`\n== G. choc frontal à 20 m/s : impact ${hit.toFixed(1)} m/s → vitesse après ${w.speed.toFixed(1)} m/s, lacet ${w.yawRate.toFixed(2)} rad/s`);
