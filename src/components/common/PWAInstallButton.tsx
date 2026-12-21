import React, { useState } from 'react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { copyToClipboard } from '../../lib/clipboard';
import {
  Smartphone,
  X,
  Share,
  Download,
  Check,
  Copy,
  ExternalLink,
  Laptop,
  Apple,
  Sparkles,
} from 'lucide-react';

interface Props {
  className?: string;
  variant?: 'button' | 'banner' | 'card';
}

export const PWAInstallButton: React.FC<Props> = ({ className = '', variant = 'button' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState<'android' | 'ios' | 'desktop'>(() => {
    if (isIOS) return 'ios';
    const isMobile = /android/i.test(navigator.userAgent);
    if (isMobile) return 'android';
    return 'desktop';
  });
  const [copied, setCopied] = useState(false);

  // If already running inside standalone app mode, hide install button
  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      const success = await install();
      if (!success) {
        setShowGuide(true);
      }
    } else {
      setShowGuide(true);
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyToClipboard(window.location.href);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <>
      {variant === 'card' ? (
        <div
          onClick={handleAction}
          className={`cursor-pointer p-4 rounded-2xl bg-gradient-to-r from-indigo-950/60 to-purple-950/40 border border-indigo-500/30 hover:border-indigo-500/60 transition-all flex items-center justify-between gap-3 ${className}`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-600/30 shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                <span>Install Mobile App</span>
                <span className="px-2 py-0.2 rounded-md bg-emerald-500/20 text-emerald-400 text-[10px] font-extrabold uppercase">
                  Fast
                </span>
              </h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Add RoomKhata to your home screen for 1-tap offline access
              </p>
            </div>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleAction();
            }}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shrink-0 transition-colors shadow-md shadow-indigo-600/20"
          >
            Install
          </button>
        </div>
      ) : (
        <button
          onClick={handleAction}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-emerald-600 hover:from-indigo-500 hover:to-emerald-500 text-white text-xs font-bold shadow-md shadow-indigo-600/30 transition-all cursor-pointer shrink-0 ${className}`}
          title="Install Room Khata on your phone"
          aria-label="Install App"
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">Install App</span>
        </button>
      )}

      {/* Interactive Install Guide Modal */}
      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] px-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-5 sm:p-6 shadow-2xl relative my-auto animate-scale-up">
            {/* Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-600 to-emerald-500 flex items-center justify-center text-white font-black text-sm shadow-lg shadow-indigo-600/30 shrink-0">
                  RK
                </div>
                <div>
                  <h3 className="font-extrabold text-white text-base">Install Room Khata App</h3>
                  <p className="text-xs text-slate-400">
                    Runs like a native app with zero storage taken
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick 1-Click Native Install if Supported */}
            {isInstallable && (
              <div className="mt-4 p-3.5 rounded-2xl bg-indigo-950/50 border border-indigo-500/30 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-xs font-semibold text-slate-200">
                    Direct browser install is ready!
                  </span>
                </div>
                <button
                  onClick={async () => {
                    await install();
                    setShowGuide(false);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/30 transition-all cursor-pointer shrink-0"
                >
                  Install Now
                </button>
              </div>
            )}

            {/* OS Selector Tabs */}
            <div className="mt-4 flex items-center bg-slate-950 p-1 rounded-2xl border border-slate-800">
              <button
                onClick={() => setActiveTab('android')}
                className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'android'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Android</span>
              </button>

              <button
                onClick={() => setActiveTab('ios')}
                className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'ios'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Apple className="w-3.5 h-3.5" />
                <span>iPhone / iOS</span>
              </button>

              <button
                onClick={() => setActiveTab('desktop')}
                className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'desktop'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Laptop className="w-3.5 h-3.5" />
                <span>PC / Laptop</span>
              </button>
            </div>

            {/* Step-by-Step Instructions based on active tab */}
            <div className="mt-4 space-y-2.5 text-xs text-slate-300">
              {activeTab === 'android' && (
                <>
                  <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-800/50 border border-slate-700/60">
                    <span className="w-5 h-5 rounded-full bg-indigo-600/30 text-indigo-400 flex items-center justify-center font-bold font-mono shrink-0 text-[11px]">
                      1
                    </span>
                    <span>
                      Google Chrome browser me top-right me <strong>3 dots (⋮)</strong> menu dabayein.
                    </span>
                  </div>

                  <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-800/50 border border-slate-700/60">
                    <span className="w-5 h-5 rounded-full bg-indigo-600/30 text-indigo-400 flex items-center justify-center font-bold font-mono shrink-0 text-[11px]">
                      2
                    </span>
                    <span>
                      Menu me se <strong>"Install app"</strong> ya <strong>"Add to Home screen"</strong> par tap karein.
                    </span>
                  </div>

                  <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-800/50 border border-slate-700/60">
                    <span className="w-5 h-5 rounded-full bg-indigo-600/30 text-indigo-400 flex items-center justify-center font-bold font-mono shrink-0 text-[11px]">
                      3
                    </span>
                    <span>
                      Confirm installation — the app will appear on your mobile home screen and app drawer!
                    </span>
                  </div>

                  {/* Direct Native Android APK Option */}
                  <div className="p-3.5 rounded-2xl bg-indigo-950/40 border border-indigo-500/30 mt-2 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white text-xs flex items-center gap-1.5">
                        <Download className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Direct Android APK</span>
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300">
                        v3.2.2 Ready
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      Install the signed Room Khata Android APK directly on your phone with direct in-app login, native biometric lock, and instant permissions.
                    </p>
                    <a
                      href="/RoomKhata-latest.apk"
                      download="RoomKhata-v3.2.2.apk"
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download RoomKhata APK</span>
                    </a>
                  </div>
                </>
              )}

              {activeTab === 'ios' && (
                <>
                  <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-800/50 border border-slate-700/60">
                    <span className="w-5 h-5 rounded-full bg-indigo-600/30 text-indigo-400 flex items-center justify-center font-bold font-mono shrink-0 text-[11px]">
                      1
                    </span>
                    <span>
                      Open Safari on your iPhone and tap the <strong>Share (⬆️)</strong> button.
                    </span>
                  </div>

                  <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-800/50 border border-slate-700/60">
                    <span className="w-5 h-5 rounded-full bg-indigo-600/30 text-indigo-400 flex items-center justify-center font-bold font-mono shrink-0 text-[11px]">
                      2
                    </span>
                    <span>
                      Scroll down and select <strong>"Add to Home Screen"</strong>.
                    </span>
                  </div>

                  <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-800/50 border border-slate-700/60">
                    <span className="w-5 h-5 rounded-full bg-indigo-600/30 text-indigo-400 flex items-center justify-center font-bold font-mono shrink-0 text-[11px]">
                      3
                    </span>
                    <span>
                      Tap <strong>"Add"</strong> in the top right corner. The app icon will be added to your home screen!
                    </span>
                  </div>
                </>
              )}

              {activeTab === 'desktop' && (
                <>
                  <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-800/50 border border-slate-700/60">
                    <span className="w-5 h-5 rounded-full bg-indigo-600/30 text-indigo-400 flex items-center justify-center font-bold font-mono shrink-0 text-[11px]">
                      1
                    </span>
                    <span>
                      In your browser (Chrome/Edge), look for the <strong>Install (💻)</strong> icon in the address bar.
                    </span>
                  </div>

                  <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-800/50 border border-slate-700/60">
                    <span className="w-5 h-5 rounded-full bg-indigo-600/30 text-indigo-400 flex items-center justify-center font-bold font-mono shrink-0 text-[11px]">
                      2
                    </span>
                    <span>
                      Click <strong>"Install App"</strong> to launch as a standalone desktop window.
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Copy Link Helper: Useful when inside WhatsApp/Instagram in-app browser */}
            <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">Open in Chrome/Safari:</span>
              <button
                onClick={handleCopyLink}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-indigo-400" />}
                <span>{copied ? 'Link Copied!' : 'Copy Link'}</span>
              </button>
            </div>

            <button
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-white text-xs transition-colors shadow-md shadow-indigo-600/30 cursor-pointer"
            >
              Theek Hai / Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};
