import { Capacitor } from '@capacitor/core';
import firebaseConfigJson from '../../firebase-applet-config.json';
import {
  addNativeAuthCallbackListener,
  consumePendingNativeAuthCallback,
  openNativeAuthTab,
  type NativeAuthCallbackPayload,
} from './appPermissions';

const PENDING_STATE_KEY = 'rk_native_google_state_v1';
const STATE_TTL_MS = 10 * 60 * 1000;
const ANDROID_BUNDLE_ID = 'com.roomkhata.app';
const FIREBASE_AUTH_HANDLER_PATH = '/__/auth/handler';

interface StoredState {
  state: string;
  sessionId?: string;
  exp: number;
}

function generateNonce(): string {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function getReversedOAuthClientId(): string {
  const clientId = (firebaseConfigJson.oAuthClientId || '').trim();
  if (!clientId) return '';
  return clientId.split('.').reverse().join('.');
}

export function savePendingNativeAuthState(state: string, sessionId?: string): void {
  const record: StoredState = {
    state,
    ...(sessionId ? { sessionId } : {}),
    exp: Date.now() + STATE_TTL_MS,
  };
  try {
    sessionStorage.setItem(PENDING_STATE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage errors
  }
  try {
    localStorage.setItem(PENDING_STATE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage errors
  }
}

export function clearPendingNativeAuthState(): void {
  try {
    sessionStorage.removeItem(PENDING_STATE_KEY);
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(PENDING_STATE_KEY);
  } catch {
    // ignore
  }
}

export function verifyAndConsumeNativeAuthSession(
  incomingState: string
): { sessionId: string } | null {
  let raw = '';
  try {
    raw = sessionStorage.getItem(PENDING_STATE_KEY) || localStorage.getItem(PENDING_STATE_KEY) || '';
  } catch {
    raw = '';
  }
  clearPendingNativeAuthState();
  if (!raw || !incomingState) return null;
  try {
    const parsed = JSON.parse(raw) as StoredState;
    if (!parsed.state || !parsed.exp || Date.now() > parsed.exp) return null;
    if (!constantTimeEqual(parsed.state, incomingState)) return null;
    return { sessionId: parsed.sessionId || '' };
  } catch {
    return null;
  }
}

export function verifyAndConsumeNativeAuthState(incomingState: string): boolean {
  return verifyAndConsumeNativeAuthSession(incomingState) !== null;
}

export function isNativeGoogleAuthRelayRequest(): boolean {
  if (typeof window === 'undefined' || Capacitor.isNativePlatform()) return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('rk_native_google_auth') === '1';
}

export function buildAndroidAuthReturnLinks(params: {
  state: string;
  idToken?: string;
  accessToken?: string;
  error?: string;
}): { intentUrl: string; schemeUrl: string } {
  const extras: string[] = [
    'scheme=roomkhata',
    'package=com.roomkhata.app',
    `S.state=${encodeURIComponent(params.state)}`,
  ];
  const frag = new URLSearchParams();
  frag.set('state', params.state);

  if (params.idToken) {
    extras.push(`S.idToken=${encodeURIComponent(params.idToken)}`);
    frag.set('idToken', params.idToken);
  }
  if (params.accessToken) {
    extras.push(`S.accessToken=${encodeURIComponent(params.accessToken)}`);
    frag.set('accessToken', params.accessToken);
  }
  if (params.error) {
    extras.push(`S.error=${encodeURIComponent(params.error)}`);
    frag.set('error', params.error);
  }

  return {
    intentUrl: `intent://auth#Intent;${extras.join(';')};end`,
    schemeUrl: `roomkhata://auth#${frag.toString()}`,
  };
}

export function isValidFirebaseAuthResponseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === firebaseConfigJson.authDomain.toLowerCase() &&
      parsed.pathname === FIREBASE_AUTH_HANDLER_PATH &&
      !parsed.username &&
      !parsed.password &&
      !parsed.port
    );
  } catch {
    return false;
  }
}

export function buildFirebaseNativeGoogleAuthUrl(state: string, sessionId: string): string {
  const handlerUrl = new URL(`https://${firebaseConfigJson.authDomain}${FIREBASE_AUTH_HANDLER_PATH}`);
  handlerUrl.searchParams.set('apiKey', firebaseConfigJson.apiKey);
  handlerUrl.searchParams.set('appName', '[DEFAULT]');
  handlerUrl.searchParams.set('authType', 'signInViaRedirect');
  handlerUrl.searchParams.set('providerId', 'google.com');
  handlerUrl.searchParams.set('scopes', 'openid,email,profile');
  handlerUrl.searchParams.set('customParameters', JSON.stringify({ prompt: 'select_account' }));
  handlerUrl.searchParams.set('sessionId', sessionId);
  handlerUrl.searchParams.set('eventId', state);
  handlerUrl.searchParams.set('ibi', ANDROID_BUNDLE_ID);
  handlerUrl.searchParams.set('clientId', firebaseConfigJson.oAuthClientId);
  handlerUrl.searchParams.set('appId', firebaseConfigJson.appId);
  handlerUrl.searchParams.set('appDisplayName', 'Room Khata');
  return handlerUrl.toString();
}

export async function launchNativeGoogleAuthInBrowser(): Promise<boolean> {
  const redirectScheme = getReversedOAuthClientId();
  if (!redirectScheme || !firebaseConfigJson.apiKey || !firebaseConfigJson.authDomain) {
    return false;
  }
  const state = generateNonce();
  const sessionId = generateNonce();
  savePendingNativeAuthState(state, sessionId);

  const handlerUrl = buildFirebaseNativeGoogleAuthUrl(state, sessionId);
  const opened = await openNativeAuthTab(handlerUrl, redirectScheme);
  if (!opened) {
    clearPendingNativeAuthState();
  }
  return opened;
}

export async function exchangeFirebaseAuthResponseUrl(
  authResponseUrl: string,
  sessionId: string
): Promise<{ idToken: string; accessToken: string }> {
  const cleanUrl = authResponseUrl.trim();
  if (!isValidFirebaseAuthResponseUrl(cleanUrl)) {
    const err = new Error('INVALID_AUTH_RESPONSE_URL') as Error & { code?: string };
    err.code = 'auth/invalid-credential';
    throw err;
  }
  if (!sessionId) {
    const err = new Error('MISSING_AUTH_SESSION_ID') as Error & { code?: string };
    err.code = 'auth/missing-session';
    throw err;
  }

  const endpoint = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${encodeURIComponent(
    firebaseConfigJson.apiKey
  )}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requestUri: cleanUrl,
      sessionId,
      returnSecureToken: true,
      returnIdpCredential: true,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    oauthIdToken?: string;
    oauthAccessToken?: string;
    needConfirmation?: boolean;
    error?: { message?: string };
  };

  if (!res.ok) {
    const msg = String(data?.error?.message || 'SIGN_IN_WITH_IDP_FAILED');
    const err = new Error(msg) as Error & { code?: string };
    if (msg.includes('EMAIL_EXISTS') || msg.includes('ACCOUNT_EXISTS_WITH_DIFFERENT_CREDENTIAL')) {
      err.code = 'auth/account-exists-with-different-credential';
    } else if (msg.includes('USER_DISABLED')) {
      err.code = 'auth/user-disabled';
    } else {
      err.code = 'auth/invalid-credential';
    }
    throw err;
  }

  const idToken = typeof data.oauthIdToken === 'string' ? data.oauthIdToken : '';
  const accessToken = typeof data.oauthAccessToken === 'string' ? data.oauthAccessToken : '';
  if (!idToken && !accessToken) {
    const err = new Error('MISSING_IDP_CREDENTIAL') as Error & { code?: string };
    err.code = data.needConfirmation
      ? 'auth/account-exists-with-different-credential'
      : 'auth/invalid-credential';
    throw err;
  }
  return { idToken, accessToken };
}

export async function subscribeNativeGoogleAuthCallback(
  onPayload: (payload: NativeAuthCallbackPayload) => void
): Promise<() => void> {
  let lastHandledSeq = 0;

  const dispatchOnce = (payload: NativeAuthCallbackPayload | null) => {
    if (!payload) return;
    if (
      !payload.state &&
      !payload.idToken &&
      !payload.accessToken &&
      !payload.authResponseUrl &&
      !payload.error
    ) {
      return;
    }
    const seq = typeof payload.seq === 'number' && payload.seq > 0 ? payload.seq : 0;
    if (seq > 0 && seq <= lastHandledSeq) {
      return;
    }
    if (seq > 0) {
      lastHandledSeq = seq;
    }
    onPayload(payload);
  };

  const remove = await addNativeAuthCallbackListener((payload) => {
    void consumePendingNativeAuthCallback().catch(() => {});
    dispatchOnce(payload);
  });

  const pending = await consumePendingNativeAuthCallback();
  if (pending) {
    dispatchOnce(pending);
  }

  return () => {
    if (remove) remove();
  };
}
