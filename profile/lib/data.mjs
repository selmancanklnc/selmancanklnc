import { readFile } from 'node:fs/promises';

// Small seeded random so the sample data and the header noise stay the same between renders.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LEVELS = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];

function sampleData(login) {
  const rand = rng(42);
  const days = [];
  const end = new Date();
  end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 364 - start.getUTCDay());
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const weekday = d.getUTCDay();
    const busy = weekday > 0 && weekday < 6 ? 0.8 : 0.35;
    const count = rand() < busy ? Math.ceil(rand() * 9) : 0;
    days.push({ date: d.toISOString().slice(0, 10), count, level: LEVELS[Math.min(4, Math.ceil(count / 2.5))] });
  }
  return {
    sample: true,
    login,
    stats: { commits: 1240, pullRequests: 86, issues: 23, stars: 11, repos: 19, followers: 30 },
    languages: {
      TypeScript: { size: 420, color: '#3178c6' },
      'C#': { size: 260, color: '#178600' },
      Dart: { size: 140, color: '#00B4AB' },
      Python: { size: 90, color: '#3572A5' },
      Java: { size: 50, color: '#b07219' },
      Other: { size: 40, color: '#888888' },
    },
    calendar: { total: days.reduce((n, d) => n + d.count, 0), days },
  };
}

export async function loadData(path, login) {
  try {
    const data = JSON.parse(await readFile(path, 'utf8'));
    return { ...data, sample: false };
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    return sampleData(login);
  }
}

export function levelIndex(level) {
  return Math.max(0, LEVELS.indexOf(level));
}

// Current and longest runs of days with at least one contribution.
export function streaks(days) {
  let longest = { length: 0, start: null, end: null, from: -1 };
  let run = 0;
  days.forEach((d, i) => {
    run = d.count > 0 ? run + 1 : 0;
    if (run > longest.length) {
      longest = { length: run, start: days[i - run + 1].date, end: d.date, from: i - run + 1 };
    }
  });
  // Today with no contributions yet does not break the current streak.
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i -= 1;
  let currentLength = 0;
  while (i - currentLength >= 0 && days[i - currentLength].count > 0) currentLength += 1;
  const current =
    currentLength > 0
      ? { length: currentLength, start: days[i - currentLength + 1].date, end: days[i].date }
      : { length: 0, start: null, end: null };
  return { longest, current };
}

// Language shares as whole squares out of 100 (largest remainder), top five plus Other.
export function languageSquares(languages) {
  const entries = Object.entries(languages)
    .map(([name, v]) => ({ name, size: v.size, color: v.color }))
    .sort((a, b) => b.size - a.size);
  const total = entries.reduce((n, e) => n + e.size, 0) || 1;
  const top = entries.slice(0, 5);
  const restSize = entries.slice(5).reduce((n, e) => n + e.size, 0);
  const otherIdx = top.findIndex((e) => e.name === 'Other');
  if (restSize > 0) {
    if (otherIdx >= 0) top[otherIdx].size += restSize;
    else top.push({ name: 'Other', size: restSize, color: '#888888' });
  }
  const raw = top.map((e) => ({ ...e, exact: (e.size / total) * 100 }));
  raw.forEach((e) => (e.squares = Math.floor(e.exact)));
  let left = 100 - raw.reduce((n, e) => n + e.squares, 0);
  [...raw]
    .sort((a, b) => (b.exact % 1) - (a.exact % 1))
    .forEach((e) => {
      if (left > 0) {
        e.squares += 1;
        left -= 1;
      }
    });
  return raw.filter((e) => e.squares > 0);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function shortDate(iso) {
  if (!iso) return '-';
  const [y, m, d] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

export function compact(n) {
  if (n >= 10000) return `${(n / 1000).toFixed(0)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}
