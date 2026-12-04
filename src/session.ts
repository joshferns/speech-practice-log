import { db } from './db';
import { uuid } from './ids';
import type { Conditions, Item, Mark, Session, Trial } from './types';

export interface PlannedWord {
  itemId: string;
  word: string;
  targetSound: Item['targetSound'];
  position: Item['position'];
  pairWord?: string;
}

export interface ActiveSession {
  id: string;
  startedAt: string;
  conditions: Conditions;
  words: PlannedWord[];
  index: number;
  trials: Trial[];
  /** Undo stack: which word index each action was taken on. */
  history: Array<{ kind: 'mark' | 'skip'; index: number }>;
}

const DRAFT_KEY = 'spl:active:v1';

export function newActive(conditions: Conditions, items: Item[], byId: Map<string, Item>): ActiveSession {
  return {
    id: uuid(),
    startedAt: new Date().toISOString(),
    conditions,
    words: items.map((it) => ({
      itemId: it.id, word: it.word, targetSound: it.targetSound, position: it.position,
      pairWord: it.pairPartnerId ? byId.get(it.pairPartnerId)?.word : undefined,
    })),
    index: 0,
    trials: [],
    history: [],
  };
}

export function current(a: ActiveSession): PlannedWord | undefined {
  return a.words[a.index];
}

export function mark(a: ActiveSession, result: Mark, heardAs = '', repeated = false): void {
  const w = current(a);
  if (!w) return;
  a.trials.push({
    id: uuid(), sessionId: a.id, itemId: w.itemId, wordSnapshot: w.word, targetSound: w.targetSound,
    position: w.position, pairWord: w.pairWord, order: a.index, result,
    heardAs: result === 'heard_as' ? heardAs.trim() : '', repeated, at: new Date().toISOString(),
  });
  a.history.push({ kind: 'mark', index: a.index });
  a.index++;
}

export function skip(a: ActiveSession): void {
  if (!current(a)) return;
  a.history.push({ kind: 'skip', index: a.index });
  a.index++;
}

/** Undo the last mark or skip and go back to that word. */
export function undo(a: ActiveSession): boolean {
  const last = a.history.pop();
  if (!last) return false;
  if (last.kind === 'mark') a.trials.pop();
  a.index = last.index;
  return true;
}

export async function saveActive(a: ActiveSession, notes: string): Promise<Session> {
  const now = new Date().toISOString();
  const session: Session = { ...a.conditions, id: a.id, startedAt: a.startedAt, endedAt: now, notes: notes.trim(), updatedAt: now };
  await db.transaction('rw', db.sessions, db.trials, async () => {
    await db.sessions.put(session);
    await db.trials.bulkPut(a.trials);
  });
  clearDraft();
  return session;
}

export function saveDraft(a: ActiveSession): void {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(a)); } catch { /* storage full or blocked */ }
}

export function loadDraft(): ActiveSession | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as ActiveSession) : null;
  } catch { return null; }
}

export function clearDraft(): void {
  try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
}

export function conditionsText(c: Conditions): string {
  const parts = [
    c.aids === 'in' ? 'Aids in' : 'Aids out',
    c.ear === 'both' ? 'both ears' : `${c.ear} ear only`,
    `${c.distanceM} m`,
    c.room === 'quiet' ? 'quiet' : `noisy${c.noiseNote ? ` (${c.noiseNote})` : ''}`,
  ];
  if (c.voice === 'phone') parts.push('phone voice');
  return parts.join(' · ');
}
