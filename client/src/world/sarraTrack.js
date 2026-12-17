import { CatmullRomCurve3, Vector3 } from 'three';

// Repères simplifiés de lyon-osm.json (© contributeurs OpenStreetMap, ODbL).
// Sarra : lacets du sentier de 566 m élargis pour la DH, bas de piste libre.
// Ce ne sont pas des traces GPS de compétition. Les distances sont recalculées.
export const tracks = [
  { name: 'Avalanche Cup', place: 'Fourvière · La Sarra', drop: 60, width: 2.45,
    points: [[-1298,-626],[-1265,-628],[-1217,-627],[-1208,-635],[-1217,-644],
      [-1288,-653],[-1295,-661],[-1283,-669],[-1232,-668],[-1210,-674],
      [-1209,-685],[-1243,-697],[-1246,-706],[-1232,-714],[-1198,-716],
      [-1191,-724],[-1204,-740],[-1195,-750],[-1167,-759],[-1162,-768],
      [-1175,-787],[-1163,-818],[-1147,-842],[-1143,-875],[-1152,-897],[-1145,-921],[-1136,-970]] },
  { name: 'Fourvière', place: 'Descente sur route', width: 3.65, drop: 63,
    points: [[-668,-286],[-735,-240],[-747,-220],[-802,-200],[-822,-166],[-755,-155],
      [-685,-147],[-685,-105],[-770,-64],[-782,-51],[-773,-30],[-778,10],
      [-745,4],[-688,10],[-660,2],[-639,-48],[-595,-74]] },
  { name: 'Croix-Rousse', place: 'Les pentes · Route', width: 3.3, drop: 60,
    points: [[-65,-1835],[-51,-1717],[-43,-1703],[14,-1679],[79,-1655],[84,-1604],
      [185,-1639],[150,-1595],[92,-1558],[95,-1514],[-30,-1501],[-33,-1383],[-137,-1358]] },
];

export function makeTrack(index) {
  const spec = tracks[index];
  const curve = new CatmullRomCurve3(spec.points.map(([x,z]) => new Vector3(x,0,z)));
  curve.arcLengthDivisions = 2400;
  const length = Math.floor(curve.getLength());
  const grade = spec.drop / length;
  const jumps = index ? [] : [[36,1.15],[length-171,1.35],[length-89,1.65],
    [length-81,0.65],[length-73,0.85],[length-29,1.15]];
  const stairs = s => !index && s >= 128 && s < 150;
  function ground(s) {
    let y = -grade*s;
    for (const [lip,h] of jumps) {
      const d = s-lip;
      if (d>=-6 && d<=0) y += h*((d+6)/6)**2;
      if (d>0 && d<7) y += h*(1-d/7);
    }
    return y;
  }
  function frame(s) {
    const u = Math.max(0,Math.min(1,s/length));
    const p = curve.getPointAt(u), f = curve.getTangentAt(u);
    p.y = ground(s);
    if (s<0 || s>length) p.addScaledVector(f,s<0?s:s-length);
    return {p,f,right:new Vector3(-f.z,0,f.x)};
  }
  // Courbure signée lissée sur l'empattement et l'anticipation du pilote.
  const gates = [];
  for (let s=55; s<length-35; s+=74) {
    if (!jumps.some(([lip])=>Math.abs(lip-s)<25)) {
      gates.push({s, x:(gates.length%2 ? -1 : 1)*spec.width*.48});
    }
  }
  const turns = Array.from({length:length+1},(_,s) => frame(s+3).f.dot(frame(s-3).right)/6);
  const sector = s => index ? spec.place : s<60 ? 'Esplanade' : s<128 ? 'La Soucoupe'
    : s<150 ? 'Escaliers' : s<length-190 ? 'Sous-bois' : s<length-105 ? 'La clairière'
    : s<length-53 ? 'La triple' : 'Sprint final';
  return {...spec,length,grade,ground,gates, jumps,stairs,frame,turns,sector,index};
}

export function rider() {
  return {s:0,x:0,v:0,vx:0,y:0,vy:0,time:0,air:0,flight:0,shock:0,hits:0,missed:0,gate:0,done:false};
}

// Pas fixe de 1/120 s. Cap assisté sur l'axe, dérive vers l'extérieur
// quand l'adhérence ne suffit plus. Le pilote choisit sa ligne et son freinage.
export function step(t,b,control,dt) {
  if (b.done) return;
  const {steer,pedal,brake} = control;
  const k = t.turns[Math.round(b.s)];
  const prev = b.s;
  b.time += dt;
  b.shock *= Math.exp(-8*dt);
  if (!b.air) {
    const slope = (t.ground(prev-.15)-t.ground(prev+.15))/.3;
    b.v = Math.max(0,b.v+dt*(9.81*slope + (pedal?5/(1+b.v*.12):0)
      - (brake?10:0) - .012*b.v*b.v - .18 - Math.abs(k)*b.v*.65));
    const slip = Math.sign(k)*Math.max(0, Math.abs(k)*b.v*b.v-6.5);
    b.vx += dt*(steer*Math.min(b.v*2,16)-slip-4*b.vx);
  }
  b.s = Math.min(t.length,prev+b.v*dt);
  b.x += b.vx*dt;
  const edge = t.width-.32;
  if (Math.abs(b.x)>edge) {
    b.x = Math.sign(b.x)*(edge-.28);
    b.v *= .43;
    b.vx = -Math.sign(b.x)*1.6;
    b.shock = 1;
    b.hits++;
    b.time += 1;
  }
  const gate = t.gates[b.gate];
  if (gate && b.s>=gate.s) {
    if (Math.abs(b.x-gate.x)>t.width*.44) {
      b.missed++;
      b.time += 2;
    }
    b.gate++;
  }
  const floor = t.ground(b.s);
  if (!b.air) {
    b.y = floor;
    for (const [lip,h] of t.jumps) {
      if (prev<lip && b.s>=lip && b.v>4) {
        b.vy = b.v*(h/3-t.grade);
        b.y = t.ground(lip);
        b.air = dt;
        break;
      }
    }
  } else {
    b.vy -= 9.81*dt;
    b.y += b.vy*dt;
    b.air += dt;
    if (b.y<=floor) {
      b.flight = Math.max(b.flight,b.air);
      b.shock = Math.min(1,Math.abs(b.vy)*.105);
      b.y = floor;
      b.air = 0;
    }
  }
  b.done = b.s>=t.length;
}
