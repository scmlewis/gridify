import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Check,
  Plus,
  Calendar,
  Grid3x3,
  BarChart3,
  Trophy,
  Settings,
  Sun,
  Sparkles,
  Download,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getHabits, getLogsForDate, logCheckIn, removeCheckIn, type Habit } from '../db';
import { formatDate } from '../utils/date-utils';
import { processCheckIn } from '../utils/gamification';
import { useFeedback } from '../hooks/useFeedback';
import { useTheme } from '../hooks/useTheme';
import { haptic } from '../utils/haptics';
import { backdrop } from '../utils/animations';
import { HabitIcon } from './icons';

export type AppTab = 'today' | 'grids' | 'analytics' | 'achievements' | 'settings';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (tab: AppTab) => void;
  onNewHabit: () => void;
  onRefresh: () => void;
}

interface CommandItem {
  id: string;
  group: 'Habits' | 'Navigation' | 'Actions';
  label: string;
  subtitle?: string;
  icon?: React.ReactNode;
  shortcut?: string;
  active?: boolean;
  onSelect: () => void | Promise<void>;
}

export function CommandPalette({
  isOpen,
  onClose,
  onNavigate,
  onNewHabit,
  onRefresh,
}: CommandPaletteProps) {
  const { showToast, showAchievement, triggerConfetti } = useFeedback();
  const { theme, setTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [habits, setHabits] = useState<Habit[]>([]);
  const [todayDone, setTodayDone] = useState<Set<string>>(new Set());
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const todayStr = formatDate(new Date());

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setSelectedIndex(0);
    setTimeout(() => inputRef.current?.focus(), 30);

    Promise.all([getHabits(), getLogsForDate(todayStr)]).then(([hList, logs]) => {
      setHabits(hList);
      const valByHabit = new Map<string, number>();
      for (const l of logs) valByHabit.set(l.habitId, l.value);
      const done = new Set<string>();
      for (const h of hList) {
        const val = valByHabit.get(h.id) ?? 0;
        const target = h.valueType === 'numeric' ? Math.max(1, h.targetValue ?? 1) : 1;
        if (val >= target) done.add(h.id);
      }
      setTodayDone(done);
    });
  }, [isOpen, todayStr]);

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [];

    for (const h of habits) {
      const done = todayDone.has(h.id);
      list.push({
        id: `habit-${h.id}`,
        group: 'Habits',
        label: done ? `Uncheck "${h.name}"` : `Check in "${h.name}"`,
        subtitle: h.cue || (done ? 'Completed today' : 'Mark complete for today'),
        active: done,
        icon: h.icon ? (
          <HabitIcon name={h.icon} size={15} />
        ) : (
          <Check className="h-4 w-4" />
        ),
        onSelect: async () => {
          haptic.light();
          if (done) {
            await removeCheckIn(h.id, todayStr);
            showToast(`Unchecked ${h.name}`);
          } else {
            await logCheckIn(h.id, todayStr, h.valueType === 'numeric' ? Math.max(1, h.targetValue ?? 1) : 1);
            const res = await processCheckIn(h.id, todayStr);
            if (res.newAchievements.length > 0) showAchievement(res.newAchievements[0]);
            if (res.leveledUp) triggerConfetti();
            showToast(`${h.name} done (+${res.xpEarned} XP)`);
          }
          onRefresh();
          onClose();
        },
      });
    }

    list.push(
      {
        id: 'action-new',
        group: 'Actions',
        label: 'Create New Habit',
        subtitle: 'Open habit builder or pick a template',
        icon: <Plus className="h-4 w-4" />,
        shortcut: 'N',
        onSelect: () => {
          onClose();
          onNewHabit();
        },
      },
      {
        id: 'action-theme',
        group: 'Actions',
        label: 'Switch Theme',
        subtitle: `Current: ${theme}`,
        icon: <Sun className="h-4 w-4" />,
        onSelect: () => {
          const order = ['dark', 'light', 'oled'] as const;
          const next = order[(order.indexOf(theme) + 1) % order.length];
          setTheme(next);
          showToast(`Theme switched to ${next}`);
          onClose();
        },
      },
      {
        id: 'action-backup',
        group: 'Actions',
        label: 'Export Full Backup (JSON)',
        subtitle: 'Download all habits, logs, and profile',
        icon: <Download className="h-4 w-4" />,
        onSelect: async () => {
          const { exportBackup } = await import('../utils/backup');
          await exportBackup();
          showToast('Backup downloaded');
          onClose();
        },
      },
      {
        id: 'action-sample',
        group: 'Actions',
        label: 'Load 120-Day Sample Workspace',
        subtitle: 'Populate realistic demo habits & history',
        icon: <Sparkles className="h-4 w-4" />,
        onSelect: async () => {
          const { seedSampleData } = await import('../utils/sample-data');
          await seedSampleData();
          onRefresh();
          showToast('Sample workspace loaded');
          onClose();
        },
      }
    );

    const navs: { id: AppTab; label: string; icon: React.ReactNode; key: string }[] = [
      { id: 'today', label: 'Go to Today', icon: <Calendar className="h-4 w-4" />, key: '1' },
      { id: 'grids', label: 'Go to Grids', icon: <Grid3x3 className="h-4 w-4" />, key: '2' },
      { id: 'analytics', label: 'Go to Analytics', icon: <BarChart3 className="h-4 w-4" />, key: '3' },
      { id: 'achievements', label: 'Go to Awards', icon: <Trophy className="h-4 w-4" />, key: '4' },
      { id: 'settings', label: 'Go to Settings', icon: <Settings className="h-4 w-4" />, key: '5' },
    ];
    for (const n of navs) {
      list.push({
        id: `nav-${n.id}`,
        group: 'Navigation',
        label: n.label,
        icon: n.icon,
        shortcut: n.key,
        onSelect: () => {
          onNavigate(n.id);
          onClose();
        },
      });
    }

    return list;
  }, [habits, todayDone, todayStr, theme, setTheme, onClose, onNavigate, onNewHabit, onRefresh, showToast, showAchievement, triggerConfetti]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.subtitle ?? '').toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        void filtered[selectedIndex].onSelect();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, filtered, selectedIndex, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[70] flex items-start justify-center pt-[12vh] px-4">
          <motion.div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            variants={backdrop}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-surface-card shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-border px-4 py-3">
              <Search className="h-4 w-4 text-text-muted shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type a command or check in a habit..."
                className="flex-1 bg-transparent text-sm text-text-primary placeholder-text-muted outline-none focus-visible:outline-none"
              />
              <kbd className="rounded bg-surface-elevated border border-border px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
                ESC
              </kbd>
            </div>

            <div className="max-h-[55vh] overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <div className="py-10 text-center text-xs text-text-muted">
                  No matching commands or habits.
                </div>
              ) : (
                filtered.map((item, idx) => {
                  const isSelected = idx === selectedIndex;
                  const showGroup = idx === 0 || filtered[idx - 1].group !== item.group;
                  return (
                    <div key={item.id}>
                      {showGroup && (
                        <div className="px-2.5 pt-2.5 pb-1 text-[10px] font-mono font-semibold uppercase tracking-widest text-text-muted">
                          {item.group}
                        </div>
                      )}
                      <button
                        type="button"
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={() => void item.onSelect()}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                          isSelected
                            ? 'bg-primary/12 text-text-primary'
                            : 'text-text-secondary hover:bg-surface-elevated'
                        }`}
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                            item.active
                              ? 'bg-primary text-white'
                              : isSelected
                                ? 'bg-primary/20 text-primary'
                                : 'bg-surface-elevated text-text-muted'
                          }`}
                        >
                          {item.icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-text-primary">
                            {item.label}
                          </div>
                          {item.subtitle && (
                            <div className="truncate text-[11px] text-text-muted">
                              {item.subtitle}
                            </div>
                          )}
                        </div>
                        {item.shortcut && (
                          <kbd className="rounded bg-surface-elevated border border-border px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
                            {item.shortcut}
                          </kbd>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
