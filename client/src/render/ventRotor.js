// VENT DU ROTOR (30/12/2026, demande de Polo : l'hélicoptère « pousse l'herbe et la végétation sur les côtés quand il
// s'approche »). Deux hélicoptères au plus, en uniformes PARTAGÉS par référence : l'herbe, les prés, les buissons et les
// houppiers proches lisent la même poussée dans leur vertex shader. Posé chaque image par world/souffleRotor.js.
import { Vector4 } from 'three';
export const ROTOR = { uRotor: { value: [new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0)] }, uRotorT: { value: 0 } }; // x, sol, z, force 0..1
// rotorPousse(p monde) → xz : poussée vers l'extérieur (0 à ~1), y : part couchée
export const ROTOR_PARS = `
uniform vec4 uRotor[2]; uniform float uRotorT;
vec3 rotorPousse(vec3 p) {
  vec3 s = vec3(0.0);
  for (int i = 0; i < 2; i++) { vec4 R = uRotor[i]; if (R.w > 0.0) {
    vec2 d = p.xz - R.xz; float r = length(d);
    float k = R.w * smoothstep(0.3, 5.0, r) * (1.0 - smoothstep(11.0, 27.0, r)) * (1.0 - smoothstep(8.0, 22.0, abs(p.y - R.y)));
    k *= 0.72 + 0.28 * sin(uRotorT * 15.0 - r * 1.5 + p.x * 0.6) + 0.16 * sin(uRotorT * 31.0 + p.x * 2.1 + p.z * 1.7);
    s += vec3(d.x, 0.0, d.y) / max(r, 0.3) * k; s.y += k;
  } }
  return s;
}`;
/** à coller après `begin_vertex` : `amp` = mètres au bout, `haut` = expression GLSL 0 (pied) à 1 (bout) dans le repère du modèle */
export const ROTOR_PLIE = (amp, haut) => `
#ifdef USE_INSTANCING
if (uRotor[0].w > 0.0) {
  vec3 rP = rotorPousse(instanceMatrix[3].xyz + modelMatrix[3].xyz); float rH = ${haut};
  vec3 rD = vec3(rP.x, -0.45 * rP.y, rP.z) * ${amp.toFixed(2)} * rH;
  transformed += vec3(dot(instanceMatrix[0].xyz, rD) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, rD) / dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, rD) / dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz));
}
#endif`;
/** force du souffle au sol : `h` = hauteur des roues, `regime` 0..1 */
export const forceSouffle = (h, regime) => Math.max(0, Math.min(1, (regime - 0.35) / 0.55)) * Math.max(0, 1 - Math.max(0, h - 4) / 26);
