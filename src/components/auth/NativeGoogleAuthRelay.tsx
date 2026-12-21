import React, { useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { auth, googleProvider } from '../../lib/firebase';
import { buildAndroidAuthReturnLinks } from '../../lib/nativeGoogleAuth';
import { RoomKhataLogo } from '../common/RoomKhataLogo';
import { AlertCircle, ArrowUpRight, CheckCircle2, ShieldCheck } from 'lucide-react';

const RELAY_STATE_STORAGE_KEY = 'rk_relay_google_state_v1';
const SAFE_STATE_REGEX = /^[A-Za-z0-9_-]{12,128}$/;

function readInitialRelayState(): string {
  if (typeof window === 'undefined') return '';
  const fromQuery = new URLSearchParams(window.location.search).get('state') || '';
  if (SAFE_STATE_REGEX.test(fromQuery)) {
    try {
      sessionStorage.setItem(RELAY_STATE_STORAGE_KEY, fromQuery);
    } catch {
      // ignore
    }
    return fromQuery;
  }
  try {
    const saved = sessionStorage.getItem(RELAY_STATE_STORAGE_KEY) || '';
    if (SAFE_STATE_REGEX.test(saved)) return saved;
  } catch {
    // ignore
  }
  return '';
}

export const NativeGoogleAuthRelay: React.FC = () => {
  const [relayState] = useState<string>(() => readInitialRelayState());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returnLinks, setReturnLinks] = useState<{ intentUrl: string; schemeUrl: string } | null>(
    null
  );

  const finishWithCredential = (idToken?: string, accessToken?: string) => {
    if (!relayState) {
      setError('Sign-in session expired. Please return to the Room Khata app and try again.');
      return;
    }
    if (!idToken && !accessToken) {
      setError('Google did not return a sign-in token. Please try again.');
      return;
    }
    try {
      sessionStorage.removeItem(RELAY_STATE_STORAGE_KEY);
    } catch {
      // ignore
    }
    const links = buildAndroidAuthReturnLinks({ state: relayState, idToken, accessToken });
    setReturnLinks(links);
    // Clean URL immediately before handing back to the Room Khata app
    try {
      window.history.replaceState({}, '', '/');
    } catch {
      // ignore
    }
    window.location.href = links.intentUrl;
  };

  // Complete sign-in if the browser resumed from a redirect flow
  useEffect(() => {
    let active = true;
    getRedirectResult(auth)
      .then((res) => {
        if (!active || !res) return;
        const cred = GoogleAuthProvider.credentialFromResult(res);
        if (cred?.idToken || cred?.accessToken) {
          finishWithCredential(cred.idToken, cred.accessToken);
        }
      })
      .catch((err) => {
        if (!active) return;
        const code = String((err as { code?: string })?.code || '');
        if (code && code !== 'auth/no-current-user') {
          setError('Google sign-in could not finish. Please tap the button below to retry.');
        }
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleContinueGoogle = async () => {
    if (!relayState) {
      setError('Invalid or expired sign-in request. Please open Room Khata app and tap Continue with Google again.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      finishWithCredential(cred?.idToken, cred?.accessToken);
    } catch (err) {
      const code = String((err as { code?: string })?.code || '');
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        try {
          sessionStorage.setItem(RELAY_STATE_STORAGE_KEY, relayState);
        } catch {
          // ignore
        }
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Google popup was closed. Tap Continue with Google to try again.');
      } else {
        setError('Google sign-in failed. Please check your connection and try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#08130F] text-[#F0FAF5] flex items-center justify-center p-5">
      <div className="w-full max-w-sm rounded-3xl bg-[#0F1E18] border border-white/12 p-6 shadow-2xl space-y-5 text-center">
        <div className="flex justify-center">
          <RoomKhataLogo variant="full" size="sm" />
        </div>

        {returnLinks ? (
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold">Signed in with Google!</h1>
              <p className="text-xs text-slate-300 mt-1">
                Returning you to the Room Khata app automatically. If it didn&apos;t open, tap below.
              </p>
            </div>
            <a
              href={returnLinks.intentUrl}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold transition-colors"
            >
              <span>Open Room Khata App</span>
              <ArrowUpRight className="w-4 h-4" />
            </a>
            <a
              href={returnLinks.schemeUrl}
              className="block text-xs font-semibold text-emerald-300 hover:underline"
            >
              Use alternate app return link
            </a>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h1 className="text-lg font-extrabold">Continue to Room Khata</h1>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Google requires sign-in through your secure browser. Choose your account and you will return straight to the app.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs text-left flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              disabled={busy || !relayState}
              onClick={() => void handleContinueGoogle()}
              className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {busy ? (
                <span className="w-4 h-4 border-2 border-slate-400 border-t-slate-900 rounded-full animate-spin" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.65v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.14z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.26v3.15C3.27 21.36 7.34 24 12 24z" />
                  <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.26C.46 8.17 0 9.99 0 12s.46 3.83 1.26 5.42l4.02-3.15z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.27 2.64 1.26 6.58l4.02 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
                </svg>
              )}
              <span>{busy ? 'Opening Google...' : 'Continue with Google'}</span>
            </button>

            <a
              href="/"
              className="block text-xs text-slate-400 hover:text-slate-200 hover:underline"
            >
              Or continue in browser instead
            </a>
          </div>
        )}

        <div className="pt-3 border-t border-white/10 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Verified Firebase Google Authentication</span>
        </div>
      </div>
    </div>
  );
};
