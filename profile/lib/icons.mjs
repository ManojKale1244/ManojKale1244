import * as si from 'simple-icons';

const ALIASES = {
  react: 'siReact',
  'node.js': 'siNodedotjs',
  nodejs: 'siNodedotjs',
  express: 'siExpress',
  'express.js': 'siExpress',
  mongodb: 'siMongodb',
  'next.js': 'siNextdotjs',
  nextjs: 'siNextdotjs',
  typescript: 'siTypescript',
  'tailwind css': 'siTailwindcss',
  tailwind: 'siTailwindcss',
  tailwindcss: 'siTailwindcss',
  javascript: 'siJavascript',
  java: 'siOpenjdk',
  c: 'siC',
  html5: 'siHtml5',
  html: 'siHtml5',
  css3: 'siCss',
  css: 'siCss',
  mysql: 'siMysql',
  git: 'siGit',
  docker: 'siDocker',
  instagram: 'siInstagram',
  github: 'siGithub',
  python: 'siPython',
  postgresql: 'siPostgresql',
  postgres: 'siPostgresql',
  redis: 'siRedis',
  graphql: 'siGraphql',
  vite: 'siVite',
  prisma: 'siPrisma',
  linux: 'siLinux',
  vercel: 'siVercel',
  firebase: 'siFirebase',
  rust: 'siRust',
  go: 'siGo',
  'c++': 'siCplusplus',
};

const LINE_ICONS = {
  aws: `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 15.5a4 4 0 0 1-.4-7.98A5.5 5.5 0 0 1 16.8 6.5a3.5 3.5 0 0 1 .7 6.93"/><path d="M5 18.5c3.8 2 10.2 2 14 0"/><path d="M16.5 17.5l2.5 1-1.2 2.3"/></g>`,
  linkedin: `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 11v5"/><path d="M8 8v.01"/><path d="M12 16v-5"/><path d="M16 16v-3a2 2 0 0 0-4 0"/></g>`,
  email: `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></g>`,
  default: `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="m9 9-2.5 3L9 15"/><path d="m15 9 2.5 3-2.5 3"/><path d="m12.8 8.5-1.6 7"/></g>`,
};

/**
 * Returns an SVG fragment (inside a 24x24 viewBox) for the given tool/platform name.
 * Uses simple-icons when available, otherwise falls back to a clean line icon.
 */
export function getIconSvgContent(name, color) {
  const key = String(name || '').trim().toLowerCase();
  const siName = ALIASES[key] ?? `si${key.replace(/[^a-z0-9]/g, '').replace(/^[a-z]/, (c) => c.toUpperCase())}`;
  const icon = si[siName];
  if (icon?.path) {
    return `<path d="${icon.path}" fill="${color}"/>`;
  }
  const line = LINE_ICONS[key] ?? LINE_ICONS.default;
  return `<g color="${color}">${line}</g>`;
}
