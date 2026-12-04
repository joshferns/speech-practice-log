import type { Item } from './types';

export type Rng = () => number;

/** Small seedable PRNG (mulberry32) so tests and the demo data are repeatable. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: readonly T[], rng: Rng = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function arePartners(a: Item, b: Item): boolean {
  return a.pairPartnerId === b.id || b.pairPartnerId === a.id;
}

export function isControlItem(it: Item): boolean {
  return it.targetSound === 'none' && !it.pairPartnerId;
}

export const CONTROL_SHARE = 0.2;

export interface Plan {
  items: Item[];
  /** Fewer words than asked for, because the chosen lists are too short. */
  shortBy: number;
}

/**
 * Build the word order for a session.
 *  - targets: words from the chosen lists (control words in them are ignored)
 *  - controls: pool of control words (no /s/ or /sh/, not part of a pair)
 * About 20% of the session is control words. Order is shuffled and the two
 * words of a minimal pair are never next to each other.
 */
export function planSession(targets: Item[], controls: Item[], count: number, rng: Rng = Math.random): Plan {
  const uniq = (xs: Item[]) => [...new Map(xs.filter((x) => !x.archived).map((x) => [x.id, x])).values()];
  const tPool = uniq(targets).filter((x) => !isControlItem(x));
  const cPool = uniq(controls).filter(isControlItem);

  let nControl = Math.min(cPool.length, Math.round(count * CONTROL_SHARE));
  const nTarget = Math.min(tPool.length, count - nControl);
  // Lists too short: keep controls at about 20% of the words we actually have.
  if (nTarget < count - nControl) {
    nControl = Math.min(cPool.length, Math.round((nTarget * CONTROL_SHARE) / (1 - CONTROL_SHARE)));
  }
  if (nTarget === 0) nControl = 0;

  const chosen = [...pickTargets(tPool, nTarget, rng), ...shuffle(cPool, rng).slice(0, nControl)];
  const items = orderWithoutAdjacentPairs(chosen, rng);
  return { items, shortBy: count - items.length };
}

/** Prefer taking both words of a pair when there is room, so pairs get compared. */
function pickTargets(pool: Item[], n: number, rng: Rng): Item[] {
  const shuffled = shuffle(pool, rng);
  const byId = new Map(pool.map((x) => [x.id, x]));
  const out: Item[] = [];
  const used = new Set<string>();
  for (const it of shuffled) {
    if (out.length >= n) break;
    if (used.has(it.id)) continue;
    const partner = it.pairPartnerId ? byId.get(it.pairPartnerId) : undefined;
    if (partner && !used.has(partner.id)) {
      if (out.length + 2 > n) continue;
      out.push(it, partner); used.add(it.id); used.add(partner.id);
    } else {
      out.push(it); used.add(it.id);
    }
  }
  // Fill any gap left by skipped pairs with single words.
  for (const it of shuffled) {
    if (out.length >= n) break;
    if (!used.has(it.id)) { out.push(it); used.add(it.id); }
  }
  return out;
}

export function hasAdjacentPair(order: Item[]): boolean {
  for (let i = 1; i < order.length; i++) if (arePartners(order[i - 1], order[i])) return true;
  return false;
}

export function orderWithoutAdjacentPairs(items: Item[], rng: Rng = Math.random): Item[] {
  for (let attempt = 0; attempt < 200; attempt++) {
    const order = shuffle(items, rng);
    repair(order);
    if (!hasAdjacentPair(order)) return order;
  }
  // Only reachable when it is impossible (e.g. a session of just one pair).
  return shuffle(items, rng);
}

function repair(order: Item[]): void {
  for (let i = 1; i < order.length; i++) {
    if (!arePartners(order[i - 1], order[i])) continue;
    for (let j = 0; j < order.length; j++) {
      if (j === i || j === i - 1) continue;
      const swapped = order.slice();
      [swapped[i], swapped[j]] = [swapped[j], swapped[i]];
      const ok = [i, j].every((k) =>
        (k === 0 || !arePartners(swapped[k - 1], swapped[k])) &&
        (k === swapped.length - 1 || !arePartners(swapped[k], swapped[k + 1])));
      if (ok) { [order[i], order[j]] = [order[j], order[i]]; break; }
    }
  }
}
