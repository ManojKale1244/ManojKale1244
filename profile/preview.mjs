import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CONFIG_PATH = resolve(__dirname, 'config.json');
const PORT = Number(process.env.PORT || 4321);

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function tile(inner, width, delay) {
  return `<div class="tile" style="width:${width};--d:${delay}s"><div class="tilt">${inner}<span class="glint" aria-hidden="true"></span></div></div>`;
}

function renderStackHtml(mode, config) {
  const projects = (config.projects || []).slice(0, 4);
  const links = (config.links || []).slice(0, 4);
  let delay = 0.05;
  const nextDelay = () => (delay += 0.06).toFixed(2);

  const projectRows = [];
  for (let i = 0; i < projects.length; i += 2) {
    const pair = projects
      .slice(i, i + 2)
      .map((p, off) => {
        const n = i + off + 1;
        return tile(
          `<a href="${esc(p.url)}" target="_blank" rel="noreferrer"><img src="/profile/cards/project-${n}-${mode}.svg" alt="${esc(p.name)}" /></a>`,
          '49%',
          nextDelay()
        );
      })
      .join('\n');
    projectRows.push(`<div class="row">${pair}</div>`);
  }

  const linkRow = links
    .map((l, idx) =>
      tile(
        `<a href="${esc(l.url)}" target="_blank" rel="noreferrer"><img src="/profile/cards/link-${idx + 1}-${mode}.svg" alt="${esc(l.label)}" /></a>`,
        'calc((100% - 28px) / 3)',
        nextDelay()
      )
    )
    .join('\n');

  const img = (name, alt, width) =>
    tile(`<img src="/profile/cards/${name}-${mode}.svg" alt="${esc(alt)}" />`, width, nextDelay());

  return `
    <div class="row">${img('header', 'Header', '100%')}</div>
    <div class="row">${img('about', 'About', '100%')}</div>
    <div class="row">${img('stack', 'Tech stack', '100%')}</div>
    <div class="row">
      ${img('stats', 'GitHub stats', '49%')}
      ${img('languages', 'Top languages', '49%')}
    </div>
    <div class="row">${img('streak', 'Contribution streak', '100%')}</div>
    <div class="row">${img('projects-heading', 'Featured projects', '100%')}</div>
    ${projectRows.join('\n')}
    <div class="row">${linkRow}</div>
    <div class="row">${img('footer', 'Footer', '100%')}</div>
  `;
}

function buildHtml(config) {
  const name = esc(config.shortName || config.username);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(config.username)} — Profile preview</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; min-height: 100%; }
    body {
      font-family: "Segoe UI", ui-sans-serif, system-ui, sans-serif;
      background: #070405;
      color: #fbf3ec;
    }
    .bar {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      gap: 16px;
      align-items: center;
      justify-content: space-between;
      padding: 14px 22px;
      background: rgba(12, 6, 7, 0.82);
      border-bottom: 1px solid rgba(225, 20, 26, 0.28);
      backdrop-filter: blur(16px);
    }
    .brand { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .brand strong { letter-spacing: 0.18em; font-size: 13px; }
    .brand span { color: #a98f8b; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .switch { display: flex; padding: 4px; border-radius: 999px; background: #1a0d0e; border: 1px solid #3a1c1e; }
    .switch button {
      border: 0;
      background: transparent;
      color: #a98f8b;
      border-radius: 999px;
      padding: 8px 16px;
      font-weight: 700;
      cursor: pointer;
    }
    .switch button.active { background: #e1141a; color: #fff; }
    .stage {
      position: relative;
      display: flex;
      justify-content: center;
      padding: 36px 16px 80px;
      min-height: calc(100vh - 64px);
      overflow: hidden;
    }
    .stage::before {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
      background:
        radial-gradient(520px circle at var(--sx, 50%) var(--sy, 20%), rgba(225, 20, 26, 0.22), transparent 58%),
        linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
      background-size: auto, 48px 48px, 48px 48px;
    }
    .stage.light { background: #f6efe9; color: #1e0b0c; }
    .stage.light::before {
      background:
        radial-gradient(520px circle at var(--sx, 50%) var(--sy, 20%), rgba(225, 20, 26, 0.14), transparent 58%),
        linear-gradient(rgba(120, 40, 40, 0.05) 1px, transparent 1px),
        linear-gradient(90deg, rgba(120, 40, 40, 0.05) 1px, transparent 1px);
      background-size: auto, 48px 48px, 48px 48px;
    }
    .stage.dark { background: #070405; }
    .readme {
      position: relative;
      width: 100%;
      max-width: 960px;
      padding: 22px;
      border-radius: 22px;
      border: 1px solid rgba(225, 20, 26, 0.22);
      background: rgba(10, 5, 6, 0.72);
      box-shadow: 0 30px 80px rgba(0, 0, 0, 0.35);
    }
    .stage.light .readme {
      background: rgba(255, 250, 247, 0.86);
      border-color: #ead3cc;
      box-shadow: 0 24px 60px rgba(90, 20, 20, 0.08);
    }
    .row { display: flex; flex-wrap: wrap; justify-content: center; gap: 14px; margin-bottom: 14px; }
    .tile {
      position: relative;
      animation: rise 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
      animation-delay: var(--d, 0s);
    }
    .tilt {
      position: relative;
      height: 100%;
      border-radius: 16px;
      transform: perspective(900px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)) translateY(var(--lift, 0px));
      transition: transform 0.18s ease-out, box-shadow 0.35s ease;
    }
    .tile:hover { --lift: -8px; z-index: 3; }
    .stage.dark .tile:hover .tilt { box-shadow: 0 18px 40px rgba(225, 20, 26, 0.22); }
    .stage.light .tile:hover .tilt { box-shadow: 0 16px 36px rgba(120, 30, 30, 0.14); }
    .tile a { display: block; border-radius: inherit; }
    .tile img { width: 100%; height: auto; display: block; border-radius: 16px; }
    .glint {
      position: absolute;
      inset: 0;
      border-radius: inherit;
      pointer-events: none;
      opacity: 0;
      background: radial-gradient(280px circle at var(--mx, 50%) var(--my, 0%), rgba(255,255,255,0.34), transparent 42%);
      transition: opacity 0.25s ease;
    }
    .tile:hover .glint { opacity: 1; }
    .tile:focus-within { outline: 2px solid #e1141a; outline-offset: 3px; }
    @keyframes rise {
      from { opacity: 0; translate: 0 18px; scale: 0.985; }
      to { opacity: 1; translate: 0 0; scale: 1; }
    }
    @media (prefers-reduced-motion: reduce) {
      .tile, .glint, .stage::before { animation: none !important; transition: none !important; }
    }
    @media (max-width: 720px) {
      .bar { flex-direction: column; align-items: stretch; }
      .tile { width: 100% !important; }
    }
  </style>
</head>
<body>
  <div class="bar">
    <div class="brand">
      <strong>${name}</strong>
      <span id="typed"></span>
    </div>
    <div class="switch" role="group" aria-label="Color mode">
      <button id="btn-dark" class="active" type="button">Dark</button>
      <button id="btn-light" type="button">Light</button>
    </div>
  </div>
  <div id="stage" class="stage dark">
    <div id="readme-dark" class="readme">${renderStackHtml('dark', config)}</div>
    <div id="readme-light" class="readme" hidden>${renderStackHtml('light', config)}</div>
  </div>
  <script>
    const line = ${JSON.stringify([config.role, config.location, '@' + config.username].filter(Boolean).join('  ·  '))};
    const typed = document.getElementById('typed');
    const stage = document.getElementById('stage');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let mode = 'dark';

    function setMode(next) {
      mode = next;
      stage.className = 'stage ' + mode;
      document.getElementById('readme-dark').hidden = mode !== 'dark';
      document.getElementById('readme-light').hidden = mode !== 'light';
      document.getElementById('btn-dark').classList.toggle('active', mode === 'dark');
      document.getElementById('btn-light').classList.toggle('active', mode === 'light');
    }

    document.getElementById('btn-dark').addEventListener('click', () => setMode('dark'));
    document.getElementById('btn-light').addEventListener('click', () => setMode('light'));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'd' || event.key === 'D') setMode('dark');
      if (event.key === 'l' || event.key === 'L') setMode('light');
    });

    if (reduce) {
      typed.textContent = line;
    } else {
      let i = 0;
      const tick = () => {
        typed.textContent = line.slice(0, i);
        if (i <= line.length) {
          i += 1;
          setTimeout(tick, i < 8 ? 48 : 22);
        }
      };
      tick();
    }

    stage.addEventListener('pointermove', (event) => {
      const bounds = stage.getBoundingClientRect();
      stage.style.setProperty('--sx', (event.clientX - bounds.left) + 'px');
      stage.style.setProperty('--sy', (event.clientY - bounds.top) + 'px');
      const card = event.target.closest('.tile');
      document.querySelectorAll('.tile').forEach((tile) => {
        if (tile !== card) {
          tile.style.setProperty('--rx', '0deg');
          tile.style.setProperty('--ry', '0deg');
        }
      });
      if (!card || reduce) return;
      const box = card.getBoundingClientRect();
      const px = (event.clientX - box.left) / box.width;
      const py = (event.clientY - box.top) / box.height;
      card.style.setProperty('--ry', ((px - 0.5) * 8).toFixed(2) + 'deg');
      card.style.setProperty('--rx', ((0.5 - py) * 6).toFixed(2) + 'deg');
      card.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
      card.style.setProperty('--my', (py * 100).toFixed(1) + '%');
    });

    stage.addEventListener('pointerleave', () => {
      document.querySelectorAll('.tile').forEach((tile) => {
        tile.style.setProperty('--rx', '0deg');
        tile.style.setProperty('--ry', '0deg');
      });
    });
  </script>
</body>
</html>`;
}

const server = createServer(async (req, res) => {
  try {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/' || urlPath === '/index.html') {
      const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(buildHtml(config));
      return;
    }
    if (urlPath.startsWith('/profile/cards/') && extname(urlPath) === '.svg') {
      const filePath = resolve(ROOT, urlPath.slice(1));
      const svg = await readFile(filePath, 'utf8');
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
      res.end(svg);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    res.writeHead(500);
    res.end(err.message);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}`);
});
