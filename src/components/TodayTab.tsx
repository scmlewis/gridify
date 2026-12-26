import { useState, useEffect, useMemo, type FormEvent } from 'react';
import { Plus, Target, RotateCcw, Search, Sparkles } from 'lucide-react';
import { useHabits } from '../hooks/useHabits';
import { getUserProfile, getLogsForDate, getAllLogsForDateRange, getCategories, unarchiveHabit, createHabit } from '../db';
import { WeekStrip } from './WeekStrip';
import { ProgressHeroCard } from './ProgressHeroCard';
import { EmptyState } from './EmptyState';
import { CategoryGroup } from './CategoryGroup';
import { OnboardingFlow } from './OnboardingFlow';
import { HabitDetailSheet } from './HabitDetailSheet';
import { FocusTimerModal } from './FocusTimerModal';
import { formatDate, parseDate } from '../utils/date-utils';
import { useFeedback } from '../hooks/useFeedback';
import type { Category, TimeOfDay } from '../db';
import type { Habit } from '../types';

type StatusFilter = 'all' | 'remaining' | 'done';
type GroupMode = 'routine' | 'category';

const GROUP_MODE_KEY = 'gridify-today-group-mode';

const ROUTINE_META: Record<TimeOfDay, { label: string; icon: string; color: string; order: number }> = {
  morning: { label: 'Morning', icon: 'Sunrise', color: '#f59e0b', order: 0 },
  afternoon: { label: 'Afternoon', icon: 'Sun', color: '#38bdf8', order: 1 },
  evening: { label: 'Evening', icon: 'Moon', color: '#a855f7', order: 2 },
  anytime: { label: 'Anytime', icon: 'Sparkles', color: '#10b981', order: 3 },
};

interface TodayTabProps {
  onRefresh: React.Dispatch<React.SetStateAction<number>>;
  refreshKey?: number;
  onShowCategories?: () => void;
  onOpenAdd?: () => void;
}

export function TodayTab({ onRefresh, refreshKey, onOpenAdd }: TodayTabProps) {
  const { habits, isLoading, reorder, archiveHabit } = useHabits(refreshKey);
  const { showToast } = useFeedback();
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean | null>(null);
  const [selectedHabit, setSelectedHabit] = useState<Habit | null>(null);
  const [timerHabit, setTimerHabit] = useState<Habit | null>(null);
  const [groupMode, setGroupMode] = useState<GroupMode>(() => {
    try {
      const saved = localStorage.getItem(GROUP_MODE_KEY);
      return saved === 'category' ? 'category' : 'routine';
    } catch {
      return 'routine';
    }
  });
  const [todayLogs, setTodayLogs] = useState<Map<string, number>>(new Map());
  const [weekLogs, setWeekLogs] = useState<Map<string, number>>(new Map());
  const [dragOverHabitId, setDragOverHabitId] = useState<string | null>(null);
  const [level, setLevel] = useState(1);
  const [xp, setXp] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(() => formatDate(new Date()));
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [seedingSample, setSeedingSample] = useState(false);
  const [quickAddName, setQuickAddName] = useState('');

  const todayStr = formatDate(new Date());
  const isToday = selectedDate === todayStr;

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const fullDateLabel = useMemo(() => {
    const d = parseDate(selectedDate);
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    }).format(d);
  }, [selectedDate]);

  const handleInlineQuickAdd = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickAddName.trim();
    if (!trimmed) return;
    await createHabit({ name: trimmed, color: '#10b981' });
    setQuickAddName('');
    onRefresh((n) => n + 1);
    showToast(`Added "${trimmed}"`);
  };

  useEffect(() => {
    getUserProfile().then((p) => {
      setOnboardingCompleted(p.onboardingCompleted);
      setLevel(p.level);
      setXp(p.xp);
    });
    getCategories().then(setCategories);
  }, [refreshKey]);

  useEffect(() => {
    async function loadLogs() {
      const todayData = await getLogsForDate(selectedDate);
      const map = new Map<string, number>();
      for (const log of todayData) {
        map.set(log.habitId, log.value);
      }
      setTodayLogs(map);

      // Load current week logs for WeekStrip
      const now = new Date();
      const dayOfWeek = now.getDay();
      const monday = new Date(now);
      monday.setDate(monday.getDate() - ((dayOfWeek + 6) % 7));
      monday.setHours(0, 0, 0, 0);
      const sunday = new Date(monday);
      sunday.setDate(sunday.getDate() + 6);
      const weekData = await getAllLogsForDateRange(formatDate(monday), formatDate(sunday));
      const weekMap = new Map<string, number>();
      for (const log of weekData) {
        if (log.value > 0) {
          weekMap.set(log.date, (weekMap.get(log.date) ?? 0) + 1);
        }
      }
      setWeekLogs(weekMap);
    }
    if (onboardingCompleted) loadLogs();
  }, [onboardingCompleted, refreshKey, selectedDate]);

  const completedHabitIds = useMemo(() => {
    const set = new Set<string>();
    for (const habit of habits) {
      const val = todayLogs.get(habit.id) ?? 0;
      const target = habit.valueType === 'numeric' ? Math.max(1, habit.targetValue ?? 1) : 1;
      if (val >= target) set.add(habit.id);
    }
    return set;
  }, [habits, todayLogs]);

  const habitsDoneToday = completedHabitIds.size;
  const remainingCount = habits.length - habitsDoneToday;

  const selectedDateLabel = useMemo(() => {
    if (isToday) return 'Today';
    const d = parseDate(selectedDate);
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(d);
  }, [selectedDate, isToday]);

  function handleOnboardingComplete() {
    setOnboardingCompleted(true);
    onRefresh((n) => n + 1);
  }

  const handleLoadSampleData = async () => {
    if (seedingSample) return;
    setSeedingSample(true);
    try {
      const { seedSampleData } = await import('../utils/sample-data');
      await seedSampleData();
      setOnboardingCompleted(true);
      onRefresh((n) => n + 1);
      showToast('Sample workspace loaded with 120 days of history');
    } catch (err) {
      console.error('Failed to load sample data:', err);
      showToast('Could not load sample data');
    } finally {
      setSeedingSample(false);
    }
  };

  const handleMoveHabit = async (habitId: string, direction: 'up' | 'down') => {
    const target = habits.find((h) => h.id === habitId);
    if (!target) return;
    const categoryHabits = habits
      .filter((h) => (h.category || 'uncategorized') === (target.category || 'uncategorized'))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const idx = categoryHabits.findIndex((h) => h.id === habitId);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || swapIdx < 0 || swapIdx >= categoryHabits.length) return;

    const nextOrder = [...categoryHabits];
    [nextOrder[idx], nextOrder[swapIdx]] = [nextOrder[swapIdx], nextOrder[idx]];

    await reorder(nextOrder.map((h, i) => ({ id: h.id, sortOrder: i })));
    onRefresh((n) => n + 1);
  };

  const handleDragStart = (e: React.DragEvent, habitId: string) => {
    e.dataTransfer.setData('habitId', habitId);
  };

  const handleDragOver = (e: React.DragEvent, habitId: string) => {
    e.preventDefault();
    setDragOverHabitId(habitId);
  };

  const handleDragLeave = () => {
    setDragOverHabitId(null);
  };

  const handleDrop = async (e: React.DragEvent, targetHabitId: string) => {
    e.preventDefault();
    setDragOverHabitId(null);
    const draggedId = e.dataTransfer.getData('habitId');
    if (draggedId === targetHabitId) return;

    const draggedHabit = habits.find((h) => h.id === draggedId);
    const targetHabit = habits.find((h) => h.id === targetHabitId);

    if (!draggedHabit || !targetHabit || draggedHabit.category !== targetHabit.category) {
      return;
    }

    const category = targetHabit.category;
    const categoryHabits = habits
      .filter((h) => h.category === category)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const draggedIndex = categoryHabits.findIndex((h) => h.id === draggedId);
    const targetIndex = categoryHabits.findIndex((h) => h.id === targetHabitId);

    if (draggedIndex === -1 || targetIndex === -1) return;

    const newOrder = [...categoryHabits];
    const [removed] = newOrder.splice(draggedIndex, 1);
    newOrder.splice(targetIndex, 0, removed);

    await reorder(newOrder.map((h, index) => ({ id: h.id, sortOrder: index })));
    onRefresh((n) => n + 1);
  };

  const filteredHabits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return habits.filter((h) => {
      const isDone = completedHabitIds.has(h.id);
      if (statusFilter === 'remaining' && isDone) return false;
      if (statusFilter === 'done' && !isDone) return false;
      if (q && !h.name.toLowerCase().includes(q) && !(h.cue ?? '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [habits, completedHabitIds, statusFilter, searchQuery]);

  const sortedGroups = useMemo(() => {
    if (groupMode === 'routine') {
      const grouped = new Map<TimeOfDay, typeof habits>();
      for (const habit of filteredHabits) {
        const slot: TimeOfDay = habit.timeOfDay || 'anytime';
        const list = grouped.get(slot);
        if (list) list.push(habit);
        else grouped.set(slot, [habit]);
      }
      return [...grouped.entries()]
        .sort(([a], [b]) => ROUTINE_META[a].order - ROUTINE_META[b].order)
        .map(([slot, list]) => ({
          key: `routine-${slot}`,
          name: ROUTINE_META[slot].label,
          icon: ROUTINE_META[slot].icon,
          color: ROUTINE_META[slot].color,
          habits: list,
        }));
    }

    const grouped = new Map<string, typeof habits>();
    for (const habit of filteredHabits) {
      const cat = habit.category || 'uncategorized';
      const list = grouped.get(cat);
      if (list) list.push(habit);
      else grouped.set(cat, [habit]);
    }
    const categoryMap = new Map<string, Category>();
    for (const cat of categories) {
      categoryMap.set(cat.name, cat);
    }
    return [...grouped.entries()]
      .sort(([a], [b]) => {
        if (a === 'uncategorized') return 1;
        if (b === 'uncategorized') return -1;
        return a.localeCompare(b);
      })
      .map(([cat, list]) => {
        const meta = categoryMap.get(cat);
        return {
          key: `cat-${cat}`,
          name: cat,
          icon: meta?.icon,
          color: meta?.color,
          habits: list,
        };
      });
  }, [filteredHabits, groupMode, categories]);

  const toggleGroupMode = (mode: GroupMode) => {
    setGroupMode(mode);
    try {
      localStorage.setItem(GROUP_MODE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  if (onboardingCompleted === false) {
    return <OnboardingFlow onComplete={handleOnboardingComplete} />;
  }

  if (isLoading || onboardingCompleted === null) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-5 space-y-6">
          <div className="animate-shimmer rounded-2xl h-44 w-full" />
          <div className="animate-shimmer rounded-2xl h-32 w-full" />
        </div>
        <div className="md:col-span-7 space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="animate-shimmer rounded-2xl h-20 w-full" style={{ animationDelay: `${i * 80}ms` }} />
          ))}
        </div>
      </div>
    );
  }

  if (habits.length === 0) {
    return (
      <div className="max-w-lg mx-auto space-y-4 py-6">
        <EmptyState
          icon={Target}
          title="Start your consistency grid"
          description="Create your first habit from scratch or explore Gridify with a realistic 120-day sample workspace."
          action={{ label: 'Add Your First Habit', onClick: () => onOpenAdd?.() }}
          secondaryAction={{
            label: seedingSample ? 'Loading sample...' : 'Explore Sample Data',
            icon: Sparkles,
            onClick: handleLoadSampleData,
          }}
        />
      </div>
    );
  }

  return (
    <>
      {/* Editorial Greeting Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-text-muted">
            {fullDateLabel}
          </p>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-text-primary font-display">
            {isToday ? greeting : `Viewing ${selectedDateLabel}`}
          </h2>
        </div>
        <p className="text-xs text-text-secondary">
          {remainingCount === 0
            ? `All ${habits.length} habits complete`
            : `${remainingCount} ${remainingCount === 1 ? 'habit' : 'habits'} remaining`}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-7 items-start">
        <div className="md:col-span-5 space-y-5">
          <ProgressHeroCard
            habitsDoneToday={habitsDoneToday}
            totalHabits={habits.length}
            level={level}
            xp={xp}
            dateLabel={selectedDateLabel}
            isToday={isToday}
          />
          <WeekStrip
            logs={weekLogs}
            selectedDate={selectedDate}
            onDayTap={(d) => setSelectedDate(d)}
          />
        </div>

        <div className="md:col-span-7 space-y-4">
          {/* Date & Filter Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex items-center rounded-xl bg-surface-card border border-border p-1">
              {(
                [
                  { id: 'all', label: 'All', count: habits.length },
                  { id: 'remaining', label: 'Left', count: remainingCount },
                  { id: 'done', label: 'Done', count: habitsDoneToday },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
                    statusFilter === tab.id
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`font-mono text-[10px] ${
                      statusFilter === tab.id ? 'text-white/85' : 'text-text-muted'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center rounded-xl bg-surface-card border border-border p-1">
                {(['routine', 'category'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleGroupMode(m)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition-all ${
                      groupMode === m
                        ? 'bg-surface-elevated text-text-primary shadow-sm'
                        : 'text-text-muted hover:text-text-secondary'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              {!isToday && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayStr)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/15 transition-colors"
                >
                  <RotateCcw className="h-3 w-3" />
                  Today
                </button>
              )}
            </div>
          </div>

          {habits.length >= 6 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter habits or cues..."
                className="w-full rounded-xl bg-surface-card border border-border pl-9 pr-3 py-2 text-xs text-text-primary placeholder-text-muted outline-none focus:border-primary transition-colors"
              />
            </div>
          )}

          {sortedGroups.length === 0 ? (
            <div className="card-terminal p-8 text-center">
              <p className="text-sm font-medium text-text-primary">
                {statusFilter === 'remaining'
                  ? 'Every habit is complete for this day.'
                  : statusFilter === 'done'
                    ? 'No habits checked off yet.'
                    : 'No matching habits.'}
              </p>
              {statusFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setSearchQuery('');
                  }}
                  className="mt-2 text-xs font-semibold text-primary hover:underline"
                >
                  Show all habits
                </button>
              )}
            </div>
          ) : (
            sortedGroups.map((group, index) => (
              <CategoryGroup
                key={group.key}
                categoryName={group.name}
                categoryIcon={group.icon}
                categoryColor={group.color}
                habits={group.habits}
                completedHabitIds={completedHabitIds}
                onCheckIn={() => onRefresh((n) => n + 1)}
                onHabitTap={setSelectedHabit}
                onStartTimer={setTimerHabit}
                onMoveHabit={groupMode === 'category' ? handleMoveHabit : undefined}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                refreshKey={refreshKey}
                dragOverHabitId={dragOverHabitId}
                onDragLeave={handleDragLeave}
                className="animate-group-enter"
                style={{ animationDelay: `${index * 50}ms` }}
                date={selectedDate}
              />
            ))
          )}

          {/* Inline Quick-Add Bar */}
          <form
            onSubmit={handleInlineQuickAdd}
            className="flex items-center gap-2 rounded-2xl border border-dashed border-border bg-surface-card/40 px-3.5 py-2 focus-within:border-primary/60 focus-within:bg-surface-card transition-all"
          >
            <Plus className="h-4 w-4 text-text-muted shrink-0" />
            <input
              type="text"
              value={quickAddName}
              onChange={(e) => setQuickAddName(e.target.value)}
              placeholder="Quick add a habit and press Enter..."
              maxLength={100}
              className="flex-1 bg-transparent py-1 text-sm text-text-primary placeholder-text-muted outline-none"
            />
            {quickAddName.trim() && (
              <button
                type="submit"
                className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-white hover:bg-primary-dark transition-colors"
              >
                Add
              </button>
            )}
          </form>
        </div>
      </div>

      <HabitDetailSheet
        habit={selectedHabit}
        isOpen={selectedHabit !== null}
        onClose={() => setSelectedHabit(null)}
        onDelete={() => onRefresh((n) => n + 1)}
        onArchive={async (id, isNowArchived) => {
          if (isNowArchived) {
            await archiveHabit(id);
          } else {
            await unarchiveHabit(id);
          }
          onRefresh((n) => n + 1);
        }}
        onRefresh={() => onRefresh((n) => n + 1)}
      />
      <FocusTimerModal
        habit={timerHabit}
        isOpen={timerHabit !== null}
        onClose={() => setTimerHabit(null)}
        onCompleted={() => onRefresh((n) => n + 1)}
        date={selectedDate}
      />
    </>
  );
}
