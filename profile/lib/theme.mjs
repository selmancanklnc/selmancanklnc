// Colour palettes for the light and dark versions of every card.
// `squares` runs from empty to full, like GitHub's contribution graph.
export const THEMES = {
  light: {
    name: 'light',
    card: '#FBF3EC',
    border: '#EAD3CC',
    text: '#1E0B0C',
    muted: '#7A5E5A',
    squares: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
    glow: '#FFFFFF',
    // Portrait shades, empty to most ink, evenly spaced in lightness so facial detail survives.
    portrait: ['#F1E2DD', '#F9C9C2', '#F28F86', '#E8484B', '#E1141A', '#A80C12', '#5E070A'],
    portraitGamma: 1,
  },
  dark: {
    name: 'dark',
    card: '#140A0B',
    border: '#2E1A1C',
    text: '#FBF3EC',
    muted: '#A98F8B',
    squares: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
    glow: '#FFD9D6',
    // Empty to brightest; the top shade is a pale highlight so the lit side of the face reads.
    portrait: ['#24100F', '#4A0E12', '#7A1016', '#AD1219', '#E1141A', '#FF6064', '#FFB4B0'],
    portraitGamma: 1.3,
  },
};

export const accent = (theme) => theme.squares[3];
export const empty = (theme) => theme.squares[0];

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = (rgb) =>
  '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();

export const mix = (a, b, t) => {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex(x.map((v, i) => v + (y[i] - v) * t));
};

// `steps` colours spread evenly along the five squares of the theme.
export function ramp(theme, steps) {
  const stops = theme.squares;
  return Array.from({ length: steps }, (_, i) => {
    const pos = (i / (steps - 1)) * (stops.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(lo + 1, stops.length - 1);
    return mix(stops[lo], stops[hi], pos - lo);
  });
}

// Relative luminance, used to keep near-black or near-white logos readable.
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function readableOn(hex, theme) {
  const l = luminance(hex);
  if (theme.name === 'dark' && l < 0.06) return theme.text;
  if (theme.name === 'light' && l > 0.8) return theme.text;
  return hex;
}
