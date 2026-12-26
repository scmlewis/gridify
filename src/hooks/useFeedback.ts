import { useContext } from 'react';
import { FeedbackContext } from '../contexts/FeedbackContext';

export function useFeedback() {
  return useContext(FeedbackContext);
}
