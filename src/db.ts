import Dexie from 'dexie';
import { nanoid } from 'nanoid';
import { formatDate, addDays } from './utils/date-utils';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'anytime';

export interface Habit {
  id: string;
  name: string;
  createdAt: string;
  archived: boolean;
  sortOrder: number;
  freezesUsed: number;
  maxFreezes: number;
  category?: string;
  valueType?: 'boolean' | 'numeric';
  unit?: string;
  targetFrequency?: 'daily' | 'weekly' | 'monthly';
  targetValue?: number;
  color?: string;
  icon?: string;
  /** Optional routine trigger/cue (e.g. "After morning coffee"). */
  cue?: string;
  /** Optional time-of-day routine bucket. */
  timeOfDay?: TimeOfDay;
}

export interface HabitLog {
  id: string;
  habitId: string;
  date: string;
  value: number;
  /** Optional 1-line reflection note for this check-in. */
  note?: string;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  icon?: string;
}

export interface UserProfile {
  id: string;
  xp: number;
  level: number;
  achievements: string[];
  createdAt: string;
  onboardingCompleted: boolean;
  categories: Category[];
  lastBackupReminder?: string;
  lockEnabled?: boolean;
  pinHash?: string;
  /** Base64 random salt for PBKDF2. Absent on PINs set before v9 (legacy hash). */
  pinSalt?: string;
  /** Consecutive failed PIN attempts since the last success. */
  pinFailures?: number;
  /** Epoch ms until which PIN entry is locked out (0 / absent = not locked). */
  pinLockedUntil?: number;
}

const db = new Dexie('HabitTrackerDB');
db.version(3).stores({
  habits: 'id, archived, sortOrder',
  habitLogs: 'id, habitId, date',
  userProfile: 'id'
}).upgrade(async (tx) => {
  await tx.table('habits').toCollection().modify((habit: Partial<Habit>) => {
    habit.freezesUsed = habit.freezesUsed ?? 0;
    habit.maxFreezes = habit.maxFreezes ?? 2;
  });
  const profileCount = await tx.table('userProfile').count();
  if (profileCount === 0) {
    await tx.table('userProfile').add({
      id: 'default',
      xp: 0,
      level: 1,
      achievements: [],
      createdAt: new Date().toISOString()
    });
  }
});

db.version(4).stores({
  habits: 'id, archived, sortOrder, category',
  habitLogs: 'id, habitId, date',
  userProfile: 'id'
}).upgrade(async (tx) => {
  await tx.table('habits').toCollection().modify((habit: Partial<Habit>) => {
    habit.category = habit.category ?? 'uncategorized';
    habit.valueType = habit.valueType ?? 'boolean';
    habit.unit = habit.unit ?? '';
    habit.targetFrequency = habit.targetFrequency ?? 'daily';
    habit.targetValue = habit.targetValue ?? 1;
    habit.color = habit.color ?? '#2BA8A2';
  });
  await tx.table('userProfile').toCollection().modify((profile: Partial<UserProfile>) => {
    profile.onboardingCompleted = profile.onboardingCompleted ?? false;
    profile.categories = profile.categories ?? [];
  });
});

db.version(5).stores({
  habits: 'id, archived, sortOrder, category',
  habitLogs: 'id, habitId, date, [habitId+date]',
  userProfile: 'id'
}).upgrade(async (tx) => {
  // v5 introduced the [habitId+date] compound index and backfills the new
  // `icon` field on existing habits so the schema stays consistent.
  await tx.table('habits').toCollection().modify((habit: Partial<Habit>) => {
    habit.icon = habit.icon ?? '';
  });
});

// No-op version bump retained so existing databases already migrated to v6
// (which only backfilled `icon`) remain openable. Dexie rejects a DB whose
// stored version exceeds the highest declared version.
db.version(6).stores({
  habits: 'id, archived, sortOrder, category',
  habitLogs: 'id, habitId, date, [habitId+date]',
  userProfile: 'id'
});

db.version(7).stores({
  habits: 'id, archived, sortOrder, category',
  habitLogs: 'id, habitId, date, [habitId+date]',
  userProfile: 'id'
}).upgrade(async (tx) => {
  const { migrateIcon } = await import('./utils/icon-migration');
  await tx.table('habits').toCollection().modify((habit: Partial<Habit>) => {
    if (habit.icon) {
      habit.icon = migrateIcon(habit.icon) ?? '';
    }
  });
});

db.version(8).stores({
  habits: 'id, archived, sortOrder, category',
  habitLogs: 'id, habitId, date, [habitId+date]',
  userProfile: 'id'
}).upgrade(async (tx) => {
  await tx.table('userProfile').toCollection().modify((profile: Partial<UserProfile>) => {
    profile.lastBackupReminder = profile.lastBackupReminder ?? undefined;
  });
});

// v9: dedupe habit logs that share the same (habitId, date). Check-ins could be
// written twice by a double-tap or two tabs (no transaction wrapped the
// read-then-write), and every total sums raw rows, so duplicates inflated stats.
// We keep the highest value per day. The index stays non-unique: Dexie cannot
// add a unique index over existing duplicates in the same upgrade.
db.version(9).stores({
  habits: 'id, archived, sortOrder, category',
  habitLogs: 'id, habitId, date, [habitId+date]',
  userProfile: 'id'
}).upgrade(async (tx) => {
  const logs = await tx.table('habitLogs').toArray() as HabitLog[];
  const groups = new Map<string, HabitLog[]>();
  for (const log of logs) {
    const key = `${log.habitId}|${log.date}`;
    const group = groups.get(key);
    if (group) group.push(log);
    else groups.set(key, [log]);
  }
  const toDelete: string[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => b.value - a.value);
    for (const dupe of group.slice(1)) toDelete.push(dupe.id);
  }
  if (toDelete.length > 0) {
    await tx.table('habitLogs').bulkDelete(toDelete);
  }
});

export { db };

export interface CreateHabitOptions {
  name: string;
  category?: string;
  valueType?: 'boolean' | 'numeric';
  unit?: string;
  targetFrequency?: 'daily' | 'weekly' | 'monthly';
  targetValue?: number;
  color?: string;
  icon?: string;
  cue?: string;
  timeOfDay?: TimeOfDay;
}

export async function createHabit(nameOrOptions: string | CreateHabitOptions): Promise<string> {
  const options = typeof nameOrOptions === 'string'
    ? { name: nameOrOptions }
    : nameOrOptions;

  const id = nanoid();
  const createdAt = new Date().toISOString();
  const count = await db.table('habits').count();
  await db.table('habits').add({
    id,
    name: options.name,
    createdAt,
    archived: false,
    sortOrder: count,
    freezesUsed: 0,
    maxFreezes: 2,
    category: options.category ?? 'uncategorized',
    valueType: options.valueType ?? 'boolean',
    unit: options.unit ?? '',
    targetFrequency: options.targetFrequency ?? 'daily',
    targetValue: options.targetValue ?? 1,
    color: options.color ?? '#10b981',
    icon: options.icon ?? undefined,
    cue: options.cue ?? undefined,
    timeOfDay: options.timeOfDay ?? 'anytime'
  });
  return id;
}

export async function clearAllData(): Promise<void> {
  await db.transaction('rw', db.table('habits'), db.table('habitLogs'), db.table('userProfile'), async () => {
    await db.table('habits').clear();
    await db.table('habitLogs').clear();
    await db.table('userProfile').clear();
  });
}

export async function updateHabit(id: string, updates: Partial<Omit<Habit, 'id' | 'createdAt'>>): Promise<void> {
  await db.table('habits').update(id, updates);
}

export async function archiveHabit(id: string): Promise<void> {
  await db.table('habits').update(id, { archived: true });
}

export async function unarchiveHabit(id: string): Promise<void> {
  await db.table('habits').update(id, { archived: false });
}

export async function getArchivedHabits(): Promise<Habit[]> {
  const all = await db.table('habits').toArray();
  return all
    .filter((h: Habit) => h.archived)
    .sort((a: Habit, b: Habit) => a.sortOrder - b.sortOrder);
}

export async function reorderHabits(updates: {id: string, sortOrder: number}[]): Promise<void> {
  await db.transaction('rw', db.table('habits'), async () => {
    for (const update of updates) {
      await db.table('habits').update(update.id, { sortOrder: update.sortOrder });
    }
  });
}

export async function deleteHabit(id: string): Promise<void> {
  await db.transaction('rw', db.table('habits'), db.table('habitLogs'), async () => {
    await db.table('habitLogs').where('habitId').equals(id).delete();
    await db.table('habits').delete(id);
  });
}

export async function canApplyStreakFreeze(id: string): Promise<{ allowed: boolean; reason?: string }> {
  const habit = await db.table('habits').get(id) as Habit | undefined;
  if (!habit) return { allowed: false, reason: 'Habit not found' };
  if (habit.archived) return { allowed: false, reason: 'Habit is archived' };
  if (habit.freezesUsed >= habit.maxFreezes) return { allowed: false, reason: 'No freezes remaining' };

  const today = new Date();
  const yesterday = addDays(today, -1);
  const todayStr = formatDate(today);
  const yesterdayStr = formatDate(yesterday);

  // Check that today does NOT already have a check-in
  const todayLog = await db.table('habitLogs')
    .where('[habitId+date]').equals([id, todayStr])
    .first();
  if (todayLog && todayLog.value > 0) {
    return { allowed: false, reason: 'Already checked in today' };
  }

  // Check that yesterday HAS a check-in (freeze protects an existing streak)
  const yesterdayLog = await db.table('habitLogs')
    .where('[habitId+date]').equals([id, yesterdayStr])
    .first();
  if (!yesterdayLog || yesterdayLog.value <= 0) {
    return { allowed: false, reason: 'Complete yesterday first — freeze protects an active streak' };
  }

  return { allowed: true };
}

export async function applyStreakFreeze(id: string): Promise<{ success: boolean; reason?: string }> {
  const validation = await canApplyStreakFreeze(id);
  if (!validation.allowed) {
    return { success: false, reason: validation.reason };
  }

  const habit = await db.table('habits').get(id) as Habit;
  await db.table('habits').update(id, { freezesUsed: habit.freezesUsed + 1 });
  return { success: true };
}

export async function getHabit(id: string): Promise<Habit | undefined> {
  return await db.table('habits').get(id) as Habit | undefined;
}

export async function logCheckIn(habitId: string, date: string, value: number = 1, note?: string): Promise<string> {
  // Read-then-write must be atomic, otherwise a double-tap or a second tab
  // can insert two rows for the same habit/day.
  return db.transaction('rw', db.table('habitLogs'), async () => {
    const existing = await db.table('habitLogs')
      .where('[habitId+date]').equals([habitId, date])
      .first();
    if (existing) {
      const updates: Partial<HabitLog> = { value };
      if (note !== undefined) updates.note = note.trim() || undefined;
      await db.table('habitLogs').update(existing.id, updates);
      return existing.id as string;
    }
    const id = nanoid();
    await db.table('habitLogs').add({ id, habitId, date, value, ...(note?.trim() ? { note: note.trim() } : {}) });
    return id;
  });
}

export async function updateCheckInNote(habitId: string, date: string, note: string): Promise<void> {
  await db.transaction('rw', db.table('habitLogs'), async () => {
    const existing = await db.table('habitLogs')
      .where('[habitId+date]').equals([habitId, date])
      .first();
    const trimmed = note.trim() || undefined;
    if (existing) {
      await db.table('habitLogs').update(existing.id, { note: trimmed });
    } else if (trimmed) {
      await db.table('habitLogs').add({ id: nanoid(), habitId, date, value: 1, note: trimmed });
    }
  });
}

export async function removeCheckIn(habitId: string, date: string): Promise<void> {
  const log = await db.table('habitLogs')
    .where('[habitId+date]').equals([habitId, date])
    .first();
  if (log) {
    await db.table('habitLogs').delete(log.id);
  }
}

export async function getHabits(): Promise<Habit[]> {
  const all = await db.table('habits').toArray();
  return all
    .filter((h: Habit) => !h.archived)
    .sort((a: Habit, b: Habit) => a.sortOrder - b.sortOrder);
}

export async function getHabitLogs(habitId: string, startDate: string, endDate: string): Promise<HabitLog[]> {
  return await db.table('habitLogs')
    .where('[habitId+date]').between([habitId, startDate], [habitId, endDate], true, true)
    .toArray();
}

export async function getAllLogsForDateRange(startDate: string, endDate: string): Promise<HabitLog[]> {
  return await db.table('habitLogs')
    .where('date').between(startDate, endDate, true, true)
    .toArray();
}

export async function getDailyTotals(startDate: string, endDate: string): Promise<Map<string, number>> {
  const logs = await getAllLogsForDateRange(startDate, endDate);
  const totals = new Map<string, number>();
  for (const log of logs) {
    totals.set(log.date, (totals.get(log.date) || 0) + log.value);
  }
  return totals;
}

export async function getUserProfile(): Promise<UserProfile> {
  return db.transaction('rw', db.table('userProfile'), async () => getOrCreateProfile());
}

async function getOrCreateProfile(): Promise<UserProfile> {
  const profile = await db.table('userProfile').get('default') as UserProfile | undefined;
  if (profile) return profile;
  const newProfile: UserProfile = {
    id: 'default',
    xp: 0,
    level: 1,
    achievements: [],
    createdAt: new Date().toISOString(),
    onboardingCompleted: false,
    categories: []
  };
  await db.table('userProfile').add(newProfile);
  return newProfile;
}

/**
 * Atomic read-modify-write on the profile row. Callers must not await
 * non-IndexedDB promises inside `fn` (that would auto-commit the transaction).
 */
async function modifyProfile(fn: (profile: UserProfile) => Partial<UserProfile>): Promise<UserProfile> {
  return db.transaction('rw', db.table('userProfile'), async () => {
    const current = await getOrCreateProfile();
    const updates = fn(current);
    await db.table('userProfile').update('default', updates);
    return { ...current, ...updates } as UserProfile;
  });
}

export async function addXP(amount: number): Promise<{ level: number; leveledUp: boolean }> {
  let leveledUp = false;
  let newLevel = 1;
  await modifyProfile((profile) => {
    const newXP = profile.xp + amount;
    newLevel = getLevelForXP(newXP);
    leveledUp = newLevel > profile.level;
    return { xp: newXP, level: newLevel };
  });
  return { level: newLevel, leveledUp };
}

export async function unlockAchievement(achievementId: string): Promise<boolean> {
  let added = false;
  await modifyProfile((profile) => {
    if (profile.achievements.includes(achievementId)) return {};
    added = true;
    return { achievements: [...profile.achievements, achievementId] };
  });
  return added;
}


export async function getCategories(): Promise<Category[]> {
  const profile = await getUserProfile();
  return profile.categories;
}

export async function updateCategories(categories: Category[]): Promise<void> {
  await db.table('userProfile').update('default', { categories });
}

export async function completeOnboarding(categories: Category[]): Promise<void> {
  await db.table('userProfile').update('default', {
    onboardingCompleted: true,
    categories
  });
}

function getLevelForXP(xp: number): number {
  const thresholds = [0, 100, 300, 600, 1000, 1500, 2100, 2800, 3600, 4500, 5500, 6600, 7800, 9100, 10500, 12000, 13600, 15300, 17100, 19000];
  let level = 1;
  for (let i = 1; i < thresholds.length; i++) {
    if (xp >= thresholds[i]) {
      level = i + 1;
    } else {
      break;
    }
  }
  return level;
}

/**
 * Count of check-in *days* (one log row per habit per day). For boolean habits
 * this equals the number of days checked in; for numeric habits each logged
 * day counts once. Used by count-based achievements.
 */
export async function getTotalCheckInCount(): Promise<number> {
  const allHabits = await db.table('habits').toArray();
  const activeIds = allHabits.filter((h: Habit) => !h.archived).map((h: Habit) => h.id);
  if (activeIds.length === 0) return 0;
  let count = 0;
  for (const id of activeIds) {
    count += await db.table('habitLogs').where('habitId').equals(id).and((l: HabitLog) => l.value > 0).count();
  }
  return count;
}

export async function getLogsForDate(date: string): Promise<HabitLog[]> {
  return await db.table('habitLogs').where('date').equals(date).toArray();
}

export async function getHabitLogsCount(habitId: string): Promise<number> {
  return await db.table('habitLogs').where('habitId').equals(habitId).count();
}

/**
 * Build a date->total-value map for a single habit from the real DB logs.
 * Used by gamification so streak/achievement evaluation is based on the
 * source of truth rather than unsynced component state.
 */
export async function getHabitDailyTotals(habitId: string): Promise<Map<string, number>> {
  const logs = await db.table('habitLogs').where('habitId').equals(habitId).toArray() as HabitLog[];
  const totals = new Map<string, number>();
  for (const log of logs) {
    totals.set(log.date, (totals.get(log.date) || 0) + log.value);
  }
  return totals;
}

const BACKUP_REMINDER_INTERVAL_DAYS = 30;

export async function shouldShowBackupReminder(): Promise<boolean> {
  const profile = await getUserProfile();
  if (!profile.lastBackupReminder) return true;
  const lastReminder = new Date(profile.lastBackupReminder);
  const now = new Date();
  const daysSince = Math.floor((now.getTime() - lastReminder.getTime()) / (1000 * 60 * 60 * 24));
  return daysSince >= BACKUP_REMINDER_INTERVAL_DAYS;
}

export async function markBackupReminderShown(): Promise<void> {
  await db.table('userProfile').update('default', {
    lastBackupReminder: new Date().toISOString()
  });
}

const PBKDF2_ITERATIONS = 600_000;
const LEGACY_PIN_SALT = 'gridify-salt-v1';
const FAILED_ATTEMPTS_BEFORE_LOCKOUT = 5;
const BASE_LOCKOUT_MS = 30_000;
const MAX_LOCKOUT_MS = 15 * 60_000;

function requireSubtle(): SubtleCrypto {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('App Lock needs a secure context (HTTPS or localhost).');
  }
  return crypto.subtle;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function derivePinHash(pin: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const subtle = requireSubtle();
  const key = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    key,
    256
  );
  return toBase64(new Uint8Array(bits));
}

/** Pre-v9 PINs: unsalted-per-user SHA-256 with a static salt. Kept only to verify and upgrade. */
async function legacyPinHash(pin: string): Promise<string> {
  const subtle = requireSubtle();
  const data = new TextEncoder().encode(pin + LEGACY_PIN_SALT);
  const hashBuffer = await subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function setPin(pin: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const pinHash = await derivePinHash(pin, salt);
  await modifyProfile(() => ({
    pinHash,
    pinSalt: toBase64(salt),
    lockEnabled: true,
    pinFailures: 0,
    pinLockedUntil: 0
  }));
}

export async function removePin(): Promise<void> {
  await modifyProfile(() => ({
    pinHash: undefined,
    pinSalt: undefined,
    lockEnabled: false,
    pinFailures: 0,
    pinLockedUntil: 0
  }));
}

export interface PinCheckResult {
  ok: boolean;
  /** When locked out, milliseconds until another attempt is allowed. */
  retryAfterMs: number;
}

/**
 * Verify a PIN with rate limiting. After FAILED_ATTEMPTS_BEFORE_LOCKOUT
 * consecutive failures, entry is locked for an exponentially growing window
 * (30s, 60s, ... capped at 15 min). Counters live in IndexedDB, so this slows
 * casual guessing on the UI; it does not stop someone who can edit the DB directly.
 */
export async function checkPin(pin: string): Promise<PinCheckResult> {
  const profile = await getUserProfile();
  if (!profile.lockEnabled || !profile.pinHash) return { ok: true, retryAfterMs: 0 };

  const now = Date.now();
  const lockedUntil = profile.pinLockedUntil ?? 0;
  if (lockedUntil > now) return { ok: false, retryAfterMs: lockedUntil - now };

  const candidate = profile.pinSalt
    ? await derivePinHash(pin, fromBase64(profile.pinSalt))
    : await legacyPinHash(pin);
  const valid = candidate === profile.pinHash;

  if (valid) {
    if (!profile.pinSalt) {
      // Upgrade a legacy hash to the salted PBKDF2 format now that we know the PIN.
      await setPin(pin);
    } else if ((profile.pinFailures ?? 0) > 0 || lockedUntil > 0) {
      await modifyProfile(() => ({ pinFailures: 0, pinLockedUntil: 0 }));
    }
    return { ok: true, retryAfterMs: 0 };
  }

  let retryAfterMs = 0;
  await modifyProfile((p) => {
    const failures = (p.pinFailures ?? 0) + 1;
    let until = 0;
    if (failures >= FAILED_ATTEMPTS_BEFORE_LOCKOUT) {
      const exponent = failures - FAILED_ATTEMPTS_BEFORE_LOCKOUT;
      const lockMs = Math.min(BASE_LOCKOUT_MS * 2 ** exponent, MAX_LOCKOUT_MS);
      until = Date.now() + lockMs;
      retryAfterMs = lockMs;
    }
    return { pinFailures: failures, pinLockedUntil: until };
  });
  return { ok: false, retryAfterMs };
}

export async function isLockEnabled(): Promise<boolean> {
  const profile = await getUserProfile();
  return profile.lockEnabled === true && !!profile.pinHash;
}

