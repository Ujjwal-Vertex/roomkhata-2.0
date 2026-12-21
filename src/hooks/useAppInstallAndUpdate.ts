import { useState, useEffect, useCallback, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';
import {
  APP_BUILD_ID,
  APP_VERSION,
} from '../lib/appVersion';
import {
  AppReleaseConfig,
  DEFAULT_APP_RELEASE,
  ServerVersionManifest,
  appUpdateService,
  compareVersions,
} from '../services/appUpdateService';

import { DEV_CLOUD_ORIGIN, getPreferredWebOrigin, hasCustomPublicServerOrigin } from '../services/apiBase';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const SEEN_BUILD_STORAGE_KEY = 'rk_seen_build_id';
const SEEN_REMOTE_RELEASE_KEY = 'rk_seen_remote_release_id';

export interface UseAppInstallAndUpdateOptions {
  enabledAutoPrompt?: boolean;
}

export function useAppInstallAndUpdate(options: UseAppInstallAndUpdateOptions = {}) {
  const { enabledAutoPrompt = true } = options;
  const enabledAutoPromptRef = useRef(enabledAutoPrompt);
  enabledAutoPromptRef.current = enabledAutoPrompt;
  // Install state (WebAPK / PWA / Native Capacitor / Direct APK)
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isNativeAndroid, setIsNativeAndroid] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroidBrowser, setIsAndroidBrowser] = useState(false);

  // Update state
  const [swNeedRefresh, setSwNeedRefresh] = useState(false);
  const [serverManifest, setServerManifest] =
    useState<ServerVersionManifest | null>(null);
  const [remoteRelease, setRemoteRelease] =
    useState<AppReleaseConfig>(DEFAULT_APP_RELEASE);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  // Modal visibility state
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);

  const updateSwFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(
    null
  );
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  const initialStartupCheckDoneRef = useRef(false);

  // Detect platform & install status
  useEffect(() => {
    const native = Capacitor.isNativePlatform();
    setIsNativeAndroid(native && Capacitor.getPlatform() === 'android');

    const standalone =
      native ||
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroidBrowser(/android/.test(ua) && !native);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setIsInstallModalOpen(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Register VitePWA Service Worker on web/PWA only (skip inside native Capacitor APK WebView)
  useEffect(() => {
    if (
      Capacitor.isNativePlatform() ||
      window.location.pathname.startsWith('/__') ||
      window.location.pathname.includes('__cookie_check')
    ) {
      return;
    }
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setSwNeedRefresh(true);
          if (enabledAutoPromptRef.current) {
            setIsUpdateModalOpen(true);
          }
        },
        onRegisteredSW(_swUrl, registration) {
          if (registration) {
            swRegRef.current = registration;
          }
        },
      });
      updateSwFnRef.current = updateSW;
    } catch (err) {
      console.warn('SW registration notice:', err);
    }
  }, []);

  // Check server manifest + service worker for newer code
  const checkForUpdates = useCallback(async (openModalOnResult = false) => {
    setIsCheckingUpdate(true);
    try {
      if (swRegRef.current) {
        await swRegRef.current.update().catch(() => {});
      } else if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          swRegRef.current = reg;
          await reg.update().catch(() => {});
        }
      }

      const [manifest, release] = await Promise.all([
        appUpdateService.fetchServerVersionManifest(),
        appUpdateService.getReleaseConfig(),
      ]);

      if (manifest) setServerManifest(manifest);
      setRemoteRelease(release);
      setLastCheckedAt(new Date().toISOString());

      const serverNewer =
        Boolean(manifest?.buildId && manifest.buildId > APP_BUILD_ID) ||
        Boolean(
          manifest?.version &&
            compareVersions(manifest.version, APP_VERSION) > 0
        );
      const firestoreNewer =
        compareVersions(release.version || APP_VERSION, APP_VERSION) > 0 ||
        Boolean(
          release.buildId &&
            release.buildId > APP_BUILD_ID &&
            release.updatedAt
        );

      if (openModalOnResult || (enabledAutoPromptRef.current && (serverNewer || firestoreNewer))) {
        setIsUpdateModalOpen(true);
      }

      return {
        hasUpdate: serverNewer || firestoreNewer || swNeedRefresh,
        manifest,
        release,
      };
    } finally {
      setIsCheckingUpdate(false);
    }
  }, [swNeedRefresh]);

  // Subscribe to real-time Firestore releases & auto-open What's New / Update Dialog on new developments
  useEffect(() => {
    const unsub = appUpdateService.subscribeReleaseConfig((config) => {
      setRemoteRelease(config);

      const isRemoteNewerVersion =
        compareVersions(config.version || APP_VERSION, APP_VERSION) > 0 ||
        (Boolean(config.buildId) &&
          config.buildId !== APP_BUILD_ID &&
          config.buildId > APP_BUILD_ID);

      if (isRemoteNewerVersion && enabledAutoPromptRef.current) {
        const seenRemote = localStorage.getItem(SEEN_REMOTE_RELEASE_KEY);
        if (seenRemote !== config.buildId || config.forcePrompt) {
          setIsUpdateModalOpen(true);
        }
      }
    });

    return () => unsub();
  }, []);

  // Auto-check on startup only for actual newer remote builds (avoid colliding with login/onboarding)
  useEffect(() => {
    if (initialStartupCheckDoneRef.current) return;
    initialStartupCheckDoneRef.current = true;

    const timer = window.setTimeout(async () => {
      const res = await checkForUpdates(false);
      if (res.hasUpdate && enabledAutoPromptRef.current) {
        const seenRemote = localStorage.getItem(SEEN_REMOTE_RELEASE_KEY);
        const targetBuild = res.release?.buildId || res.manifest?.buildId || '';
        if (!targetBuild || seenRemote !== targetBuild || res.release?.forcePrompt) {
          setIsUpdateModalOpen(true);
        }
      }
    }, 3200);

    // Background polling every 5 minutes
    const interval = window.setInterval(() => {
      checkForUpdates(false);
    }, 5 * 60 * 1000);

    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [checkForUpdates]);

  const hasServerOrSwUpdate =
    swNeedRefresh ||
    Boolean(serverManifest?.buildId && serverManifest.buildId > APP_BUILD_ID) ||
    Boolean(
      serverManifest?.version &&
        compareVersions(serverManifest.version, APP_VERSION) > 0
    ) ||
    compareVersions(remoteRelease.version || APP_VERSION, APP_VERSION) > 0 ||
    Boolean(
      remoteRelease.buildId &&
        remoteRelease.buildId > APP_BUILD_ID
    );

  const hasUpdateBadge = hasServerOrSwUpdate;

  const dismissUpdateModal = useCallback(() => {
    try {
      localStorage.setItem(SEEN_BUILD_STORAGE_KEY, APP_BUILD_ID);
      if (remoteRelease?.buildId) {
        localStorage.setItem(SEEN_REMOTE_RELEASE_KEY, remoteRelease.buildId);
      }
    } catch {
      // ignore
    }
    setIsUpdateModalOpen(false);
  }, [remoteRelease]);

  // One-click full app update: clears SW caches, activates newest SW, marks build seen, reloads cleanly
  const applyFullAppUpdate = useCallback(async () => {
    setIsApplyingUpdate(true);
    try {
      localStorage.setItem(SEEN_BUILD_STORAGE_KEY, APP_BUILD_ID);
      if (serverManifest?.buildId) {
        localStorage.setItem(SEEN_BUILD_STORAGE_KEY, serverManifest.buildId);
      }
      if (remoteRelease?.buildId) {
        localStorage.setItem(SEEN_REMOTE_RELEASE_KEY, remoteRelease.buildId);
      }

      if (updateSwFnRef.current && swNeedRefresh) {
        await updateSwFnRef.current(true);
        return;
      }

      if (swRegRef.current?.waiting) {
        swRegRef.current.waiting.postMessage({ type: 'SKIP_WAITING' });
      }

      // Unregister active service workers before clearing CacheStorage so Workbox never throws non-precached-url
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }

      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }

      // Brief delay so user sees completion feedback before reloading
      setTimeout(() => {
        window.location.reload();
      }, 450);
    } catch {
      window.location.reload();
    }
  }, [remoteRelease, serverManifest, swNeedRefresh]);

  const rawApkUrl =
    remoteRelease?.apkUrl?.trim() ||
    serverManifest?.apkUrl?.trim() ||
    DEFAULT_APP_RELEASE.apkUrl ||
    '/RoomKhata-latest.apk';
  const resolvedApkDownloadUrl =
    isNativeAndroid && rawApkUrl.startsWith('/')
      ? `${hasCustomPublicServerOrigin() ? getPreferredWebOrigin() : DEV_CLOUD_ORIGIN}${rawApkUrl}`
      : rawApkUrl;

  // One-click APK / App Install handler
  const triggerOneClickInstall = useCallback(async (): Promise<
    'apk_download' | 'native_prompt_accepted' | 'native_prompt_dismissed' | 'guide_opened'
  > => {
    const apkUrl = resolvedApkDownloadUrl;

    // 1. If a real hosted APK link is configured, download APK directly in 1 tap
    if (apkUrl) {
      const a = document.createElement('a');
      a.href = apkUrl;
      a.download = `RoomKhata-v${remoteRelease?.version || APP_VERSION}.apk`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setIsInstallModalOpen(true);
      return 'apk_download';
    }

    // 2. If Android Chrome / Chromium WebAPK prompt is ready, trigger native 1-click install immediately
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          setIsInstalled(true);
          setDeferredPrompt(null);
          return 'native_prompt_accepted';
        }
        return 'native_prompt_dismissed';
      } catch {
        setIsInstallModalOpen(true);
        return 'guide_opened';
      }
    }

    // 3. Fallback: open crisp iOS / Android APK & PWA Install Sheet
    setIsInstallModalOpen(true);
    return 'guide_opened';
  }, [deferredPrompt, remoteRelease, resolvedApkDownloadUrl]);

  return {
    // Platform & Install
    isInstalled,
    isNativeAndroid,
    isIOS,
    isAndroidBrowser,
    canOneClickNativeInstall: Boolean(deferredPrompt),
    apkDownloadUrl: resolvedApkDownloadUrl,
    apkSizeLabel:
      remoteRelease?.apkSizeLabel?.trim() ||
      serverManifest?.apkSizeLabel?.trim() ||
      DEFAULT_APP_RELEASE.apkSizeLabel ||
      '',
    triggerOneClickInstall,
    isInstallModalOpen,
    setIsInstallModalOpen,

    // Updates & What's New
    currentVersion: APP_VERSION,
    currentBuildId: APP_BUILD_ID,
    serverManifest,
    remoteRelease,
    swNeedRefresh,
    hasServerOrSwUpdate,
    hasUpdateBadge,
    isCheckingUpdate,
    isApplyingUpdate,
    lastCheckedAt,
    checkForUpdates,
    applyFullAppUpdate,
    isUpdateModalOpen,
    setIsUpdateModalOpen,
    dismissUpdateModal,
  };
}
