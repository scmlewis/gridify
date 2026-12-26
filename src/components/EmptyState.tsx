import type { LucideIcon } from 'lucide-react';

interface EmptyStateAction {
  label: string;
  onClick: () => void;
  icon?: LucideIcon;
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
}

export function EmptyState({ icon: Icon, title, description, action, secondaryAction }: EmptyStateProps) {
  const SecondaryIcon = secondaryAction?.icon;
  return (
    <div className="card-terminal flex flex-col items-center justify-center py-14 px-6 text-center">
      <div className="relative mb-5 flex h-16 w-16 items-center justify-center">
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 64 64" fill="none">
          <circle cx="32" cy="32" r="28" stroke="currentColor" strokeWidth="1" className="text-border" />
          <circle cx="32" cy="32" r="20" stroke="currentColor" strokeWidth="0.75" className="text-border/70" />
          <circle cx="32" cy="32" r="12" stroke="currentColor" strokeWidth="0.5" className="text-border/50" />
        </svg>
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/12">
          <Icon className="h-6 w-6 text-primary" />
        </div>
      </div>
      <h3 className="mb-1.5 text-base font-bold text-text-primary font-display">{title}</h3>
      <p className="mb-6 max-w-xs text-sm text-text-secondary leading-relaxed">{description}</p>
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-emerald-glow transition-all hover:bg-primary-dark active:scale-[0.98]"
          >
            {action.label}
          </button>
        )}
        {secondaryAction && (
          <button
            type="button"
            onClick={secondaryAction.onClick}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-elevated px-4 py-2.5 text-sm font-medium text-text-primary hover:bg-surface-hover active:scale-[0.98] transition-all"
          >
            {SecondaryIcon && <SecondaryIcon className="h-4 w-4 text-primary" />}
            {secondaryAction.label}
          </button>
        )}
      </div>
    </div>
  );
}
