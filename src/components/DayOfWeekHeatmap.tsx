import { useMemo } from 'react';
import { formatDate, addDays } from '../utils/date-utils';

interface DayOfWeekHeatmapProps {
  logs: Map<string, number>;
  color?: string;
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function DayOfWeekHeatmap({ logs, color = '#10b981' }: DayOfWeekHeatmapProps) {
  const dayStats = useMemo(() => {
    const counts: number[] = [0, 0, 0, 0, 0, 0, 0];
    const totals: number[] = [0, 0, 0, 0, 0, 0, 0];

    const today = new Date();
    const todayStr = formatDate(today);
    const activeDates = Array.from(logs.entries())
      .filter(([, v]) => v > 0)
      .map(([d]) => d)
      .sort();

    // Measure over the window from earliest logged day (capped at 90 days) through today
    const ninetyDaysAgoStr = formatDate(addDays(today, -89));
    const startStr =
      activeDates.length > 0 && activeDates[0] > ninetyDaysAgoStr
        ? activeDates[0]
        : ninetyDaysAgoStr;

    const [sy, sm, sd] = startStr.split('-').map(Number);
    const cursor = new Date(sy, sm - 1, sd);
    while (formatDate(cursor) <= todayStr) {
      const key = formatDate(cursor);
      const dow = cursor.getDay();
      totals[dow]++;
      if ((logs.get(key) ?? 0) > 0) counts[dow]++;
      cursor.setDate(cursor.getDate() + 1);
    }

    return counts.map((count, i) => {
      const pct = totals[i] > 0 ? Math.round((count / totals[i]) * 100) : 0;
      return {
        day: DAY_LABELS[i],
        count,
        pct,
        intensity: pct / 100,
      };
    });
  }, [logs]);

  return (
    <div className="space-y-2">
      {dayStats.map(({ day, pct, intensity }) => (
        <div key={day} className="flex items-center gap-3">
          <span className="w-8 text-right text-xs font-mono font-medium text-text-muted">{day}</span>
          <div className="flex-1 h-2.5 rounded-full bg-surface-card overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${pct}%`,
                backgroundColor: color,
                opacity: 0.35 + intensity * 0.65,
              }}
            />
          </div>
          <span className="w-10 text-right text-xs font-mono tabular-nums text-text-muted">{pct}%</span>
        </div>
      ))}
    </div>
  );
}
