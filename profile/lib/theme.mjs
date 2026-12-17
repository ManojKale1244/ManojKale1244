export const THEMES = {
  light: {
    mode: 'light',
    card: '#FBF3EC',
    border: '#EAD3CC',
    text: '#1E0B0C',
    secondary: '#7A5E5A',
    squares: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
    accent: '#E1141A',
    accentSoft: '#F7C6BF',
    accentStrong: '#9A0B10',
    shimmer: 'rgba(255, 255, 255, 0.72)',
  },
  dark: {
    mode: 'dark',
    card: '#140A0B',
    border: '#2E1A1C',
    text: '#FBF3EC',
    secondary: '#A98F8B',
    squares: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
    accent: '#FF5A5E',
    accentSoft: '#5A0D12',
    accentStrong: '#E1141A',
    shimmer: 'rgba(255, 235, 235, 0.55)',
  },
};

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex([r, g, b]) {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function lerpColor(c1, c2, t) {
  const a = hexToRgb(c1);
  const b = hexToRgb(c2);
  return rgbToHex([
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ]);
}

/**
 * Build 7 shades from the 5 square stops (index 0 = background/empty, 1..6 = increasing intensity).
 * In light mode, darker shades represent darker facial features.
 * In dark mode, brighter shades represent lit facial features (flipped luminance).
 */
export function getSevenShades(theme) {
  const s = theme.squares; // 5 stops: empty -> full
  const stops = [0, 0.25, 0.5, 0.75, 1];
  const out = [];
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    let idx = 0;
    while (idx < stops.length - 2 && t > stops[idx + 1]) idx++;
    const localT = (t - stops[idx]) / (stops[idx + 1] - stops[idx]);
    out.push(lerpColor(s[idx], s[idx + 1], localT));
  }
  return out;
}

export function escXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
