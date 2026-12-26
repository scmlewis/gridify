import { createContext } from 'react';
import type { ToastAction } from '../components/Toast';
import type { Achievement } from '../utils/gamification';

export interface FeedbackContextValue {
  showToast: (message: string, action?: ToastAction, duration?: number) => void;
  showAchievement: (achievement: Achievement) => void;
  triggerConfetti: () => void;
}

export const FeedbackContext = createContext<FeedbackContextValue>({
  showToast: () => {},
  showAchievement: () => {},
  triggerConfetti: () => {},
});
