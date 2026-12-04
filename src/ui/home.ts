import { db } from '../db';
import { prefs } from '../prefs';
import { clearDraft, conditionsText, loadDraft } from '../session';
import { type Child, NOT_A_TEST_NOTE, fmtDate, fmtTime, h } from './dom';
import { go } from './router';
import { startSession } from './setup';

export async function homeView(): Promise<Child[]> {
  const draft = loadDraft();
  const p = prefs.get();
  const c = p.lastConditions;
  const recent = await db.sessions.orderBy('startedAt').reverse().limit(3).toArray();
  const counts = await Promise.all(recent.map(async (s) => {
    const ts = await db.trials.where('sessionId').equals(s.id).toArray();
    return { misses: ts.filter((t) => t.result !== 'heard').length, total: ts.length };
  }));
  const ready = !!(c.listener && c.tester);

  return [
    h('header', { class: 'top' }, h('h1', null, 'Speech-Sound Practice Log')),
    draft && h('section', { class: 'card accent' },
      h('h2', null, 'Session in progress'),
      h('p', null, `${draft.index} of ${draft.words.length} words done · started ${fmtTime(draft.startedAt)}`),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => go('/session') }, 'Continue'),
        h('button', { class: 'btn', onclick: () => { if (confirm('Discard this unfinished session?')) { clearDraft(); go('/'); } } }, 'Discard'))),
    !draft && h('section', { class: 'card' },
      h('h2', null, ready ? 'Same as last time' : 'Set up your first session'),
      ready && h('p', { class: 'muted' }, `${c.tester} saying, ${c.listener} listening`),
      ready && h('p', null, conditionsText(c)),
      ready && c.deviceNote && h('p', { class: 'muted' }, c.deviceNote),
      ready && h('p', { class: 'muted' }, `${p.wordCount} words`),
      h('button', { class: 'btn primary big', onclick: () => (ready ? startSession() : go('/setup')) }, ready ? 'Start session' : 'Set up session'),
      ready && h('button', { class: 'btn ghost', onclick: () => go('/setup') }, 'Change setup')),
    h('section', { class: 'card' },
      h('h2', null, 'Recent sessions'),
      recent.length === 0
        ? h('p', { class: 'muted' }, 'No sessions yet.')
        : h('ul', { class: 'plain' }, recent.map((s, i) =>
          h('li', null, h('a', { href: `#/history/${s.id}` }, h('strong', null, `${fmtDate(s.startedAt)}`), ` · ${counts[i].misses} of ${counts[i].total} missed`),
            h('div', { class: 'muted small' }, conditionsText(s))))),
      recent.length > 0 && h('a', { class: 'btn ghost', href: '#/summary' }, 'See summary')),
    h('p', { class: 'note' }, NOT_A_TEST_NOTE),
  ];
}
