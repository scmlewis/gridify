import { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CategoryManagement } from './components/CategoryManagement';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { TodayTab } from './components/TodayTab';
import { GridsTab } from './components/GridsTab';
import { AnalyticsTab } from './components/AnalyticsTab';
import { AchievementsView } from './components/AchievementsView';
import { SettingsPanel } from './components/SettingsPanel';
import { AboutSheet } from './components/AboutSheet';
import { UpdatePrompt } from './components/UpdatePrompt';
import { BackupReminder } from './components/BackupReminder';
import { AppLock } from './components/AppLock';
import { AddHabitSheet } from './components/AddHabitSheet';
import { CommandPalette, type AppTab } from './components/CommandPalette';
import { FeedbackProvider } from './contexts/FeedbackProvider';
import { createHabit, type CreateHabitOptions } from './db';

const TAB_KEYS: Record<string, AppTab> = {
  '1': 'today',
  '2': 'grids',
  '3': 'analytics',
  '4': 'achievements',
  '5': 'settings',
};

function AppShell() {
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [showCategories, setShowCategories] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showGlobalAdd, setShowGlobalAdd] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    if (!unlocked) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((prev) => !prev);
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setShowGlobalAdd(true);
      } else if (TAB_KEYS[e.key]) {
        e.preventDefault();
        setActiveTab(TAB_KEYS[e.key]);
      } else if (e.key === 'Escape') {
        setShowGlobalAdd(false);
        setShowCategories(false);
        setShowAbout(false);
        setShowCommandPalette(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [unlocked]);

  const handleGlobalAdd = async (options: CreateHabitOptions) => {
    await createHabit(options);
    setRefreshTrigger((r) => r + 1);
  };

  if (!unlocked) {
    return <AppLock onUnlock={() => setUnlocked(true)} />;
  }

  return (
    <div className="min-h-dvh bg-surface-base pb-28 md:pb-12 flex flex-col">
      <header className="sticky top-0 z-40 bg-surface-base/85 backdrop-blur-xl border-b border-border">
        <div className="mx-auto max-w-5xl px-4 py-2.5">
          <ErrorBoundary>
            <Header
              activeTab={activeTab}
              onTabChange={setActiveTab}
              onQuickAdd={() => setShowGlobalAdd(true)}
              onOpenCommandPalette={() => setShowCommandPalette(true)}
            />
          </ErrorBoundary>
        </div>
      </header>
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6 md:py-9">
        <ErrorBoundary>
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
            >
              {activeTab === 'today' && (
                <TodayTab
                  onRefresh={setRefreshTrigger}
                  refreshKey={refreshTrigger}
                  onShowCategories={() => setShowCategories(true)}
                  onOpenAdd={() => setShowGlobalAdd(true)}
                />
              )}
              {activeTab === 'grids' && (
                <GridsTab refreshTrigger={refreshTrigger} onRefresh={setRefreshTrigger} />
              )}
              {activeTab === 'analytics' && (
                <AnalyticsTab refreshTrigger={refreshTrigger} />
              )}
              {activeTab === 'achievements' && (
                <AchievementsView refreshTrigger={refreshTrigger} />
              )}
              {activeTab === 'settings' && (
                <SettingsPanel
                  onShowCategories={() => setShowCategories(true)}
                  onShowAbout={() => setShowAbout(true)}
                  onImport={() => setRefreshTrigger((r) => r + 1)}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </ErrorBoundary>
        {showCategories && (
          <CategoryManagement
            isOpen={showCategories}
            onClose={() => {
              setShowCategories(false);
              setRefreshTrigger((r) => r + 1);
            }}
          />
        )}
        <AboutSheet isOpen={showAbout} onClose={() => setShowAbout(false)} />
        <AddHabitSheet
          isOpen={showGlobalAdd}
          onClose={() => setShowGlobalAdd(false)}
          onAdd={handleGlobalAdd}
          onShowCategories={() => setShowCategories(true)}
        />
        <CommandPalette
          isOpen={showCommandPalette}
          onClose={() => setShowCommandPalette(false)}
          onNavigate={setActiveTab}
          onNewHabit={() => setShowGlobalAdd(true)}
          onRefresh={() => setRefreshTrigger((r) => r + 1)}
        />
      </main>
      <BottomNav activeTab={activeTab} onTabChange={setActiveTab} />
      <UpdatePrompt />
      <BackupReminder />
    </div>
  );
}

function App() {
  return (
    <FeedbackProvider>
      <AppShell />
    </FeedbackProvider>
  );
}

export default App;
