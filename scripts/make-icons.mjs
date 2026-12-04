// Renders public/favicon.svg into the PNG icons the PWA manifest needs.
import { createRequire } from 'node:module';
// Uses a globally installed Playwright (npm i -g playwright) or a local one.
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const out = (f) => new URL(`../public/${f}`, import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage();
async function render(file, size, pad = 0, bg = 'transparent') {
  await page.setViewportSize({ width: size, height: size });
  const inner = size - pad * 2;
  await page.setContent(`<body style="margin:0;background:${bg}"><div style="padding:${pad}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body>`);
  await page.screenshot({ path: out(file), omitBackground: bg === 'transparent' });
}
await render('icon-192.png', 192);
await render('icon-512.png', 512);
await render('icon-maskable-512.png', 512, 64, '#0b3d91');
await render('apple-touch-icon.png', 180, 0, '#0b3d91');
await browser.close();
