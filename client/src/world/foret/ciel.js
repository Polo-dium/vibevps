// LE CIEL DU VAL : un trou noir cerné de lumière, des planètes qui s'étirent en tombant dedans, une géante à
// anneaux (prototype V12, PR #163). Un seul shader, peint en dernier : il n'est calculé que là où on le voit.
import * as THREE from 'three';

export const BRUIT = `
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
vec2 h2(vec2 p){vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.xx+a.yz)*a.zy)*2.-1.;}
vec3 nd(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);vec2 ga=h2(i),gb=h2(i+vec2(1,0)),gc=h2(i+vec2(0,1)),gd=h2(i+1.);
 float va=dot(ga,f),vb=dot(gb,f-vec2(1,0)),vc=dot(gc,f-vec2(0,1)),vd=dot(gd,f-1.),k=va-vb-vc+vd;
 return vec3(va+u.x*(vb-va)+u.y*(vc-va)+u.x*u.y*k,ga+u.x*(gb-ga)+u.y*(gc-ga)+u.x*u.y*(ga-gb-gc+gd)+du*(u.yx*k+vec2(vb,vc)-va));}
float fb(vec2 p){return .54*n(p)+.26*n(p*2.15)+.13*n(p*4.2)+.07*n(p*8.6);}
`;
/** une surface peinte par son shader : `v` = position monde, `st` = uv, `t` = secondes, `oeil` = la caméra */
export function surface(geo, fragment, U, { vertex = '', uniforms = {}, declare = '', ...opts } = {}) {
  return new THREE.Mesh(geo, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { t: U.t, oeil: U.oeil, brume: U.brume, ...uniforms }, ...opts,
    vertexShader: `uniform float t; varying vec3 v; varying vec2 st; void main(){ st=uv; v=(modelMatrix*vec4(position,1.)).xyz; ${vertex} gl_Position=projectionMatrix*viewMatrix*vec4(v,1.); }`,
    fragmentShader: `varying vec3 v; varying vec2 st; uniform float t; uniform vec3 oeil; uniform vec4 brume; ${declare}\n${BRUIT}\nvoid main(){ ${fragment}\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  }));
}

const CIEL = `
 vec3 d0=normalize(v-oeil), d=tourne*d0; // (tourne : à la sortie de la grotte, le trou noir est en face)
 vec3 c=vec3(.00012,.00023,.00054);
 vec3 grid=d*161.;
 vec3 cell=floor(grid);
 float seed=hash(cell.xy+cell.z*vec2(23.3,18.7));
 vec3 dist=fract(grid)-.5;
 float point=dot(dist,dist);
 c+=mix(vec3(.54,.74,1.),vec3(1.,.82,.57),fract(seed*713.))*smoothstep(.963,1.,seed)*exp(-point*24.)*2.;
 c+=vec3(.032,.061,.084)*exp(-abs(d.y)*29.);
 vec3 axis=normalize(vec3(0.,.91,-1.));
 float front=dot(axis,d);
 c*=.64;
 if(front>.15){
 vec2 q=vec2(d.x,dot(d,cross(vec3(1,0,0),axis)))/front;
 q=mat2(.99,.14,-.14,.99)*q;
 float R=length(q);
 float A=atan(q.y,q.x+.00001);
 float edge=abs(R-.465);
 float fil=fb(vec2(115.*R,3.*sin(A-t*.055)+8.*R));
 vec3 amber=mix(vec3(1.,.34,.12),vec3(1.,.79,.52),fil);
 c=mix(vec3(.001,.002,.006),c,smoothstep(.462,.54,R));
 c+=amber*(.14*exp(-edge*16.)+1.6*exp(-edge*210.)+fil*exp(-abs(R-.505)*32.))*(.95-.4*cos(A));
 c=mix(vec3(0.),c,smoothstep(.372,.463,R)); float band=q.y+.08+.06*exp(-4.*q.x*q.x);
 float streak=fb(vec2(q.x*4.+t*.12,band*85.+.3*sin(q.x*10.)));
 float energy=(.34+streak*streak*2.)*(1.-smoothstep(.38,1.9,abs(q.x)));
 c+=energy*amber*(1.9*exp(-abs(band)*52.)+.071*exp(-abs(band)*25.));
 for(int j=0;j<3;j++){
 float phase=fract(.034*t+float(j)*.34);
 float h=1.25-.77*phase;
 float hand=j==1?-1.:1.;
 float side=j==2?-1.:1.;
 vec2 delta=vec2(q.x*hand-h, q.y-side*(.09+.44*(h-.48))-.04*float(j));
 delta.y-=side*delta.x*(.44+.25*delta.x);
 float pull=smoothstep(.22,1.,phase);
 float size=.035-.016*pull;
 vec2 body=delta/vec2(size*(1.+3.*pull),size);
 float rr=dot(body,body);
 float fade=smoothstep(.0,.13,phase)*(1.-smoothstep(.91,1.,phase));
 vec3 dust=mix(vec3(.25,.55,.88),vec3(1.,.43,.13),pull);
 if(rr<1.){
 float face=max(0.,dot(vec3(body,sqrt(1.-rr)),normalize(vec3(-1.,-.3,.38))));
 c=mix(c,dust*(.032+face*(.45+.7*n(body*6.))),fade);
 }
 c+=dust*fade*exp(-abs(delta.y)*180.-abs(delta.x)*9.)*smoothstep(.01,.08,delta.x);

 }
 }
  vec3 centre=normalize(vec3(.28,.55,-1.));
 vec3 u=normalize(cross(centre,vec3(0,1,0)));
 vec2 p=vec2(dot(d,u),dot(d,cross(u,centre)));
 p=mat2(.93,-.365,.365,.93)*p;
 float r=length(p)/.079;
 float b=length(p*vec2(1.,5.))/.079;
 if(dot(d,centre)>.8){
 c+=vec3(.36,.29,.2)*exp(-abs(r-1.)*7.);
 if(r<1.){
 float z=sqrt(1.-r*r);
 float y=p.y*94.+z*1.25+.32*fb(p*34.);
 float f=fb(vec2(p.x*7.,y*3.));
 vec3 bande=mix(vec3(.34,.21,.17),vec3(1.,.88,.69),smoothstep(.18,.73,f));
 bande=mix(bande,vec3(.38,.54,.67),smoothstep(.44,.8,fb(vec2(p.x*2.,y))));
 c=.086+(.18+.83*max(0.,dot(vec3(p/.079,z),normalize(vec3(-.72,.6,.35)))))*bande+vec3(.34,.57,.73)*pow(1.-z,3.);
 }
 if((r>1.||p.y<0.)&&b>1.24&&b<2.03){
 float dens=(.45+.4*n(vec2(122.*b,0.)))*smoothstep(1.24,1.47,b)*(1.-smoothstep(1.9,2.03,b));
 c=mix(c,vec3(.98,.83,.68),dens*smoothstep(.008,.025,abs(b-1.79)));
 }
 }
 float lune=length(d-normalize(vec3(-.64,.52,-1.)));
 c+=vec3(.9,.8,.7)*(1.-smoothstep(.024,.026,lune))*smoothstep(-.50,-.475,d.x);
 c=mix(c,brume.rgb,smoothstep(.34,.05,d0.y)); // l'horizon se noie dans la brume du val
 gl_FragColor=vec4(c,1.);
`;
export function creerCiel(U) {
  const m = surface(new THREE.SphereGeometry(460, 48, 32), CIEL, U, { depthWrite: false, uniforms: { tourne: { value: new THREE.Matrix3() } }, declare: 'uniform mat3 tourne;' });
  /** le ciel tourné de `a` (rad) vers l'ouest et relevé de `h` : personne ne le voit bouger, on est sous terre */
  m.userData.tourner = (a, h = 0) => m.material.uniforms.tourne.value.setFromMatrix4(new THREE.Matrix4().makeRotationX(h).multiply(new THREE.Matrix4().makeRotationY(a)));
  m.name = 'ciel-foret'; m.renderOrder = 1000; m.frustumCulled = false; m.userData.noCull = m.userData.noTile = true;
  return m;
}
