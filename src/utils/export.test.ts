import { describe, it, expect, beforeEach } from 'vitest';
import { db, createHabit } from '../db';
import { importCSV } from './export';

async function resetDb() {
  await db.table('habits').clear();
  await db.table('habitLogs').clear();
}

beforeEach(resetDb);

async function logsFor(name: string) {
  const habit = (await db.table('habits').toArray()).find((h) => h.name.toLowerCase() === name.toLowerCase());
  if (!habit) return [];
  return db.table('habitLogs').where('habitId').equals(habit.id).toArray();
}

describe('importCSV validation', () => {
  it('imports well-formed rows and creates missing habits', async () => {
    const result = await importCSV('habit,date,value\nRun,2026-01-02,1\nRun,2026-01-03,1\n');
    expect(result).toEqual({ imported: 2, skipped: 0, invalid: 0 });
    expect(await logsFor('Run')).toHaveLength(2);
  });

  it('counts bad dates instead of storing them', async () => {
    const csv = [
      'habit,date,value',
      'Run,2026-13-01,1', // month out of range
      'Run,not-a-date,1',
      'Run,2026-02-30,1', // not a real day
      'Run,2026-01-05,1',
    ].join('\n');
    const result = await importCSV(csv);
    expect(result.invalid).toBe(3);
    expect(result.imported).toBe(1);
    const logs = await logsFor('Run');
    expect(logs.map((l) => l.date)).toEqual(['2026-01-05']);
  });

  it('rejects negative, non-numeric and scientific-notation values', async () => {
    const csv = [
      'habit,date,value',
      'Run,2026-01-01,-1',
      'Run,2026-01-02,abc',
      'Run,2026-01-03,1e3', // parseInt used to turn this into 1
      'Run,2026-01-04,1.5',
    ].join('\n');
    const result = await importCSV(csv);
    expect(result.invalid).toBe(3);
    expect(result.imported).toBe(1);
    const logs = await logsFor('Run');
    expect(logs[0].value).toBe(1.5);
  });

  it('caps habit names at 100 characters', async () => {
    const longName = 'x'.repeat(150);
    await importCSV(`habit,date,value\n${longName},2026-01-01,1\n`);
    const habits = await db.table('habits').toArray();
    expect(habits[0].name).toHaveLength(100);
  });

  it('skips duplicate habit/day rows, including duplicates inside the same file', async () => {
    const id = await createHabit('Read');
    await db.table('habitLogs').add({ id: 'pre', habitId: id, date: '2026-01-01', value: 1 });
    const csv = 'habit,date,value\nRead,2026-01-01,1\nRead,2026-01-02,1\nRead,2026-01-02,1\n';
    const result = await importCSV(csv);
    expect(result.imported).toBe(1);
    expect(result.skipped).toBe(2);
    expect(await logsFor('Read')).toHaveLength(2);
  });

  it('matches existing habits case-insensitively without creating a duplicate', async () => {
    await createHabit('Meditate');
    await importCSV('habit,date,value\nmeditate,2026-01-01,1\n');
    const habits = await db.table('habits').toArray();
    expect(habits).toHaveLength(1);
  });

  it('handles quoted names containing commas', async () => {
    await importCSV('habit,date,value\n"Read, daily",2026-01-01,1\n');
    const habits = await db.table('habits').toArray();
    expect(habits[0].name).toBe('Read, daily');
  });
});
