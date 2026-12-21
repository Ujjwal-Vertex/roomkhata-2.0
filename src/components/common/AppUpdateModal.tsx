import React from 'react';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import { LATEST_WHATS_NEW } from '../../lib/appVersion';
import { AppReleaseConfig, ServerVersionManifest } from '../../services/appUpdateService';
import { BrandLogo } from './BrandLogo';
import {
  X,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Download,
  Loader2,
  Rocket,
  MessageCircle,
  Camera,
  Layers,
  Fingerprint,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToTab?: (tab: string) => void;
  currentVersion: string;
  currentBuildId: string;
  hasServerOrSwUpdate: boolean;
  isCheckingUpdate: boolean;
  isApplyingUpdate: boolean;
  lastCheckedAt: string | null;
  serverManifest: ServerVersionManifest | null;
  remoteRelease: AppReleaseConfig;
  apkDownloadUrl: string;
  onCheckAgain: () => void;
  onApplyUpdate: () => void;
  onDownloadApk: () => void;
}

export const AppUpdateModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onNavigateToTab,
  currentVersion,
  currentBuildId,
  hasServerOrSwUpdate,
  isCheckingUpdate,
  isApplyingUpdate,
  lastCheckedAt,
  serverManifest,
  remoteRelease,
  apkDownloadUrl,
  onCheckAgain,
  onApplyUpdate,
  onDownloadApk,
}) => {
  const { isDark } = useTheme();

  if (!isOpen) return null;

  const latestVersion =
    serverManifest?.version || remoteRelease.version || currentVersion;
  const latestTitle =
    (hasServerOrSwUpdate
      ? remoteRelease.title || serverManifest?.title
      : remoteRelease.title) || 'Latest Features Ready';

  const remoteFeaturesList =
    hasServerOrSwUpdate && remoteRelease.features?.length
      ? remoteRelease.features
      : serverManifest?.features || [];

  const getFeatureIcon = (id: string) => {
    switch (id) {
      case 'messenger':
        return MessageCircle;
      case 'top_stories':
        return Camera;
      case 'liquid_dock':
        return Layers;
      case 'biometric_lock':
        return Fingerprint;
      default:
        return Sparkles;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-update-modal-title"
      className="fixed inset-0 z-[130] flex items-center justify-center p-3.5 sm:p-5 bg-black/60 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`ios-glass-panel w-full max-w-lg rounded-3xl overflow-hidden animate-scale-up flex flex-col max-h-[90dvh] ${
          isDark ? 'text-slate-100' : 'text-slate-900'
        }`}
      >
        {/* Top Header */}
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
              <div className="flex items-center gap-2">
                <h2
                  id="app-update-modal-title"
                  className="text-base sm:text-lg font-extrabold tracking-tight truncate"
                >
                  {hasServerOrSwUpdate ? 'New App Update Available' : "What's New in Room Khata"}
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {hasServerOrSwUpdate
                  ? `Installed v${currentVersion} → New v${latestVersion}`
                  : `Version ${currentVersion} · Build ${currentBuildId}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onClose();
            }}
            aria-label="Close update dialog"
            className={`ios-glass-tile w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
              isDark
                ? 'text-slate-300 hover:text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Release Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 no-scrollbar">
          {/* Release Highlight Banner */}
          <div
            className={`p-4 rounded-2xl border ${
              hasServerOrSwUpdate
                ? isDark
                  ? 'bg-emerald-500/12 border-emerald-500/30'
                  : 'bg-emerald-50 border-emerald-200'
                : isDark
                ? 'bg-white/[0.05] border-white/[0.1]'
                : 'bg-white/75 border-slate-200/80'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md">
                <Rocket className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  {hasServerOrSwUpdate
                    ? `Update Ready · v${latestVersion}`
                    : `Latest Build · v${currentVersion}`}
                </p>
                <h3 className="text-sm sm:text-base font-bold mt-0.5 leading-snug">
                  {latestTitle}
                </h3>
                {remoteRelease.notes && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {remoteRelease.notes}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Remote Server / Admin Release Notes (if newer update available) */}
          {hasServerOrSwUpdate && remoteFeaturesList.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                Included in This Update
              </p>
              <div className="space-y-2">
                {remoteFeaturesList.map((line, i) => (
                  <div
                    key={i}
                    className={`p-3 rounded-2xl border flex items-start gap-2.5 text-xs ${
                      isDark
                        ? 'bg-white/[0.04] border-white/[0.08] text-slate-200'
                        : 'bg-white/80 border-slate-200/80 text-slate-800'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{line}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* New Features Explorer Cards */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
              New Features You Can Use Right Now
            </p>
            <div className="space-y-2">
              {LATEST_WHATS_NEW.map((feat) => {
                const Icon = getFeatureIcon(feat.id);
                return (
                  <div
                    key={feat.id}
                    className={`p-3.5 rounded-2xl border flex items-start justify-between gap-3 transition-colors ${
                      isDark
                        ? 'bg-white/[0.04] border-white/[0.08]'
                        : 'bg-white/80 border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          feat.accent === 'emerald'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : feat.accent === 'amber'
                            ? 'bg-amber-500/15 text-amber-500'
                            : feat.accent === 'sky'
                            ? 'bg-sky-500/15 text-sky-500'
                            : 'bg-violet-500/15 text-violet-500'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs sm:text-sm font-bold leading-snug">
                          {feat.title}
                        </h4>
                        <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                          {feat.description}
                        </p>
                      </div>
                    </div>

                    {feat.tabTarget && onNavigateToTab && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('medium');
                          onClose();
                          onNavigateToTab(feat.tabTarget!);
                        }}
                        className="px-2.5 py-2 min-h-[36px] rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        <span>Try</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {lastCheckedAt && (
            <p className="text-[11px] text-center text-slate-400">
              Last checked at{' '}
              {new Date(lastCheckedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          )}
        </div>

        {/* Footer Actions */}
        <div
          className={`px-5 py-4 border-t flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 ${
            isDark
              ? 'border-white/[0.09] bg-white/[0.03]'
              : 'border-slate-900/[0.07] bg-white/45'
          }`}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onCheckAgain();
              }}
              disabled={isCheckingUpdate || isApplyingUpdate}
              className={`ios-glass-tile flex-1 sm:flex-none px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                isDark
                  ? 'hover:bg-white/[0.08] text-slate-200'
                  : 'hover:bg-white text-slate-700'
              }`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-emerald-500 ${
                  isCheckingUpdate ? 'animate-spin' : ''
                }`}
              />
              <span>{isCheckingUpdate ? 'Checking...' : 'Check Updates'}</span>
            </button>

            {apkDownloadUrl && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('medium');
                  onDownloadApk();
                }}
                className={`ios-glass-tile px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  isDark
                    ? 'hover:bg-white/[0.08] text-sky-300'
                    : 'hover:bg-white text-sky-700'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>APK</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('medium');
              onApplyUpdate();
            }}
            disabled={isApplyingUpdate}
            className="px-5 py-2.5 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_6px_18px_-4px_rgba(16,185,129,0.45)] cursor-pointer whitespace-nowrap"
          >
            {isApplyingUpdate ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Updating App...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>
                  {hasServerOrSwUpdate
                    ? 'Update Full App Now'
                    : 'Refresh & Sync Latest'}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
