import { useState, useEffect, useMemo } from 'react';
import { Trophy, Filter, Lock, CheckCircle, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { getAllAchievements, getLevelProgress } from '../utils/gamification';
import { getUserProfile } from '../db';
import { HabitIcon } from './icons';
import type { Achievement } from '../utils/gamification';
import { staggerContainer, staggerItem } from '../utils/animations';

type FilterType = 'all' | 'unlocked' | 'locked';

interface AchievementsViewProps {
  refreshTrigger?: number;
}

export function AchievementsView({ refreshTrigger }: AchievementsViewProps) {
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<FilterType>('all');
  const [profileXP, setProfileXP] = useState(0);
  const [profileLevel, setProfileLevel] = useState(1);

  useEffect(() => {
    async function load() {
      const allAchievements = getAllAchievements();
      setAchievements(allAchievements);

      const profile = await getUserProfile();
      setUnlockedIds(new Set(profile.achievements));
      setProfileXP(profile.xp);
      setProfileLevel(profile.level);
    }
    load();
  }, [refreshTrigger]);

  const filtered = useMemo(() => {
    switch (filter) {
      case 'unlocked':
        return achievements.filter((a) => unlockedIds.has(a.id));
      case 'locked':
        return achievements.filter((a) => !unlockedIds.has(a.id));
      default:
        return achievements;
    }
  }, [achievements, unlockedIds, filter]);

  const unlockedCount = achievements.filter((a) => unlockedIds.has(a.id)).length;
  const levelInfo = useMemo(() => getLevelProgress(profileXP), [profileXP]);

  return (
    <div className="space-y-5">
      {/* Level & XP Summary Banner */}
      <div className="card-terminal relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-accent-gold/10 blur-3xl" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-gold/15 px-2.5 py-0.5 text-[11px] font-mono font-bold text-accent-gold">
                <Sparkles className="h-3 w-3" />
                LEVEL {Math.max(profileLevel, levelInfo.level)}
              </span>
              <span className="text-xs font-mono text-text-muted">
                {profileXP.toLocaleString()} Total XP
              </span>
            </div>
            <h2 className="text-xl font-bold text-text-primary font-display">Achievements</h2>
            <p className="text-xs text-text-secondary">
              {unlockedCount} of {achievements.length} milestones unlocked
            </p>
          </div>

          <div className="sm:w-56 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-text-muted">
              <span>Next level</span>
              <span>
                {levelInfo.currentLevelXP}/{levelInfo.nextLevelXP} XP
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-elevated">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-primary-light transition-all duration-500"
                style={{ width: `${Math.round(levelInfo.progress * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="sticky top-[57px] z-30 bg-surface-base/90 backdrop-blur-md py-3 -mx-4 px-4 border-b border-border/60">
        <div className="flex gap-2">
          {(['all', 'unlocked', 'locked'] as FilterType[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                filter === f
                  ? 'bg-primary text-white shadow-sm'
                  : 'bg-surface-card border border-border text-text-secondary hover:text-text-primary'
              }`}
            >
              {f === 'all' && <Filter className="h-3 w-3" />}
              {f === 'unlocked' && <CheckCircle className="h-3 w-3" />}
              {f === 'locked' && <Lock className="h-3 w-3" />}
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <motion.div
        className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5"
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
      >
        {filtered.map((achievement) => {
          const isUnlocked = unlockedIds.has(achievement.id);
          return (
            <motion.div
              key={achievement.id}
              variants={staggerItem}
              className={`relative overflow-hidden rounded-2xl border p-4 transition-all ${
                isUnlocked
                  ? 'border-primary/30 bg-surface-card shadow-sm'
                  : 'border-border bg-surface-card/50 opacity-65'
              }`}
            >
              {isUnlocked && (
                <div className="pointer-events-none absolute -right-4 -top-4 h-16 w-16 rounded-full bg-primary/12 blur-2xl" />
              )}
              <div className="relative z-10">
                <div className="mb-3 flex items-center justify-between">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      isUnlocked
                        ? 'bg-accent-gold/15 text-accent-gold'
                        : 'bg-surface-elevated text-text-muted'
                    }`}
                  >
                    <HabitIcon name={achievement.icon} size={20} />
                  </div>
                  {isUnlocked ? (
                    <CheckCircle className="h-4 w-4 text-primary" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-text-muted" />
                  )}
                </div>
                <div className="text-sm font-bold text-text-primary font-display">
                  {achievement.name}
                </div>
                <div className="mt-1 text-xs text-text-secondary leading-relaxed">
                  {achievement.description}
                </div>
                <div className="mt-3">
                  <span className="inline-block rounded-full bg-accent-gold/12 px-2 py-0.5 text-[10px] font-bold text-accent-gold font-mono">
                    +{achievement.xpReward} XP
                  </span>
                </div>
              </div>
            </motion.div>
          );
        })}
      </motion.div>

      {filtered.length === 0 && (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Trophy className="mb-3 h-8 w-8 text-text-muted" />
          <p className="text-sm text-text-muted">
            {filter === 'unlocked'
              ? 'No achievements unlocked yet. Start checking in to earn your first badge.'
              : 'Every achievement unlocked.'}
          </p>
        </div>
      )}
    </div>
  );
}
