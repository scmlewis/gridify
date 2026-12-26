const SOUND_STORAGE_KEY = 'gridify-sound-enabled';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function isSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_STORAGE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delaySec = 0
) {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export const sound = {
  checkIn() {
    // Crisp soft two-note emerald pop
    playTone(587.33, 0.09, 'sine', 0.07, 0);
    playTone(880, 0.14, 'triangle', 0.06, 0.045);
  },
  uncheck() {
    playTone(440, 0.08, 'sine', 0.045, 0);
  },
  completeAll() {
    // Warm major triad chime
    playTone(523.25, 0.18, 'triangle', 0.07, 0);
    playTone(659.25, 0.2, 'triangle', 0.07, 0.07);
    playTone(783.99, 0.26, 'triangle', 0.08, 0.14);
    playTone(1046.5, 0.35, 'sine', 0.06, 0.21);
  },
  timerDone() {
    playTone(659.25, 0.25, 'sine', 0.08, 0);
    playTone(880, 0.35, 'sine', 0.08, 0.14);
    playTone(1318.5, 0.45, 'triangle', 0.06, 0.28);
  },
};
