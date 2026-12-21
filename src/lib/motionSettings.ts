export type MotionRefreshMode = '144hz' | '60hz' | 'reduced';

const STORAGE_KEY = 'roomkhata_motion_mode_v1';
const CHANGE_EVENT = 'rk-motion-mode-change';

export function getMotionMode(): MotionRefreshMode {
  if (typeof window === 'undefined') return '144hz';
  const saved = window.localStorage.getItem(STORAGE_KEY) as MotionRefreshMode | null;
  if (saved === '144hz' || saved === '60hz' || saved === 'reduced') {
    return saved;
  }
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return 'reduced';
  }
  return '144hz';
}

export function applyMotionMode(mode: MotionRefreshMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.motion = mode;
}

export function setMotionMode(mode: MotionRefreshMode): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, mode);
    applyMotionMode(mode);
    window.dispatchEvent(new CustomEvent<MotionRefreshMode>(CHANGE_EVENT, { detail: mode }));
  }
}

export function subscribeMotionMode(cb: (mode: MotionRefreshMode) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<MotionRefreshMode>;
    cb(custom.detail || getMotionMode());
  };
  window.addEventListener(CHANGE_EVENT, handler);
  return () => window.removeEventListener(CHANGE_EVENT, handler);
}
