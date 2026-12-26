import { useMemo } from 'react';
import { formatDate, addDays } from '../utils/date-utils';
import { haptic } from '../utils/haptics';

interface WeekStripProps {
  logs: Map<string, number>;
  onDayTap?: (date: string) => void;
  selectedDate?: string;
}

const DAY_ABBRS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function WeekStrip({ logs, onDayTap, selectedDate }: WeekStripProps) {
  const todayStr = formatDate(new Date());

  const days = useMemo(() => {
    const refDate = new Date();
    const refDay = refDate.getDay();
    const monday = addDays(refDate, -((refDay + 6) % 7));

    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i);
      const dateStr = formatDate(date);
      const value = logs.get(dateStr) ?? 0;
      const isToday = dateStr === todayStr;
      const isSelected = dateStr === (selectedDate ?? todayStr);
      const isFuture = dateStr > todayStr;
      return { date, dateStr, value, isToday, isSelected, isFuture, day: DAY_ABBRS[i] };
    });
  }, [logs, selectedDate, todayStr]);

  const activeDaysCount = days.filter((d) => !d.isFuture && d.value > 0).length;
  const elapsedDaysCount = days.filter((d) => !d.isFuture).length;

  return (
    <div className="card-terminal p-5">
      <div className="flex items-center justify-between mb-3.5 px-0.5">
        <span className="label-terminal">This Week</span>
        <span className="text-[11px] font-mono text-text-muted">
          {activeDaysCount}/{elapsedDaysCount} active
        </span>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {days.map((d) => {
          const hasCheckIn = d.value > 0;
          return (
            <button
              key={d.dateStr}
              type="button"
              disabled={d.isFuture}
              onClick={() => {
                if (d.isFuture) return;
                haptic.light();
                onDayTap?.(d.dateStr);
              }}
              aria-label={`${d.day} ${d.date.getDate()}${d.isToday ? ' (Today)' : ''}${hasCheckIn ? `, ${d.value} check-ins` : ''}`}
              aria-pressed={d.isSelected}
              className={`flex flex-col items-center py-2 px-1 rounded-xl transition-all duration-200 ${
                d.isFuture
                  ? 'opacity-35 cursor-not-allowed'
                  : d.isSelected
                    ? 'bg-primary/12 border border-primary/70 shadow-sm'
                    : 'border border-transparent hover:bg-surface-elevated cursor-pointer'
              }`}
            >
              <span
                className={`text-[10px] font-mono font-semibold uppercase tracking-wider mb-1.5 ${
                  d.isSelected || d.isToday ? 'text-primary' : 'text-text-muted'
                }`}
              >
                {d.day}
              </span>
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-mono font-bold transition-all duration-200 ${
                  d.isSelected
                    ? 'bg-primary text-white shadow-sm'
                    : d.isToday
                      ? 'bg-primary/20 text-primary ring-1 ring-primary/40'
                      : hasCheckIn
                        ? 'bg-primary/15 text-primary'
                        : 'bg-surface-elevated text-text-secondary'
                }`}
              >
                {d.date.getDate()}
              </div>
              <div className="mt-1.5 h-1.5 flex items-center justify-center">
                {hasCheckIn && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      d.isSelected ? 'bg-primary' : 'bg-primary/70'
                    }`}
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
