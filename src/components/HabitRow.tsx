import { useState, useEffect, useCallback, useRef } from 'react';
import { Check, Circle, Flame, ChevronUp, ChevronDown, Timer, StickyNote } from 'lucide-react';
import { HabitIcon } from './icons';
import { getHabitLogs, logCheckIn, removeCheckIn } from '../db';
import { formatDate, addDays, parseDate } from '../utils/date-utils';
import { calculateStreak, getMilestone } from '../utils/streak';
import { processCheckIn } from '../utils/gamification';
import { useFeedback } from '../hooks/useFeedback';
import { haptic } from '../utils/haptics';
import { sound } from '../utils/sound';
import { NumericInput } from './NumericInput';
import type { Habit } from '../types';

interface HabitRowProps {
  habit: Habit;
  onCheckIn?: () => void;
  onTap?: (habit: Habit) => void;
  onStartTimer?: (habit: Habit) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onDragStart?: (e: React.DragEvent, habitId: string) => void;
  onDragOver?: (e: React.DragEvent, habitId: string) => void;
  onDrop?: (e: React.DragEvent, habitId: string) => void;
  refreshKey?: number;
  isDropTarget?: boolean;
  onDragLeave?: () => void;
  date?: string;
}

export function HabitRow({
  habit,
  onCheckIn,
  onTap,
  onStartTimer,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDragOver,
  onDrop,
  refreshKey,
  isDropTarget,
  onDragLeave,
  date,
}: HabitRowProps) {
  const { showToast, showAchievement, triggerConfetti } = useFeedback();
  const [isDragging, setIsDragging] = useState(false);
  const [checked, setChecked] = useState(false);
  const [numericValue, setNumericValue] = useState(0);
  const [todayNote, setTodayNote] = useState<string | undefined>(undefined);
  const [streak, setStreak] = useState(0);
  const [weekCount, setWeekCount] = useState(0);
  const todayStr = date ?? formatDate(new Date());
  const isNumeric = habit.valueType === 'numeric';
  const isLongPressRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const logsMapRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const todayDate = parseDate(todayStr);
      const end = addDays(todayDate, 1);
      const lookback = formatDate(addDays(todayDate, -90));
      const raw = await getHabitLogs(habit.id, lookback, formatDate(end));
      if (cancelled) return;
      const map = new Map<string, number>();
      let foundNote: string | undefined;
      for (const log of raw) {
        map.set(log.date, log.value);
        if (log.date === todayStr && log.note) foundNote = log.note;
      }
      logsMapRef.current = map;
      const todayVal = map.get(todayStr) ?? 0;
      const numericTarget = habit.valueType === 'numeric' ? Math.max(1, habit.targetValue ?? 1) : 1;
      setChecked(todayVal >= numericTarget);
      setNumericValue(todayVal);
      setTodayNote(foundNote);
      setStreak(calculateStreak(map));

      // Calculate this week's count (Mon -> selected day)
      const dayOfWeek = todayDate.getDay();
      const monday = addDays(todayDate, -((dayOfWeek + 6) % 7));
      const mondayStr = formatDate(monday);
      let count = 0;
      for (const log of raw) {
        if (log.date >= mondayStr && log.date <= todayStr && log.value > 0) count++;
      }
      setWeekCount(count);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [habit.id, habit.valueType, habit.targetValue, todayStr, refreshKey]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const toggle = useCallback(async () => {
    const next = !checked;
    haptic.light();
    if (next) sound.checkIn();
    else sound.uncheck();
    setChecked(next);

    const updatedMap = new Map(logsMapRef.current);
    if (next) {
      updatedMap.set(todayStr, 1);
    } else {
      updatedMap.delete(todayStr);
    }
    const nextStreak = calculateStreak(updatedMap);
    setStreak(nextStreak);

    try {
      const logVal = isNumeric ? Math.max(1, habit.targetValue ?? 1) : 1;
      if (next) {
        await logCheckIn(habit.id, todayStr, logVal);
        if (isNumeric) setNumericValue(logVal);
      } else {
        await removeCheckIn(habit.id, todayStr);
        if (isNumeric) setNumericValue(0);
      }
      logsMapRef.current = updatedMap;
    } catch (err) {
      console.error('Toggle failed:', err);
      setChecked(checked);
      setStreak(streak);
      return;
    }

    if (next) {
      try {
        const result = await processCheckIn(habit.id, todayStr);
        if (result.newAchievements.length > 0) {
          showAchievement(result.newAchievements[0]);
        }
        const hitMilestone = getMilestone(nextStreak);
        if (hitMilestone && nextStreak > streak) {
          triggerConfetti();
        }
        if (result.leveledUp) {
          triggerConfetti();
          showToast(`Level ${result.newLevel} reached (+${result.xpEarned} XP)`);
        } else {
          const streakSuffix = nextStreak > 1 ? ` · ${nextStreak}d streak` : '';
          showToast(`${habit.name} done (+${result.xpEarned} XP${streakSuffix})`, {
            label: 'Undo',
            onClick: async () => {
              await removeCheckIn(habit.id, todayStr);
              onCheckIn?.();
            },
          });
        }
      } catch (err) {
        console.error('Gamification processing failed:', err);
      }
    } else {
      showToast(`Unchecked ${habit.name}`, {
        label: 'Undo',
        onClick: async () => {
          await logCheckIn(habit.id, todayStr, 1);
          onCheckIn?.();
        },
      });
    }

    onCheckIn?.();
  }, [checked, streak, isNumeric, habit.id, habit.name, habit.targetValue, todayStr, onCheckIn, showToast, showAchievement, triggerConfetti]);

  const handleNumericChange = useCallback(
    async (value: number) => {
      const target = Math.max(1, habit.targetValue ?? 1);
      const wasDone = numericValue >= target;
      const isNowDone = value >= target;
      setNumericValue(value);
      setChecked(isNowDone);
      if (!wasDone && isNowDone) {
        sound.checkIn();
        try {
          const result = await processCheckIn(habit.id, todayStr);
          if (result.newAchievements.length > 0) {
            showAchievement(result.newAchievements[0]);
          }
          if (result.leveledUp) {
            triggerConfetti();
            showToast(`Level ${result.newLevel} reached`);
          }
        } catch (err) {
          console.error('Gamification processing failed:', err);
        }
      }
      onCheckIn?.();
    },
    [numericValue, habit.id, habit.targetValue, todayStr, onCheckIn, showAchievement, triggerConfetti, showToast]
  );

  const color = habit.color || '#10b981';
  const weeklyGoal =
    habit.targetFrequency === 'weekly'
      ? Math.max(1, habit.targetValue ?? 3)
      : habit.targetFrequency === 'monthly'
        ? 1
        : 7;

  const handleTouchStart = () => {
    isLongPressRef.current = false;
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      isLongPressRef.current = true;
      haptic.light();
    }, 600);
  };

  const handleTouchEnd = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleDragStart = (e: React.DragEvent) => {
    setIsDragging(true);
    onDragStart?.(e, habit.id);
  };

  const handleDragEnd = () => setIsDragging(false);

  const handleDragOver = (e: React.DragEvent) => {
    onDragOver?.(e, habit.id);
  };

  const handleDrop = (e: React.DragEvent) => {
    onDrop?.(e, habit.id);
    isLongPressRef.current = false;
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    if (isLongPressRef.current) {
      e.preventDefault();
      return;
    }
    onTap?.(habit);
  };

  return (
    <div
      draggable={true}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onDragEnd={handleDragEnd}
      onDragLeave={onDragLeave}
      onClick={handleClick}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`group flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 px-3.5 py-3 transition-all duration-200 cursor-pointer hover:bg-surface-elevated/60 ${
        checked ? 'bg-primary/[0.04]' : 'bg-transparent'
      } ${isDragging ? 'dragging' : ''} ${isDropTarget ? 'drop-target' : ''}`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <span
          className="h-7 w-1 rounded-full shrink-0 opacity-85"
          style={{ backgroundColor: color }}
        />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (isLongPressRef.current) return;
            toggle();
          }}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-200 active:scale-90 ${
            checked
              ? 'border-primary bg-primary text-white shadow-sm'
              : 'border-border bg-surface-elevated/60 text-text-muted hover:border-primary/70 hover:text-primary'
          }`}
          style={
            checked
              ? {
                  backgroundColor: color,
                  borderColor: color,
                  boxShadow: `0 2px 10px ${color}40`,
                }
              : undefined
          }
          aria-label={checked ? `Uncheck ${habit.name}` : `Check in ${habit.name}`}
          title={checked ? 'Uncheck' : 'Check in'}
        >
          {checked ? (
            <Check className="h-3.5 w-3.5" strokeWidth={2.75} />
          ) : (
            <Circle className="h-3.5 w-3.5 opacity-40" strokeWidth={1.8} />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {habit.icon && (
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                style={{ backgroundColor: `${color}1f`, color }}
              >
                <HabitIcon name={habit.icon} size={15} />
              </span>
            )}
            <span
              className={`truncate text-sm font-medium transition-colors ${
                checked ? 'text-text-secondary line-through decoration-primary/50' : 'text-text-primary'
              }`}
            >
              {habit.name}
            </span>
            {streak > 0 && (
              <span className="shrink-0 inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-mono font-bold text-accent-orange bg-accent-orange/12">
                <Flame className="h-3 w-3" />
                {streak}d
              </span>
            )}
            {todayNote && (
              <span
                className="shrink-0 text-primary/80"
                title={`Note: ${todayNote}`}
              >
                <StickyNote className="h-3 w-3" />
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            {todayNote ? (
              <span className="truncate text-[11px] text-primary/90 italic">“{todayNote}”</span>
            ) : habit.cue ? (
              <span className="truncate text-[11px] text-text-muted">{habit.cue}</span>
            ) : (
              <span className="text-[11px] font-mono text-text-muted">
                {weekCount}/{weeklyGoal} this week
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-1.5 pl-11 sm:pl-0 shrink-0">
        {isNumeric && (
          <NumericInput
            habitId={habit.id}
            value={numericValue}
            unit={habit.unit}
            targetValue={habit.targetValue}
            date={date}
            onChange={handleNumericChange}
          />
        )}

        {onStartTimer && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              haptic.light();
              onStartTimer(habit);
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-text-muted opacity-65 hover:opacity-100 hover:bg-primary/12 hover:text-primary transition-all"
            title={`Start Focus Timer for ${habit.name}`}
            aria-label={`Start Focus Timer for ${habit.name}`}
          >
            <Timer className="h-3.5 w-3.5" />
          </button>
        )}

        {(onMoveUp || onMoveDown) && (
          <div
            className="hidden sm:flex flex-col opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={!onMoveUp}
              onClick={() => {
                haptic.light();
                onMoveUp?.();
              }}
              aria-label={`Move ${habit.name} up`}
              className="p-0.5 text-text-muted hover:text-text-primary disabled:opacity-20 transition-colors"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!onMoveDown}
              onClick={() => {
                haptic.light();
                onMoveDown?.();
              }}
              aria-label={`Move ${habit.name} down`}
              className="p-0.5 text-text-muted hover:text-text-primary disabled:opacity-20 transition-colors"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
