import * as THREE from 'three';

// DIFFUSION ATMOSPHÉRIQUE DANS LA BRUME (tous paliers, coût quasi nul) :
// la brume n'est plus un aplat gris uniforme — elle s'illumine en direction
// du soleil, exactement comme le voile chaud du dôme de ciel (sky.js). Les
// façades lointaines se fondent donc dans un horizon qui rougeoie côté
// soleil au lieu de découper une silhouette grise sur un ciel orangé, et le
// contre-jour gagne ce halo doré « moteur de jeu ».
//
// Branché une fois pour toutes sur les morceaux de shader de la brume de
// three.js : toutes les variantes de matériaux en profitent sans retouche.
// Les deux uniformes sont des objets simples PARTAGÉS par référence entre
// tous les programmes (cloneUniforms ne copie que les Vector/Color de
// three.js) : une seule mise à jour par image, aucune recompilation.
const sunState = { x: 0, y: 1, z: 0, w: 0 }; // direction monde + intensité
const sunColor = { r: 1, g: 0.88, b: 0.69 };

// NEIGE AU SOL (07/12/2026) : x = couverture 0..1, y = lumière du jour
export const snowState = { x: 0, y: 1 };
// FORME DE LA BRUME (11/12/2026, demande de Polo : « la brume est un peu
// trop importante pour la ville ») : x ∈ [0;1] fait passer la loi de
// FogExp2 de exp(−(d·ρ)²) à exp(−(d·ρ)³). À la portée de vue (d·ρ ≈ 1,5)
// la coupure reste noyée (97 %), mais à mi-portée la brume tombe de 47 % à
// 34 % et presque plus rien dans la rue : la ville se lit, le lointain
// garde son voile. L'arène garde la loi d'origine (x = 0 : nuit néon
// réglée dessus, liseré des avatars compensé avec la même loi).
const fogShapeState = { x: 1, y: 0 };
// COUPURE DE LA VILLE LOINTAINE (13/12/2026) : au-delà du plan proche de la
// photo à 360° (world/farCity.js, paliers Moyen / Bas), la géométrie réelle
// s'efface et laisse voir la photo. Sans ça, les tuiles de sol et de rues
// (520 m, masquées bien après les immeubles) recouvraient la photo : depuis
// Fourvière, la Presqu'île n'était qu'une plaine brumeuse sans immeubles.
// xyz = point de prise, w = plan proche (0 = pas de coupure). La photo est
// une CubeCamera : la profondeur d'un point est sa plus grande composante
// (axe de la face), d'où le max(|dx|, |dz|) — les faces ±Y sont vides.
// Seuls les matériaux marqués FAR_CUT (maillages de ville découpés en
// tuiles, render/tiles.js) ont ce discard : ailleurs il priverait les GPU
// mobiles du rejet précoce des pixels cachés.
const farCutState = { x: 0, y: 0, z: 0, w: 0 };
// position de la caméra, passée à part : three.js ne met PAS à jour
// `cameraPosition` pour les matériaux Lambert sans envMap (WebGLRenderer
// .setProgram) — la coupure y calculait une distance fausse
const farCutCam = { x: 0, y: 0, z: 0 };
// position de l'œil pour la BRUME EN HAUTEUR (fog_vertex), mise à jour à
// chaque image par main.js (même raison que farCutCam : cameraPosition vaut 0
// sur les Lambert)
const fogCamState = { x: 0, y: 0, z: 0 }; // objet simple : partagé par référence (un Vector3 serait cloné par chaque matériau)
const extra = {
  fogCam: { value: fogCamState },
  fogCut: { value: farCutState },
  fogCutCam: { value: farCutCam },
  fogSun: { value: sunState },
  fogSunColor: { value: sunColor },
  fogSnow: { value: snowState },
  fogShape: { value: fogShapeState },
};
Object.assign(THREE.UniformsLib.fog, extra);
for (const lib of Object.values(THREE.ShaderLib)) {
  if (lib.uniforms?.fogColor) Object.assign(lib.uniforms, extra);
}

const C = THREE.ShaderChunk;
C.fog_pars_vertex = C.fog_pars_vertex.replace(
  'varying float vFogDepth;',
  'varying float vFogDepth;\n\tvarying vec3 vFogDir;\n\tuniform vec3 fogCam;'
);
// Direction monde du fragment vue depuis la caméra : rotation inverse de
// la matrice de vue appliquée au vecteur caméra → sommet (pas d'inverse à
// calculer, la transposée d'une rotation suffit).
C.fog_vertex = C.fog_vertex.replace(
  'vFogDepth = - mvPosition.z;',
  'vFogDepth = - mvPosition.z;\n\tvFogDir = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;' +
  // BRUME DE VALLÉE (10/12/2026) : la brume est une couche posée sur la
  // ville — tout ce qui s'élève au-dessus (pentes de Fourvière et de la
  // Croix-Rousse, haut des tours) en traverse moins : profondeur × 0,5 à
  // 120 m d'altitude. Le sol plat garde sa brume (elle masque la coupure de
  // la portée de vue), les collines se lisent enfin dans le temps gris.
  //
  // BRUME EN HAUTEUR (14/12/2026, « effet waouh ») : la brume est une couche
  // dont la densité décroît en exp(−h / 110 m). Le long du rayon œil → point,
  // on prend la densité MOYENNE de la couche traversée : à hauteur d'homme
  // rien ne change (≈ 1), depuis le belvédère de Fourvière la Presqu'île est
  // nette (×0,65), d'avion on voit l'agglomération jusqu'à l'horizon (×0,3 à
  // 500 m) — avant, cameraPosition valant 0 sur les Lambert, un avion à 500 m
  // regardait le sol à travers toute la brume de la rue (tout blanc au-delà
  // de 2 km). Plancher 0,08 : le lointain garde un voile. On garde le minimum
  // avec l'ancienne loi (collines vues d'en bas : ×0,5 vers 120 m).
  '\n\tfloat fgHF = fogCam.y + vFogDir.y;' +
  '\n\tfloat fgH0 = max( min( fogCam.y, fgHF ), 0.0 ), fgH1 = max( max( fogCam.y, fgHF ), 0.0 );' +
  '\n\tfloat fgDH = fgH1 - fgH0;' +
  '\n\tfloat fgAvg = fgDH > 1.0 ? 110.0 * ( exp( - fgH0 / 110.0 ) - exp( - fgH1 / 110.0 ) ) / fgDH : exp( - fgH0 / 110.0 );' +
  '\n\tvFogDepth *= min( mix( 1.0, 0.5, smoothstep( 15.0, 120.0, fgHF ) ), mix( 0.08, 1.0, fgAvg ) );'
);
C.fog_pars_fragment = C.fog_pars_fragment.replace(
  'varying float vFogDepth;',
  'varying float vFogDepth;\n\tvarying vec3 vFogDir;\n\tuniform vec4 fogSun;\n\tuniform vec3 fogSunColor;\n\tuniform vec2 fogSnow;\n\tuniform vec2 fogShape;\n\tuniform vec4 fogCut;\n\tuniform vec3 fogCutCam;'
);
C.fog_fragment = C.fog_fragment.replace(
  'float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );',
  // borné à [0 ; 6] : une profondeur NÉGATIVE (sommet derrière l'œil,
  // interpolé) donnait exp(+∞) en d³ → NaN, et un NaN dans la cible HDR
  // noircit tout l'écran via le bloom (palier Élevé)
  `float fogDd = clamp( fogDensity * vFogDepth, 0.0, 6.0 );
		float fogFactor = 1.0 - exp( - fogDd * fogDd * mix( 1.0, fogDd, fogShape.x ) );`
);
// Neige sur tout ce qui regarde le ciel : normale de la face tirée des
// dérivées de la position (aucun attribut requis), matériaux éclairés
// seulement (ni sprites, ni points, ni tags, ni eau), rien sur un matériau
// marqué NO_SNOW : humains, et tout ce que porte la caméra (`sansNeige`, player/fov.js).
// (22/12/2026) plus de seuil à 1,6 m de l'œil : c'était une ligne nette au sol qui
// suivait la caméra.
C.fog_fragment = C.fog_fragment.replace('#ifdef USE_FOG', `#ifdef USE_FOG
	#ifdef FAR_CUT
	if ( fogCut.w > 0.0 ) {
		vec3 fcD = fogCutCam + vFogDir - fogCut.xyz;
		float fcA = max( abs( fcD.x ), abs( fcD.z ) );
		if ( fcA > fogCut.w && fcA > abs( fcD.y ) ) discard;
	} else if ( fogCut.w < 0.0 ) {
		// ville légère au-delà (world/couronne.js) : cercle, fondu par un semis de pixels
		vec3 fcD = fogCutCam + vFogDir - fogCut.xyz;
		if ( length( fcD.xz ) + fogCut.y * ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5 ) > - fogCut.w ) discard;
	}
	#endif
	#if ( defined( LAMBERT ) || defined( STANDARD ) || defined( PHONG ) ) && !defined( NO_SNOW )
	if ( fogSnow.x > 0.001 ) {
		vec3 sC = cross( dFdx( vFogDir ), dFdy( vFogDir ) );
		float sLen = length( sC );
		// garde-fou : pas de NaN (dérivées nulles) — un NaN noircit l'image via le bloom
		vec3 sN = sLen > 1e-10 ? sC / sLen : vec3( 0.0 );
		// normale LISSÉE du matériau quand elle suit la face (sol, rues, voitures) : la
		// normale à plat blanchissait un triangle sur deux dans les talus ; feuillages et
		// brins, dont la normale est inventée, gardent celle de la face
		vec3 sV = ( vec4( normal, 0.0 ) * viewMatrix ).xyz;
		float sUp = smoothstep( 0.34, 0.82, dot( sN, sV ) > 0.75 ? sV.y : sN.y ) * fogSnow.x;
		#ifdef NEIGE_FEUILLAGE
		sUp *= NEIGE_FEUILLAGE; // rameaux et aiguilles (trees.js) : un voile, pas un arbre blanc
		#ifndef TONE_MAPPING
		sUp = pow( sUp, 2.2 ); // cible HDR (palier Élevé) : mélange en LINÉAIRE, bien plus blanc à dose égale
		#endif
		#endif
		float sL = dot( gl_FragColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
		vec3 sCol = vec3( 0.9, 0.94, 1.0 ) * fogSnow.y * mix( 0.6, 1.0, clamp( sL * 2.6, 0.0, 1.0 ) );
		#ifndef TONE_MAPPING
		sCol *= pow( fogSnow.y, 1.2 ); // (cible HDR, linéaire : le soir et la nuit, la neige semblait éclairée toute seule, 30/12/2026)
		#endif
		#ifdef AIR_VOILE
		sCol = mix( sCol, uAirTon, airK( vAirP ) ); // (la neige se voile avec la distance comme le reste : render/air.js)
		#endif
		gl_FragColor.rgb = mix( gl_FragColor.rgb, sCol, sUp );
	}
	#endif`);
// Même loi que le voile du dôme (pow 6, ×0,65) + un cœur plus serré :
// au ras de l'horizon, brume et ciel ont la même teinte.
C.fog_fragment = C.fog_fragment.replace(
  'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );',
  `float fogSd = max( dot( normalize( vFogDir ), fogSun.xyz ), 0.0 );
	float fogGlow = ( pow( fogSd, 6.0 ) * 0.65 + pow( fogSd, 48.0 ) * 0.5 ) * fogSun.w;
	gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( fogColor, fogSunColor, min( fogGlow, 1.0 ) ), fogFactor );`
);

// Coupure de la ville lointaine : p = point de prise (null = aucune)
// near négatif : cercle de rayon −near autour de p, fondu sur `fondu` mètres (world/couronne.js)
export function setFarCut(p, near = 0, cam = null, fondu = 0) {
  if (cam) { farCutCam.x = cam.x; farCutCam.y = cam.y; farCutCam.z = cam.z; }
  if (!p || !near) { farCutState.w = 0; return; }
  if (near < 0) { farCutState.x = p.x; farCutState.y = fondu; farCutState.z = p.z; farCutState.w = near; return; }
  farCutState.x = p.x; farCutState.y = p.y; farCutState.z = p.z; farCutState.w = near;
}
export function getFarCut() { return farCutState.w; }

// Miroir JS de la brume en hauteur (fog_vertex) : facteur de profondeur
// pour un rayon de l'altitude hc à l'altitude hf
export function heightFogFactor(hc, hf) {
  const h0 = Math.max(Math.min(hc, hf), 0), h1 = Math.max(Math.max(hc, hf), 0), dh = h1 - h0;
  const avg = dh > 1 ? 110 * (Math.exp(-h0 / 110) - Math.exp(-h1 / 110)) / dh : Math.exp(-h0 / 110);
  const old = hf <= 15 ? 1 : hf >= 120 ? 0.5 : 1 - 0.5 * ((t) => t * t * (3 - 2 * t))((hf - 15) / 105);
  return Math.min(old, 0.08 + 0.92 * avg);
}
// Brume (0..1) d'un point au SOL à la distance d de l'œil (même loi que fog_fragment)
export function groundFogAt(d, camY, density) {
  const dd = Math.min(6, Math.max(0, density * d * heightFogFactor(camY, 0)));
  return 1 - Math.exp(-dd * dd * (1 + (dd - 1) * fogShapeState.x));
}

// Œil pour la brume en hauteur (appelé à chaque image avant le rendu)
export function setFogCamera(p) {
  fogCamState.x = p.x; fogCamState.y = p.y; fogCamState.z = p.z;
}

// Loi de la brume : 1 = ville (d³, rue dégagée), 0 = arène (d², d'origine)
export function setFogShape(k) {
  fogShapeState.x = k;
}

// Neige au sol : couverture 0..1 et lumière (0,3 la nuit → 1 en plein jour)
export function setSnowCover(cover, light) {
  snowState.x = cover;
  snowState.y = light;
}

// dir : direction du soleil (monde) ; tint : teinte du voile (THREE.Color) ;
// amount ∈ [0,1] : 1 en plein jour, 0 la nuit (la lune ne fait pas de halo).
export function setAtmosphere(dir, tint, amount) {
  sunState.x = dir.x;
  sunState.y = dir.y;
  sunState.z = dir.z;
  sunState.w = amount;
  sunColor.r = tint.r;
  sunColor.g = tint.g;
  sunColor.b = tint.b;
}

// PERSPECTIVE AÉRIENNE DES GRANDS REPÈRES (le Crayon, la basilique, la tour
// métallique…) : la brume est calée sur la portée de vue de la ville (voir
// quality.js), qui noie tout à ~1 km sur les petits paliers. Un repère doit
// pourtant se lire de loin : on ne lui applique qu'une FRACTION de la
// profondeur de brume (k ∈ ]0;1]) — il pâlit avec la distance sans jamais
// disparaître ni découper l'horizon comme un aplat sans brume (fog: false).
// Compatible avec la passe matière du palier Élevé (enhance.js reprend
// userData.shaderPatch). Rend aussi le mesh insensible aux cullers.
export function landmarkFog(mesh, k = 0.35) {
  mesh.userData.noCull = true;
  mesh.traverse?.((o) => {
    if (!o.isMesh) return;
    o.userData.noCull = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || m.userData.landmarkFog) continue;
      m.fog = true;
      m.userData.landmarkFog = k;
      const prev = m.userData.shaderPatch;
      const patch = (shader) => {
        prev?.(shader);
        shader.vertexShader = shader.vertexShader.replace(
          '#include <fog_vertex>',
          // en plus de la brume de vallée (×0,5 en altitude, plus haut) : un
          // repère en hauteur (basilique, haut du Crayon) descend à ×0,16 ;
          // son PIED reste dans la brume de la ville (11/12/2026 : le Crayon
          // flottait au-dessus de la brume, sans base)
          `#include <fog_vertex>\n#ifdef USE_FOG\n\tvec4 lmW = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n\tlmW = instanceMatrix * lmW;\n#endif\n\tlmW = modelMatrix * lmW;\n\tvFogDepth *= mix(1.0, min(${k.toFixed(3)}, mix(1.0, 0.32, smoothstep(15.0, 120.0, lmW.y))), smoothstep(6.0, 70.0, lmW.y));\n#endif`
        );
      };
      const key = (m.userData.shaderPatchKey ?? '') + '|repere' + k;
      m.userData.shaderPatch = patch;
      m.userData.shaderPatchKey = key;
      m.onBeforeCompile = patch;
      m.customProgramCacheKey = () => key;
      m.needsUpdate = true;
    }
  });
  return mesh;
}
