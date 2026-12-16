// A local page that shows README.md in light and dark side by side at GitHub's README width.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const readme = await readFile(join(here, '..', 'README.md'), 'utf8');

const forTheme = (theme) =>
  readme
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<source[^>]*>/g, '')
    .replace(/src="profile\/cards\/([\w-]+)-light\.svg"/g, `src="../cards/$1-${theme}.svg"`);

const column = (theme, bg, fg) =>
  `<section style="background:${bg};color:${fg}"><h2>${theme}</h2><article>${forTheme(theme)}</article></section>`;

const html = `<!doctype html><meta charset="utf-8"><title>Profile preview</title>
<style>
body{margin:0;display:flex;flex-wrap:wrap;font-family:-apple-system,system-ui,sans-serif}
section{flex:1 1 880px;padding:24px}
h2{font-size:14px;font-weight:600;opacity:.6;margin:0 0 12px}
article{width:836px;max-width:100%;margin:0 auto;border:1px solid #30363d55;border-radius:6px;padding:24px;box-sizing:border-box}
article p{margin:0 0 16px}
img{max-width:100%;vertical-align:middle}
</style>
${column('dark', '#0d1117', '#e6edf3')}${column('light', '#ffffff', '#1f2328')}`;

await mkdir(join(here, 'data'), { recursive: true });
const out = join(here, 'data', 'preview.html');
await writeFile(out, html);
console.log(pathToFileURL(out).href);
