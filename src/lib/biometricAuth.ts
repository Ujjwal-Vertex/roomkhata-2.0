import { Capacitor } from '@capacitor/core';
import {
  NativeBiometric,
  BiometryType,
  BiometricAuthError,
  type AvailableResult,
} from '@capgo/capacitor-native-biometric';

export type BiometricMethodKind = 'face' | 'fingerprint' | 'multiple' | 'passcode' | 'none';

export interface BiometricCapability {
  isNative: boolean;
  hardwareAvailable: boolean;
  webAuthnAvailable: boolean;
  deviceIsSecure: boolean;
  biometryType: BiometryType;
  methodKind: BiometricMethodKind;
  label: string;
  nativeErrorCode?: BiometricAuthError;
}

export type BiometricPreferenceMode = 'auto' | 'enabled' | 'disabled';

export interface BiometricLockSettings {
  mode: BiometricPreferenceMode;
  relockOnBackground: boolean;
  relockGraceSeconds: number;
  pinHash: string | null;
  webCredentialId: string | null;
}

const SETTINGS_STORAGE_KEY = 'roomkhata_biometric_lock_v1';

const DEFAULT_SETTINGS: BiometricLockSettings = {
  mode: 'auto',
  relockOnBackground: true,
  relockGraceSeconds: 30,
  pinHash: null,
  webCredentialId: null,
};

export function getBiometricSettings(): BiometricLockSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      mode:
        parsed.mode === 'enabled' || parsed.mode === 'disabled' || parsed.mode === 'auto'
          ? parsed.mode
          : 'auto',
      relockOnBackground:
        typeof parsed.relockOnBackground === 'boolean' ? parsed.relockOnBackground : true,
      relockGraceSeconds:
        typeof parsed.relockGraceSeconds === 'number' ? parsed.relockGraceSeconds : 30,
      pinHash: typeof parsed.pinHash === 'string' ? parsed.pinHash : null,
      webCredentialId: typeof parsed.webCredentialId === 'string' ? parsed.webCredentialId : null,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveBiometricSettings(
  updater: Partial<BiometricLockSettings> | ((prev: BiometricLockSettings) => BiometricLockSettings)
): BiometricLockSettings {
  const prev = getBiometricSettings();
  const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota failures
  }
  return next;
}

export function mapBiometryKindAndLabel(biometryType: BiometryType): {
  kind: BiometricMethodKind;
  label: string;
} {
  switch (biometryType) {
    case BiometryType.FACE_ID:
      return { kind: 'face', label: 'Face ID' };
    case BiometryType.FACE_AUTHENTICATION:
      return { kind: 'face', label: 'Face Unlock' };
    case BiometryType.TOUCH_ID:
      return { kind: 'fingerprint', label: 'Touch ID' };
    case BiometryType.FINGERPRINT:
      return { kind: 'fingerprint', label: 'Fingerprint' };
    case BiometryType.IRIS_AUTHENTICATION:
      return { kind: 'face', label: 'Iris & Biometrics' };
    case BiometryType.MULTIPLE:
      return { kind: 'multiple', label: 'Face ID / Fingerprint' };
    case BiometryType.DEVICE_CREDENTIAL:
      return { kind: 'passcode', label: 'Device Passcode' };
    case BiometryType.NONE:
    default:
      return { kind: 'none', label: 'Biometrics Unavailable' };
  }
}

export async function checkBiometricCapability(): Promise<BiometricCapability> {
  const isNative = Capacitor.isNativePlatform();

  if (isNative) {
    try {
      const res: AvailableResult = await NativeBiometric.isAvailable({
        useFallback: true,
        preferMultipleBiometryType: true,
      });
      const mapped = mapBiometryKindAndLabel(res.biometryType);
      return {
        isNative: true,
        hardwareAvailable: res.isAvailable,
        webAuthnAvailable: false,
        deviceIsSecure: res.deviceIsSecure,
        biometryType: res.biometryType,
        methodKind: mapped.kind,
        label: res.isAvailable ? mapped.label : 'Biometrics Not Enrolled',
        nativeErrorCode: res.errorCode,
      };
    } catch {
      return {
        isNative: true,
        hardwareAvailable: false,
        webAuthnAvailable: false,
        deviceIsSecure: false,
        biometryType: BiometryType.NONE,
        methodKind: 'none',
        label: 'Biometrics Unavailable',
      };
    }
  }

  // Web / PWA fallback check for platform biometric authenticator (Touch ID / Windows Hello / Android Chrome)
  let webAuthnAvailable = false;
  try {
    if (
      typeof window !== 'undefined' &&
      window.isSecureContext &&
      'PublicKeyCredential' in window &&
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
    ) {
      webAuthnAvailable =
        await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
  } catch {
    webAuthnAvailable = false;
  }

  return {
    isNative: false,
    hardwareAvailable: webAuthnAvailable,
    webAuthnAvailable,
    deviceIsSecure: webAuthnAvailable,
    biometryType: webAuthnAvailable ? BiometryType.MULTIPLE : BiometryType.NONE,
    methodKind: webAuthnAvailable ? 'multiple' : 'passcode',
    label: webAuthnAvailable ? 'Device Biometrics' : '4-Digit Security PIN',
  };
}

/**
 * Determines whether the startup lock screen should engage.
 * - On Native Capacitor (Android/iOS): Active automatically when biometrics are available unless user disabled it.
 * - On Web/PWA: Active when user explicitly enabled Biometric/PIN Lock.
 */
export function shouldLockOnStartup(
  capability: BiometricCapability,
  settings: BiometricLockSettings
): boolean {
  if (settings.mode === 'disabled') return false;
  if (settings.mode === 'enabled') {
    return capability.hardwareAvailable || Boolean(settings.pinHash);
  }
  // 'auto': automatically engage on native devices that have enrolled biometrics
  return capability.isNative && capability.hardwareAvailable;
}

export async function subscribeBiometryChange(
  onChange: (cap: BiometricCapability) => void
): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) return () => {};
  try {
    const handle = await NativeBiometric.addListener('biometryChange', (res) => {
      const mapped = mapBiometryKindAndLabel(res.biometryType);
      onChange({
        isNative: true,
        hardwareAvailable: res.isAvailable,
        webAuthnAvailable: false,
        deviceIsSecure: res.deviceIsSecure,
        biometryType: res.biometryType,
        methodKind: mapped.kind,
        label: res.isAvailable ? mapped.label : 'Biometrics Not Enrolled',
        nativeErrorCode: res.errorCode,
      });
    });
    return () => {
      handle.remove().catch(() => {});
    };
  } catch {
    return () => {};
  }
}

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(base64url: string): ArrayBuffer {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function getRandomBytes(length: number): Uint8Array<ArrayBuffer> {
  const arr = new Uint8Array(new ArrayBuffer(length));
  crypto.getRandomValues(arr);
  return arr;
}

export interface BiometricVerifyResult {
  success: boolean;
  cancelled?: boolean;
  fallbackRequested?: boolean;
  errorMessage?: string;
}

function mapNativeError(err: any): BiometricVerifyResult {
  const rawCode = err?.code !== undefined ? Number(err.code) : undefined;
  const msg = String(err?.message || '').toLowerCase();

  if (
    rawCode === BiometricAuthError.USER_CANCEL ||
    rawCode === BiometricAuthError.SYSTEM_CANCEL ||
    rawCode === BiometricAuthError.APP_CANCEL ||
    msg.includes('cancel')
  ) {
    return {
      success: false,
      cancelled: true,
      errorMessage: 'Authentication cancelled. Tap below to try again.',
    };
  }

  if (rawCode === BiometricAuthError.USER_FALLBACK) {
    return {
      success: false,
      fallbackRequested: true,
      errorMessage: 'Use your backup PIN to unlock Room Khata.',
    };
  }

  if (
    rawCode === BiometricAuthError.USER_LOCKOUT ||
    rawCode === BiometricAuthError.USER_TEMPORARY_LOCKOUT
  ) {
    return {
      success: false,
      errorMessage: 'Too many failed attempts. Wait 30 seconds or use your backup PIN.',
    };
  }

  if (
    rawCode === BiometricAuthError.BIOMETRICS_NOT_ENROLLED ||
    rawCode === BiometricAuthError.PASSCODE_NOT_SET
  ) {
    return {
      success: false,
      errorMessage: 'No Face ID or Fingerprint is enrolled in device settings.',
    };
  }

  if (rawCode === BiometricAuthError.AUTHENTICATION_FAILED) {
    return {
      success: false,
      errorMessage: 'Biometric not recognized. Please try again.',
    };
  }

  return {
    success: false,
    errorMessage: err?.message || 'Unable to verify identity. Please try again.',
  };
}

export async function authenticateWithBiometrics(options?: {
  userLabel?: string;
  reason?: string;
}): Promise<BiometricVerifyResult> {
  if (Capacitor.isNativePlatform()) {
    try {
      await NativeBiometric.verifyIdentity({
        reason: options?.reason || 'Unlock Room Khata with Face ID or Fingerprint',
        title: 'Unlock Room Khata',
        subtitle: 'Biometric security verification',
        description: 'Confirm your identity to open shared expenses and ledger',
        negativeButtonText: 'Cancel',
        useFallback: true,
        fallbackTitle: 'Use Passcode',
        maxAttempts: 3,
      });
      return { success: true };
    } catch (err: any) {
      return mapNativeError(err);
    }
  }

  // WebAuthn platform authenticator flow on modern browsers (Safari Touch ID, Chrome Fingerprint, Windows Hello)
  try {
    if (!window.PublicKeyCredential || !navigator.credentials) {
      return {
        success: false,
        errorMessage: 'Biometric hardware prompt is unavailable in this browser. Use your 4-digit PIN.',
      };
    }

    const settings = getBiometricSettings();
    let credentialId = settings.webCredentialId;

    if (!credentialId) {
      const challenge = getRandomBytes(32);
      const userId = getRandomBytes(16);
      const created = (await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: 'Room Khata', id: window.location.hostname },
          user: {
            id: userId,
            name: options?.userLabel || 'roomkhata-member',
            displayName: options?.userLabel || 'Room Khata Member',
          },
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 },
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
            residentKey: 'preferred',
          },
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (!created) {
        return { success: false, cancelled: true, errorMessage: 'Biometric setup was cancelled.' };
      }

      credentialId = bufferToBase64Url(created.rawId);
      saveBiometricSettings({ webCredentialId: credentialId });
      return { success: true };
    }

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: getRandomBytes(32),
        allowCredentials: [
          {
            type: 'public-key',
            id: base64UrlToBuffer(credentialId),
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });

    if (assertion) {
      return { success: true };
    }
    return { success: false, cancelled: true, errorMessage: 'Verification cancelled.' };
  } catch (err: any) {
    const name = String(err?.name || '');
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return {
        success: false,
        cancelled: true,
        errorMessage: 'Biometric verification cancelled or timed out. Use PIN or retry.',
      };
    }
    return {
      success: false,
      errorMessage:
        'Browser biometric verification is blocked in this embedded window. Use your 4-digit PIN or open on your mobile app.',
    };
  }
}

export async function hashPin(pin: string): Promise<string> {
  const salted = `roomkhata-pin-v1:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(salted);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic digest for non-secure local environments
  let h = 2166136261;
  for (let i = 0; i < salted.length; i++) {
    h ^= salted.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

export async function verifyBackupPin(pin: string): Promise<boolean> {
  const settings = getBiometricSettings();
  if (!settings.pinHash) return false;
  const candidate = await hashPin(pin);
  return candidate === settings.pinHash;
}
