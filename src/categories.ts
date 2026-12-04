import type { Position, TargetSound } from './types';

/** Rows of the miss-rate grid. */
export type Category = 's-start' | 's-middle' | 's-end' | 's-plural' | 'sh' | 'pair-no-s' | 'control';

export const CATEGORY_ORDER: Category[] = ['s-start', 's-middle', 's-end', 's-plural', 'sh', 'pair-no-s', 'control'];

export const CATEGORY_LABEL: Record<Category, string> = {
  's-start': '/s/ start',
  's-middle': '/s/ middle',
  's-end': '/s/ end',
  's-plural': '/s/ plural',
  sh: '/sh/',
  'pair-no-s': 'Pair partner, no /s/ (it, eat, cup)',
  control: 'Control words',
};

export function categoryOf(sound: TargetSound, position: Position, hasPair: boolean): Category {
  if (sound === 'sh') return 'sh';
  if (sound === 's') {
    if (position === 'middle') return 's-middle';
    if (position === 'end') return 's-end';
    if (position === 'plural') return 's-plural';
    return 's-start';
  }
  return hasPair ? 'pair-no-s' : 'control';
}

export function isS(c: Category): boolean {
  return c.startsWith('s-');
}
