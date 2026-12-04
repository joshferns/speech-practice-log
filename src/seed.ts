import { stableUuid } from './ids';
import type { Item, Position, TargetSound, WordList } from './types';

// Starter lists from the V1 brief. They are data, editable in the app.
// Words ending in a /z/ sound (nose, eyes) are deliberately left out.

type W = [word: string, sound: TargetSound, pos: Position];

const S_START: W[] = ['sun', 'sit', 'soap', 'sock', 'seat', 'sip', 'sand', 'sail', 'sofa', 'sorry'].map((w) => [w, 's', 'start']);
const S_MIDDLE: W[] = ['pencil', 'glasses', 'lesson', 'basin', 'outside', 'messy', 'faster', 'bicycle'].map((w) => [w, 's', 'middle']);
const S_END: W[] = ['bus', 'house', 'glass', 'rice', 'kiss', 'face', 'juice', 'dress', 'mouse', 'yes'].map((w) => [w, 's', 'end']);
const SH: W[] = [
  ['shoe', 'sh', 'start'], ['ship', 'sh', 'start'], ['shop', 'sh', 'start'], ['sheep', 'sh', 'start'],
  ['fishing', 'sh', 'middle'], ['washing', 'sh', 'middle'],
  ['fish', 'sh', 'end'], ['wash', 'sh', 'end'], ['push', 'sh', 'end'], ['cash', 'sh', 'end'],
];
const CONTROL: W[] = ['moon', 'door', 'ball', 'milk', 'rain', 'hand', 'bird', 'tree'].map((w) => [w, 'none', 'none']);

type Pair = [a: W, b: W];
const PAIRS_NOTHING: Pair[] = [
  ['sit', 'it'], ['seat', 'eat'], ['sat', 'at'], ['sand', 'and'], ['sold', 'old'], ['sink', 'ink'],
].map(([a, b]) => [[a, 's', 'start'], [b, 'none', 'none']]);
const PAIRS_PLURAL: Pair[] = [
  ['cup', 'cups'], ['hat', 'hats'], ['book', 'books'], ['cat', 'cats'],
].map(([a, b]) => [[a, 'none', 'none'], [b, 's', 'plural']]);
const PAIRS_S_SH: Pair[] = [
  [['sip', 's', 'start'], ['ship', 'sh', 'start']],
  [['sea', 's', 'start'], ['she', 'sh', 'start']],
  [['sock', 's', 'start'], ['shock', 'sh', 'start']],
  [['sell', 's', 'start'], ['shell', 'sh', 'start']],
  [['mass', 's', 'end'], ['mash', 'sh', 'end']],
];

export const SEED_LIST_NAMES = {
  sStart: '/s/ start',
  sMiddle: '/s/ middle',
  sEnd: '/s/ end',
  sh: '/sh/',
  pairsNothing: 'Pairs: /s/ vs nothing',
  pairsPlural: 'Pairs: plural /s/',
  pairsSSh: 'Pairs: /s/ vs /sh/',
  control: 'Control (no /s/ or /sh/)',
} as const;

export function buildSeed(now = new Date().toISOString()): { lists: WordList[]; items: Item[] } {
  const items = new Map<string, Item>();
  const itemFor = ([word, sound, pos]: W): Item => {
    const id = stableUuid(`seed-item:${word}`);
    let it = items.get(id);
    if (!it) {
      it = { id, word, targetSound: sound, position: pos, archived: false, updatedAt: now };
      items.set(id, it);
    }
    return it;
  };
  const list = (name: string, words: W[]): WordList => ({
    id: stableUuid(`seed-list:${name}`),
    name,
    itemIds: words.map((w) => itemFor(w).id),
    createdAt: now,
    updatedAt: now,
  });
  const pairList = (name: string, pairs: Pair[]): WordList => {
    const ids: string[] = [];
    for (const [a, b] of pairs) {
      const ia = itemFor(a), ib = itemFor(b);
      ia.pairPartnerId = ib.id;
      ib.pairPartnerId = ia.id;
      ids.push(ia.id, ib.id);
    }
    return { id: stableUuid(`seed-list:${name}`), name, itemIds: ids, createdAt: now, updatedAt: now };
  };
  const N = SEED_LIST_NAMES;
  const lists = [
    list(N.sStart, S_START),
    list(N.sMiddle, S_MIDDLE),
    list(N.sEnd, S_END),
    list(N.sh, SH),
    pairList(N.pairsNothing, PAIRS_NOTHING),
    pairList(N.pairsPlural, PAIRS_PLURAL),
    pairList(N.pairsSSh, PAIRS_S_SH),
    list(N.control, CONTROL),
  ];
  return { lists, items: [...items.values()] };
}
