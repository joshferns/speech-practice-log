import { CATEGORY_LABEL } from '../categories';
import { db } from '../db';
import { conditionsText } from '../session';
import { groupBy, trialCategory } from '../stats';
import { type Child, fmtDate, fmtTime, h, toast } from './dom';
import { go } from './router';

export async function historyView(): Promise<Child[]> {
  const sessions = await db.sessions.orderBy('startedAt').reverse().toArray();
  const bySession = groupBy(await db.trials.toArray(), (t) => t.sessionId);
  return [
    h('header', { class: 'top' }, h('h1', null, 'History')),
    sessions.length === 0
      ? h('section', { class: 'card' }, h('p', { class: 'muted' }, 'No sessions yet. Start one from Home.'))
      : h('ul', { class: 'cards' }, sessions.map((s) => {
        const ts = bySession.get(s.id) ?? [];
        const misses = ts.filter((t) => t.result !== 'heard').length;
        return h('li', null, h('a', { class: 'card link', href: `#/history/${s.id}` },
          h('div', { class: 'row spread' }, h('strong', null, `${fmtDate(s.startedAt)}, ${fmtTime(s.startedAt)}`), h('span', null, `${misses} / ${ts.length} missed`)),
          h('div', { class: 'muted small' }, conditionsText(s)),
          (s.demo || s.voice === 'phone') && h('div', { class: 'tags' }, s.demo && h('span', { class: 'tag' }, 'demo'), s.voice === 'phone' && h('span', { class: 'tag' }, 'phone voice'))));
      })),
  ];
}

export async function sessionDetailView(id: string): Promise<Child[]> {
  const s = await db.sessions.get(id);
  if (!s) { go('/history'); return []; }
  const ts = (await db.trials.where('sessionId').equals(id).toArray()).sort((a, b) => a.order - b.order);
  const notes = h('textarea', { rows: 3, value: s.notes });
  return [
    h('header', { class: 'top' }, h('a', { href: '#/history', class: 'back', 'aria-label': 'Back' }, '‹'), h('h1', null, fmtDate(s.startedAt))),
    h('section', { class: 'card' },
      h('p', null, `${s.tester} saying, ${s.listener} listening · ${fmtTime(s.startedAt)}`),
      h('p', null, conditionsText(s)),
      s.deviceNote && h('p', { class: 'muted' }, s.deviceNote)),
    h('section', { class: 'card' },
      h('table', { class: 'grid' },
        h('thead', null, h('tr', null, h('th', null, '#'), h('th', null, 'Word'), h('th', null, 'Sound'), h('th', null, 'Logged'))),
        h('tbody', null, ts.map((t) => h('tr', { class: t.result === 'heard' ? '' : 'miss' },
          h('td', { class: 'num' }, t.order + 1),
          h('td', null, t.wordSnapshot, t.repeated ? ' (said twice)' : ''),
          h('td', { class: 'muted small' }, CATEGORY_LABEL[trialCategory(t)]),
          h('td', null, t.result === 'heard' ? 'Heard' : t.result === 'missed' ? 'Missed' : `Heard as “${t.heardAs}”`)))))),
    h('section', { class: 'card' },
      h('label', { class: 'field' }, h('span', { class: 'label' }, 'Notes'), notes),
      h('button', { class: 'btn', onclick: async () => { await db.sessions.update(id, { notes: notes.value.trim(), updatedAt: new Date().toISOString() }); toast('Notes saved'); } }, 'Save notes'),
      h('button', {
        class: 'btn danger',
        onclick: async () => {
          if (!confirm('Delete this session and its words? This cannot be undone.')) return;
          await db.transaction('rw', db.sessions, db.trials, async () => {
            await db.trials.where('sessionId').equals(id).delete();
            await db.sessions.delete(id);
          });
          toast('Session deleted');
          go('/history');
        },
      }, 'Delete session')),
  ];
}
