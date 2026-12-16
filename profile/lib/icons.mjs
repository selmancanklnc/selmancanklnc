import * as simpleIcons from 'simple-icons';
import { readableOn } from './theme.mjs';

const bySlug = new Map(
  Object.values(simpleIcons)
    .filter((i) => i && typeof i === 'object' && i.slug)
    .map((i) => [i.slug, i]),
);

// Line icons on a 24x24 box for logos simple-icons does not carry.
const LINE = {
  cloud: '<path d="M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.2 9.1 4.5 4.5 0 0 0 7 18z"/>',
  in: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10.5V17M8 7.2v.1M12 17v-3.6a2.4 2.4 0 0 1 4.8 0V17M12 10.5V17"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  box: '<rect x="4" y="4" width="16" height="16" rx="3"/>',
};

// An icon drawn into a size x size box at (x, y).
export function icon(name, { x, y, size, theme, mono }) {
  const scale = size / 24;
  if (name.startsWith('line:')) {
    const shape = LINE[name.slice(5)] ?? LINE.box;
    const colour = mono ?? theme.text;
    return `<g transform="translate(${x} ${y}) scale(${scale})" fill="none" stroke="${colour}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${shape}</g>`;
  }
  const si = bySlug.get(name);
  if (!si) return icon('line:box', { x, y, size, theme, mono });
  const colour = mono ?? readableOn(`#${si.hex}`, theme);
  return `<g transform="translate(${x} ${y}) scale(${scale})"><path d="${si.path}" fill="${colour}"/></g>`;
}
