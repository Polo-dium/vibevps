// Suite de cuire.py : GLB compressés (meshopt + WebP) de l'hypersportive.
// npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer sharp
// node tools/voitures/assembler.mjs <dossier de cuire.py> <dossier de sortie> [--habitacle | --rafale (dossier de tools/avions/cuire.py) | --tigre (tools/avions/tigre.py) | --cockpit (tools/avions/cockpit.py) | --gt (tools/voitures/gt.py)]
import {Document,NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {textureCompress,meshopt} from '@gltf-transform/functions';import {MeshoptEncoder} from 'meshoptimizer';import sharp from 'sharp';import fs from 'fs';
const [E,S]=process.argv.slice(2);await MeshoptEncoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
const rd=(n,k,T)=>{const b=fs.readFileSync(`${E}/${n}.${k}`);return new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};
const fait=async(sortie,noms,tc,tm)=>{const d=new Document(),buf=d.createBuffer(),sc=d.createScene();
 for(const [n,nd] of noms){const p=d.createPrimitive(),nu=!fs.existsSync(`${E}/${n}_c.png`); // nu : pièce sans texture (vitres, garniture)
  for(const [s,k,t] of [['POSITION','P','VEC3'],['NORMAL','N','VEC3'],...(nu?[]:[['TANGENT','T','VEC4'],['TEXCOORD_0','U','VEC2']])])p.setAttribute(s,d.createAccessor().setType(t).setArray(rd(n,k,Float32Array)).setBuffer(buf));
  p.setIndices(d.createAccessor().setType('SCALAR').setArray(rd(n,'I',Uint32Array)).setBuffer(buf));
  const tx=k=>d.createTexture(n+k).setMimeType('image/png').setImage(fs.readFileSync(`${E}/${n}${k}.png`));
  p.setMaterial(nu?d.createMaterial(nd):d.createMaterial(nd).setBaseColorTexture(tx('_c')).setMetallicRoughnessTexture(tx('_m')).setNormalTexture(tx('_n')).setMetallicFactor(1).setRoughnessFactor(1));
  sc.addChild(d.createNode(nd).setMesh(d.createMesh(nd).addPrimitive(p)))}
 await d.transform(textureCompress({encoder:sharp,targetFormat:'webp',slots:/baseColor/,resize:[tc,tc],quality:88}),textureCompress({encoder:sharp,targetFormat:'webp',slots:/normal/,resize:[tm,tm],quality:88}),textureCompress({encoder:sharp,targetFormat:'webp',slots:/metallic/,resize:[tm/2,tm/2],quality:80}),meshopt({encoder:MeshoptEncoder,level:'medium'}));
 await io.write(sortie,d);console.log(sortie,(fs.statSync(sortie).size/1e6).toFixed(2),'Mo')};
if(process.argv.includes('--habitacle')){await fait(S+'/hyper-cabine.glb',[['planche','planche'],['volant','volant'],['porte','porte'],['retro','retro']],2048,1024);process.exit()}
if(process.argv.includes('--rafale')){await fait(S+'/rafale.glb',[['cellule','cellule'],['trainAv','trainAv'],['trainG','trainG']],2048,1024);await fait(S+'/rafale-loin.glb',[['loin','cellule']],1024,512);process.exit()}
if(process.argv.includes('--tigre')){await fait(S+'/tigre.glb',['cellule','rotor','queue','canon'].map(n=>[n,n]),2048,1024);await fait(S+'/tigre-loin.glb',[['loin','cellule']],1024,512);process.exit()}
if(process.argv.includes('--police')){await fait(S+'/police.glb',['fermee','fermee_dedans','rotor','queue'].map(n=>[n,n]),2048,1024);await fait(S+'/police-ouverte.glb',['ouverte','ouverte_dedans'].map(n=>[n,n]),2048,1024);await fait(S+'/police-loin.glb',[['loin','fermee']],1024,512);await fait(S+'/police-cockpit.glb',['poste','cadre','manche'].map(n=>[n,n]),2048,1024);process.exit()}
if(process.argv.includes('--leclerc')){await fait(S+'/leclerc.glb',['caisse','tourelle','canon','galet','maillon'].map(n=>[n,n]),2048,1024);await fait(S+'/leclerc-loin.glb',[['loin-caisse','caisse'],['loin-tourelle','tourelle']],1024,512);process.exit()}
if(process.argv.includes('--cockpit-tigre')){await fait(S+'/tigre-cockpit.glb',['cuve','manche','pas','siege'].map(n=>[n,n]),2048,1024);process.exit()}
if(process.argv.includes('--cockpit')){await fait(S+'/rafale-cockpit.glb',['cuve','manche','manette','siege'].map(n=>[n,n]),2048,1024);process.exit()}
if(process.argv.includes('--ak')){await fait(S+'/ak.glb',['corps','levier','chargeur'].map(n=>[n,n]),2048,1024);await fait(S+'/ak-loin.glb',[['loin','corps'],['chargeur_loin','chargeur']],512,256);await fait(S+'/balle.glb',[['douille','douille'],['ogive','ogive']],256,256);process.exit()}
if(process.argv.includes('--f1')){for(const n of ['azur','rouge'])if(fs.existsSync(`${E}/${n}.P`)){await fait(`${S}/f1-2-${n}.glb`,[[n,'caisse']],2048,1024);await fait(`${S}/f1-2-${n}-loin.glb`,[[n+'_loin','caisse']],1024,512)}
 await fait(S+'/f1-3-pieces.glb',['roueAv','roueAr','baquet','volant'].map(n=>[n,n]),1024,512);process.exit()}
if(process.argv.includes('--epee')){await fait(S+'/epee.glb',[['epee','corps']],1024,512);await fait(S+'/epee-loin.glb',[['epee_loin','corps']],256,256);process.exit()}
if(process.argv.includes('--louisxiv')){await fait(S+'/louisxiv.glb',[['louis','bronze']],2048,1024);await fait(S+'/louisxiv-loin.glb',[['louis_loin','bronze']],512,256);process.exit()}
if(process.argv.includes('--gt')){await fait(S+'/gt.glb',['caisse','vitres','roue','garniture'].map(n=>[n,n]),2048,1024);await fait(S+'/gt-loin.glb',[['caisse_loin','caisse']],1024,512);process.exit()}
await fait(S+'/hypersportive.glb',[['caisse','caisse'],['roueAv','roueAv'],['roueAr','roueAr']],2048,1024);
await fait(S+'/hypersportive-loin.glb',[['caisse_loin','caisse']],1024,512);
