import { useState, useEffect, useCallback, useMemo } from 'react';
import { X, Play, Pause, RotateCcw, Check, Timer } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { logCheckIn, type Habit } from '../db';
import { formatDate } from '../utils/date-utils';
import { processCheckIn } from '../utils/gamification';
import { useFeedback } from '../hooks/useFeedback';
import { haptic } from '../utils/haptics';
import { sound } from '../utils/sound';
import { backdrop, bottomSheet, springTransition } from '../utils/animations';
import { HabitIcon } from './icons';

interface FocusTimerModalProps {
  habit: Habit | null;
  isOpen: boolean;
  onClose: () => void;
  onCompleted?: () => void;
  date?: string;
}

const PRESET_MINUTES = [5, 10, 25, 45];

function inferDefaultMinutes(habit: Habit | null): number {
  if (!habit) return 25;
  const unit = (habit.unit ?? '').toLowerCase();
  if (habit.valueType === 'numeric' && (unit.includes('min') || unit === 'm')) {
    return Math.max(1, Math.min(180, habit.targetValue ?? 15));
  }
  const match = habit.name.match(/(\d+)\s*(m|min|mins|minutes)\b/i);
  if (match) {
    return Math.max(1, Math.min(180, Number(match[1])));
  }
  return 25;
}

export function FocusTimerModal({ habit, isOpen, onClose, onCompleted, date }: FocusTimerModalProps) {
  const { showToast, showAchievement, triggerConfetti } = useFeedback();
  const defaultMin = useMemo(() => inferDefaultMinutes(habit), [habit]);
  const [totalSeconds, setTotalSeconds] = useState(defaultMin * 60);
  const [remainingSeconds, setRemainingSeconds] = useState(defaultMin * 60);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const secs = defaultMin * 60;
    setTotalSeconds(secs);
    setRemainingSeconds(secs);
    setRunning(false);
    setFinished(false);
  }, [isOpen, defaultMin]);

  const completeAndLog = useCallback(async () => {
    if (!habit) return;
    setRunning(false);
    setFinished(true);
    haptic.success();
    sound.timerDone();
    triggerConfetti();

    const targetDate = date ?? formatDate(new Date());
    const elapsedMin = Math.max(1, Math.round((totalSeconds - remainingSeconds) / 60) || Math.round(totalSeconds / 60));
    const isMinuteNumeric =
      habit.valueType === 'numeric' && (habit.unit ?? '').toLowerCase().includes('min');
    const logVal = isMinuteNumeric ? elapsedMin : habit.valueType === 'numeric' ? Math.max(1, habit.targetValue ?? 1) : 1;

    await logCheckIn(habit.id, targetDate, logVal);
    try {
      const res = await processCheckIn(habit.id, targetDate);
      if (res.newAchievements.length > 0) showAchievement(res.newAchievements[0]);
      showToast(`Focus session complete — ${habit.name} logged (+${res.xpEarned} XP)`);
    } catch {
      showToast(`Focus session complete — ${habit.name} logged`);
    }
    onCompleted?.();
  }, [habit, date, totalSeconds, remainingSeconds, onCompleted, showToast, showAchievement, triggerConfetti]);

  useEffect(() => {
    if (!running || !isOpen) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          void completeAndLog();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, isOpen, completeAndLog]);

  if (!isOpen || !habit) return null;

  const color = habit.color || '#10b981';
  const progress = totalSeconds > 0 ? 1 - remainingSeconds / totalSeconds : 0;
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const timeText = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const radius = 92;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const selectPreset = (m: number) => {
    haptic.light();
    setRunning(false);
    setFinished(false);
    setTotalSeconds(m * 60);
    setRemainingSeconds(m * 60);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center p-0 sm:p-4">
        <motion.div
          className="fixed inset-0 bg-black/75 backdrop-blur-md"
          variants={backdrop}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onClose}
        />
        <motion.div
          className="relative w-full sm:max-w-md sm:rounded-3xl rounded-t-3xl bg-surface-card border border-border p-6 pb-8 shadow-2xl overflow-hidden"
          variants={bottomSheet}
          initial="hidden"
          animate="visible"
          exit="exit"
          transition={springTransition}
        >
          <div
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-56 w-56 rounded-full blur-3xl opacity-20"
            style={{ backgroundColor: color }}
          />

          {/* Header */}
          <div className="relative z-10 flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: `${color}22`, color }}
              >
                {habit.icon ? <HabitIcon name={habit.icon} size={18} /> : <Timer className="h-4 w-4" />}
              </span>
              <div className="min-w-0">
                <div className="label-terminal">Focus Session</div>
                <h3 className="text-base font-bold text-text-primary font-display truncate">
                  {habit.name}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close timer"
              className="rounded-lg p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Radial Timer */}
          <div className="relative z-10 my-4 flex flex-col items-center">
            <div className="relative flex h-[220px] w-[220px] items-center justify-center">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 220 220">
                <circle
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="none"
                  stroke="var(--color-surface-elevated)"
                  strokeWidth="10"
                />
                <circle
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="none"
                  stroke={color}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-all duration-500 ease-linear"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-5xl font-bold font-mono tabular-nums tracking-tight text-text-primary">
                  {timeText}
                </span>
                <span className="mt-1.5 text-xs font-mono uppercase tracking-widest text-text-muted">
                  {finished ? 'Completed' : running ? 'In Focus' : 'Ready'}
                </span>
              </div>
            </div>

            {/* Duration Presets */}
            <div className="mt-5 flex items-center gap-2">
              {PRESET_MINUTES.map((m) => {
                const active = totalSeconds === m * 60;
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={running}
                    onClick={() => selectPreset(m)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-mono font-semibold border transition-all disabled:opacity-40 ${
                      active
                        ? 'border-primary bg-primary/15 text-primary'
                        : 'border-border bg-surface-elevated text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {m}m
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controls */}
          <div className="relative z-10 mt-6 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                haptic.light();
                setRunning(false);
                setFinished(false);
                setRemainingSeconds(totalSeconds);
              }}
              aria-label="Reset timer"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-elevated text-text-secondary hover:text-text-primary transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                haptic.light();
                if (finished) {
                  onClose();
                } else {
                  setRunning((r) => !r);
                }
              }}
              className="flex-1 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-white hover:bg-primary-dark active:scale-[0.98] transition-all shadow-emerald-glow"
            >
              {finished ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Done</span>
                </>
              ) : running ? (
                <>
                  <Pause className="h-4 w-4" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  <span>{remainingSeconds < totalSeconds ? 'Resume' : 'Start Focus'}</span>
                </>
              )}
            </button>

            {!finished && (
              <button
                type="button"
                onClick={() => void completeAndLog()}
                className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-3.5 text-xs font-semibold text-primary hover:bg-primary/20 transition-colors"
                title="Finish early and log check-in"
              >
                <Check className="h-4 w-4" />
                <span>Log</span>
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
