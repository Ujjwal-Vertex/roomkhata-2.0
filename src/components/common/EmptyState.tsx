import React from 'react';
import { motion } from 'motion/react';
import { useTheme } from '../../context/ThemeContext';

type EmptyVariant = 'expenses' | 'settlements' | 'dues' | 'groceries' | 'notices' | 'members' | 'files' | 'bills' | 'celebration' | 'default';

interface EmptyStateProps {
  variant?: EmptyVariant;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

const EmptyArtwork: React.FC<{ variant: EmptyVariant }> = ({ variant }) => {
  return (
    <motion.svg
      width="88"
      height="72"
      viewBox="0 0 88 72"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="mx-auto mb-3"
      aria-hidden="true"
      animate={{ y: [0, -4, 0] }}
      transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
    >
      <rect
        x="14"
        y="10"
        width="60"
        height="48"
        rx="12"
        fill="var(--rk-accent-soft)"
        stroke="var(--rk-border-hover)"
        strokeWidth="1.5"
      />
      <rect
        x="24"
        y="20"
        width="40"
        height="6"
        rx="3"
        fill="var(--rk-accent)"
        fillOpacity="0.45"
      />
      {variant === 'expenses' && (
        <>
          <rect x="24" y="32" width="24" height="5" rx="2.5" fill="var(--rk-accent)" fillOpacity="0.28" />
          <circle cx="58" cy="40" r="8" fill="var(--rk-accent)" fillOpacity="0.85" />
          <path d="M55 40H61M58 37V43" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {variant === 'settlements' && (
        <>
          <path
            d="M30 38H58M58 38L53 33M58 38L53 43"
            stroke="var(--rk-accent)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M58 46H30M30 46L35 41M30 46L35 51"
            stroke="var(--rk-accent)"
            strokeOpacity="0.55"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {variant === 'dues' && (
        <>
          <rect x="34" y="34" width="20" height="16" rx="4" stroke="var(--rk-accent)" strokeWidth="2" />
          <path d="M38 34V31C38 27.7 40.7 25 44 25C47.3 25 50 27.7 50 31V34" stroke="var(--rk-accent)" strokeWidth="2" />
        </>
      )}
      {variant === 'groceries' && (
        <>
          <path d="M27 33H61L57 48H31L27 33Z" stroke="var(--rk-accent)" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="35" cy="53" r="2.2" fill="var(--rk-accent)" />
          <circle cx="53" cy="53" r="2.2" fill="var(--rk-accent)" />
        </>
      )}
      {variant === 'notices' && (
        <>
          <circle cx="44" cy="39" r="9" fill="var(--rk-accent)" fillOpacity="0.2" stroke="var(--rk-accent)" strokeWidth="2" />
          <path d="M44 35V40M44 43.5H44.01" stroke="var(--rk-accent)" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
      {variant === 'celebration' && (
        <>
          <circle cx="44" cy="39" r="11" fill="var(--rk-accent)" fillOpacity="0.2" stroke="var(--rk-accent)" strokeWidth="2.2" />
          <path d="M39 39.5L42.5 43L49.5 35.5" stroke="var(--rk-accent)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {variant === 'files' && (
        <>
          <path d="M27 32H39L42 36H61V50H27V32Z" fill="var(--rk-accent)" fillOpacity="0.16" stroke="var(--rk-accent)" strokeWidth="2" strokeLinejoin="round" />
          <path d="M36 43H52" stroke="var(--rk-accent)" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {variant === 'bills' && (
        <>
          <rect x="31" y="30" width="26" height="22" rx="4" fill="var(--rk-accent)" fillOpacity="0.14" stroke="var(--rk-accent)" strokeWidth="2" />
          <path d="M36 37H52M36 42H46" stroke="var(--rk-accent)" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {(variant === 'members' || variant === 'default') && (
        <>
          <circle cx="38" cy="37" r="6" stroke="var(--rk-accent)" strokeWidth="2" />
          <path d="M28 50C29.5 45.5 33.4 43 38 43C42.6 43 46.5 45.5 48 50" stroke="var(--rk-accent)" strokeWidth="2" strokeLinecap="round" />
          <circle cx="54" cy="35" r="4.5" stroke="var(--rk-accent)" strokeOpacity="0.6" strokeWidth="1.8" />
        </>
      )}
    </motion.svg>
  );
};

export const EmptyState: React.FC<EmptyStateProps> = ({
  variant = 'default',
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondaryAction,
  className = '',
}) => {
  const { isDark } = useTheme();

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className={`rk-card text-center py-10 px-5 sm:px-8 ${className}`}
    >
      <EmptyArtwork variant={variant} />
      <h3 className={`text-sm sm:text-base font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
        {title}
      </h3>
      <p className={`text-xs mt-1.5 max-w-md mx-auto leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
        {description}
      </p>

      {(actionLabel || secondaryLabel) && (
        <div className="mt-4 flex items-center justify-center gap-2.5 flex-wrap">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white shadow-xs transition-transform active:scale-95 cursor-pointer"
              style={{ background: 'var(--rk-gradient)' }}
            >
              {actionLabel}
            </button>
          )}
          {secondaryLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className={`px-4 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                isDark
                  ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.1] text-slate-200'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              {secondaryLabel}
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
};
