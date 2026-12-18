import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeTextTexture } from './utils.js';
import { temoins } from '../../../shared/dahu.js';

import { terrainLibre } from './siteFondue.js';

function chalet(ctx, {x,y,z}) {
  const parts = [];
  const box = (u,h,v,w,H,d,color,solid=false,angle=0) => {
    const g = new THREE.BoxGeometry(w,H,d);
    g.rotateZ(angle); g.translate(u,h,v);
    const colors = new Float32Array(g.attributes.position.count*3);
    const c = new THREE.Color(color);
    for (let i=0;i<colors.length;i+=3) c.toArray(colors,i);
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));
    parts.push(g);
    if (solid) ctx.colliders.push({ minX:x+u-w/2,maxX:x+u+w/2,minZ:z+v-d/2,maxZ:z+v+d/2,minY:y-.6,maxY:y+h+H/2 });
  };
  const bois=0x875035, pin=0xc28b5b, rouge=0x992d21;
  box(0,-.4,0,8,.8,7,pin);
  box(0,1.6,-3.4,8,3.2,.2,bois,true);
  box(0,2.85,3.4,8,.7,.2,bois);
  box(0,3.2,0,8,.18,7,bois);
  box(0,.52,-1.35,4,1.04,.65,bois,true);
  box(0,1.08,-1.35,4.2,.1,.8,pin);
  for (const s of [-1,1]) {
    box(3.9*s,1.6,0,.2,3.2,7,bois,true);
    box(2.6*s,1.25,3.4,2.8,2.5,.2,bois,true);
    box(2.6*s,1.65,3.52,1.7,1,.05,0xffd692);
    box(2.6*s,1.65,3.56,.09,1,.06,bois);
    box(2.15*s,3.7,0,4.65,.3,7.9,0x453533,false,-s*.25);
    box(2.15*s,3.88,0,4.65,.11,7.9,0xeaf0ff,false,-s*.25);
    box(2.5*s,.42,1.1,1.2,.84,1.45,pin,true);
    box(2.5*s,.86,1.1,1.4,.07,1.6,rouge);
    for (const v of [0,2.2]) box(2.5*s,.25,v,1.4,.5,.4,bois,true);
    box(2.5*s,1.04,1.1,.48,.28,.48,0x3f3538);
    box(2.5*s,1.19,1.1,.42,.04,.42,0xffd85e);
  }
  // Pignons en madriers et petites suspensions au-dessus des deux tables.
  for (const s of [-1,1]) {
    for (let j=0; j<8; j++) box(0,3.28+j*.12,s*3.4,7.8-j*.94,.13,.2,bois);
    box(s*2.5,2.88,1.1,.04,.58,.04,bois);
    box(s*2.5,2.55,1.1,.54,.22,.54,0xffcf77);
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts),new THREE.MeshLambertMaterial({vertexColors:true,emissive:0x30160a}));
  parts.forEach(g=>g.dispose());
  mesh.position.set(x,y,z);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4,.68),new THREE.MeshBasicMaterial({
    map:makeTextTexture('LE DAHU BOITEUX',{ color:'#ffd77a' }), transparent:true,
  }));
  sign.position.set(0,2.84,3.54);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(1.45,.42),new THREE.MeshBasicMaterial({
    map:makeTextTexture('TABLE 7',{ color:'#ffedbf' }), transparent:true,
  }));
  table.position.set(-2.45,1.98,-3.28);
  mesh.add(sign,table);
  ctx.scene.add(mesh);
  const H = ctx.terrainHeight;
  ctx.terrainHeight = (a,b) => Math.abs(a-x)<4 && Math.abs(b-z)<3.5 ? y : H(a,b);
}

export function village(ctx) {
  const site = terrainLibre(ctx);
  if (site) chalet(ctx,site);
  const base = ctx.villeSpawn;
  const gare = ctx.pois.find(p=>p.id==='gare-chamonix') ?? base;
  const garage = ctx.pois.find(p=>p.id==='motoneiges') ?? base;
  const positions = { fondue:site ? {x:site.x,z:site.z-2.25} : base, pisteur:gare, photographe:base, mecano:garage };
  return Object.entries(temoins).map(([id,t],i) => ({
    id, anchor:positions[id], fixe:id==='fondue' && site, title:t.nom, short:t.nom.split(',')[0],
    emoji:['🎿','📷','🔧','🫕'][i],
    look:{ shirt:[0xbd382b,0x32756d,0x44495c,0x812d45][i], pants:0x282736, skin:0xe9b58e, hair:0x553323, fem:i%2===1, style:i%2?'long':'short' },
    lines:[[
      'Si tu vois un dahu, compte ses pattes. Si tu en trouves huit, enlève les jumelles.',
      'Le plus difficile avec les marmottes, c’est de savoir laquelle a pris la photo.',
      'Ma Ginette démarre au quart de tour. Le problème, c’est de savoir lequel.',
      'Dédé a gardé le ticket. Moi, j’ai gardé la casserole.',
    ][i]],
  }));
}
