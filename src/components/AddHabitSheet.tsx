import { useState, useEffect, type FormEvent } from 'react';
import { X, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getCategories } from '../db';
import { ColorPicker } from './ColorPicker';
import { IconPicker } from './IconPicker';
import { HabitIcon } from './icons';
import { HABIT_TEMPLATES, type HabitTemplate } from '../utils/templates';
import type { Category, TimeOfDay } from '../types';
import { bottomSheet, backdrop, springTransition } from '../utils/animations';
import { haptic } from '../utils/haptics';

const MAX_NAME_LENGTH = 100;

interface AddHabitSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (options: {
    name: string;
    category: string;
    valueType: 'boolean' | 'numeric';
    unit: string;
    targetFrequency: 'daily' | 'weekly' | 'monthly';
    targetValue: number;
    color: string;
    icon: string;
    cue?: string;
    timeOfDay?: TimeOfDay;
  }) => void;
  onShowCategories?: () => void;
}

export function AddHabitSheet({ isOpen, onClose, onAdd, onShowCategories }: AddHabitSheetProps) {
  const [name, setName] = useState('');
  const [cue, setCue] = useState('');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('anytime');
  const [category, setCategory] = useState('uncategorized');
  const [valueType, setValueType] = useState<'boolean' | 'numeric'>('boolean');
  const [unit, setUnit] = useState('');
  const [targetFrequency, setTargetFrequency] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [targetValue, setTargetValue] = useState(1);
  const [color, setColor] = useState('#10b981');
  const [icon, setIcon] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    if (isOpen) {
      getCategories().then(setCategories);
      setName('');
      setCue('');
      setTimeOfDay('anytime');
      setCategory('uncategorized');
      setValueType('boolean');
      setUnit('');
      setTargetFrequency('daily');
      setTargetValue(1);
      setColor('#10b981');
      setIcon('');
    }
  }, [isOpen]);

  const applyTemplate = (tpl: HabitTemplate) => {
    haptic.light();
    setName(tpl.name);
    setCue(tpl.cue ?? '');
    setTimeOfDay(tpl.timeOfDay ?? 'anytime');
    setValueType(tpl.valueType ?? 'boolean');
    setUnit(tpl.unit ?? '');
    setTargetFrequency(tpl.targetFrequency ?? 'daily');
    setTargetValue(tpl.targetValue ?? 1);
    setColor(tpl.color ?? '#10b981');
    setIcon(tpl.icon ?? '');
    if (tpl.category && categories.some((c) => c.name === tpl.category)) {
      setCategory(tpl.category);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    haptic.success();
    onAdd({
      name: trimmed.slice(0, MAX_NAME_LENGTH),
      category,
      valueType,
      unit: valueType === 'numeric' ? unit.trim() : '',
      targetFrequency,
      targetValue: valueType === 'numeric' ? Math.max(1, targetValue) : targetFrequency === 'weekly' ? Math.max(1, targetValue) : 1,
      color,
      icon,
      cue: cue.trim() || undefined,
      timeOfDay,
    });
    onClose();
  };

  return (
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
            className="relative w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl bg-surface-card border border-border p-6 pb-8 overflow-hidden max-h-[90dvh] overflow-y-auto shadow-2xl"
            variants={bottomSheet}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={springTransition}
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-text-primary font-display">New Habit</h2>
                <p className="text-xs text-text-muted">Pick a template or design your own</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="rounded-full p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick Templates Strip */}
            <div className="mb-5">
              <div className="mb-2 flex items-center gap-1.5 text-[10px] font-mono font-semibold uppercase tracking-widest text-text-muted">
                <Sparkles className="h-3 w-3 text-primary" />
                Quick Templates
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1.5 -mx-1 px-1">
                {HABIT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-elevated/70 px-3 py-1.5 text-xs font-medium text-text-primary hover:border-primary/50 hover:bg-surface-elevated transition-all active:scale-95"
                  >
                    {tpl.icon && (
                      <span style={{ color: tpl.color }}>
                        <HabitIcon name={tpl.icon} size={13} />
                      </span>
                    )}
                    <span>{tpl.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
                  Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Deep Work 90m, Read 20 pages, Meditate"
                  maxLength={MAX_NAME_LENGTH}
                  className="w-full rounded-xl bg-surface-elevated px-3.5 py-2.5 text-sm text-text-primary placeholder-text-muted outline-none border border-border focus:border-primary transition-colors"
                  autoFocus
                />
                {name.length > MAX_NAME_LENGTH - 20 && (
                  <p className="mt-1 text-[10px] font-mono text-text-muted text-right">
                    {name.length}/{MAX_NAME_LENGTH}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
                  Routine Cue <span className="font-normal text-text-muted">(optional)</span>
                </label>
                <input
                  type="text"
                  value={cue}
                  onChange={(e) => setCue(e.target.value)}
                  placeholder="e.g., After morning coffee, Before sleep"
                  maxLength={80}
                  className="w-full rounded-xl bg-surface-elevated px-3.5 py-2.5 text-sm text-text-primary placeholder-text-muted outline-none border border-border focus:border-primary transition-colors"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
                  Time of Day
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['morning', 'afternoon', 'evening', 'anytime'] as TimeOfDay[]).map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setTimeOfDay(slot)}
                      className={`rounded-xl py-2 text-xs font-medium capitalize border transition-all ${
                        timeOfDay === slot
                          ? 'border-primary bg-primary/15 text-primary'
                          : 'border-border bg-surface-elevated text-text-secondary hover:border-primary/40'
                      }`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
                  Icon
                </label>
                <IconPicker value={icon} onChange={setIcon} />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-text-secondary">Category</label>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onShowCategories?.();
                    }}
                    className="text-xs font-medium text-primary hover:opacity-80 transition-opacity"
                  >
                    + Manage categories
                  </button>
                </div>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl bg-surface-elevated px-3.5 py-2.5 text-sm text-text-primary outline-none border border-border focus:border-primary transition-colors"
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
                <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
                  Tracking Type
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setValueType('boolean');
                      setTargetValue(targetFrequency === 'weekly' ? 4 : 1);
                    }}
                    className={`rounded-xl px-4 py-2.5 text-sm font-medium border transition-all min-h-[44px] ${
                      valueType === 'boolean'
                        ? 'border-primary bg-primary/15 text-primary'
                        : 'border-border bg-surface-elevated text-text-secondary hover:border-primary/40'
                    }`}
                  >
                    Yes / No
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setValueType('numeric');
                      if (targetValue <= 1) setTargetValue(10);
                    }}
                    className={`rounded-xl px-4 py-2.5 text-sm font-medium border transition-all min-h-[44px] ${
                      valueType === 'numeric'
                        ? 'border-primary bg-primary/15 text-primary'
                        : 'border-border bg-surface-elevated text-text-secondary hover:border-primary/40'
                    }`}
                  >
                    Numeric
                  </button>
                </div>
              </div>

              {valueType === 'boolean' ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
                    Cadence
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setTargetFrequency('daily');
                        setTargetValue(1);
                      }}
                      className={`rounded-xl px-3 py-2 text-xs font-medium border transition-all ${
                        targetFrequency === 'daily'
                          ? 'border-primary bg-primary/15 text-primary'
                          : 'border-border bg-surface-elevated text-text-secondary'
                      }`}
                    >
                      Every day (7/wk)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTargetFrequency('weekly');
                        setTargetValue(4);
                      }}
                      className={`rounded-xl px-3 py-2 text-xs font-medium border transition-all ${
                        targetFrequency === 'weekly'
                          ? 'border-primary bg-primary/15 text-primary'
                          : 'border-border bg-surface-elevated text-text-secondary'
                      }`}
                    >
                      Flexible days/week
                    </button>
                  </div>
                  {targetFrequency === 'weekly' && (
                    <div className="mt-3">
                      <div className="flex justify-between text-xs text-text-secondary mb-1">
                        <span>Weekly Goal</span>
                        <span className="font-mono font-semibold text-primary">
                          {targetValue} {targetValue === 1 ? 'day' : 'days'} / week
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={6}
                        value={Math.min(6, targetValue)}
                        onChange={(e) => setTargetValue(Number(e.target.value))}
                        className="w-full accent-primary"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
                      Daily Target
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={targetValue}
                      onChange={(e) => setTargetValue(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full rounded-xl bg-surface-elevated px-3.5 py-2.5 text-sm font-mono text-text-primary outline-none border border-border focus:border-primary transition-colors"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
                      Unit
                    </label>
                    <input
                      type="text"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      placeholder="min, pages, glasses"
                      className="w-full rounded-xl bg-surface-elevated px-3.5 py-2.5 text-sm text-text-primary placeholder-text-muted outline-none border border-border focus:border-primary transition-colors"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
                  Accent Color
                </label>
                <ColorPicker value={color} onChange={setColor} />
              </div>

              <button
                type="submit"
                disabled={!name.trim()}
                className="w-full rounded-xl bg-primary py-3.5 text-sm font-semibold text-white hover:bg-primary-dark active:scale-[0.98] transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed shadow-emerald-glow min-h-[48px]"
              >
                Create Habit
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
