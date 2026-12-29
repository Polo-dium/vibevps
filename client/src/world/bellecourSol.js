// LE SOL DE BELLECOUR, VÉCU (29/12/2026, demande de Polo) : la gorrhe rousse du Beaujolais n'était qu'un aplat dès qu'on levait les yeux.
// Tout est dans le shader (aucun triangle, aucune texture, aucun dessin de plus), en mètres dans le repère de la place :
//   · passages usés, plus clairs et plus lisses, là où les gens coupent la place ; anneau piétiné autour de Louis XIV ;
//   · traces jumelles des camions de montage, sable fin lavé par les orages en langues, creux plus sombres et humides ;
//   · cailloux clairs et sombres de près, feuilles de platane sèches (automne, hiver), poussées par le vent contre les bordures ;
//   · FLAQUES : les creux se remplissent sous l'averse partagée (roadWet, render/road.js), le ciel s'y reflète, ronds de pluie.
// Tracé des passages : INVENTÉ d'après les coins et les bouches de métro, pas relevé.

import { PLAN, REPERE } from '../../../shared/bellecour.js';
import { PLUIE_U } from '../render/road.js';
import { currentSeason } from './seasons.js';

const E = PLAN.esplanade, L14 = [-4, 12]; // (Louis XIV, city.js)
// passages : [u0, v0, u1, v1, demi-largeur]
const PASSAGES = [[E.u0, 20, L14[0], L14[1], 2.6], [L14[0], L14[1], E.u1, -44, 2.8], [E.u0 + 30, E.v0, 5, E.v1, 2.2], [E.u1, 18, -30, E.v0, 2.4], [E.u0, -38, 40, E.v1, 1.8]];
const ROUES = [[E.u1, 4, 70, -8, 0], [70, -8, 30, -26, 0], [E.u0, -10, -60, -24, 0], [-60, -24, 8, -36, 0]];
const f = (v) => Number(v).toFixed(2), v4 = ([a, b, c, d]) => `vec4(${f(a)}, ${f(b)}, ${f(c)}, ${f(d)})`;

export function solVecu(mat, { gorrhe = false } = {}) {
  if (/[?&]solsimple/.test(location.search)) return mat; // (banc : coût et image d'avant)
  const S = currentSeason(), feuilles = S === 'hiver' ? 0.30 : S === 'automne' ? 0.75 : 0;
  const avant = mat.userData.shaderPatch, c = Math.cos(REPERE.yaw), s = Math.sin(REPERE.yaw);
  const patch = (sh) => {
    avant?.(sh); Object.assign(sh.uniforms, PLUIE_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSolM;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSolM = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSolM; uniform float roadWet, roadTime, roadRain;
      float sFlaque = 0.0, sMouille = 0.0; vec2 sPente = vec2(0.0);
      float sH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float sN(vec2 p) { vec2 i = floor(p), q = fract(p); q = q * q * (3.0 - 2.0 * q);
        return mix(mix(sH(i), sH(i + vec2(1, 0)), q.x), mix(sH(i + vec2(0, 1)), sH(i + vec2(1, 1)), q.x), q.y); }
      vec2 sSeg(vec2 p, vec4 s) { vec2 d = s.zw - s.xy, e = p - s.xy; float t = clamp(dot(e, d) / dot(d, d), 0.0, 1.0); vec2 r = e - d * t; return vec2(length(r), dot(r, normalize(vec2(-d.y, d.x)))); }`)
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
      {
        vec2 q = vSolM.xz - vec2(${f(REPERE.cx)}, ${f(REPERE.cz)}), P = vec2(${f(REPERE.cx)}, ${f(REPERE.cz)}) + vec2(q.x * ${c.toFixed(5)} - q.y * ${s.toFixed(5)}, q.x * ${s.toFixed(5)} + q.y * ${c.toFixed(5)}); // repère de la place
        float px = max(length(dFdx(P)), length(dFdy(P)));
        float gros = sN(P * 0.043 + 3.0), moyen = sN(P * 0.19 + 11.0), fin = mix(0.5, sN(P * 1.35), 1.0 - smoothstep(0.35, 1.2, px));
        float creux = gros * 0.55 + moyen * 0.33 + fin * 0.12; // 0 bosse … 1 creux
        ${gorrhe ? `
        float use = 0.0; vec2 W = P + (vec2(sN(P * 0.08), sN(P * 0.08 + 40.0)) - 0.5) * 7.0;
        ${PASSAGES.map((p) => `{ float d = sSeg(W, ${v4(p)}).x; use = max(use, 1.0 - smoothstep(${f(p[4] * 0.35)}, ${f(p[4] * 2.1)}, d)); }`).join('\n        ')}
        { float d = length(P - vec2(${f(L14[0])}, ${f(L14[1])})); use = max(use, (1.0 - smoothstep(9.0, 17.0, d + (moyen - 0.5) * 5.0)) * 0.9); }
        use *= 0.55 + 0.45 * moyen;
        float roue = 0.0; ${ROUES.map((p) => `{ vec2 d = sSeg(P + (vec2(sN(P * 0.05 + 9.0)) - 0.5) * 3.0, ${v4(p)}); float t = abs(abs(d.y) - 0.92); roue = max(roue, (1.0 - smoothstep(0.10, 0.20, t)) * step(d.x, 1.4)); }`).join(' ')}
        roue *= (1.0 - smoothstep(0.12, 0.5, px)) * smoothstep(0.35, 0.6, moyen);
        // sable fin lavé : langues claires, étirées vers le caniveau du sud
        float lave = smoothstep(0.56, 0.80, sN(vec2(P.x * 0.22 + sN(P * 0.11) * 2.2, P.y * 0.055 + 7.0))) * (0.6 + 0.4 * fin);
        vec3 ton = mix(vec3(0.76, 0.69, 0.63), vec3(1.10, 1.08, 1.06), smoothstep(0.22, 0.74, 1.0 - creux));
        ton = mix(ton, vec3(1.20, 1.25, 1.30), use * 0.85); ton = mix(ton, vec3(1.19, 1.30, 1.44), lave * 0.75);
        ton *= 1.0 - roue * 0.26; creux = mix(creux, creux + 0.16, roue); creux -= use * 0.10;` : `
        vec3 ton = mix(vec3(0.76, 0.74, 0.70), vec3(1.09, 1.08, 1.06), smoothstep(0.22, 0.74, 1.0 - creux));`}
        // cailloux de près
        { float k = 1.0 - smoothstep(0.006, 0.028, px); if (k > 0.01) { vec2 g = P * 15.0, i = floor(g); float h = sH(i); vec2 d = fract(g) - 0.5 - (vec2(sH(i + 3.1), sH(i + 7.7)) - 0.5) * 0.5; float r = 0.09 + 0.20 * fract(h * 37.0); float cail = (1.0 - smoothstep(r * 0.72, r, length(d))) * step(0.80, h) * k; ton *= mix(1.0, fract(h * 91.0) < 0.6 ? 1.32 : 0.72, cail); sPente += d / r * cail * 0.45; } }
        diffuseColor.rgb *= ton;
        ${feuilles ? `{ // feuilles sèches de platane : une par case de 34 cm au plus, amassées contre les bordures et sous les arbres
          float k = 1.0 - smoothstep(0.035, 0.11, px); if (k > 0.01) {
            vec2 b = min(abs(P - vec2(${f(E.u0)}, ${f(E.v0)})), abs(P - vec2(${f(E.u1)}, ${f(E.v1)}))); float bord = exp(-min(b.x, b.y) * 0.55);
            float dens = (${gorrhe ? '0.012 + bord * 0.42' : '0.07 + bord * 0.30'}) * (0.25 + 1.5 * smoothstep(0.45, 0.75, moyen)) * ${f(feuilles / 0.5)};
            vec2 g = P / 0.34, i = floor(g); float h = sH(i + 17.0); if (h < dens) {
              float a = h * 977.0; vec2 d = (fract(g) - 0.5 - (vec2(sH(i + 5.0), sH(i + 9.0)) - 0.5) * 0.42) * mat2(cos(a), -sin(a), sin(a), cos(a)); float th = atan(d.y, d.x), r = length(d);
              float R = 0.235 * (0.62 + 0.38 * abs(cos(th * 2.5))) * (0.75 + 0.5 * sH(i + 2.0)); float feu = (1.0 - smoothstep(R * 0.90, R, r)) * k;
              vec3 cf = mix(vec3(0.20, 0.105, 0.045), vec3(0.42, 0.27, 0.10), fract(h * 531.0)) * (0.72 + 0.5 * smoothstep(0.012, 0.03, abs(d.y)) * smoothstep(0.0, R, r));
              diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.35 * (1.0 - smoothstep(R, R * 1.25, length(d - 0.03))) * k), cf, feu); creux -= feu * 0.3; } } }` : ''}
        // PLUIE : la gorrhe fonce, les creux se remplissent
        sMouille = roadWet * smoothstep(0.0, 0.35, creux + roadWet * 0.5);
        sFlaque = smoothstep(0.0, 0.035, creux - mix(1.05, ${gorrhe ? '0.565' : '0.62'}, roadWet)) * step(0.02, roadWet);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.60, 0.55, 0.52), sMouille);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.50, 0.46), sFlaque);
      }`)
      .replace('#include <lights_fragment_begin>', `
      normal = normalize(normal + (viewMatrix * vec4(sPente.x, 0.0, sPente.y, 0.0)).xyz);
      if (sFlaque > 0.0) { // l'eau est plate, sauf sous les gouttes
        vec2 rp = vSolM.xz * 2.2, ci = floor(rp), cf = fract(rp) - 0.5; float h = sH(ci), ph = fract(roadTime * (0.8 + 0.6 * h) + h * 7.0); vec2 dv = cf - (vec2(sH(ci + 1.3), sH(ci + 2.7)) * 0.36 - 0.18); float d = length(dv);
        float rond = smoothstep(0.045, 0.0, abs(d - ph * 0.4)) * (1.0 - ph) * step(h, 0.15 + 0.8 * roadRain) * step(0.02, roadRain);
        normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, sFlaque) + (viewMatrix * vec4(dv.x, 0.0, dv.y, 0.0)).xyz / max(d, 1e-3) * rond * sFlaque * 0.35);
      }
      #include <lights_fragment_begin>`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.5, sMouille * 0.7); roughnessFactor = mix(roughnessFactor, 0.35, sFlaque);')
      // reflet du ciel, analytique (même image à tous les paliers) : brume à l'horizon, plus sombre et bleu vers le haut ; très rasant = les façades d'en face
      .replace('#include <opaque_fragment>', `
      #ifdef USE_FOG
      if (sFlaque > 0.0) { vec3 brume = fogColor;
        #ifdef TONE_MAPPING
        brume = pow(brume, vec3(2.2)) * 1.1; // (hors rendu ciné, la brume est mêlée APRÈS le ton : sa couleur est déjà celle de l'écran)
        #endif
        vec3 rv = (vec4(reflect(-normalize(vViewPosition), normal), 0.0) * viewMatrix).xyz; float fr = 0.03 + 0.97 * pow(1.0 - clamp(rv.y, 0.0, 1.0), 5.0);
        vec3 ciel = mix(brume * vec3(0.84, 0.88, 0.92), brume * vec3(0.42, 0.58, 0.82), smoothstep(0.05, 0.75, rv.y)); ciel = mix(brume * vec3(0.30, 0.27, 0.25), ciel, smoothstep(0.075, 0.165, rv.y + (sN(vec2(atan(rv.z, rv.x) * 9.0, 2.0)) - 0.5) * 0.05));
        outgoingLight = mix(outgoingLight, ciel, sFlaque * clamp(fr * 1.5 + 0.08, 0.0, 0.92)); }
      #endif
      #include <opaque_fragment>`);
  };
  mat.userData.shaderPatch = patch; mat.userData.shaderPatchKey = `bellecour-sol-${gorrhe ? 'g' : 'p'}-${S}`;
  mat.onBeforeCompile = patch; mat.customProgramCacheKey = () => mat.userData.shaderPatchKey;
  return mat;
}
