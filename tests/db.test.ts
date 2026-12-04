import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { ensureSeeded, exportAll, importAll, PracticeDB } from '../src/db';
import { buildDemo } from '../src/demo';

describe('seed and JSON import', () => {
  it('seeds the same ids on every phone, so import does not duplicate lists', async () => {
    const a = new PracticeDB('a'), b = new PracticeDB('b');
    await ensureSeeded(a); await ensureSeeded(b);
    expect(await a.lists.count()).toBe(8);
    const demo = buildDemo();
    await a.sessions.bulkAdd(demo.sessions);
    await a.trials.bulkAdd(demo.trials);

    const r1 = await importAll(JSON.parse(JSON.stringify(await exportAll(a))), b);
    expect(r1.added).toBe(210);
    expect(await b.lists.count()).toBe(8);
    expect(await b.sessions.count()).toBe(10);
    expect(await b.trials.count()).toBe(200);

    // Importing again changes nothing.
    const r2 = await importAll(await exportAll(a), b);
    expect(r2.added).toBe(0);
    expect(await b.trials.count()).toBe(200);
  });

  it('keeps the most recently updated copy of a list', async () => {
    const a = new PracticeDB('c'), b = new PracticeDB('d');
    await ensureSeeded(a); await ensureSeeded(b);
    const list = (await a.lists.toArray())[0];
    await a.lists.put({ ...list, name: 'Renamed', updatedAt: '2099-01-01T00:00:00.000Z' });
    await importAll(await exportAll(a), b);
    expect((await b.lists.get(list.id))!.name).toBe('Renamed');
    // An older copy does not overwrite a newer one.
    await importAll({ ...(await exportAll(a)), lists: [{ ...list, name: 'Old' }] }, b);
    expect((await b.lists.get(list.id))!.name).toBe('Renamed');
  });

  it('rejects files that are not backups', async () => {
    await expect(importAll({ hello: 1 }, new PracticeDB('e'))).rejects.toThrow(/not a Speech-Sound/);
    await expect(importAll({ app: 'speech-practice-log', schemaVersion: 99, lists: [], items: [], sessions: [], trials: [] }, new PracticeDB('f'))).rejects.toThrow(/newer version/);
  });
});
