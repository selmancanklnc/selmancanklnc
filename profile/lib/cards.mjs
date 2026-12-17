import { createHash } from 'node:crypto';
import { accent, empty, ramp } from './theme.mjs';
import { card, esc, sampleBadge, Timeline, titleRow } from './svg.mjs';
import { pixelText } from './pixelfont.mjs';
import { icon } from './icons.mjs';
import { compact, languageSquares, levelIndex, rng, shortDate, streaks } from './data.mjs';

export const FULL = 1280;
export const HALF = 630;
const CHAR = 0.6; // JetBrains Mono advance width, in em

const sq = (x, y, s, fill, extra = '') =>
  `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${s}" height="${s}" rx="${(s * 0.2).toFixed(1)}" fill="${fill}"${extra}/>`;

// 1. Header: the photo as a 40x40 grid of squares, the name in a 5x7 pixel font.
export async function headerCard({ theme, config, avatarGrid }) {
  const width = FULL;
  const height = 420;
  const tl = new Timeline(12);
  tl.addPop('pop');
  tl.add(
    '@keyframes noise{0%{opacity:0;transform:scale(.2)}3%{opacity:1;transform:scale(1)}18%{opacity:1;transform:scale(1)}26%,100%{opacity:0;transform:scale(1)}}.noise{animation-name:noise}',
  );
  tl.add(
    '@keyframes rise{0%{opacity:0;transform:translateY(8px)}4%{opacity:1;transform:translateY(0)}86%{opacity:1;transform:translateY(0)}92%,100%{opacity:0;transform:translateY(0)}}.rise{animation-name:rise}',
  );

  const parts = [];

  // Photo grid. Light mode inks the dark parts of the face, dark mode lights the bright parts.
  const shades = theme.portrait;
  const n = avatarGrid.size;
  const cell = 9;
  const ox = 30;
  const oy = (height - n * cell) / 2;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const px = avatarGrid.cells[r * n + c];
      const x = ox + c * cell;
      const y = oy + r * cell;
      if (px.background) {
        parts.push(sq(x, y, cell - 1, shades[0]));
        continue;
      }
      const t = (theme.name === 'light' ? 1 - px.lum : px.lum) ** theme.portraitGamma;
      const level = 1 + Math.round(t * (shades.length - 2));
      const delay = ((r + c) / (2 * n)) * 1.6;
      parts.push(sq(x, y, cell - 1, shades[level], ` class="${tl.cls('pop', delay)}"`));
    }
  }

  // Name on a grid that starts as a random contribution graph.
  const name = pixelText(config.headerName);
  const margin = { cols: 1, rows: 1 };
  const cols = name.cols + margin.cols * 2;
  const rows = name.rows + margin.rows * 2;
  const areaX = 430;
  const areaW = width - areaX - 40;
  const step = Math.min(Math.floor(areaW / cols), 26);
  const size = step - 2;
  const gx = areaX + (areaW - cols * step) / 2;
  const roleSize = 24;
  const roleLines = wrap(config.role, Math.floor((cols * step) / (roleSize * CHAR)));
  const blockH = rows * step + 34 + roleLines.length * 34 + 36;
  const gy = Math.round((height - blockH) / 2);
  const lit = new Set(name.cells.map((p) => `${p.col + margin.cols},${p.row + margin.rows}`));
  const rand = rng(7);
  const levels = ramp(theme, 5);
  const grid = [];
  const noise = [];
  const letters = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = gx + c * step;
      const y = gy + r * step;
      grid.push(sq(x, y, size, levels[0]));
      const lv = rand() < 0.55 ? 1 + Math.floor(rand() * 4) : 0;
      if (lv > 0) noise.push(sq(x, y, size, levels[lv], ` opacity="0" class="${tl.cls('noise', c * 0.02)}"`));
      if (lit.has(`${c},${r}`)) {
        letters.push({ x, y, c });
      }
    }
  }
  parts.push(grid.join(''), noise.join(''));
  parts.push(
    letters
      .map((l) => sq(l.x, l.y, size, accent(theme), ` class="${tl.cls('pop', 2.2 + l.c * 0.035)}"`))
      .join(''),
  );
  const clip = letters.map((l) => sq(l.x, l.y, size, '#000')).join('');
  const gridW = cols * step;
  const run = gridW + 140;
  tl.add(
    `@keyframes sweep{0%,40%{opacity:0;transform:translateX(0)}41%{opacity:1;transform:translateX(0)}55%{opacity:1;transform:translateX(${run}px)}56%,100%{opacity:0;transform:translateX(${run}px)}}.sweep{animation-name:sweep;animation-timing-function:ease-in-out}`,
  );
  parts.push(
    `<defs><clipPath id="nameclip">${clip}</clipPath><linearGradient id="shine" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${theme.glow}" stop-opacity="0"/><stop offset=".5" stop-color="${theme.glow}" stop-opacity=".55"/><stop offset="1" stop-color="${theme.glow}" stop-opacity="0"/></linearGradient></defs>`,
    `<g clip-path="url(#nameclip)"><rect x="${gx - 140}" y="${gy}" width="140" height="${rows * step}" fill="url(#shine)" opacity="0" class="${tl.cls('sweep', 0)}"/></g>`,
  );

  let textY = gy + rows * step + 34 + roleSize;
  roleLines.forEach((line, i) => {
    parts.push(
      `<g class="${tl.cls('rise', 3.4 + i * 0.15)}"><text x="${gx}" y="${textY}" font-size="${roleSize}" font-weight="700" fill="${theme.text}">${esc(line)}</text></g>`,
    );
    textY += 34;
  });
  parts.push(
    `<g class="${tl.cls('rise', 3.8)}"><rect x="${gx}" y="${textY - 8}" width="11" height="11" rx="2" fill="${accent(theme)}"/><text x="${gx + 20}" y="${textY + 3}" font-size="17" fill="${theme.muted}">${esc(config.location)}</text><text x="${gx + 20 + (config.location.length + 3) * 17 * CHAR}" y="${textY + 3}" font-size="17" fill="${theme.muted}">github.com/${esc(config.username)}</text></g>`,
  );

  return card({
    width,
    height,
    theme,
    timeline: tl,
    body: parts.join(''),
    label: `${config.fullName}: ${config.role}, ${config.location}`,
  });
}

// 2. About: a git log --graph where every line is a commit.
export async function aboutCard({ theme, config }) {
  const entries = config.about;
  const step = 36;
  const top = 92;
  const height = top + (entries.length - 1) * step + 40;
  const tl = new Timeline(12);
  tl.addPop('pop');
  tl.addPop('slide', { from: 'opacity:0;transform:translateX(-14px)', to: 'opacity:1;transform:translateX(0)' });
  const lineLen = (entries.length - 1) * step;
  const drawPct = (((entries.length - 1) * 0.35 + 0.4) / tl.period) * 100;
  tl.add(
    `@keyframes branch{0%{stroke-dashoffset:${lineLen}}${drawPct.toFixed(2)}%,86%{stroke-dashoffset:0}92%,100%{stroke-dashoffset:${lineLen}}}.branch{animation-name:branch;animation-timing-function:linear}`,
  );

  const fs = 15;
  const cw = fs * CHAR;
  const parts = [titleRow(theme, { title: 'about', command: 'git log --graph --oneline' })];
  const gxPos = 46;
  parts.push(
    `<line x1="${gxPos}" y1="${top - 5}" x2="${gxPos}" y2="${top - 5 + lineLen}" stroke="${accent(theme)}" stroke-width="2" stroke-dasharray="${lineLen}" class="${tl.cls('branch', 0.2)}"/>`,
  );
  entries.forEach((e, i) => {
    const y = top + i * step;
    const hash = createHash('sha1').update(e.message).digest('hex').slice(0, 7);
    const d = 0.2 + i * 0.35;
    const node =
      i === 0
        ? `<circle cx="${gxPos}" cy="${y - 5}" r="6" fill="${theme.card}" stroke="${accent(theme)}" stroke-width="2.5"/>`
        : `<circle cx="${gxPos}" cy="${y - 5}" r="5" fill="${accent(theme)}"/>`;
    parts.push(`<g class="${tl.cls('pop', d)}">${node}</g>`);
    let x = 70;
    let line = `<text x="${x}" y="${y}" font-size="${fs}" fill="${theme.muted}">${hash}</text>`;
    x += 8 * cw;
    if (i === 0) {
      const head = '(HEAD -> main)';
      line += `<text x="${x}" y="${y}" font-size="${fs}" font-weight="700" fill="${accent(theme)}">${esc(head)}</text>`;
      x += (head.length + 1) * cw;
    }
    line += `<text x="${x}" y="${y}" font-size="${fs}" fill="${theme.text}">${esc(e.message)}</text>`;
    line += `<text x="${FULL - 32}" y="${y}" font-size="13" text-anchor="end" fill="${theme.muted}">${esc(e.date)}</text>`;
    parts.push(`<g class="${tl.cls('slide', d + 0.05)}">${line}</g>`);
  });

  return card({
    width: FULL,
    height,
    theme,
    timeline: tl,
    body: parts.join(''),
    label: `About ${config.fullName}: ${entries.map((e) => e.message).join('; ')}`,
  });
}

// 3. Stack: tools as tiles with their logos, flipping in one by one.
export async function stackCard({ theme, config }) {
  const tools = config.stack;
  const perRow = 8;
  const tw = 140;
  const th = 112;
  const gap = 8;
  const rows = Math.ceil(tools.length / perRow);
  const top = 70;
  const height = top + rows * th + (rows - 1) * gap + 30;
  const x0 = (FULL - (perRow * tw + (perRow - 1) * gap)) / 2;
  const tl = new Timeline(12);
  tl.addPop('flip', { from: 'opacity:0;transform:scaleX(0)', to: 'opacity:1;transform:scaleX(1)', inSec: 0.45 });

  const parts = [titleRow(theme, { title: 'stack', command: `ls ~/stack | wc -l   ${tools.length}` })];
  tools.forEach((t, i) => {
    const x = x0 + (i % perRow) * (tw + gap);
    const y = top + Math.floor(i / perRow) * (th + gap);
    parts.push(
      `<g class="${tl.cls('flip', 0.15 + i * 0.12)}">` +
        `<rect x="${x}" y="${y}" width="${tw}" height="${th}" rx="10" fill="${empty(theme)}" stroke="${theme.border}"/>` +
        icon(t.icon, { x: x + tw / 2 - 20, y: y + 20, size: 40, theme }) +
        `<text x="${x + tw / 2}" y="${y + 90}" font-size="13" text-anchor="middle" fill="${theme.text}">${esc(t.name)}</text>` +
        `</g>`,
    );
  });

  return card({
    width: FULL,
    height,
    theme,
    timeline: tl,
    body: parts.join(''),
    label: `Stack: ${tools.map((t) => t.name).join(', ')}`,
  });
}

// 4. Stats: towers of blocks on a log scale.
export async function statsCard({ theme, data }) {
  const height = 380;
  const tl = new Timeline(12);
  tl.addPop('drop', { from: 'opacity:0;transform:translateY(-36px)', to: 'opacity:1;transform:translateY(0)', inSec: 0.4 });
  tl.addPop('pop');
  const items = [
    ['commits', data.stats.commits],
    ['PRs', data.stats.pullRequests],
    ['issues', data.stats.issues],
    ['stars', data.stats.stars],
    ['repos', data.stats.repos],
  ];
  const parts = [titleRow(theme, { title: 'stats', command: 'all time, public + private' })];
  if (data.sample) parts.push(sampleBadge(theme, HALF - 24, 26));
  const shades = ramp(theme, 6);
  const colW = (HALF - 60) / items.length;
  const base = 318;
  const bw = 46;
  const bh = 16;
  items.forEach(([label, value], i) => {
    const blocks = Math.max(1, Math.min(10, 1 + Math.round(Math.log10(value + 1) * 3)));
    const cx = 30 + colW * i + colW / 2;
    for (let b = 0; b < blocks; b++) {
      const y = base - (b + 1) * (bh + 4);
      const shade = shades[Math.min(5, 1 + Math.floor((b / 10) * 5))];
      parts.push(
        `<rect x="${cx - bw / 2}" y="${y}" width="${bw}" height="${bh}" rx="3" fill="${shade}" class="${tl.cls('drop', 0.2 + i * 0.25 + b * 0.08)}"/>`,
      );
    }
    const topY = base - blocks * (bh + 4) - 12;
    parts.push(
      `<g class="${tl.cls('pop', 0.4 + i * 0.25 + blocks * 0.08)}"><text x="${cx}" y="${topY}" font-size="22" font-weight="700" text-anchor="middle" fill="${theme.text}">${compact(value)}</text></g>`,
      `<text x="${cx}" y="${base + 26}" font-size="14" text-anchor="middle" fill="${theme.muted}">${label}</text>`,
    );
  });
  parts.push(`<line x1="30" x2="${HALF - 30}" y1="${base + 2}" y2="${base + 2}" stroke="${theme.border}"/>`);

  return card({
    width: HALF,
    height,
    theme,
    timeline: tl,
    body: parts.join(''),
    label: `GitHub stats${data.sample ? ' (sample data)' : ''}: ${items.map(([l, v]) => `${v} ${l}`).join(', ')}`,
  });
}

// 5. Languages: 100 squares, each one percent.
export async function languagesCard({ theme, data }) {
  const height = 380;
  const tl = new Timeline(12);
  tl.addPop('pop');
  const langs = languageSquares(data.languages);
  const shades = ramp(theme, 8);
  const colourFor = (i) => shades[Math.max(2, 7 - i)];
  const parts = [titleRow(theme, { title: 'languages', command: '1 square = 1%' })];
  if (data.sample) parts.push(sampleBadge(theme, HALF - 24, 26));

  const s = 24;
  const g = 5;
  const gx = 32;
  const gy = 78;
  let k = 0;
  langs.forEach((lang, li) => {
    for (let j = 0; j < lang.squares; j++, k++) {
      const x = gx + (k % 10) * (s + g);
      const y = gy + Math.floor(k / 10) * (s + g);
      parts.push(sq(x, y, s, colourFor(li), ` class="${tl.cls('pop', 0.2 + k * 0.025)}"`));
    }
  });
  const lx = gx + 10 * (s + g) + 28;
  langs.forEach((lang, li) => {
    const y = gy + 18 + li * 40;
    parts.push(
      `<g class="${tl.cls('pop', 0.6 + li * 0.15)}">${sq(lx, y - 13, 16, colourFor(li))}</g>`,
      `<text x="${lx + 28}" y="${y}" font-size="15" fill="${theme.text}">${esc(lang.name)}</text>`,
      `<text x="${HALF - 32}" y="${y}" font-size="15" font-weight="700" text-anchor="end" fill="${theme.text}">${lang.squares}%</text>`,
    );
  });

  return card({
    width: HALF,
    height,
    theme,
    timeline: tl,
    body: parts.join(''),
    label: `Languages${data.sample ? ' (sample data)' : ''}: ${langs.map((l) => `${l.name} ${l.squares}%`).join(', ')}`,
  });
}

// 6. Streak: the year graph, then the longest streak lights up day by day.
export async function streakCard({ theme, data }) {
  const height = 290;
  const tl = new Timeline(13);
  tl.addPop('pop');
  tl.addPop('lit', { from: 'opacity:0;transform:scale(.6)', to: 'opacity:1;transform:scale(1)', inSec: 0.25 });
  const days = data.calendar.days;
  const { longest, current } = streaks(days);
  const parts = [titleRow(theme, { title: 'streak', command: 'contributions in the last year' })];
  if (data.sample) parts.push(sampleBadge(theme, FULL - 24, 26));

  const levels = ramp(theme, 5);
  const cell = 15;
  const s = 12;
  const gx = 32;
  const gy = 90;
  const firstRow = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
  const pos = (i) => ({ col: Math.floor((i + firstRow) / 7), row: (i + firstRow) % 7 });

  // Month labels above the first week of each month.
  let lastMonth = -1;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  days.forEach((d, i) => {
    const m = Number(d.date.slice(5, 7)) - 1;
    const p = pos(i);
    if (m !== lastMonth && p.row === 0 && p.col < 52) {
      parts.push(`<text x="${gx + p.col * cell}" y="${gy - 10}" font-size="11" fill="${theme.muted}">${MONTHS[m]}</text>`);
      lastMonth = m;
    }
  });
  days.forEach((d, i) => {
    const p = pos(i);
    const lv = levelIndex(d.level);
    parts.push(sq(gx + p.col * cell, gy + p.row * cell, s, levels[lv], ` class="${tl.cls('pop', 0.1 + p.col * 0.03)}"`));
  });
  if (longest.length > 0) {
    const per = Math.min(0.12, 3.2 / longest.length);
    for (let k = 0; k < longest.length; k++) {
      const p = pos(longest.from + k);
      parts.push(
        sq(
          gx + p.col * cell - 1.5,
          gy + p.row * cell - 1.5,
          s + 3,
          accent(theme),
          ` stroke="${theme.glow}" stroke-width="1.2" class="${tl.cls('lit', 2.2 + k * per)}"`,
        ),
      );
    }
  }
  const legendY = gy + 7 * cell + 26;
  parts.push(`<text x="${gx}" y="${legendY}" font-size="12" fill="${theme.muted}">Less</text>`);
  levels.forEach((c, i) => parts.push(sq(gx + 44 + i * 16, legendY - 11, 12, c)));
  parts.push(`<text x="${gx + 44 + 5 * 16 + 6}" y="${legendY}" font-size="12" fill="${theme.muted}">More</text>`);
  parts.push(
    `${sq(gx + 180, legendY - 12, 13, accent(theme), ` stroke="${theme.glow}" stroke-width="1.2"`)}<text x="${gx + 202}" y="${legendY}" font-size="12" fill="${theme.muted}">longest streak</text>`,
  );

  const px = gx + 54 * cell + 36;
  const block = (y, value, label, detail, delay) =>
    `<g class="${tl.cls('pop', delay)}"><text x="${px}" y="${y}" font-size="24" font-weight="700" fill="${theme.text}">${value}</text>` +
    `<text x="${px + String(value).length * 24 * CHAR + 12}" y="${y}" font-size="14" fill="${theme.text}">${esc(label)}</text>` +
    `<text x="${px}" y="${y + 22}" font-size="12" fill="${theme.muted}">${esc(detail)}</text></g>`;
  parts.push(`<line x1="${px - 24}" x2="${px - 24}" y1="${gy - 20}" y2="${height - 30}" stroke="${theme.border}"/>`);
  parts.push(
    block(gy + 8, compact(data.calendar.total), 'contributions', `${shortDate(days[0].date)} - ${shortDate(days.at(-1).date)}`, 0.6),
    block(gy + 70, `${current.length} days`, 'current streak', current.length ? `${shortDate(current.start)} - ${shortDate(current.end)}` : 'starts with the next commit', 1.0),
    block(gy + 132, `${longest.length} days`, 'longest streak', longest.length ? `${shortDate(longest.start)} - ${shortDate(longest.end)}` : '-', 1.4),
  );

  return card({
    width: FULL,
    height,
    theme,
    timeline: tl,
    body: parts.join(''),
    label: `Contributions${data.sample ? ' (sample data)' : ''}: ${data.calendar.total} in the last year, current streak ${current.length} days, longest streak ${longest.length} days`,
  });
}

// 7. Projects: a heading card, then one half-width card per repo.
export async function projectsHeadingCard({ theme, config }) {
  const tl = new Timeline(12);
  tl.addPop('pop');
  const parts = [titleRow(theme, { title: 'projects', command: `ls ~/repos | head -${config.projects.length}` })];
  const levels = ramp(theme, 5);
  for (let i = 0; i < 24; i++) {
    parts.push(sq(FULL - 32 - (24 - i) * 16, 31, 12, levels[1 + (i % 4)], ` class="${tl.cls('pop', 0.1 + i * 0.05)}"`));
  }
  return card({ width: FULL, height: 72, theme, timeline: tl, body: parts.join(''), label: 'Projects' });
}

function wrap(text, max) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if ((line + ' ' + word).trim().length > max) {
      lines.push(line);
      line = word;
    } else line = (line + ' ' + word).trim();
  }
  if (line) lines.push(line);
  return lines;
}

const LANG_COLOURS = { Python: '#3572A5', Dart: '#00B4AB', 'C#': '#178600', Java: '#B07219', TypeScript: '#3178C6', JavaScript: '#F1E05A' };

export async function projectCard({ theme, project, index }) {
  const width = HALF;
  const height = 176;
  const tl = new Timeline(12);
  tl.addPop('pop');
  tl.addPop('slide', { from: 'opacity:0;transform:translateY(6px)', to: 'opacity:1;transform:translateY(0)' });
  const levels = ramp(theme, 5);
  const parts = [];
  // A 3x3 block mark that builds in.
  for (let k = 0; k < 9; k++) {
    const x = 28 + (k % 3) * 9;
    const y = 26 + Math.floor(k / 3) * 9;
    parts.push(sq(x, y, 7, levels[1 + ((k + index) % 4)], ` class="${tl.cls('pop', 0.1 + k * 0.06)}"`));
  }
  parts.push(
    `<g class="${tl.cls('slide', 0.5)}"><text x="72" y="44" font-size="18" font-weight="700" fill="${theme.text}">${esc(project.name)}</text></g>`,
    `<g class="${tl.cls('slide', 0.5)}" fill="none" stroke="${theme.muted}" stroke-width="1.8" stroke-linecap="round"><path d="M${width - 44} 40l10-10M${width - 42} 30h8v8"/></g>`,
  );
  wrap(project.description, 60)
    .slice(0, 2)
    .forEach((l, i) => {
      parts.push(`<g class="${tl.cls('slide', 0.7 + i * 0.1)}"><text x="72" y="${80 + i * 22}" font-size="14" fill="${theme.muted}">${esc(l)}</text></g>`);
    });
  const by = 140;
  const lc = LANG_COLOURS[project.language] ?? accent(theme);
  let x = 72;
  const bottom = [`<circle cx="${x + 5}" cy="${by - 5}" r="6" fill="${lc}"/>`, `<text x="${x + 18}" y="${by}" font-size="13" fill="${theme.text}">${esc(project.language)}</text>`];
  x += 18 + (project.language.length + 2) * 13 * CHAR;
  for (const tag of project.tags) {
    const w = tag.length * 12 * CHAR + 18;
    bottom.push(
      `<rect x="${x}" y="${by - 16}" width="${w}" height="22" rx="11" fill="${empty(theme)}" stroke="${theme.border}"/><text x="${x + w / 2}" y="${by}" font-size="12" text-anchor="middle" fill="${theme.muted}">${esc(tag)}</text>`,
    );
    x += w + 8;
  }
  parts.push(`<g class="${tl.cls('slide', 0.95)}">${bottom.join('')}</g>`);

  return card({
    width,
    height,
    theme,
    timeline: tl,
    body: parts.join(''),
    label: `${project.name}: ${project.description}`,
  });
}

// 8. Links: one small button per link.
export async function linkCard({ theme, link, index }) {
  const width = 240;
  const height = 64;
  const tl = new Timeline(12);
  tl.addPop('pop');
  const levels = ramp(theme, 5);
  const label = link.label;
  const textW = label.length * 16 * CHAR;
  const startX = (width - (26 + 12 + textW)) / 2;
  const parts = [
    `<g class="${tl.cls('pop', 0.2 + index * 0.15)}">${icon(link.icon, { x: startX, y: 19, size: 26, theme })}</g>`,
    `<text x="${startX + 38}" y="${38}" font-size="16" font-weight="700" fill="${theme.text}">${esc(label)}</text>`,
  ];
  for (let i = 0; i < 6; i++) {
    parts.push(sq(width - 16 - (6 - i) * 7, height - 13, 5, levels[1 + (i % 4)], ` class="${tl.cls('pop', 0.5 + index * 0.15 + i * 0.06)}"`));
  }
  return card({ width, height, theme, timeline: tl, body: parts.join(''), label });
}

// 9. Footer: git push, a progress bar of squares, then "Everything up-to-date".
export async function footerCard({ theme, config }) {
  const height = 176;
  const tl = new Timeline(12);
  tl.addPop('pop', { inSec: 0.12 });
  const fs = 16;
  const cw = fs * CHAR;
  const parts = [];
  const cmd = 'git push origin main';
  const y1 = 54;
  parts.push(`<text x="32" y="${y1}" font-size="${fs}" font-weight="700" fill="${accent(theme)}">$</text>`);
  [...cmd].forEach((ch, i) => {
    if (ch === ' ') return;
    parts.push(
      `<text x="${32 + (i + 2) * cw}" y="${y1}" font-size="${fs}" fill="${theme.text}" class="${tl.cls('pop', 0.2 + i * 0.06)}">${esc(ch)}</text>`,
    );
  });
  const y2 = 94;
  const label = 'Writing objects:';
  parts.push(`<g class="${tl.cls('pop', 1.6)}"><text x="32" y="${y2}" font-size="${fs}" fill="${theme.muted}">${label}</text></g>`);
  const levels = ramp(theme, 5);
  const barX = 32 + (label.length + 1) * cw;
  const count = 48;
  for (let i = 0; i < count; i++) {
    parts.push(sq(barX + i * 16, y2 - 13, 13, levels[0]));
    parts.push(sq(barX + i * 16, y2 - 13, 13, accent(theme), ` class="${tl.cls('pop', 1.8 + i * 0.04)}"`));
  }
  parts.push(
    `<g class="${tl.cls('pop', 1.8 + count * 0.04)}"><text x="${barX + count * 16 + 10}" y="${y2}" font-size="${fs}" font-weight="700" fill="${theme.text}">100%</text></g>`,
    `<g class="${tl.cls('pop', 2.3 + count * 0.04)}"><text x="32" y="${y2 + 40}" font-size="${fs}" fill="${theme.muted}">To github.com/${esc(config.username)}</text><text x="${32 + (15 + config.username.length + 2) * cw}" y="${y2 + 40}" font-size="${fs}" font-weight="700" fill="${theme.text}">Everything up-to-date</text></g>`,
  );
  return card({
    width: FULL,
    height,
    theme,
    timeline: tl,
    body: parts.join(''),
    label: 'git push origin main: Everything up-to-date',
  });
}
