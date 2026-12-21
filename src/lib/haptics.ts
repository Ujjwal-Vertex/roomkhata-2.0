/**
 * iPhone-style Haptic Feedback Engine using the Vibration API.
 * Provides crisp tactile micro-feedback on mobile devices.
 */

export type HapticType =
  | 'light'
  | 'selection'
  | 'medium'
  | 'heavy'
  | 'success'
  | 'warning'
  | 'error';

const HAPTIC_PATTERNS: Record<HapticType, number | number[]> = {
  // Ultra-crisp tap for button clicks & list touches
  selection: 6,
  light: 10,
  // Card taps & modal triggers
  medium: 18,
  // Delete / important action
  heavy: 28,
  // Double-tap pulse on successful operation (e.g., save, settle, add item)
  success: [10, 35, 15],
  // Warning pulse
  warning: [15, 45, 15],
  // Triplet error shake
  error: [20, 50, 20, 50, 20],
};

let isHapticsEnabled = true;

export const setHapticsEnabled = (enabled: boolean) => {
  isHapticsEnabled = enabled;
  if (typeof window !== 'undefined') {
    localStorage.setItem('roomkhata_haptics', enabled ? 'true' : 'false');
  }
};

export const getHapticsEnabled = (): boolean => {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem('roomkhata_haptics');
    if (saved !== null) return saved === 'true';
  }
  return true;
};

/**
 * Triggers a tactile vibration pulse if supported by device/browser.
 */
export const triggerHaptic = (type: HapticType = 'light'): void => {
  if (!isHapticsEnabled) return;

  if (typeof window !== 'undefined' && 'navigator' in window && 'vibrate' in navigator) {
    try {
      const pattern = HAPTIC_PATTERNS[type] ?? 10;
      navigator.vibrate(pattern);
    } catch {
      // Gracefully ignore devices that reject or don't support vibrate
    }
  }
};

/**
 * Attaches a global delegated listener to automatically provide tactile feel
 * to buttons, role="button", and interactive list elements with data-haptic.
 */
export const initGlobalHaptics = (): (() => void) => {
  if (typeof window === 'undefined') return () => {};

  const handlePointerDown = (e: MouseEvent | TouchEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    // Check if target or parent is a button or has data-haptic
    const interactiveEl = target.closest<HTMLElement>(
      'button, [role="button"], a, input[type="checkbox"], input[type="radio"], [data-haptic]'
    );

    if (interactiveEl) {
      const customHaptic = interactiveEl.getAttribute('data-haptic') as HapticType | null;
      triggerHaptic(customHaptic || 'selection');
    }
  };

  window.addEventListener('pointerdown', handlePointerDown, { passive: true });

  return () => {
    window.removeEventListener('pointerdown', handlePointerDown);
  };
};
