import { useState, useEffect, useRef, type FormEvent } from 'react';
import { Lock } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { isLockEnabled, checkPin } from '../db';
import { haptic } from '../utils/haptics';

const PIN_LENGTH = 6;

interface AppLockProps {
  onUnlock: () => void;
}

export function AppLock({ onUnlock }: AppLockProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const inputRef = useRef<HTMLInputElement>(null);

  const remainingMs = Math.max(0, lockedUntil - now);
  const locked = remainingMs > 0;

  // Decide once on mount whether a PIN is required at all.
  useEffect(() => {
    let cancelled = false;
    isLockEnabled()
      .then((enabled) => {
        if (cancelled) return;
        if (!enabled) {
          onUnlock();
        } else {
          setLoading(false);
          setTimeout(() => inputRef.current?.focus(), 100);
        }
      })
      .catch((err) => {
        console.error('Could not read lock settings:', err);
        if (!cancelled) {
          setLoading(false);
          setMessage('Could not read lock settings on this device.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [onUnlock]);

  // Tick the lockout countdown while locked.
  useEffect(() => {
    if (!locked) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [locked]);

  const submit = async (value: string) => {
    if (busy || locked || value.length !== PIN_LENGTH) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await checkPin(value);
      if (result.ok) {
        haptic.success();
        onUnlock();
        return;
      }
      haptic.error();
      setError(true);
      setPin('');
      setTimeout(() => setError(false), 500);
      if (result.retryAfterMs > 0) {
        setNow(Date.now());
        setLockedUntil(Date.now() + result.retryAfterMs);
      }
    } catch (err) {
      console.error('PIN check failed:', err);
      setMessage('Could not verify the PIN on this device.');
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const handlePinChange = (raw: string) => {
    if (locked) return;
    const cleaned = raw.replace(/\D/g, '').slice(0, PIN_LENGTH);
    setPin(cleaned);
    if (cleaned.length === PIN_LENGTH) void submit(cleaned);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit(pin);
  };

  const handleDigit = (digit: string) => {
    if (pin.length < PIN_LENGTH) handlePinChange(pin + digit);
  };

  const handleBackspace = () => {
    if (!locked) setPin((prev) => prev.slice(0, -1));
  };

  if (loading) return null;

  const statusText = locked
    ? `Too many attempts. Try again in ${Math.ceil(remainingMs / 1000)}s`
    : message ?? 'Enter PIN to unlock';

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-surface-base"
      >
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.1 }}
          className="flex flex-col items-center"
        >
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-surface-card border border-border/30">
            <Lock className="h-7 w-7 text-text-muted" />
          </div>
          <h1 className="text-lg font-bold text-text-primary font-display">Gridify</h1>
          <p className={`mt-1 text-xs ${locked || message ? 'text-red-500' : 'text-text-muted'}`}>{statusText}</p>

          <form onSubmit={handleSubmit} className="mt-8">
            <div className="flex gap-3">
              {Array.from({ length: PIN_LENGTH }, (_, i) => (
                <div
                  key={i}
                  className={`h-11 w-9 rounded-lg border-2 transition-all ${
                    error
                      ? 'border-red-500 bg-red-500/10'
                      : i < pin.length
                        ? 'border-primary bg-primary/10'
                        : 'border-border bg-surface-card'
                  }`}
                />
              ))}
            </div>

            <input
              ref={inputRef}
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={PIN_LENGTH}
              value={pin}
              disabled={locked}
              onChange={(e) => handlePinChange(e.target.value)}
              className="absolute opacity-0 w-0 h-0"
              aria-label="PIN input"
            />

            <div className="mt-8 grid grid-cols-3 gap-3">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((digit, i) => {
                if (digit === '') return <div key={i} />;
                if (digit === '⌫') {
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={handleBackspace}
                      disabled={locked}
                      className="flex h-14 w-14 items-center justify-center rounded-full text-text-muted hover:bg-surface-card transition-colors active:scale-95 disabled:opacity-40"
                    >
                      ⌫
                    </button>
                  );
                }
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleDigit(digit)}
                    disabled={locked}
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-card text-lg font-medium text-text-primary hover:bg-surface-elevated transition-colors active:scale-95 border border-border/30 disabled:opacity-40"
                  >
                    {digit}
                  </button>
                );
              })}
            </div>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
