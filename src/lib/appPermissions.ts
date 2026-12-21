import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { checkBiometricCapability } from './biometricAuth';

export type AppPermissionState =
  | 'granted'
  | 'denied'
  | 'permanently_denied'
  | 'prompt'
  | 'unavailable';

export type AppPermissionKey =
  | 'microphone'
  | 'camera'
  | 'media'
  | 'notifications'
  | 'biometric';

export interface AppPermissionsStatus {
  microphone: AppPermissionState;
  camera: AppPermissionState;
  media: AppPermissionState;
  notifications: AppPermissionState;
  biometric: AppPermissionState;
  biometricLabel: string;
}

interface NativePermissionsResult {
  microphone: AppPermissionState;
  camera: AppPermissionState;
  media: AppPermissionState;
  notifications: AppPermissionState;
}

export interface NativeAuthCallbackPayload {
  state?: string;
  idToken?: string;
  accessToken?: string;
  authResponseUrl?: string;
  error?: string;
  seq?: number;
}

export interface NativeSpotifyFetchResult {
  status: number;
  finalUrl: string;
  body: string;
}

interface RoomKhataPermissionsPlugin {
  checkAll(): Promise<NativePermissionsResult>;
  requestAll(options?: { only?: Exclude<AppPermissionKey, 'biometric'> }): Promise<NativePermissionsResult>;
  openAppSettings(): Promise<void>;
  setSystemBars(options: { isDark: boolean; color: string }): Promise<void>;
  openExternalUrl(options: { url: string }): Promise<void>;
  openAuthTab(options: { url: string; redirectScheme: string }): Promise<void>;
  fetchSpotifyPage(options: { url: string }): Promise<NativeSpotifyFetchResult>;
  consumePendingAuthCallback(): Promise<NativeAuthCallbackPayload>;
  addListener(
    eventName: 'nativeAuthCallback',
    listenerFunc: (payload: NativeAuthCallbackPayload) => void
  ): Promise<PluginListenerHandle>;
}

const NativePermissions = registerPlugin<RoomKhataPermissionsPlugin>('RoomKhataPermissions');

export const PERMISSIONS_ONBOARDED_KEY = 'rk_permissions_onboarded_v1';

export function hasCompletedPermissionsOnboarding(): boolean {
  try {
    return localStorage.getItem(PERMISSIONS_ONBOARDED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markPermissionsOnboardingCompleted(): void {
  try {
    localStorage.setItem(PERMISSIONS_ONBOARDED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

async function queryWebPermission(name: 'microphone' | 'camera'): Promise<AppPermissionState> {
  if (typeof navigator === 'undefined') return 'unavailable';
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'unavailable';
  try {
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      const res = await navigator.permissions.query({ name: name as PermissionName });
      if (res.state === 'granted' || res.state === 'denied' || res.state === 'prompt') {
        return res.state;
      }
    }
  } catch {
    // Safari / Firefox / some WebViews don't support querying camera/microphone
  }
  return 'prompt';
}

function queryWebNotificationState(): AppPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unavailable';
  const p = Notification.permission;
  if (p === 'granted') return 'granted';
  if (p === 'denied') return 'denied';
  return 'prompt';
}

async function queryBiometricStatus(): Promise<{ state: AppPermissionState; label: string }> {
  try {
    const cap = await Promise.race([
      checkBiometricCapability(),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2000)),
    ]);
    if (!cap) return { state: 'unavailable', label: 'Biometric / PIN' };
    if (cap.hardwareAvailable) {
      return { state: 'granted', label: cap.label };
    }
    return { state: 'unavailable', label: cap.label || 'Not enrolled on device' };
  } catch {
    return { state: 'unavailable', label: 'Not enrolled on device' };
  }
}

export async function checkAllAppPermissions(): Promise<AppPermissionsStatus> {
  const bio = await queryBiometricStatus();

  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      const native = await NativePermissions.checkAll();
      return {
        microphone: native.microphone || 'prompt',
        camera: native.camera || 'prompt',
        media: native.media || 'prompt',
        notifications: native.notifications || 'prompt',
        biometric: bio.state,
        biometricLabel: bio.label,
      };
    } catch (err) {
      console.warn('Native checkAll permissions notice:', err);
    }
  }

  const [microphone, camera] = await Promise.all([
    queryWebPermission('microphone'),
    queryWebPermission('camera'),
  ]);

  return {
    microphone,
    camera,
    // Web browsers grant per-file access via native OS picker without a upfront storage permission
    media: 'granted',
    notifications: queryWebNotificationState(),
    biometric: bio.state,
    biometricLabel: bio.label,
  };
}

export async function requestAppPermissions(
  only?: Exclude<AppPermissionKey, 'biometric'>
): Promise<AppPermissionsStatus> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      const native = await NativePermissions.requestAll(only ? { only } : {});
      const bio = await queryBiometricStatus();
      return {
        microphone: native.microphone || 'prompt',
        camera: native.camera || 'prompt',
        media: native.media || 'prompt',
        notifications: native.notifications || 'prompt',
        biometric: bio.state,
        biometricLabel: bio.label,
      };
    } catch (err) {
      console.warn('Native requestAll permissions notice:', err);
      return checkAllAppPermissions();
    }
  }

  // Web / PWA: trigger browser permission prompts sequentially and stop tracks immediately
  const askAll = !only;

  if ((askAll || only === 'notifications') && typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // ignore denied/blocked notification prompt
      }
    }
  }

  if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
    if (askAll || only === 'microphone') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch {
        // user dismissed or mic unavailable
      }
    }
    if (askAll || only === 'camera') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch {
        // user dismissed or camera unavailable
      }
    }
  }

  return checkAllAppPermissions();
}

export async function openNativeAppSettings(): Promise<void> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      await NativePermissions.openAppSettings();
    } catch (err) {
      console.warn('Could not open Android app settings:', err);
    }
  }
}

export function areAllCorePermissionsGranted(status: AppPermissionsStatus): boolean {
  const core: AppPermissionState[] = [
    status.microphone,
    status.camera,
    status.media,
    status.notifications,
  ];
  return core.every((s) => s === 'granted' || s === 'unavailable');
}

export function syncNativeSystemBars(isDark: boolean, color: string): void {
  if (typeof document !== 'undefined') {
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', color);
    }
  }
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    void NativePermissions.setSystemBars({ isDark, color }).catch(() => {});
  }
}

export async function openExternalBrowserUrl(url: string): Promise<boolean> {
  const clean = url.trim();
  if (!/^https:\/\/[a-z0-9.-]+/i.test(clean) && !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(clean)) {
    return false;
  }
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      await NativePermissions.openExternalUrl({ url: clean });
      return true;
    } catch (err) {
      console.warn('Could not launch external browser via plugin:', err);
    }
  }
  if (typeof document !== 'undefined') {
    const a = document.createElement('a');
    a.href = clean;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  }
  return false;
}

export async function fetchNativeSpotifyPage(url: string): Promise<NativeSpotifyFetchResult | null> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return null;
  }
  try {
    return await NativePermissions.fetchSpotifyPage({ url });
  } catch (err) {
    console.warn('Native Spotify fetch notice:', err);
    return null;
  }
}

export async function openNativeAuthTab(url: string, redirectScheme: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return false;
  }
  const cleanUrl = url.trim();
  const cleanScheme = redirectScheme.trim();
  if (!cleanUrl.startsWith('https://') || !cleanScheme) {
    return false;
  }
  try {
    await NativePermissions.openAuthTab({ url: cleanUrl, redirectScheme: cleanScheme });
    return true;
  } catch (err) {
    console.warn('Could not launch native auth tab:', err);
    return false;
  }
}

export async function consumePendingNativeAuthCallback(): Promise<NativeAuthCallbackPayload | null> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return null;
  }
  try {
    const payload = await NativePermissions.consumePendingAuthCallback();
    if (
      payload &&
      (payload.idToken || payload.accessToken || payload.authResponseUrl || payload.error || payload.state)
    ) {
      return payload;
    }
    return null;
  } catch {
    return null;
  }
}

export async function addNativeAuthCallbackListener(
  cb: (payload: NativeAuthCallbackPayload) => void
): Promise<(() => void) | null> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return null;
  }
  try {
    const handle = await NativePermissions.addListener('nativeAuthCallback', cb);
    return () => {
      void handle.remove().catch(() => {});
    };
  } catch {
    return null;
  }
}
