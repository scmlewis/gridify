import { Minus, Plus, Check } from 'lucide-react';
import { logCheckIn, removeCheckIn } from '../db';
import { formatDate } from '../utils/date-utils';
import { haptic } from '../utils/haptics';

interface NumericInputProps {
  habitId: string;
  value: number;
  unit?: string;
  targetValue?: number;
  date?: string;
  onChange?: (value: number) => void;
}

export function NumericInput({ habitId, value, unit, targetValue, date, onChange }: NumericInputProps) {
  const todayStr = date ?? formatDate(new Date());
  const goal = targetValue && targetValue > 0 ? targetValue : undefined;
  const reachedGoal = goal !== undefined && value >= goal;

  async function handleChange(newValue: number) {
    haptic.light();
    try {
      if (newValue > 0) {
        await logCheckIn(habitId, todayStr, newValue);
      } else {
        await removeCheckIn(habitId, todayStr);
      }
      onChange?.(newValue);
    } catch (err) {
      console.error('Numeric check-in failed:', err);
    }
  }

  return (
    <div
      className="flex items-center gap-1 shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      {value > 0 && (
        <button
          type="button"
          onClick={() => handleChange(Math.max(0, value - 1))}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface-elevated/80 text-text-muted hover:text-text-primary hover:border-primary/50 active:scale-90 transition-all"
          aria-label="Decrease"
          title="Decrease by 1"
        >
          <Minus className="h-3 w-3" />
        </button>
      )}

      <div
        className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-mono font-semibold tabular-nums transition-colors ${
          reachedGoal
            ? 'border-primary/40 bg-primary/15 text-primary'
            : value > 0
              ? 'border-border bg-surface-elevated text-text-primary'
              : 'border-border/70 bg-surface-elevated/40 text-text-muted'
        }`}
      >
        <span>{value}</span>
        {goal !== undefined && <span className="text-text-muted font-normal">/{goal}</span>}
        {unit && <span className="hidden sm:inline text-[10px] text-text-muted font-normal">{unit}</span>}
      </div>

      <button
        type="button"
        onClick={() => handleChange(value + 1)}
        className="flex h-7 items-center justify-center gap-0.5 rounded-lg border border-border bg-surface-elevated/80 px-2 text-[11px] font-mono font-semibold text-text-secondary hover:border-primary/60 hover:text-primary active:scale-90 transition-all"
        aria-label="Increase"
        title="Add 1"
      >
        <Plus className="h-3 w-3" />
        <span>1</span>
      </button>

      {goal !== undefined && !reachedGoal && (
        <button
          type="button"
          onClick={() => handleChange(goal)}
          className="hidden sm:inline-flex h-7 items-center gap-1 rounded-lg bg-primary/12 border border-primary/30 px-2 text-[10px] font-mono font-semibold text-primary hover:bg-primary hover:text-white active:scale-95 transition-all"
          title={`Complete goal (${goal}${unit ? ' ' + unit : ''})`}
          aria-label="Complete goal"
        >
          <Check className="h-3 w-3" strokeWidth={2.5} />
          <span>Goal</span>
        </button>
      )}
    </div>
  );
}
