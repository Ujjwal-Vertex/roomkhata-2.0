import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { getDoc, getDocFromServer, setDoc } from 'firebase/firestore';
import {
  adminService,
  DEFAULT_APP_CONFIG,
  DEFAULT_MAINTENANCE_CONFIG,
  MaintenanceConfig,
  SecurityLog,
  SystemAppConfig,
} from '../services/adminService';
import { applyBrowserBranding, resolveLogoUrl } from '../lib/appBranding';
import { triggerHaptic } from '../lib/haptics';
import { auth, db, doc, onAuthStateChanged } from '../lib/firebase';
import {
  ADMIN_OWNER_EMAIL,
  getRuntimePublicServerOrigin,
  isNativeOrBundledShell,
  isPublicDeployedOrigin,
  normalizeBaseOrigin,
  setRuntimePublicServerOrigin,
} from '../services/apiBase';

interface AdminContextType {
  isAdminLoggedIn: boolean;
  adminSession: { username: string; loggedInAt: string } | null;
  isMaintenanceActive: boolean;
  maintenanceConfig: MaintenanceConfig;
  appConfig: SystemAppConfig;
  resolvedLogoUrl: string;
  securityLogs: SecurityLog[];
  isPanelOpen: boolean;
  openAdminPanel: () => void;
  closeAdminPanel: () => void;
  loginAdmin: (
    user: string,
    pass: string,
    firebaseIdToken?: string
  ) => Promise<{ success: boolean; error?: string }>;
  logoutAdmin: () => void;
  setMaintenance: (
    active: boolean,
    title?: string,
    message?: string,
    estimatedTime?: string
  ) => Promise<void>;
  updateAppConfig: (partial: Partial<SystemAppConfig>) => Promise<SystemAppConfig>;
  resetAppConfig: () => Promise<SystemAppConfig>;
  clearSecurityLogs: () => Promise<void>;
  refreshLogs: () => Promise<void>;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(() => {
    return !!adminService.getStoredAdminSession();
  });
  const [adminSession, setAdminSession] = useState<{ username: string; loggedInAt: string } | null>(
    () => adminService.getStoredAdminSession()
  );
  const [isPanelOpen, setIsPanelOpen] = useState(false);

  const [maintenanceConfig, setMaintenanceConfig] = useState<MaintenanceConfig>(
    DEFAULT_MAINTENANCE_CONFIG
  );
  const [appConfig, setAppConfig] = useState<SystemAppConfig>(DEFAULT_APP_CONFIG);
  const [securityLogs, setSecurityLogs] = useState<SecurityLog[]>([]);

  // Verify stored admin session against server on mount
  useEffect(() => {
    const stored = adminService.getStoredAdminSession();
    if (!stored?.token) {
      if (isAdminLoggedIn) {
        adminService.clearStoredAdminSession();
        setIsAdminLoggedIn(false);
        setAdminSession(null);
      }
      return;
    }
    adminService.verifyStoredSessionWithServer(stored.token).then((valid) => {
      if (!valid) {
        adminService.clearStoredAdminSession();
        setIsAdminLoggedIn(false);
        setAdminSession(null);
      }
    });
  }, []);

  // 1. Subscribe to real-time maintenance config updates
  useEffect(() => {
    const unsubscribe = adminService.subscribeMaintenanceConfig((config) => {
      setMaintenanceConfig(config);
    });
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  // 2. Subscribe to real-time global app config (branding, logo, feature switches, announcements)
  const warmedPublicOriginRef = useRef<string>('');
  useEffect(() => {
    const pingWarmup = (origin: string) => {
      if (
        isNativeOrBundledShell() &&
        isPublicDeployedOrigin(origin) &&
        warmedPublicOriginRef.current !== origin
      ) {
        warmedPublicOriginRef.current = origin;
        void fetch(`${origin}/health`, {
          method: 'GET',
          mode: 'no-cors',
          cache: 'no-store',
        }).catch(() => {});
      }
    };

    // Immediate silent warm-up ping for the built-in live Render server
    pingWarmup(getRuntimePublicServerOrigin());

    const unsubscribe = adminService.subscribeAppConfig((config) => {
      setAppConfig(config);
      const nextOrigin = normalizeBaseOrigin(config.publicServerUrl || '');
      setRuntimePublicServerOrigin(nextOrigin);
      pingWarmup(getRuntimePublicServerOrigin());
    });
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  // 2b. Auto-sync live published URL to Firestore when the verified app owner signs in on a public deployment
  const syncedPublicOriginRef = useRef<string>('');
  useEffect(() => {
    if (isNativeOrBundledShell() || typeof window === 'undefined') return;
    const currentOrigin = normalizeBaseOrigin(window.location.origin);
    if (!isPublicDeployedOrigin(currentOrigin)) return;

    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (cancelled || !user) return;
      const email = (user.email || '').trim().toLowerCase();
      if (email !== ADMIN_OWNER_EMAIL || user.emailVerified !== true) return;
      if (syncedPublicOriginRef.current === currentOrigin) return;

      try {
        const healthRes = await fetch('/api/health', { cache: 'no-store' });
        if (!healthRes.ok || cancelled) return;
        const health = (await healthRes.json()) as { status?: string; aiConfigured?: boolean };
        if (health?.status !== 'ok' || health?.aiConfigured !== true || cancelled) return;

        const configRef = doc(db, 'system_settings', 'app_config');
        const snap = await getDocFromServer(configRef).catch(() => getDoc(configRef));
        if (cancelled) return;

        const existing = normalizeBaseOrigin(
          String(snap.exists() ? snap.data()?.publicServerUrl || '' : '')
        );
        setRuntimePublicServerOrigin(currentOrigin);
        if (existing === currentOrigin) {
          syncedPublicOriginRef.current = currentOrigin;
          return;
        }

        await setDoc(
          configRef,
          {
            publicServerUrl: currentOrigin,
            updatedAt: new Date().toISOString(),
            updatedBy: user.email || ADMIN_OWNER_EMAIL,
          },
          { merge: true }
        );
        if (!cancelled) {
          syncedPublicOriginRef.current = currentOrigin;
        }
      } catch {
        // Non-blocking: owner can still update the URL manually in Admin Control Portal
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // 3. Subscribe to real-time security logs
  useEffect(() => {
    if (!isAdminLoggedIn) return;
    const unsubscribe = adminService.subscribeSecurityLogs((logs) => {
      setSecurityLogs(logs);
    });
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [isAdminLoggedIn]);

  const resolvedLogoUrl = useMemo(
    () => resolveLogoUrl(appConfig.logoUrl, appConfig.logoPreset),
    [appConfig.logoUrl, appConfig.logoPreset]
  );

  // Keep browser tab title & favicon synced with global admin branding
  useEffect(() => {
    applyBrowserBranding(appConfig.appName, resolvedLogoUrl);
  }, [appConfig.appName, resolvedLogoUrl]);

  const openAdminPanel = () => {
    triggerHaptic('medium');
    setIsPanelOpen(true);
  };

  const closeAdminPanel = () => {
    triggerHaptic('light');
    setIsPanelOpen(false);
  };

  // Server-verified Admin login handler (credentials or verified Firebase Admin token)
  const loginAdmin = async (
    user: string,
    pass: string,
    firebaseIdToken?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const trimmedUser = user.trim();

    if (!firebaseIdToken && (!trimmedUser || !pass)) {
      await adminService.logLoginAttempt(
        trimmedUser || 'blank',
        'FAILED',
        'Empty username or password submitted'
      );
      triggerHaptic('error');
      return { success: false, error: 'Please enter both Admin username and password.' };
    }

    const authResult = await adminService.authenticateWithServer(
      firebaseIdToken
        ? { firebaseIdToken }
        : { username: trimmedUser, password: pass }
    );

    if (authResult.success && authResult.token) {
      const displayUser = authResult.username || trimmedUser || 'Admin';
      adminService.setStoredAdminSession(displayUser, authResult.token);
      setIsAdminLoggedIn(true);
      setAdminSession({ username: displayUser, loggedInAt: new Date().toISOString() });
      await adminService.logLoginAttempt(
        displayUser,
        'SUCCESS',
        'Successful administrative authentication'
      );
      triggerHaptic('success');
      return { success: true };
    }

    await adminService.logLoginAttempt(
      trimmedUser || 'firebase-token',
      'FAILED',
      authResult.error || 'Unauthorized admin login attempt'
    );
    triggerHaptic('error');
    return {
      success: false,
      error: authResult.error || 'Invalid Admin credentials. Attempt recorded in security audit.',
    };
  };

  const logoutAdmin = () => {
    adminService.clearStoredAdminSession();
    setIsAdminLoggedIn(false);
    setAdminSession(null);
    triggerHaptic('light');
  };

  const setMaintenance = async (
    active: boolean,
    title?: string,
    message?: string,
    estimatedTime?: string
  ) => {
    const updated = await adminService.setMaintenanceConfig({
      maintenanceActive: active,
      ...(title !== undefined && { maintenanceTitle: title }),
      ...(message !== undefined && { maintenanceMessage: message }),
      ...(estimatedTime !== undefined && { estimatedTime: estimatedTime }),
    });
    setMaintenanceConfig(updated);
    triggerHaptic(active ? 'warning' : 'success');
  };

  const updateAppConfig = async (partial: Partial<SystemAppConfig>) => {
    const updated = await adminService.saveAppConfig(partial);
    setAppConfig(updated);
    if (partial.publicServerUrl !== undefined) {
      setRuntimePublicServerOrigin(updated.publicServerUrl || '');
    }
    triggerHaptic('success');
    return updated;
  };

  const resetAppConfig = async () => {
    const reset = await adminService.resetAppConfig();
    setAppConfig(reset);
    setRuntimePublicServerOrigin('');
    triggerHaptic('medium');
    return reset;
  };

  const clearSecurityLogs = async () => {
    await adminService.clearSecurityLogs();
    setSecurityLogs([]);
    triggerHaptic('medium');
  };

  const refreshLogs = async () => {
    const logs = await adminService.getSecurityLogs();
    setSecurityLogs(logs);
    triggerHaptic('selection');
  };

  return (
    <AdminContext.Provider
      value={{
        isAdminLoggedIn,
        adminSession,
        isMaintenanceActive: maintenanceConfig.maintenanceActive,
        maintenanceConfig,
        appConfig,
        resolvedLogoUrl,
        securityLogs,
        isPanelOpen,
        openAdminPanel,
        closeAdminPanel,
        loginAdmin,
        logoutAdmin,
        setMaintenance,
        updateAppConfig,
        resetAppConfig,
        clearSecurityLogs,
        refreshLogs,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
};

export const useAdmin = () => {
  const context = useContext(AdminContext);
  if (!context) {
    throw new Error('useAdmin must be used within an AdminProvider');
  }
  return context;
};
