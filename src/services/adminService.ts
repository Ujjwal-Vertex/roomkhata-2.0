import {
  doc,
  getDoc,
  setDoc,
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  limit,
  onSnapshot,
  deleteDoc,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { sanitizeForFirestore } from '../lib/cleanData';
import { AppAccentTheme, AppLogoPresetId } from '../lib/appBranding';
import { isHtmlFallbackResponse, resolveApiUrls } from './apiBase';

export interface SecurityLog {
  id: string;
  timestamp: string;
  attemptedUsername: string;
  status: 'SUCCESS' | 'FAILED';
  reason: string;
  userAgent: string;
  ip?: string;
}

export interface MaintenanceConfig {
  maintenanceActive: boolean;
  maintenanceTitle: string;
  maintenanceMessage: string;
  estimatedTime: string;
  updatedAt: string;
  updatedBy: string;
}

export interface AppFeatureFlags {
  enableStories: boolean;
  enableMessenger: boolean;
  enableJobRegular: boolean;
  enableMess: boolean;
  enableGrocery: boolean;
  enableNotices: boolean;
  enablePersonalDues: boolean;
  enableReports: boolean;
  enforceBiometricOption: boolean;
}

export interface GlobalAnnouncementConfig {
  active: boolean;
  title: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'urgent';
  targetTab?: string;
}

export interface SystemAppConfig {
  appName: string;
  appTagline: string;
  developerCredit: string;
  logoUrl: string;
  logoPreset: AppLogoPresetId;
  accentTheme: AppAccentTheme;
  publicServerUrl?: string;
  announcement: GlobalAnnouncementConfig;
  featureFlags: AppFeatureFlags;
  updatedAt: string;
  updatedBy: string;
}

export interface AdminRoomSummary {
  id: string;
  roomId: string;
  name: string;
  ownerUid: string;
  memberCount: number;
  maxMembers: number;
  status: 'active' | 'closed';
  enableJobRegular?: boolean;
  enableMess?: boolean;
  createdAt?: string;
}

export interface AdminUserSummary {
  uid: string;
  name: string;
  email: string;
  currentRoomId?: string;
  createdAt?: string;
  photoURL?: string;
}

export const DEFAULT_MAINTENANCE_CONFIG: MaintenanceConfig = {
  maintenanceActive: false,
  maintenanceTitle: 'App is Under Maintenance / एप्लिकेशन में मेंटेनेंस कार्य चल रहा है',
  maintenanceMessage:
    'We are currently upgrading Room Khata systems and performance. Please check back in a few minutes. All your room data and khata records are completely safe.',
  estimatedTime: '15-20 minutes',
  updatedAt: new Date().toISOString(),
  updatedBy: 'system',
};

export const DEFAULT_FEATURE_FLAGS: AppFeatureFlags = {
  enableStories: true,
  enableMessenger: true,
  enableJobRegular: true,
  enableMess: true,
  enableGrocery: true,
  enableNotices: true,
  enablePersonalDues: true,
  enableReports: true,
  enforceBiometricOption: true,
};

export const DEFAULT_ANNOUNCEMENT: GlobalAnnouncementConfig = {
  active: false,
  title: '',
  message: '',
  tone: 'info',
  targetTab: '',
};

export const DEFAULT_APP_CONFIG: SystemAppConfig = {
  appName: 'RoomKhata',
  appTagline: 'Shared Living Ledger & Duty Tracker',
  developerCredit: 'Ujjawal',
  logoUrl: '',
  logoPreset: 'forest-ledger',
  accentTheme: 'emerald',
  publicServerUrl: 'https://roomkhata-euum.onrender.com',
  announcement: { ...DEFAULT_ANNOUNCEMENT },
  featureFlags: { ...DEFAULT_FEATURE_FLAGS },
  updatedAt: new Date().toISOString(),
  updatedBy: 'system',
};

const LOCAL_STORAGE_MAINTENANCE_KEY = 'rk_maintenance_config';
const LOCAL_STORAGE_APP_CONFIG_KEY = 'rk_system_app_config_v1';
const LOCAL_STORAGE_SECURITY_LOGS_KEY = 'rk_admin_security_logs';
const LOCAL_STORAGE_ADMIN_SESSION_KEY = 'rk_admin_session';

function normalizeAppConfig(raw: Partial<SystemAppConfig> | null | undefined): SystemAppConfig {
  const rawName = typeof raw?.appName === 'string' ? raw.appName.trim() : '';
  const normalizedAppName =
    !rawName || /^(room\s*khata)(\s*2\.0)?$/i.test(rawName)
      ? 'RoomKhata'
      : rawName.replace(/\s+2\.0$/i, '');
  return {
    ...DEFAULT_APP_CONFIG,
    ...(raw || {}),
    appName: normalizedAppName,
    announcement: {
      ...DEFAULT_ANNOUNCEMENT,
      ...(raw?.announcement || {}),
    },
    featureFlags: {
      ...DEFAULT_FEATURE_FLAGS,
      ...(raw?.featureFlags || {}),
    },
  };
}

const ADMIN_OWNER_EMAIL = 'ujjwalkumartripathi@gmail.com';

function isFirebaseAppAdmin(): boolean {
  const user = auth.currentUser;
  return Boolean(
    user &&
      user.email &&
      user.email.trim().toLowerCase() === ADMIN_OWNER_EMAIL &&
      user.emailVerified === true
  );
}

function logAdminFirestoreNotice(op: string, path: string, err: unknown) {
  console.warn(
    'Admin Firestore notice:',
    JSON.stringify({
      op,
      path,
      uid: auth.currentUser?.uid || null,
      error: err instanceof Error ? err.message : String(err),
    })
  );
}

async function fetchAdminApi(
  apiPath: string,
  init: RequestInit
): Promise<Response | null> {
  const urls = resolveApiUrls([apiPath]);
  let lastRes: Response | null = null;
  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    const isCrossOrigin =
      typeof window !== 'undefined' &&
      url.startsWith('http') &&
      !url.startsWith(window.location.origin);
    try {
      const res = await fetch(url, {
        ...init,
        credentials: isCrossOrigin ? 'omit' : 'same-origin',
        cache: 'no-store',
      });
      if (
        i < urls.length - 1 &&
        (res.status === 404 || res.status === 405 || isHtmlFallbackResponse(res))
      ) {
        lastRes = res;
        continue;
      }
      return res;
    } catch {
      // try next resolved URL
    }
  }
  return lastRes;
}

export const adminService = {
  async authenticateWithServer(params: {
    username?: string;
    password?: string;
    firebaseIdToken?: string;
  }): Promise<{
    success: boolean;
    token?: string;
    username?: string;
    error?: string;
  }> {
    try {
      const res = await fetchAdminApi('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (!res || isHtmlFallbackResponse(res)) {
        return {
          success: false,
          error: 'Unable to reach admin verification server from this device. Open in Chrome or check connection.',
        };
      }
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        username?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.token) {
        return {
          success: false,
          error: data.error || 'Administrative verification failed.',
        };
      }
      return {
        success: true,
        token: data.token,
        username: data.username || params.username?.trim() || 'Admin',
      };
    } catch {
      return {
        success: false,
        error: 'Unable to reach admin verification server. Please check connection.',
      };
    }
  },

  async verifyStoredSessionWithServer(token: string): Promise<boolean> {
    if (!token) return false;
    try {
      const res = await fetchAdminApi('/api/admin/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      return Boolean(res && res.ok && !isHtmlFallbackResponse(res));
    } catch {
      return false;
    }
  },

  // Log a security login attempt (Server logs + Firestore admin collection when Firebase Admin signed in)
  async logLoginAttempt(
    attemptedUsername: string,
    status: 'SUCCESS' | 'FAILED',
    reason: string
  ): Promise<void> {
    const userAgent =
      typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown';
    const timestamp = new Date().toISOString();

    const logEntry: Omit<SecurityLog, 'id'> = {
      timestamp,
      attemptedUsername: attemptedUsername.trim() || 'empty',
      status,
      reason,
      userAgent,
      ip: 'Client Browser',
    };

    try {
      const existingRaw = localStorage.getItem(LOCAL_STORAGE_SECURITY_LOGS_KEY);
      const existingLogs: SecurityLog[] = existingRaw ? JSON.parse(existingRaw) : [];
      const newLocalLog: SecurityLog = {
        ...logEntry,
        id: `local_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      };
      const updated = [newLocalLog, ...existingLogs].slice(0, 100);
      localStorage.setItem(LOCAL_STORAGE_SECURITY_LOGS_KEY, JSON.stringify(updated));
    } catch (err) {
      console.warn('Failed to save log to localStorage:', err);
    }

    if (isFirebaseAppAdmin()) {
      try {
        await addDoc(collection(db, 'admin_security_logs'), logEntry);
      } catch (err) {
        logAdminFirestoreNotice('write', 'admin_security_logs', err);
      }
    }
  },

  async getSecurityLogs(): Promise<SecurityLog[]> {
    const stored = this.getStoredAdminSession();
    if (stored?.token) {
      try {
        const res = await fetchAdminApi('/api/admin/logs', {
          headers: { Authorization: `Bearer ${stored.token}` },
        });
        if (res && res.ok && !isHtmlFallbackResponse(res)) {
          const data = (await res.json()) as { logs?: SecurityLog[] };
          if (Array.isArray(data.logs)) {
            return data.logs;
          }
        }
      } catch {
        // Fallback below
      }
    }

    if (isFirebaseAppAdmin()) {
      try {
        const q = query(
          collection(db, 'admin_security_logs'),
          orderBy('timestamp', 'desc'),
          limit(50)
        );
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          return snapshot.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SecurityLog, 'id'>),
          }));
        }
      } catch (err) {
        logAdminFirestoreNotice('list', 'admin_security_logs', err);
      }
    }

    try {
      const existingRaw = localStorage.getItem(LOCAL_STORAGE_SECURITY_LOGS_KEY);
      if (existingRaw) {
        return JSON.parse(existingRaw);
      }
    } catch {
      // ignore
    }

    return [];
  },

  async clearSecurityLogs(): Promise<void> {
    try {
      localStorage.removeItem(LOCAL_STORAGE_SECURITY_LOGS_KEY);
    } catch {
      // ignore
    }

    const stored = this.getStoredAdminSession();
    if (stored?.token) {
      try {
        await fetchAdminApi('/api/admin/logs', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${stored.token}` },
        });
      } catch {
        // ignore
      }
    }

    if (isFirebaseAppAdmin()) {
      try {
        const q = query(collection(db, 'admin_security_logs'), limit(100));
        const snap = await getDocs(q);
        await Promise.all(snap.docs.map((docSnap) => deleteDoc(docSnap.ref)));
      } catch (err) {
        logAdminFirestoreNotice('delete', 'admin_security_logs', err);
      }
    }
  },

  subscribeSecurityLogs(callback: (logs: SecurityLog[]) => void): () => void {
    const readLocalLogs = (): SecurityLog[] => {
      try {
        const raw = localStorage.getItem(LOCAL_STORAGE_SECURITY_LOGS_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    };

    if (!isFirebaseAppAdmin()) {
      callback(readLocalLogs());
      return () => {};
    }

    try {
      const q = query(
        collection(db, 'admin_security_logs'),
        orderBy('timestamp', 'desc'),
        limit(50)
      );
      return onSnapshot(
        q,
        (snap) => {
          if (!snap.empty) {
            const logs: SecurityLog[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<SecurityLog, 'id'>),
            }));
            callback(logs);
          } else {
            callback(readLocalLogs());
          }
        },
        (error) => {
          logAdminFirestoreNotice('snapshot', 'admin_security_logs', error);
          callback(readLocalLogs());
        }
      );
    } catch {
      callback(readLocalLogs());
      return () => {};
    }
  },

  // Maintenance Configuration
  async getMaintenanceConfig(): Promise<MaintenanceConfig> {
    try {
      const snap = await getDoc(doc(db, 'system_settings', 'maintenance'));
      if (snap.exists()) {
        const data = snap.data() as MaintenanceConfig;
        localStorage.setItem(LOCAL_STORAGE_MAINTENANCE_KEY, JSON.stringify(data));
        return data;
      }
    } catch (err) {
      logAdminFirestoreNotice('get', 'system_settings/maintenance', err);
    }

    try {
      const local = localStorage.getItem(LOCAL_STORAGE_MAINTENANCE_KEY);
      if (local) return JSON.parse(local);
    } catch {
      // ignore
    }

    return DEFAULT_MAINTENANCE_CONFIG;
  },

  async setMaintenanceConfig(config: Partial<MaintenanceConfig>): Promise<MaintenanceConfig> {
    const current = await this.getMaintenanceConfig();
    const updated = sanitizeForFirestore<MaintenanceConfig>({
      ...current,
      ...config,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.currentUser?.email || 'admin',
    });

    try {
      localStorage.setItem(LOCAL_STORAGE_MAINTENANCE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }

    try {
      await setDoc(doc(db, 'system_settings', 'maintenance'), updated, { merge: true });
    } catch (err) {
      logAdminFirestoreNotice('write', 'system_settings/maintenance', err);
    }

    return updated;
  },

  subscribeMaintenanceConfig(callback: (config: MaintenanceConfig) => void): () => void {
    try {
      const local = localStorage.getItem(LOCAL_STORAGE_MAINTENANCE_KEY);
      if (local) callback(JSON.parse(local));
    } catch {
      // ignore
    }

    try {
      return onSnapshot(
        doc(db, 'system_settings', 'maintenance'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as MaintenanceConfig;
            localStorage.setItem(LOCAL_STORAGE_MAINTENANCE_KEY, JSON.stringify(data));
            callback(data);
          } else {
            callback(DEFAULT_MAINTENANCE_CONFIG);
          }
        },
        (error) => {
          logAdminFirestoreNotice('snapshot', 'system_settings/maintenance', error);
          const local = localStorage.getItem(LOCAL_STORAGE_MAINTENANCE_KEY);
          callback(local ? JSON.parse(local) : DEFAULT_MAINTENANCE_CONFIG);
        }
      );
    } catch {
      return () => {};
    }
  },

  // Global App Control Config (Logo, Branding, Feature Flags, Broadcast Banner)
  async getAppConfig(): Promise<SystemAppConfig> {
    try {
      const snap = await getDoc(doc(db, 'system_settings', 'app_config'));
      if (snap.exists()) {
        const normalized = normalizeAppConfig(snap.data() as Partial<SystemAppConfig>);
        localStorage.setItem(LOCAL_STORAGE_APP_CONFIG_KEY, JSON.stringify(normalized));
        return normalized;
      }
    } catch (err) {
      logAdminFirestoreNotice('get', 'system_settings/app_config', err);
    }

    try {
      const local = localStorage.getItem(LOCAL_STORAGE_APP_CONFIG_KEY);
      if (local) return normalizeAppConfig(JSON.parse(local));
    } catch {
      // ignore
    }

    return DEFAULT_APP_CONFIG;
  },

  async saveAppConfig(partial: Partial<SystemAppConfig>): Promise<SystemAppConfig> {
    const current = await this.getAppConfig();
    const merged = normalizeAppConfig({
      ...current,
      ...partial,
      announcement: partial.announcement
        ? { ...current.announcement, ...partial.announcement }
        : current.announcement,
      featureFlags: partial.featureFlags
        ? { ...current.featureFlags, ...partial.featureFlags }
        : current.featureFlags,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.currentUser?.email || 'admin',
    });

    const sanitized = sanitizeForFirestore<SystemAppConfig>(merged);

    try {
      localStorage.setItem(LOCAL_STORAGE_APP_CONFIG_KEY, JSON.stringify(sanitized));
    } catch {
      // ignore
    }

    try {
      await setDoc(doc(db, 'system_settings', 'app_config'), sanitized, { merge: true });
    } catch (err) {
      logAdminFirestoreNotice('write', 'system_settings/app_config', err);
    }

    return sanitized;
  },

  async resetAppConfig(): Promise<SystemAppConfig> {
    const resetDoc = sanitizeForFirestore<SystemAppConfig>({
      ...DEFAULT_APP_CONFIG,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.currentUser?.email || 'admin',
    });

    try {
      localStorage.setItem(LOCAL_STORAGE_APP_CONFIG_KEY, JSON.stringify(resetDoc));
    } catch {
      // ignore
    }

    try {
      await setDoc(doc(db, 'system_settings', 'app_config'), resetDoc);
    } catch (err) {
      logAdminFirestoreNotice('write', 'system_settings/app_config', err);
    }

    return resetDoc;
  },

  subscribeAppConfig(callback: (config: SystemAppConfig) => void): () => void {
    try {
      const local = localStorage.getItem(LOCAL_STORAGE_APP_CONFIG_KEY);
      if (local) callback(normalizeAppConfig(JSON.parse(local)));
    } catch {
      // ignore
    }

    try {
      return onSnapshot(
        doc(db, 'system_settings', 'app_config'),
        (snap) => {
          if (snap.exists()) {
            const normalized = normalizeAppConfig(snap.data() as Partial<SystemAppConfig>);
            try {
              localStorage.setItem(LOCAL_STORAGE_APP_CONFIG_KEY, JSON.stringify(normalized));
            } catch {
              // ignore
            }
            callback(normalized);
          } else {
            callback(DEFAULT_APP_CONFIG);
          }
        },
        (error) => {
          logAdminFirestoreNotice('snapshot', 'system_settings/app_config', error);
          try {
            const local = localStorage.getItem(LOCAL_STORAGE_APP_CONFIG_KEY);
            callback(local ? normalizeAppConfig(JSON.parse(local)) : DEFAULT_APP_CONFIG);
          } catch {
            callback(DEFAULT_APP_CONFIG);
          }
        }
      );
    } catch {
      return () => {};
    }
  },

  // Live Rooms & Users Explorer for Admin Control Dashboard
  async getAllRoomsSummary(): Promise<AdminRoomSummary[]> {
    if (!isFirebaseAppAdmin()) {
      return [];
    }
    try {
      const snap = await getDocs(query(collection(db, 'rooms'), limit(100)));
      return snap.docs.map((d) => {
        const data = d.data() as Record<string, any>;
        return {
          id: d.id,
          roomId: String(data.roomId || d.id),
          name: String(data.name || 'Unnamed Room'),
          ownerUid: String(data.ownerUid || ''),
          memberCount: Number(data.memberCount || 0),
          maxMembers: Number(data.maxMembers || 8),
          status: data.status === 'closed' ? 'closed' : 'active',
          enableJobRegular: data.enableJobRegular !== false,
          enableMess: data.enableMess !== false,
          createdAt: data.createdAt ? String(data.createdAt) : undefined,
        };
      });
    } catch (err) {
      logAdminFirestoreNotice('list', 'rooms', err);
      return [];
    }
  },

  async getAllUsersSummary(): Promise<AdminUserSummary[]> {
    if (!isFirebaseAppAdmin()) {
      return [];
    }
    try {
      const snap = await getDocs(query(collection(db, 'users'), limit(150)));
      return snap.docs.map((d) => {
        const data = d.data() as Record<string, any>;
        return {
          uid: String(data.uid || d.id),
          name: String(data.name || 'Member'),
          email: String(data.email || ''),
          currentRoomId: data.currentRoomId ? String(data.currentRoomId) : undefined,
          createdAt: data.createdAt ? String(data.createdAt) : undefined,
          photoURL: data.photoURL ? String(data.photoURL) : undefined,
        };
      });
    } catch (err) {
      logAdminFirestoreNotice('list', 'users', err);
      return [];
    }
  },

  // Local Admin Session Storage
  getStoredAdminSession(): { username: string; loggedInAt: string; token?: string } | null {
    try {
      const raw = sessionStorage.getItem(LOCAL_STORAGE_ADMIN_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { username?: string; loggedInAt?: string; token?: string };
        if (parsed && parsed.username && parsed.token) {
          return {
            username: parsed.username,
            loggedInAt: parsed.loggedInAt || new Date().toISOString(),
            token: parsed.token,
          };
        }
      }
    } catch {
      // ignore
    }
    return null;
  },

  setStoredAdminSession(username: string, token: string): void {
    try {
      const session = { username, token, loggedInAt: new Date().toISOString() };
      sessionStorage.setItem(LOCAL_STORAGE_ADMIN_SESSION_KEY, JSON.stringify(session));
    } catch {
      // ignore
    }
  },

  clearStoredAdminSession(): void {
    try {
      sessionStorage.removeItem(LOCAL_STORAGE_ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
  },
};
