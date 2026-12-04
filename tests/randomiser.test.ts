import { describe, expect, it } from 'vitest';
import { arePartners, hasAdjacentPair, isControlItem, orderWithoutAdjacentPairs, planSession, seededRng } from '../src/randomiser';
import { buildSeed, SEED_LIST_NAMES } from '../src/seed';
import type { Item } from '../src/types';

const { lists, items } = buildSeed();
const byId = new Map(items.map((i) => [i.id, i]));
const listItems = (name: string) => lists.find((l) => l.name === name)!.itemIds.map((id) => byId.get(id)!);
const controls = items.filter(isControlItem);
const allTargets = items.filter((i) => !isControlItem(i));
const pairsOnly = [...listItems(SEED_LIST_NAMES.pairsNothing), ...listItems(SEED_LIST_NAMES.pairsSSh), ...listItems(SEED_LIST_NAMES.pairsPlural)];

describe('planSession', () => {
  it('never puts minimal-pair partners next to each other (1000 seeds, pair-heavy lists)', () => {
    for (let seed = 1; seed <= 1000; seed++) {
      const { items: order } = planSession(pairsOnly, controls, 20, seededRng(seed));
      expect(hasAdjacentPair(order)).toBe(false);
    }
  });

  it('mixes in about 20% control words', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { items: order } = planSession(allTargets, controls, 20, seededRng(seed));
      expect(order).toHaveLength(20);
      expect(order.filter(isControlItem)).toHaveLength(4);
    }
    const { items: order10 } = planSession(allTargets, controls, 10, seededRng(3));
    expect(order10.filter(isControlItem)).toHaveLength(2);
  });

  it('does not repeat words within a session', () => {
    const { items: order } = planSession(allTargets, controls, 30, seededRng(9));
    expect(new Set(order.map((i) => i.id)).size).toBe(order.length);
  });

  it('ignores control words inside the chosen lists and archived words', () => {
    const archived = { ...listItems(SEED_LIST_NAMES.sStart)[0], archived: true };
    const targets = [archived, ...listItems(SEED_LIST_NAMES.sStart).slice(1), ...controls];
    const { items: order } = planSession(targets, controls, 20, seededRng(1));
    expect(order.find((i) => i.id === archived.id)).toBeUndefined();
    // 9 target words left, so controls are scaled to ~20% of the session: 2.
    expect(order.filter((i) => !isControlItem(i))).toHaveLength(9);
    expect(order.filter(isControlItem)).toHaveLength(2);
  });

  it('reports a short session when the lists are too small', () => {
    const plan = planSession(listItems(SEED_LIST_NAMES.sMiddle), controls, 20, seededRng(1));
    expect(plan.items.length).toBe(10);
    expect(plan.shortBy).toBe(10);
  });

  it('returns nothing when no target words are chosen', () => {
    expect(planSession([], controls, 20).items).toHaveLength(0);
  });

  it('takes both words of a pair when there is room', () => {
    const { items: order } = planSession(listItems(SEED_LIST_NAMES.pairsSSh), [], 10, seededRng(5));
    const ids = new Set(order.map((i) => i.id));
    for (const it of order) if (it.pairPartnerId) expect(ids.has(it.pairPartnerId)).toBe(true);
  });
});

describe('orderWithoutAdjacentPairs', () => {
  const mk = (id: string, partner?: string): Item => ({ id, word: id, targetSound: 's', position: 'start', pairPartnerId: partner, archived: false, updatedAt: '' });

  it('separates pairs even when half the words are pairs', () => {
    const xs = [mk('a', 'b'), mk('b', 'a'), mk('c', 'd'), mk('d', 'c'), mk('e')];
    for (let s = 0; s < 200; s++) expect(hasAdjacentPair(orderWithoutAdjacentPairs(xs, seededRng(s)))).toBe(false);
  });

  it('treats a one-way partner link as a pair', () => {
    expect(arePartners(mk('a', 'b'), mk('b'))).toBe(true);
  });
});
