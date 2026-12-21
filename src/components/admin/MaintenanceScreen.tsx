import React, { useState } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { triggerHaptic } from '../../lib/haptics';
import {
  Wrench,
  Clock,
  RefreshCw,
  ShieldCheck,
  Lock,
  Sparkles,
  Layers,
} from 'lucide-react';

export const MaintenanceScreen: React.FC = () => {
  const { maintenanceConfig, openAdminPanel } = useAdmin();
  const [isChecking, setIsChecking] = useState(false);

  const handleManualCheck = () => {
    triggerHaptic('selection');
    setIsChecking(true);
    setTimeout(() => {
      setIsChecking(false);
      window.location.reload();
    }, 800);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between p-4 sm:p-6 relative overflow-hidden select-none">
      {/* Background Ambient Glows */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[32rem] h-[32rem] bg-amber-500/10 rounded-full blur-[140px] transform-gpu animate-dock-pulse" />
        <div className="absolute -bottom-20 left-1/3 w-[28rem] h-[28rem] bg-indigo-500/10 rounded-full blur-[130px] transform-gpu" />
      </div>

      {/* Top Bar with Clickable RK Icon for Hidden Admin Access */}
      <header className="relative z-10 max-w-4xl mx-auto w-full flex items-center justify-between py-2">
        <button
          type="button"
          onClick={openAdminPanel}
          title="RK Admin Access"
          className="flex items-center gap-2 group cursor-pointer p-1 rounded-2xl transition-transform active:scale-95"
        >
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 via-orange-600 to-indigo-600 flex items-center justify-center font-black text-white text-base shadow-lg shadow-amber-500/25 border border-white/20 group-hover:scale-105 transition-all">
            RK
          </div>
          <div className="text-left">
            <span className="font-extrabold text-sm tracking-tight text-white block">
              ROOM KHATA
            </span>
            <span className="text-[10px] text-amber-400 font-semibold tracking-wider uppercase block">
              System Core
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={openAdminPanel}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700/60 text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden sm:inline">Admin Portal</span>
        </button>
      </header>

      {/* Center Maintenance Hero Card */}
      <main className="relative z-10 max-w-lg mx-auto w-full my-auto py-8 text-center space-y-6">
        {/* Animated Gears / Wrench Icon */}
        <div className="relative inline-flex items-center justify-center">
          <div className="w-24 h-24 rounded-3xl bg-gradient-to-tr from-amber-500/20 via-orange-500/20 to-red-500/10 border border-amber-500/30 flex items-center justify-center shadow-2xl shadow-amber-500/20 animate-dock-float">
            <Wrench className="w-12 h-12 text-amber-400 animate-dock-spring" />
          </div>
          <span className="absolute -top-1 -right-1 flex h-4 w-4">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-4 w-4 bg-amber-500" />
          </span>
        </div>

        {/* Title and Message */}
        <div className="space-y-3 px-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold tracking-wide">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span>System Maintenance Active / मेंटेनेंस प्रगति पर है</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight leading-snug">
            {maintenanceConfig.maintenanceTitle}
          </h1>

          <p className="text-sm text-slate-300 leading-relaxed max-w-md mx-auto">
            {maintenanceConfig.maintenanceMessage}
          </p>
        </div>

        {/* Info Grid */}
        <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto text-left">
          <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 backdrop-blur-md">
            <span className="text-[10px] text-slate-400 font-semibold block flex items-center gap-1">
              <Clock className="w-3 h-3 text-amber-400" />
              <span>Estimated Time</span>
            </span>
            <span className="text-sm font-bold text-white mt-0.5 block">
              {maintenanceConfig.estimatedTime || 'A few minutes'}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 backdrop-blur-md">
            <span className="text-[10px] text-slate-400 font-semibold block flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-400" />
              <span>Data Protection</span>
            </span>
            <span className="text-sm font-bold text-emerald-400 mt-0.5 block">
              100% Secured
            </span>
          </div>
        </div>

        {/* Refresh Action */}
        <div className="pt-2">
          <button
            type="button"
            onClick={handleManualCheck}
            disabled={isChecking}
            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-bold text-xs sm:text-sm shadow-xl shadow-amber-600/30 inline-flex items-center gap-2 cursor-pointer transition-all active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`} />
            <span>{isChecking ? 'Checking System...' : 'Check If System Is Back'}</span>
          </button>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 max-w-lg mx-auto w-full text-center py-2 text-xs text-slate-500">
        <p>Room Khata Core Systems • Updates will automatically resume when ready</p>
      </footer>
    </div>
  );
};
