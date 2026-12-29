// LE PISTOLET DE DÉPART (29/12/2026, demande de Polo : « une arme de poing… semi-auto, et le chargeur qu'on pourra acheter
// après dans l'armurerie »). Pistolet de service en polymère, dessin maison, sans marque ni inscription : il tient la
// place du modèle que Polo prépare. Le jour où il arrive : client/src/player/armesGlb.js (`aUnModele`), rien d'autre à toucher.
// Repère des armes (weaponModels.js) : u vers la bouche, v en hauteur. Culasse = `levier` (elle recule), chargeur = `mag`.
import { PBR, roundedRect } from '../render/materials.js';
import { kit, triggerGuard } from './weaponModels.js';

export const RECUL_CULASSE = 0.036; // m
export function buildPistoletModel() {
  const k = kit(), acier = PBR.gunmetal(0x4a4e55), cadre = PBR.polymer(0x2c2d31), noir = PBR.gunmetal(0x1c1e22), grip = PBR.polymer(0x35363b);
  const mire = PBR.polymer(0xe8e6dc); mire.userData.sharp = true;
  // canon et tige, visibles quand la culasse est ouverte
  k.tube(0.0068, 0.235, 0.402, 0.0335, noir, 0, 16); k.box(0.246, 0.279, 0.022, 0.0475, 0.0165, noir); k.tube(0.0042, 0.27, 0.392, 0.0185, noir, 0, 10);
  // culasse : bloc à pans, stries devant et derrière, fenêtre d'éjection à droite, organes de visée à points blancs
  k.levOn();
  k.prof(roundedRect(0.196, 0.012, 0.394, 0.0495, 0.0035), 0.0262, acier, 0, { bevel: 0.004 });
  k.box(0.248, 0.282, 0.031, 0.0485, 0.0276, noir, 0.0012);
  for (let i = 0; i < 6; i++) k.box(0.203 + i * 0.0068, 0.2058 + i * 0.0068, 0.0165, 0.0455, 0.0272, noir);
  for (let i = 0; i < 4; i++) k.box(0.352 + i * 0.0068, 0.3548 + i * 0.0068, 0.0165, 0.036, 0.0272, noir);
  k.box(0.203, 0.2115, 0.0495, 0.0555, 0.0066, noir, -0.0072); k.box(0.203, 0.2115, 0.0495, 0.0555, 0.0066, noir, 0.0072); k.box(0.203, 0.2115, 0.0495, 0.0518, 0.02, noir); // hausse à cran
  k.box(0.3815, 0.388, 0.0495, 0.0556, 0.0038, noir);
  k.box(0.2025, 0.2032, 0.0512, 0.0536, 0.0024, mire, -0.0072); k.box(0.2025, 0.2032, 0.0512, 0.0536, 0.0024, mire, 0.0072); k.box(0.3808, 0.3816, 0.0512, 0.0541, 0.0025, mire);
  k.levOff();
  // carcasse, rail sous le canon, poignée à cannelures, arrêtoir et bouton de chargeur
  k.prof([[0.199, 0.0115], [0.392, 0.0115], [0.392, 0.0005], [0.337, -0.0035], [0.272, -0.0085], [0.262, -0.016], [0.238, -0.1055], [0.188, -0.109], [0.1905, -0.083], [0.197, -0.03], [0.1905, -0.004], [0.193, 0.005]], 0.0272, cadre, 0, { bevel: 0.0055, segments: 3 });
  for (const u of [0.347, 0.362, 0.377]) k.box(u, u + 0.005, -0.0035, 0.002, 0.0225, noir);
  k.prof([[0.2055, -0.034], [0.2435, -0.034], [0.2335, -0.094], [0.1965, -0.094]], 0.0296, grip, 0, { bevel: 0.0035 });
  for (let i = 0; i < 9; i++) k.box(0.2 + i * 0.0002, 0.238 - i * 0.0011, -0.0395 - i * 0.0062, -0.0375 - i * 0.0062, 0.0306, noir);
  triggerGuard(k, 0.256, 0.316, -0.0035, cadre, 0.0055);
  k.box(0.252, 0.274, 0.0075, 0.0118, 0.0305, noir, -0.0002); k.tube(0.0035, 0.2475, 0.2545, -0.0235, noir, 0.0125, 10);
  // chargeur : corps d'acier dans la poignée, talon de polymère visible dessous
  k.magOn();
  k.prof([[0.213, -0.004], [0.244, -0.004], [0.2275, -0.1105], [0.1955, -0.1125]], 0.019, noir, 0, { bevel: 0.002 });
  k.prof([[0.1865, -0.1095], [0.2395, -0.1065], [0.2405, -0.1165], [0.1865, -0.1205]], 0.0275, cadre, 0, { bevel: 0.003 });
  k.magOff();
  return k.bake();
}
/** le chargeur LONG de l'armurier : ce qui dépasse sous la poignée (posé dans le groupe du chargeur) */
export function rallongeChargeur() {
  const k = kit(), noir = PBR.gunmetal(0x1c1e22), cadre = PBR.polymer(0x2c2d31);
  k.prof([[0.1955, -0.112], [0.2275, -0.11], [0.2165, -0.183], [0.1845, -0.185]], 0.0195, noir, 0, { bevel: 0.002 });
  k.prof([[0.1755, -0.183], [0.2285, -0.18], [0.2295, -0.19], [0.1755, -0.194]], 0.0275, cadre, 0, { bevel: 0.003 });
  return k.bake();
}
