import { describe, it, expect } from 'vitest';
import Dexie from 'dexie';

// Real v8 -> v9 upgrade path. This file must be the only one that imports ./db
// (the module is a singleton that opens at its newest version on first import).
const DB_NAME = 'HabitTrackerDB';

describe('v8 -> v9 migration on a database with existing duplicate logs', () => {
  it('dedupes habit-day logs, keeps the highest value, and preserves everything else', async () => {
    // 1. Build a database exactly as the v8 schema would have left it, with duplicates.
    const old = new Dexie(DB_NAME);
    old.version(8).stores({
      habits: 'id, archived, sortOrder, category',
      habitLogs: 'id, habitId, date, [habitId+date]',
      userProfile: 'id',
    });
    await old.open();
    await old.table('habits').bulkAdd([
      { id: 'h1', name: 'Run', createdAt: '2026-01-01T00:00:00.000Z', archived: false, sortOrder: 0 },
      { id: 'h2', name: 'Read', createdAt: '2026-01-01T00:00:00.000Z', archived: true, sortOrder: 1 },
    ]);
    await old.table('habitLogs').bulkAdd([
      { id: 'a1', habitId: 'h1', date: '2026-01-02', value: 1 },
      { id: 'a2', habitId: 'h1', date: '2026-01-02', value: 3 }, // duplicate, higher value -> keep
      { id: 'a3', habitId: 'h1', date: '2026-01-02', value: 2 }, // duplicate -> delete
      { id: 'b1', habitId: 'h1', date: '2026-01-03', value: 1 }, // unique -> keep
      { id: 'c1', habitId: 'h2', date: '2026-01-02', value: 1 }, // same date, other habit -> keep
      { id: 'c2', habitId: 'h2', date: '2026-01-02', value: 1 }, // duplicate of c1 -> delete
    ]);
    await old.table('userProfile').put({
      id: 'default', xp: 420, level: 3, achievements: ['first'], createdAt: '2026-01-01T00:00:00.000Z',
      onboardingCompleted: true, categories: [{ id: 'cat1', name: 'Health', color: '#000' }],
    });
    old.close();

    // 2. Open with the new code: this runs the v9 upgrade.
    const { db } = await import('./db');
    await db.open();
    expect(db.verno).toBe(9);

    const logs = await db.table('habitLogs').toArray();
    const byKey = new Map(logs.map((l) => [`${l.habitId}|${l.date}`, l]));

    // Exactly one row per (habit, day): h1|01-02, h1|01-03, h2|01-02.
    expect(logs).toHaveLength(3);
    expect(new Set(logs.map((l) => `${l.habitId}|${l.date}`)).size).toBe(3);

    // Highest value wins for the duplicated day; the other copies are gone.
    expect(byKey.get('h1|2026-01-02')?.value).toBe(3);
    expect(byKey.get('h1|2026-01-02')?.id).toBe('a2');
    expect(logs.find((l) => l.id === 'a1')).toBeUndefined();
    expect(logs.find((l) => l.id === 'a3')).toBeUndefined();

    // Non-duplicate rows are untouched, including the same date on another habit.
    expect(byKey.get('h1|2026-01-03')?.id).toBe('b1');
    expect(byKey.get('h2|2026-01-02')).toBeDefined();
    expect(logs.find((l) => l.id === 'c2')).toBeUndefined();

    // Habits (including archived) and profile survive the upgrade unchanged.
    const habits = await db.table('habits').toArray();
    expect(habits).toHaveLength(2);
    expect(habits.find((h) => h.id === 'h2')?.archived).toBe(true);
    const profile = await db.table('userProfile').get('default');
    expect(profile.xp).toBe(420);
    expect(profile.achievements).toEqual(['first']);
    expect(profile.categories).toHaveLength(1);
  });
});
