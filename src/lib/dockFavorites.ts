export type DockCapsuleMode = 'favorites';

const FAVORITES_STORAGE_KEY = 'roomkhata_dock_favorites_v2';
const CUSTOM_FLAG_STORAGE_KEY = 'roomkhata_dock_favorites_custom_v2';
const CHANGE_EVENT = 'rk-dock-favorites-changed';

export const MAX_DOCK_FAVORITES = 4;
export const DEFAULT_ROOM_DOCK_FAVORITES = ['dashboard', 'khata', 'settlements', 'messenger'];
export const DEFAULT_WORK_DOCK_FAVORITES = ['job', 'mess', 'messenger', 'dashboard'];
export const DEFAULT_DOCK_FAVORITES = DEFAULT_ROOM_DOCK_FAVORITES;

const VALID_PINNABLE_IDS = new Set([
  'dashboard',
  'messenger',
  'khata',
  'settlements',
  'personal_dues',
  'autopilot',
  'personal_wallet',
  'music',
  'grocery',
  'notices',
  'job',
  'mess',
  'members',
  'reports',
  'settings',
]);

export function hasCustomDockFavorites(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(CUSTOM_FLAG_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function getDockFavorites(world: 'room' | 'work' = 'room'): string[] {
  const fallback = world === 'work' ? DEFAULT_WORK_DOCK_FAVORITES : DEFAULT_ROOM_DOCK_FAVORITES;
  if (typeof window === 'undefined') return fallback;
  try {
    if (localStorage.getItem(CUSTOM_FLAG_STORAGE_KEY) !== '1') {
      return fallback;
    }
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const cleaned = parsed
        .filter((id): id is string => typeof id === 'string' && VALID_PINNABLE_IDS.has(id))
        .slice(0, MAX_DOCK_FAVORITES);
      return cleaned.length > 0 ? cleaned : fallback;
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function saveDockFavorites(nextIds: string[]): string[] {
  const unique = Array.from(
    new Set(nextIds.filter((id) => VALID_PINNABLE_IDS.has(id)))
  ).slice(0, MAX_DOCK_FAVORITES);
  const finalIds = unique.length > 0 ? unique : DEFAULT_ROOM_DOCK_FAVORITES;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(finalIds));
      localStorage.setItem(CUSTOM_FLAG_STORAGE_KEY, '1');
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
    } catch {
      // ignore storage errors
    }
  }
  return finalIds;
}

export function resetDockFavorites(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(FAVORITES_STORAGE_KEY);
    localStorage.removeItem(CUSTOM_FLAG_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function subscribeDockFavorites(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(CHANGE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
