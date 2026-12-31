import * as T from "three";
// Le prototype autonome de la V12 modifiait ces quatre morceaux de GLSL dans Three.
// Charger cette page séparément du moteur de la ville pour isoler cette modification.
const fragments = T.ShaderChunk;
for (const cle of ["fog_pars_fragment", "fog_pars_vertex"]) {
  fragments[cle] = fragments[cle].replace(
    "varying float vFogDepth;",
    "varying float vFogDepth; varying vec3 valOffset;",
  );
}
fragments.fog_vertex = fragments.fog_vertex.replace(
  "vFogDepth = - mvPosition.z;",
  "vFogDepth = - mvPosition.z; valOffset=mvPosition.xyz*mat3(viewMatrix);",
);
fragments.fog_fragment = fragments.fog_fragment.replace(
  "gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );",
  `
 vec3 sight=valOffset/max(length(valOffset),.001);
 float altitude=valOffset.y+cameraPosition.y;
 float low=1.-smoothstep(1.,15.,altitude);
 float gleam=pow(max(0.,dot(sight,normalize(vec3(.45,.32,-1.)))),6.);
 vec3 veil=mix(vec3(.14,.20,.27),vec3(.39,.50,.53),low);
 veil+=vec3(.36,.19,.058)*gleam*low;
 float depth=mix(.085,1.,low)*fogFactor+.17*low*(1.-exp(-.04*vFogDepth));
 gl_FragColor.rgb=mix(gl_FragColor.rgb,veil,clamp(depth,0.,.97));`,
);
