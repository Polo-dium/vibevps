import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeTrack, rider, step, tracks } from '../client/src/world/sarraTrack.js';

const dt=1/120;
const pedal={steer:0,pedal:true,brake:false};
for (const [i,{name}] of tracks.entries()) {
  test(name+' : départ, portes, arrivée et chrono figé',()=>{
    const t=makeTrack(i), b=rider();
    let flights=0;
    for(let n=0;n<24000 && !b.done;n++) {
      const wasAir=b.air;
      step(t,b,pedal,dt);
      if(!wasAir && b.air) flights++;
      assert.ok(Math.abs(b.x)<t.width && b.y>=t.ground(b.s)-.001);
    }
    assert.equal(b.s,t.length);
    assert.equal(b.gate,t.gates.length);
    assert.ok(b.time>30 && b.time<180);
    if(i===0) assert.ok(flights>=3 && b.flight>.5);
    else assert.equal(flights,0);
    const end={...b};
    step(t,b,pedal,dt);
    assert.deepEqual(b,end);
  });
}
test('Porte ratée une seule fois, 2 s de pénalité',()=>{
  const t=makeTrack(0),g=t.gates[0];
  for (const x of [g.x,-g.x]) {
    const b={...rider(),s:g.s-.01,x,v:8};
    for(let n=0;n<12;n++) step(t,b,pedal,dt);
    assert.equal(b.gate,1);
    assert.ok(Math.abs(b.time-(x===g.x ? .1 : 2.1))<1e-8);
  }
});
test('Freinage, braquage et contact avec le bord',()=>{
  const t=makeTrack(0), b={...rider(),v:10};
  for(let n=0;n<30;n++) step(t,b,{brake:true,steer:-1},dt);
  assert.ok(b.v<9 && b.x<0);
  b.x=-t.width;
  step(t,b,pedal,dt);
  assert.equal(b.hits,1);
  assert.ok(b.time>1 && b.v<5);
});

test('Sarra : départ et arrivée sur le sentier, remontée puis pente finale',()=>{
  const t=makeTrack(0);
  assert.equal(t.length,555);
  assert.equal(t.frame(0).p.x,-1297.6);
  assert.ok(Math.abs(t.frame(t.length).p.z+818.4)<.01);
  assert.ok(t.terrain(180)>t.terrain(110)+3);
  assert.ok(t.terrain(550)<t.terrain(480)-15);
  assert.ok(Math.abs(t.ground(t.length)+55.3)<.01);
  for (const [lip] of t.jumps) assert.ok(!t.stairs(lip));
});
