// FAÇADES VIVANTES : la texture de façade est UNE fenêtre répétée (une
// cellule d'UV = une fenêtre d'un étage). Ce patch de shader la décline,
// fenêtre par fenêtre, sans un triangle de plus :
//  - persiennes lyonnaises (couleur propre à chaque immeuble) ouvertes de
//    part et d'autre de la baie, ou fermées par-dessus (et alors éteintes
//    la nuit)
//  - vitres en RETRAIT de 30 cm par parallaxe : selon l'angle de vue, on
//    voit le tableau, l'appui et le dessous du linteau ; voilages derrière
//    certaines vitres
//  - balcons filants haussmanniens aux 2e et 5e étages de certains
//    immeubles (dalle de pierre + garde-corps en fer forgé sur toute la
//    largeur), et des fenêtres sans balconnet ailleurs
// Le hasard vient de la cellule (floor(uv)) et de la teinte de l'immeuble
// (couleur de sommet) : stable, identique chez tous les joueurs.
// Repères (v vers le haut) : vitre u 0,27–0,73 / v 0,28–0,88 ; garde-corps
// v 0,113–0,233.

const GLSL = /* glsl */ `
float facadeShut = 0.0;
vec3 facadeWinLight = vec3(0.0); // lumière de la pièce derrière la vitre (la nuit)
float facadeFlat = 0.0; // 1 = surface peinte ici : ni relief ni brillance d'origine
float facadeEmi = 1.0;  // 0 = embrasure : pas de lumière de fenêtre la nuit
float facadeGlass = 0.0; // 1 = vitrage moderne : lisse (reflets au palier Élevé)
#if defined( USE_MAP ) && defined( USE_COLOR )
// (dérivées hors de tout branchement)
vec2 facadeDx = dFdx(vMapUv), facadeDy = dFdy(vMapUv);
vec2 facadeOff = vec2(0.0);
float facadeBarW = fwidth(vMapUv.x * 25.0); // finesse des barreaux à l'écran
{
  vec3 Nv = normalize(vNormal);
  vec3 Uv = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  vec3 Tv = normalize(cross(Uv, Nv));
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  if (dot(Tv, q0) * facadeDx.x + dot(Tv, q1) * facadeDy.x < 0.0) Tv = -Tv;
  vec3 Vv = normalize(-vViewPosition);
  float vn = min(dot(Vv, Nv), -0.08);
  facadeOff = vec2(dot(Vv, Tv), dot(Vv, Uv)) / -vn * 0.1; // 0,3 m = 0,1 cellule
}
if (vMapUv.x < -0.05) {
  // Mur aveugle (trop étroit pour une fenêtre) : pierre pleine
  diffuseColor.rgb = diffuse * vColor.rgb * textureGrad(map, vec2(0.04, vMapUv.y), facadeDx, facadeDy).rgb;
  facadeFlat = 1.0;
  facadeEmi = 0.0;
} else if (vMapUv.x > 4500.0 && vMapUv.x < 7000.0) {
  // --- RÉSIDENCE D'APRÈS-GUERRE (30/12/2026, world/immeubles.js ; u décalé de 5120, 5632 ou 6144 selon l'époque) : enduit ou panneaux de
  // béton, fenêtres larges à volets roulants, travées de loggias à garde-corps, hall vitré. Tirages : cellule et teinte, les mêmes chez tous.
  float ep = floor((vMapUv.x - 5120.0) / 512.0 + 0.001); // 0 : 1946-75, 1 : 1976-99, 2 : depuis 2000
  vec2 wc = vec2(floor(vMapUv.x) - 5120.0 - ep * 512.0, floor(vMapUv.y)), f = fract(vMapUv);
  vec3 c8 = floor(vColor.rgb * 255.0 + 0.5);
  float bs = mod(dot(c8, vec3(3.0, 7.0, 17.0)), 101.0);
  float hb = fract(bs * 0.137 + 0.21), hb2 = fract(bs * 0.391 + 0.63);
  vec2 wm = mod(wc, 89.0);
  float hw = fract(sin(dot(wm, vec2(12.71, 31.17)) + bs) * 4375.8545), hw2 = fract(sin(dot(wm, vec2(26.95, 18.33)) + bs * 1.7) * 2463.4634);
  bool rdc = wc.y == 0.0;
  float px = max(fwidth(vMapUv.x), fwidth(vMapUv.y));
  vec3 mur = diffuse * vColor.rgb * (0.96 + 0.05 * hw);
  float pas = 3.0 + floor(hb * 3.0); // une travée de loggias toutes les 3 à 5
  bool loggia = !rdc && wc.y > 0.0 && mod(wc.x + floor(hb2 * 5.0), pas) < (ep == 2.0 ? 2.0 : 1.0);
  vec3 col = mur;
  // nez de dalle (années 60) ou joint creux entre étages
  float nez = 1.0 - smoothstep(0.05, 0.05 + px, f.y);
  col = ep < 0.5 ? mix(col, mur * 1.12 + 0.03, nez * 0.8) : col * (1.0 - 0.18 * (1.0 - smoothstep(0.012, 0.012 + px, f.y)));
  if (ep < 0.5) col *= 1.0 - 0.14 * (1.0 - smoothstep(0.008, 0.008 + px, min(f.x, 1.0 - f.x))); // joint de panneau
  facadeFlat = 1.0; facadeEmi = 0.0;
  // ouverture de la travée : [gauche, droite, bas, haut]
  vec4 o = loggia ? vec4(0.03, 0.97, 0.06, 0.92) : ep > 1.5 ? vec4(0.24, 0.76, 0.1, 0.86) : vec4(0.17, 0.83, 0.34, 0.85);
  bool hall = rdc && mod(wc.x + floor(hb * 7.0), 7.0) < 1.0;
  if (rdc) o = hall ? vec4(0.06, 0.94, 0.0, 0.82) : vec4(0.2, 0.8, 0.42, 0.82);
  if (wc.y < 0.0) o = vec4(2.0);
  float e = min(min(f.x - o.x, o.y - f.x), min(f.y - o.z, o.w - f.y));
  if (e > 0.0) {
    vec2 h = f + facadeOff * (loggia ? 1.6 : 0.5); // la loggia est profonde, la fenêtre presque à fleur
    vec3 Vv = normalize(-vViewPosition); float fres = pow(1.0 - abs(dot(Vv, normalize(vNormal))), 4.0);
    float larg = o.y - o.x, x = (h.x - o.x) / larg, y = (h.y - o.z) / (o.w - o.z);
    vec3 vitre = mix(vec3(0.13, 0.16, 0.18), vec3(0.6, 0.68, 0.78), 0.3 + 0.55 * fres) * mix(0.75, 1.15, clamp(y, 0.0, 1.0)) * (0.88 + 0.24 * hw);
    if (!rdc && hw2 > 0.45) vitre = mix(vitre, vec3(0.72, 0.7, 0.66), 0.42 * smoothstep(0.55, 0.5, abs(fract(x * 2.0) - 0.5) * 2.0)); // voilages
    float nb = hall ? 4.0 : loggia ? 3.0 : 2.0, m = abs(fract(clamp(x, 0.0, 1.0) * nb) - 0.5) * 2.0;
    float cadre = max(smoothstep(0.9 - px * 3.0, 0.93, m), 1.0 - smoothstep(0.014, 0.014 + px, e));
    vec3 pvc = hb2 < 0.72 ? vec3(0.8) : hb2 < 0.88 ? vec3(0.16, 0.15, 0.15) : vec3(0.3, 0.2, 0.13);
    col = mix(vitre, pvc, cadre); facadeGlass = 1.0 - cadre;
    // la nuit : mêmes heures que les immeubles anciens
    float nn = clamp((facadeWin.x - 0.5) * 2.0, 0.0, 1.0), occ = hall ? 1.0 : mix(0.58, 0.12, smoothstep(0.15, 0.55, nn)) + 0.1 * smoothstep(0.75, 0.97, nn);
    float hl = fract(sin(dot(wm, vec2(41.3, 7.71)) + bs * 2.3) * 4375.8545), hc = fract(sin(dot(wm, vec2(5.17, 63.9)) + bs) * 2463.4634);
    if (hl < occ) { facadeEmi = 1.0; facadeWinLight = (hc < 0.5 ? vec3(1.0, 0.68, 0.38) : hc < 0.9 ? vec3(1.0, 0.82, 0.6) : vec3(0.6, 0.75, 1.0)) * (0.32 + 0.5 * hc) * mix(0.4, 1.1, smoothstep(0.1, 0.95, y)) * (1.0 - cadre); }
    if (loggia) {
      // fond et joues de la loggia à l'ombre, garde-corps plein, vitré ou à barreaux
      float bord = max(1.0 - smoothstep(0.0, 0.02, min(h.x - o.x - 0.02, o.y - 0.02 - h.x)), smoothstep(0.86, 0.9, h.y)); col = mix(col * 0.62, mur * 0.45, bord); facadeWinLight *= 1.0 - bord; facadeGlass *= 1.0 - bord;
      if (f.y < 0.38) {
        float g = hb < 0.5 ? 1.0 : 0.0; vec3 gc = ep < 0.5 ? (hb2 < 0.3 ? vec3(0.62, 0.36, 0.2) : hb2 < 0.5 ? vec3(0.36, 0.44, 0.5) : mur * 1.06) : ep < 1.5 ? mur * 0.93 : vec3(0.34, 0.36, 0.37);
        float bar = 1.0 - smoothstep(0.16, 0.16 + px * 14.0, abs(fract(f.x * 14.0) - 0.5) * 2.0 - 0.1); bar = mix(bar, 0.35, smoothstep(0.02, 0.06, px));
        float plein = max(max(g, bar * 0.92), max(1.0 - smoothstep(0.012, 0.012 + px, abs(f.y - 0.365)), 1.0 - smoothstep(0.1, 0.1 + px, f.y)));
        col = mix(col, g > 0.5 ? gc * (0.94 + 0.08 * f.y) : vec3(0.2, 0.21, 0.22), plein); facadeWinLight *= 1.0 - plein; facadeGlass *= 1.0 - plein;
      }
    } else if (!hall && wc.y >= 0.0) {
      // VOLET ROULANT : coffre, puis lames plus ou moins baissées
      float bas = hw < 0.5 ? 0.93 : hw < 0.72 ? 0.66 : hw < 0.86 ? 0.35 : -0.1; if (rdc && hw > 0.35) bas = min(bas, 0.3);
      if (y > bas) { float lame = mix(0.88 + 0.12 * step(0.25, fract(y * 17.0)), 0.95, smoothstep(0.004, 0.02, px)); col = (hb2 < 0.6 ? vec3(0.72, 0.71, 0.68) : vec3(0.6, 0.53, 0.42)) * lame * (y > 0.93 ? 0.82 : 1.0); facadeWinLight *= 0.05; facadeGlass = 0.0; }
      col *= mix(0.55, 1.0, smoothstep(0.0, 0.05, o.w - h.y)); // ombre du linteau
    }
  } else if (!loggia && !hall && wc.y >= 0.0 && f.x > o.x - 0.02 && f.x < o.y + 0.02 && abs(f.y - o.z + 0.018) < 0.018) col = mur * 1.12; // appui
  else if (rdc && ep < 0.5) col = mur * 0.9; // soubassement
  // coulures sous les appuis et salissure du haut des murs, légères
  col *= 1.0 - 0.07 * smoothstep(0.6, 1.0, fract(sin(floor(vMapUv.x * 6.0) * 12.9 + bs) * 437.5)) * step(f.y, o.z);
  diffuseColor.rgb = col;
} else if (vMapUv.x > 2000.0 && vMapUv.x < 4000.0) {
  // --- IMMEUBLE MODERNE (u décalé de 2048, 11/12/2026) : mur-rideau,
  // bandeaux vitrés filants ou baies carrées dans un bardage à joints ;
  // rez-de-chaussée en vitrine. Le verre renvoie le ciel en incidence
  // rasante (Fresnel approché) ; la nuit, bureaux éclairés par plateaux.
  vec2 wc = floor(vMapUv);
  vec2 f = fract(vMapUv);
  vec3 c8 = floor(vColor.rgb * 255.0 + 0.5);
  float bseed = mod(dot(c8, vec3(1.0, 7.31, 53.17)), 997.0) * 0.731;
  float hb = fract(sin(bseed) * 43758.5453);
  float hb2 = fract(sin(bseed * 1.37 + 4.1) * 24634.6345);
  float hw = fract(sin(dot(mod(wc, 97.0), vec2(12.71, 31.17)) + bseed) * 43758.5453);
  float hw2 = fract(sin(dot(mod(wc, 97.0), vec2(26.95, 18.33)) + bseed * 1.7) * 24634.6345);
  float style = hb < 0.25 ? 0.0 : hb < 0.6 ? 1.0 : 2.0;
  bool rdc = wc.y == 0.0;
  bool skirt = wc.y < 0.0;
  vec3 panel = diffuse * vColor.rgb * (0.94 + 0.08 * hb2);
  // joints de bardage (trois panneaux par travée) et nez de dalle
  float jx = smoothstep(0.015, 0.0, abs(fract(f.x * 3.0) - 0.5) * 2.0 - 0.97);
  float jy = smoothstep(0.02, 0.0, abs(f.y - 0.5) * 2.0 - 0.965);
  vec3 col = panel * (1.0 - (jx + jy) * 0.16);
  bool glass = false;
  float nM = 2.0;
  if (skirt) col = panel * 0.8;
  else if (rdc) { glass = f.y > 0.05 && f.y < 0.84; nM = 1.0; }
  else if (style == 0.0) { glass = f.y > 0.14; nM = 2.0; }
  else if (style == 1.0) { glass = f.y > 0.36 && f.y < 0.88; nM = 3.0; }
  else { glass = f.x > 0.2 && f.x < 0.8 && f.y > 0.3 && f.y < 0.86; nM = 1.0; }
  facadeFlat = 1.0;
  if (glass) {
    // vitre en léger retrait (affleurante en mur-rideau)
    vec2 h = f + facadeOff * (style == 0.0 && !rdc ? 0.08 : 0.4);
    float mx = abs(fract(h.x * nM) - 0.5) * 2.0;
    float mull = smoothstep(0.93, 0.965, mx) + (style == 0.0 && !rdc ? smoothstep(0.02, 0.0, abs(h.y - 0.6) - 0.012) : 0.0);
    // baies du bardage : dormant de 2-3 cm tout autour (la vitre était un
    // aplat sombre posé à même le panneau)
    if (style == 2.0 && !rdc) {
      float de = min(min(f.x - 0.2, 0.8 - f.x), min(f.y - 0.3, 0.86 - f.y));
      mull = max(mull, smoothstep(0.032, 0.02, de));
    }
    mull = clamp(mull, 0.0, 1.0);
    vec3 Vv = normalize(-vViewPosition);
    float ndv = abs(dot(Vv, normalize(vNormal)));
    float fres = pow(1.0 - ndv, 4.0);
    vec3 tint = hb2 < 0.4 ? vec3(0.15, 0.2, 0.24) : hb2 < 0.75 ? vec3(0.15, 0.2, 0.19) : vec3(0.2, 0.18, 0.15);
    vec3 sky = mix(vec3(0.3, 0.34, 0.38), vec3(0.62, 0.7, 0.8), clamp(fres * 1.4 + 0.15, 0.0, 1.0));
    // (14/12/2026) le reflet du ciel monte du bas vers le haut de la vitre et
    // varie un peu d'une vitre à l'autre : de loin, les façades de bureaux
    // sortaient en grilles de carrés noirs (banc photo de la Part-Dieu)
    sky *= mix(0.82, 1.12, clamp(h.y, 0.0, 1.0));
    vec3 g = mix(tint, sky, 0.42 + 0.5 * fres) * (0.9 + 0.2 * hw);
    // stores intérieurs à moitié baissés sur une partie des vitres
    if (!rdc && hw2 > 0.62 && h.y > 0.86 - (hw2 - 0.62) * 1.4) g = mix(g, vec3(0.62, 0.62, 0.58), 0.55);
    vec3 frameC = hb < 0.5 ? vec3(0.1, 0.105, 0.11) : vec3(0.55, 0.56, 0.57);
    col = mix(g, frameC, mull);
    facadeGlass = 1.0 - mull;
    // la nuit : bureaux éclairés par plateau entier (ou presque), vitrines chaudes
    float nn = clamp((facadeWin.x - 0.5) * 2.0, 0.0, 1.0);
    float occ = rdc ? mix(0.7, 0.25, smoothstep(0.2, 0.6, nn)) : mix(0.42, 0.07, smoothstep(0.1, 0.45, nn));
    float hf = fract(sin(wc.y * 17.13 + bseed * 3.7) * 43758.5453); // plateau
    float hl = fract(sin(dot(mod(wc, 97.0), vec2(41.3, 7.71)) + bseed * 2.3) * 43758.5453);
    if (hf < occ && hl < 0.85) {
      vec3 lc = rdc ? vec3(1.0, 0.78, 0.52) : (hb2 < 0.7 ? vec3(0.85, 0.92, 1.0) : vec3(1.0, 0.86, 0.66));
      float room = mix(0.55, 1.1, smoothstep(0.2, 0.9, h.y));
      facadeWinLight = lc * (0.6 + 0.5 * hl) * room * (1.0 - mull);
    }
  } else {
    facadeEmi = 0.0;
  }
  diffuseColor.rgb = col;
} else {
  vec2 wc = floor(vMapUv);
  vec2 f = fract(vMapUv);
  // graine de l'immeuble : sa teinte arrondie sur 8 bits (l'interpolation
  // des couleurs de sommet varie d'un pixel à l'autre — sans arrondi, le
  // tirage changeait d'une colonne de pixels à la suivante)
  vec3 c8 = floor(vColor.rgb * 255.0 + 0.5);
  float bseed = mod(dot(c8, vec3(1.0, 7.31, 53.17)), 997.0) * 0.731;
  float hb = fract(sin(bseed) * 43758.5453);
  float hb2 = fract(sin(bseed * 1.37 + 4.1) * 24634.6345);
  float hw = fract(sin(dot(mod(wc, 97.0), vec2(12.71, 31.17)) + bseed) * 43758.5453);
  float hw2 = fract(sin(dot(mod(wc, 97.0), vec2(26.95, 18.33)) + bseed * 1.7) * 24634.6345);
  bool glassZ = f.x > 0.27 && f.x < 0.73 && f.y > 0.28 && f.y < 0.88;
  bool upper = wc.y >= 1.0; // pas au rez-de-chaussée (devantures, portes)

  // --- Balconnet : supprimé sur une partie des fenêtres (on recopie le mur
  // pris à côté, hors garde-corps), ou balcon FILANT sur tout l'étage
  bool railZ = f.y > 0.105 && f.y < 0.24;
  // hachage ENTIER de la teinte (exact en flottants) : world/balcons.js le
  // refait à l'identique pour poser les balcons en volume (15/12/2026)
  float hbF = mod(c8.r * 7.0 + c8.g * 13.0 + c8.b * 29.0, 100.0) * 0.01;
  float hbF2 = mod(c8.r * 11.0 + c8.g * 5.0 + c8.b * 17.0 + 37.0, 100.0) * 0.01;
  bool filant = upper && hbF > 0.35 && (wc.y == 2.0 || (wc.y == 5.0 && hbF2 > 0.4));
  // près de l'œil, le balcon filant est EN VOLUME (balcons.js) : la peinture
  // s'efface (fondu entre facadeBalNear et × 1,25) ; 0 = toujours peint
  float bal3 = facadeBalNear > 0.0 ? smoothstep(facadeBalNear, facadeBalNear * 1.25, length(vViewPosition)) : 1.0;
  bool rdc = wc.y == 0.0; // rez-de-chaussée
  bool skirt = wc.y < 0.0; // jupe enterrée (visible si le sol descend)
  if (skirt) {
    diffuseColor.rgb = diffuse * vColor.rgb * textureGrad(map, vec2(0.04, vMapUv.y), facadeDx, facadeDy).rgb * 0.85;
    facadeFlat = 1.0;
    facadeEmi = 0.0;
  }
  // Porte cochère : une travée de rez-de-chaussée sur quatre environ, plus
  // la 2e travée de certains murs (au moins une entrée par immeuble ou presque)
  // hachage ENTIER (exact en flottants) : world/fenetres.js le refait pour
  // poser l'encadrement, le seuil et les chasse-roues en volume (15/12/2026)
  // (jamais deux portes côte à côte : la travée précédente ne doit pas en être une)
  float dm = mod(wc.x, 97.0), dp = mod(wc.x - 1.0, 97.0), dsd = c8.r * 7.0 + c8.g * 3.0 + c8.b * 11.0;
  float hd = mod(dm * dm * 7.0 + dm * 53.0 + dsd, 100.0) * 0.01;
  float hdp = mod(dp * dp * 7.0 + dp * 53.0 + dsd, 100.0) * 0.01;
  bool door = rdc && hdp >= 0.22 && (hd < 0.22 || (wc.x == 1.0 && hbF2 > 0.4));
  if (rdc) {
    // soubassement : pierre à bossages (joints horizontaux creusés)
    vec3 plain = diffuse * vColor.rgb * textureGrad(map, vec2(0.04, vMapUv.y), facadeDx, facadeDy).rgb;
    bool frameW = f.x > 0.225 && f.x < 0.775 && f.y > 0.235 && f.y < 0.93;
    if (door || !frameW || (f.y < 0.3 && !glassZ)) {
      float groove = smoothstep(0.012, 0.0, abs(fract(f.y * 7.0) - 0.5) - 0.47);
      diffuseColor.rgb = plain * (1.0 - groove * 0.35);
      facadeFlat = 1.0; // pas le relief (coulures, appui) de la fenêtre d'origine
    }
  }
  if (door) {
    const float AY = 0.6;  // naissance de l'arc
    vec2 dc = f - vec2(0.5, AY);
    bool frame = (f.x > 0.17 && f.x < 0.83 && f.y < AY) || (f.y >= AY && length(dc) < 0.335);
    if (frame) {
      // encadrement de pierre claire + clé de voûte
      diffuseColor.rgb = diffuse * vColor.rgb * vec3(1.06, 1.04, 1.0);
      if (abs(f.x - 0.5) < 0.035 && f.y > AY + 0.27) diffuseColor.rgb *= 1.08;
      facadeFlat = 1.0;
      facadeEmi = 0.0;
      // vantaux en retrait de 25 cm (même parallaxe que les vitres)
      vec2 h = f + facadeOff * 0.85;
      vec2 hc = h - vec2(0.5, AY);
      bool open = (h.x > 0.22 && h.x < 0.78 && h.y > 0.0 && h.y < AY) || (h.y >= AY && length(hc) < 0.28);
      bool inner = (f.x > 0.22 && f.x < 0.78 && f.y < AY) || (f.y >= AY && length(dc) < 0.28);
      if (inner) {
        facadeFlat = 1.0;
        if (open) {
          vec3 wood = hb < 0.3 ? vec3(0.1, 0.2, 0.14)   // vert bouteille
                    : hb < 0.55 ? vec3(0.3, 0.08, 0.07) // sang-de-bœuf
                    : hb < 0.8 ? vec3(0.27, 0.16, 0.08) // chêne
                    : vec3(0.08, 0.1, 0.15);            // bleu nuit
          if (h.y < AY) {
            // deux vantaux à panneaux moulurés, poignées de laiton
            float lx = fract((h.x - 0.22) / 0.28);
            float py = h.y / AY;
            bool panel = lx > 0.14 && lx < 0.86 && ((py > 0.06 && py < 0.44) || (py > 0.52 && py < 0.92));
            vec3 c = wood * (panel ? 1.18 : 0.92);
            c *= 1.0 - smoothstep(0.006, 0.0, abs(h.x - 0.5)) * 0.6;            // joint central
            c = mix(c, vec3(0.75, 0.6, 0.28), step(length((h - vec2(0.5, 0.3)) * vec2(1.0, 1.6)), 0.018) * step(0.006, abs(h.x - 0.5)));
            diffuseColor.rgb = c;
          } else {
            // imposte vitrée en éventail
            float ang = atan(hc.y, hc.x);
            float bar = step(fract(ang * 6.0 / 3.14159), 0.1) + step(abs(length(hc) - 0.14), 0.008);
            diffuseColor.rgb = mix(vec3(0.07, 0.09, 0.12), vec3(0.06, 0.06, 0.07), clamp(bar, 0.0, 1.0));
            facadeEmi = 0.5;
          }
          // ombre portée de l'embrasure sur la porte
          float e = min(min(h.x - 0.22, 0.78 - h.x), (h.y >= AY) ? 0.28 - length(hc) : 1.0);
          diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 0.05, e));
        } else {
          // tableau de l'embrasure
          diffuseColor.rgb = diffuse * vColor.rgb * (h.y <= 0.0 ? 0.9 : 0.6);
        }
      }
    }
  }
  if (railZ && !door && !skirt && ((!filant && (hw2 < 0.4 || rdc)) || (filant && bal3 < 1.0))) {
    vec4 wall = texture2D(map, vec2(wc.x + 0.1, vMapUv.y));
    diffuseColor.rgb = diffuse * vColor.rgb * wall.rgb;
  }
  if (filant && bal3 > 0.0) {
    if (f.y > 0.113 && f.y < 0.233) {
      // fer forgé : lisses haute/basse + barreaux tous les ~4 cm de texture
      float bar = step(0.75, fract(f.x * 25.0));
      float lisse = step(f.y, 0.123) + step(0.222, f.y);
      float iron = clamp(bar + lisse, 0.0, 1.0);
      iron = mix(iron, 0.35 + lisse * 0.5, clamp(facadeBarW * 1.5 - 0.3, 0.0, 1.0)); // au loin : grisé moyen, pas de moiré
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.075, 0.08), iron * 0.92 * bal3);
      if (bal3 > 0.5) facadeFlat = 1.0;
    } else if (f.y > 0.085 && f.y <= 0.113) {
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * vColor.rgb * vec3(0.95, 0.93, 0.88) * (0.8 + 0.2 * smoothstep(0.085, 0.113, f.y)), bal3); // dalle
    } else if (f.y > 0.03 && f.y <= 0.085) {
      diffuseColor.rgb *= mix(1.0, mix(0.55, 1.0, smoothstep(0.085, 0.03, f.y) * 0.6 + 0.4 * step(f.y, 0.03)), bal3); // ombre portée
    }
  }

  // --- Vitre EN RETRAIT de 30 cm (parallaxe) : le rayon de vue traverse le
  // plan du mur jusqu'à la vitre ; s'il sort de la baie avant, on voit
  // l'embrasure (tableau, appui éclairé, dessous de linteau dans l'ombre).
  // Repère tangent tiré des dérivées écran (mur vertical : u horizontal).
  if (glassZ && !door && !skirt) {
    vec2 h = f + facadeOff;
    bool inside = h.x > 0.27 && h.x < 0.73 && h.y > 0.28 && h.y < 0.88;
    if (inside) {
      vec3 g = textureGrad(map, wc + h, facadeDx, facadeDy).rgb;
      diffuseColor.rgb = diffuse * vColor.rgb * g;
      if (hw > 0.55 && upper) {
        float side = max(smoothstep(0.37, 0.29, h.x), smoothstep(0.63, 0.71, h.x));
        float folds = 0.85 + 0.15 * sin(h.x * 160.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.83, 0.76) * folds, side * 0.85);
        facadeFlat = max(facadeFlat, side * 0.7);
      }
      // ombre de l'embrasure sur la vitre, plus marquée sous le linteau
      float e = min(min(h.x - 0.27, 0.73 - h.x), h.y - 0.28);
      diffuseColor.rgb *= mix(0.6, 1.0, smoothstep(0.0, 0.05, e)) * mix(0.55, 1.0, smoothstep(0.0, 0.07, 0.88 - h.y));
    } else {
      vec3 stone = diffuse * vColor.rgb * vec3(0.94, 0.91, 0.85);
      float sh = h.y <= 0.28 ? 1.0 : h.y >= 0.88 ? 0.4 : (h.x <= 0.27 ? 0.72 : 0.62);
      diffuseColor.rgb = stone * sh;
      facadeFlat = 1.0;
      facadeEmi = 0.0;
    }
  }

  // --- LUMIÈRES DES LOGEMENTS LA NUIT (11/12/2026, demande de Polo : « fais
  // en sorte que ce soit réaliste »). Avant : 60 % des fenêtres allumées,
  // toutes du même orange, toute la nuit (et tirées par Math.random : pas
  // les mêmes chez tous). Maintenant, par fenêtre (graine = cellule +
  // immeuble, la même chez tous) : allumée selon l'HEURE de la nuit (cycle
  // partagé facadeWin.x : ~55 % à la tombée du jour, ~12 % au cœur de la
  // nuit, quelques lève-tôt avant l'aube), teinte de l'ampoule (chaude
  // 2 700 K, blanc chaud, LED froide, télé bleutée qui papillote), puissance
  // propre, et la PIÈCE vue à travers la vitre en retrait : plafond éclairé,
  // bas plus sombre (meubles), croisée en ombre chinoise, voilage diffus.
  // Persiennes fermées : un filet de lumière entre les lames.
  if (glassZ && !door && !skirt) {
    vec2 h = f + facadeOff;
    float nn = clamp((facadeWin.x - 0.5) * 2.0, 0.0, 1.0);
    float occ = mix(0.55, 0.12, smoothstep(0.15, 0.55, nn)) + 0.1 * smoothstep(0.75, 0.97, nn);
    if (rdc) occ *= 0.35;
    float hl = fract(sin(dot(mod(wc, 97.0), vec2(41.3, 7.71)) + bseed * 2.3) * 43758.5453);
    float hc = fract(sin(dot(mod(wc, 97.0), vec2(5.17, 63.9)) + bseed * 0.91) * 24634.6345);
    if (hl < occ) {
      vec3 col = hc < 0.55 ? vec3(1.0, 0.66, 0.36)   // ampoule chaude
               : hc < 0.85 ? vec3(1.0, 0.8, 0.58)    // blanc chaud
               : hc < 0.96 ? vec3(0.78, 0.86, 1.0)   // LED froide
               : vec3(0.45, 0.6, 1.0);               // télé
      float k = 0.5 + 0.7 * fract(hl * 13.7 + hc * 3.1);
      if (hc >= 0.96) k *= 0.5 + 0.5 * fract(sin(floor(facadeWin.y * 6.0) + hl * 91.0) * 437.5);
      if (h.x > 0.27 && h.x < 0.73 && h.y > 0.28 && h.y < 0.88) {
        float room = mix(0.4, 1.15, smoothstep(0.3, 0.86, h.y));
        float crossW = max(smoothstep(0.014, 0.004, abs(h.x - 0.5)), smoothstep(0.014, 0.004, abs(h.y - 0.63)));
        if (hw > 0.55 && upper) room = mix(room, 0.9, 0.75); // voilage : lumière tamisée, uniforme
        facadeWinLight = col * k * room * (1.0 - crossW * 0.85);
      }
    }
  }

  // Fenêtres basses : barreaux de fer forgé devant la vitre
  if (rdc && !door && glassZ) {
    float bars = smoothstep(0.012, 0.004, abs(fract((f.x - 0.27) / 0.065) - 0.5) * 0.065);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.065, 0.07), bars * 0.9);
    facadeWinLight *= 1.0 - bars * 0.9;
  }

  // --- Persiennes (70 % des immeubles, jamais au rez-de-chaussée)
  if (upper && hb < 0.7) {
    vec3 sc = hb2 < 0.3 ? vec3(0.42, 0.5, 0.47)   // vert sauge
            : hb2 < 0.55 ? vec3(0.55, 0.57, 0.6)  // gris lyonnais
            : hb2 < 0.75 ? vec3(0.45, 0.33, 0.24) // brun
            : hb2 < 0.9 ? vec3(0.86, 0.83, 0.74)  // crème
            : vec3(0.32, 0.42, 0.55);             // bleu
    float slat = 0.78 + 0.22 * smoothstep(0.2, 0.8, fract(f.y * 36.0));
    if (hw < 0.16) {
      // fermées : deux vantaux sur la vitre
      if (f.x > 0.255 && f.x < 0.745 && f.y > 0.27 && f.y < 0.89) {
        float joint = smoothstep(0.004, 0.0, abs(f.x - 0.5));
        diffuseColor.rgb = sc * slat * (1.0 - joint * 0.5);
        facadeShut = 1.0;
        facadeFlat = 1.0;
        // un filet de lumière entre les lames si la pièce est éclairée
        facadeWinLight *= 0.14 * smoothstep(0.86, 0.96, fract(f.y * 36.0)) * (1.0 - joint);
      }
    } else if (hw < 0.82) {
      // ouvertes, rabattues contre le mur de chaque côté
      float d = min(abs(f.x - 0.13), abs(f.x - 0.87));
      if (d < 0.095 && f.y > 0.27 && f.y < 0.89) {
        float edge = smoothstep(0.095, 0.085, d);
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.6, sc * slat, edge);
        facadeFlat = 1.0;
      } else if (d < 0.11 && f.y > 0.25 && f.y < 0.9) {
        diffuseColor.rgb *= 0.75; // ombre du vantail sur la pierre
      }
    }
  }
}
#endif
`;

// Horloge des fenêtres, PARTAGÉE par tous les programmes (objet passé par
// référence, comme atmosphere.js) : x = phase du cycle jour/nuit (main.js
// envPhase : nuit de 0,5 à 1), y = secondes (télés)
const winState = { x: 0, y: 0 };
export function setWindowClock(phase, t) {
  winState.x = phase;
  winState.y = t % 3600;
}

// Distance sous laquelle les balcons filants sont en volume (world/balcons.js)
// pour les murs de la ville ; l'arène garde la peinture (0)
export const facadeBal = { value: 0 };
const noBal = { value: 0 };

export function facadeShaderPatchCity(shader) {
  facadeShaderPatch(shader);
  shader.uniforms.facadeBalNear = facadeBal;
}

export function facadeShaderPatch(shader) {
  shader.uniforms.facadeWin = { value: winState };
  shader.uniforms.facadeBalNear = noBal;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec2 facadeWin;\nuniform float facadeBalNear;')
    .replace('#include <color_fragment>', '#include <color_fragment>\n' + GLSL)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, facadeFlat));')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.85, facadeFlat), 0.1, facadeGlass);')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = emissive * facadeWinLight * facadeEmi;');
}
