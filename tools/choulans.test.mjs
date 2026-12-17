import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chouBlanc, gatesFor, timerFor, crossing } from '../client/src/world/choulans.js';

const gates=gatesFor(chouBlanc,()=>4);
const car={};
function offset(g,d,time=0) {
  return {x:g.x+d*g.dx, y:g.y, z:g.z+d*g.dz, time};
}
function pass(timer,vehicle,i,time) {
  timer.tick(vehicle,offset(gates[i],-1),time-50);
  return timer.tick(vehicle,offset(gates[i],1),time+50);
}

test('Pont Kitchener → Trion, même chrono à 30 et 120 Hz',()=>{
  const length=gates.at(-1).distance;
  assert.ok(length>1750 && length<1780);
  for(const hz of [30,120]) {
    const timer=timerFor(gates);
    let last=offset(gates[0],-5), time=0;
    const events=[];
    for(const g of [...gates,offset(gates.at(-1),5)]) {
      const dx=g.x-last.x, dz=g.z-last.z;
      const duration=Math.hypot(dx,dz)*50;
      const count=Math.ceil(duration*hz/1000);
      for(let i=1;i<=count;i++) {
        const f=i/count;
        const event=timer.tick(car,{x:last.x+dx*f,z:last.z+dz*f,y:4},time+duration*f);
        if(event) events.push(event);
      }
      time+=duration;
      last=g;
    }
    assert.equal(events[0],'start');
    assert.equal(events.at(-1),'finish');
    assert.equal(events.length,gates.length);
    assert.equal(timer.split(),Math.round(length*50));
    assert.equal(timer.next,0);
  }
});
test('Sens de montée, hauteur, bord de chaussée et interpolation',()=>{
  const g=gates[0], a=offset(g,-5,1000), b=offset(g,15,2000);
  assert.ok(Math.abs(crossing(g,a,b)-1250)<1e-8);
  assert.equal(crossing(g,b,a),null);
  for (const shift of [p=>({...p,y:-10}),p=>({...p,z:p.z+20})])
    assert.equal(crossing(g,shift(a),shift(b)),null);
});
test('Pas de départ à pied, en avion ni à vélo',()=>{
  for (const v of [null,{plane:true},{bike:true},{remoteControl:true}])
    assert.equal(pass(timerFor(gates),v,0,500),null);
});
test('Changement de véhicule, abandon, téléportation et délai',()=>{
  for (const [v,p,t] of [[{},gates[0],600],[null,gates[0],600],[car,gates[4],600],[car,gates[0],32000]]) {
    const timer=timerFor(gates);
    assert.equal(pass(timer,car,0,500),'start');
    assert.equal(timer.tick(v,p,t),'abort');
    assert.equal(timer.next,0);
  }
});
