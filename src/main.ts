import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { ensureSeeded } from './db';
import { prefs } from './prefs';
import { h, NOT_A_TEST_NOTE, type Child } from './ui/dom';
import { dataView } from './ui/data';
import { historyView, sessionDetailView } from './ui/history';
import { homeView } from './ui/home';
import { listDetailView, listsView } from './ui/lists';
import { endView, practiceView } from './ui/practice';
import { currentPath } from './ui/router';
import { setupView } from './ui/setup';
import { printView, summaryView } from './ui/summary';

const app = document.getElementById('app')!;

const TABS: Array<[string, string, string]> = [
  ['/', 'Home', '⌂'],
  ['/history', 'History', '☰'],
  ['/summary', 'Summary', '▦'],
  ['/lists', 'Lists', '✎'],
  ['/data', 'Data', '⇅'],
];

async function route(): Promise<Child[]> {
  const { path, params } = currentPath();
  const m = (re: RegExp) => path.match(re);
  let r: RegExpMatchArray | null;
  if (path === '/' || path === '') return homeView();
  if (path === '/setup') return setupView();
  if (path === '/session') return practiceView();
  if (path === '/end') return endView();
  if (path === '/history') return historyView();
  if ((r = m(/^\/history\/([\w-]+)$/))) return sessionDetailView(r[1]);
  if (path === '/summary') return summaryView(params);
  if (path === '/print') return printView(params);
  if (path === '/lists') return listsView();
  if ((r = m(/^\/lists\/([\w-]+)$/))) return listDetailView(r[1]);
  if (path === '/data') return dataView();
  return homeView();
}

let renderSeq = 0;
async function render(): Promise<void> {
  const seq = ++renderSeq;
  const { path } = currentPath();
  const nodes = await route();
  if (seq !== renderSeq) return; // a newer navigation won
  const full = path === '/session' || path === '/print';
  const tab = '/' + (path.split('/')[1] ?? '');
  app.className = full ? `full ${path.slice(1)}` : '';
  const showTabs = !full && path !== '/end' && path !== '/setup';
  app.replaceChildren(h('main', { id: 'main' }, nodes));
  if (showTabs) app.append(h('nav', { class: 'tabs', 'aria-label': 'Sections' },
      TABS.map(([href, label, icon]) => h('a', { href: `#${href}`, 'aria-current': (href === '/' ? path === '/' || path === '' : tab === href) ? 'page' : undefined },
        h('span', { class: 'ico', 'aria-hidden': 'true' }, icon), label))));
  window.scrollTo(0, 0);
}

function firstRunNote(): void {
  if (prefs.get().firstRunSeen) return;
  const box = h('div', { class: 'backdrop' },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'About this app' },
      h('h2', null, 'Welcome'),
      h('p', null, NOT_A_TEST_NOTE),
      h('p', { class: 'muted' }, 'All data stays on this phone unless you export it.'),
      h('button', { class: 'btn primary big', onclick: () => { prefs.set({ firstRunSeen: true }); box.remove(); } }, 'Got it')));
  document.body.append(box);
}

async function start(): Promise<void> {
  try {
    await ensureSeeded();
  } catch {
    app.replaceChildren(h('main', null, h('section', { class: 'card' }, h('h1', null, 'Storage unavailable'),
      h('p', null, 'This browser is blocking on-device storage (private browsing can do this). Open the app in a normal tab.'))));
    return;
  }
  if (navigator.storage?.persist) void navigator.storage.persist();
  window.addEventListener('hashchange', () => void render());
  await render();
  firstRunNote();
}

registerSW({ immediate: true });
void start();
