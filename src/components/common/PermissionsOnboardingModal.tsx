import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import { useTheme } from '../../context/ThemeContext';
import {
  AppPermissionKey,
  AppPermissionState,
  AppPermissionsStatus,
  areAllCorePermissionsGranted,
  checkAllAppPermissions,
  markPermissionsOnboardingCompleted,
  openNativeAppSettings,
  requestAppPermissions,
} from '../../lib/appPermissions';
import { triggerHaptic } from '../../lib/haptics';
import {
  Bell,
  Camera,
  CheckCircle2,
  Fingerprint,
  FolderOpen,
  Mic,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';

interface PermissionsOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  isFirstLaunch?: boolean;
}

const DEFAULT_STATUS: AppPermissionsStatus = {
  microphone: 'prompt',
  camera: 'prompt',
  media: 'prompt',
  notifications: 'prompt',
  biometric: 'unavailable',
  biometricLabel: 'Checking...',
};

interface PermissionRowSpec {
  key: AppPermissionKey;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  optional?: boolean;
}

const PERMISSION_ROWS: PermissionRowSpec[] = [
  {
    key: 'microphone',
    title: 'Microphone',
    subtitle: 'Sky AI voice calls aur Messenger voice notes bhejne ke liye.',
    icon: Mic,
  },
  {
    key: 'camera',
    title: 'Camera',
    subtitle: 'Receipt scan, profile photo aur Room Stories capture karne ke liye.',
    icon: Camera,
  },
  {
    key: 'media',
    title: 'Photos, Media & Audio',
    subtitle: 'Local MP3 songs play karne, bill photos aur chat media share karne ke liye.',
    icon: FolderOpen,
  },
  {
    key: 'notifications',
    title: 'Notifications',
    subtitle: 'Bill reminders, duty rotation alerts aur room updates ke liye.',
    icon: Bell,
  },
  {
    key: 'biometric',
    title: 'Biometric / App Lock',
    subtitle: 'Fingerprint ya Face Unlock se app ko safe rakhne ke liye.',
    icon: Fingerprint,
    optional: true,
  },
];

function renderStateLabel(state: AppPermissionState, optional?: boolean): {
  text: string;
  toneClass: string;
} {
  switch (state) {
    case 'granted':
      return {
        text: 'Allowed',
        toneClass: 'text-emerald-600 dark:text-emerald-400',
      };
    case 'permanently_denied':
      return {
        text: 'Blocked',
        toneClass: 'text-rose-600 dark:text-rose-400',
      };
    case 'denied':
      return {
        text: 'Denied',
        toneClass: 'text-amber-600 dark:text-amber-400',
      };
    case 'unavailable':
      return {
        text: optional ? 'Optional' : 'Auto',
        toneClass: 'text-slate-500 dark:text-slate-400',
      };
    default:
      return {
        text: 'Needed',
        toneClass: 'text-sky-600 dark:text-sky-400',
      };
  }
}

export const PermissionsOnboardingModal: React.FC<PermissionsOnboardingModalProps> = ({
  isOpen,
  onClose,
  isFirstLaunch = false,
}) => {
  const { isDark } = useTheme();
  const isNativeAndroid =
    Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

  const [status, setStatus] = useState<AppPermissionsStatus>(DEFAULT_STATUS);
  const [checking, setChecking] = useState(true);
  const [requestingKey, setRequestingKey] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);

  const refreshStatuses = useCallback(async () => {
    setChecking(true);
    try {
      const next = await checkAllAppPermissions();
      setStatus(next);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setInfoNote(null);
    void refreshStatuses();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshStatuses();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isOpen, refreshStatuses]);

  if (!isOpen) return null;

  const allGranted = areAllCorePermissionsGranted(status);
  const hasPermanentlyDenied =
    status.microphone === 'permanently_denied' ||
    status.camera === 'permanently_denied' ||
    status.media === 'permanently_denied' ||
    status.notifications === 'permanently_denied';

  const handleFinish = () => {
    triggerHaptic('light');
    markPermissionsOnboardingCompleted();
    onClose();
  };

  const handleAllowAll = async () => {
    triggerHaptic('medium');
    setRequestingKey('all');
    setInfoNote(null);
    try {
      const next = await requestAppPermissions();
      setStatus(next);
      markPermissionsOnboardingCompleted();
      if (areAllCorePermissionsGranted(next)) {
        triggerHaptic('success');
        setInfoNote('Sabhi permissions allow ho gayi hain! App smoothly chalne ke liye ready hai.');
      } else {
        setInfoNote(
          isNativeAndroid
            ? 'Kuch permissions pending hain. Aap niche "Open App Settings" se bhi ON kar sakte hain ya baad me Settings se.'
            : 'Kuch browser permissions pending hain. Aap jab chahein Settings ya browser lock icon se allow kar sakte hain.'
        );
      }
    } finally {
      setRequestingKey(null);
    }
  };

  const handleRequestSingle = async (key: Exclude<AppPermissionKey, 'biometric'>) => {
    triggerHaptic('selection');
    setRequestingKey(key);
    setInfoNote(null);
    try {
      const next = await requestAppPermissions(key);
      setStatus(next);
    } finally {
      setRequestingKey(null);
    }
  };

  const handleOpenSettings = async () => {
    triggerHaptic('light');
    await openNativeAppSettings();
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rk-permissions-title"
      className="fixed inset-0 z-[260] flex items-center justify-center pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] px-4 bg-slate-950/75 backdrop-blur-md"
    >
      <div
        className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] ${
          isDark
            ? 'bg-[#0D161A] border-white/12 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 pt-5 pb-4 border-b flex items-start justify-between gap-3 ${
            isDark ? 'border-white/10' : 'border-slate-100'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 id="rk-permissions-title" className="text-base sm:text-lg font-extrabold tracking-tight">
                {isFirstLaunch ? 'Quick Permissions Setup' : 'App Permissions'}
              </h2>
              <p className={`text-xs mt-0.5 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Ek hi baar me zaroori permissions allow kar dein taki AI call, receipt scan, music aur alerts bina error ke smoothly chalein.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleFinish}
            aria-label="Close permissions dialog"
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isDark
                ? 'hover:bg-white/10 text-slate-400 hover:text-white'
                : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Permission list */}
        <div className="px-5 py-3 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/[0.08]">
          {PERMISSION_ROWS.map((row) => {
            const Icon = row.icon;
            const state = status[row.key];
            const badge = renderStateLabel(state, row.optional);
            const canTapSingle =
              row.key !== 'biometric' &&
              (state === 'prompt' || state === 'denied') &&
              requestingKey === null;

            return (
              <div key={row.key} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      state === 'granted'
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : isDark
                        ? 'bg-white/[0.06] text-slate-300'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-[13px] font-bold leading-snug">{row.title}</p>
                    <p className={`text-[11px] leading-relaxed mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {row.key === 'biometric' && status.biometricLabel
                        ? `${row.subtitle} (${status.biometricLabel})`
                        : row.subtitle}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 flex items-center">
                  {state === 'granted' ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Allowed</span>
                    </span>
                  ) : canTapSingle ? (
                    <button
                      type="button"
                      onClick={() => handleRequestSingle(row.key as Exclude<AppPermissionKey, 'biometric'>)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        isDark
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                          : 'border-emerald-600/30 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      }`}
                    >
                      Allow
                    </button>
                  ) : (
                    <span className={`text-[11px] font-bold ${badge.toneClass}`}>
                      {checking ? '...' : requestingKey === row.key ? 'Asking...' : badge.text}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Optional info banner */}
        {infoNote && (
          <div className="px-5 pb-2">
            <p
              className={`text-[11.5px] leading-relaxed px-3 py-2 rounded-xl border ${
                allGranted
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
              }`}
            >
              {infoNote}
            </p>
          </div>
        )}

        {/* Footer actions */}
        <div
          className={`px-5 py-4 border-t space-y-2 ${
            isDark ? 'border-white/10 bg-white/[0.02]' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          {allGranted ? (
            <button
              type="button"
              onClick={handleFinish}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Continue to Room Khata</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={requestingKey !== null || checking}
              onClick={handleAllowAll}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {requestingKey === 'all' ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Requesting Permissions...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Allow All Permissions</span>
                </>
              )}
            </button>
          )}

          {isNativeAndroid && (hasPermanentlyDenied || infoNote) && !allGranted && (
            <button
              type="button"
              onClick={handleOpenSettings}
              className={`w-full py-2.5 px-4 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                isDark
                  ? 'border-white/15 text-slate-200 hover:bg-white/10'
                  : 'border-slate-300 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Open Android App Settings</span>
            </button>
          )}

          {!allGranted && (
            <button
              type="button"
              onClick={handleFinish}
              className={`w-full py-2 text-xs font-semibold transition-colors cursor-pointer ${
                isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Skip for now
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};
