// POSTURES DE GLISSE ET DE VOL (27/12/2026, retour de Polo : « sur les skis il a un genou à terre, il
// devrait être en chaise ; en parapente il est debout et bat des pieds au lieu d'être assis dans le
// harnais »). Module PUR (tools/test-postures.mjs) : rend l'objet lu par avatars.js `tenirPosture`,
// dans le repère du corps (−z devant, y depuis les pieds du groupe).
const lerp = (a, b, k) => a + (b - a) * k;
export const JAMBE = 0.84; // hanche → cheville d'un avatar debout

// CHAISE : cuisses pliées, tibias vers l'avant, dos penché, les deux pieds à plat dans les fixations.
//   k : 0 = glisse tranquille, 1 = recherche de vitesse (ou saut chargé)
//   pieds : chevilles { l, r } ; virage −1..1 : le bassin rentre un peu
export function chaise(k, pieds) {
  k = Math.max(0, Math.min(1, k));
  return { bas: lerp(0.2, 0.4, k), recul: lerp(0.17, 0.3, k), dos: lerp(0.5, 1.12, k), tete: lerp(0.05, 0.35, k), pieds, genou: [0.08, 0.2, -1] };
}

// chevilles posées sur les skis (ou la planche) : point du repère des skis → repère du corps
//   cap : lacet du corps par rapport aux skis ; tangage, roulis : pente sous les skis
export function cheville(x, y, z, cap = 0, tangage = 0, roulis = 0) {
  // Euler YXZ, comme le groupe des skis : roulis, puis tangage, puis lacet (ici celui du corps, défait)
  let a = x * Math.cos(roulis) - y * Math.sin(roulis), b = x * Math.sin(roulis) + y * Math.cos(roulis), c = z;
  [b, c] = [b * Math.cos(tangage) - c * Math.sin(tangage), b * Math.sin(tangage) + c * Math.cos(tangage)];
  return [a * Math.cos(cap) - c * Math.sin(cap), b, a * Math.sin(cap) + c * Math.cos(cap)];
}

// SELLETTE : assis, légèrement couché en arrière, jambes devant (elles se balancent à peine).
export function sellette(t = 0, virage = 0) {
  const b = 0.018 * Math.sin(t * 0.9), c = 0.014 * Math.sin(t * 0.63 + 1);
  return {
    vol: true, // (pas d'ombre de contact sous lui : render/blobs.js)
    bas: 0.12, recul: 0.16, dos: -0.2, tete: 0.02, genou: [0.12, 1, -0.55], pointe: [0, -0.15, -1],
    pieds: { l: [-0.13 + 0.05 * virage, 0.5 + b, -0.52 + c], r: [0.13 + 0.05 * virage, 0.5 + c, -0.52 + b] },
  };
}
