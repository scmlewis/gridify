import { useState, useCallback, type ReactNode } from 'react';
import { Toast, type ToastAction } from '../components/Toast';
import { AchievementToast } from '../components/AchievementToast';
import { Confetti } from '../components/Confetti';
import type { Achievement } from '../utils/gamification';
import { FeedbackContext } from './FeedbackContext';

interface ToastState {
  id: number;
  message: string;
  action?: ToastAction;
  duration?: number;
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [achievement, setAchievement] = useState<Achievement | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);
  const [showConfetti, setShowConfetti] = useState(false);

  const showToast = useCallback((message: string, action?: ToastAction, duration = 4500) => {
    setToast({ id: Date.now(), message, action, duration });
  }, []);

  const showAchievement = useCallback((ach: Achievement) => {
    setAchievement(ach);
  }, []);

  const triggerConfetti = useCallback(() => {
    setConfettiKey((k) => k + 1);
    setShowConfetti(true);
  }, []);

  return (
    <FeedbackContext.Provider value={{ showToast, showAchievement, triggerConfetti }}>
      {children}
      {showConfetti && (
        <Confetti key={confettiKey} trigger={true} onComplete={() => setShowConfetti(false)} />
      )}
      <AchievementToast achievement={achievement} onDismiss={() => setAchievement(null)} />
      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          action={toast.action}
          duration={toast.duration}
          onDismiss={() => setToast((curr) => (curr?.id === toast.id ? null : curr))}
        />
      )}
    </FeedbackContext.Provider>
  );
}
