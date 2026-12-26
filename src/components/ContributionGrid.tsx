import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { formatDate, addDays } from '../utils/date-utils';
import { getGridStartDate, getLogLevel } from '../utils/grid-math';

export interface ContributionGridProps {
  logs: Map<string, number>;
  cellSize?: number;
  cellGap?: number;
  showLabels?: boolean;
  showLegend?: boolean;
  color?: string;
  /** Number of weeks to display (default 53 = 1 year; 26 = 6M; 13 = 3M). */
  weeks?: number;
  /** When provided, clicking any non-future cell toggles/edits that day. */
  onCellToggle?: (dateStr: string, currentValue: number) => void;
}

const LEVEL_CLASSES: Record<number, string> = {
  0: 'bg-primary-bg',
  1: 'bg-primary-dark',
  2: 'bg-primary',
  3: 'bg-primary-light',
  4: 'bg-accent-gold',
};

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const h = hex.replace('#', '');
  const r = parseInt(h.substring(0, 2), 16) / 255;
  const g = parseInt(h.substring(2, 4), 16) / 255;
  const b = parseInt(h.substring(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) return { h: 0, s: 0, l };

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

  let hDeg = 0;
  if (max === r) hDeg = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) hDeg = ((b - r) / d + 2) / 6;
  else hDeg = ((r - g) / d + 4) / 6;

  return { h: hDeg * 360, s, l };
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const light = Math.max(0, Math.min(1, l));

  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let r1: number, g1: number, b1: number;
  if (hue < 60) { r1 = c; g1 = x; b1 = 0; }
  else if (hue < 120) { r1 = x; g1 = c; b1 = 0; }
  else if (hue < 180) { r1 = 0; g1 = c; b1 = x; }
  else if (hue < 240) { r1 = 0; g1 = x; b1 = c; }
  else if (hue < 300) { r1 = x; g1 = 0; b1 = c; }
  else { r1 = c; g1 = 0; b1 = x; }

  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');

  return `#${toHex(r1)}${toHex(g1)}${toHex(b1)}`;
}

function generateColorScale(baseColor: string): string[] {
  const { h, s } = hexToHsl(baseColor);
  return [
    'var(--color-primary-bg)',
    hslToHex(h, Math.max(s, 0.5), 0.35),
    hslToHex(h, Math.max(s, 0.6), 0.46),
    hslToHex(h, Math.max(s, 0.7), 0.56),
    hslToHex(h, Math.min(1, Math.max(s, 0.8) * 1.1), 0.68),
  ];
}

const LEVEL_LABELS = ['No activity', '1 check-in', '2 check-ins', '3 check-ins', '4+ check-ins'];

const MONTH_ABBRS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const WEEKDAY_LABELS = ['', 'Mon', '', 'Wed', '', 'Fri', ''];

function formatTooltipDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const month = MONTH_ABBRS[date.getMonth()];
  const day = date.getDate();
  const year = date.getFullYear();
  return `${month} ${day}, ${year}`;
}

export function ContributionGrid({
  logs,
  cellSize = 10,
  cellGap = 2,
  showLabels = true,
  showLegend = true,
  color,
  weeks = 53,
  onCellToggle,
}: ContributionGridProps) {
  const colorScale = useMemo(() => (color ? generateColorScale(color) : null), [color]);
  const startDate = useMemo(() => {
    const fullStart = getGridStartDate();
    if (weeks >= 53) return fullStart;
    return addDays(fullStart, (53 - weeks) * 7);
  }, [weeks]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const todayStr = formatDate(new Date());
  const [selectedCell, setSelectedCell] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<string | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      requestAnimationFrame(() => {
        el.scrollLeft = el.scrollWidth;
      });
    }
  }, [logs, weeks]);

  const cells = useMemo(() => {
    const grid: {
      key: string;
      col: number;
      row: number;
      level: number;
      dateStr: string;
      value: number;
      isFuture: boolean;
    }[] = [];

    for (let day = 0; day < 7; day++) {
      for (let week = 0; week < weeks; week++) {
        const date = addDays(startDate, week * 7 + day);
        const dateStr = formatDate(date);
        const value = logs.get(dateStr) ?? 0;
        const level = getLogLevel(value);

        grid.push({
          key: dateStr,
          col: week,
          row: day,
          level,
          dateStr,
          value,
          isFuture: dateStr > todayStr,
        });
      }
    }

    return grid;
  }, [startDate, logs, todayStr, weeks]);

  const monthLabels = useMemo(() => {
    const labels: { month: string; col: number }[] = [];
    let lastMonth = -1;
    let lastCol = -10;
    const minColsApart = Math.max(2, Math.ceil(30 / (cellSize + cellGap)));

    for (let week = 0; week < weeks; week++) {
      const weekStart = addDays(startDate, week * 7);
      const month = weekStart.getMonth();

      if (month !== lastMonth) {
        if (week - lastCol >= minColsApart) {
          labels.push({ month: MONTH_ABBRS[month], col: week });
          lastCol = week;
        }
        lastMonth = month;
      }
    }

    return labels;
  }, [startDate, weeks, cellSize, cellGap]);

  const labelWidth = showLabels ? 28 : 0;

  const handleCellClick = useCallback(
    (cellKey: string, value: number, isFuture: boolean) => {
      if (isFuture) return;
      if (onCellToggle) {
        onCellToggle(cellKey, value);
        return;
      }
      setSelectedCell((prev) => (prev === cellKey ? null : cellKey));
    },
    [onCellToggle]
  );

  // Resolve the active cell (selected or hovered) so we can render a single
  // shared tooltip instead of one hidden tooltip node per cell.
  const activeCell = useMemo(
    () => cells.find(c => (selectedCell !== null && c.key === selectedCell) || (hoveredCell !== null && c.key === hoveredCell)),
    [cells, selectedCell, hoveredCell]
  );

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const handleScroll = () => {
      setSelectedCell(null);
    };

    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => el.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className="relative">
      <div ref={scrollRef} className="w-full overflow-x-auto">
        <div className="inline-flex flex-col">
        {showLabels && (
          <div
            className="relative"
            style={{ marginLeft: labelWidth, marginBottom: 4, height: 16 }}
          >
            {monthLabels.map((label, i) => (
              <div
                key={`${label.month}-${i}`}
                className="absolute text-[10px] font-medium text-text-muted"
                style={{
                  left: label.col * (cellSize + cellGap),
                }}
              >
                {label.month}
              </div>
            ))}
          </div>
        )}

        <div className="flex">
          {showLabels && (
            <div
              className="flex flex-col justify-between shrink-0"
              style={{
                width: labelWidth,
                height: 7 * (cellSize + cellGap) - cellGap,
                paddingRight: 4,
              }}
            >
              {WEEKDAY_LABELS.map((label, i) => (
                <div
                  key={i}
                  className="text-[10px] font-medium text-text-muted flex items-center"
                  style={{ height: cellSize }}
                >
                  {label}
                </div>
              ))}
            </div>
          )}

          <div
            className="relative grid shrink-0"
            style={{
              gridTemplateColumns: `repeat(${weeks}, ${cellSize}px)`,
              gridTemplateRows: `repeat(7, ${cellSize}px)`,
              gap: `${cellGap}px`,
            }}
          >
            {cells.map((cell) => {
              const levelClass = !colorScale && !cell.isFuture ? LEVEL_CLASSES[cell.level] : '';
              return (
                <div
                  key={cell.key}
                  onMouseEnter={() => setHoveredCell(cell.key)}
                  onMouseLeave={() => setHoveredCell(prev => prev === cell.key ? null : prev)}
                  onClick={() => handleCellClick(cell.key, cell.value, cell.isFuture)}
                  className={`relative rounded-sm transition-transform ${
                    onCellToggle && !cell.isFuture
                      ? 'cursor-pointer hover:scale-125 hover:z-10 hover:ring-1 hover:ring-white/40'
                      : 'cursor-default'
                  } ${cell.isFuture ? 'opacity-25' : ''} ${levelClass}`}
                  style={{
                    width: cellSize,
                    height: cellSize,
                    ...(colorScale ? { backgroundColor: colorScale[cell.level] } : {}),
                  }}
                />
              );
            })}
            {activeCell && !activeCell.isFuture && (
              <div
                className="pointer-events-none absolute z-50 whitespace-nowrap rounded-md bg-surface-elevated px-2.5 py-1.5 text-xs text-text-primary shadow-md border border-border"
                style={{
                  left: activeCell.col * (cellSize + cellGap) + cellSize / 2,
                  top: activeCell.row * (cellSize + cellGap) - 8,
                  transform: 'translate(-50%, -100%)',
                }}
              >
                <span className="font-semibold">{formatTooltipDate(activeCell.dateStr)}</span>
                <span className="ml-1.5 text-text-secondary">
                  {LEVEL_LABELS[activeCell.level]}
                </span>
                {onCellToggle && (
                  <span className="ml-1.5 text-primary font-mono text-[10px]">
                    · click to toggle
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {showLegend && (
          <div
            className="flex items-center gap-2 mt-2"
            style={{ marginLeft: labelWidth }}
          >
            <span className="text-[10px] text-text-muted">Less</span>
            {[0, 1, 2, 3, 4].map((level) => (
              <div
                key={level}
                className={`rounded-sm ${colorScale ? '' : LEVEL_CLASSES[level]}`}
                style={{
                  width: cellSize,
                  height: cellSize,
                  ...(colorScale ? { backgroundColor: colorScale[level] } : {}),
                }}
              />
            ))}
            <span className="text-[10px] text-text-muted">More</span>
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
