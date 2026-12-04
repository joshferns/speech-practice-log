export type TargetSound = 's' | 'sh' | 'none';
/** 'plural' is an /s/ added to make a plural (cup → cups). */
export type Position = 'start' | 'middle' | 'end' | 'plural' | 'none';
export type Mark = 'heard' | 'missed' | 'heard_as';

export interface WordList {
  id: string;
  name: string;
  itemIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Item {
  id: string;
  word: string;
  targetSound: TargetSound;
  position: Position;
  pairPartnerId?: string;
  archived: boolean;
  updatedAt: string;
}

export interface Conditions {
  listener: string;
  tester: string;
  aids: 'in' | 'out';
  ear: 'both' | 'left' | 'right';
  distanceM: number;
  room: 'quiet' | 'noisy';
  noiseNote: string;
  voice: 'live' | 'phone';
  deviceNote: string;
}

export interface Session extends Conditions {
  id: string;
  startedAt: string;
  endedAt: string;
  notes: string;
  updatedAt: string;
  /** Sessions created by "Load demo data". */
  demo?: boolean;
}

export interface Trial {
  id: string;
  sessionId: string;
  itemId: string;
  /** Snapshots: editing a list never rewrites history. */
  wordSnapshot: string;
  targetSound: TargetSound;
  position: Position;
  pairWord?: string;
  order: number;
  result: Mark;
  heardAs: string;
  repeated: boolean;
  at: string;
}

export interface ExportFile {
  app: 'speech-practice-log';
  schemaVersion: number;
  exportedAt: string;
  lists: WordList[];
  items: Item[];
  sessions: Session[];
  trials: Trial[];
}

export const SCHEMA_VERSION = 1;
