import { access } from 'node:fs/promises';
import sharp from 'sharp';

/**
 * Sample `photoPath` into a 40x40 grid of shade indices (0..6).
 * Shade 0 = background/empty square; 1..6 = 6 intensities of the accent.
 * Uses flood-fill from top/side edges to cleanly remove plain backgrounds
 * right up to the silhouette of hair, face, and shoulders.
 */
export async function photoToGrid(photoPath, size = 40) {
  let exists = true;
  try {
    await access(photoPath);
  } catch {
    exists = false;
  }

  if (!exists) {
    const grid = [];
    for (let r = 0; r < size; r++) {
      const row = [];
      for (let c = 0; c < size; c++) {
        const dx = (c - size / 2 + 0.5) / (size / 2);
        const dy = (r - size / 2 + 0.5) / (size / 2);
        const dist = Math.hypot(dx, dy);
        row.push(dist < 0.78 ? Math.max(1, Math.min(6, Math.round((1 - dist) * 6))) : 0);
      }
      grid.push(row);
    }
    return grid;
  }

  // Crop closer to face & upper shoulders so facial features have maximum detail in 40x40
  const meta = await sharp(photoPath).metadata();
  const srcW = meta.width || 400;
  const srcH = meta.height || 400;
  const cropSize = Math.round(Math.min(srcW, srcH) * 0.78);
  const left = Math.max(0, Math.round((srcW - cropSize) / 2));
  const top = Math.max(0, Math.round((srcH - cropSize) * 0.18));

  const { data } = await sharp(photoPath)
    .extract({ left, top, width: cropSize, height: cropSize })
    .resize(size, size, { fit: 'cover' })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Sample corner pixels to determine background brightness
  const cornerSamples = [
    data[0],
    data[1],
    data[size - 1],
    data[size - 2],
    data[size],
    data[2 * size - 1],
  ].sort((a, b) => a - b);
  const bgLum = cornerSamples[Math.floor(cornerSamples.length / 2)];
  const bgIsBright = bgLum > 140;

  // Flood-fill background from top row and upper side edges
  const isBg = Array.from({ length: size }, () => Array(size).fill(false));
  const queue = [];

  const pushIfBg = (r, c, refLum) => {
    if (r < 0 || r >= size || c < 0 || c >= size || isBg[r][c]) return;
    const lum = data[r * size + c];
    const matchesBg = bgIsBright
      ? lum > 172 && Math.abs(lum - refLum) < 28
      : lum < 85 && Math.abs(lum - refLum) < 28;
    if (matchesBg) {
      isBg[r][c] = true;
      queue.push([r, c, lum]);
    }
  };

  for (let c = 0; c < size; c++) {
    pushIfBg(0, c, bgLum);
  }
  for (let r = 0; r < Math.floor(size * 0.85); r++) {
    pushIfBg(r, 0, bgLum);
    pushIfBg(r, size - 1, bgLum);
  }

  let head = 0;
  while (head < queue.length) {
    const [r, c, lum] = queue[head++];
    pushIfBg(r - 1, c, lum);
    pushIfBg(r + 1, c, lum);
    pushIfBg(r, c - 1, lum);
    pushIfBg(r, c + 1, lum);
  }

  // Compute min/max luminance of foreground pixels for crisp contrast stretching
  let fgMin = 255;
  let fgMax = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isBg[r][c]) continue;
      const lum = data[r * size + c];
      if (lum < fgMin) fgMin = lum;
      if (lum > fgMax) fgMax = lum;
    }
  }
  const fgRange = Math.max(1, fgMax - fgMin);

  const grid = [];
  for (let r = 0; r < size; r++) {
    const row = [];
    for (let c = 0; c < size; c++) {
      if (isBg[r][c]) {
        row.push(0);
        continue;
      }
      const lum = data[r * size + c];
      const norm = (lum - fgMin) / fgRange; // 0 (darkest) .. 1 (brightest)
      // Light mode: darker features = higher shade (6 = darkest, 1 = brightest)
      const shade = Math.max(1, Math.min(6, Math.round(1 + (1 - norm) * 5)));
      row.push(shade);
    }
    grid.push(row);
  }
  return grid;
}

/**
 * Convert a light-mode shade grid (0..6) to dark-mode by flipping foreground shades (1..6 -> 6..1)
 * while keeping empty background squares at 0.
 */
export function flipGridShades(grid) {
  return grid.map((row) => row.map((s) => (s === 0 ? 0 : 7 - s)));
}

/**
 * Return a cropped, compressed base64 JPEG data URI of `photoPath` matching the 40x40 portrait framing.
 * Returns null if `photoPath` does not exist.
 */
export async function photoToBase64Uri(photoPath, outSize = 340) {
  try {
    await access(photoPath);
  } catch {
    return null;
  }

  const meta = await sharp(photoPath).metadata();
  const srcW = meta.width || 400;
  const srcH = meta.height || 400;
  const cropSize = Math.round(Math.min(srcW, srcH) * 0.78);
  const left = Math.max(0, Math.round((srcW - cropSize) / 2));
  const top = Math.max(0, Math.round((srcH - cropSize) * 0.18));

  const buf = await sharp(photoPath)
    .extract({ left, top, width: cropSize, height: cropSize })
    .resize(outSize, outSize, { fit: 'cover' })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();

  return `data:image/jpeg;base64,${buf.toString('base64')}`;
}
