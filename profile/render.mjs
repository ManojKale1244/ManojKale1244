import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEmbeddedFontCss } from './lib/font.mjs';
import { getIconSvgContent } from './lib/icons.mjs';
import { flipGridShades, photoToBase64Uri, photoToGrid } from './lib/photo.mjs';
import { textToPixelGrid } from './lib/pixelfont.mjs';
import { buildSampleGithubData, computeStreaks } from './lib/sampleData.mjs';
import { escXml, getSevenShades, THEMES } from './lib/theme.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CONFIG_PATH = resolve(__dirname, 'config.json');
const DATA_PATH = resolve(__dirname, 'data', 'github.json');
const CARDS_DIR = resolve(__dirname, 'cards');
const README_PATH = resolve(ROOT, 'README.md');

const REDUCED_MOTION_CSS = `@media (prefers-reduced-motion: reduce){*{animation:none !important;transition:none !important;}}`;
const FONT_FAMILY = `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace`;
const FRAME_CSS = `
  .frameGlow { animation: frameMarch 9s linear infinite; }
  @keyframes frameMarch { to { stroke-dashoffset: -520; } }
  .ping { transform-box: fill-box; transform-origin: center; animation: ping 1.8s ease-out infinite; }
  @keyframes ping {
    0% { transform: scale(0.7); opacity: 0.75; }
    70%, 100% { transform: scale(2.4); opacity: 0; }
  }
  .caret { animation: caretBlink 1.05s steps(1) infinite; }
  @keyframes caretBlink { 0%, 46% { opacity: 1; } 50%, 100% { opacity: 0; } }
`;

function shortHash(input) {
  return createHash('sha1').update(input).digest('hex').slice(0, 7);
}

function wrapText(text, maxChars) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function formatDateShort(iso) {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00Z');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function levelToIndex(level) {
  switch (level) {
    case 'FIRST_QUARTILE':
      return 1;
    case 'SECOND_QUARTILE':
      return 2;
    case 'THIRD_QUARTILE':
      return 3;
    case 'FOURTH_QUARTILE':
      return 4;
    default:
      return 0;
  }
}

async function wrapSvg({ width, height, label, css, body, textForFont }) {
  const fontCss = await buildEmbeddedFontCss(textForFont);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(label)}">
  <style>
    ${fontCss}
    text { font-family: ${FONT_FAMILY}; }
    ${css}
    ${FRAME_CSS}
    ${REDUCED_MOTION_CSS}
  </style>
  ${body}
</svg>
`;
}

/**
 * Premium 3D layered card frame with subtle extruded bottom-right depth,
 * crisp border, top inner highlight bevel, and corner square accents.
 */
function cardFrame(w, h, theme) {
  const bevel = theme.mode === 'light' ? 'rgba(255,255,255,0.85)' : 'rgba(255,235,235,0.08)';
  const depth = theme.mode === 'light' ? '#E2C4BC' : '#090405';
  const girth = Math.round(2 * (w + h));
  return `
    <rect x="4" y="6" width="${w - 6}" height="${h - 6}" rx="15" fill="${depth}" opacity="0.75"/>
    <rect x="1" y="1" width="${w - 5}" height="${h - 6}" rx="14" fill="${theme.card}" stroke="${theme.border}" stroke-width="2"/>
    <rect class="frameGlow" x="1.6" y="1.6" width="${w - 6.2}" height="${h - 7.2}" rx="13" fill="none" stroke="${theme.accent}" stroke-width="1.35" stroke-linecap="round" stroke-dasharray="36 ${Math.max(90, Math.round(girth / 7))}" opacity="0.55"/>
    <line x1="16" y1="2.5" x2="${w - 20}" y2="2.5" stroke="${bevel}" stroke-width="1.5" stroke-linecap="round"/>
  `;
}

function sampleBadge(x, y, theme) {
  return `<g transform="translate(${x}, ${y})">
    <rect x="1" y="2" width="94" height="22" rx="6" fill="${theme.border}"/>
    <rect x="0" y="0" width="94" height="22" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
    <text x="47" y="15" text-anchor="middle" font-size="10" font-weight="700" fill="${theme.secondary}">Sample data</text>
  </g>`;
}

// ---------------------------------------------------------------------------
// 1. HEADER CARD (1280 x 420)
// ---------------------------------------------------------------------------
async function renderHeader(config, photoGridLight, photoDataUri, theme) {
  const W = 1280;
  const H = 420;
  const shades = getSevenShades(theme);
  const grid = theme.mode === 'dark' ? flipGridShades(photoGridLight) : photoGridLight;

  // Left: 40x40 portrait grid in 3D stepped frame
  const pSize = 40;
  const cell = 7;
  const gap = 1.5;
  const step = cell + gap;
  const gridW = pSize * step - gap; // 338.5
  const px0 = 42;
  const py0 = Math.round((H - gridW) / 2) - 2;

  let portraitRects = '';
  for (let r = 0; r < pSize; r++) {
    for (let c = 0; c < pSize; c++) {
      const shadeIdx = grid[r][c];
      const fill = shades[shadeIdx];
      const x = (px0 + c * step).toFixed(1);
      const y = (py0 + r * step).toFixed(1);
      const delay = ((r + c) * 0.014).toFixed(3);
      portraitRects += `<rect class="sq" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.7" fill="${fill}" style="animation-delay:${delay}s"/>`;
    }
  }

  // Right: 5x7 pixel name on contribution grid with 3D raised lit caps
  const shortName = (config.shortName || config.username || 'DEV').toUpperCase().slice(0, 8);
  const { grid: nameGrid, rows: nRows, cols: nCols } = textToPixelGrid(shortName, 2, 1);

  const areaX = 430;
  const areaW = 805;
  const nGap = 4;
  const nCell = Math.min(20, Math.floor((areaW - (nCols - 1) * nGap) / nCols));
  const nStep = nCell + nGap;
  const nGridW = nCols * nStep - nGap;
  const nGridX = areaX + Math.round((areaW - nGridW) / 2);
  const nGridY = 52;

  const capShadow = theme.mode === 'light' ? '#70060A' : '#9A1218';
  const capHighlight = theme.mode === 'light' ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.45)';

  let nameRects = '';
  for (let r = 0; r < nRows; r++) {
    for (let c = 0; c < nCols; c++) {
      const isLit = nameGrid[r][c];
      const bgLevel = (r * 13 + c * 7 + (r ^ c) * 5) % 3;
      const bgColor = theme.squares[bgLevel];
      const litColor = theme.squares[4];
      const x = nGridX + c * nStep;
      const y = nGridY + r * nStep;
      const colDelay = (c * 0.052).toFixed(3);

      if (isLit) {
        nameRects += `<rect x="${x}" y="${y}" width="${nCell}" height="${nCell}" rx="3.5" fill="${bgColor}"/>`;
        nameRects += `<g class="nlit" style="animation-delay:${colDelay}s">
          <rect x="${x}" y="${y + 2}" width="${nCell}" height="${nCell}" rx="3.5" fill="${capShadow}"/>
          <rect x="${x}" y="${y}" width="${nCell}" height="${nCell}" rx="3.5" fill="${litColor}"/>
          <line x1="${x + 3}" y1="${y + 1.5}" x2="${x + nCell - 3}" y2="${y + 1.5}" stroke="${capHighlight}" stroke-width="1.5" stroke-linecap="round"/>
        </g>`;
      } else {
        nameRects += `<rect class="nbg" x="${x}" y="${y}" width="${nCell}" height="${nCell}" rx="3.5" fill="${bgColor}" style="animation-delay:${(c * 0.018).toFixed(3)}s"/>`;
      }
    }
  }

  const nGridH = nRows * nStep - nGap;
  const divY = nGridY + nGridH + 26;
  const roleY = divY + 34;
  const locY = roleY + 36;
  const role = config.role || 'Full stack developer';
  const location = config.location || '';
  const usernameTag = `@${config.username}`;

  // Subtle 7-square accent divider under the name grid
  let divSquares = '';
  const divStart = areaX + areaW / 2 - 48;
  for (let i = 0; i < 7; i++) {
    const shade = theme.squares[i < 4 ? i + 1 : 7 - i];
    divSquares += `<rect class="divsq" x="${divStart + i * 15}" y="${divY}" width="9" height="9" rx="2" fill="${shade}" style="animation-delay:${(i * 0.12).toFixed(2)}s"/>`;
  }

  const roleCenter = areaX + areaW / 2;
  const dotX = Math.round(roleCenter - Math.min(role.length, 28) * 5.15 - 18);

  const css = `
    .sq { opacity: 1; animation: sqPop 12s ease-out infinite both; }
    .nbg { opacity: 1; animation: bgFade 12s ease-out infinite both; }
    .nlit { opacity: 1; transform: perspective(500px) rotateX(0deg) scale(1); transform-box: fill-box; transform-origin: center; animation: nameLight 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .sweep { opacity: 0; animation: sweepMove 12s ease-in-out infinite; }
    .meta { opacity: 1; animation: metaIn 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .divsq { transform-box: fill-box; transform-origin: center; animation: divPulse 2.2s ease-in-out infinite; }
    .realPhoto { opacity: 0; transform: scale(0.96); transform-box: fill-box; transform-origin: center; animation: photoReveal 12s cubic-bezier(0.22,1,0.36,1) infinite; }
    @media (prefers-reduced-motion: reduce) { .realPhoto { opacity: 0 !important; } }
    @keyframes photoReveal {
      0%, 42% { opacity: 0; transform: scale(0.96); }
      50%, 74% { opacity: 1; transform: scale(1); }
      82%, 100% { opacity: 0; transform: scale(0.96); }
    }
    @keyframes sqPop {
      0% { opacity: 0; }
      6%, 88% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
    @keyframes bgFade {
      0% { opacity: 0; }
      8%, 88% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
    @keyframes nameLight {
      0%, 6% { opacity: 0; transform: perspective(500px) rotateX(55deg) scale(0.45); }
      12% { opacity: 1; transform: perspective(500px) rotateX(-8deg) scale(1.08); }
      18%, 36% { opacity: 1; transform: perspective(500px) rotateX(0deg) scale(1); }
      44% { opacity: 1; transform: perspective(500px) rotateX(0deg) scale(1.045); }
      52%, 88% { opacity: 1; transform: perspective(500px) rotateX(0deg) scale(1); }
      94%, 100% { opacity: 0; transform: perspective(500px) rotateX(45deg) scale(0.45); }
    }
    @keyframes sweepMove {
      0%, 10% { opacity: 0; transform: translateX(-160px); }
      16% { opacity: 0.95; }
      32% { opacity: 0; transform: translateX(${nGridW + 160}px); }
      46% { opacity: 0; transform: translateX(-160px); }
      52% { opacity: 0.75; }
      70% { opacity: 0; transform: translateX(${nGridW + 160}px); }
      100% { opacity: 0; transform: translateX(${nGridW + 160}px); }
    }
    @keyframes divPulse {
      0%, 100% { transform: scaleY(0.55) scaleX(1); opacity: 0.55; }
      50% { transform: scaleY(1.35) scaleX(1); opacity: 1; }
    }
    @keyframes metaIn {
      0%, 10% { opacity: 0; transform: translateY(10px); }
      18%, 88% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(10px); }
    }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <defs>
      <linearGradient id="sweepGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="${theme.shimmer}" stop-opacity="0"/>
        <stop offset="50%" stop-color="${theme.shimmer}" stop-opacity="0.8"/>
        <stop offset="100%" stop-color="${theme.shimmer}" stop-opacity="0"/>
      </linearGradient>
      <clipPath id="nameClip">
        <rect x="${nGridX}" y="${nGridY}" width="${nGridW}" height="${nGridH}" rx="4"/>
      </clipPath>
      <clipPath id="photoClip">
        <rect x="${px0}" y="${py0}" width="${gridW}" height="${gridW}" rx="8"/>
      </clipPath>
    </defs>
    <rect x="${px0 - 8}" y="${py0 - 7}" width="${gridW + 20}" height="${gridW + 20}" rx="12" fill="${theme.border}" opacity="0.65"/>
    <rect x="${px0 - 11}" y="${py0 - 11}" width="${gridW + 22}" height="${gridW + 22}" rx="12" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"/>
    ${portraitRects}
    ${photoDataUri ? `<image class="realPhoto" href="${photoDataUri}" x="${px0}" y="${py0}" width="${gridW}" height="${gridW}" clip-path="url(#photoClip)" preserveAspectRatio="xMidYMid slice"/>` : ''}
    ${nameRects}
    <g clip-path="url(#nameClip)">
      <rect class="sweep" x="${nGridX}" y="${nGridY}" width="130" height="${nGridH}" fill="url(#sweepGrad)"/>
    </g>
    <g class="meta">
      ${divSquares}
      <circle cx="${dotX}" cy="${roleY - 6}" r="4.5" fill="${theme.accent}"/>
      <circle class="ping" cx="${dotX}" cy="${roleY - 6}" r="4.5" fill="none" stroke="${theme.accent}" stroke-width="1.5"/>
      <text x="${areaX + areaW / 2}" y="${roleY}" text-anchor="middle" font-size="18" font-weight="700" fill="${theme.text}">${escXml(role)}</text>
      <text x="${areaX + areaW / 2}" y="${locY}" text-anchor="middle" font-size="14" font-weight="400" fill="${theme.secondary}">${escXml(location ? `${location}  ·  ${usernameTag}` : usernameTag)}</text>
    </g>
  `;

  return wrapSvg({
    width: W,
    height: H,
    label: `${shortName} — ${role}`,
    css,
    body,
    textForFont: `${role} ${location} ${usernameTag}`,
  });
}

// ---------------------------------------------------------------------------
// 2. ABOUT CARD (1280 x 264) — git log --graph
// ---------------------------------------------------------------------------
async function renderAbout(config, theme) {
  const W = 1280;
  const H = 264;
  const commits = (config.about || []).slice(0, 4);
  const startY = 86;
  const rowH = 42;
  const lineX = 48;
  const lineLen = Math.max(0, (commits.length - 1) * rowH);

  let rowsSvg = '';
  let allText = '$ git log --graph --oneline --decorate (HEAD -> main) ';

  commits.forEach((c, idx) => {
    const y = startY + idx * rowH;
    const hash = shortHash(`${c.message}|${c.date}`);
    const isHead = idx === 0;
    const delay = (0.22 + idx * 0.25).toFixed(2);
    const headTag = isHead ? '(HEAD -> main)' : '';
    allText += `${hash} ${headTag} ${c.message} ${c.date} `;

    const nodeFill = isHead ? theme.squares[4] : theme.squares[2];
    const nodeClass = isHead ? 'node pulse' : 'node';
    const headBadge = isHead
      ? `<rect x="146" y="${y - 12}" width="124" height="22" rx="5" fill="${theme.squares[0]}" stroke="${theme.accent}" stroke-width="1"/>
         <text x="208" y="${y + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="${theme.accent}">HEAD -&gt; main</text>`
      : '';
    const msgX = isHead ? 284 : 148;
    const dateW = Math.max(66, String(c.date).length * 8.5 + 18);

    rowsSvg += `<g class="commit" style="animation-delay:${delay}s">
      <rect x="${lineX - 7}" y="${y - 6}" width="14" height="14" rx="3" fill="${theme.border}"/>
      <rect class="${nodeClass}" x="${lineX - 7}" y="${y - 8}" width="14" height="14" rx="3" fill="${nodeFill}" stroke="${theme.card}" stroke-width="2"/>
      <text x="76" y="${y + 4}" font-size="14" font-weight="700" fill="${theme.accent}">${hash}</text>
      ${headBadge}
      <text x="${msgX}" y="${y + 4}" font-size="14" font-weight="400" fill="${theme.text}">${escXml(c.message)}</text>
      <rect x="${W - 38 - dateW}" y="${y - 12}" width="${dateW}" height="22" rx="5" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <text x="${W - 38 - dateW / 2}" y="${y + 3}" text-anchor="middle" font-size="12" font-weight="700" fill="${theme.secondary}">${escXml(c.date)}</text>
    </g>`;
  });

  const css = `
    .branch { stroke-dasharray: ${lineLen}; stroke-dashoffset: 0; animation: drawLine 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .commit { opacity: 1; transform: translateX(0); animation: commitIn 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .pulse { transform-box: fill-box; transform-origin: center; animation: nodePulse 1.6s ease-in-out infinite; }
    @keyframes nodePulse {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.28); }
    }
    @keyframes drawLine {
      0% { stroke-dashoffset: ${lineLen}; }
      18%, 88% { stroke-dashoffset: 0; }
      94%, 100% { stroke-dashoffset: ${lineLen}; }
    }
    @keyframes commitIn {
      0% { opacity: 0; transform: translateX(-12px); }
      8%, 88% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(-12px); }
    }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <text x="36" y="42" font-size="14" font-weight="700" fill="${theme.secondary}">$ git log --graph --oneline --decorate</text>
    <rect class="caret" x="354" y="30" width="8" height="16" rx="1.5" fill="${theme.accent}"/>
    <rect x="${W - 78}" y="29" width="10" height="10" rx="2" fill="${theme.squares[1]}"/>
    <rect x="${W - 62}" y="29" width="10" height="10" rx="2" fill="${theme.squares[2]}"/>
    <rect x="${W - 46}" y="29" width="10" height="10" rx="2" fill="${theme.squares[4]}"/>
    <line class="branch" x1="${lineX}" y1="${startY}" x2="${lineX}" y2="${startY + lineLen}" stroke="${theme.squares[3]}" stroke-width="3" stroke-linecap="round"/>
    ${rowsSvg}
  `;

  return wrapSvg({
    width: W,
    height: H,
    label: 'About — git log graph',
    css,
    body,
    textForFont: allText,
  });
}

// ---------------------------------------------------------------------------
// 3. STACK CARD (1280 x 276) — 8 3D keycap tiles per row, flipping in 3D
// ---------------------------------------------------------------------------
async function renderStack(config, theme) {
  const W = 1280;
  const H = 276;
  const tools = (config.stack || []).slice(0, 16);
  const cols = 8;
  const tileW = 140;
  const tileH = 86;
  const gap = 12;
  const startX = Math.round((W - (cols * tileW + (cols - 1) * gap)) / 2);
  const startY = 66;

  const keyShadow = theme.mode === 'light' ? '#DFC2BA' : '#080304';
  const keyHighlight = theme.mode === 'light' ? 'rgba(255,255,255,0.75)' : 'rgba(255,230,230,0.1)';

  let tilesSvg = '';
  let allText = `TECH STACK ${tools.length} TOOLS `;

  tools.forEach((tool, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = startX + c * (tileW + gap);
    const y = startY + r * (tileH + gap);
    const delay = (idx * 0.075).toFixed(2);
    allText += tool + ' ';

    const iconContent = getIconSvgContent(tool, theme.text);
    tilesSvg += `<g transform="translate(${x}, ${y})"><g class="tile" style="animation-delay:${delay}s">
      <rect x="2" y="4" width="${tileW}" height="${tileH}" rx="11" fill="${keyShadow}"/>
      <rect x="0" y="0" width="${tileW}" height="${tileH}" rx="11" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.5"/>
      <line x1="12" y1="2" x2="${tileW - 12}" y2="2" stroke="${keyHighlight}" stroke-width="1.5" stroke-linecap="round"/>
      <svg x="${(tileW - 28) / 2}" y="14" width="28" height="28" viewBox="0 0 24 24">${iconContent}</svg>
      <text x="${tileW / 2}" y="68" text-anchor="middle" font-size="12" font-weight="700" fill="${theme.text}">${escXml(tool)}</text>
      <rect class="sheen" x="-36" y="0" width="26" height="${tileH}" fill="${theme.shimmer}" style="animation-delay:${delay}s"/>
    </g></g>`;
  });

  const css = `
    .tile { opacity: 1; transform-box: fill-box; transform-origin: center; animation: flipIn 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .sheen { opacity: 0; animation: glint 6.4s ease-in-out infinite; }
    @keyframes flipIn {
      0% { opacity: 0; transform: perspective(600px) rotateY(75deg) scale(0.82); }
      8% { opacity: 1; transform: perspective(600px) rotateY(-8deg) scale(1.03); }
      14%, 34% { opacity: 1; transform: perspective(600px) rotateY(0deg) scale(1); }
      44% { opacity: 1; transform: perspective(600px) rotateY(12deg) scale(1.03); }
      52%, 88% { opacity: 1; transform: perspective(600px) rotateY(0deg) scale(1); }
      94%, 100% { opacity: 0; transform: perspective(600px) rotateY(-70deg) scale(0.82); }
    }
    @keyframes glint {
      0%, 62% { opacity: 0; transform: translateX(0); }
      72% { opacity: 0.85; }
      88%, 100% { opacity: 0; transform: translateX(188px); }
    }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <text x="36" y="40" font-size="14" font-weight="700" fill="${theme.secondary}">TECH STACK</text>
    <text x="${W - 38}" y="40" text-anchor="end" font-size="12" font-weight="700" fill="${theme.accent}">${tools.length} TOOLS</text>
    ${tilesSvg}
  `;

  return wrapSvg({
    width: W,
    height: H,
    label: 'Tech Stack',
    css,
    body,
    textForFont: allText,
  });
}

// ---------------------------------------------------------------------------
// 4. STATS CARD (630 x 310) — 3D extruded towers of stacked blocks (log scale)
// ---------------------------------------------------------------------------
async function renderStats(data, theme) {
  const W = 630;
  const H = 310;
  const s = data.stats;
  const metrics = [
    { label: 'Commits', value: s.commits },
    { label: 'PRs', value: s.prs },
    { label: 'Issues', value: s.issues },
    { label: 'Stars', value: s.stars },
    { label: 'Repos', value: s.repos },
  ];

  const maxVal = Math.max(10, ...metrics.map((m) => m.value));
  const maxLog = Math.log10(maxVal + 1);
  const maxBlocks = 9;
  const blockW = 46;
  const blockH = 14;
  const blockGap = 5;
  const baseY = 256;
  const colSpacing = 108;
  const startX = 96;

  const sideShade = theme.mode === 'light' ? '#70060A' : '#120506';
  const topHighlight = theme.mode === 'light' ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.25)';

  let towersSvg = '';
  let allText = 'GITHUB STATS Sample data ';

  metrics.forEach((m, colIdx) => {
    const cx = startX + colIdx * colSpacing;
    const blocks = m.value <= 0 ? 1 : Math.max(2, Math.min(maxBlocks, Math.round((Math.log10(m.value + 1) / maxLog) * maxBlocks)));
    allText += `${m.label} ${m.value} `;

    // Base shadow pad under tower
    towersSvg += `<rect x="${cx - blockW / 2 + 2}" y="${baseY - 2}" width="${blockW}" height="5" rx="2" fill="${theme.border}" opacity="0.6"/>`;

    for (let b = 0; b < blocks; b++) {
      const y = baseY - (b + 1) * (blockH + blockGap);
      const shadeIdx = Math.min(4, 1 + Math.floor((b / maxBlocks) * 4));
      const delay = (colIdx * 0.13 + b * 0.055).toFixed(2);
      const bx = cx - blockW / 2;
      towersSvg += `<g class="blk" style="animation-delay:${delay}s">
        <rect x="${bx + 3}" y="${y + 3}" width="${blockW}" height="${blockH}" rx="3.5" fill="${sideShade}" opacity="0.45"/>
        <rect x="${bx}" y="${y}" width="${blockW}" height="${blockH}" rx="3.5" fill="${theme.squares[shadeIdx]}"/>
        <line x1="${bx + 4}" y1="${y + 1.5}" x2="${bx + blockW - 4}" y2="${y + 1.5}" stroke="${topHighlight}" stroke-width="1.2" stroke-linecap="round"/>
      </g>`;
    }

    const numY = baseY - blocks * (blockH + blockGap) - 10;
    const numDelay = (colIdx * 0.13 + blocks * 0.055 + 0.08).toFixed(2);
    towersSvg += `<text class="num" x="${cx}" y="${numY}" text-anchor="middle" font-size="16" font-weight="700" fill="${theme.text}" style="animation-delay:${numDelay}s">${m.value}</text>`;
    towersSvg += `<text x="${cx}" y="280" text-anchor="middle" font-size="12" font-weight="700" fill="${theme.secondary}">${m.label}</text>`;
  });

  const css = `
    .blk { opacity: 1; transform: translateY(0); animation: dropIn 12s cubic-bezier(0.34,1.35,0.64,1) infinite both; }
    .num { opacity: 1; animation: numFade 12s ease-out infinite both; }
    @keyframes dropIn {
      0% { opacity: 0; transform: translateY(-28px); }
      8% { opacity: 1; transform: translateY(3px); }
      12%, 40% { opacity: 1; transform: translateY(0); }
      48% { opacity: 1; transform: translateY(-5px); }
      56%, 88% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(-28px); }
    }
    @keyframes numFade {
      0% { opacity: 0; }
      7%, 88% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <text x="28" y="38" font-size="14" font-weight="700" fill="${theme.secondary}">GITHUB STATS</text>
    ${data.isSample ? sampleBadge(W - 122, 22, theme) : ''}
    ${towersSvg}
  `;

  return wrapSvg({
    width: W,
    height: H,
    label: 'GitHub Stats',
    css,
    body,
    textForFont: allText,
  });
}

// ---------------------------------------------------------------------------
// 5. LANGUAGES CARD (630 x 310) — 10x10 3D square grid (1% each) + legend
// ---------------------------------------------------------------------------
async function renderLanguages(data, theme) {
  const W = 630;
  const H = 310;
  const rawLangs = data.languages || [];
  const totalSize = rawLangs.reduce((s, l) => s + l.size, 0) || 1;

  const top = rawLangs.slice(0, 4);
  const restSize = rawLangs.slice(4).reduce((s, l) => s + l.size, 0);
  const items = top.map((l) => ({
    name: l.name,
    pct: Math.max(1, Math.round((l.size / totalSize) * 100)),
  }));
  if (restSize > 0) {
    items.push({ name: 'Other', pct: Math.max(1, Math.round((restSize / totalSize) * 100)) });
  }

  let sum = items.reduce((s, i) => s + i.pct, 0);
  if (items.length && sum !== 100) {
    items[0].pct += 100 - sum;
  }

  const palette =
    theme.mode === 'light'
      ? ['#9A0B10', '#E1141A', '#F08A80', '#F7C6BF', '#7A5E5A']
      : ['#FF5A5E', '#E1141A', '#9A1218', '#5A0D12', '#A98F8B'];

  const cellColors = [];
  items.forEach((item, idx) => {
    const col = palette[idx % palette.length];
    for (let k = 0; k < item.pct && cellColors.length < 100; k++) {
      cellColors.push(col);
    }
  });
  while (cellColors.length < 100) cellColors.push(theme.squares[0]);

  const gX = 34;
  const gY = 66;
  const cell = 18;
  const gap = 3;
  const step = cell + gap;

  let gridSvg = '';
  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gX + c * step;
    const y = gY + r * step;
    const delay = (i * 0.017).toFixed(3);
    gridSvg += `<rect class="lcell" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3.5" fill="${cellColors[i]}" style="animation-delay:${delay}s"/>`;
  }

  let legendSvg = '';
  let allText = 'TOP LANGUAGES Sample data ';
  items.forEach((item, idx) => {
    const ly = 84 + idx * 38;
    const col = palette[idx % palette.length];
    allText += `${item.name} ${item.pct}% `;
    legendSvg += `<g class="leg" style="animation-delay:${(0.15 + idx * 0.1).toFixed(2)}s">
      <rect x="282" y="${ly - 12}" width="14" height="14" rx="3.5" fill="${col}"/>
      <text x="308" y="${ly}" font-size="14" font-weight="700" fill="${theme.text}">${escXml(item.name)}</text>
      <rect x="${W - 84}" y="${ly - 14}" width="52" height="22" rx="5" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <text x="${W - 58}" y="${ly + 1}" text-anchor="middle" font-size="13" font-weight="700" fill="${theme.secondary}">${item.pct}%</text>
    </g>`;
  });

  const css = `
    .lcell { opacity: 1; transform: perspective(400px) rotateX(0deg) scale(1); transform-box: fill-box; transform-origin: center; animation: cellPop 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .leg { opacity: 1; animation: legIn 12s ease-out infinite both; }
    @keyframes cellPop {
      0% { opacity: 0; transform: perspective(400px) rotateX(60deg) scale(0.2); }
      10% { opacity: 1; transform: perspective(400px) rotateX(0deg) scale(1); }
      36% { opacity: 1; transform: perspective(400px) rotateX(0deg) scale(1); }
      44% { opacity: 1; transform: perspective(400px) rotateX(0deg) scale(1.22); }
      52%, 88% { opacity: 1; transform: perspective(400px) rotateX(0deg) scale(1); }
      94%, 100% { opacity: 0; transform: perspective(400px) rotateX(-60deg) scale(0.2); }
    }
    @keyframes legIn {
      0% { opacity: 0; transform: translateX(10px); }
      8%, 88% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(10px); }
    }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <text x="28" y="38" font-size="14" font-weight="700" fill="${theme.secondary}">TOP LANGUAGES</text>
    ${data.isSample ? sampleBadge(W - 122, 22, theme) : ''}
    ${gridSvg}
    ${legendSvg}
  `;

  return wrapSvg({
    width: W,
    height: H,
    label: 'Top Languages',
    css,
    body,
    textForFont: allText,
  });
}

// ---------------------------------------------------------------------------
// 6. STREAK CARD (1280 x 296) — Full year graph + Less/More legend + 3D stat boxes
// ---------------------------------------------------------------------------
async function renderStreak(data, theme) {
  const W = 1280;
  const H = 296;
  const weeks = data.calendar?.weeks || [];
  const streaks = computeStreaks(weeks);

  const cell = 13.5;
  const gap = 3;
  const step = cell + gap;
  const gX = 36;
  const gY = 78;

  const longestDates = new Map();
  if (streaks.longest.start && streaks.longest.end) {
    let idx = 0;
    for (const w of weeks) {
      for (const d of w.contributionDays) {
        if (d.date >= streaks.longest.start && d.date <= streaks.longest.end) {
          longestDates.set(d.date, idx++);
        }
      }
    }
  }

  let calSvg = '';
  weeks.slice(0, 53).forEach((w, wIdx) => {
    w.contributionDays.slice(0, 7).forEach((d, dIdx) => {
      const x = (gX + wIdx * step).toFixed(1);
      const y = (gY + dIdx * step).toFixed(1);
      const lvl = levelToIndex(d.contributionLevel);
      const baseColor = theme.squares[lvl];
      const baseDelay = (wIdx * 0.015 + dIdx * 0.01).toFixed(3);

      calSvg += `<rect class="cal" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${baseColor}" style="animation-delay:${baseDelay}s"/>`;

      if (longestDates.has(d.date)) {
        const sIdx = longestDates.get(d.date);
        const sDelay = (0.95 + sIdx * 0.045).toFixed(3);
        calSvg += `<rect class="streakHit" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${theme.accent}" stroke="${theme.text}" stroke-width="1" style="animation-delay:${sDelay}s"/>`;
      }
    });
  });

  // Less -> More legend under the calendar
  const legY = gY + 7 * step + 22;
  let legendRow = `<text x="${gX}" y="${legY + 10}" font-size="11" font-weight="400" fill="${theme.secondary}">Less</text>`;
  for (let i = 0; i < 5; i++) {
    legendRow += `<rect x="${gX + 36 + i * 16}" y="${legY}" width="12" height="12" rx="2.5" fill="${theme.squares[i]}"/>`;
  }
  legendRow += `<text x="${gX + 122}" y="${legY + 10}" font-size="11" font-weight="400" fill="${theme.secondary}">More</text>`;

  const statsX = 946;
  const boxW = 296;
  const boxShadow = theme.mode === 'light' ? '#DFC2BA' : '#080304';
  const statItems = [
    {
      label: 'Total Contributions',
      value: `${streaks.total}`,
      sub: weeks.length ? `${formatDateShort(weeks[0].contributionDays[0]?.date)} – Present` : 'Past year',
    },
    {
      label: 'Current Streak',
      value: `${streaks.current.length} days`,
      sub: streaks.current.length ? `${formatDateShort(streaks.current.start)} – ${formatDateShort(streaks.current.end)}` : 'No active streak',
    },
    {
      label: 'Longest Streak',
      value: `${streaks.longest.length} days`,
      sub: streaks.longest.length ? `${formatDateShort(streaks.longest.start)} – ${formatDateShort(streaks.longest.end)}` : '—',
    },
  ];

  let statsSvg = '';
  let allText = 'CONTRIBUTION STREAK Sample data Less More ';
  statItems.forEach((st, idx) => {
    const sy = 68 + idx * 66;
    allText += `${st.label} ${st.value} ${st.sub} `;
    statsSvg += `<g transform="translate(${statsX}, ${sy})"><g class="sbox" style="animation-delay:${(0.2 + idx * 0.14).toFixed(2)}s">
      <rect x="2" y="3" width="${boxW}" height="56" rx="9" fill="${boxShadow}"/>
      <rect x="0" y="0" width="${boxW}" height="56" rx="9" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <text x="14" y="22" font-size="11" font-weight="700" fill="${theme.secondary}">${escXml(st.label)}</text>
      <text x="14" y="42" font-size="11" font-weight="400" fill="${theme.secondary}">${escXml(st.sub)}</text>
      <text x="${boxW - 14}" y="35" text-anchor="end" font-size="18" font-weight="700" fill="${idx === 2 ? theme.accent : theme.text}">${escXml(st.value)}</text>
    </g></g>`;
  });

  const css = `
    .cal { opacity: 1; transform: scale(1); transform-box: fill-box; transform-origin: center; animation: calIn 13s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .streakHit { opacity: 1; transform: scale(1); transform-box: fill-box; transform-origin: center; animation: hitIn 13s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .sbox { opacity: 1; animation: sboxIn 13s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .scan { animation: scanX 7.5s ease-in-out infinite; }
    @keyframes scanX {
      0% { opacity: 0; transform: translateX(0); }
      10% { opacity: 0.55; }
      90% { opacity: 0.55; transform: translateX(${Math.max(0, Math.min(weeks.length, 53) * step - 28)}px); }
      100% { opacity: 0; transform: translateX(${Math.max(0, Math.min(weeks.length, 53) * step - 28)}px); }
    }
    @keyframes calIn {
      0% { opacity: 0; transform: scale(0.2); }
      8% { opacity: 1; transform: scale(1); }
      34% { opacity: 1; transform: scale(1); }
      42% { opacity: 1; transform: scale(1.16); }
      50%, 88% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.2); }
    }
    @keyframes hitIn {
      0%, 4% { opacity: 0; transform: scale(0.3); }
      10% { opacity: 1; transform: scale(1.28); }
      16% { opacity: 1; transform: scale(1); }
      32% { opacity: 1; transform: scale(1.2); }
      40% { opacity: 1; transform: scale(1); }
      56% { opacity: 1; transform: scale(1.16); }
      64%, 88% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.3); }
    }
    @keyframes sboxIn {
      0% { opacity: 0; transform: translateX(12px); }
      8%, 88% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(12px); }
    }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <text x="36" y="42" font-size="14" font-weight="700" fill="${theme.secondary}">CONTRIBUTION STREAK</text>
    ${data.isSample ? sampleBadge(W - 134, 24, theme) : ''}
    <defs>
      <clipPath id="calClip"><rect x="${gX}" y="${gY - 2}" width="${Math.min(weeks.length, 53) * step}" height="${7 * step}"/></clipPath>
    </defs>
    <g clip-path="url(#calClip)">
      ${calSvg}
      <rect class="scan" x="${gX}" y="${gY}" width="26" height="${7 * step - gap}" fill="${theme.shimmer}"/>
    </g>
    ${legendRow}
    ${statsSvg}
  `;

  return wrapSvg({
    width: W,
    height: H,
    label: 'Contribution Streak',
    css,
    body,
    textForFont: allText,
  });
}

// ---------------------------------------------------------------------------
// 7. PROJECTS HEADING (1280 x 68) + 4 PROJECT CARDS (630 x 214)
// ---------------------------------------------------------------------------
async function renderProjectsHeading(theme) {
  const W = 1280;
  const H = 68;
  let squares = '';
  for (let i = 0; i < 8; i++) {
    const shade = theme.squares[i % 5];
    squares += `<rect class="psq" x="${W - 182 + i * 18}" y="26" width="14" height="14" rx="3" fill="${shade}" style="animation-delay:${(i * 0.06).toFixed(2)}s"/>`;
  }

  const css = `
    .psq { opacity: 1; transform: scale(1); transform-box: fill-box; transform-origin: center; animation: pPop 11s ease-out infinite both; }
    @keyframes pPop {
      0% { opacity: 0; transform: scale(0.2); }
      10% { opacity: 1; transform: scale(1); }
      28% { opacity: 1; transform: scale(1.2); }
      40% { opacity: 1; transform: scale(1); }
      58% { opacity: 1; transform: scale(1.16); }
      70%, 88% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.2); }
    }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <text x="36" y="39" font-size="14" font-weight="700" fill="${theme.secondary}">FEATURED PROJECTS</text>
    ${squares}
  `;

  return wrapSvg({
    width: W,
    height: H,
    label: 'Featured Projects',
    css,
    body,
    textForFont: 'FEATURED PROJECTS',
  });
}

async function renderProjectCard(project, idx, theme) {
  const W = 630;
  const H = 214;
  const lines = wrapText(project.description, 56).slice(0, 2);
  const tags = (project.tags || []).slice(0, 3);
  const pillShadow = theme.mode === 'light' ? '#DFC2BA' : '#080304';

  let tagsSvg = '';
  let tagX = W - 30;
  let allText = `${project.name} ${lines.join(' ')} ${project.language} `;

  for (let i = tags.length - 1; i >= 0; i--) {
    const tag = tags[i];
    allText += tag + ' ';
    const pillW = Math.max(54, tag.length * 8 + 20);
    tagX -= pillW;
    tagsSvg += `<g class="ptag" style="animation-delay:${(0.25 + i * 0.08).toFixed(2)}s">
      <rect x="${tagX + 1}" y="158" width="${pillW}" height="24" rx="6" fill="${pillShadow}"/>
      <rect x="${tagX}" y="156" width="${pillW}" height="24" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <text x="${tagX + pillW / 2}" y="172" text-anchor="middle" font-size="11" font-weight="700" fill="${theme.secondary}">${escXml(tag)}</text>
    </g>`;
    tagX -= 8;
  }

  const descSvg = lines
    .map(
      (line, lIdx) =>
        `<text x="28" y="${96 + lIdx * 24}" font-size="14" font-weight="400" fill="${theme.secondary}">${escXml(line)}</text>`
    )
    .join('\n    ');

  const css = `
    .pcard { opacity: 1; transform: perspective(700px) rotateX(0deg) translateY(0); transform-box: fill-box; transform-origin: center; animation: pIn 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .ptag { opacity: 1; transform: scale(1); transform-box: fill-box; transform-origin: center; animation: tagPop 12s ease-out infinite both; }
    .sheen { opacity: 0; animation: cardGlint 5.8s ease-in-out infinite; }
    @keyframes pIn {
      0% { opacity: 0; transform: perspective(700px) rotateX(12deg) translateY(10px); }
      8% { opacity: 1; transform: perspective(700px) rotateX(-2deg) translateY(0); }
      14%, 40% { opacity: 1; transform: perspective(700px) rotateX(0deg) translateY(0); }
      48% { opacity: 1; transform: perspective(700px) rotateX(0deg) translateY(-3px); }
      56%, 88% { opacity: 1; transform: perspective(700px) rotateX(0deg) translateY(0); }
      94%, 100% { opacity: 0; transform: perspective(700px) rotateX(-10deg) translateY(10px); }
    }
    @keyframes cardGlint {
      0%, 58% { opacity: 0; transform: translateX(0); }
      68% { opacity: 0.55; }
      86%, 100% { opacity: 0; transform: translateX(${W + 40}px); }
    }
    @keyframes tagPop {
      0% { opacity: 0; transform: scale(0.5); }
      8%, 88% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.5); }
    }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <defs>
      <clipPath id="cardSheen"><rect x="6" y="6" width="${W - 14}" height="${H - 14}" rx="12"/></clipPath>
    </defs>
    <g class="pcard" style="animation-delay:${(idx * 0.12).toFixed(2)}s">
      <g clip-path="url(#cardSheen)">
        <rect class="sheen" x="-70" y="0" width="54" height="${H}" fill="${theme.shimmer}" style="animation-delay:${(idx * 0.35).toFixed(2)}s"/>
      </g>
      <rect x="28" y="34" width="14" height="14" rx="3.5" fill="${theme.accent}"/>
      <circle class="ping" cx="35" cy="41" r="7" fill="none" stroke="${theme.accent}" stroke-width="1.4"/>
      <text x="52" y="47" font-size="17" font-weight="700" fill="${theme.text}">${escXml(project.name)}</text>
      ${descSvg}
      <rect x="28" y="162" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
      <text x="48" y="173" font-size="13" font-weight="700" fill="${theme.text}">${escXml(project.language || 'Code')}</text>
      ${tagsSvg}
    </g>
  `;

  return wrapSvg({
    width: W,
    height: H,
    label: `Project: ${project.name}`,
    css,
    body,
    textForFont: allText,
  });
}

// ---------------------------------------------------------------------------
// 8. LINK BUTTONS (302 x 88) — 3D keycap button
// ---------------------------------------------------------------------------
async function renderLinkCard(link, idx, theme) {
  const W = 302;
  const H = 88;
  const iconContent = getIconSvgContent(link.icon || link.label, theme.text);
  const allText = `${link.label} ${link.handle}`;
  const keyShadow = theme.mode === 'light' ? '#DFC2BA' : '#080304';

  const css = `
    .lbtn { opacity: 1; transform: perspective(500px) rotateX(0deg) translateY(0); transform-box: fill-box; transform-origin: center; animation: btnIn 11s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .lsq { opacity: 1; transform: scale(1); transform-box: fill-box; transform-origin: center; animation: lsqPop 11s ease-out infinite both; }
    @keyframes btnIn {
      0% { opacity: 0; transform: perspective(500px) rotateX(20deg) translateY(8px); }
      8%, 88% { opacity: 1; transform: perspective(500px) rotateX(0deg) translateY(0); }
      94%, 100% { opacity: 0; transform: perspective(500px) rotateX(-15deg) translateY(8px); }
    }
    .sheen { opacity: 0; animation: cardGlint 5.2s ease-in-out infinite; }
    @keyframes lsqPop {
      0% { opacity: 0; transform: scale(0.2); }
      10% { opacity: 1; transform: scale(1); }
      30% { opacity: 1; transform: scale(1.45); }
      42% { opacity: 1; transform: scale(1); }
      62% { opacity: 1; transform: scale(1.3); }
      74%, 88% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.2); }
    }
    @keyframes cardGlint {
      0%, 60% { opacity: 0; transform: translateX(0); }
      70% { opacity: 0.6; }
      88%, 100% { opacity: 0; transform: translateX(${W + 20}px); }
    }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <g class="lbtn" style="animation-delay:${(idx * 0.1).toFixed(2)}s">
      <rect class="sheen" x="-28" y="8" width="18" height="72" fill="${theme.shimmer}" style="animation-delay:${(idx * 0.4).toFixed(2)}s"/>
      <rect x="20" y="23" width="44" height="44" rx="10" fill="${keyShadow}"/>
      <rect x="18" y="20" width="44" height="44" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <svg x="28" y="30" width="24" height="24" viewBox="0 0 24 24">${iconContent}</svg>
      <text x="76" y="38" font-size="14" font-weight="700" fill="${theme.text}">${escXml(link.label)}</text>
      <text x="76" y="57" font-size="12" font-weight="400" fill="${theme.secondary}">${escXml(link.handle)}</text>
      <rect class="lsq" x="${W - 28}" y="15" width="10" height="10" rx="2.5" fill="${theme.accent}" style="animation-delay:${(0.2 + idx * 0.1).toFixed(2)}s"/>
    </g>
  `;

  return wrapSvg({
    width: W,
    height: H,
    label: `${link.label}: ${link.handle}`,
    css,
    body,
    textForFont: allText,
  });
}

// ---------------------------------------------------------------------------
// 9. FOOTER CARD (1280 x 92) — git push origin main + centered square progress bar
// ---------------------------------------------------------------------------
async function renderFooter(theme) {
  const W = 1280;
  const H = 92;
  const totalSquares = 32;
  const sqSize = 14;
  const sqGap = 4;
  const barW = totalSquares * (sqSize + sqGap) - sqGap;
  const barX = Math.round((W - barW) / 2);
  const barY = 38;

  let barSvg = '';
  for (let i = 0; i < totalSquares; i++) {
    const x = barX + i * (sqSize + sqGap);
    const shade = theme.squares[1 + (i % 4)];
    const delay = (0.1 + i * 0.045).toFixed(3);
    barSvg += `<rect x="${x}" y="${barY}" width="${sqSize}" height="${sqSize}" rx="3" fill="${theme.squares[0]}"/>`;
    barSvg += `<rect class="fbar" x="${x}" y="${barY}" width="${sqSize}" height="${sqSize}" rx="3" fill="${shade}" style="animation-delay:${delay}s"/>`;
  }

  const css = `
    .fbar { opacity: 1; transform: scale(1); transform-box: fill-box; transform-origin: center; animation: barFill 11s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .done { opacity: 1; animation: doneIn 11s ease-out infinite both; }
    @keyframes barFill {
      0% { opacity: 0; transform: scale(0.2); }
      8% { opacity: 1; transform: scale(1); }
      42% { opacity: 1; transform: scale(1); }
      50% { opacity: 1; transform: scale(1.22); }
      58%, 88% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.2); }
    }
    @keyframes doneIn {
      0%, 14% { opacity: 0; transform: translateX(8px); }
      20%, 88% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(8px); }
    }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <text x="36" y="50" font-size="14" font-weight="700" fill="${theme.text}">$ git push origin main</text>
    <rect class="caret" x="226" y="38" width="8" height="16" rx="1.5" fill="${theme.accent}"/>
    ${barSvg}
    <text class="done" x="${W - 38}" y="50" text-anchor="end" font-size="14" font-weight="700" fill="${theme.accent}">Everything up-to-date</text>
  `;

  return wrapSvg({
    width: W,
    height: H,
    label: 'git push origin main — Everything up-to-date',
    css,
    body,
    textForFont: '$ git push origin main Everything up-to-date',
  });
}

// ---------------------------------------------------------------------------
// README GENERATOR
// ---------------------------------------------------------------------------
function pictureTag(name, alt, width) {
  return `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg" />
  <img src="profile/cards/${name}-light.svg" alt="${escXml(alt)}" width="${width}" />
</picture>`;
}

function buildReadme(config) {
  const projects = (config.projects || []).slice(0, 4);
  const links = (config.links || []).slice(0, 4);

  const projectRows = [];
  for (let i = 0; i < projects.length; i += 2) {
    const pair = projects.slice(i, i + 2).map((p, offset) => {
      const idx = i + offset + 1;
      return `<a href="${p.url}">\n${pictureTag(`project-${idx}`, `${p.name} — ${p.description}`, '49%')}\n</a>`;
    });
    projectRows.push(`<p align="center">\n${pair.join('\n')}\n</p>`);
  }

  const linkRow = links
    .map((l, idx) => `<a href="${l.url}">\n${pictureTag(`link-${idx + 1}`, `${l.label}: ${l.handle}`, '23%')}\n</a>`)
    .join('\n');

  return `<p align="center">
${pictureTag('header', `${config.shortName || config.username} — ${config.role}`, '100%')}
</p>

<p align="center">
${pictureTag('about', 'About me git log graph', '100%')}
</p>

<p align="center">
${pictureTag('stack', 'Tech Stack', '100%')}
</p>

<p align="center">
${pictureTag('stats', 'GitHub Stats', '49%')}
${pictureTag('languages', 'Top Languages', '49%')}
</p>

<p align="center">
${pictureTag('streak', 'Contribution Streak', '100%')}
</p>

<p align="center">
${pictureTag('projects-heading', 'Featured Projects', '100%')}
</p>

${projectRows.join('\n\n')}

<p align="center">
${linkRow}
</p>

<p align="center">
${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%')}
</p>
`;
}

async function main() {
  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));

  let githubData;
  try {
    await access(DATA_PATH);
    githubData = JSON.parse(await readFile(DATA_PATH, 'utf8'));
    githubData.isSample = false;
    console.log('Using fetched GitHub data from profile/data/github.json');
  } catch {
    githubData = buildSampleGithubData(config.username);
    console.log('No profile/data/github.json found — rendering with Sample data.');
  }

  const photoPath = resolve(ROOT, config.photo || 'profile/photo.jpg');
  const photoGridLight = await photoToGrid(photoPath, 40);
  const photoDataUri = await photoToBase64Uri(photoPath, 340);

  await mkdir(CARDS_DIR, { recursive: true });

  const renders = [];
  for (const mode of ['light', 'dark']) {
    const theme = THEMES[mode];
    renders.push([`header-${mode}.svg`, await renderHeader(config, photoGridLight, photoDataUri, theme)]);
    renders.push([`about-${mode}.svg`, await renderAbout(config, theme)]);
    renders.push([`stack-${mode}.svg`, await renderStack(config, theme)]);
    renders.push([`stats-${mode}.svg`, await renderStats(githubData, theme)]);
    renders.push([`languages-${mode}.svg`, await renderLanguages(githubData, theme)]);
    renders.push([`streak-${mode}.svg`, await renderStreak(githubData, theme)]);
    renders.push([`projects-heading-${mode}.svg`, await renderProjectsHeading(theme)]);

    const projects = (config.projects || []).slice(0, 4);
    for (let i = 0; i < projects.length; i++) {
      renders.push([`project-${i + 1}-${mode}.svg`, await renderProjectCard(projects[i], i, theme)]);
    }

    const links = (config.links || []).slice(0, 4);
    for (let i = 0; i < links.length; i++) {
      renders.push([`link-${i + 1}-${mode}.svg`, await renderLinkCard(links[i], i, theme)]);
    }

    renders.push([`footer-${mode}.svg`, await renderFooter(theme)]);
  }

  for (const [filename, svg] of renders) {
    await writeFile(resolve(CARDS_DIR, filename), svg, 'utf8');
  }

  await writeFile(README_PATH, buildReadme(config), 'utf8');
  console.log(`Rendered ${renders.length} SVG cards to profile/cards/ and updated README.md.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
