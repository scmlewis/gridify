import { describe, it, expect, beforeEach } from 'vitest';
import { db, createHabit, archiveHabit, logCheckIn, addXP, getUserProfile } from '../db';
import { createBackup, parseBackup, restoreBackup, BackupError, BACKUP_FORMAT } from './backup';

async function resetDb() {
  await db.table('habits').clear();
  await db.table('habitLogs').clear();
  await db.table('userProfile').clear();
}

beforeEach(resetDb);

describe('parseBackup validation', () => {
  it('rejects text that is not JSON', () => {
    expect(() => parseBackup('not json')).toThrow(BackupError);
  });

  it('rejects files that are not Gridify backups', () => {
    expect(() => parseBackup(JSON.stringify({ habits: [], logs: [] }))).toThrow(/not a Gridify backup/);
  });

  it('rejects backups from a newer format version', () => {
    const text = JSON.stringify({ format: BACKUP_FORMAT, version: 99, habits: [], logs: [] });
    expect(() => parseBackup(text)).toThrow(/newer version/);
  });

  it('rejects a log with a malformed date', () => {
    const text = JSON.stringify({
      format: BACKUP_FORMAT,
      version: 1,
      habits: [habitRecord('h1')],
      logs: [{ id: 'l1', habitId: 'h1', date: '2026-13-01', value: 1 }],
    });
    expect(() => parseBackup(text)).toThrow(/YYYY-MM-DD/);
  });

  it('rejects a log that points at a habit not in the file', () => {
    const text = JSON.stringify({
      format: BACKUP_FORMAT,
      version: 1,
      habits: [habitRecord('h1')],
      logs: [{ id: 'l1', habitId: 'ghost', date: '2026-01-02', value: 1 }],
    });
    expect(() => parseBackup(text)).toThrow(/unknown habit/);
  });

  it('rejects duplicate habit ids', () => {
    const text = JSON.stringify({
      format: BACKUP_FORMAT,
      version: 1,
      habits: [habitRecord('h1'), habitRecord('h1')],
      logs: [],
    });
    expect(() => parseBackup(text)).toThrow(/Duplicate habit id/);
  });

  it('rejects an unknown valueType rather than storing it', () => {
    const bad = { ...habitRecord('h1'), valueType: 'banana' };
    const text = JSON.stringify({ format: BACKUP_FORMAT, version: 1, habits: [bad], logs: [] });
    expect(() => parseBackup(text)).toThrow(/valueType/);
  });

  it('explains damage in plain language and says nothing was restored', () => {
    const text = JSON.stringify({ format: BACKUP_FORMAT, version: 1, habits: [{ id: 'x' }], logs: [] });
    expect(() => parseBackup(text)).toThrow(/looks damaged or was edited by hand.*Nothing was restored/);
  });
});

describe('backup round trip', () => {
  it('restores habits (including archived), logs and profile progress', async () => {
    const activeId = await createHabit('Run');
    const archivedId = await createHabit('Old habit');
    await archiveHabit(archivedId);
    await logCheckIn(activeId, '2026-01-02', 1);
    await logCheckIn(archivedId, '2026-01-03', 1);
    await addXP(150);

    const text = JSON.stringify(await createBackup());

    await resetDb();
    const restored = await restoreBackup(parseBackup(text));

    expect(restored.habitsAdded).toBe(2);
    expect(restored.logsAdded).toBe(2);

    const habits = await db.table('habits').toArray();
    expect(habits.map((h) => h.name).sort()).toEqual(['Old habit', 'Run']);
    expect(habits.find((h) => h.name === 'Old habit')?.archived).toBe(true);

    const profile = await getUserProfile();
    expect(profile.xp).toBe(150);
  });

  it('never includes PIN material in the backup', async () => {
    await db.table('userProfile').put({
      id: 'default',
      xp: 0,
      level: 1,
      achievements: [],
      createdAt: new Date().toISOString(),
      onboardingCompleted: true,
      categories: [],
      pinHash: 'secret-hash',
      pinSalt: 'secret-salt',
      lockEnabled: true,
    });
    const backup = await createBackup();
    expect(backup.profile).not.toBeNull();
    expect(JSON.stringify(backup)).not.toContain('secret-hash');
    expect(JSON.stringify(backup)).not.toContain('secret-salt');
  });

  it('is non-destructive: existing day values on this device are kept', async () => {
    const id = await createHabit('Read');
    await logCheckIn(id, '2026-02-01', 5);

    const backup = parseBackup(JSON.stringify({
      format: BACKUP_FORMAT,
      version: 1,
      habits: [{ ...habitRecord(id), name: 'Read' }],
      logs: [
        { id: 'x1', habitId: id, date: '2026-02-01', value: 1 },
        { id: 'x2', habitId: id, date: '2026-02-02', value: 1 },
      ],
    }));

    const result = await restoreBackup(backup);
    expect(result.logsAdded).toBe(1);
    expect(result.logsSkipped).toBe(1);

    const logs = await db.table('habitLogs').where('habitId').equals(id).toArray();
    const feb1 = logs.find((l) => l.date === '2026-02-01');
    expect(feb1?.value).toBe(5);
    expect(logs).toHaveLength(2);
  });
});

describe('check-in concurrency', () => {
  it('concurrent check-ins for the same habit and day create exactly one row', async () => {
    const id = await createHabit('Stretch');
    await Promise.all(Array.from({ length: 8 }, () => logCheckIn(id, '2026-03-04', 1)));
    const logs = await db.table('habitLogs').where('habitId').equals(id).toArray();
    expect(logs).toHaveLength(1);
  });

  it('concurrent XP awards are not lost', async () => {
    await Promise.all(Array.from({ length: 10 }, () => addXP(10)));
    const profile = await getUserProfile();
    expect(profile.xp).toBe(100);
  });
});

function habitRecord(id: string) {
  return {
    id,
    name: `Habit ${id}`,
    createdAt: '2026-01-01T00:00:00.000Z',
    archived: false,
    sortOrder: 0,
    freezesUsed: 0,
    maxFreezes: 2,
    category: 'uncategorized',
    valueType: 'boolean',
    unit: '',
    targetFrequency: 'daily',
    targetValue: 1,
    color: '#2BA8A2',
  };
}
