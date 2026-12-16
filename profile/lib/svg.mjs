import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import subsetFont from 'subset-font';
import { accent } from './theme.mjs';

const require = createRequire(import.meta.url);
const fontFile = (weight) =>
  require.resolve(`@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${weight}-normal.woff2`);

const fontCache = new Map();
async function fontBuffer(weight) {
  if (!fontCache.has(weight)) fontCache.set(weight, await readFile(fontFile(weight)));
  return fontCache.get(weight);
}

export const FONT = "'JBM', ui-monospace, SFMono-Regular, Menlo, monospace";

export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const unesc = (s) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

// Every character drawn in a <text>, so the embedded font holds only those glyphs.
function usedChars(body, weightMatcher) {
  const out = new Set(' ');
  for (const m of body.matchAll(/<text([^>]*)>([\s\S]*?)<\/text>/g)) {
    if (!weightMatcher(m[1])) continue;
    for (const ch of unesc(m[2].replace(/<[^>]+>/g, ''))) out.add(ch);
  }
  return [...out].join('');
}

async function fontFaces(body) {
  const isBold = (attrs) => /font-weight="700"|class="[^"]*\bb\b/.test(attrs);
  const faces = [];
  for (const [weight, match] of [
    [400, (a) => !isBold(a)],
    [700, isBold],
  ]) {
    const chars = usedChars(body, match);
    if (chars.trim().length === 0) continue;
    const woff2 = await subsetFont(await fontBuffer(weight), chars, { targetFormat: 'woff2' });
    faces.push(
      `@font-face{font-family:'JBM';font-weight:${weight};src:url(data:font/woff2;base64,${woff2.toString('base64')}) format('woff2')}`,
    );
  }
  return faces.join('');
}

// Shared animation classes. Every animated element carries `a`, a keyframe class
// and a delay class; the delay classes are written once per card.
export class Timeline {
  constructor(period) {
    this.period = period;
    this.delays = new Set();
    this.keyframes = [];
  }

  delay(seconds) {
    const q = Math.max(0, Math.round(seconds * 20));
    this.delays.add(q);
    return `q${q}`;
  }

  cls(name, seconds) {
    return `a ${name} ${this.delay(seconds)}`;
  }

  // Pop in, hold, clear. Percentages are of the card's period.
  addPop(name, { from = 'opacity:0;transform:scale(.2)', to = 'opacity:1;transform:scale(1)', inSec = 0.35, holdUntil = 0.86, outSec = 0.6 } = {}) {
    const p = (s) => ((s / this.period) * 100).toFixed(2);
    const inPct = p(inSec);
    const outPct = (holdUntil * 100 + (outSec / this.period) * 100).toFixed(2);
    this.keyframes.push(
      `@keyframes ${name}{0%{${from}}${inPct}%{${to}}${(holdUntil * 100).toFixed(2)}%{${to}}${outPct}%,100%{${from}}}`,
      `.${name}{animation-name:${name}}`,
    );
    return name;
  }

  add(css) {
    this.keyframes.push(css);
  }

  css() {
    const delays = [...this.delays]
      .sort((a, b) => a - b)
      .map((q) => `.q${q}{animation-delay:${(q / 20).toFixed(2)}s}`)
      .join('');
    return [
      `.a{animation-duration:${this.period}s;animation-iteration-count:infinite;animation-fill-mode:both;animation-timing-function:cubic-bezier(.2,.8,.2,1);transform-box:fill-box;transform-origin:center}`,
      ...this.keyframes,
      delays,
      '@media (prefers-reduced-motion:reduce){.a{animation:none!important}}',
    ].join('');
  }
}

export function sampleBadge(theme, x, y) {
  const w = 104;
  return `<g><rect x="${x - w}" y="${y}" width="${w}" height="22" rx="5" fill="none" stroke="${theme.border}"/><text x="${x - w / 2}" y="${y + 15}" text-anchor="middle" font-size="12" fill="${theme.muted}">Sample data</text></g>`;
}

export function titleRow(theme, { x = 32, y = 44, title, command }) {
  return (
    `<rect x="${x}" y="${y - 11}" width="11" height="11" rx="2" fill="${accent(theme)}"/>` +
    `<text x="${x + 20}" y="${y}" font-size="16" font-weight="700" fill="${theme.text}">${esc(title)}</text>` +
    (command
      ? `<text x="${x + 20 + (title.length + 2) * 9.6}" y="${y}" font-size="14" fill="${theme.muted}">${esc(command)}</text>`
      : '')
  );
}

export async function card({ width, height, theme, timeline, body, label }) {
  const faces = await fontFaces(body);
  const css = `${faces}text{font-family:${FONT}}${timeline ? timeline.css() : ''}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">` +
    `<title>${esc(label)}</title>` +
    `<style>${css}</style>` +
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="14" fill="${theme.card}" stroke="${theme.border}"/>` +
    body +
    `</svg>`
  );
}
