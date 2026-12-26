import { useState, useEffect, useMemo } from 'react';
import { BarChart3, Flame, CheckCircle2, TrendingUp, Award, Sparkles } from 'lucide-react';
import { getHabits, getAllLogsForDateRange } from '../db';
import type { Habit } from '../db';
import { formatDate, addDays } from '../utils/date-utils';
import { calculateStreak } from '../utils/streak';
import { generateGlobalObservations } from '../utils/observations';
import { AnalyticsBarChart } from './AnalyticsBarChart';
import { InsightsPanel } from './InsightsPanel';
import { ObservationCard } from './ObservationCard';
import { EmptyState } from './EmptyState';
import { WrappedModal } from './WrappedModal';
import type { HabitLog } from '../types';

interface AnalyticsTabProps {
  refreshTrigger?: number;
}

interface HabitGridData {
  habit: Habit;
  logs: Map<string, number>;
}

export function AnalyticsTab({ refreshTrigger }: AnalyticsTabProps) {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showWrapped, setShowWrapped] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      const habitsList = await getHabits();
      if (cancelled) return;
      setHabits(habitsList);

      const start = formatDate(addDays(new Date(), -90));
      const end = formatDate(addDays(new Date(), 1));
      const allLogs = await getAllLogsForDateRange(start, end);
      if (cancelled) return;
      setLogs(allLogs);
      setIsLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [refreshTrigger]);

  const habitGrids = useMemo<HabitGridData[]>(() => {
    return habits.map((habit) => {
      const habitLogs = logs.filter((l) => l.habitId === habit.id);
      const logMap = new Map<string, number>();
      for (const log of habitLogs) {
        logMap.set(log.date, (logMap.get(log.date) ?? 0) + log.value);
      }
      return { habit, logs: logMap };
    });
  }, [habits, logs]);

  const globalLogs = useMemo(() => {
    const totals = new Map<string, number>();
    for (const log of logs) {
      totals.set(log.date, (totals.get(log.date) ?? 0) + log.value);
    }
    return totals;
  }, [logs]);

  const observations = useMemo(() => {
    return generateGlobalObservations(habits, habitGrids);
  }, [habits, habitGrids]);

  const kpis = useMemo(() => {
    const thirtyAgoStr = formatDate(addDays(new Date(), -29));
    const activeHabitIds = new Set(habits.map((h) => h.id));
    const logs30 = logs.filter((l) => activeHabitIds.has(l.habitId) && l.date >= thirtyAgoStr && l.value > 0);
    const possible30 = Math.max(1, habits.length * 30);
    const consistency30 = Math.min(100, Math.round((logs30.length / possible30) * 100));

    let bestStreak = 0;
    let bestStreakHabit = '—';
    let topHabitRate = -1;
    let topHabitName = '—';

    for (const item of habitGrids) {
      const s = calculateStreak(item.logs);
      if (s > bestStreak) {
        bestStreak = s;
        bestStreakHabit = item.habit.name;
      }
      let hits30 = 0;
      for (const [date, val] of item.logs.entries()) {
        if (date >= thirtyAgoStr && val > 0) hits30++;
      }
      const rate = Math.round((hits30 / 30) * 100);
      if (rate > topHabitRate) {
        topHabitRate = rate;
        topHabitName = item.habit.name;
      }
    }

    const totalCheckIns90 = logs.filter((l) => activeHabitIds.has(l.habitId) && l.value > 0).length;

    return {
      consistency30,
      bestStreak,
      bestStreakHabit,
      totalCheckIns90,
      topHabitName,
      topHabitRate: Math.max(0, topHabitRate),
    };
  }, [habits, logs, habitGrids]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="animate-shimmer rounded-2xl h-24 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          <div className="animate-shimmer rounded-2xl h-72 w-full" />
          <div className="animate-shimmer rounded-2xl h-72 w-full" />
        </div>
      </div>
    );
  }

  if (habits.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="No data yet"
        description="Add some habits and start checking in to see your analytics."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-text-primary font-display">Analytics</h2>
          <p className="text-xs text-text-muted">Last 90 days of consistency & correlations</p>
        </div>
        <button
          type="button"
          onClick={() => setShowWrapped(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary/12 border border-primary/30 px-3.5 py-2 text-xs font-semibold text-primary hover:bg-primary hover:text-white transition-all"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>90-Day Recap</span>
        </button>
      </div>

      {/* Bento KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="card-terminal p-4">
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="label-terminal">30d Rate</span>
            <TrendingUp className="h-3.5 w-3.5 text-primary" />
          </div>
          <div className="text-2xl font-bold font-display data-terminal text-primary">
            {kpis.consistency30}%
          </div>
          <div className="mt-0.5 text-[11px] text-text-muted truncate">Across {habits.length} habits</div>
        </div>

        <div className="card-terminal p-4">
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="label-terminal">Top Streak</span>
            <Flame className="h-3.5 w-3.5 text-accent-orange" />
          </div>
          <div className="text-2xl font-bold font-display data-terminal text-text-primary">
            {kpis.bestStreak}d
          </div>
          <div className="mt-0.5 text-[11px] text-text-muted truncate">{kpis.bestStreakHabit}</div>
        </div>

        <div className="card-terminal p-4">
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="label-terminal">90d Logs</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
          </div>
          <div className="text-2xl font-bold font-display data-terminal text-text-primary">
            {kpis.totalCheckIns90.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-text-muted truncate">Completed check-ins</div>
        </div>

        <div className="card-terminal p-4">
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="label-terminal">Strongest</span>
            <Award className="h-3.5 w-3.5 text-accent-gold" />
          </div>
          <div className="text-base font-bold font-display text-text-primary truncate pt-1">
            {kpis.topHabitName}
          </div>
          <div className="mt-1 text-[11px] font-mono text-primary">{kpis.topHabitRate}% in 30d</div>
        </div>
      </div>

      <ObservationCard observations={observations} title="Key Observations" />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        <div className="card-terminal p-6">
          <AnalyticsBarChart habits={habits} logs={logs} />
        </div>
        <div className="card-terminal p-6">
          <InsightsPanel habits={habits} habitGrids={habitGrids} globalLogs={globalLogs} />
        </div>
      </div>

      <WrappedModal
        isOpen={showWrapped}
        onClose={() => setShowWrapped(false)}
        habits={habits}
        logs={logs}
      />
    </div>
  );
}
