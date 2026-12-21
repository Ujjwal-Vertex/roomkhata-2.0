import React, { useState } from 'react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { PWAInstallModal } from './PWAInstallModal';
import { triggerHaptic } from '../../lib/haptics';
import { useTheme } from '../../context/ThemeContext';
import { useAdmin } from '../../context/AdminContext';
import { Download, X } from 'lucide-react';

interface Props {
  onNotifySuccess?: (msg: string) => void;
}

export const PWAInstallBanner: React.FC<Props> = ({ onNotifySuccess }) => {
  const { isInstallable, isInstalled, isIOS, isDismissed, install, dismiss } = usePWAInstall();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { isDark } = useTheme();
  const { resolvedLogoUrl, appConfig } = useAdmin();

  // If already installed or dismissed in current session, hide banner
  if (isInstalled || isDismissed) {
    return null;
  }

  // Handle direct click
  const handleClick = async () => {
    triggerHaptic('medium');
    if (isInstallable) {
      const ok = await install();
      if (ok && onNotifySuccess) {
        onNotifySuccess(`${appConfig.appName} installed successfully! 🎉`);
      }
    } else {
      setIsModalOpen(true);
    }
  };

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHaptic('light');
    dismiss();
  };

  return (
    <>
      <div className="fixed bottom-24 sm:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-40 animate-slide-up">
        <div
          onClick={handleClick}
          className={`p-3.5 sm:p-4 rounded-2xl border shadow-2xl backdrop-blur-xl transition-all cursor-pointer group hover:scale-[1.01] active:scale-[0.99] relative overflow-hidden flex items-center justify-between gap-3 ${
            isDark
              ? 'bg-[#0B1914]/95 border-[#34C782]/30 text-white shadow-black/50'
              : 'bg-white/95 border-[#34C782]/35 text-slate-900 shadow-[#143D2E]/15'
          }`}
        >
          {/* Ambient gradient line */}
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#143D2E] via-[#34C782] to-[#007AFF]" />

          {/* Left Icon & Text */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <img
                src={resolvedLogoUrl || '/rk-icon-192-v3.png'}
                alt={appConfig.appName}
                className="w-11 h-11 rounded-[12px] shadow-md object-cover ring-1 ring-white/25 bg-[#09241B]"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/rk-icon-192-v3.png';
                }}
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#34C782] border-2 border-white dark:border-[#0B1914]" />
            </div>

            <div className="min-w-0">
              <span className="font-extrabold text-xs sm:text-sm tracking-tight truncate block">
                Install {appConfig.appName} App
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {isIOS
                  ? 'Add to iPhone Home Screen for fast access'
                  : '1-tap Home Screen app · Works offline'}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleClick}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#143D2E] via-[#1F664B] to-[#34C782] hover:brightness-110 text-white text-xs font-bold shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install</span>
            </button>

            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss install banner"
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-500/10 transition-colors cursor-pointer"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Guide Modal */}
      <PWAInstallModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onInstall={install}
        isInstallable={isInstallable}
        isIOS={isIOS}
      />
    </>
  );
};
