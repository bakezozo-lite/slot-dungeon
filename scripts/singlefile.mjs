// Inlines the built script into one HTML file that opens offline by double click.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
let html = readFileSync('dist/index.html', 'utf8');
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, '').replace(/<link rel="modulepreload"[^>]*>/g, '');
const src = readFileSync('dist/index.html', 'utf8').match(/<script type="module"[^>]*src="([^"]+)"/)[1];
const js = readFileSync(join('dist', src), 'utf8').replace(/<\/script/g, '<\\/script').replace(/<!--/g, '<\\!--');
// A classic script at the end of the body also works from file://, where module scripts can be blocked.
html = html.replace('</body>', () => `<script>(function(){${js}\n})();</script>\n</body>`);
if (/\bsrc="|href="(?!data:)/.test(html.split('<script>')[0])) throw new Error('external reference left in single-file build');
mkdirSync('play', { recursive: true });
writeFileSync('play/slot-dungeon.html', html);
console.log(`play/slot-dungeon.html ${(html.length / 1e6).toFixed(2)} MB`);
