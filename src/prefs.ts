import type { Conditions } from './types';

export interface Prefs {
  lastConditions: Conditions;
  lastListIds: string[] | null;
  wordCount: number;
  voiceURI: string;
  rate: number;
  firstRunSeen: boolean;
}

const KEY = 'spl:prefs:v1';

export const DEFAULT_CONDITIONS: Conditions = {
  listener: '', tester: '', aids: 'in', ear: 'both', distanceM: 1,
  room: 'quiet', noiseNote: '', voice: 'live', deviceNote: '',
};

const DEFAULTS: Prefs = {
  lastConditions: DEFAULT_CONDITIONS, lastListIds: null, wordCount: 20, voiceURI: '', rate: 0.9, firstRunSeen: false,
};

function storage(): Storage | undefined {
  try { return typeof localStorage !== 'undefined' ? localStorage : undefined; } catch { return undefined; }
}

export const prefs = {
  get(): Prefs {
    try {
      const raw = storage()?.getItem(KEY);
      const p = raw ? { ...DEFAULTS, ...JSON.parse(raw) } : { ...DEFAULTS };
      p.lastConditions = { ...DEFAULT_CONDITIONS, ...p.lastConditions };
      return p;
    } catch { return { ...DEFAULTS }; }
  },
  set(patch: Partial<Prefs>): void {
    storage()?.setItem(KEY, JSON.stringify({ ...prefs.get(), ...patch }));
  },
};
