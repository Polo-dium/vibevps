// PLACE LIBRE pour un bouton rond (PUR, tools/test-places.mjs) : b, autres = { x, y, d } (centre, diamètre) dans un écran W × H.
// La sienne si personne n'est dessus, sinon le point le plus proche où il ne touche aucun autre bouton.
export function placeLibre(b, autres, W, H, marge = 6) {
  const libre = (x, y) => x > b.d / 2 + 4 && x < W - b.d / 2 - 4 && y > b.d / 2 + 4 && y < H - b.d / 2 - 4 && autres.every((o) => Math.hypot(o.x - x, o.y - y) >= (o.d + b.d) / 2 + marge);
  if (autres.every((o) => Math.hypot(o.x - b.x, o.y - b.y) >= (o.d + b.d) / 2 - 2)) return { x: b.x, y: b.y };
  for (let r = 8; r < Math.max(W, H); r += 8) for (let i = 0; i < 24; i++) { const a = Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12), x = b.x + Math.cos(a) * r, y = b.y + Math.sin(a) * r; if (libre(x, y)) return { x, y }; } // (à gauche d'abord)
  return { x: b.x, y: b.y };
}
