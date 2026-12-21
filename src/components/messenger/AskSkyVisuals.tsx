import React, { useEffect, useState } from 'react';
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
  xl: { box: 'w-20 h-20', icon: 'w-9 h-9', ring: '-inset-2' },
} as const;

export const AskSkyOrbAvatar: React.FC<{
  size?: keyof typeof ORB_SIZES;
  state?: AskSkyOrbState;
  className?: string;
}> = ({ size = 'md', state = 'idle', className = '' }) => {
  const dim = ORB_SIZES[size];
  const isActive = state !== 'idle';
  const spinDuration = state === 'thinking' ? 1.8 : state === 'streaming' ? 2.4 : 9;

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${dim.box} ${className}`}>
      {/* Breathing outer aura when thinking/streaming */}
      {isActive && (
        <motion.span
          aria-hidden="true"
          animate={{ scale: [0.94, 1.16, 0.94], opacity: [0.38, 0.72, 0.38] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className={`absolute ${dim.ring} rounded-full bg-gradient-to-tr from-[#0A84FF]/45 via-[#38BDF8]/40 to-[#34C782]/45 blur-[5px] pointer-events-none`}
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
          <linearGradient id="skyOrbArc" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity={isActive ? 1 : 0.7} />
            <stop offset="55%" stopColor="#0A84FF" stopOpacity={isActive ? 0.9 : 0.35} />
            <stop offset="100%" stopColor="#34C782" stopOpacity={isActive ? 0.95 : 0.6} />
          </linearGradient>
        </defs>
        <circle
          cx="20"
          cy="20"
          r="18"
          fill="none"
          stroke="url(#skyOrbArc)"
          strokeWidth={isActive ? '2.2' : '1.5'}
          strokeDasharray={isActive ? '44 20 14 20' : '28 48'}
          strokeLinecap="round"
        />
      </motion.svg>

      {/* Jewel Gradient Core */}
      <motion.div
        animate={
          isActive
            ? { scale: [1, 1.05, 1] }
            : { scale: 1 }
        }
        transition={isActive ? { duration: 1.5, repeat: Infinity, ease: 'easeInOut' } : undefined}
        className={`relative w-full h-full rounded-full flex items-center justify-center bg-gradient-to-br from-[#0A84FF] via-[#2563EB] to-[#10B981] text-white shadow-[0_8px_20px_-6px_rgba(10,132,255,0.55),inset_0_1px_1px_rgba(255,255,255,0.45)] overflow-hidden`}
      >
        {/* Specular top glint */}
        <span
          aria-hidden="true"
          className="absolute inset-x-1.5 top-0.5 h-1/3 rounded-full bg-white/25 blur-[1px] pointer-events-none"
        />
        <Sparkles className={`${dim.icon} relative z-10 drop-shadow-xs`} />
      </motion.div>
    </div>
  );
};

export const AskSkyWaveEqualizer: React.FC<{
  active?: boolean;
  colorClass?: string;
}> = ({ active = true, colorClass = 'bg-[#0A84FF]' }) => {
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
          style={{ originY: 0.5 }}
          className={`w-[2.5px] h-3.5 rounded-full ${colorClass}`}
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
      {/* Header Row with Orb + Live Mode Chip + Stop */}
      <div className="flex items-center gap-2 mb-1.5 px-1 text-[11px]">
        <AskSkyOrbAvatar size="xs" state={orbState} />
        <span className="font-bold text-[#0A84FF]">Ask Sky</span>
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-semibold text-[10px] ${
            mode === 'deep'
              ? isDark
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-emerald-500/12 text-emerald-700'
              : isDark
              ? 'bg-[#0A84FF]/20 text-sky-300'
              : 'bg-[#0A84FF]/10 text-[#0070F3]'
          }`}
        >
          {mode === 'deep' ? <Brain className="w-2.5 h-2.5" /> : <Zap className="w-2.5 h-2.5" />}
          {mode === 'deep' ? 'Deep Think' : 'Fast'}
        </span>
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={onStop}
          className="ml-0.5 px-2 py-0.5 rounded-md bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
        >
          <Square className="w-2.5 h-2.5 fill-current" />
          <span>Stop</span>
        </motion.button>
      </div>

      {/* Streaming / Thinking Card */}
      <div
        className={`relative overflow-hidden rounded-[22px] px-4 py-3 max-w-[90%] sm:max-w-[76%] border ${
          isDark
            ? 'bg-gradient-to-br from-[#0A84FF]/20 via-[#0E1E36]/90 to-emerald-500/15 border-[#0A84FF]/40 text-slate-100 shadow-[0_10px_28px_-10px_rgba(10,132,255,0.35)]'
            : 'bg-gradient-to-br from-[#EAF4FF] via-white to-[#ECFDF5] border-[#0A84FF]/30 text-slate-900 shadow-[0_10px_28px_-10px_rgba(10,132,255,0.18)]'
        }`}
      >
        {/* Top Luminous Hairline */}
        <span
          aria-hidden="true"
          className="absolute top-0 inset-x-4 h-[1.5px] bg-gradient-to-r from-transparent via-[#38BDF8] to-transparent opacity-80 pointer-events-none"
        />

        <AnimatePresence mode="wait" initial={false}>
          {partialText ? (
            <motion.div
              key="streaming-text"
              initial={{ opacity: 0.4 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.16 }}
              className="relative"
            >
              {renderContent(partialText)}
              <motion.span
                aria-hidden="true"
                animate={{ opacity: [1, 0.15, 1] }}
                transition={{ duration: 0.75, repeat: Infinity, ease: 'easeInOut' }}
                className="inline-block w-1.5 h-4 ml-1 align-middle rounded-full bg-[#0A84FF]"
              />
            </motion.div>
          ) : (
            <motion.div
              key="thinking-skeleton"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="min-w-[210px] sm:min-w-[250px] space-y-2.5 py-0.5"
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
                    className="text-xs font-bold text-[#0A84FF] dark:text-sky-300"
                  >
                    {steps[stepIdx]}
                  </motion.span>
                </AnimatePresence>
              </div>

              {/* GPU Shimmer Placeholder Lines */}
              <div className="space-y-1.5" aria-hidden="true">
                {[88, 66].map((widthPct, idx) => (
                  <div
                    key={idx}
                    style={{ width: `${widthPct}%` }}
                    className={`relative h-2 rounded-full overflow-hidden ${
                      isDark ? 'bg-white/10' : 'bg-sky-900/10'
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
                      className="absolute inset-y-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-[#38BDF8]/45 to-transparent"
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
    tint: 'from-sky-500/20 to-blue-600/10 text-[#0A84FF]',
  },
  {
    text: 'Who owes whom?',
    subtitle: 'Instant fair settlement plan',
    icon: Scale,
    tint: 'from-emerald-500/20 to-teal-500/10 text-emerald-500',
  },
  {
    text: 'Meri job salary & mess summary btao',
    subtitle: 'Shifts, OT & meal attendance',
    icon: Briefcase,
    tint: 'from-amber-500/20 to-orange-500/10 text-amber-500',
  },
  {
    text: 'Draft polite rent reminder',
    subtitle: 'Ready to copy for roommates',
    icon: BellRing,
    tint: 'from-violet-500/20 to-indigo-500/10 text-violet-500',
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
      className="h-full flex flex-col items-center justify-center text-center px-3 sm:px-6 py-6 space-y-5"
    >
      {/* Hero Animated Orb */}
      <motion.div
        animate={{ y: [0, -4, 0] }}
        transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
      >
        <AskSkyOrbAvatar size="xl" state="idle" />
      </motion.div>

      <div className="max-w-md space-y-1.5">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0A84FF]/12 border border-[#0A84FF]/25 text-[10.5px] font-bold text-[#0A84FF] dark:text-sky-300">
          <Zap className="w-3 h-3" />
          <span>Roommate AI · Live Voice &amp; Memory</span>
        </div>
        <h3
          className={`text-base sm:text-lg font-extrabold tracking-tight ${
            isDark ? 'text-white' : 'text-slate-900'
          }`}
        >
          Ask Sky AI
        </h3>
        <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">
          Talk voice-to-voice on call as a close friend or roommate advisor. Sky remembers personal context &amp; room balances.
        </p>

        {(onOpenSkyCall || onOpenMemoryVault) && (
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
            {onOpenSkyCall && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onOpenSkyCall('friend')}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0A84FF] via-[#2563EB] to-emerald-500 text-white text-xs font-bold shadow-[0_8px_20px_-6px_rgba(10,132,255,0.55)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Call Sky Voice AI</span>
              </motion.button>
            )}
            {onOpenMemoryVault && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={onOpenMemoryVault}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  isDark
                    ? 'bg-white/[0.06] border-white/15 text-slate-200 hover:bg-white/[0.1]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Brain className="w-3.5 h-3.5 text-[#0A84FF]" />
                <span>Memory Vault</span>
              </motion.button>
            )}
          </div>
        )}
      </div>

      {/* Staggered Spring Starter Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-lg w-full">
        {STARTER_PROMPTS.map((starter, idx) => {
          const Icon = starter.icon;
          return (
            <motion.button
              key={starter.text}
              type="button"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: 0.05 * idx, ease: [0.22, 1, 0.36, 1] }}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onSelectPrompt(starter.text)}
              className={`group px-3.5 py-3 rounded-2xl border text-left transition-colors cursor-pointer flex items-center gap-3 min-h-[56px] ${
                isDark
                  ? 'bg-white/[0.05] border-white/10 hover:bg-white/[0.09] hover:border-[#0A84FF]/40 text-slate-100'
                  : 'bg-white/90 border-slate-200/90 hover:bg-white hover:border-[#0A84FF]/45 text-slate-800 shadow-xs'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl bg-gradient-to-br ${starter.tint} flex items-center justify-center shrink-0`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold truncate">{starter.text}</p>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                  {starter.subtitle}
                </p>
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0A84FF] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0" />
            </motion.button>
          );
        })}
      </div>
    </motion.div>
  );
};
