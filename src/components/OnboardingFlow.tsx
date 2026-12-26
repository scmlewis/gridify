import { useState } from 'react';
import { Grid3x3, Sparkles, Check, ArrowRight, ArrowLeft } from 'lucide-react';
import { completeOnboarding, createHabit, type Category } from '../db';
import { HabitIcon } from './icons';
import { HABIT_TEMPLATES } from '../utils/templates';
import { haptic } from '../utils/haptics';

const DEFAULT_CATEGORIES: Category[] = [
  { id: 'productivity', name: 'Productivity', color: '#10b981', icon: 'Zap' },
  { id: 'fitness', name: 'Fitness', color: '#ef6c4a', icon: 'Dumbbell' },
  { id: 'learning', name: 'Learning', color: '#3b82f6', icon: 'BookOpen' },
  { id: 'mindfulness', name: 'Mindfulness', color: '#a855f7', icon: 'Brain' },
  { id: 'health', name: 'Health', color: '#38bdf8', icon: 'Stethoscope' },
];

interface OnboardingFlowProps {
  onComplete: () => void;
}

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const [step, setStep] = useState(0);
  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(
    new Set(['Productivity', 'Fitness', 'Health'])
  );
  const [customCategory, setCustomCategory] = useState('');
  const [selectedTemplateIds, setSelectedTemplateIds] = useState<Set<string>>(
    new Set(['deep-work', 'workout'])
  );
  const [customHabitName, setCustomHabitName] = useState('');
  const [customHabitCategory, setCustomHabitCategory] = useState('');
  const [customHabitType, setCustomHabitType] = useState<'boolean' | 'numeric'>('boolean');
  const [seeding, setSeeding] = useState(false);

  const allCategories = [...DEFAULT_CATEGORIES];
  for (const name of selectedCategories) {
    if (!DEFAULT_CATEGORIES.find((c) => c.name === name)) {
      allCategories.push({ id: name.toLowerCase(), name, color: '#10b981' });
    }
  }

  function toggleCategory(name: string) {
    haptic.light();
    const next = new Set(selectedCategories);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setSelectedCategories(next);
  }

  function toggleTemplate(id: string) {
    haptic.light();
    const next = new Set(selectedTemplateIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedTemplateIds(next);
  }

  function addCustomCategory() {
    const trimmed = customCategory.trim();
    if (!trimmed || selectedCategories.has(trimmed)) return;
    const next = new Set(selectedCategories);
    next.add(trimmed);
    setSelectedCategories(next);
    setCustomCategory('');
  }

  async function handleExploreSample() {
    if (seeding) return;
    setSeeding(true);
    haptic.success();
    const { seedSampleData } = await import('../utils/sample-data');
    await seedSampleData();
    onComplete();
  }

  async function handleComplete() {
    haptic.success();
    const cats: Category[] = [];
    for (const name of selectedCategories) {
      const existing = DEFAULT_CATEGORIES.find((c) => c.name === name);
      cats.push(existing || { id: name.toLowerCase(), name, color: '#10b981' });
    }
    await completeOnboarding(cats);

    for (const tpl of HABIT_TEMPLATES) {
      if (selectedTemplateIds.has(tpl.id)) {
        await createHabit({
          name: tpl.name,
          category: selectedCategories.has(tpl.category ?? '') ? tpl.category : 'uncategorized',
          valueType: tpl.valueType,
          unit: tpl.unit,
          targetFrequency: tpl.targetFrequency,
          targetValue: tpl.targetValue,
          color: tpl.color,
          icon: tpl.icon,
          cue: tpl.cue,
        });
      }
    }

    if (customHabitName.trim()) {
      await createHabit({
        name: customHabitName.trim(),
        category: customHabitCategory || 'uncategorized',
        valueType: customHabitType,
        targetFrequency: 'daily',
        targetValue: customHabitType === 'numeric' ? 10 : 1,
        color: '#10b981',
      });
    }

    onComplete();
  }

  const canProceedFromCategories = selectedCategories.size > 0;

  return (
    <div className="min-h-[75dvh] flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-md card-terminal p-6 sm:p-7 animate-scale-in">
        {/* Progress Dots */}
        <div className="mb-6 flex items-center justify-center gap-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === step
                  ? 'w-8 bg-primary'
                  : i < step
                    ? 'w-3 bg-primary/50'
                    : 'w-3 bg-surface-elevated'
              }`}
            />
          ))}
        </div>

        {step === 0 && (
          <div className="space-y-6">
            <div className="text-center space-y-3">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 border border-primary/25 text-primary">
                <Grid3x3 className="h-7 w-7" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display">
                Welcome to Gridify
              </h1>
              <p className="text-sm text-text-secondary max-w-xs mx-auto">
                Turn daily discipline into a visual year-long record. Offline-first, private, and fast.
              </p>
            </div>

            {/* Mini preview grid */}
            <div className="rounded-xl bg-surface-elevated/80 border border-border p-4">
              <div className="grid grid-cols-12 gap-1.5 mb-3">
                {[1, 2, 0, 3, 2, 4, 3, 2, 1, 3, 4, 3, 2, 3, 4, 2, 1, 0, 2, 3, 4, 4, 3, 4].map((lvl, idx) => (
                  <div
                    key={idx}
                    className={`aspect-square rounded-sm ${
                      lvl === 0
                        ? 'bg-primary-bg'
                        : lvl === 1
                          ? 'bg-primary-dark/60'
                          : lvl === 2
                            ? 'bg-primary/80'
                            : lvl === 3
                              ? 'bg-primary'
                              : 'bg-primary-light'
                    }`}
                  />
                ))}
              </div>
              <p className="text-xs text-text-secondary leading-relaxed">
                Every square is one day. Build streaks with built-in grace periods, track numeric goals, and uncover cross-habit insights.
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white hover:bg-primary-dark transition-all shadow-emerald-glow active:scale-[0.98]"
              >
                <span>Set Up My Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={seeding}
                onClick={handleExploreSample}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-surface-elevated px-4 py-3 text-sm font-medium text-text-primary hover:bg-surface-hover transition-colors disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4 text-primary" />
                <span>{seeding ? 'Loading 120-day workspace...' : 'Explore with Sample Data'}</span>
              </button>
              <button
                type="button"
                onClick={() => completeOnboarding([]).then(onComplete)}
                className="w-full py-2 text-xs font-medium text-text-muted hover:text-text-secondary transition-colors"
              >
                Skip setup
              </button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-text-primary font-display">Focus Areas</h2>
              <p className="text-xs text-text-secondary mt-0.5">
                Pick the areas you want to organize your habits around.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DEFAULT_CATEGORIES.map((cat) => {
                const selected = selectedCategories.has(cat.name);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.name)}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium border transition-all ${
                      selected
                        ? 'border-primary bg-primary/12 text-text-primary'
                        : 'border-border bg-surface-elevated/60 text-text-secondary hover:border-primary/40'
                    }`}
                  >
                    <span style={{ color: cat.color }}>
                      <HabitIcon name={cat.icon} size={17} />
                    </span>
                    <span className="truncate flex-1 text-left">{cat.name}</span>
                    {selected && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addCustomCategory()}
                placeholder="Add custom area..."
                className="flex-1 rounded-xl bg-surface-elevated px-3 py-2 text-sm text-text-primary placeholder-text-muted outline-none border border-border focus:border-primary transition-colors"
              />
              <button
                type="button"
                onClick={addCustomCategory}
                className="rounded-xl border border-border bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-text-primary hover:bg-surface-hover transition-colors"
              >
                Add
              </button>
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setStep(0)}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-border bg-surface-elevated px-4 py-2.5 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={!canProceedFromCategories}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Continue
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-text-primary font-display">Pick Starter Habits</h2>
              <p className="text-xs text-text-secondary mt-0.5">
                Tap any template to include it, or add your own below.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 max-h-52 overflow-y-auto pr-1">
              {HABIT_TEMPLATES.slice(0, 6).map((tpl) => {
                const active = selectedTemplateIds.has(tpl.id);
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => toggleTemplate(tpl.id)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left border transition-all ${
                      active
                        ? 'border-primary bg-primary/10'
                        : 'border-border bg-surface-elevated/50 hover:border-primary/40'
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${tpl.color}20`, color: tpl.color }}
                    >
                      <HabitIcon name={tpl.icon} size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-text-primary truncate">{tpl.name}</div>
                      <div className="text-[11px] text-text-muted truncate">{tpl.cue}</div>
                    </div>
                    <div
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        active ? 'border-primary bg-primary text-white' : 'border-border'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" strokeWidth={3} />}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-border pt-4 space-y-2.5">
              <label className="block text-xs font-semibold text-text-secondary">
                Or add a custom habit
              </label>
              <input
                type="text"
                value={customHabitName}
                onChange={(e) => setCustomHabitName(e.target.value)}
                placeholder="e.g., Practice guitar 20 min"
                className="w-full rounded-xl bg-surface-elevated px-3 py-2 text-sm text-text-primary placeholder-text-muted outline-none border border-border focus:border-primary transition-colors"
              />
              {customHabitName.trim() && (
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={customHabitCategory}
                    onChange={(e) => setCustomHabitCategory(e.target.value)}
                    className="rounded-xl bg-surface-elevated px-2.5 py-2 text-xs text-text-primary outline-none border border-border focus:border-primary"
                  >
                    <option value="">Uncategorized</option>
                    {allCategories.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={customHabitType}
                    onChange={(e) => setCustomHabitType(e.target.value as 'boolean' | 'numeric')}
                    className="rounded-xl bg-surface-elevated px-2.5 py-2 text-xs text-text-primary outline-none border border-border focus:border-primary"
                  >
                    <option value="boolean">Yes / No</option>
                    <option value="numeric">Numeric</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-border bg-surface-elevated px-4 py-2.5 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                onClick={handleComplete}
                className="flex-1 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark transition-colors shadow-emerald-glow"
              >
                Start Tracking
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
