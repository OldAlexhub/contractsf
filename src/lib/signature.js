// Turning names and pen strokes into small transparent images.

export const INK = '#0d1752';
export const HANDS = [
  { id: 'caveat', family: 'Caveat', weight: 600, scale: 1 },
  { id: 'dancing', family: 'Dancing Script', weight: 600, scale: 0.9 },
  { id: 'apple', family: 'Homemade Apple', weight: 400, scale: 0.66 },
];

/** "Maria de la Cruz Jr." becomes "MC": suffixes and small joining words are left out. */
export function initialsOf(name = '') {
  const skip = /^(jr|sr|ii|iii|iv|esq|phd|md|de|del|la|las|los|van|von|der|bin|al|el)\.?$/i;
  const words = name.replace(/[^\p{L}\s.'-]/gu, ' ').split(/[\s-]+/).filter((w) => /\p{L}/u.test(w));
  const main = words.filter((w) => !skip.test(w));
  return (main.length ? main : words).map((w) => w.match(/\p{L}/u)[0].toUpperCase()).slice(0, 3).join('');
}

/** Crops a canvas to its ink and returns a PNG data URL, or null when it is blank. */
export function cropToInk(canvas, pad = 6) {
  const { width, height } = canvas;
  if (!width || !height) return null;
  const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 12) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(width, x1 + pad); y1 = Math.min(height, y1 + pad);
  const k = Math.min(1, 700 / (x1 - x0)); // keeps the saved image small
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round((x1 - x0) * k));
  out.height = Math.max(1, Math.round((y1 - y0) * k));
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, x0, y0, x1 - x0, y1 - y0, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

export async function writeName(text, hand) {
  const size = 120 * hand.scale;
  const font = `${hand.weight} ${size}px "${hand.family}"`;
  await document.fonts.load(font, text);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(text).width + size * 1.4);
  canvas.height = Math.ceil(size * 2.6);
  ctx.font = font;
  ctx.fillStyle = INK;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, size * 0.6, canvas.height / 2);
  return cropToInk(canvas);
}
