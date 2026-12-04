import { describe, expect, it } from 'vitest';
import { buildDemo } from '../src/demo';
import { filterSessions, missGrid, mixUps, pct, summarise, trend } from '../src/stats';
import { trialsCsv } from '../src/csv';
import type { Session, Trial } from '../src/types';

const session = (id: string, over: Partial<Session> = {}): Session => ({
  id, startedAt: '2026-11-22T10:00:00.000Z', endedAt: '2026-11-22T10:05:00.000Z', listener: 'L', tester: 'T',
  aids: 'in', ear: 'both', distanceM: 1, room: 'quiet', noiseNote: '', voice: 'live', deviceNote: '', notes: '',
  updatedAt: '2026-11-22T10:05:00.000Z', ...over,
});
let n = 0;
const trial = (sessionId: string, word: string, sound: Trial['targetSound'], position: Trial['position'], result: Trial['result'], extra: Partial<Trial> = {}): Trial => ({
  id: `t${n++}`, sessionId, itemId: word, wordSnapshot: word, targetSound: sound, position, order: n, result,
  heardAs: '', repeated: false, at: '2026-11-22T10:01:00.000Z', ...extra,
});

const sessions = [
  session('live1'),
  session('live2', { aids: 'out', startedAt: '2026-11-25T10:00:00.000Z' }),
  session('phone1', { voice: 'phone' }),
];
const trials = [
  trial('live1', 'sun', 's', 'start', 'missed'),
  trial('live1', 'sit', 's', 'start', 'heard_as', { heardAs: 'it', pairWord: 'it' }),
  trial('live1', 'soap', 's', 'start', 'heard'),
  trial('live1', 'bus', 's', 'end', 'missed'),
  trial('live1', 'cups', 's', 'plural', 'heard_as', { heardAs: 'Cup ', pairWord: 'cup' }),
  trial('live1', 'it', 'none', 'none', 'heard', { pairWord: 'sit' }),
  trial('live1', 'ship', 'sh', 'start', 'heard'),
  trial('live1', 'moon', 'none', 'none', 'heard'),
  trial('live2', 'sit', 's', 'start', 'heard_as', { heardAs: 'it', pairWord: 'it' }),
  trial('live2', 'moon', 'none', 'none', 'missed'),
  trial('phone1', 'sun', 's', 'start', 'heard'),
  trial('phone1', 'sit', 's', 'start', 'heard'),
];

describe('missGrid', () => {
  it('counts heard-as as a miss and splits by sound and position', () => {
    const g = missGrid(trials.filter((t) => t.sessionId === 'live1'));
    expect(g['s-start']).toEqual({ misses: 2, total: 3 });
    expect(g['s-end']).toEqual({ misses: 1, total: 1 });
    expect(g['s-plural']).toEqual({ misses: 1, total: 1 });
    expect(g['s-middle']).toEqual({ misses: 0, total: 0 });
    expect(g.sh).toEqual({ misses: 0, total: 1 });
    expect(g['pair-no-s']).toEqual({ misses: 0, total: 1 });
    expect(g.control).toEqual({ misses: 0, total: 1 });
  });

  it('formats a percentage, or a dash when nothing was logged', () => {
    expect(pct({ misses: 2, total: 3 })).toBe('67%');
    expect(pct({ misses: 0, total: 0 })).toBe('–');
  });
});

describe('filters', () => {
  it('leaves out phone-voice sessions by default', () => {
    expect(filterSessions(sessions, {}).map((s) => s.id)).toEqual(['live1', 'live2']);
    expect(filterSessions(sessions, { includePhoneVoice: true })).toHaveLength(3);
  });

  it('filters by aids, ear, room and date range', () => {
    expect(filterSessions(sessions, { aids: 'out' }).map((s) => s.id)).toEqual(['live2']);
    expect(filterSessions(sessions, { ear: 'left' })).toHaveLength(0);
    expect(filterSessions(sessions, { room: 'quiet' })).toHaveLength(2);
    expect(filterSessions(sessions, { from: '2026-11-24' }).map((s) => s.id)).toEqual(['live2']);
    expect(filterSessions(sessions, { to: '2026-11-23' }).map((s) => s.id)).toEqual(['live1']);
  });

  it('summarise only counts words from the filtered sessions', () => {
    const s = summarise(sessions, trials, {});
    expect(s.trials).toHaveLength(10);
    expect(s.grid['s-start']).toEqual({ misses: 3, total: 4 });
    const withPhone = summarise(sessions, trials, { includePhoneVoice: true });
    expect(withPhone.grid['s-start']).toEqual({ misses: 3, total: 6 });
  });
});

describe('mixUps and trend', () => {
  it('groups heard-as answers, ignoring case and spaces', () => {
    expect(mixUps(trials)).toEqual([
      { word: 'sit', heardAs: 'it', count: 2 },
      { word: 'cups', heardAs: 'cup', count: 1 },
    ]);
  });

  it('gives a per-session miss rate for /s/, /sh/ and controls, oldest first', () => {
    const t = trend(sessions.slice(0, 2), trials);
    expect(t.map((p) => p.sessionId)).toEqual(['live1', 'live2']);
    expect(t[0]).toMatchObject({ s: 4 / 5, sh: 0, control: 0 });
    expect(t[1]).toMatchObject({ s: 1, sh: null, control: 1 });
  });
});

describe('demo dataset', () => {
  const demo = buildDemo();
  it('is repeatable', () => {
    expect(buildDemo()).toEqual(demo);
  });
  it('has 10 sessions of 20 words, two of them phone voice', () => {
    expect(demo.sessions).toHaveLength(10);
    expect(demo.trials).toHaveLength(200);
    expect(demo.sessions.filter((s) => s.voice === 'phone')).toHaveLength(2);
    const s = summarise(demo.sessions, demo.trials, {});
    expect(s.sessions).toHaveLength(8);
    expect(s.trials).toHaveLength(160);
    const total = Object.values(s.grid).reduce((a, g) => a + g.total, 0);
    expect(total).toBe(160);
  });
});

describe('CSV export', () => {
  it('writes one row per word with the session conditions and escapes text', () => {
    const csv = trialsCsv([session('live1', { notes: 'TV, "loud"', noiseNote: '=cmd' })], trials);
    const lines = csv.trim().split('\r\n');
    expect(lines).toHaveLength(1 + 8);
    expect(lines[0].startsWith('session_id,session_started,listener')).toBe(true);
    expect(lines[1]).toContain('"TV, ""loud"""');
    expect(lines[1]).toContain("'=cmd");
  });
});
