// End-to-end check on an emulated Android phone. Run: npm run build && npm run smoke
// Needs Playwright (a global install works: NODE_PATH=$(npm root -g)).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const PORT = 4183;
const URL0 = `http://localhost:${PORT}/speech-practice-log/`;
const shots = process.env.SHOTS_DIR;
if (shots) mkdirSync(shots, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe', detached: true });
const stopServer = () => { try { process.kill(-server.pid); } catch { /* already gone */ } };
await new Promise((res) => server.stdout.on('data', (d) => String(d).includes('localhost') && res()));

const BANNED = /\b(tests?|tested|testing|scores?|results?|db|decibels?|thresholds?|hearing level|pass(ed)?|fail(ed)?|grade)\b/i;
const ALLOWED = [
  'It does not test or diagnose hearing.',
  'Home practice log, not a hearing test.',
];
const fails = [];
const check = (cond, msg) => { if (!cond) fails.push(msg); console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); };

const browser = await chromium.launch();
process.on('exit', stopServer);
const ctx = await browser.newContext({ ...devices['Pixel 7'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

async function scan(label) {
  let text = await page.evaluate(() => document.body.innerText);
  for (const a of ALLOWED) text = text.split(a).join('');
  const m = text.match(BANNED);
  check(!m, `no banned wording on ${label}${m ? ` (found "${m[0]}")` : ''}`);
}
const shot = async (name) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });

await page.goto(URL0);
await page.getByRole('button', { name: 'Got it' }).waitFor();
await scan('first-run note');
await shot('01-first-run');
await page.getByRole('button', { name: 'Got it' }).click();
await scan('home');

// Setup
await page.getByRole('button', { name: 'Set up session' }).click();
await page.getByLabel('Listener').fill('Listener A');
await page.getByLabel('Tester').fill('Tester B');
await page.getByRole('radio', { name: 'Out' }).click();
await page.getByRole('radio', { name: '2 m' }).click();
await scan('setup');
await shot('02-setup');
const t0 = Date.now();
await page.getByRole('button', { name: 'Start session' }).click();

// 20-word live session
await page.locator('.word').waitFor();
await shot('03-practice');
await scan('practice');
const seen = [];
for (let i = 0; i < 20; i++) {
  await page.locator('.progress').filter({ hasText: `${i + 1} / 20` }).waitFor();
  seen.push(await page.locator('.word').innerText());
  if (i === 3) {
    await page.getByRole('button', { name: 'Missed' }).click();
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.locator('.progress').filter({ hasText: '4 / 20' }).waitFor();
    check((await page.locator('.word').innerText()) === seen[3], 'Undo returns to the same word');
  }
  if (i % 5 === 1) {
    await page.getByRole('button', { name: 'Heard as…' }).click();
    if (i === 1) { await shot('04-heard-as'); await scan('heard-as sheet'); }
    await page.getByPlaceholder('Type what they said').fill('zzz');
    await page.getByRole('button', { name: 'Save' }).click();
  } else if (i % 3 === 0) {
    await page.getByRole('button', { name: 'Missed', exact: true }).click();
  } else {
    await page.getByRole('button', { name: 'Heard', exact: true }).click();
  }
}
await page.getByText('Session recap').waitFor();
await scan('recap');
await shot('05-recap');
await page.getByRole('button', { name: 'Save session' }).click();
await page.getByText('Recent sessions').waitFor();
console.log(`     session took ${((Date.now() - t0) / 1000).toFixed(1)}s of automation time`);
check(new Set(seen).size === 20, '20 distinct words shown');

// The word order the app actually used, with pair data from the database
const order = await page.evaluate(async () => {
  const open = indexedDB.open('speech-practice-log');
  const db = await new Promise((r) => { open.onsuccess = () => r(open.result); });
  const get = (store) => new Promise((r) => { const q = db.transaction(store).objectStore(store).getAll(); q.onsuccess = () => r(q.result); });
  const trials = (await get('trials')).sort((a, b) => a.order - b.order);
  const items = new Map((await get('items')).map((i) => [i.id, i]));
  return trials.map((t) => ({ id: t.itemId, partner: items.get(t.itemId)?.pairPartnerId, control: t.targetSound === 'none' && !t.pairWord }));
});
check(order.length === 20, '20 words logged');
check(order.filter((o) => o.control).length === 4, '4 of 20 are control words');
check(order.every((o, i) => i === 0 || (o.partner !== order[i - 1].id && order[i - 1].partner !== o.id)), 'no pair partners back to back');

// One-tap start from home remembers the setup
await page.getByRole('button', { name: 'Start session' }).click();
await page.locator('.word').waitFor();
check(true, 'home "Start session" starts in one tap');
await page.getByRole('button', { name: 'End' }).click();
await page.getByRole('button', { name: 'Discard session' }).click();

// History, demo data, summary
await page.goto(URL0 + '#/data');
await scan('data');
await page.getByRole('button', { name: 'Load demo data' }).click();
await page.locator('.grid').first().waitFor();
await scan('summary');
await shot('06-summary');
const sessionsLine = await page.locator('main .card').nth(1).locator('p').first().innerText();
check(sessionsLine.startsWith('9 sessions'), `summary leaves out phone-voice demo sessions by default (${sessionsLine})`);
await page.getByLabel('Include phone-voice sessions').check();
await page.locator('main .card').nth(1).locator('p').first().filter({ hasText: '11 sessions' }).waitFor();
check(true, 'phone-voice toggle includes them');
await page.goto(URL0 + '#/history');
await scan('history');
await page.goto(URL0 + '#/lists');
await scan('lists');
await page.getByText('/s/ start').click();
await scan('list detail');
await page.getByRole('button', { name: '+ Add word' }).click();
await page.getByRole('textbox', { name: 'Word' }).fill('salt');
await page.getByRole('button', { name: 'Save', exact: true }).click();
await page.getByText('salt').waitFor();
check(true, 'can add a word to a list');

// Print view fits one A4 page
await page.goto(URL0 + '#/print');
await page.getByText('Home speech-sound practice log').waitFor();
await scan('audiologist view');
await shot('07-print');
const pdf = await page.pdf({ format: 'A4', margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' } });
const pages = (String(pdf).match(/\/Type\s*\/Page[^s]/g) || []).length;
check(pages === 1, `print view fits one A4 page (${pages} page(s))`);
if (shots) (await import('node:fs')).writeFileSync(`${shots}/audiologist-view.pdf`, pdf);

// Offline after first load
await page.goto(URL0);
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
await ctx.setOffline(true);
await page.reload();
await page.getByText('Recent sessions').waitFor({ timeout: 5000 }).then(() => check(true, 'works offline after first load'), () => check(false, 'works offline after first load'));
await ctx.setOffline(false);

check(errors.length === 0, `no console errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
await browser.close();
if (fails.length) { console.error(`\n${fails.length} check(s) failed`); process.exit(1); }
console.log('\nAll checks passed');
process.exit(0);
