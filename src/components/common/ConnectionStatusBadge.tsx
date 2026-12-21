import React from 'react';
import { ConnectionStatus } from '../../types';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';

interface Props {
  status: ConnectionStatus;
  className?: string;
}

export const ConnectionStatusBadge: React.FC<Props> = ({ status, className = '' }) => {
  if (status === 'online') {
    return (
      <span
        title="Real-time connection active"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 ${className}`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
        <Wifi className="w-3 h-3" />
        ONLINE
      </span>
    );
  }

  if (status === 'syncing') {
    return (
      <span
        title="Syncing with Firestore"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 ${className}`}
      >
        <RefreshCw className="w-3 h-3 animate-spin" />
        SYNCING
      </span>
    );
  }

  return (
    <span
      title="Working offline. Changes will sync when reconnected."
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 ${className}`}
    >
      <WifiOff className="w-3 h-3" />
      OFFLINE
    </span>
  );
};
