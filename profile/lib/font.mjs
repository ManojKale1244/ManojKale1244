import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..', '..');

const FONT_400_PATH = resolve(
  ROOT,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'
);
const FONT_700_PATH = resolve(
  ROOT,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2'
);

let font400Buf = null;
let font700Buf = null;

async function loadFonts() {
  if (!font400Buf) {
    font400Buf = await readFile(FONT_400_PATH);
  }
  if (!font700Buf) {
    font700Buf = await readFile(FONT_700_PATH);
  }
}

/**
 * Subset JetBrains Mono (400 & 700) to only the unique characters present in `text`,
 * returning CSS @font-face rules with base64-encoded WOFF2 data URIs.
 */
export async function buildEmbeddedFontCss(text, { includeBold = true } = {}) {
  await loadFonts();
  const uniqueChars = [...new Set((text || ' ') + ' ')].join('');

  const sub400 = await subsetFont(font400Buf, uniqueChars, { targetFormat: 'woff2' });
  let css = `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:400;src:url(data:font/woff2;base64,${sub400.toString('base64')}) format('woff2');}`;

  if (includeBold) {
    const sub700 = await subsetFont(font700Buf, uniqueChars, { targetFormat: 'woff2' });
    css += `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:700;src:url(data:font/woff2;base64,${sub700.toString('base64')}) format('woff2');}`;
  }
  return css;
}
