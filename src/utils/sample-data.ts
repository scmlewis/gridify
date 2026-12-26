import { db, createHabit, logCheckIn, completeOnboarding, type Category } from '../db';
import { formatDate, addDays } from './date-utils';
import { processCheckIn } from './gamification';

const SAMPLE_CATEGORIES: Category[] = [
  { id: 'productivity', name: 'Productivity', color: '#10b981', icon: 'Zap' },
  { id: 'fitness', name: 'Fitness', color: '#ef6c4a', icon: 'Dumbbell' },
  { id: 'learning', name: 'Learning', color: '#3b82f6', icon: 'BookOpen' },
  { id: 'mindfulness', name: 'Mindfulness', color: '#a855f7', icon: 'Brain' },
  { id: 'health', name: 'Health', color: '#38bdf8', icon: 'Stethoscope' },
];

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Seeds a realistic 120-day sample workspace so evaluators and new users
 * can immediately experience grids, streaks, analytics, correlations, and awards.
 */
export async function seedSampleData(): Promise<void> {
  await db.transaction('rw', db.table('habits'), db.table('habitLogs'), db.table('userProfile'), async () => {
    await db.table('habits').clear();
    await db.table('habitLogs').clear();
  });

  await completeOnboarding(SAMPLE_CATEGORIES);

  const rand = seededRandom(4207);
  const today = new Date();
  const totalDays = 120;

  const specs = [
    {
      name: 'Deep Work 90m',
      category: 'Productivity',
      valueType: 'boolean' as const,
      targetFrequency: 'daily' as const,
      targetValue: 1,
      color: '#10b981',
      icon: 'Zap',
      cue: 'First thing after morning coffee',
      timeOfDay: 'morning' as const,
      weekdayRate: 0.88,
      weekendRate: 0.45,
      recentStreak: 12,
    },
    {
      name: 'Strength Training',
      category: 'Fitness',
      valueType: 'boolean' as const,
      targetFrequency: 'weekly' as const,
      targetValue: 4,
      color: '#ef6c4a',
      icon: 'Dumbbell',
      cue: 'Change into gym gear at 5:30 PM',
      timeOfDay: 'evening' as const,
      weekdayRate: 0.65,
      weekendRate: 0.55,
      recentStreak: 4,
    },
    {
      name: 'Read Non-Fiction',
      category: 'Learning',
      valueType: 'numeric' as const,
      unit: 'pages',
      targetFrequency: 'daily' as const,
      targetValue: 20,
      color: '#3b82f6',
      icon: 'BookOpen',
      cue: 'Before sleep, phone on nightstand',
      timeOfDay: 'evening' as const,
      weekdayRate: 0.78,
      weekendRate: 0.85,
      recentStreak: 9,
    },
    {
      name: 'Mindful Breathing',
      category: 'Mindfulness',
      valueType: 'numeric' as const,
      unit: 'min',
      targetFrequency: 'daily' as const,
      targetValue: 10,
      color: '#a855f7',
      icon: 'Brain',
      cue: 'Right after waking up',
      timeOfDay: 'morning' as const,
      weekdayRate: 0.72,
      weekendRate: 0.8,
      recentStreak: 6,
    },
    {
      name: 'Hydration Goal',
      category: 'Health',
      valueType: 'numeric' as const,
      unit: 'glasses',
      targetFrequency: 'daily' as const,
      targetValue: 8,
      color: '#38bdf8',
      icon: 'Droplets',
      cue: 'One glass before every meal',
      timeOfDay: 'afternoon' as const,
      weekdayRate: 0.82,
      weekendRate: 0.74,
      recentStreak: 15,
    },
  ];

  const createdIds: string[] = [];

  for (const spec of specs) {
    const id = await createHabit({
      name: spec.name,
      category: spec.category,
      valueType: spec.valueType,
      unit: spec.unit,
      targetFrequency: spec.targetFrequency,
      targetValue: spec.targetValue,
      color: spec.color,
      icon: spec.icon,
      cue: spec.cue,
      timeOfDay: spec.timeOfDay,
    });
    createdIds.push(id);

    // Backdate createdAt to 120 days ago so completion rate calculations are accurate
    const createdAt = addDays(today, -totalDays).toISOString();
    await db.table('habits').update(id, { createdAt });

    for (let offset = totalDays; offset >= 1; offset--) {
      const date = addDays(today, -offset);
      const dateStr = formatDate(date);
      const dayOfWeek = date.getDay();
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

      // Guarantee a realistic active streak leading up to yesterday
      const inStreak = offset <= spec.recentStreak;
      const rate = isWeekend ? spec.weekendRate : spec.weekdayRate;
      // Add subtle upward momentum over the 120-day window
      const momentumBoost = ((totalDays - offset) / totalDays) * 0.12;

      if (inStreak || rand() < Math.min(0.95, rate + momentumBoost)) {
        let value = 1;
        if (spec.valueType === 'numeric') {
          const base = spec.targetValue;
          const variance = Math.round((rand() - 0.3) * (base * 0.4));
          value = Math.max(1, base + variance);
        }
        await logCheckIn(id, dateStr, value);
      }
    }
  }

  // Check in 2 habits for today so Today tab shows active progress (with 3 remaining to try)
  const todayStr = formatDate(today);
  await logCheckIn(createdIds[0], todayStr, 1);
  await logCheckIn(createdIds[4], todayStr, 6);

  // Evaluate achievements & grant realistic XP
  await processCheckIn(createdIds[0], todayStr);
  await db.table('userProfile').update('default', {
    xp: 1240,
    level: 5,
  });
}
