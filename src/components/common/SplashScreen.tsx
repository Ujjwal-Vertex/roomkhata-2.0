import React from 'react';
import { useTheme } from '../../context/ThemeContext';
import { useAdmin } from '../../context/AdminContext';
import { BrandLogo } from './BrandLogo';

interface SplashScreenProps {
  statusText?: string;
  onLogoClick?: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  statusText = 'Initializing ROOMKHATA 2.0 workspace...',
  onLogoClick,
}) => {
  const { isDark } = useTheme();
  const { appConfig } = useAdmin();

  const displayName =
    appConfig.appName && appConfig.appName.trim().toLowerCase() !== 'room khata'
      ? appConfig.appName
      : 'ROOMKHATA 2.0';

  return (
    <div
      className="fixed inset-0 z-[300] flex flex-col items-center justify-between px-6 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] overflow-hidden transition-colors duration-300"
      style={{
        backgroundColor: 'var(--rk-bg)',
        color: 'var(--rk-fg)',
      }}
      role="status"
      aria-label="Loading ROOMKHATA 2.0"
    >
      {/* Subtle Ambient Aura synced with Active Theme */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute -top-40 left-1/2 -translate-x-1/2 w-[36rem] h-[28rem] rounded-full blur-[140px]"
          style={{ background: 'var(--rk-orb-1)' }}
        />
        <div
          className="absolute -bottom-44 left-1/2 -translate-x-1/2 w-[30rem] h-[24rem] rounded-full blur-[130px]"
          style={{ background: 'var(--rk-orb-2)' }}
        />
      </div>

      <div className="h-6" />

      {/* Center Animated Brand Emblem */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-sm w-full">
        <div className="relative flex items-center justify-center mb-7">
          <div
            className={`absolute w-32 h-32 rounded-[36px] border border-dashed animate-splash-orbit ${
              isDark ? 'border-white/25' : 'border-slate-900/20'
            }`}
          />
          <div
            className="absolute w-24 h-24 rounded-3xl animate-splash-aura"
            style={{ background: 'var(--rk-accent-soft)' }}
          />

          <button
            type="button"
            onClick={onLogoClick}
            title="ROOMKHATA 2.0"
            className={`relative z-10 p-2 rounded-[26px] border shadow-2xl animate-splash-logo cursor-pointer transition-transform active:scale-95 ${
              isDark
                ? 'bg-black/40 border-white/15 shadow-black/50'
                : 'bg-white border-black/10 shadow-black/10'
            }`}
          >
            <BrandLogo size="xl" />
          </button>
        </div>

        <div className="flex items-center justify-center gap-2 animate-splash-text">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{displayName}</h1>
        </div>
        <p
          className="mt-1.5 text-xs sm:text-sm font-semibold animate-splash-text-delayed"
          style={{ color: 'var(--rk-accent)' }}
        >
          Smart Living. Smarter Management.
        </p>
        <p
          className="mt-0.5 text-[11px] font-medium animate-splash-text-delayed"
          style={{ color: 'var(--rk-muted)' }}
        >
          One Room. One Platform. Everything Organized.
        </p>

        {/* Sleek Animated Progress Track */}
        <div className="mt-8 w-52 sm:w-60 space-y-2.5 animate-splash-text-delayed">
          <div
            className={`h-1.5 w-full rounded-full overflow-hidden ${
              isDark ? 'bg-white/10' : 'bg-black/10'
            }`}
          >
            <div
              className="h-full w-1/2 rounded-full animate-splash-bar"
              style={{ background: 'var(--rk-gradient)' }}
            />
          </div>
          <p className="text-[11px] font-medium tracking-wide" style={{ color: 'var(--rk-muted)' }}>
            {statusText}
          </p>
        </div>
      </div>

      {/* Bottom Developer Signature */}
      <div className="relative z-10 flex flex-col items-center gap-1.5 animate-splash-text-delayed">
        <div className={`h-px w-12 mb-1 ${isDark ? 'bg-white/15' : 'bg-black/15'}`} />
        <p className="text-xs font-medium tracking-wide" style={{ color: 'var(--rk-muted)' }}>
          Developed by{' '}
          <span className="font-bold" style={{ color: 'var(--rk-accent)' }}>
            {appConfig.developerCredit}
          </span>
        </p>
      </div>
    </div>
  );
};
