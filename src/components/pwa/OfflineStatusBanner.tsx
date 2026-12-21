import React, { useEffect, useRef, useState } from 'react';
import { WifiOff, CheckCircle2, RefreshCw } from 'lucide-react';
import { useRoom } from '../../context/RoomContext';
import { useTheme } from '../../context/ThemeContext';

export const OfflineStatusBanner: React.FC = () => {
  const { connectionStatus } = useRoom();
  const { isDark } = useTheme();
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [showRestored, setShowRestored] = useState(false);
  const wasOfflineRef = useRef(false);

  useEffect(() => {
    const handleOffline = () => {
      wasOfflineRef.current = true;
      setIsOnline(false);
      setShowRestored(false);
    };

    const handleOnline = () => {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setShowRestored(true);
        window.setTimeout(() => setShowRestored(false), 3500);
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  const effectivelyOffline = !isOnline || connectionStatus === 'offline';

  if (!effectivelyOffline && !showRestored && connectionStatus !== 'syncing') {
    return null;
  }

  return (
    <div className="max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 pt-2.5 relative z-20">
      {effectivelyOffline ? (
        <div
          role="status"
          className={`px-3.5 py-2 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            isDark
              ? 'bg-amber-950/80 border-amber-400/35 text-amber-200'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-500" />
            <span className="truncate">
              Offline mode · Cached room ledger stays readable and syncs automatically when reconnected
            </span>
          </span>
        </div>
      ) : showRestored ? (
        <div
          role="status"
          className={`px-3.5 py-2 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            isDark
              ? 'bg-emerald-950/75 border-emerald-400/35 text-emerald-200'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
          <span>Back online · Ledger synced</span>
        </div>
      ) : (
        <div
          role="status"
          className={`px-3.5 py-1.5 rounded-2xl border text-[11px] font-semibold flex items-center gap-2 ${
            isDark
              ? 'bg-white/[0.04] border-white/[0.08] text-slate-300'
              : 'bg-white/80 border-slate-200 text-slate-700'
          }`}
        >
          <RefreshCw className="w-3 h-3 animate-spin shrink-0" style={{ color: 'var(--rk-accent)' }} />
          <span>Syncing latest room changes...</span>
        </div>
      )}
    </div>
  );
};
