import { CATEGORY_LABEL, CATEGORY_ORDER, categoryOf } from '../categories';
import { db } from '../db';
import { clearDraft, current, loadDraft, mark, saveActive, saveDraft, skip, undo, type ActiveSession } from '../session';
import { speak } from '../speech';
import type { Mark } from '../types';
import { type Child, h, sheet, toast } from './dom';
import { go } from './router';

const norm = (s: string) => s.trim().toLowerCase().replace(/[^a-z']/g, '');

export async function practiceView(): Promise<Child[]> {
  const a = loadDraft();
  if (!a) { go('/'); return []; }
  if (!current(a)) { go('/end'); return []; }
  const root = h('div', { class: 'practice' });
  const render = a.conditions.voice === 'phone' ? renderPhone : renderLive;
  render(root, a);
  return [root];
}

function topBar(a: ActiveSession, rerender: () => void): HTMLElement {
  return h('div', { class: 'pbar' },
    h('button', { class: 'btn small', onclick: () => go('/end') }, 'End'),
    h('div', { class: 'progress', 'aria-live': 'polite' }, `${a.index + 1} / ${a.words.length}`),
    h('button', {
      class: 'btn small', disabled: a.history.length === 0,
      onclick: () => { if (undo(a)) { saveDraft(a); toast('Last mark undone'); rerender(); } },
    }, 'Undo'),
    h('div', { class: 'bar', style: `--p:${(a.index / a.words.length) * 100}%`, 'aria-hidden': 'true' }));
}

function advance(a: ActiveSession, root: HTMLElement, render: (r: HTMLElement, a: ActiveSession) => void): void {
  saveDraft(a);
  if (!current(a)) { go('/end'); return; }
  render(root, a);
}

// ---------- Live voice: tester sees the word and marks what the listener said ----------

function renderLive(root: HTMLElement, a: ActiveSession): void {
  const w = current(a)!;
  let repeated = false;
  const rerender = () => renderLive(root, a);
  const doMark = (m: Mark, heardAs = '') => { mark(a, m, heardAs, repeated); advance(a, root, renderLive); };
  const repBtn = h('button', {
    class: 'toggle', 'aria-pressed': 'false',
    onclick: () => { repeated = !repeated; repBtn.setAttribute('aria-pressed', String(repeated)); repBtn.classList.toggle('on', repeated); },
  }, 'Said it twice');

  root.replaceChildren(
    topBar(a, rerender),
    h('div', { class: 'word-area' },
      h('div', { class: 'muted small' }, 'Cover your mouth and say'),
      h('div', { class: 'word', lang: 'en' }, w.word),
      h('div', { class: 'row center' }, repBtn, h('button', { class: 'btn ghost small', onclick: () => { skip(a); advance(a, root, renderLive); } }, 'Skip'))),
    h('div', { class: 'marks' },
      h('button', { class: 'mark heard', onclick: () => doMark('heard') }, 'Heard'),
      h('button', { class: 'mark missed', onclick: () => doMark('missed') }, 'Missed'),
      h('button', { class: 'mark as', onclick: () => void heardAsSheet(a, (m, text) => doMark(m, text)) }, 'Heard as…')));
}

async function heardAsSheet(a: ActiveSession, done: (m: Mark, text: string) => void): Promise<void> {
  const w = current(a)!;
  const past = await db.trials.where('itemId').equals(w.itemId).filter((t) => t.result === 'heard_as').toArray();
  const recent = [...new Set(past.sort((x, y) => y.at.localeCompare(x.at)).map((t) => t.heardAs.toLowerCase()))];
  const chips = [...new Set([w.pairWord, ...recent].filter((x): x is string => !!x && norm(x) !== norm(w.word)))].slice(0, 5);

  sheet(`“${w.word}” heard as…`, (close) => {
    const input = h('input', { type: 'text', placeholder: 'Type what they said', autocomplete: 'off', autocapitalize: 'none', enterkeyhint: 'done' });
    const submit = () => {
      const v = input.value.trim();
      if (!v) { input.focus(); return; }
      close();
      done(norm(v) === norm(w.word) ? 'heard' : 'heard_as', v);
    };
    return [
      h('div', { class: 'chips' },
        chips.map((c) => h('button', { class: 'chip', onclick: () => { close(); done('heard_as', c); } }, c)),
        h('button', { class: 'chip', onclick: () => { close(); done('missed', ''); } }, 'nothing')),
      h('form', { class: 'row', onsubmit: (e: Event) => { e.preventDefault(); submit(); } },
        input, h('button', { type: 'submit', class: 'btn primary' }, 'Save')),
    ];
  });
}

// ---------- Phone voice: the phone says the word; the listener marks it themselves ----------

function renderPhone(root: HTMLElement, a: ActiveSession): void {
  const w = current(a)!;
  let plays = 0;
  const play = () => { plays++; void speak(w.word); };
  const rerender = () => renderPhone(root, a);
  const input = h('input', { type: 'text', placeholder: 'What did you hear?', autocomplete: 'off', autocapitalize: 'none', enterkeyhint: 'done', 'aria-label': 'What did you hear?' });

  const reveal = (typed: string) => {
    let m: Mark = !typed.trim() ? 'missed' : norm(typed) === norm(w.word) ? 'heard' : 'heard_as';
    const choices = h('div', { class: 'seg' });
    const opts: Array<[Mark, string]> = [['heard', 'Heard'], ['missed', 'Missed']];
    if (typed.trim() && norm(typed) !== norm(w.word)) opts.push(['heard_as', `Heard as “${typed.trim()}”`]);
    const drawChoices = () => choices.replaceChildren(...opts.map(([v, label]) =>
      h('button', { type: 'button', class: v === m ? 'on' : '', 'aria-pressed': String(v === m), onclick: () => { m = v; drawChoices(); } }, label)));
    drawChoices();
    root.replaceChildren(
      topBar(a, rerender),
      h('div', { class: 'word-area' },
        h('div', { class: 'muted small' }, 'The word was'),
        h('div', { class: 'word' }, w.word),
        typed.trim() ? h('p', null, `You wrote: “${typed.trim()}”`) : h('p', null, 'You didn’t catch it.')),
      h('div', { class: 'marks' },
        h('div', { class: 'label' }, 'Log it as'), choices,
        h('button', { class: 'mark heard', onclick: () => { mark(a, m, typed, plays > 1); advance(a, root, renderPhone); } }, 'Next word')));
  };

  root.replaceChildren(
    topBar(a, rerender),
    h('div', { class: 'word-area' },
      h('button', { class: 'play', onclick: play, 'aria-label': 'Play the word again' }, '▶ Play again'),
      h('p', { class: 'muted small' }, 'The word stays hidden until you mark it.')),
    h('form', { class: 'marks', onsubmit: (e: Event) => { e.preventDefault(); reveal(input.value); } },
      input,
      h('button', { type: 'submit', class: 'mark heard' }, 'Show the word'),
      h('button', { type: 'button', class: 'mark missed', onclick: () => reveal('') }, 'Didn’t catch it'),
      h('button', { type: 'button', class: 'btn ghost small', onclick: () => { skip(a); advance(a, root, renderPhone); } }, 'Skip')));
  setTimeout(play, 300);
}

// ---------- End of session ----------

export async function endView(): Promise<Child[]> {
  const a = loadDraft();
  if (!a) { go('/'); return []; }
  const misses = a.trials.filter((t) => t.result !== 'heard');
  const rows = CATEGORY_ORDER.map((cat) => {
    const ts = a.trials.filter((t) => categoryOf(t.targetSound, t.position, !!t.pairWord) === cat);
    const ms = ts.filter((t) => t.result !== 'heard');
    return { cat, ts, ms };
  }).filter((r) => r.ts.length);
  const notes = h('textarea', { rows: 3, placeholder: 'Anything worth telling the audiologist? (optional)' });
  const left = a.words.length - a.index;

  return [
    h('header', { class: 'top' }, h('h1', null, 'Session recap')),
    h('section', { class: 'card' },
      h('p', { class: 'big-num' }, `${misses.length} of ${a.trials.length} missed`),
      left > 0 && h('p', { class: 'muted' }, `${left} word${left === 1 ? '' : 's'} not reached.`),
      h('table', { class: 'grid' },
        h('thead', null, h('tr', null, h('th', null, 'Sound'), h('th', null, 'Missed'), h('th', null, 'Words missed'))),
        h('tbody', null, rows.map((r) => h('tr', null,
          h('td', null, CATEGORY_LABEL[r.cat]),
          h('td', { class: 'num' }, `${r.ms.length} / ${r.ts.length}`),
          h('td', null, r.ms.map((t) => (t.result === 'heard_as' ? `${t.wordSnapshot} → ${t.heardAs}` : t.wordSnapshot)).join(', ') || '–')))))),
    h('section', { class: 'card' },
      h('label', { class: 'field' }, h('span', { class: 'label' }, 'Notes'), notes),
      h('button', {
        class: 'btn primary big',
        onclick: async () => {
          if (a.trials.length === 0) { toast('Nothing logged yet.'); return; }
          await saveActive(a, notes.value);
          toast('Session saved');
          go('/');
        },
      }, 'Save session'),
      left > 0 && h('button', { class: 'btn', onclick: () => go('/session') }, 'Keep going'),
      h('button', { class: 'btn ghost', onclick: () => { if (confirm('Discard this session? Nothing will be saved.')) { clearDraft(); go('/'); } } }, 'Discard session')),
  ];
}
