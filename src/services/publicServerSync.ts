import { doc, getDocFromServer } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  hasCustomPublicServerOrigin,
  isPublicDeployedOrigin,
  normalizeBaseOrigin,
  setRuntimePublicServerOrigin,
} from './apiBase';

/**
 * Performs a short, server-first check of system_settings/app_config so an APK user
 * tapping Retry or sending a chat message right after publishing picks up the new
 * public Cloud Run URL immediately instead of reading stale local IndexedDB cache.
 */
export async function refreshPublicServerOriginFromCloud(timeoutMs = 2500): Promise<boolean> {
  if (hasCustomPublicServerOrigin()) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

  let timer: number | null = null;
  try {
    const snap = await Promise.race([
      getDocFromServer(doc(db, 'system_settings', 'app_config')),
      new Promise<null>((resolve) => {
        timer = window.setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);

    if (snap && snap.exists()) {
      const normalized = normalizeBaseOrigin(String(snap.data()?.publicServerUrl || ''));
      if (isPublicDeployedOrigin(normalized)) {
        setRuntimePublicServerOrigin(normalized);
        return true;
      }
    }
  } catch {
    // Non-blocking: caller surfaces a friendly retry/preview message
  } finally {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
  }

  return hasCustomPublicServerOrigin();
}
