import { formatDate, addDays } from './date-utils';
import { getLogLevel } from './grid-math';
import { calculateStreak, calculateBestStreak } from './streak';

export interface ShareCardData {
  title: string;
  subtitle?: string;
  accentColor?: string;
  logs: Map<string, number>;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) || 16;
  const g = parseInt(clean.substring(2, 4), 16) || 185;
  const b = parseInt(clean.substring(4, 6), 16) || 129;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function renderShareCardToCanvas(
  canvas: HTMLCanvasElement,
  data: ShareCardData
): void {
  const width = 1200;
  const height = 675;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const accent = data.accentColor || '#10b981';

  // Background
  ctx.fillStyle = '#090a0c';
  ctx.fillRect(0, 0, width, height);

  // Ambient radial glow top-right
  const glow = ctx.createRadialGradient(width - 140, 100, 10, width - 140, 100, 460);
  glow.addColorStop(0, hexToRgba(accent, 0.22));
  glow.addColorStop(1, 'rgba(9, 10, 12, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Outer card frame
  drawRoundedRect(ctx, 36, 36, width - 72, height - 72, 28);
  ctx.fillStyle = '#111317';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Brand pill top-left
  drawRoundedRect(ctx, 76, 74, 34, 34, 8);
  ctx.fillStyle = accent;
  ctx.fill();
  drawRoundedRect(ctx, 81, 78, 24, 11, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fill();

  ctx.fillStyle = '#f4f4f6';
  ctx.font = '700 22px "Space Grotesk", Inter, system-ui, sans-serif';
  ctx.fillText('Gridify', 124, 99);

  // Date top-right
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());
  ctx.fillStyle = '#6b7280';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  const dateW = ctx.measureText(dateLabel).width;
  ctx.fillText(dateLabel, width - 76 - dateW, 97);

  // Title
  ctx.fillStyle = '#f4f4f6';
  ctx.font = '700 44px "Space Grotesk", Inter, system-ui, sans-serif';
  const displayTitle = data.title.length > 32 ? `${data.title.slice(0, 31)}…` : data.title;
  ctx.fillText(displayTitle, 76, 174);

  if (data.subtitle) {
    ctx.fillStyle = '#9ca3af';
    ctx.font = '500 18px Inter, system-ui, sans-serif';
    ctx.fillText(data.subtitle, 76, 206);
  }

  // Stats calculation
  const currentStreak = calculateStreak(data.logs);
  const bestStreak = calculateBestStreak(data.logs);
  const activeDays = Array.from(data.logs.values()).filter((v) => v > 0).length;

  const today = new Date();
  let last30Count = 0;
  for (let i = 0; i < 30; i++) {
    const key = formatDate(addDays(today, -i));
    if ((data.logs.get(key) ?? 0) > 0) last30Count++;
  }
  const rate30 = Math.round((last30Count / 30) * 100);

  const stats = [
    { label: 'CURRENT STREAK', value: `${currentStreak}d` },
    { label: 'BEST STREAK', value: `${bestStreak}d` },
    { label: 'ACTIVE DAYS', value: `${activeDays}` },
    { label: '30-DAY RATE', value: `${rate30}%` },
  ];

  const statY = 242;
  const statW = 246;
  const statH = 92;
  const statGap = 20;

  stats.forEach((st, idx) => {
    const x = 76 + idx * (statW + statGap);
    drawRoundedRect(ctx, x, statY, statW, statH, 16);
    ctx.fillStyle = '#181b20';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#6b7280';
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText(st.label, x + 20, statY + 32);

    ctx.fillStyle = idx === 0 ? accent : '#f4f4f6';
    ctx.font = '700 32px "Space Grotesk", Inter, system-ui, sans-serif';
    ctx.fillText(st.value, x + 20, statY + 72);
  });

  // 26-week contribution heatmap
  const weeks = 36;
  const cell = 22;
  const gap = 7;
  const gridW = weeks * (cell + gap) - gap;
  const gridX = Math.round((width - gridW) / 2);
  const gridY = 376;

  // Compute start Sunday for 36 weeks ending this week
  const todayDay = today.getDay();
  const thisSunday = addDays(today, -todayDay);
  const startSunday = addDays(thisSunday, -(weeks - 1) * 7);
  const todayStr = formatDate(today);

  const levelFills = [
    'rgba(255, 255, 255, 0.05)',
    hexToRgba(accent, 0.35),
    hexToRgba(accent, 0.58),
    hexToRgba(accent, 0.82),
    accent,
  ];

  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const date = addDays(startSunday, w * 7 + d);
      const key = formatDate(date);
      const isFuture = key > todayStr;
      const val = data.logs.get(key) ?? 0;
      const lvl = getLogLevel(val);

      const x = gridX + w * (cell + gap);
      const y = gridY + d * (cell + gap);
      drawRoundedRect(ctx, x, y, cell, cell, 5);
      ctx.fillStyle = isFuture ? 'rgba(255, 255, 255, 0.02)' : levelFills[lvl];
      ctx.fill();
    }
  }

  // Footer
  ctx.fillStyle = '#6b7280';
  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillText('LAST 36 WEEKS · BUILT WITH GRIDIFY', 76, height - 64);
}
