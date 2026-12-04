import { trialsCsv } from '../csv';
import { db, exportAll, importAll } from '../db';
import { buildDemo } from '../demo';
import { prefs } from '../prefs';
import { getVoices, speak, speechSupported } from '../speech';
import { type Child, NOT_A_TEST_NOTE, download, h, toast } from './dom';
import { go } from './router';

const stamp = () => new Date().toISOString().slice(0, 10);

export async function dataView(): Promise<Child[]> {
  const [sessions, trials] = await Promise.all([db.sessions.count(), db.trials.count()]);
  const demoCount = await db.sessions.filter((s) => !!s.demo).count();
  const voices = await getVoices();
  const p = prefs.get();

  const fileInput = h('input', {
    type: 'file', accept: 'application/json,.json', hidden: true,
    onchange: async (e: Event) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const r = await importAll(JSON.parse(await file.text()));
        toast(`Imported: ${r.added} new, ${r.updated} updated, ${r.unchanged} already here`);
        go('/data');
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Could not read that file.');
      }
    },
  });

  const voiceSection = speechSupported() && voices.length
    ? h('section', { class: 'card' },
      h('h2', null, 'Phone voice'),
      h('p', { class: 'muted small' }, 'Used for solo practice. Phone volume is not calibrated.'),
      h('label', { class: 'field' }, h('span', { class: 'label' }, 'Voice'),
        h('select', { onchange: (e: Event) => prefs.set({ voiceURI: (e.target as HTMLSelectElement).value }) },
          voices.map((v, i) => h('option', { value: v.voiceURI, selected: p.voiceURI ? v.voiceURI === p.voiceURI : i === 0 }, `${v.name} (${v.lang})`)))),
      h('label', { class: 'field' }, h('span', { class: 'label' }, 'Speed'),
        h('input', { type: 'range', min: 0.5, max: 1.3, step: 0.1, value: p.rate, onchange: (e: Event) => prefs.set({ rate: Number((e.target as HTMLInputElement).value) }) })),
      h('button', { class: 'btn', onclick: () => void speak('sun') }, 'Hear a sample'))
    : h('section', { class: 'card' }, h('h2', null, 'Phone voice'), h('p', { class: 'muted' }, 'No phone voice is available in this browser, so phone-voice sessions are turned off.'));

  return [
    h('header', { class: 'top' }, h('h1', null, 'Data and settings')),
    h('section', { class: 'card' },
      h('h2', null, 'Export'),
      h('p', { class: 'muted small' }, `${sessions} sessions, ${trials} words logged. Everything stays on this phone unless you export it.`),
      h('button', {
        class: 'btn', onclick: async () => download(`speech-practice-${stamp()}.csv`, trialsCsv(await db.sessions.toArray(), await db.trials.toArray()), 'text/csv'),
      }, 'Download CSV (spreadsheet)'),
      h('button', {
        class: 'btn', onclick: async () => download(`speech-practice-backup-${stamp()}.json`, JSON.stringify(await exportAll(), null, 1), 'application/json'),
      }, 'Download JSON backup')),
    h('section', { class: 'card' },
      h('h2', null, 'Import'),
      h('p', { class: 'muted small' }, 'Load a JSON backup from this or another phone. It is merged in: nothing is duplicated and nothing here is deleted.'),
      fileInput,
      h('button', { class: 'btn', onclick: () => fileInput.click() }, 'Import JSON backup')),
    voiceSection,
    h('section', { class: 'card' },
      h('h2', null, 'Demo data'),
      h('p', { class: 'muted small' }, 'Made-up sessions for trying out the summary page. Marked “demo” in History.'),
      demoCount === 0
        ? h('button', {
          class: 'btn', onclick: async () => {
            const d = buildDemo();
            await db.transaction('rw', db.sessions, db.trials, async () => { await db.sessions.bulkPut(d.sessions); await db.trials.bulkPut(d.trials); });
            toast('Demo data loaded'); go('/summary');
          },
        }, 'Load demo data')
        : h('button', {
          class: 'btn', onclick: async () => {
            const ids = (await db.sessions.filter((s) => !!s.demo).toArray()).map((s) => s.id);
            await db.transaction('rw', db.sessions, db.trials, async () => { await db.trials.where('sessionId').anyOf(ids).delete(); await db.sessions.bulkDelete(ids); });
            toast('Demo data removed'); go('/data');
          },
        }, `Remove demo data (${demoCount} sessions)`)),
    h('p', { class: 'note' }, NOT_A_TEST_NOTE),
  ];
}
