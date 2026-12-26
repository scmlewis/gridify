import { useState, useCallback } from 'react';
import { ChevronRight, FolderOpen } from 'lucide-react';
import { HabitRow } from './HabitRow';
import { HabitIcon } from './icons';
import type { Habit } from '../types';

const STORAGE_KEY = 'habit-tracker-collapsed-categories';

function getCollapsedCategories(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function saveCollapsedCategories(collapsed: Set<string>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...collapsed]));
}

interface CategoryGroupProps {
  categoryName: string;
  habits: Habit[];
  completedHabitIds?: Set<string>;
  categoryIcon?: string;
  categoryColor?: string;
  onCheckIn?: () => void;
  onHabitTap?: (habit: Habit) => void;
  onStartTimer?: (habit: Habit) => void;
  onMoveHabit?: (habitId: string, direction: 'up' | 'down') => void;
  onDragStart?: (e: React.DragEvent, habitId: string) => void;
  onDragOver?: (e: React.DragEvent, habitId: string) => void;
  onDrop?: (e: React.DragEvent, habitId: string) => void;
  refreshKey?: number;
  dragOverHabitId?: string | null;
  onDragLeave?: () => void;
  className?: string;
  style?: React.CSSProperties;
  date?: string;
}

export function CategoryGroup({
  categoryName,
  habits,
  completedHabitIds,
  categoryIcon,
  categoryColor,
  onCheckIn,
  onHabitTap,
  onStartTimer,
  onMoveHabit,
  onDragStart,
  onDragOver,
  onDrop,
  refreshKey,
  dragOverHabitId,
  onDragLeave,
  className = '',
  style,
  date,
}: CategoryGroupProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => getCollapsedCategories().has(categoryName));

  const toggle = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      const set = getCollapsedCategories();
      if (next) set.add(categoryName);
      else set.delete(categoryName);
      saveCollapsedCategories(set);
      return next;
    });
  }, [categoryName]);

  const displayName = categoryName === 'uncategorized' ? 'Uncategorized' : categoryName;
  const doneCount = completedHabitIds
    ? habits.filter((h) => completedHabitIds.has(h.id)).length
    : 0;
  const allDone = habits.length > 0 && doneCount === habits.length;

  return (
    <section
      className={`space-y-1.5 ${className}`}
      style={style}
      aria-label={`${displayName} habits`}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        className="w-full flex items-center justify-between px-1.5 py-1 text-left group"
      >
        <div className="flex items-center gap-2">
          {categoryColor && (
            <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: categoryColor }} />
          )}
          <span className="flex items-center justify-center text-text-muted group-hover:text-text-secondary transition-colors">
            {categoryIcon ? (
              <HabitIcon name={categoryIcon} size={14} />
            ) : (
              <FolderOpen size={14} />
            )}
          </span>
          <span className="text-[11px] font-mono font-semibold uppercase tracking-widest text-text-muted group-hover:text-text-secondary transition-colors">
            {displayName}
          </span>
          {completedHabitIds ? (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono font-semibold ${
                allDone
                  ? 'bg-primary/15 text-primary'
                  : 'text-text-muted'
              }`}
            >
              {doneCount}/{habits.length}
            </span>
          ) : (
            <span className="text-[10px] font-mono text-text-muted">{habits.length}</span>
          )}
        </div>
        <ChevronRight
          className={`h-3.5 w-3.5 text-text-muted transition-transform duration-200 ${collapsed ? '' : 'rotate-90'}`}
        />
      </button>

      {!collapsed && (
        <div className="rounded-2xl bg-surface-card border border-border/80 divide-y divide-border/50 overflow-hidden">
          {habits.map((habit, idx) => (
            <HabitRow
              key={habit.id}
              habit={habit}
              onCheckIn={onCheckIn}
              onTap={onHabitTap}
              onStartTimer={onStartTimer}
              onMoveUp={idx > 0 && onMoveHabit ? () => onMoveHabit(habit.id, 'up') : undefined}
              onMoveDown={idx < habits.length - 1 && onMoveHabit ? () => onMoveHabit(habit.id, 'down') : undefined}
              onDragStart={onDragStart}
              onDragOver={onDragOver}
              onDrop={onDrop}
              refreshKey={refreshKey}
              isDropTarget={dragOverHabitId === habit.id}
              onDragLeave={onDragLeave}
              date={date}
            />
          ))}
        </div>
      )}
    </section>
  );
}
