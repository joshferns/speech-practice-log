import { db, itemsById } from '../db';
import { uuid } from '../ids';
import type { Item, Position, TargetSound, WordList } from '../types';
import { type Child, h, segmented, sheet, toast } from './dom';
import { go } from './router';

const SOUND_LABEL: Record<TargetSound, string> = { s: '/s/', sh: '/sh/', none: 'no /s/ or /sh/' };
const tagText = (it: Item) => (it.targetSound === 'none' ? SOUND_LABEL.none : `${SOUND_LABEL[it.targetSound]} ${it.position}`);

export async function listsView(): Promise<Child[]> {
  const lists = await db.lists.orderBy('name').toArray();
  const byId = await itemsById();
  return [
    h('header', { class: 'top' }, h('h1', null, 'Word lists')),
    h('ul', { class: 'cards' }, lists.map((l) => {
      const active = l.itemIds.filter((id) => byId.get(id) && !byId.get(id)!.archived);
      return h('li', null, h('a', { class: 'card link', href: `#/lists/${l.id}` },
        h('div', { class: 'row spread' }, h('strong', null, l.name), h('span', { class: 'muted' }, `${active.length} words`)),
        h('div', { class: 'muted small clip' }, active.map((id) => byId.get(id)!.word).join(', '))));
    })),
    h('section', { class: 'card' },
      h('button', {
        class: 'btn', onclick: async () => {
          const name = prompt('Name for the new list');
          if (!name?.trim()) return;
          const now = new Date().toISOString();
          const list: WordList = { id: uuid(), name: name.trim(), itemIds: [], createdAt: now, updatedAt: now };
          await db.lists.add(list);
          go(`/lists/${list.id}`);
        },
      }, '+ New list'),
      h('p', { class: 'muted small' }, 'Editing a word never changes past sessions; each session keeps its own copy of the words.')),
  ];
}

export async function listDetailView(id: string): Promise<Child[]> {
  const list = await db.lists.get(id);
  if (!list) { go('/lists'); return []; }
  const byId = await itemsById();
  const items = list.itemIds.map((i) => byId.get(i)).filter((x): x is Item => !!x);
  const refresh = () => go(`/lists/${id}`);

  return [
    h('header', { class: 'top' }, h('a', { href: '#/lists', class: 'back', 'aria-label': 'Back' }, '‹'), h('h1', null, list.name)),
    h('section', { class: 'card' },
      h('ul', { class: 'words' }, items.map((it) => h('li', { class: it.archived ? 'archived' : '' },
        h('button', { class: 'word-row', onclick: () => editItem(it, list, byId, refresh) },
          h('span', { class: 'w' }, it.word),
          h('span', { class: 'muted small' }, tagText(it), it.pairPartnerId && byId.get(it.pairPartnerId) ? ` · pair: ${byId.get(it.pairPartnerId)!.word}` : '', it.archived ? ' · archived' : ''))))),
      items.length === 0 && h('p', { class: 'muted' }, 'No words yet.'),
      h('button', { class: 'btn primary', onclick: () => editItem(null, list, byId, refresh) }, '+ Add word')),
    h('section', { class: 'card' },
      h('button', {
        class: 'btn', onclick: async () => {
          const name = prompt('List name', list.name);
          if (!name?.trim()) return;
          await db.lists.update(id, { name: name.trim(), updatedAt: new Date().toISOString() });
          refresh();
        },
      }, 'Rename list')),
  ];
}

function editItem(existing: Item | null, list: WordList, byId: Map<string, Item>, done: () => void): void {
  const it: Item = existing
    ? { ...existing }
    : { id: uuid(), word: '', targetSound: 's', position: 'start', archived: false, updatedAt: '' };
  const posField = h('div');
  const drawPos = () => posField.replaceChildren(it.targetSound === 'none'
    ? h('p', { class: 'muted small' }, 'Control words have no position.')
    : segmented('Position', [['start', 'Start'], ['middle', 'Middle'], ['end', 'End'], ['plural', 'Plural']] as Array<[Position, string]>, it.position === 'none' ? 'start' : it.position, (v) => { it.position = v; }));
  drawPos();
  const others = [...byId.values()].filter((x) => x.id !== it.id && !x.archived).sort((a, b) => a.word.localeCompare(b.word));
  const pair = h('select', null, h('option', { value: '' }, 'None'),
    others.map((o) => h('option', { value: o.id, selected: o.id === it.pairPartnerId }, o.word)));

  sheet(existing ? 'Edit word' : 'Add word', (close) => [
    h('form', {
      class: 'form', onsubmit: async (e: Event) => {
        e.preventDefault();
        const word = (e.target as HTMLFormElement).querySelector('input')!.value.trim().toLowerCase();
        if (!word) { toast('Type a word.'); return; }
        const now = new Date().toISOString();
        it.word = word;
        if (it.targetSound === 'none') it.position = 'none';
        else if (it.position === 'none') it.position = 'start';
        const oldPartner = existing?.pairPartnerId;
        it.pairPartnerId = pair.value || undefined;
        it.updatedAt = now;
        await db.transaction('rw', db.items, db.lists, async () => {
          // Keep pair links two-way.
          if (oldPartner && oldPartner !== it.pairPartnerId) await db.items.update(oldPartner, { pairPartnerId: undefined, updatedAt: now });
          if (it.pairPartnerId) {
            const p = byId.get(it.pairPartnerId)!;
            if (p.pairPartnerId && p.pairPartnerId !== it.id) await db.items.update(p.pairPartnerId, { pairPartnerId: undefined, updatedAt: now });
            await db.items.update(p.id, { pairPartnerId: it.id, updatedAt: now });
          }
          await db.items.put(it);
          if (!existing) await db.lists.update(list.id, { itemIds: [...list.itemIds, it.id], updatedAt: now });
        });
        close();
        done();
      },
    },
    h('label', { class: 'field' }, h('span', { class: 'label' }, 'Word'), h('input', { type: 'text', value: it.word, autocomplete: 'off', autocapitalize: 'none', required: true })),
    segmented('Target sound', [['s', '/s/'], ['sh', '/sh/'], ['none', 'Neither']] as Array<[TargetSound, string]>, it.targetSound, (v) => { it.targetSound = v; drawPos(); }),
    posField,
    h('label', { class: 'field' }, h('span', { class: 'label' }, 'Minimal-pair partner (optional)'), pair),
    h('button', { type: 'submit', class: 'btn primary big' }, 'Save'),
    existing && h('button', {
      type: 'button', class: 'btn', onclick: async () => {
        await db.items.update(it.id, { archived: !existing.archived, updatedAt: new Date().toISOString() });
        close(); done();
      },
    }, existing.archived ? 'Unarchive (use it again)' : 'Archive (stop using it)'),
    existing && h('button', {
      type: 'button', class: 'btn ghost', onclick: async () => {
        await db.lists.update(list.id, { itemIds: list.itemIds.filter((x) => x !== it.id), updatedAt: new Date().toISOString() });
        close(); done();
      },
    }, 'Remove from this list')),
  ]);
}
