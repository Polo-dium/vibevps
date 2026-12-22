import test from 'node:test';
import assert from 'node:assert/strict';
import { createGpsProgress, activityCategory } from '../client/src/ui/phoneGps.js';
const fake = () => { const m=new Map(); return {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}; };
test('déblocage au dixième itinéraire distinct, pas avant', () => {
  const s=fake(), p=createGpsProgress(s,()=>1);
  assert.equal(p.setGlasses(true), false);
  for(let i=0;i<9;i++) assert.equal(p.record('p'+i),false);
  assert.equal(p.record('p0'),false); assert.equal(p.record(undefined),false);
  assert.equal(p.snapshot().count,9); assert.equal(p.record('p9'),true);
  assert.equal(p.record('p10'),false); assert.equal(p.setGlasses(true),true);
  assert.deepEqual(createGpsProgress(s,()=>1).snapshot(),{count:10,unlocked:true,glasses:true});
  assert.equal(p.setGlasses(false),false);
});
test('séparation des comptes et stockage indisponible', () => {
  let id=1; const p=createGpsProgress(fake(),()=>id); p.record('x');
  id=2; assert.equal(p.snapshot().count,0); id=1; assert.equal(p.snapshot().count,1);
  const bad=createGpsProgress({getItem(){throw Error()},setItem(){throw Error()}},()=>1);
  bad.record('x'); assert.equal(bad.snapshot().count,1);
});
test('activités publiques seulement', () => {
  assert.equal(activityCategory({id:'grand-prix'}),'Courses');
  assert.equal(activityCategory({id:'peche'}),'Loisirs');
  assert.equal(activityCategory({id:'cafe-1'}),'Sorties');
  assert.equal(activityCategory({id:'aeroport'}),'Mobilité');
  assert.equal(activityCategory({id:'jetpack:0,5'}),null);
  assert.equal(activityCategory({id:'secret-coco'}),null);
});
