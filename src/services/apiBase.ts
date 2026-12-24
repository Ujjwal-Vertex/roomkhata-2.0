/**
 * Cross-device API endpoint resolver for Ask Sky AI, Live Calls & Music.
 * Works across Dev, Shared Preview, Published Cloud Run, Mobile Browsers, PWAs, and Android APKs.
 */

export const ADMIN_OWNER_EMAIL = 'ujjwalkumartripathi@gmail.com';
export const PRIMARY_CLOUD_ORIGIN =
  'https://ais-pre-ukhzdnp7nxkjmgq6zwzil7-119083908224.asia-southeast1.run.app';
export const DEV_CLOUD_ORIGIN =
  'https://ais-dev-ukhzdnp7nxkjmgq6zwzil7-119083908224.asia-southeast1.run.app';

export const DEFAULT_PUBLIC_SERVER_ORIGIN = 'https://roomkhata-euum.onrender.com';

const KNOWN_CLOUD_ORIGINS = [PRIMARY_CLOUD_ORIGIN, DEV_CLOUD_ORIGIN];
const REMOTE_SERVER_CACHE_KEY = 'rk_runtime_public_server_origin_v1';

let cachedWorkingOriginPrefix: string | null = null;
let runtimePublicServerOrigin: string = loadCachedPublicServerOrigin() || DEFAULT_PUBLIC_SERVER_ORIGIN;

export function normalizeBaseOrigin(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim().replace(/\/+$/, '').replace(/\/api$/i, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if ((!isHttps && !isLocalHttp) || parsed.username || parsed.password) {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

export function isPublicDeployedOrigin(raw?: string): boolean {
  const normalized = normalizeBaseOrigin(raw);
  if (!normalized) return false;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '[::1]' ||
      host.startsWith('ais-dev-') ||
      host.startsWith('ais-pre-') ||
      host.startsWith('ais-shared-') ||
      host.startsWith('ais-mob-')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function loadCachedPublicServerOrigin(): string {
  if (typeof window === 'undefined') return '';
  try {
    const cached = normalizeBaseOrigin(localStorage.getItem(REMOTE_SERVER_CACHE_KEY) || '');
    return isPublicDeployedOrigin(cached) ? cached : '';
  } catch {
    return '';
  }
}

export function setRuntimePublicServerOrigin(raw?: string): void {
  const normalized = normalizeBaseOrigin(raw);
  const customOrigin = isPublicDeployedOrigin(normalized) ? normalized : '';
  const effectiveOrigin = customOrigin || DEFAULT_PUBLIC_SERVER_ORIGIN;
  if (effectiveOrigin === runtimePublicServerOrigin) return;
  runtimePublicServerOrigin = effectiveOrigin;
  cachedWorkingOriginPrefix = null;
  if (typeof window !== 'undefined') {
    try {
      if (customOrigin) {
        localStorage.setItem(REMOTE_SERVER_CACHE_KEY, customOrigin);
      } else {
        localStorage.removeItem(REMOTE_SERVER_CACHE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }
}

export function getRuntimePublicServerOrigin(): string {
  return runtimePublicServerOrigin;
}

export function getPreferredWebOrigin(preferDevForOwner = false): string {
  const runtimeOrEnv =
    runtimePublicServerOrigin ||
    normalizeBaseOrigin(import.meta.env.VITE_API_BASE_URL as string | undefined);
  if (isPublicDeployedOrigin(runtimeOrEnv)) {
    return runtimeOrEnv;
  }
  const appUrl = normalizeBaseOrigin(import.meta.env.VITE_APP_URL as string | undefined);
  if (isPublicDeployedOrigin(appUrl)) {
    return appUrl;
  }
  if (preferDevForOwner) {
    return DEV_CLOUD_ORIGIN;
  }
  return PRIMARY_CLOUD_ORIGIN;
}

export function hasCustomPublicServerOrigin(): boolean {
  const configured =
    runtimePublicServerOrigin ||
    normalizeBaseOrigin(import.meta.env.VITE_API_BASE_URL as string | undefined) ||
    normalizeBaseOrigin(import.meta.env.VITE_APP_URL as string | undefined);
  return isPublicDeployedOrigin(configured);
}

export function isSleepableFreeHost(raw?: string): boolean {
  const normalized = normalizeBaseOrigin(
    raw ||
      runtimePublicServerOrigin ||
      (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
      (import.meta.env.VITE_APP_URL as string | undefined)
  );
  if (!normalized) return false;
  try {
    const host = new URL(normalized).hostname.toLowerCase();
    return (
      host.endsWith('.onrender.com') ||
      host.endsWith('.koyeb.app') ||
      host.endsWith('.hf.space')
    );
  } catch {
    return false;
  }
}

export function isNativeOrBundledShell(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  const host = window.location.hostname;
  const port = window.location.port;

  if (proto === 'capacitor:' || proto === 'ionic:' || proto === 'file:') {
    return true;
  }

  // Capacitor Android serves bundled assets from https://localhost (no port) or http://localhost (no port)
  if ((host === 'localhost' || host === '127.0.0.1') && port !== '3000') {
    return true;
  }

  return false;
}

export function resolveApiUrls(apiPaths: string[]): string[] {
  const cleanPaths = apiPaths.map((p) => (p.startsWith('/') ? p : `/${p}`));
  const envBase = normalizeBaseOrigin(import.meta.env.VITE_API_BASE_URL as string | undefined);
  const appUrlBase = normalizeBaseOrigin(import.meta.env.VITE_APP_URL as string | undefined);
  const currentOrigin =
    typeof window !== 'undefined' && window.location.origin ? window.location.origin : '';

  const nativeShell = isNativeOrBundledShell();
  const urls: string[] = [];

  // 0. Instant hit: previously verified working prefix on this device/session
  if (cachedWorkingOriginPrefix !== null) {
    for (const p of cleanPaths) {
      urls.push(`${cachedWorkingOriginPrefix}${p}`);
    }
  }

  // 1. Primary: Same-origin relative path on web/PWA/desktop/mobile browsers
  if (!nativeShell) {
    for (const p of cleanPaths) {
      urls.push(p);
    }
  }

  // 2. Runtime public server URL synced from Firestore admin config (lets APK unlock AI after publish without rebuild)
  if (runtimePublicServerOrigin && runtimePublicServerOrigin !== currentOrigin) {
    for (const p of cleanPaths) {
      urls.push(`${runtimePublicServerOrigin}${p}`);
    }
  }

  // 3. Explicit configured build-time API base
  if (envBase && envBase !== currentOrigin) {
    for (const p of cleanPaths) {
      urls.push(`${envBase}${p}`);
    }
  }

  const customPublic = hasCustomPublicServerOrigin();

  // 4. Build-time APP_URL base (skip preview URLs once a live public server is configured)
  if (
    appUrlBase &&
    appUrlBase.startsWith('http') &&
    appUrlBase !== currentOrigin &&
    (!customPublic || isPublicDeployedOrigin(appUrlBase))
  ) {
    for (const p of cleanPaths) {
      urls.push(`${appUrlBase}${p}`);
    }
  }

  // 5. Fallback Cloud Run origins only when no dedicated public server is configured
  if (!customPublic) {
    for (const origin of KNOWN_CLOUD_ORIGINS) {
      if (origin !== currentOrigin) {
        for (const p of cleanPaths) {
          urls.push(`${origin}${p}`);
        }
      }
    }
  }

  return Array.from(new Set(urls));
}

export function isHtmlFallbackResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return ct.includes('text/html');
}

export async function fetchWithApiFallback(params: {
  apiPaths: string[];
  body: string;
  idToken: string;
  signal?: AbortSignal;
}): Promise<{ response: Response | null; lastNetworkError: unknown }> {
  const urls = resolveApiUrls(params.apiPaths);
  let lastResponse: Response | null = null;
  let lastNetworkError: unknown = null;

  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    const isCrossOrigin =
      typeof window !== 'undefined' &&
      url.startsWith('http') &&
      !url.startsWith(window.location.origin);

    try {
      const candidate = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.idToken}`,
        },
        // Bearer token is sent explicitly in headers; 'omit' avoids strict cross-origin cookie CORS rejections on mobile WebViews
        credentials: isCrossOrigin ? 'omit' : 'same-origin',
        cache: 'no-store',
        signal: params.signal,
        body: params.body,
      });

      const hasMore = i < urls.length - 1;

      if (
        hasMore &&
        (candidate.status === 404 ||
          candidate.status === 405 ||
          isHtmlFallbackResponse(candidate))
      ) {
        lastResponse = candidate;
        continue;
      }

      if (candidate.ok) {
        const matchedPath = params.apiPaths.find((p) => url.endsWith(p));
        if (matchedPath) {
          cachedWorkingOriginPrefix = url.slice(0, url.length - matchedPath.length);
        }
      }

      return { response: candidate, lastNetworkError: null };
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw err;
      }
      lastNetworkError = err;
    }
  }

  return { response: lastResponse, lastNetworkError };
}

export function resolveWsUrls(wsPath: string): string[] {
  const cleanPath = wsPath.startsWith('/') ? wsPath : `/${wsPath}`;
  const urls: string[] = [];
  const toWs = (origin: string) =>
    origin.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://').replace(/\/+$/, '');

  if (cachedWorkingOriginPrefix && cachedWorkingOriginPrefix.startsWith('http')) {
    urls.push(`${toWs(cachedWorkingOriginPrefix)}${cleanPath}`);
  }

  if (typeof window !== 'undefined' && window.location.origin && !isNativeOrBundledShell()) {
    urls.push(`${toWs(window.location.origin)}${cleanPath}`);
  }

  if (runtimePublicServerOrigin) {
    urls.push(`${toWs(runtimePublicServerOrigin)}${cleanPath}`);
  }

  const envBase = normalizeBaseOrigin(import.meta.env.VITE_API_BASE_URL as string | undefined);
  if (envBase && envBase.startsWith('http')) {
    urls.push(`${toWs(envBase)}${cleanPath}`);
  }

  const customPublic = hasCustomPublicServerOrigin();
  const appUrlBase = normalizeBaseOrigin(import.meta.env.VITE_APP_URL as string | undefined);
  if (appUrlBase && appUrlBase.startsWith('http') && (!customPublic || isPublicDeployedOrigin(appUrlBase))) {
    urls.push(`${toWs(appUrlBase)}${cleanPath}`);
  }

  if (!customPublic) {
    for (const origin of KNOWN_CLOUD_ORIGINS) {
      urls.push(`${toWs(origin)}${cleanPath}`);
    }
  }

  return Array.from(new Set(urls));
}

export async function fetchGetWithApiFallback(params: {
  apiPathWithQuery: string;
  idToken: string;
  signal?: AbortSignal;
}): Promise<Response | null> {
  const [pathOnly, queryStr] = params.apiPathWithQuery.split('?');
  const baseUrls = resolveApiUrls([pathOnly]);
  const fullUrls = queryStr ? baseUrls.map((u) => `${u}?${queryStr}`) : baseUrls;

  for (let i = 0; i < fullUrls.length; i++) {
    const url = fullUrls[i];
    const isCrossOrigin =
      typeof window !== 'undefined' &&
      url.startsWith('http') &&
      !url.startsWith(window.location.origin);

    try {
      const candidate = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${params.idToken}`,
        },
        credentials: isCrossOrigin ? 'omit' : 'same-origin',
        cache: 'no-store',
        signal: params.signal,
      });

      const hasMore = i < fullUrls.length - 1;
      if (
        hasMore &&
        (candidate.status === 404 ||
          candidate.status === 405 ||
          isHtmlFallbackResponse(candidate))
      ) {
        continue;
      }
      if (candidate.ok && !isHtmlFallbackResponse(candidate)) {
        const matchedBase = baseUrls[i];
        if (matchedBase && matchedBase.endsWith(pathOnly)) {
          cachedWorkingOriginPrefix = matchedBase.slice(0, matchedBase.length - pathOnly.length);
        }
      }
      return candidate;
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') throw err;
    }
  }
  return null;
}
