/** Joins screenshots side by side for quick review: vite-node scripts/montage.ts out.png height a.png b.png ... */
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/')('playwright');
import { existsSync, readFileSync } from 'node:fs';
const [out, h, ...files] = process.argv.slice(2);
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1900, height: 400 } });
await p.setContent(`<body style="margin:0;background:#888;display:flex;flex-wrap:wrap;gap:6px;width:1900px">${files.filter((f) => existsSync(f)).map((f) => `<img height="${h}" src="data:image/png;base64,${readFileSync(f).toString('base64')}">`).join('')}</body>`);
await p.waitForTimeout(200); await p.screenshot({ path: out, fullPage: true }); await b.close();
