// UN PSEUDO BOMBÉ À LA VOLÉE (killcam, mur des pionniers) : pour qui n'a pas de tag. Couleur tirée du pseudo : la même
// chez tous, à chaque fois.
const faits = new Map();
/** { c: canvas 512 × 256 à fond transparent, url } */
export function bomber(name) {
  const txt = String(name ?? '?').replace(/^[^\p{L}\p{N}]+/u, '').trim().slice(0, 12) || '?', key = txt.toLowerCase();
  if (faits.has(key)) return faits.get(key);
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  const hue = h % 360;
  let px = txt.length > 8 ? 74 : 96;
  const police = () => { g.font = `900 ${px}px Impact, "Arial Black", sans-serif`; };
  police(); while (px > 40 && g.measureText(txt).width > 440) { px -= 4; police(); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.translate(256, 120); g.rotate(-0.08);
  g.lineWidth = 22; g.strokeStyle = '#101014'; g.strokeText(txt, 0, 0);       // contour noir
  g.lineWidth = 10; g.strokeStyle = `hsl(${(hue + 180) % 360} 90% 60%)`; g.strokeText(txt, 0, 0);
  g.fillStyle = `hsl(${hue} 95% 58%)`; g.fillText(txt, 0, 0);
  // coulures de peinture
  const w = g.measureText(txt).width;
  g.fillStyle = `hsl(${hue} 95% 52%)`;
  for (let i = 0; i < 6; i++) {
    const x = -w / 2 + ((h >> (i * 3)) % 97) / 97 * w, len = 20 + ((h >> i) % 50);
    g.fillRect(x, 28, 5, len);
    g.beginPath(); g.arc(x + 2.5, 28 + len, 4.5, 0, Math.PI * 2); g.fill();
  }
  const o = { c, get url() { return (o.lue ??= c.toDataURL('image/png')); } };
  faits.set(key, o);
  return o;
}
