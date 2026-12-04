import Dexie, { type Table } from 'dexie';
import { buildSeed } from './seed';
import { SCHEMA_VERSION, type ExportFile, type Item, type Session, type Trial, type WordList } from './types';

export class PracticeDB extends Dexie {
  lists!: Table<WordList, string>;
  items!: Table<Item, string>;
  sessions!: Table<Session, string>;
  trials!: Table<Trial, string>;

  constructor(name = 'speech-practice-log') {
    super(name);
    this.version(1).stores({
      lists: 'id, name',
      items: 'id, word',
      sessions: 'id, startedAt',
      trials: 'id, sessionId, itemId',
    });
  }
}

export const db = new PracticeDB();

/** Seed the starter lists on first run (ids are stable across phones). */
export async function ensureSeeded(d: PracticeDB = db): Promise<void> {
  if ((await d.lists.count()) > 0) return;
  const { lists, items } = buildSeed();
  await d.transaction('rw', d.lists, d.items, async () => {
    await d.items.bulkPut(items);
    await d.lists.bulkPut(lists);
  });
}

export async function exportAll(d: PracticeDB = db): Promise<ExportFile> {
  const [lists, items, sessions, trials] = await Promise.all([
    d.lists.toArray(), d.items.toArray(), d.sessions.toArray(), d.trials.toArray(),
  ]);
  return { app: 'speech-practice-log', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), lists, items, sessions, trials };
}

export interface ImportReport { added: number; updated: number; unchanged: number }

/**
 * Merge an export into this phone by id. Nothing is duplicated:
 * a record that exists on both keeps whichever copy was updated last.
 * Trials never change after they are logged, so existing ones are kept.
 */
export async function importAll(data: unknown, d: PracticeDB = db): Promise<ImportReport> {
  const file = validate(data);
  const report: ImportReport = { added: 0, updated: 0, unchanged: 0 };
  await d.transaction('rw', [d.lists, d.items, d.sessions, d.trials], async () => {
    await mergeNewer(d.items, file.items, report);
    await mergeNewer(d.lists, file.lists, report);
    await mergeNewer(d.sessions, file.sessions, report);
    const existing = new Set(await d.trials.where('id').anyOf(file.trials.map((t) => t.id)).primaryKeys());
    const fresh = file.trials.filter((t) => !existing.has(t.id));
    await d.trials.bulkAdd(fresh);
    report.added += fresh.length;
    report.unchanged += file.trials.length - fresh.length;
  });
  return report;
}

async function mergeNewer<T extends { id: string; updatedAt: string }>(table: Table<T, string>, incoming: T[], r: ImportReport) {
  const current = await table.bulkGet(incoming.map((x) => x.id));
  const toPut: T[] = [];
  incoming.forEach((x, i) => {
    const cur = current[i];
    if (!cur) { toPut.push(x); r.added++; }
    else if (x.updatedAt > cur.updatedAt) { toPut.push(x); r.updated++; }
    else r.unchanged++;
  });
  await table.bulkPut(toPut);
}

function validate(data: unknown): ExportFile {
  const f = data as Partial<ExportFile>;
  if (!f || typeof f !== 'object' || f.app !== 'speech-practice-log') throw new Error('This is not a Speech-Sound Practice Log backup file.');
  if (typeof f.schemaVersion !== 'number' || f.schemaVersion > SCHEMA_VERSION) throw new Error('This backup comes from a newer version of the app. Update the app first.');
  for (const k of ['lists', 'items', 'sessions', 'trials'] as const) if (!Array.isArray(f[k])) throw new Error(`Backup file is missing "${k}".`);
  return f as ExportFile;
}

export async function itemsById(d: PracticeDB = db): Promise<Map<string, Item>> {
  return new Map((await d.items.toArray()).map((x) => [x.id, x]));
}
