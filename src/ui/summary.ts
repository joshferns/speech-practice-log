import { CATEGORY_LABEL, CATEGORY_ORDER } from '../categories';
import { db } from '../db';
import { conditionsText } from '../session';
import { pct, summarise, type Filters, type Summary } from '../stats';
import type { Session } from '../types';
import { type Child, NOT_A_TEST_NOTE, fmtDate, h } from './dom';
import { go } from './router';
import { trendChart } from './trendChart';

export function filtersFromParams(p: URLSearchParams): Filters {
  const f: Filters = {};
  const aids = p.get('aids'), ear = p.get('ear'), room = p.get('room');
  if (aids === 'in' || aids === 'out') f.aids = aids;
  if (ear === 'both' || ear === 'left' || ear === 'right') f.ear = ear;
  if (room === 'quiet' || room === 'noisy') f.room = room;
  if (p.get('from')) f.from = p.get('from')!;
  if (p.get('to')) f.to = p.get('to')!;
  if (p.get('phone') === '1') f.includePhoneVoice = true;
  return f;
}

function paramsFromFilters(f: Filters): string {
  const p = new URLSearchParams();
  if (f.aids) p.set('aids', f.aids);
  if (f.ear) p.set('ear', f.ear);
  if (f.room) p.set('room', f.room);
  if (f.from) p.set('from', f.from);
  if (f.to) p.set('to', f.to);
  if (f.includePhoneVoice) p.set('phone', '1');
  const s = p.toString();
  return s ? `?${s}` : '';
}

async function load(f: Filters): Promise<Summary> {
  return summarise(await db.sessions.toArray(), await db.trials.toArray(), f);
}

function select(label: string, value: string | undefined, options: Array<[string, string]>, onChange: (v: string) => void) {
  return h('label', { class: 'filter' }, h('span', { class: 'label' }, label),
    h('select', { onchange: (e: Event) => onChange((e.target as HTMLSelectElement).value) },
      options.map(([v, t]) => h('option', { value: v, selected: (value ?? '') === v }, t))));
}

function gridTable(s: Summary): HTMLElement {
  return h('table', { class: 'grid' },
    h('thead', null, h('tr', null, h('th', null, 'Sound'), h('th', { class: 'num' }, 'Missed'), h('th', { class: 'num' }, 'Miss rate'))),
    h('tbody', null, CATEGORY_ORDER.map((c) => {
      const g = s.grid[c];
      return h('tr', { class: g.total ? '' : 'empty' },
        h('td', null, CATEGORY_LABEL[c]), h('td', { class: 'num' }, `${g.misses} / ${g.total}`), h('td', { class: 'num' }, pct(g)));
    })));
}

function mixUpList(s: Summary): HTMLElement {
  return s.mixUps.length
    ? h('ol', { class: 'mixups' }, s.mixUps.map((m) => h('li', null, h('strong', null, m.word), ' → ', m.heardAs, h('span', { class: 'muted' }, ` × ${m.count}`))))
    : h('p', { class: 'muted' }, 'No “heard as” answers in this range.');
}

function rangeText(sessions: Session[]): string {
  if (!sessions.length) return 'No sessions';
  const sorted = [...sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const a = fmtDate(sorted[0].startedAt), b = fmtDate(sorted[sorted.length - 1].startedAt);
  return a === b ? a : `${a} to ${b}`;
}

function conditionCounts(sessions: Session[]): string[] {
  const count = (pred: (s: Session) => boolean) => sessions.filter(pred).length;
  const out: string[] = [];
  const add = (label: string, n: number) => { if (n) out.push(`${label}: ${n}`); };
  add('Aids in', count((s) => s.aids === 'in')); add('Aids out', count((s) => s.aids === 'out'));
  add('Both ears', count((s) => s.ear === 'both')); add('Left only', count((s) => s.ear === 'left')); add('Right only', count((s) => s.ear === 'right'));
  add('Quiet room', count((s) => s.room === 'quiet')); add('Noisy room', count((s) => s.room === 'noisy'));
  add('Phone voice', count((s) => s.voice === 'phone'));
  const dists = [...new Set(sessions.map((s) => s.distanceM))].sort((x, y) => x - y);
  if (dists.length) out.push(`Distance: ${dists.map((d) => `${d} m`).join(', ')}`);
  return out;
}

export async function summaryView(params: URLSearchParams): Promise<Child[]> {
  const f = filtersFromParams(params);
  const s = await load(f);
  const set = (patch: Partial<Filters>) => go(`/summary${paramsFromFilters({ ...f, ...patch })}`);
  const allCount = await db.sessions.count();
  const notes = s.sessions.filter((x) => x.notes).sort((a, b) => a.startedAt.localeCompare(b.startedAt));

  return [
    h('header', { class: 'top' }, h('h1', null, 'Summary')),
    h('section', { class: 'card filters' },
      select('Aids', f.aids, [['', 'Any'], ['in', 'In'], ['out', 'Out']], (v) => set({ aids: (v || undefined) as Filters['aids'] })),
      select('Ear', f.ear, [['', 'Any'], ['both', 'Both'], ['left', 'Left only'], ['right', 'Right only']], (v) => set({ ear: (v || undefined) as Filters['ear'] })),
      select('Room', f.room, [['', 'Any'], ['quiet', 'Quiet'], ['noisy', 'Noisy']], (v) => set({ room: (v || undefined) as Filters['room'] })),
      h('label', { class: 'filter' }, h('span', { class: 'label' }, 'From'), h('input', { type: 'date', value: f.from ?? '', onchange: (e: Event) => set({ from: (e.target as HTMLInputElement).value || undefined }) })),
      h('label', { class: 'filter' }, h('span', { class: 'label' }, 'To'), h('input', { type: 'date', value: f.to ?? '', onchange: (e: Event) => set({ to: (e.target as HTMLInputElement).value || undefined }) })),
      h('label', { class: 'check wide' }, h('input', { type: 'checkbox', checked: !!f.includePhoneVoice, onchange: (e: Event) => set({ includePhoneVoice: (e.target as HTMLInputElement).checked || undefined }) }), 'Include phone-voice sessions')),
    h('section', { class: 'card' },
      h('p', null, h('strong', null, `${s.sessions.length} session${s.sessions.length === 1 ? '' : 's'}`), ` · ${rangeText(s.sessions)} · ${s.trials.length} words logged`),
      allCount > s.sessions.length && h('p', { class: 'muted small' }, `${allCount - s.sessions.length} other session(s) hidden by the filters.`),
      gridTable(s),
      h('p', { class: 'muted small' }, '“Heard as” counts as a miss. Shown as raw counts with a percentage.')),
    h('section', { class: 'card' }, h('h2', null, 'Miss rate per session'), trendChart(s.trend)),
    h('section', { class: 'card' }, h('h2', null, 'Common mix-ups'), mixUpList(s)),
    notes.length > 0 && h('section', { class: 'card' }, h('h2', null, 'Session notes'),
      h('ul', { class: 'plain' }, notes.map((n) => h('li', null, h('strong', null, `${fmtDate(n.startedAt)}: `), n.notes)))),
    h('section', { class: 'card' },
      h('a', { class: 'btn primary big', href: `#/print${paramsFromFilters(f)}` }, 'Audiologist view (print / PDF)')),
    h('p', { class: 'note' }, NOT_A_TEST_NOTE),
  ];
}

export async function printView(params: URLSearchParams): Promise<Child[]> {
  const f = filtersFromParams(params);
  const s = await load(f);
  const listeners = [...new Set(s.sessions.map((x) => x.listener))].join(', ');
  const notes = s.sessions.filter((x) => x.notes).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const devices = [...new Set(s.sessions.map((x) => x.deviceNote).filter(Boolean))];
  const filterText = [
    f.aids && `aids ${f.aids}`, f.ear && `ear: ${f.ear}`, f.room && `${f.room} room`,
    f.includePhoneVoice ? 'phone-voice sessions included' : 'phone-voice sessions left out',
  ].filter(Boolean).join(' · ');

  return [
    h('div', { class: 'print-bar no-print' },
      h('a', { class: 'btn', href: `#/summary${location.hash.includes('?') ? `?${location.hash.split('?')[1]}` : ''}` }, '‹ Back'),
      h('button', { class: 'btn primary', onclick: () => window.print() }, 'Print / Save as PDF')),
    h('article', { class: 'print-page' },
      h('h1', null, 'Home speech-sound practice log'),
      h('p', null, listeners && h('strong', null, `Listener: ${listeners} · `), `${rangeText(s.sessions)} · ${s.sessions.length} sessions · ${s.trials.length} words`),
      h('p', { class: 'small' }, `Shown: ${filterText}`),
      h('p', { class: 'small' }, `Conditions: ${conditionCounts(s.sessions).join(' · ') || '–'}`),
      devices.length > 0 && h('p', { class: 'small' }, `Device notes: ${devices.join('; ')}`),
      h('div', { class: 'print-cols' },
        h('div', null, h('h2', null, 'Misses by sound and position'), gridTable(s)),
        h('div', null, h('h2', null, 'Common mix-ups'), mixUpList(s))),
      h('h2', null, 'Miss rate per session'), trendChart(s.trend),
      h('h2', null, 'Sessions'),
      h('table', { class: 'grid compact' },
        h('tbody', null, [...s.sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt)).map((x) => {
          const ts = s.trials.filter((t) => t.sessionId === x.id);
          return h('tr', null, h('td', null, fmtDate(x.startedAt)), h('td', null, conditionsText(x)), h('td', { class: 'num' }, `${ts.filter((t) => t.result !== 'heard').length} / ${ts.length} missed`));
        }))),
      notes.length > 0 && [h('h2', null, 'Notes'), h('ul', { class: 'plain small' }, notes.map((n) => h('li', null, `${fmtDate(n.startedAt)}: ${n.notes}`)))],
      h('footer', { class: 'print-foot' }, 'Home practice log, not a hearing test. ', NOT_A_TEST_NOTE)),
  ];
}
