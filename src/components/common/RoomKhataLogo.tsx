import React, { useId } from 'react';
import { PaletteThemeId } from '../../lib/themeEngine';

export interface RoomKhataLogoProps {
  variant?: 'full' | 'icon' | 'light' | 'dark' | 'splash';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  paletteId?: PaletteThemeId;
  className?: string;
  showTagline?: boolean;
}

const ICON_PX: Record<NonNullable<RoomKhataLogoProps['size']>, string> = {
  xs: 'w-7 h-7 rounded-[9px]',
  sm: 'w-9 h-9 rounded-[11px]',
  md: 'w-11 h-11 rounded-[13px]',
  lg: 'w-16 h-16 rounded-[19px]',
  xl: 'w-20 h-20 rounded-[24px]',
};

const PALETTE_GRADIENTS: Record<
  PaletteThemeId,
  { start: string; mid: string; end: string; accentStart: string; accentEnd: string }
> = {
  'emerald-elite': {
    start: '#052E22',
    mid: '#0E543C',
    end: '#1C875C',
    accentStart: '#6EE7B7',
    accentEnd: '#10B981',
  },
  'midnight-aurora': {
    start: '#0B1226',
    mid: '#3730A3',
    end: '#0E7490',
    accentStart: '#67E8F9',
    accentEnd: '#6366F1',
  },
  'royal-luxe': {
    start: '#140B24',
    mid: '#5B21B6',
    end: '#92400E',
    accentStart: '#FDE68A',
    accentEnd: '#F59E0B',
  },
  'arctic-glass': {
    start: '#082F49',
    mid: '#0369A1',
    end: '#0EA5E9',
    accentStart: '#E0F2FE',
    accentEnd: '#38BDF8',
  },
  'sunset-flame': {
    start: '#431407',
    mid: '#C2410C',
    end: '#BE123C',
    accentStart: '#FDE047',
    accentEnd: '#FB7185',
  },
};

export const RoomKhataEmblemSvg: React.FC<{
  paletteId?: PaletteThemeId;
  forceLightSurface?: boolean;
  className?: string;
}> = ({ paletteId = 'emerald-elite', forceLightSurface = false, className = 'w-full h-full' }) => {
  const uid = useId().replace(/:/g, '');
  const colors = PALETTE_GRADIENTS[paletteId] || PALETTE_GRADIENTS['emerald-elite'];

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`rk-bg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={forceLightSurface ? '#F8FAFC' : colors.start} />
          <stop offset="52%" stopColor={forceLightSurface ? '#E2F2EA' : colors.mid} />
          <stop offset="100%" stopColor={forceLightSurface ? '#CCF0DF' : colors.end} />
        </linearGradient>
        <linearGradient id={`rk-accent-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.accentStart} />
          <stop offset="100%" stopColor={colors.accentEnd} />
        </linearGradient>
        <linearGradient id={`rk-ink-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={forceLightSurface ? '#064E3B' : '#FFFFFF'} />
          <stop offset="100%" stopColor={forceLightSurface ? '#143D2E' : '#E2F8EE'} />
        </linearGradient>
      </defs>

      {/* Rounded Brand Squircle */}
      <rect x="8" y="8" width="496" height="496" rx="124" fill={`url(#rk-bg-${uid})`} />
      <rect
        x="16"
        y="16"
        width="480"
        height="480"
        rx="116"
        fill="none"
        stroke={forceLightSurface ? '#064E3B' : '#FFFFFF'}
        strokeOpacity={forceLightSurface ? '0.12' : '0.16'}
        strokeWidth="6"
      />

      {/* Precision Geometric House Roof Spine */}
      <path
        d="M96 226 L256 104 L416 226 L388 258 L256 156 L124 258 Z"
        fill={`url(#rk-ink-${uid})`}
      />

      {/* Open Room Ledger Cradle */}
      <path
        d="M138 258 V364 C138 380 150 392 166 392 H346 C362 392 374 380 374 364 V258"
        fill="none"
        stroke={`url(#rk-accent-${uid})`}
        strokeWidth="16"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Precision Geometric RK Monogram */}
      {/* R Pillar + Bow + Leg */}
      <path
        d="M174 238 H222 C244 238 256 250 256 268 C256 284 246 294 231 297 L258 348 H226 L203 302 H198 V348 H174 Z M198 259 V282 H218 C227 282 232 277 232 270 C232 263 227 259 218 259 Z"
        fill={`url(#rk-ink-${uid})`}
      />

      {/* K Pillar + Dynamic Check-Slash Geometry */}
      <path
        d="M276 238 H300 V284 L334 238 H362 L322 290 L364 348 H334 L300 301 V348 H276 Z"
        fill={`url(#rk-accent-${uid})`}
      />

      {/* Roof Apex Precision Node */}
      <circle cx="256" cy="196" r="14" fill={`url(#rk-accent-${uid})`} />
    </svg>
  );
};

export const RoomKhataLogo: React.FC<RoomKhataLogoProps> = ({
  variant = 'full',
  size = 'md',
  paletteId = 'emerald-elite',
  className = '',
  showTagline = false,
}) => {
  const isLightText = variant === 'dark' || variant === 'splash';
  const isDarkText = variant === 'light';

  const titleSizeClass =
    size === 'xl' || variant === 'splash'
      ? 'text-2xl sm:text-3xl'
      : size === 'lg'
      ? 'text-xl'
      : size === 'md'
      ? 'text-base sm:text-lg'
      : 'text-sm sm:text-base';

  const emblem = (
    <div
      className={`${ICON_PX[size]} shrink-0 overflow-hidden shadow-[0_8px_22px_-6px_rgba(6,78,59,0.45)] ring-1 ring-white/20`}
    >
      <RoomKhataEmblemSvg paletteId={paletteId} forceLightSurface={isDarkText} />
    </div>
  );

  if (variant === 'icon') {
    return <div className={`inline-flex items-center justify-center ${className}`}>{emblem}</div>;
  }

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {emblem}
      <div className="min-w-0 leading-tight">
        <div className="flex items-center gap-1.5">
          <span
            className={`font-extrabold tracking-tight ${titleSizeClass} ${
              isLightText
                ? 'text-white'
                : isDarkText
                ? 'text-[#0F241B]'
                : 'text-[#0F241B] dark:text-[#F0FAF5]'
            }`}
          >
            ROOMKHATA
          </span>
          <span
            className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold font-mono tracking-wider text-white shadow-2xs"
            style={{ background: 'var(--rk-gradient, linear-gradient(135deg, #064E3B, #34C782))' }}
          >
            2.0
          </span>
        </div>
        {(showTagline || variant === 'splash') && (
          <p
            className={`text-[11px] font-medium tracking-wide truncate ${
              isLightText
                ? 'text-white/75'
                : isDarkText
                ? 'text-[#506D60]'
                : 'text-[#506D60] dark:text-[#8FB3A2]'
            }`}
          >
            Smart Living. Smarter Management.
          </p>
        )}
      </div>
    </div>
  );
};
