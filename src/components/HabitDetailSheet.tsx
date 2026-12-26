import { useState, useEffect, useCallback } from 'react';
import { X, Check, Share2, Timer, StickyNote } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ContributionGrid } from './ContributionGrid';
import { StatsCard } from './StatsCard';
import { DayOfWeekHeatmap } from './DayOfWeekHeatmap';
import { TrendSparkline } from './TrendSparkline';
import { StreakTimeline } from './StreakTimeline';
import { CompletionDistribution } from './CompletionDistribution';
import { YearComparison } from './YearComparison';
import { ColorPicker } from './ColorPicker';
import { IconPicker } from './IconPicker';
import { ShareCardModal } from './ShareCardModal';
import { FocusTimerModal } from './FocusTimerModal';
import { getHabitLogs, deleteHabit, updateHabit, getCategories, logCheckIn, removeCheckIn, updateCheckInNote } from '../db';
import { getGridStartDate } from '../utils/grid-math';
import { formatDate, addDays } from '../utils/date-utils';
import { useFeedback } from '../hooks/useFeedback';
import type { Habit, Category, TimeOfDay } from '../types';
import { bottomSheet, backdrop, springTransition } from '../utils/animations';
import { haptic } from '../utils/haptics';

interface HabitDetailSheetProps {
  habit: Habit | null;
  isOpen: boolean;
  onClose: () => void;
  onDelete: (id: string) => void;
  onArchive?: (id: string, archived: boolean) => void;
  onRefresh?: () => void;
}

export function HabitDetailSheet({ habit, isOpen, onClose, onDelete, onArchive, onRefresh }: HabitDetailSheetProps) {
  const { showToast } = useFeedback();
  const [logs, setLogs] = useState<Map<string, number>>(new Map());
  const [isLoading, setIsLoading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showTimer, setShowTimer] = useState(false);
  const [todayNote, setTodayNote] = useState('');
  const [editName, setEditName] = useState('');
  const [editCue, setEditCue] = useState('');
  const [editTimeOfDay, setEditTimeOfDay] = useState<TimeOfDay>('anytime');
  const [editCategory, setEditCategory] = useState('');
  const [editColor, setEditColor] = useState('');
  const [editValueType, setEditValueType] = useState<'boolean' | 'numeric'>('boolean');
  const [editUnit, setEditUnit] = useState('');
  const [editTargetFrequency, setEditTargetFrequency] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [editTargetValue, setEditTargetValue] = useState(1);
  const [editIcon, setEditIcon] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    if (!isOpen || !habit) return;
    let cancelled = false;
    setIsLoading(true);
    setConfirmDelete(false);
    setConfirmArchive(false);
    setEditing(false);

    async function load() {
      const start = getGridStartDate();
      const end = addDays(new Date(), 1);
      const raw = await getHabitLogs(habit!.id, formatDate(start), formatDate(end));
      if (cancelled) return;
      const map = new Map<string, number>();
      const todayStr = formatDate(new Date());
      let noteForToday = '';
      for (const log of raw) {
        map.set(log.date, log.value);
        if (log.date === todayStr && log.note) noteForToday = log.note;
      }
      setLogs(map);
      setTodayNote(noteForToday);
      setEditName(habit!.name);
      setEditCue(habit!.cue || '');
      setEditTimeOfDay(habit!.timeOfDay || 'anytime');
      setEditCategory(habit!.category || 'uncategorized');
      setEditColor(habit!.color || '#10b981');
      setEditValueType(habit!.valueType || 'boolean');
      setEditUnit(habit!.unit || '');
      setEditTargetFrequency(habit!.targetFrequency || 'daily');
      setEditTargetValue(habit!.targetValue ?? 1);
      setEditIcon(habit!.icon || '');
      setCategories(await getCategories());
      setIsLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, habit]);

  const handleCellToggle = useCallback(
    async (dateStr: string, currentValue: number) => {
      if (!habit) return;
      haptic.light();
      const nextVal = currentValue > 0 ? 0 : habit.valueType === 'numeric' ? Math.max(1, habit.targetValue ?? 1) : 1;
      setLogs((prev) => {
        const next = new Map(prev);
        if (nextVal > 0) next.set(dateStr, nextVal);
        else next.delete(dateStr);
        return next;
      });
      if (nextVal > 0) {
        await logCheckIn(habit.id, dateStr, nextVal);
        showToast(`Logged ${dateStr}`, {
          label: 'Undo',
          onClick: async () => {
            await removeCheckIn(habit.id, dateStr);
            setLogs((prev) => {
              const reverted = new Map(prev);
              reverted.delete(dateStr);
              return reverted;
            });
            onRefresh?.();
          },
        });
      } else {
        await removeCheckIn(habit.id, dateStr);
        showToast(`Cleared ${dateStr}`, {
          label: 'Undo',
          onClick: async () => {
            await logCheckIn(habit.id, dateStr, currentValue);
            setLogs((prev) => {
              const reverted = new Map(prev);
              reverted.set(dateStr, currentValue);
              return reverted;
            });
            onRefresh?.();
          },
        });
      }
      onRefresh?.();
    },
    [habit, onRefresh, showToast]
  );

  const handleDelete = useCallback(async () => {
    if (!habit) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    haptic.heavy();
    await deleteHabit(habit.id);
    onDelete(habit.id);
    onClose();
    onRefresh?.();
  }, [habit, confirmDelete, onDelete, onClose, onRefresh]);

  const handleArchive = useCallback(async () => {
    if (!habit) return;
    if (!confirmArchive) {
      setConfirmArchive(true);
      return;
    }
    haptic.heavy();
    const isCurrentlyArchived = habit.archived;
    setConfirmArchive(false);
    onArchive?.(habit.id, !isCurrentlyArchived);
    onClose();
    onRefresh?.();
  }, [habit, confirmArchive, onArchive, onClose, onRefresh]);

  const handleSaveEdit = useCallback(async () => {
    if (!habit || !editName.trim()) return;
    haptic.success();
    await updateHabit(habit.id, {
      name: editName.trim().slice(0, 100),
      cue: editCue.trim() || undefined,
      timeOfDay: editTimeOfDay,
      category: editCategory,
      color: editColor,
      icon: editIcon || undefined,
      valueType: editValueType,
      unit: editValueType === 'numeric' ? editUnit : '',
      targetFrequency: editTargetFrequency,
      targetValue: editValueType === 'numeric' || editTargetFrequency === 'weekly' ? editTargetValue : 1,
    });
    setEditing(false);
    showToast('Habit updated');
    onRefresh?.();
  }, [
    habit,
    editName,
    editCue,
    editTimeOfDay,
    editCategory,
    editColor,
    editIcon,
    editValueType,
    editUnit,
    editTargetFrequency,
    editTargetValue,
    onRefresh,
    showToast,
  ]);

  if (!isOpen || !habit) return null;

  const color = editColor || habit.color || '#10b981';
  const displayName = editName || habit.name;

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
            <motion.div
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              variants={backdrop}
              initial="hidden"
              animate="visible"
              exit="exit"
              onClick={onClose}
            />
            <motion.div
              className="relative w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl bg-surface-card border border-border overflow-hidden flex flex-col max-h-[88dvh] shadow-2xl"
              variants={bottomSheet}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={springTransition}
            >
              <div className="flex items-center justify-between p-5 pb-3.5 border-b border-border shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-text-primary truncate font-display">{displayName}</h2>
                    {(editCue || habit.cue) && (
                      <p className="text-xs text-text-muted truncate">{editCue || habit.cue}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      haptic.light();
                      setShowTimer(true);
                    }}
                    className="rounded-lg p-2 text-text-muted hover:text-primary hover:bg-surface-elevated transition-colors"
                    title="Start focus timer"
                    aria-label="Start focus timer"
                  >
                    <Timer className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      haptic.light();
                      setShowShare(true);
                    }}
                    className="rounded-lg p-2 text-text-muted hover:text-primary hover:bg-surface-elevated transition-colors"
                    title="Share progress card"
                    aria-label="Share progress card"
                  >
                    <Share2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="rounded-lg p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="overflow-y-auto flex-1 p-5 space-y-5">
                {isLoading ? (
                  <div className="flex items-center justify-center py-12 min-h-[400px]">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  </div>
                ) : (
                  <>
                    <div className="rounded-xl bg-surface-elevated p-4 border border-border">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="label-terminal">Activity Grid</span>
                        <span className="text-[10px] font-mono text-text-muted">Tap any day to backfill</span>
                      </div>
                      <ContributionGrid
                        logs={logs}
                        cellSize={10}
                        cellGap={2}
                        showLabels={false}
                        showLegend={false}
                        color={color}
                        onCellToggle={handleCellToggle}
                      />
                    </div>

                    {/* Daily Reflection Note */}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!habit) return;
                        haptic.success();
                        await updateCheckInNote(habit.id, formatDate(new Date()), todayNote);
                        showToast('Daily note saved');
                        onRefresh?.();
                      }}
                      className="rounded-xl bg-surface-elevated p-3.5 border border-border flex items-center gap-2.5"
                    >
                      <StickyNote className="h-4 w-4 text-primary shrink-0" />
                      <input
                        type="text"
                        value={todayNote}
                        onChange={(e) => setTodayNote(e.target.value)}
                        placeholder="Add a 1-line note for today..."
                        maxLength={140}
                        className="flex-1 bg-transparent text-xs text-text-primary placeholder-text-muted outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-primary/15 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary hover:text-white transition-colors"
                      >
                        Save
                      </button>
                    </form>

                    <div className="rounded-xl bg-surface-elevated p-4 border border-border">
                      <div className="mb-2 label-terminal">30-Day Trend</div>
                      <TrendSparkline logs={logs} color={color} />
                    </div>

                    <div className="rounded-xl bg-surface-elevated p-4 border border-border">
                      <StreakTimeline logs={logs} color={color} />
                    </div>

                    <div>
                      <div className="mb-2 label-terminal">Statistics</div>
                      <StatsCard logs={logs} createdAt={habit.createdAt} color={color} />
                    </div>

                    <div className="rounded-xl bg-surface-elevated p-4 border border-border">
                      <div className="mb-3 label-terminal">Day of Week</div>
                      <DayOfWeekHeatmap logs={logs} color={color} />
                    </div>

                    <div className="rounded-xl bg-surface-elevated p-4 border border-border">
                      <CompletionDistribution logs={logs} />
                    </div>

                    <div className="rounded-xl bg-surface-elevated p-4 border border-border">
                      <YearComparison logs={logs} />
                    </div>

                    {/* Edit Section */}
                    <div className="rounded-xl bg-surface-elevated p-4 border border-border space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="label-terminal">Habit Settings</div>
                        {!editing && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditName(habit.name);
                              setEditCue(habit.cue || '');
                              setEditTimeOfDay(habit.timeOfDay || 'anytime');
                              setEditCategory(habit.category || 'uncategorized');
                              setEditColor(habit.color || '#10b981');
                              setEditValueType(habit.valueType || 'boolean');
                              setEditUnit(habit.unit || '');
                              setEditTargetFrequency(habit.targetFrequency || 'daily');
                              setEditTargetValue(habit.targetValue ?? 1);
                              setEditIcon(habit.icon || '');
                              setEditing(true);
                            }}
                            className="text-xs text-primary font-semibold hover:opacity-80 transition-opacity"
                          >
                            Edit
                          </button>
                        )}
                      </div>
                      {editing ? (
                        <>
                          <div>
                            <label className="mb-1 block text-[10px] font-mono uppercase text-text-muted">Name</label>
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              maxLength={100}
                              className="w-full rounded-lg bg-surface-card border border-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] font-mono uppercase text-text-muted">Routine Cue</label>
                            <input
                              type="text"
                              value={editCue}
                              onChange={(e) => setEditCue(e.target.value)}
                              placeholder="e.g., After morning coffee"
                              maxLength={80}
                              className="w-full rounded-lg bg-surface-card border border-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] font-mono uppercase text-text-muted">Time of Day</label>
                            <div className="grid grid-cols-4 gap-1.5">
                              {(['morning', 'afternoon', 'evening', 'anytime'] as TimeOfDay[]).map((slot) => (
                                <button
                                  key={slot}
                                  type="button"
                                  onClick={() => setEditTimeOfDay(slot)}
                                  className={`rounded-lg py-1.5 text-xs font-medium capitalize border transition-colors ${
                                    editTimeOfDay === slot
                                      ? 'border-primary bg-primary/15 text-primary'
                                      : 'border-border bg-surface-card text-text-muted'
                                  }`}
                                >
                                  {slot}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] font-mono uppercase text-text-muted">Category</label>
                            <select
                              value={editCategory}
                              onChange={(e) => setEditCategory(e.target.value)}
                              className="w-full rounded-lg bg-surface-card border border-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary transition-colors"
                            >
                              <option value="uncategorized">Uncategorized</option>
                              {categories.map((cat) => (
                                <option key={cat.id} value={cat.name}>
                                  {cat.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] font-mono uppercase text-text-muted">Type</label>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setEditValueType('boolean')}
                                className={`flex-1 rounded-lg border px-2 py-1.5 text-sm transition-colors ${
                                  editValueType === 'boolean'
                                    ? 'border-primary bg-primary/15 text-primary'
                                    : 'border-border text-text-muted'
                                }`}
                              >
                                Yes / No
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditValueType('numeric')}
                                className={`flex-1 rounded-lg border px-2 py-1.5 text-sm transition-colors ${
                                  editValueType === 'numeric'
                                    ? 'border-primary bg-primary/15 text-primary'
                                    : 'border-border text-text-muted'
                                }`}
                              >
                                Numeric
                              </button>
                            </div>
                          </div>
                          {editValueType === 'numeric' && (
                            <>
                              <div>
                                <label className="mb-1 block text-[10px] font-mono uppercase text-text-muted">Unit</label>
                                <input
                                  type="text"
                                  value={editUnit}
                                  onChange={(e) => setEditUnit(e.target.value)}
                                  placeholder="e.g., minutes, reps, pages"
                                  className="w-full rounded-lg bg-surface-card border border-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary transition-colors"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[10px] font-mono uppercase text-text-muted">Target Frequency</label>
                                <select
                                  value={editTargetFrequency}
                                  onChange={(e) => setEditTargetFrequency(e.target.value as 'daily' | 'weekly' | 'monthly')}
                                  className="w-full rounded-lg bg-surface-card border border-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary transition-colors"
                                >
                                  <option value="daily">Daily</option>
                                  <option value="weekly">Weekly</option>
                                  <option value="monthly">Monthly</option>
                                </select>
                              </div>
                              <div>
                                <label className="mb-1 block text-[10px] font-mono uppercase text-text-muted">Target Value</label>
                                <input
                                  type="number"
                                  min={1}
                                  value={editTargetValue}
                                  onChange={(e) => setEditTargetValue(Math.max(1, Number(e.target.value) || 1))}
                                  className="w-full rounded-lg bg-surface-card border border-border px-3 py-2 text-sm font-mono text-text-primary outline-none focus:border-primary transition-colors"
                                />
                              </div>
                            </>
                          )}
                          <div>
                            <label className="mb-1 block text-[10px] font-mono uppercase text-text-muted">Color</label>
                            <ColorPicker value={editColor} onChange={setEditColor} />
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] font-mono uppercase text-text-muted">Icon</label>
                            <IconPicker value={editIcon} onChange={setEditIcon} />
                          </div>
                          <div className="flex gap-2 pt-1">
                            <button
                              type="button"
                              onClick={handleSaveEdit}
                              disabled={!editName.trim()}
                              className="inline-flex items-center gap-1 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark transition-colors disabled:opacity-40"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Save Changes
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditing(false)}
                              className="rounded-xl px-4 py-2 text-xs font-semibold text-text-muted hover:text-text-primary transition-colors"
                            >
                              Cancel
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="text-xs text-text-secondary space-y-1">
                          <div>
                            Category: <span className="font-medium text-text-primary">{habit.category || 'Uncategorized'}</span>
                          </div>
                          {habit.cue && (
                            <div>
                              Cue: <span className="font-medium text-text-primary">{habit.cue}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={handleArchive}
                        className={`rounded-xl py-3 text-xs font-semibold transition-all duration-200 active:scale-[0.98] ${
                          confirmArchive
                            ? habit?.archived
                              ? 'bg-primary text-white'
                              : 'bg-coral text-white'
                            : habit?.archived
                              ? 'bg-surface-elevated text-primary border border-primary/30 hover:bg-primary/10'
                              : 'bg-surface-elevated text-text-secondary border border-border hover:border-coral/50 hover:text-coral'
                        }`}
                      >
                        {confirmArchive
                          ? habit?.archived
                            ? 'Confirm Restore'
                            : 'Confirm Archive'
                          : habit?.archived
                            ? 'Restore Habit'
                            : 'Archive Habit'}
                      </button>

                      <button
                        type="button"
                        onClick={handleDelete}
                        className={`rounded-xl py-3 text-xs font-semibold transition-all duration-200 active:scale-[0.98] ${
                          confirmDelete
                            ? 'bg-error text-white'
                            : 'bg-surface-elevated text-coral border border-coral/30 hover:bg-coral/10'
                        }`}
                      >
                        {confirmDelete ? 'Confirm Delete' : 'Delete Habit'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ShareCardModal
        isOpen={showShare}
        onClose={() => setShowShare(false)}
        data={{
          title: displayName,
          subtitle: habit.cue || (habit.category && habit.category !== 'uncategorized' ? habit.category : undefined),
          accentColor: color,
          logs,
        }}
      />
      <FocusTimerModal
        habit={habit}
        isOpen={showTimer}
        onClose={() => setShowTimer(false)}
        onCompleted={() => onRefresh?.()}
      />
    </>
  );
}
