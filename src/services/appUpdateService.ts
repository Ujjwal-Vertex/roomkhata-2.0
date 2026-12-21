import { doc, getDoc, getDocFromServer, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { sanitizeForFirestore } from '../lib/cleanData';
import {
  APP_BUILD_ID,
  APP_RELEASE_TITLE,
  APP_VERSION,
  LATEST_WHATS_NEW,
} from '../lib/appVersion';

export interface AppReleaseConfig {
  version: string;
  buildId: string;
  title: string;
  notes: string;
  features: string[];
  apkUrl?: string;
  apkSizeLabel?: string;
  forcePrompt?: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export interface ServerVersionManifest {
  version: string;
  buildId: string;
  releaseDate?: string;
  title?: string;
  notes?: string;
  features?: string[];
  apkUrl?: string;
  apkSizeLabel?: string;
}

enum UpdateOpType {
  GET = 'get',
  WRITE = 'write',
}

function logFirestoreUpdateError(
  error: unknown,
  operationType: UpdateOpType,
  path: string
) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
    },
  };
  console.warn('Firestore AppRelease notice:', JSON.stringify(errInfo));
}

export const DEFAULT_APP_RELEASE: AppReleaseConfig = {
  version: APP_VERSION,
  buildId: APP_BUILD_ID,
  title: APP_RELEASE_TITLE,
  notes: 'RoomKhata v3.3.0 updates branding cleanly to RoomKhata across the app and Android launcher, fixes free-tier Render deployment with low-memory startup (~97 MB), keeps automatic public server URL sync and cold-start retries for Ask Sky AI chat and Sky Live Voice Call, and keeps Email login first, direct Google Sign-In, and Spotify playlist import.',
  features: LATEST_WHATS_NEW.map((f) => `${f.title}: ${f.description}`),
  apkUrl: '/downloads/RoomKhata-v3.3.0.apk',
  apkSizeLabel: '14.2 MB',
  forcePrompt: false,
  updatedAt: new Date().toISOString(),
  updatedBy: 'system',
};

const LOCAL_RELEASE_CACHE_KEY = 'rk_cached_app_release';

export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export const appUpdateService = {
  async testConnection(): Promise<boolean> {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return true;
    } catch {
      return false;
    }
  },

  async fetchServerVersionManifest(): Promise<ServerVersionManifest | null> {
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as ServerVersionManifest;
      return data;
    } catch {
      return null;
    }
  },

  async getReleaseConfig(): Promise<AppReleaseConfig> {
    const path = 'system_settings/app_release';
    try {
      const snap = await getDoc(doc(db, 'system_settings', 'app_release'));
      if (snap.exists()) {
        const data = snap.data() as AppReleaseConfig;
        try {
          localStorage.setItem(LOCAL_RELEASE_CACHE_KEY, JSON.stringify(data));
        } catch {
          // ignore
        }
        return data;
      }
    } catch (err) {
      logFirestoreUpdateError(err, UpdateOpType.GET, path);
    }

    try {
      const cached = localStorage.getItem(LOCAL_RELEASE_CACHE_KEY);
      if (cached) return JSON.parse(cached) as AppReleaseConfig;
    } catch {
      // ignore
    }

    return DEFAULT_APP_RELEASE;
  },

  async saveReleaseConfig(
    partial: Partial<AppReleaseConfig>
  ): Promise<AppReleaseConfig> {
    const path = 'system_settings/app_release';
    const current = await this.getReleaseConfig();
    const updated = sanitizeForFirestore<AppReleaseConfig>({
      ...current,
      ...partial,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.currentUser?.email || 'admin',
    });

    try {
      localStorage.setItem(LOCAL_RELEASE_CACHE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }

    try {
      await setDoc(doc(db, 'system_settings', 'app_release'), updated, {
        merge: true,
      });
    } catch (err) {
      logFirestoreUpdateError(err, UpdateOpType.WRITE, path);
      throw err;
    }

    return updated;
  },

  subscribeReleaseConfig(
    callback: (config: AppReleaseConfig) => void
  ): () => void {
    try {
      const cached = localStorage.getItem(LOCAL_RELEASE_CACHE_KEY);
      if (cached) callback(JSON.parse(cached) as AppReleaseConfig);
    } catch {
      // ignore
    }

    try {
      return onSnapshot(
        doc(db, 'system_settings', 'app_release'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as AppReleaseConfig;
            try {
              localStorage.setItem(LOCAL_RELEASE_CACHE_KEY, JSON.stringify(data));
            } catch {
              // ignore
            }
            callback(data);
          } else {
            callback(DEFAULT_APP_RELEASE);
          }
        },
        (err) => {
          logFirestoreUpdateError(err, UpdateOpType.GET, 'system_settings/app_release');
        }
      );
    } catch {
      return () => {};
    }
  },
};
