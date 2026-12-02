import { db, type Habit, type HabitLog, type Category, type UserProfile } from '../db';
import { nanoid } from 'nanoid';
import { downloadFile } from './export';

/**
 * Full-fidelity backup: every habit (including archived), every log, and the
 * profile progress/categories. PIN fields and the backup-reminder timestamp are
 * deliberately excluded: a restore should not silently carry a PIN hash between
 * devices, and the reminder should reflect this device.
 */
export const BACKUP_FORMAT = 'gridify-backup';
export const BACKUP_VERSION = 1;
const MAX_HABIT_NAME_LENGTH = 100;
const MAX_LOG_VALUE = 1_000_000;

export interface BackupProfile {
  xp: number;
  level: number;
  achievements: string[];
  createdAt: string;
  onboardingCompleted: boolean;
  categories: Category[];
}

export interface GridifyBackup {
  format: typeof BACKUP_FORMAT;
  version: number;
  schemaVersion: number;
  exportedAt: string;
  habits: Habit[];
  logs: HabitLog[];
  profile: BackupProfile | null;
}

export class BackupError extends Error {
  override name = 'BackupError';
}

export async function createBackup(): Promise<GridifyBackup> {
  const habits = await db.table('habits').toArray() as Habit[];
  const logs = await db.table('habitLogs').toArray() as HabitLog[];
  const profile = await db.table('userProfile').get('default') as UserProfile | undefined;
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: db.verno,
    exportedAt: new Date().toISOString(),
    habits,
    logs,
    profile: profile
      ? {
          xp: profile.xp,
          level: profile.level,
          achievements: profile.achievements,
          createdAt: profile.createdAt,
          onboardingCompleted: profile.onboardingCompleted,
          categories: profile.categories,
        }
      : null,
  };
}

export async function exportBackup(): Promise<void> {
  const backup = await createBackup();
  const date = new Date().toISOString().split('T')[0];
  downloadFile(JSON.stringify(backup, null, 2), `gridify-backup-${date}.json`, 'application/json');
}

// ---------- validation ----------

type Rec = Record<string, unknown>;

function isRecord(v: unknown): v is Rec {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function reqString(v: unknown, where: string): string {
  if (typeof v !== 'string' || v.length === 0) throw new BackupError(`${where}: expected a non-empty string`);
  return v;
}

function optString(v: unknown, where: string): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') throw new BackupError(`${where}: expected a string`);
  return v;
}

function reqNumber(v: unknown, where: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
    throw new BackupError(`${where}: expected a number between ${min} and ${max}`);
  }
  return v;
}

function reqBool(v: unknown, where: string): boolean {
  if (typeof v !== 'boolean') throw new BackupError(`${where}: expected true/false`);
  return v;
}

function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

function parseHabit(raw: unknown, i: number): Habit {
  const where = `habits[${i}]`;
  if (!isRecord(raw)) throw new BackupError(`${where}: expected an object`);
  const name = reqString(raw.name, `${where}.name`).trim().slice(0, MAX_HABIT_NAME_LENGTH);
  const valueType = raw.valueType;
  if (valueType !== undefined && valueType !== 'boolean' && valueType !== 'numeric') {
    throw new BackupError(`${where}.valueType: unknown value`);
  }
  const freq = raw.targetFrequency;
  if (freq !== undefined && freq !== 'daily' && freq !== 'weekly' && freq !== 'monthly') {
    throw new BackupError(`${where}.targetFrequency: unknown value`);
  }
  return {
    id: reqString(raw.id, `${where}.id`),
    name,
    createdAt: reqString(raw.createdAt, `${where}.createdAt`),
    archived: reqBool(raw.archived, `${where}.archived`),
    sortOrder: reqNumber(raw.sortOrder, `${where}.sortOrder`, -1e9, 1e9),
    freezesUsed: reqNumber(raw.freezesUsed ?? 0, `${where}.freezesUsed`, 0, 1000),
    maxFreezes: reqNumber(raw.maxFreezes ?? 2, `${where}.maxFreezes`, 0, 1000),
    category: optString(raw.category, `${where}.category`),
    valueType,
    unit: optString(raw.unit, `${where}.unit`),
    targetFrequency: freq,
    targetValue: raw.targetValue === undefined ? undefined : reqNumber(raw.targetValue, `${where}.targetValue`, 0, MAX_LOG_VALUE),
    color: optString(raw.color, `${where}.color`),
    icon: optString(raw.icon, `${where}.icon`),
  };
}

function parseLog(raw: unknown, i: number): HabitLog {
  const where = `logs[${i}]`;
  if (!isRecord(raw)) throw new BackupError(`${where}: expected an object`);
  const date = reqString(raw.date, `${where}.date`);
  if (!isIsoDate(date)) throw new BackupError(`${where}.date: expected YYYY-MM-DD`);
  return {
    id: reqString(raw.id, `${where}.id`),
    habitId: reqString(raw.habitId, `${where}.habitId`),
    date,
    value: reqNumber(raw.value, `${where}.value`, 0, MAX_LOG_VALUE),
  };
}

function parseProfile(raw: unknown): BackupProfile {
  if (!isRecord(raw)) throw new BackupError('profile: expected an object');
  if (!Array.isArray(raw.achievements) || !raw.achievements.every((a) => typeof a === 'string')) {
    throw new BackupError('profile.achievements: expected a list of strings');
  }
  if (!Array.isArray(raw.categories)) throw new BackupError('profile.categories: expected a list');
  const categories: Category[] = raw.categories.map((c, i) => {
    if (!isRecord(c)) throw new BackupError(`profile.categories[${i}]: expected an object`);
    return {
      id: reqString(c.id, `profile.categories[${i}].id`),
      name: reqString(c.name, `profile.categories[${i}].name`),
      color: reqString(c.color, `profile.categories[${i}].color`),
      icon: optString(c.icon, `profile.categories[${i}].icon`),
    };
  });
  return {
    xp: reqNumber(raw.xp, 'profile.xp', 0, 1e9),
    level: reqNumber(raw.level, 'profile.level', 1, 1000),
    achievements: raw.achievements as string[],
    createdAt: reqString(raw.createdAt, 'profile.createdAt'),
    onboardingCompleted: reqBool(raw.onboardingCompleted, 'profile.onboardingCompleted'),
    categories,
  };
}

/**
 * Parse and validate a backup file. The whole file is rejected on the first bad
 * record, so a restore never half-applies a corrupted backup.
 */
export function parseBackup(text: string): GridifyBackup {
  try {
    return parseBackupFields(text);
  } catch (err) {
    // Field-level errors are technical; show the user what happened and what to do.
    if (err instanceof BackupError && !/^This |^Duplicate |^Log /.test(err.message)) {
      throw new BackupError(
        `This backup file looks damaged or was edited by hand (${err.message}). Nothing was restored.`,
      );
    }
    throw err;
  }
}

function parseBackupFields(text: string): GridifyBackup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('This file is not valid JSON.');
  }
  if (!isRecord(data) || data.format !== BACKUP_FORMAT) {
    throw new BackupError('This is not a Gridify backup file.');
  }
  if (typeof data.version !== 'number' || data.version > BACKUP_VERSION) {
    throw new BackupError('This backup was made by a newer version of Gridify.');
  }
  if (!Array.isArray(data.habits)) throw new BackupError('habits: expected a list');
  if (!Array.isArray(data.logs)) throw new BackupError('logs: expected a list');

  const habits = data.habits.map(parseHabit);
  const habitIds = new Set<string>();
  for (const h of habits) {
    if (habitIds.has(h.id)) throw new BackupError(`Duplicate habit id: ${h.id}`);
    habitIds.add(h.id);
  }

  const logs = data.logs.map(parseLog);
  for (const l of logs) {
    if (!habitIds.has(l.habitId)) throw new BackupError(`Log ${l.id} refers to an unknown habit`);
  }

  return {
    format: BACKUP_FORMAT,
    version: typeof data.version === 'number' ? data.version : BACKUP_VERSION,
    schemaVersion: typeof data.schemaVersion === 'number' ? data.schemaVersion : 0,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
    habits,
    logs,
    profile: data.profile === null || data.profile === undefined ? null : parseProfile(data.profile),
  };
}

// ---------- restore ----------

export interface RestoreResult {
  habitsAdded: number;
  habitsSkipped: number;
  logsAdded: number;
  logsSkipped: number;
}

/**
 * Non-destructive merge: nothing already on this device is overwritten.
 * Habits that already exist by id are skipped; logs are added only for
 * habit/day pairs that are not already recorded; profile progress takes the
 * higher value and unions achievements.
 */
export async function restoreBackup(backup: GridifyBackup): Promise<RestoreResult> {
  return db.transaction('rw', db.table('habits'), db.table('habitLogs'), db.table('userProfile'), async () => {
    const existingHabits = await db.table('habits').toArray() as Habit[];
    const existingHabitIds = new Set(existingHabits.map((h) => h.id));

    const newHabits = backup.habits.filter((h) => !existingHabitIds.has(h.id));
    if (newHabits.length > 0) await db.table('habits').bulkAdd(newHabits);

    const existingLogs = await db.table('habitLogs').toArray() as HabitLog[];
    const keys = new Set(existingLogs.map((l) => `${l.habitId}|${l.date}`));
    let logsAdded = 0;
    let logsSkipped = 0;
    const toAdd: HabitLog[] = [];
    for (const log of backup.logs) {
      const key = `${log.habitId}|${log.date}`;
      if (!existingHabitIds.has(log.habitId) && !newHabits.some((h) => h.id === log.habitId)) {
        logsSkipped++;
        continue;
      }
      if (keys.has(key)) {
        logsSkipped++;
        continue;
      }
      keys.add(key);
      // Fresh id: a backup log id could collide with an unrelated row.
      toAdd.push({ ...log, id: nanoid() });
      logsAdded++;
    }
    if (toAdd.length > 0) await db.table('habitLogs').bulkAdd(toAdd);

    if (backup.profile) {
      const current = await db.table('userProfile').get('default') as UserProfile | undefined;
      const incoming = backup.profile;
      if (!current) {
        await db.table('userProfile').put({ id: 'default', ...incoming });
      } else {
        await db.table('userProfile').update('default', {
          xp: Math.max(current.xp, incoming.xp),
          level: Math.max(current.level, incoming.level),
          achievements: Array.from(new Set([...current.achievements, ...incoming.achievements])),
          categories: current.categories.length > 0 ? current.categories : incoming.categories,
          onboardingCompleted: current.onboardingCompleted || incoming.onboardingCompleted,
        });
      }
    }

    return {
      habitsAdded: newHabits.length,
      habitsSkipped: backup.habits.length - newHabits.length,
      logsAdded,
      logsSkipped,
    };
  });
}
