import { useMemo, useState } from 'react';
import { Sparkles, CheckCircle2 } from 'lucide-react';
import { AnimatedRing } from './AnimatedRing';
import { ParticleBurst } from './ParticleBurst';
import { getLevelProgress } from '../utils/gamification';

interface ProgressHeroCardProps {
  habitsDoneToday: number;
  totalHabits: number;
  level: number;
  xp?: number;
  dateLabel?: string;
  isToday?: boolean;
}

export function ProgressHeroCard({
  habitsDoneToday,
  totalHabits,
  level,
  xp = 0,
  dateLabel,
  isToday = true,
}: ProgressHeroCardProps) {
  const [burstTrigger, setBurstTrigger] = useState(0);

  const ratio = useMemo(() => {
    if (totalHabits === 0) return 0;
    return Math.min(1, habitsDoneToday / totalHabits);
  }, [habitsDoneToday, totalHabits]);

  const pct = Math.round(ratio * 100);
  const levelInfo = useMemo(() => getLevelProgress(xp), [xp]);

  const message =
    pct === 0
      ? isToday
        ? 'Ready for today'
        : 'No check-ins logged'
      : pct === 100
        ? isToday
          ? 'All habits complete'
          : 'Perfect day logged'
        : pct >= 75
          ? 'Almost finished'
          : pct >= 50
            ? 'Halfway there'
            : 'Building momentum';

  return (
    <div className="relative overflow-hidden card-terminal p-6">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-transparent" />
      <div className="pointer-events-none absolute -right-14 -top-14 h-40 w-40 rounded-full bg-primary/10 blur-3xl" />

      <div className="relative z-10 flex items-center justify-between gap-5">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex items-center gap-2">
            <span className="label-terminal">{dateLabel ?? 'Today'}</span>
            {pct === 100 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-mono font-semibold text-primary">
                <CheckCircle2 className="h-3 w-3" />
                100%
              </span>
            )}
          </div>

          <div>
            <p className="text-base font-bold text-text-primary font-display tracking-tight">
              {message}
            </p>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-3xl font-extrabold text-primary font-display data-terminal">
                {habitsDoneToday}
              </span>
              <span className="text-sm font-mono text-text-muted">/ {totalHabits}</span>
              <span className="ml-1 text-xs text-text-secondary">
                {totalHabits === 1 ? 'habit' : 'habits'}
              </span>
            </div>
          </div>

          {/* Level & XP Bar */}
          <div className="pt-1 space-y-1.5 max-w-[200px]">
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="inline-flex items-center gap-1 font-semibold text-accent-gold">
                <Sparkles className="h-3 w-3" />
                LVL {Math.max(level, levelInfo.level)}
              </span>
              <span className="text-text-muted">
                {levelInfo.currentLevelXP}/{levelInfo.nextLevelXP} XP
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-primary-light transition-all duration-500 ease-out"
                style={{ width: `${Math.round(levelInfo.progress * 100)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="relative flex h-[120px] w-[120px] shrink-0 items-center justify-center">
          <AnimatedRing
            progress={ratio}
            size={120}
            strokeWidth={9}
            color="#10b981"
            bgColor="var(--color-surface-elevated)"
            onComplete={() => setBurstTrigger((t) => t + 1)}
          />
          {burstTrigger > 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <ParticleBurst trigger={burstTrigger > 0} particleCount={14} color="#10b981" />
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-extrabold text-text-primary font-display data-terminal">
              {pct}%
            </span>
            <span className="text-[9px] font-mono uppercase tracking-wider text-text-muted">
              done
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
