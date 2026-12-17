// Draws every card in light and dark into profile/cards/ and writes README.md.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { THEMES } from './lib/theme.mjs';
import { loadData } from './lib/data.mjs';
import {
  aboutCard,
  footerCard,
  headerCard,
  languagesCard,
  linkCard,
  projectCard,
  projectsHeadingCard,
  statsCard,
  stackCard,
  streakCard,
} from './lib/cards.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const cardsDir = join(here, 'cards');
const config = JSON.parse(await readFile(join(here, 'config.json'), 'utf8'));
const data = await loadData(join(here, 'data', 'github.json'), config.username);
// Counts measured once with private repositories included; the daily fetch only sees public ones.
if (config.pinned) {
  data.stats = { ...data.stats, ...config.pinned.stats };
  data.languages = config.pinned.languages ?? data.languages;
}

// The photo, cropped to the face, as a size x size grid of brightness values.
async function avatarGrid(size = 40) {
  const { file, crop, backgroundAbove } = config.avatar;
  const img = sharp(join(here, file));
  const meta = await img.metadata();
  const side = Math.min(meta.width, meta.height);
  const box = {
    left: Math.round(crop.left * meta.width),
    top: Math.round(crop.top * meta.height),
    width: Math.round(crop.size * side),
    height: Math.round(crop.size * side),
  };
  const face = await img.clone().extract(box).greyscale().toBuffer();
  // Colour, for telling the cream wall from sunlit skin: skin keeps a low blue channel however bright it is.
  const colour = await img.clone().extract(box).resize(size, size, { fit: 'cover' }).removeAlpha().raw().toBuffer();
  // Sharpened before shrinking, so eyes, nose and mouth keep an edge at 40x40.
  const detail = await sharp(face).sharpen({ sigma: 2 }).resize(size, size, { fit: 'cover', kernel: 'lanczos3' }).greyscale().raw().toBuffer();
  const values = Array.from({ length: size * size }, (_, k) => Math.min(colour[k * 3], colour[k * 3 + 1], colour[k * 3 + 2]) / 255);

  // Background: pale pixels (every channel high) reachable from the edges, so a bright forehead, lips or chin stay part of the face.
  const background = new Uint8Array(size * size);
  const queue = [];
  for (let i = 0; i < size; i++) {
    queue.push(i, (size - 1) * size + i, i * size, i * size + size - 1);
  }
  while (queue.length) {
    const k = queue.pop();
    if (background[k] || values[k] < backgroundAbove) continue;
    background[k] = 1;
    const r = Math.floor(k / size);
    const c = k % size;
    if (r > 0) queue.push(k - size);
    if (r < size - 1) queue.push(k + size);
    if (c > 0) queue.push(k - 1);
    if (c < size - 1) queue.push(k + 1);
  }

  // Brightness as rank among face pixels (histogram equalisation), so every shade gets used.
  const tones = [...detail].map((v) => v / 255);
  const sorted = tones.filter((_, k) => !background[k]).sort((a, b) => a - b);
  const rank = (v) => {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] < v) lo = mid + 1;
      else hi = mid;
    }
    return sorted.length ? lo / sorted.length : 0;
  };
  return {
    size,
    cells: tones.map((v, k) => ({ background: background[k] === 1, lum: rank(v) })),
  };
}

const grid = await avatarGrid();
const cards = [];
const add = (name, width, draw) => cards.push({ name, width, draw });

add('header', 'full', (theme) => headerCard({ theme, config, avatarGrid: grid }));
add('about', 'full', (theme) => aboutCard({ theme, config }));
add('stack', 'full', (theme) => stackCard({ theme, config }));
add('stats', 'half', (theme) => statsCard({ theme, data }));
add('languages', 'half', (theme) => languagesCard({ theme, data }));
add('streak', 'full', (theme) => streakCard({ theme, data }));
add('projects', 'full', (theme) => projectsHeadingCard({ theme, config }));
config.projects.forEach((project, index) =>
  add(`project-${index + 1}`, 'half', (theme) => projectCard({ theme, project, index })),
);
config.links.forEach((link, index) => add(`link-${index + 1}`, 'link', (theme) => linkCard({ theme, link, index })));
add('footer', 'full', (theme) => footerCard({ theme, config }));

await rm(cardsDir, { recursive: true, force: true });
await mkdir(cardsDir, { recursive: true });
const alt = {};
for (const c of cards) {
  for (const theme of Object.values(THEMES)) {
    const svg = await c.draw(theme);
    await writeFile(join(cardsDir, `${c.name}-${theme.name}.svg`), svg);
    alt[c.name] ??= svg.match(/<title>([\s\S]*?)<\/title>/)[1];
  }
}

const WIDTH = { full: '100%', half: '49%', link: '19%' };
const picture = (name, width) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" width="${WIDTH[width]}" alt="${alt[name]}"></picture>`;
const linked = (url, name, width) => `<a href="${url}">${picture(name, width)}</a>`;

const pairs = (items) => {
  const rows = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2).join('\n  '));
  return rows.map((r) => `<p align="center">\n  ${r}\n</p>`).join('\n\n');
};

const readme = [
  '<!-- Generated by profile/render.mjs from profile/config.json: edit the config, not this file. -->',
  '',
  `<p align="center">\n  ${picture('header', 'full')}\n</p>`,
  '',
  `<p align="center">\n  ${picture('about', 'full')}\n</p>`,
  '',
  `<p align="center">\n  ${picture('stack', 'full')}\n</p>`,
  '',
  pairs([picture('stats', 'half'), picture('languages', 'half')]),
  '',
  `<p align="center">\n  ${picture('streak', 'full')}\n</p>`,
  '',
  `<p align="center">\n  ${picture('projects', 'full')}\n</p>`,
  '',
  pairs(config.projects.map((p, i) => linked(p.url, `project-${i + 1}`, 'half'))),
  '',
  `<p align="center">\n  ${config.links.map((l, i) => linked(l.url, `link-${i + 1}`, 'link')).join('\n  ')}\n</p>`,
  '',
  `<p align="center">\n  ${picture('footer', 'full')}\n</p>`,
  '',
].join('\n');

await writeFile(join(root, 'README.md'), readme);
console.log(`Rendered ${cards.length * 2} cards (${data.sample ? 'sample data' : `data from ${data.fetchedAt}`}) and README.md.`);
