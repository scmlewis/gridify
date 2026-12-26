import { Plus, Moon, Sun, Monitor, Search, Calendar, Grid3x3, BarChart3, Trophy, Settings } from 'lucide-react';
import { motion } from 'motion/react';
import { OnlineStatus } from './OnlineStatus';
import { useTheme } from '../hooks/useTheme';
import { haptic } from '../utils/haptics';
import type { AppTab } from './CommandPalette';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onQuickAdd?: () => void;
  onOpenCommandPalette?: () => void;
}

const DESKTOP_TABS: { id: AppTab; label: string; icon: typeof Calendar }[] = [
  { id: 'today', label: 'Today', icon: Calendar },
  { id: 'grids', label: 'Grids', icon: Grid3x3 },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'achievements', label: 'Awards', icon: Trophy },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Header({ activeTab, onTabChange, onQuickAdd, onOpenCommandPalette }: HeaderProps) {
  const { theme, setTheme } = useTheme();

  const cycleTheme = () => {
    haptic.light();
    const order = ['dark', 'light', 'oled'] as const;
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  };

  return (
    <div className="flex items-center justify-between gap-3">
      {/* Brand */}
      <button
        type="button"
        onClick={() => onTabChange('today')}
        className="flex items-center gap-2.5 min-w-0 group"
      >
        <svg className="h-7 w-7 shrink-0 transition-transform group-hover:scale-105" viewBox="0 0 32 32" role="img" aria-label="Gridify" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="headerGridCell" x1="0" y1="0" x2="0" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#34d399" />
              <stop offset="0.55" stopColor="#10b981" />
              <stop offset="1" stopColor="#059669" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="28" height="28" rx="7" fill="url(#headerGridCell)" />
          <rect x="5" y="4.5" width="22" height="10" rx="5" fill="#ffffff" opacity="0.45" />
        </svg>
        <h1 className="text-lg font-bold tracking-tight text-text-primary font-display">
          Gridify
        </h1>
      </button>

      {/* Adaptive Desktop Navigation */}
      <nav aria-label="Desktop navigation" className="hidden md:flex items-center rounded-xl bg-surface-card border border-border p-1">
        {DESKTOP_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                haptic.light();
                onTabChange(tab.id);
              }}
              className={`relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                isActive ? 'text-text-primary' : 'text-text-muted hover:text-text-secondary'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="desktop-nav-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-surface-elevated border border-border shadow-sm"
                />
              )}
              <Icon className={`relative z-10 h-3.5 w-3.5 ${isActive ? 'text-primary' : ''}`} />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right Actions */}
      <div className="flex items-center gap-2">
        <div className="hidden lg:block">
          <OnlineStatus />
        </div>
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-border bg-surface-card px-2.5 py-1.5 text-xs text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors"
            title="Command Menu (Ctrl+K / Cmd+K)"
            aria-label="Open command menu"
          >
            <Search className="h-3.5 w-3.5" />
            <kbd className="font-mono text-[10px]">⌘K</kbd>
          </button>
        )}
        <button
          type="button"
          onClick={cycleTheme}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-card text-text-secondary hover:text-text-primary hover:bg-surface-elevated transition-colors"
          title={`Theme: ${theme} (click to switch)`}
          aria-label={`Switch theme, current theme is ${theme}`}
        >
          {theme === 'light' ? (
            <Sun className="h-4 w-4" />
          ) : theme === 'oled' ? (
            <Monitor className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>
        {onQuickAdd && (
          <button
            type="button"
            onClick={onQuickAdd}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-dark active:scale-[0.98] transition-all shadow-sm"
            title="New habit (Shortcut: N)"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
            <span className="hidden sm:inline">New Habit</span>
          </button>
        )}
      </div>
    </div>
  );
}
