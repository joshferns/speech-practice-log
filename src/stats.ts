import { CATEGORY_ORDER, categoryOf, isS, type Category } from './categories';
import type { Session, Trial } from './types';

export interface Filters {
  aids?: 'in' | 'out';
  ear?: 'both' | 'left' | 'right';
  room?: 'quiet' | 'noisy';
  /** Inclusive, YYYY-MM-DD in local time. */
  from?: string;
  to?: string;
  /** Phone-voice sessions are left out unless this is true. */
  includePhoneVoice?: boolean;
}

export interface Tally { misses: number; total: number }

export const isMiss = (t: Trial) => t.result !== 'heard';
export const trialCategory = (t: Trial): Category => categoryOf(t.targetSound, t.position, !!t.pairWord);

export function localDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function filterSessions(sessions: Session[], f: Filters): Session[] {
  return sessions.filter((s) =>
    (f.includePhoneVoice || s.voice !== 'phone') &&
    (!f.aids || s.aids === f.aids) &&
    (!f.ear || s.ear === f.ear) &&
    (!f.room || s.room === f.room) &&
    (!f.from || localDate(s.startedAt) >= f.from) &&
    (!f.to || localDate(s.startedAt) <= f.to));
}

export function tally(trials: Trial[]): Tally {
  return { misses: trials.filter(isMiss).length, total: trials.length };
}

export function missGrid(trials: Trial[]): Record<Category, Tally> {
  const grid = Object.fromEntries(CATEGORY_ORDER.map((c) => [c, { misses: 0, total: 0 }])) as Record<Category, Tally>;
  for (const t of trials) {
    const g = grid[trialCategory(t)];
    g.total++;
    if (isMiss(t)) g.misses++;
  }
  return grid;
}

export function pct(t: Tally): string {
  return t.total ? `${Math.round((t.misses / t.total) * 100)}%` : '–';
}

export interface MixUp { word: string; heardAs: string; count: number }

export function mixUps(trials: Trial[], limit = 8): MixUp[] {
  const m = new Map<string, MixUp>();
  for (const t of trials) {
    if (t.result !== 'heard_as' || !t.heardAs.trim()) continue;
    const heardAs = t.heardAs.trim().toLowerCase();
    const key = `${t.wordSnapshot}\u0000${heardAs}`;
    const e = m.get(key) ?? { word: t.wordSnapshot, heardAs, count: 0 };
    e.count++;
    m.set(key, e);
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.word.localeCompare(b.word)).slice(0, limit);
}

export interface TrendPoint { sessionId: string; startedAt: string; s: number | null; sh: number | null; control: number | null }

export function trend(sessions: Session[], trials: Trial[]): TrendPoint[] {
  const bySession = groupBy(trials, (t) => t.sessionId);
  const rate = (ts: Trial[]) => (ts.length ? ts.filter(isMiss).length / ts.length : null);
  return [...sessions]
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .map((s) => {
      const ts = bySession.get(s.id) ?? [];
      return {
        sessionId: s.id,
        startedAt: s.startedAt,
        s: rate(ts.filter((t) => isS(trialCategory(t)))),
        sh: rate(ts.filter((t) => trialCategory(t) === 'sh')),
        control: rate(ts.filter((t) => trialCategory(t) === 'control')),
      };
    });
}

export interface Summary {
  sessions: Session[];
  trials: Trial[];
  grid: Record<Category, Tally>;
  mixUps: MixUp[];
  trend: TrendPoint[];
}

export function summarise(allSessions: Session[], allTrials: Trial[], f: Filters): Summary {
  const sessions = filterSessions(allSessions, f);
  const ids = new Set(sessions.map((s) => s.id));
  const trials = allTrials.filter((t) => ids.has(t.sessionId));
  return { sessions, trials, grid: missGrid(trials), mixUps: mixUps(trials), trend: trend(sessions, trials) };
}

export function groupBy<T, K>(xs: T[], key: (x: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const x of xs) {
    const k = key(x);
    const arr = m.get(k);
    if (arr) arr.push(x); else m.set(k, [x]);
  }
  return m;
}
