import { db, itemsById } from '../db';
import { prefs } from '../prefs';
import { isControlItem, planSession } from '../randomiser';
import { newActive, saveDraft } from '../session';
import { getVoices } from '../speech';
import type { Conditions, Item, WordList } from '../types';
import { type Child, h, segmented, toast } from './dom';
import { go } from './router';

const isControlList = (l: WordList, byId: Map<string, Item>) =>
  l.itemIds.length > 0 && l.itemIds.every((id) => { const it = byId.get(id); return !it || isControlItem(it); });

export async function chooseableLists(): Promise<{ lists: WordList[]; byId: Map<string, Item> }> {
  const byId = await itemsById();
  const lists = (await db.lists.orderBy('name').toArray()).filter((l) => !isControlList(l, byId));
  return { lists, byId };
}

/** Start a session from the saved setup. */
export async function startSession(): Promise<void> {
  const p = prefs.get();
  const { lists, byId } = await chooseableLists();
  const chosen = lists.filter((l) => !p.lastListIds || p.lastListIds.includes(l.id));
  const targets = chosen.flatMap((l) => l.itemIds.map((id) => byId.get(id)).filter((x): x is Item => !!x));
  const controls = [...byId.values()].filter(isControlItem);
  const plan = planSession(targets, controls, p.wordCount);
  if (plan.items.length === 0) { toast('Pick at least one word list with words in it.'); go('/setup'); return; }
  if (plan.shortBy > 0) toast(`Only ${plan.items.length} words available in the chosen lists.`);
  const active = newActive(p.lastConditions, plan.items, byId);
  saveDraft(active);
  go('/session');
}

export async function setupView(): Promise<Child[]> {
  const p = prefs.get();
  const c: Conditions = { ...p.lastConditions };
  const { lists, byId } = await chooseableLists();
  const listIds = new Set(p.lastListIds ?? lists.map((l) => l.id));
  let count = p.wordCount;
  const voices = await getVoices();
  if (!voices.length) c.voice = 'live';

  const text = (label: string, key: 'listener' | 'tester' | 'deviceNote' | 'noiseNote', placeholder = '') =>
    h('label', { class: 'field' }, h('span', { class: 'label' }, label),
      h('input', { type: 'text', value: c[key], placeholder, autocomplete: 'off', oninput: (e: Event) => { c[key] = (e.target as HTMLInputElement).value; } }));

  const noiseField = text('What noise? (optional)', 'noiseNote', 'e.g. TV, baby');
  noiseField.hidden = c.room !== 'noisy';
  const phoneNote = h('p', { class: 'note' }, 'Phone voice: the listener hears the phone and marks each word themselves. Phone volume is not calibrated, so these sessions are kept apart in the summary.');
  phoneNote.hidden = c.voice !== 'phone';

  const listBoxes = h('div', { class: 'checks' }, lists.map((l) => {
    const active = l.itemIds.filter((id) => byId.get(id) && !byId.get(id)!.archived).length;
    return h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: listIds.has(l.id), onchange: (e: Event) => {
        if ((e.target as HTMLInputElement).checked) listIds.add(l.id); else listIds.delete(l.id);
      } }),
      h('span', null, l.name, h('span', { class: 'muted' }, ` · ${active} words`)));
  }));

  const save = () => {
    if (!c.listener.trim() || !c.tester.trim()) { toast('Add the listener and tester names.'); return false; }
    if (listIds.size === 0) { toast('Pick at least one word list.'); return false; }
    c.listener = c.listener.trim(); c.tester = c.tester.trim();
    prefs.set({ lastConditions: c, lastListIds: [...listIds], wordCount: count });
    return true;
  };

  return [
    h('header', { class: 'top' }, h('a', { href: '#/', class: 'back', 'aria-label': 'Back' }, '‹'), h('h1', null, 'Session setup')),
    h('form', { class: 'card form', onsubmit: (e: Event) => { e.preventDefault(); if (save()) void startSession(); } },
      h('div', { class: 'two' }, text('Listener', 'listener'), text('Tester', 'tester')),
      segmented('Aids', [['in', 'In'], ['out', 'Out']], c.aids, (v) => { c.aids = v; }),
      segmented('Ear', [['both', 'Both'], ['left', 'Left only'], ['right', 'Right only']], c.ear, (v) => { c.ear = v; }),
      segmented('Distance', [[0.5, '0.5 m'], [1, '1 m'], [2, '2 m'], [3, '3 m']], c.distanceM, (v) => { c.distanceM = v; }),
      segmented('Room', [['quiet', 'Quiet'], ['noisy', 'Noisy']], c.room, (v) => { c.room = v; noiseField.hidden = v !== 'noisy'; }),
      noiseField,
      voices.length
        ? segmented('Voice', [['live', 'Live (you say it)'], ['phone', 'Phone voice']], c.voice, (v) => { c.voice = v; phoneNote.hidden = v !== 'phone'; })
        : h('p', { class: 'muted small' }, 'Phone voice is not available on this browser, so sessions use your live voice.'),
      phoneNote,
      text('Device note (optional)', 'deviceNote', 'e.g. aid model, program 1'),
      h('div', { class: 'field' }, h('div', { class: 'label' }, 'Word lists'), listBoxes,
        h('p', { class: 'muted small' }, 'About 1 in 5 words will be control words (no /s/ or /sh/), mixed in automatically.')),
      segmented('Words per session', [[10, '10'], [15, '15'], [20, '20'], [25, '25'], [30, '30']], count, (v) => { count = v; }),
      h('div', { class: 'sticky-foot' }, h('button', { type: 'submit', class: 'btn primary big' }, 'Start session'))),
  ];
}
