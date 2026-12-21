import React from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from '../../context/ThemeContext';
import { useAdmin } from '../../context/AdminContext';
import { triggerHaptic } from '../../lib/haptics';
import { BrandLogo } from './BrandLogo';
import {
  X,
  Download,
  Smartphone,
  CheckCircle2,
  Share,
  PlusSquare,
  MoreVertical,
  Sparkles,
  ExternalLink,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  isInstalled: boolean;
  isNativeAndroid: boolean;
  isIOS: boolean;
  isAndroidBrowser: boolean;
  canOneClickNativeInstall: boolean;
  apkDownloadUrl: string;
  apkSizeLabel: string;
  currentVersion: string;
  onOneClickInstall: () => void;
  onCheckUpdates: () => void;
}

export const InstallApkModal: React.FC<Props> = ({
  isOpen,
  onClose,
  isInstalled,
  isNativeAndroid,
  isIOS,
  isAndroidBrowser,
  canOneClickNativeInstall,
  apkDownloadUrl,
  apkSizeLabel,
  currentVersion,
  onOneClickInstall,
  onCheckUpdates,
}) => {
  const { isDark } = useTheme();
  const { resolvedLogoUrl, appConfig } = useAdmin();

  if (!isOpen) return null;

  const modalMarkup = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-apk-modal-title"
      className="fixed inset-0 z-[200] flex items-center justify-center p-3.5 sm:p-5 bg-black/60 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`ios-glass-panel w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl animate-scale-up ${
          isDark ? 'text-slate-100' : 'text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
            isDark
              ? 'border-white/[0.09] bg-white/[0.03]'
              : 'border-slate-900/[0.07] bg-white/45'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="sm" />
            <div className="min-w-0">
              <h2
                id="install-apk-modal-title"
                className="text-base font-extrabold tracking-tight truncate"
              >
                Install {appConfig.appName} App
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Version {currentVersion} · Android APK &amp; Home Screen App
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onClose();
            }}
            aria-label="Close install sheet"
            className={`ios-glass-tile w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
              isDark
                ? 'text-slate-300 hover:text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Home Screen App Icon Preview */}
          <div
            className={`p-3.5 rounded-2xl border flex items-center gap-3.5 ${
              isDark
                ? 'bg-white/[0.04] border-white/[0.09]'
                : 'bg-white/75 border-slate-200/80'
            }`}
          >
            <img
              src={resolvedLogoUrl || '/rk-icon-192-v3.png'}
              alt={`${appConfig.appName} Home Screen Icon`}
              className="w-14 h-14 rounded-[16px] shadow-lg ring-1 ring-white/25 object-cover shrink-0 bg-[#09241B]"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/rk-icon-192-v3.png';
              }}
            />
            <div className="min-w-0">
              <p className="text-sm font-extrabold truncate">{appConfig.appName}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                This enhanced app icon appears directly on your phone Home Screen after download.
              </p>
            </div>
          </div>

          {/* Already Installed Status */}
          {isInstalled && (
            <div
              className={`p-3.5 rounded-2xl border flex items-center gap-3 ${
                isDark
                  ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-200'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              <div className="text-xs">
                <p className="font-bold">
                  {isNativeAndroid
                    ? 'Running Native Android App'
                    : 'App Installed on Your Device'}
                </p>
                <p className="opacity-80 mt-0.5">
                  All features, Messenger, Stories &amp; Biometric Lock are active.
                </p>
              </div>
            </div>
          )}

          {/* Direct APK Download Package (if Admin published APK URL) */}
          {apkDownloadUrl ? (
            <div
              className={`p-4 rounded-2xl border space-y-3 ${
                isDark
                  ? 'bg-white/[0.05] border-white/[0.1]'
                  : 'bg-white/80 border-slate-200/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">Android APK Installer</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      RoomKhata-v{currentVersion}.apk
                      {apkSizeLabel ? ` · ${apkSizeLabel}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              <a
                href={apkDownloadUrl}
                download={`RoomKhata-v${currentVersion}.apk`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => triggerHaptic('medium')}
                className="w-full py-3 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_6px_18px_-4px_rgba(16,185,129,0.45)] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download &amp; Install APK</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                Tap the downloaded APK notification and select <strong>Install</strong>.
              </p>
            </div>
          ) : null}

          {/* 1-Click Native WebAPK / App Install (Chromium / Android) */}
          {canOneClickNativeInstall && (
            <div
              className={`p-4 rounded-2xl border space-y-3 ${
                isDark
                  ? 'bg-emerald-500/10 border-emerald-500/25'
                  : 'bg-emerald-50/90 border-emerald-200'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold">1-Click Instant App Install</p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Installs Room Khata as a full-screen standalone app on your home screen.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('medium');
                  onOneClickInstall();
                }}
                className="w-full py-3 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-lg"
              >
                <Download className="w-4 h-4" />
                <span>Install Now (1 Click)</span>
              </button>
            </div>
          )}

          {/* Platform Guides when browser requires manual menu tap */}
          {!canOneClickNativeInstall && !isInstalled && (
            <div
              className={`p-4 rounded-2xl border space-y-2.5 text-xs ${
                isDark
                  ? 'bg-white/[0.04] border-white/[0.09]'
                  : 'bg-white/80 border-slate-200/80'
              }`}
            >
              {isIOS ? (
                <>
                  <p className="font-bold text-sm">Install on iPhone / iPad</p>
                  <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                    <Share className="w-4 h-4 text-sky-500 shrink-0" />
                    <span>
                      1. Tap the <strong>Share</strong> icon in Safari toolbar.
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                    <PlusSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      2. Scroll down and tap <strong>Add to Home Screen</strong>.
                    </span>
                  </div>
                </>
              ) : isAndroidBrowser ? (
                <>
                  <p className="font-bold text-sm">Install Android App (WebAPK)</p>
                  <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                    <MoreVertical className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      1. Tap Chrome menu (<strong>⋮</strong>) at the top-right.
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                    <Download className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong> — installs in seconds with no storage bloat.
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-bold text-sm">Install Desktop / Mobile App</p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    Click the <strong>Install</strong> icon in your browser address bar or menu to install Room Khata as a native standalone app.
                  </p>
                </>
              )}
            </div>
          )}

          {/* Quick Action Footer */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onClose();
                onCheckUpdates();
              }}
              className={`ios-glass-tile flex-1 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                isDark
                  ? 'hover:bg-white/[0.08] text-slate-200'
                  : 'hover:bg-white text-slate-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
              <span>Check for Updates</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className={`ios-glass-tile px-5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold cursor-pointer ${
                isDark
                  ? 'hover:bg-white/[0.08] text-slate-300'
                  : 'hover:bg-white text-slate-700'
              }`}
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalMarkup, document.body) : modalMarkup;
};
