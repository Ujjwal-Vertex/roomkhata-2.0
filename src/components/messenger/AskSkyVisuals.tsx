import React, { useEffect, useId, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  Wallet,
  Scale,
  BellRing,
  Briefcase,
  ArrowUpRight,
  Zap,
  Brain,
  Square,
  PhoneCall,
} from 'lucide-react';
import type { AskSkyMode } from '../../services/askSkyService';

export type AskSkyOrbState = 'idle' | 'thinking' | 'streaming' | 'speaking';

const ORB_SIZES = {
  xs: { box: 'w-7 h-7', icon: 'w-3.5 h-3.5', ring: '-inset-0.5' },
  sm: { box: 'w-8 h-8', icon: 'w-4 h-4', ring: '-inset-1' },
  md: { box: 'w-10 h-10', icon: 'w-5 h-5', ring: '-inset-1' },
  lg: { box: 'w-14 h-14', icon: 'w-6 h-6', ring: '-inset-1.5' },
  xl: { box: 'w-[clamp(58px,11vmin,88px)] h-[clamp(58px,11vmin,88px)]', icon: 'w-[44%] h-[44%]', ring: '-inset-[11%]' },
} as const;

export const AskSkyOrbAvatar: React.FC<{
  size?: keyof typeof ORB_SIZES;
  state?: AskSkyOrbState;
  className?: string;
}> = ({ size = 'md', state = 'idle', className = '' }) => {
  const gradId = useId();
  const dim = ORB_SIZES[size];
  const isActive = state !== 'idle';
  const spinDuration = state === 'thinking' ? 1.8 : state === 'streaming' ? 2.4 : 11;

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${dim.box} ${className}`}>
      {/* Breathing outer aura when thinking/streaming */}
      {isActive && (
        <motion.span
          aria-hidden="true"
          animate={{ scale: [0.94, 1.15, 0.94], opacity: [0.34, 0.68, 0.34] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className={`absolute ${dim.ring} rounded-full blur-[6px] pointer-events-none`}
          style={{ background: 'var(--rk-gradient)' }}
        />
      )}

      {/* Smooth SVG orbital halo */}
      <motion.svg
        aria-hidden="true"
        viewBox="0 0 40 40"
        animate={{ rotate: 360 }}
        transition={{ duration: spinDuration, repeat: Infinity, ease: 'linear' }}
        className={`absolute ${dim.ring} w-auto h-auto pointer-events-none`}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--rk-accent)" stopOpacity={isActive ? 1 : 0.68} />
            <stop offset="55%" stopColor="var(--rk-mint)" stopOpacity={isActive ? 0.9 : 0.32} />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity={isActive ? 0.95 : 0.55} />
          </linearGradient>
        </defs>
        <circle
          cx="20"
          cy="20"
          r="18"
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={isActive ? '2.2' : '1.4'}
          strokeDasharray={isActive ? '44 20 14 20' : '28 48'}
          strokeLinecap="round"
        />
      </motion.svg>

      {/* Theme-Synced Jewel Core */}
      <motion.div
        animate={isActive ? { scale: [1, 1.05, 1] } : { scale: 1 }}
        transition={isActive ? { duration: 1.5, repeat: Infinity, ease: 'easeInOut' } : undefined}
        className="relative w-full h-full rounded-full flex items-center justify-center text-white overflow-hidden"
        style={{
          background: 'var(--rk-gradient)',
          boxShadow: '0 8px 22px -6px var(--rk-fab-shadow), inset 0 1px 1px rgba(255,255,255,0.4)',
        }}
      >
        <span
          aria-hidden="true"
          className="absolute inset-x-[18%] top-[6%] h-[32%] rounded-full bg-white/25 blur-[1.5px] pointer-events-none"
        />
        <Sparkles className={`${dim.icon} relative z-10 drop-shadow-xs`} />
      </motion.div>
    </div>
  );
};

export const AskSkyWaveEqualizer: React.FC<{
  active?: boolean;
  colorClass?: string;
}> = ({ active = true, colorClass }) => {
  const heights = [0.45, 0.9, 0.65, 1, 0.55];
  return (
    <div className="inline-flex items-center gap-[2.5px] h-4" aria-hidden="true">
      {heights.map((maxScale, idx) => (
        <motion.span
          key={idx}
          animate={
            active
              ? {
                  scaleY: [0.35, maxScale, 0.4],
                }
              : { scaleY: 0.35 }
          }
          transition={
            active
              ? {
                  duration: 0.75 + idx * 0.08,
                  repeat: Infinity,
                  repeatType: 'reverse',
                  ease: 'easeInOut',
                  delay: idx * 0.09,
                }
              : undefined
          }
          style={{
            originY: 0.5,
            ...(colorClass ? {} : { backgroundColor: 'var(--rk-accent)' }),
          }}
          className={`w-[2.5px] h-3.5 rounded-full ${colorClass || ''}`}
        />
      ))}
    </div>
  );
};

const FAST_THINKING_STEPS = [
  'Reading room ledger...',
  'Checking live splits...',
  'Preparing fast reply...',
];

const DEEP_THINKING_STEPS = [
  'Auditing expenses & shares...',
  'Verifying balances step-by-step...',
  'Structuring accurate answer...',
];

export const AskSkyStreamingBubble: React.FC<{
  mode: AskSkyMode;
  partialText: string;
  isDark: boolean;
  onStop: () => void;
  renderContent: (text: string) => React.ReactNode;
}> = ({ mode, partialText, isDark, onStop, renderContent }) => {
  const steps = mode === 'deep' ? DEEP_THINKING_STEPS : FAST_THINKING_STEPS;
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (partialText) return;
    setStepIdx(0);
    const id = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % steps.length);
    }, 1050);
    return () => window.clearInterval(id);
  }, [partialText, steps.length]);

  const orbState: AskSkyOrbState = partialText ? 'streaming' : 'thinking';

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.98 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col items-start mt-3"
    >
      {/* Header Row with Orb + Quiet Mode Metadata + Accessible Stop */}
      <div className="flex items-center gap-2 mb-1.5 px-1 text-[11px] flex-wrap">
        <AskSkyOrbAvatar size="xs" state={orbState} />
        <span className="font-bold rk-accent-text">Ask Sky</span>
        <span className="text-slate-400">·</span>
        <span className="inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400 text-[10.5px]">
          {mode === 'deep' ? <Brain className="w-3 h-3" /> : <Zap className="w-3 h-3" />}
          <span>{mode === 'deep' ? 'Deep Think' : 'Fast'}</span>
        </span>
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onStop}
          className="ml-1 min-h-[28px] px-2.5 rounded-lg bg-rose-500/12 hover:bg-rose-500/22 text-rose-600 dark:text-rose-400 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
        >
          <Square className="w-2.5 h-2.5 fill-current" />
          <span>Stop</span>
        </motion.button>
      </div>

      {/* Theme-Synced Streaming / Thinking Card */}
      <div
        className={`relative overflow-hidden rounded-[22px] px-4 py-3 max-w-[92%] sm:max-w-[80%] lg:max-w-[min(74ch,76%)] border ${
          isDark
            ? 'text-slate-100 shadow-[0_12px_28px_-14px_rgba(0,0,0,0.65)]'
            : 'text-slate-900 shadow-[0_8px_24px_-14px_rgba(15,23,42,0.18)]'
        }`}
        style={{
          background: 'var(--rk-surface-panel)',
          borderColor: 'var(--rk-border-hover)',
        }}
      >
        {/* Top Luminous Theme Hairline */}
        <span
          aria-hidden="true"
          className="absolute top-0 inset-x-4 h-[1.5px] opacity-75 pointer-events-none"
          style={{
            background: 'linear-gradient(90deg, transparent 0%, var(--rk-accent) 50%, transparent 100%)',
          }}
        />

        <AnimatePresence mode="wait" initial={false}>
          {partialText ? (
            <motion.div
              key="streaming-text"
              initial={{ opacity: 0.45 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.16 }}
              className="relative"
            >
              {renderContent(partialText)}
              <motion.span
                aria-hidden="true"
                animate={{ opacity: [1, 0.15, 1] }}
                transition={{ duration: 0.75, repeat: Infinity, ease: 'easeInOut' }}
                className="inline-block w-1.5 h-4 ml-1 align-middle rounded-full"
                style={{ backgroundColor: 'var(--rk-accent)' }}
              />
            </motion.div>
          ) : (
            <motion.div
              key="thinking-skeleton"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="min-w-[min(230px,72vw)] space-y-2.5 py-0.5"
            >
              <div className="flex items-center gap-2.5">
                <AskSkyWaveEqualizer active />
                <AnimatePresence mode="wait">
                  <motion.span
                    key={stepIdx}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                    className="text-xs font-bold rk-accent-text"
                  >
                    {steps[stepIdx]}
                  </motion.span>
                </AnimatePresence>
              </div>

              {/* GPU Shimmer Placeholder Lines */}
              <div className="space-y-1.5" aria-hidden="true">
                {[88, 64].map((widthPct, idx) => (
                  <div
                    key={idx}
                    style={{ width: `${widthPct}%` }}
                    className={`relative h-2 rounded-full overflow-hidden ${
                      isDark ? 'bg-white/10' : 'bg-slate-900/10'
                    }`}
                  >
                    <motion.div
                      animate={{ x: ['-100%', '120%'] }}
                      transition={{
                        duration: 1.15,
                        repeat: Infinity,
                        ease: 'easeInOut',
                        delay: idx * 0.15,
                      }}
                      className="absolute inset-y-0 w-1/2 rounded-full opacity-55"
                      style={{
                        background:
                          'linear-gradient(90deg, transparent 0%, var(--rk-accent) 50%, transparent 100%)',
                      }}
                    />
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};

const STARTER_PROMPTS = [
  {
    text: 'Summarize room spending',
    subtitle: 'Total, top spenders & shares',
    icon: Wallet,
    tint: 'from-sky-500/18 to-blue-600/8 text-sky-600 dark:text-sky-300',
  },
  {
    text: 'Who owes whom?',
    subtitle: 'Instant fair settlement plan',
    icon: Scale,
    tint: 'from-emerald-500/18 to-teal-500/8 text-emerald-600 dark:text-emerald-300',
  },
  {
    text: 'Meri job salary & mess summary btao',
    subtitle: 'Shifts, OT & meal attendance',
    icon: Briefcase,
    tint: 'from-amber-500/18 to-orange-500/8 text-amber-600 dark:text-amber-300',
  },
  {
    text: 'Draft polite rent reminder',
    subtitle: 'Ready to copy for roommates',
    icon: BellRing,
    tint: 'from-violet-500/18 to-indigo-500/8 text-violet-600 dark:text-violet-300',
  },
];

export const AskSkyStarterHero: React.FC<{
  isDark: boolean;
  onSelectPrompt: (prompt: string) => void;
  onOpenSkyCall?: (mode?: 'friend' | 'room') => void;
  onOpenMemoryVault?: () => void;
}> = ({ isDark, onSelectPrompt, onOpenSkyCall, onOpenMemoryVault }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="min-h-full w-full flex flex-col items-center justify-center text-center px-[clamp(0.5rem,2.5vw,1.5rem)] py-[clamp(0.75rem,3.5dvh,2.25rem)] gap-[clamp(0.9rem,2.8dvh,1.5rem)]"
    >
      {/* Proportionally Scaled Animated Orb */}
      <motion.div
        animate={{ y: [0, -3, 0] }}
        transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut' }}
        className="shrink-0"
      >
        <AskSkyOrbAvatar size="xl" state="idle" />
      </motion.div>

      <div className="max-w-lg space-y-1.5 px-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] rk-accent-text opacity-90">
          Roommate AI · Voice &amp; Memory
        </p>
        <h3
          className={`text-[clamp(1.25rem,3.2vw,1.85rem)] font-extrabold tracking-tight leading-tight ${
            isDark ? 'text-white' : 'text-slate-900'
          }`}
          style={{ textWrap: 'balance' }}
        >
          Ask Sky AI
        </h3>
        <p className="text-[clamp(0.78rem,1.8vw,0.9rem)] text-slate-500 dark:text-slate-400 leading-relaxed max-w-md mx-auto">
          Talk voice-to-voice on call as a close friend or room advisor. Sky remembers personal context &amp; room balances.
        </p>

        {(onOpenSkyCall || onOpenMemoryVault) && (
          <div className="pt-2.5 flex flex-wrap items-center justify-center gap-2.5">
            {onOpenSkyCall && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onOpenSkyCall('friend')}
                className="min-h-[44px] px-5 rounded-2xl text-white text-xs sm:text-[13px] font-bold inline-flex items-center gap-2 cursor-pointer transition-transform hover:brightness-105"
                style={{
                  background: 'var(--rk-gradient)',
                  boxShadow: '0 10px 24px -8px var(--rk-fab-shadow)',
                }}
              >
                <PhoneCall className="w-4 h-4 shrink-0" />
                <span>Call Sky Voice AI</span>
              </motion.button>
            )}
            {onOpenMemoryVault && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={onOpenMemoryVault}
                className={`min-h-[44px] px-4 rounded-2xl border text-xs sm:text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-white/[0.06] border-white/14 text-slate-100 hover:bg-white/[0.11]'
                    : 'bg-white border-slate-200/90 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Brain className="w-4 h-4 rk-accent-text shrink-0" />
                <span>Memory Vault</span>
              </motion.button>
            )}
          </div>
        )}
      </div>

      {/* Ratio-Adaptive Starter Grid with readable natural wrapping */}
      <div className="grid grid-cols-1 min-[440px]:grid-cols-2 gap-2.5 w-full max-w-2xl">
        {STARTER_PROMPTS.map((starter, idx) => {
          const Icon = starter.icon;
          return (
            <motion.button
              key={starter.text}
              type="button"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: 0.045 * idx, ease: [0.22, 1, 0.36, 1] }}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onSelectPrompt(starter.text)}
              className={`group px-3.5 py-3 rounded-2xl border text-left transition-colors cursor-pointer flex items-center gap-3 min-h-[60px] ${
                isDark
                  ? 'bg-white/[0.05] border-white/10 hover:bg-white/[0.09] text-slate-100'
                  : 'bg-white/92 border-slate-200/90 hover:bg-white text-slate-800 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)]'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl bg-gradient-to-br ${starter.tint} flex items-center justify-center shrink-0`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs sm:text-[12.5px] font-bold leading-snug line-clamp-2 break-words">
                  {starter.text}
                </p>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 truncate">
                  {starter.subtitle}
                </p>
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[var(--rk-accent)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0" />
            </motion.button>
          );
        })}
      </div>
    </motion.div>
  );
};
