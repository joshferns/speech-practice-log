import { categoryOf } from './categories';
import { stableUuid } from './ids';
import { isControlItem, planSession, seededRng } from './randomiser';
import { buildSeed } from './seed';
import type { Conditions, Item, Session, Trial } from './types';

/**
 * A made-up, repeatable dataset for checking the summary page.
 * Ten sessions over two weeks; two of them use the phone voice.
 */
export function buildDemo(seed = 7): { sessions: Session[]; trials: Trial[] } {
  const { items } = buildSeed('2025-11-01T00:00:00.000Z');
  const byId = new Map(items.map((i) => [i.id, i]));
  const rng = seededRng(seed);
  const targets = items.filter((i) => !isControlItem(i));
  const controls = items.filter(isControlItem);
  const base: Conditions = {
    listener: 'Demo listener', tester: 'Demo tester', aids: 'in', ear: 'both', distanceM: 1,
    room: 'quiet', noiseNote: '', voice: 'live', deviceNote: 'Demo aids, program 1',
  };
  const plan: Array<Partial<Conditions>> = [
    {}, { aids: 'out' }, {}, { room: 'noisy', noiseNote: 'TV' }, { voice: 'phone' },
    {}, { distanceM: 2 }, { aids: 'out' }, { voice: 'phone' }, { ear: 'left' },
  ];
  const mixUp: Record<string, string> = { sit: 'it', sip: 'ship', seat: 'eat', sand: 'and', bus: 'but', cups: 'cup', sea: 'she', house: 'how' };

  const sessions: Session[] = [];
  const trials: Trial[] = [];
  plan.forEach((over, n) => {
    const c = { ...base, ...over };
    const start = new Date(Date.UTC(2025, 10, 20 + Math.floor(n * 1.4), 13, 30));
    const id = stableUuid(`demo-session:${seed}:${n}`);
    const words = planSession(targets, controls, 20, rng).items;
    words.forEach((it: Item, order) => {
      const cat = categoryOf(it.targetSound, it.position, !!it.pairPartnerId);
      let pMiss = cat === 'control' ? 0.05 : cat === 'pair-no-s' ? 0.1 : cat === 'sh' ? 0.45 : 0.92;
      if (c.aids === 'out') pMiss = Math.min(1, pMiss + 0.2);
      if (c.room === 'noisy') pMiss = Math.min(1, pMiss + 0.1);
      const miss = rng() < pMiss;
      const confusion = mixUp[it.word];
      const result = !miss ? 'heard' : confusion && rng() < 0.7 ? 'heard_as' : 'missed';
      trials.push({
        id: stableUuid(`demo-trial:${seed}:${n}:${order}`),
        sessionId: id, itemId: it.id, wordSnapshot: it.word, targetSound: it.targetSound, position: it.position,
        pairWord: it.pairPartnerId ? byId.get(it.pairPartnerId)?.word : undefined,
        order, result, heardAs: result === 'heard_as' ? confusion : '', repeated: rng() < 0.1,
        at: new Date(start.getTime() + order * 15000).toISOString(),
      });
    });
    sessions.push({
      ...c, id, startedAt: start.toISOString(), endedAt: new Date(start.getTime() + 330000).toISOString(),
      notes: n === 3 ? 'TV on in the next room.' : '', updatedAt: start.toISOString(), demo: true,
    });
  });
  return { sessions, trials };
}
