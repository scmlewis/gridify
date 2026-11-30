import { db, type Habit, type HabitLog, createHabit } from '../db';
import { nanoid } from 'nanoid';

const MAX_HABIT_NAME_LENGTH = 100;
const MAX_LOG_VALUE = 1_000_000;

function csvEscape(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n') || value.includes('\r')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function habitsToCSV(habits: Habit[], logs: HabitLog[]): string {
  const lines = ['habit,date,value'];
  const habitMap = new Map(habits.map((h) => [h.id, h.name]));

  for (const log of logs) {
    const name = habitMap.get(log.habitId) ?? log.habitId;
    lines.push(`${csvEscape(name)},${log.date},${log.value}`);
  }

  return lines.join('\n');
}

export function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * CSV is an analytics/interop export only (habit, date, value). It is NOT a
 * backup: it omits archived habits, habit settings and profile progress.
 * Use exportBackup() in utils/backup.ts for a restorable backup.
 */
export async function exportCSV() {
  const habits = (await db.table('habits').toArray() as Habit[]).filter((h) => !h.archived);
  const habitIds = new Set(habits.map((h) => h.id));
  const logs = (await db.table('habitLogs').toArray() as HabitLog[]).filter((l) => habitIds.has(l.habitId));
  const csv = habitsToCSV(habits, logs);
  const date = new Date().toISOString().split('T')[0];
  downloadFile(csv, `habits-export-${date}.csv`, 'text/csv');
}


interface RawCSVEntry {
  habitName: string;
  date: string;
  value: string;
}

function parseCSV(text: string): RawCSVEntry[] {
  // Strip BOM if present
  const clean = text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;

  const entries: RawCSVEntry[] = [];
  const rows = parseCSVRows(clean);

  // Row 0 is the header. Rows with too few columns or empty fields are kept
  // as-is here and rejected by validation in importCSV, so they are counted.
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length === 1 && row[0].trim() === '') continue; // blank line
    entries.push({
      habitName: (row[0] ?? '').trim(),
      date: (row[1] ?? '').trim(),
      value: (row[2] ?? '').trim(),
    });
  }

  return entries;
}


function parseCSVRows(text: string): string[][] {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          field += '"';
          i += 2;
        } else {
          inQuotes = false;
          i++;
        }
      } else {
        field += ch;
        i++;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
        i++;
      } else if (ch === ',') {
        current.push(field);
        field = '';
        i++;
      } else if (ch === '\r') {
        current.push(field);
        field = '';
        rows.push(current);
        current = [];
        if (i + 1 < text.length && text[i + 1] === '\n') i++;
        i++;
      } else if (ch === '\n') {
        current.push(field);
        field = '';
        rows.push(current);
        current = [];
        i++;
      } else {
        field += ch;
        i++;
      }
    }
  }

  // Last field/row
  if (field || current.length > 0) {
    current.push(field);
    rows.push(current);
  }

  return rows;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALUE_RE = /^\d+(\.\d+)?$/;

function isValidIsoDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

/**
 * Import habit,date,value rows. Invalid rows (bad date, non-numeric or negative
 * value, empty name) are counted and skipped rather than stored. Names are capped
 * at 100 chars to match the form limit. The whole import runs in one transaction,
 * so a failure leaves the database unchanged.
 */
export async function importCSV(
  csvText: string
): Promise<{ imported: number; skipped: number; invalid: number }> {
  const entries = parseCSV(csvText);
  let imported = 0;
  let skipped = 0;
  let invalid = 0;

  const valid: { name: string; date: string; value: number }[] = [];
  for (const e of entries) {
    const name = e.habitName.slice(0, MAX_HABIT_NAME_LENGTH);
    const value = Number(e.value);
    if (
      !name ||
      !isValidIsoDate(e.date) ||
      !VALUE_RE.test(e.value) ||
      !Number.isFinite(value) ||
      value > MAX_LOG_VALUE
    ) {
      invalid++;
      continue;
    }
    valid.push({ name, date: e.date, value });
  }

  await db.transaction('rw', db.table('habits'), db.table('habitLogs'), async () => {
    const existingHabits = await db.table('habits').toArray() as Habit[];
    const habitIdByName = new Map(existingHabits.map((h) => [h.name.toLowerCase(), h.id]));

    for (const v of valid) {
      const key = v.name.toLowerCase();
      if (!habitIdByName.has(key)) {
        const id = await createHabit(v.name);
        habitIdByName.set(key, id);
      }
    }

    const existingLogKeys = new Set(
      (await db.table('habitLogs').toArray() as HabitLog[]).map((l) => `${l.habitId}|${l.date}`)
    );

    for (const v of valid) {
      const habitId = habitIdByName.get(v.name.toLowerCase())!;
      const logKey = `${habitId}|${v.date}`;
      // Skip days already recorded, including duplicates earlier in this same file.
      if (existingLogKeys.has(logKey)) {
        skipped++;
        continue;
      }
      await db.table('habitLogs').add({ id: nanoid(), habitId, date: v.date, value: v.value });
      existingLogKeys.add(logKey);
      imported++;
    }
  });

  return { imported, skipped, invalid };
}
