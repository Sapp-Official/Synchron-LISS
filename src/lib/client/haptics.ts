const STORAGE_KEY = "synchron:haptics";
const MAX_PULSE_MS = 18;
const MIN_GAP_MS = 35;

const hasVibrate = () => typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

let lastFireTs = 0;
let cachedEnabled: boolean | null = null;
const listeners = new Set<() => void>();

export const isHapticsSupported = (): boolean => hasVibrate();

export const isHapticsEnabled = (): boolean => {
  if (cachedEnabled !== null) return cachedEnabled;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    cachedEnabled = raw === null ? true : raw === "true";
  } catch {
    cachedEnabled = true;
  }
  return cachedEnabled;
};

export const onHapticsChange = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const setHapticsEnabled = (enabled: boolean): void => {
  cachedEnabled = Boolean(enabled);
  try {
    localStorage.setItem(STORAGE_KEY, String(cachedEnabled));
  } catch {
    // Ignore storage errors.
  }
  listeners.forEach((listener) => listener());
};

const clampSnap = (pattern: number | number[]): number | number[] => {
  if (Array.isArray(pattern)) {
    // Even indices are vibration durations; odd indices are silent gaps.
    return pattern.map((ms, i) => (i % 2 === 0 ? Math.min(ms, MAX_PULSE_MS) : ms));
  }
  return Math.min(pattern, MAX_PULSE_MS);
};

const fire = (pattern: number | number[], force = false): void => {
  if (!isHapticsEnabled() || !hasVibrate()) return;
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (!force && now - lastFireTs < MIN_GAP_MS) return;
  lastFireTs = now;
  try {
    // Cancel any lingering pulse so consecutive snaps never smear together.
    navigator.vibrate(0);
    navigator.vibrate(clampSnap(pattern));
  } catch {
    // Fail silently.
  }
};

/** Crisp, short Taptic-style pulses for browsers that support the Vibration API. */
export const haptic = {
  lightTap: () => fire(10),
  selectionTick: () => fire(8),
  success: () => fire([10, 45, 14], true),
  error: () => fire([12, 32, 12, 32, 12], true),
};
