import React from 'react';
import { createPortal } from 'react-dom';
import { triggerHaptic } from '../../lib/haptics';
import { useTheme } from '../../context/ThemeContext';
import { useAdmin } from '../../context/AdminContext';
import {
  Download,
  Share2,
  PlusSquare,
  Smartphone,
  Zap,
  WifiOff,
  ShieldCheck,
  X,
  CheckCircle2,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onInstall: () => Promise<boolean>;
  isInstallable: boolean;
  isIOS: boolean;
}

export const PWAInstallModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onInstall,
  isInstallable,
  isIOS,
}) => {
  const { isDark } = useTheme();
  const { resolvedLogoUrl, appConfig } = useAdmin();

  if (!isOpen) return null;

  const handleInstallClick = async () => {
    triggerHaptic('medium');
    const success = await onInstall();
    if (success) {
      onClose();
    }
  };

  const modalMarkup = (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl border shadow-2xl p-6 relative transition-all animate-scale-up ${
          isDark
            ? 'bg-[#0B1914] border-[#34C782]/25 text-white'
            : 'bg-white border-emerald-200 text-slate-900 shadow-[#143D2E]/15'
        }`}
      >
        {/* Background glow badge */}
        <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-br from-[#34C782]/20 via-emerald-500/10 to-transparent rounded-full blur-2xl pointer-events-none" />

        {/* Close Button */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light');
            onClose();
          }}
          className={`absolute top-4 right-4 p-2 rounded-full transition-colors cursor-pointer ${
            isDark ? 'hover:bg-white/10 text-slate-400' : 'hover:bg-slate-100 text-slate-500'
          }`}
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* App Header & Home Screen Icon Preview */}
        <div className="flex items-center gap-4 mb-5">
          <div className="relative shrink-0">
            <img
              src={resolvedLogoUrl || '/rk-icon-192-v3.png'}
              alt={`${appConfig.appName} App Icon`}
              className="w-16 h-16 rounded-[18px] shadow-xl shadow-[#09241B]/40 ring-1 ring-white/25 object-cover bg-[#09241B]"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/rk-icon-192-v3.png';
              }}
            />
            <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#34C782] border-2 border-white dark:border-[#0B1914] flex items-center justify-center text-[10px] text-white font-bold">
              ✓
            </span>
          </div>

          <div className="min-w-0">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#34C782] mb-0.5">
              Home Screen App Icon
            </p>
            <h2 className="text-xl font-black tracking-tight leading-tight">{appConfig.appName}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Install for 1-Tap Home Screen Access
            </p>
          </div>
        </div>

        {/* Benefits Cards */}
        <div className="grid grid-cols-3 gap-2.5 mb-6 text-center">
          <div
            className={`p-3 rounded-2xl border ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <Zap className="w-5 h-5 text-amber-400 mx-auto mb-1" />
            <span className="text-[11px] font-bold block">Zero Lag</span>
            <span className="text-[9px] text-slate-400 block">Instant open</span>
          </div>

          <div
            className={`p-3 rounded-2xl border ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <WifiOff className="w-5 h-5 text-cyan-400 mx-auto mb-1" />
            <span className="text-[11px] font-bold block">Offline Ready</span>
            <span className="text-[9px] text-slate-400 block">Works anywhere</span>
          </div>

          <div
            className={`p-3 rounded-2xl border ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <Smartphone className="w-5 h-5 text-emerald-400 mx-auto mb-1" />
            <span className="text-[11px] font-bold block">Full Screen</span>
            <span className="text-[9px] text-slate-400 block">No address bar</span>
          </div>
        </div>

        {/* Action Button: Android / Desktop / Chrome Direct Install */}
        {isInstallable && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={handleInstallClick}
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#143D2E] via-[#1F664B] to-[#34C782] hover:brightness-110 text-white font-extrabold text-sm shadow-xl shadow-[#143D2E]/30 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
            >
              <Download className="w-4 h-4" />
              <span>Install App on Device</span>
            </button>
            <p className="text-[11px] text-center text-slate-400">
              Free • Takes less than 1 MB of storage
            </p>
          </div>
        )}

        {/* Guided Steps for iOS Safari (iPhone / iPad) */}
        {isIOS && !isInstallable && (
          <div
            className={`p-4 rounded-2xl border space-y-3 ${
              isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-blue-50/70 border-blue-200'
            }`}
          >
            <p className="text-xs font-bold text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
              <Share2 className="w-3.5 h-3.5" />
              <span>iPhone / iPad Installation:</span>
            </p>

            <ol className="text-xs space-y-2.5 text-slate-300">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 font-bold flex items-center justify-center shrink-0 text-[10px]">
                  1
                </span>
                <span>
                  Safari browser mein niche <strong>Share</strong> (
                  <span className="inline-block px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono">
                    ⎋
                  </span>
                  ) icon par tap karein.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 font-bold flex items-center justify-center shrink-0 text-[10px]">
                  2
                </span>
                <span>
                  Thoda niche scroll karein aur{' '}
                  <strong className="text-white">"Add to Home Screen"</strong> (
                  <span className="inline-block px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono">
                    +
                  </span>
                  ) par tap karein.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 font-bold flex items-center justify-center shrink-0 text-[10px]">
                  3
                </span>
                <span>
                  Top right mein <strong className="text-white">"Add"</strong> dabayein. App aapke home screen par aa jayegi!
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={onClose}
              className="w-full mt-3 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all cursor-pointer"
            >
              Samajh Gaya (Done)
            </button>
          </div>
        )}

        {/* Fallback for Desktop Browsers / Unsupported browsers */}
        {!isInstallable && !isIOS && (
          <div
            className={`p-4 rounded-2xl border space-y-2.5 text-center ${
              isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-blue-50/70 border-blue-200'
            }`}
          >
            <p className="text-xs text-slate-300">
              Look for the <strong>Install (⊕)</strong> icon in your browser URL bar or select <strong>"Install App"</strong> from your browser menu.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
            >
              Got it
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalMarkup, document.body) : modalMarkup;
};
