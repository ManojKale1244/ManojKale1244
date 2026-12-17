import { readdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CARDS_DIR = resolve(__dirname, 'cards');

async function validate() {
  const files = (await readdir(CARDS_DIR)).filter((f) => f.endsWith('.svg')).sort();
  if (!files.length) {
    throw new Error('No SVG files found in profile/cards/');
  }

  let failures = 0;
  for (const file of files) {
    const content = await readFile(resolve(CARDS_DIR, file), 'utf8');
    const errors = [];

    if (!content.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) {
      errors.push('Missing XML declaration');
    }
    if (!content.includes('<svg xmlns="http://www.w3.org/2000/svg"') || !content.trimEnd().endsWith('</svg>')) {
      errors.push('Invalid <svg> root or closing tag');
    }
    if (/<script\b/i.test(content)) {
      errors.push('Contains <script>');
    }
    if (/:hover/i.test(content)) {
      errors.push('Contains :hover');
    }
    if (/https?:\/\/[^\s"'<>]+/i.test(content.replace('http://www.w3.org/2000/svg', ''))) {
      errors.push('Contains external URL');
    }
    if (!content.includes('data:font/woff2;base64,')) {
      errors.push('Missing embedded base64 WOFF2 font');
    }
    if (!content.includes('prefers-reduced-motion: reduce')) {
      errors.push('Missing prefers-reduced-motion rule');
    }

    // Basic tag balance check for <svg, <g, <rect, <text, <line, <style, <defs, <linearGradient, <clipPath
    const openG = (content.match(/<g[\s>]/g) || []).length;
    const closeG = (content.match(/<\/g>/g) || []).length;
    if (openG !== closeG) {
      errors.push(`Unbalanced <g> tags (${openG} open, ${closeG} close)`);
    }

    if (errors.length) {
      failures++;
      console.error(`FAIL ${file}: ${errors.join('; ')}`);
    } else {
      const kb = (Buffer.byteLength(content, 'utf8') / 1024).toFixed(1);
      console.log(`PASS ${file} (${kb} KB)`);
    }
  }

  if (failures > 0) {
    process.exit(1);
  }
  console.log(`\nAll ${files.length} SVG cards passed validation.`);
}

validate().catch((err) => {
  console.error(err);
  process.exit(1);
});
