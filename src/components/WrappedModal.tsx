import { useState, useMemo } from 'react';
import { X, ChevronLeft, ChevronRight, Sparkles, Flame, Calendar, Share2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { Habit, HabitLog } from '../types';
import { formatDate, addDays } from '../utils/date-utils';
import { calculateBestStreak } from '../utils/streak';
import { ShareCardModal } from './ShareCardModal';
import { backdrop, bottomSheet, springTransition } from '../utils/animations';
import { haptic } from '../utils/haptics';

interface WrappedModalProps {
  isOpen: boolean;
  onClose: () => void;
  habits: Habit[];
  logs: HabitLog[];
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function WrappedModal({ isOpen, onClose, habits, logs }: WrappedModalProps) {
  const [slide, setSlide] = useState(0);
  const [showShare, setShowShare] = useState(false);

  const summary = useMemo(() => {
    const today = new Date();
    const todayStr = formatDate(today);
    const windowStartStr = formatDate(addDays(today, -89));
    const activeIds = new Set(habits.map((h) => h.id));
    const activeLogs = logs.filter(
      (l) => activeIds.has(l.habitId) && l.value > 0 && l.date >= windowStartStr && l.date <= todayStr
    );

    const globalMap = new Map<string, number>();
    const byWeekday = [0, 0, 0, 0, 0, 0, 0];
    const perHabit = new Map<string, Map<string, number>>();

    for (const log of activeLogs) {
      globalMap.set(log.date, (globalMap.get(log.date) ?? 0) + 1);
      const [y, m, d] = log.date.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      byWeekday[dt.getDay()]++;

      let hm = perHabit.get(log.habitId);
      if (!hm) {
        hm = new Map();
        perHabit.set(log.habitId, hm);
      }
      hm.set(log.date, log.value);
    }

    let topHabit: Habit | null = null;
    let topHabitCount = -1;
    let topHabitBestStreak = 0;

    for (const h of habits) {
      const hm = perHabit.get(h.id) ?? new Map();
      const count = hm.size;
      if (count > topHabitCount) {
        topHabitCount = count;
        topHabit = h;
        topHabitBestStreak = calculateBestStreak(hm);
      }
    }

    let bestDayIdx = 0;
    for (let i = 1; i < 7; i++) {
      if (byWeekday[i] > byWeekday[bestDayIdx]) bestDayIdx = i;
    }

    return {
      totalCheckIns: activeLogs.length,
      activeDays: globalMap.size,
      bestStreak: topHabitBestStreak,
      topHabit,
      topHabitCount: Math.max(0, topHabitCount),
      bestWeekday: WEEKDAYS[bestDayIdx],
      bestWeekdayCount: byWeekday[bestDayIdx],
      globalMap,
    };
  }, [habits, logs]);

  if (!isOpen) return null;

  const totalSlides = 3;
  const next = () => {
    haptic.light();
    setSlide((s) => Math.min(totalSlides - 1, s + 1));
  };
  const prev = () => {
    haptic.light();
    setSlide((s) => Math.max(0, s - 1));
  };

  return (
    <>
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
            className="relative w-full sm:max-w-md sm:rounded-3xl rounded-t-3xl bg-surface-card border border-border p-6 pb-7 shadow-2xl overflow-hidden"
            variants={bottomSheet}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={springTransition}
          >
            <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-primary/15 blur-3xl" />

            {/* Story Progress Bars */}
            <div className="relative z-10 flex items-center gap-1.5 mb-5">
              {Array.from({ length: totalSlides }, (_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSlide(idx)}
                  aria-label={`Slide ${idx + 1}`}
                  className="h-1 flex-1 rounded-full bg-surface-elevated overflow-hidden"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      idx <= slide ? 'w-full bg-primary' : 'w-0'
                    }`}
                  />
                </button>
              ))}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close recap"
                className="ml-2 rounded-lg p-1 text-text-muted hover:text-text-primary transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Slide Content */}
            <div className="relative z-10 min-h-[250px] flex flex-col justify-center">
              <AnimatePresence mode="wait">
                {slide === 0 && (
                  <motion.div
                    key="s0"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4 text-center py-4"
                  >
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                      <Sparkles className="h-6 w-6" />
                    </div>
                    <div className="label-terminal">90-Day Consistency Recap</div>
                    <div className="text-5xl font-extrabold font-display data-terminal text-primary">
                      {summary.totalCheckIns}
                    </div>
                    <p className="text-sm text-text-secondary max-w-xs mx-auto">
                      check-ins logged across <span className="font-semibold text-text-primary">{summary.activeDays} active days</span> in the last 90 days.
                    </p>
                  </motion.div>
                )}

                {slide === 1 && (
                  <motion.div
                    key="s1"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4 text-center py-4"
                  >
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-orange/15 text-accent-orange">
                      <Flame className="h-6 w-6" />
                    </div>
                    <div className="label-terminal">Signature Habit</div>
                    <div className="text-2xl font-bold font-display text-text-primary">
                      {summary.topHabit?.name ?? 'Your Habits'}
                    </div>
                    <p className="text-sm text-text-secondary max-w-xs mx-auto">
                      Your most reliable ritual with <span className="font-semibold text-primary">{summary.topHabitCount} days</span> logged and a peak streak of <span className="font-semibold text-text-primary">{summary.bestStreak} days</span>.
                    </p>
                  </motion.div>
                )}

                {slide === 2 && (
                  <motion.div
                    key="s2"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4 text-center py-4"
                  >
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                      <Calendar className="h-6 w-6" />
                    </div>
                    <div className="label-terminal">Peak Momentum Day</div>
                    <div className="text-3xl font-extrabold font-display text-text-primary">
                      {summary.bestWeekday}s
                    </div>
                    <p className="text-sm text-text-secondary max-w-xs mx-auto">
                      You show up strongest on <span className="font-semibold text-text-primary">{summary.bestWeekday}s</span> ({summary.bestWeekdayCount} total check-ins). Share your grid to lock in your momentum.
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => setShowShare(true)}
                        className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark shadow-emerald-glow transition-all"
                      >
                        <Share2 className="h-4 w-4" />
                        <span>Export Share Card (PNG)</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Slide Controls */}
            <div className="relative z-10 mt-6 flex items-center justify-between pt-4 border-t border-border">
              <button
                type="button"
                onClick={prev}
                disabled={slide === 0}
                className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium text-text-secondary hover:text-text-primary disabled:opacity-30 transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
                Back
              </button>
              <span className="text-[11px] font-mono text-text-muted">
                {slide + 1} / {totalSlides}
              </span>
              {slide < totalSlides - 1 ? (
                <button
                  type="button"
                  onClick={next}
                  className="inline-flex items-center gap-1 rounded-xl bg-surface-elevated border border-border px-3.5 py-2 text-xs font-semibold text-text-primary hover:border-primary/50 transition-colors"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-surface-elevated border border-border px-3.5 py-2 text-xs font-semibold text-text-primary hover:border-primary/50 transition-colors"
                >
                  Done
                </button>
              )}
            </div>
          </motion.div>
        </div>
      </AnimatePresence>

      <ShareCardModal
        isOpen={showShare}
        onClose={() => setShowShare(false)}
        data={{
          title: '90-Day Consistency Recap',
          subtitle: `${summary.totalCheckIns} check-ins · Peak on ${summary.bestWeekday}s`,
          accentColor: '#10b981',
          logs: summary.globalMap,
        }}
      />
    </>
  );
}
