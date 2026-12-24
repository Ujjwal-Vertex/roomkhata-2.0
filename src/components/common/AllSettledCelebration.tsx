import React, { useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { formatINR } from '../../lib/currency';
import { triggerHaptic } from '../../lib/haptics';

import { FEEDBACK_DISMISSED_KEY, FEEDBACK_SENT_KEY } from '../../services/feedbackService';

interface AllSettledCelebrationProps {
  totalExpensePaise: number;
  totalSettledPaise: number;
  settlementCount: number;
  onShareCard?: () => void;
  onOpenFeedback?: () => void;
}

const CONFETTI_SPECS = [
  { x: -118, y: -56, r: -140, c: '#10B981', d: 0.0 },
  { x: -82, y: -74, r: 120, c: '#F59E0B', d: 0.05 },
  { x: -46, y: -82, r: -90, c: '#06B6D4', d: 0.08 },
  { x: 0, y: -88, r: 160, c: '#8B5CF6', d: 0.02 },
  { x: 46, y: -82, r: -120, c: '#EC4899', d: 0.07 },
  { x: 84, y: -72, r: 140, c: '#10B981', d: 0.04 },
  { x: 118, y: -52, r: -160, c: '#F59E0B', d: 0.09 },
  { x: -96, y: -24, r: 95, c: '#06B6D4', d: 0.1 },
  { x: 96, y: -22, r: -110, c: '#8B5CF6', d: 0.06 },
  { x: -24, y: -62, r: 180, c: '#34D399', d: 0.11 },
  { x: 26, y: -64, r: -180, c: '#FBBF24', d: 0.03 },
  { x: -64, y: -44, r: 75, c: '#F472B6', d: 0.12 },
];

export const AllSettledCelebration: React.FC<AllSettledCelebrationProps> = ({
  totalExpensePaise,
  totalSettledPaise,
  settlementCount,
  onShareCard,
  onOpenFeedback,
}) => {
  const { isDark } = useTheme();
  const { language } = useLanguage();
  const [burstKey, setBurstKey] = useState(1);
  const [hideFeedbackPrompt, setHideFeedbackPrompt] = useState(() => {
    try {
      return Boolean(
        localStorage.getItem(FEEDBACK_SENT_KEY) || localStorage.getItem(FEEDBACK_DISMISSED_KEY)
      );
    } catch {
      return true;
    }
  });

  const replayBurst = () => {
    triggerHaptic('success');
    setBurstKey((k) => k + 1);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className={`relative overflow-hidden rounded-3xl border p-5 sm:p-6 ${
        isDark
          ? 'bg-gradient-to-br from-emerald-950/75 via-[#0E2019]/90 to-[#0B1813]/95 border-emerald-400/25 shadow-[0_18px_42px_-16px_rgba(16,185,129,0.28)]'
          : 'bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 border-emerald-200 shadow-[0_14px_34px_-14px_rgba(16,185,129,0.24)]'
      }`}
    >
      {/* Subtle compositor-only confetti burst */}
      <div
        key={burstKey}
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 w-0 h-0"
      >
        {CONFETTI_SPECS.map((p, idx) => (
          <span
            key={idx}
            className="rk-confetti-piece absolute w-2 h-2 rounded-[2px]"
            style={
              {
                backgroundColor: p.c,
                '--tx': `${p.x}px`,
                '--ty': `${p.y}px`,
                '--rot': `${p.r}deg`,
                animationDelay: `${p.d}s`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <button
            type="button"
            onClick={replayBurst}
            title="Celebrate again"
            className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30 shrink-0 cursor-pointer active:scale-90 transition-transform"
          >
            <CheckCircle2 className="w-6 h-6" strokeWidth={2.4} />
          </button>
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className={`text-base sm:text-lg font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {language === 'hi' ? 'सब हिसाब क्लियर है!' : 'All Clear · Zero Pending!'}
              </h3>
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            </div>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-emerald-200/75' : 'text-emerald-900/70'}`}>
              {language === 'hi'
                ? 'रूम में किसी पर कोई बकाया नहीं बचा है।'
                : 'Every roommate is settled up with ₹0 pending balance.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div
            className={`px-3 py-2 rounded-xl border text-right tabular-nums ${
              isDark
                ? 'bg-black/25 border-emerald-400/20 text-emerald-300'
                : 'bg-white/90 border-emerald-200 text-emerald-800'
            }`}
          >
            <span className="block text-[10px] font-bold uppercase tracking-wider opacity-70">
              {language === 'hi' ? 'कुल खर्च' : 'Total Spent'}
            </span>
            <span className="text-sm font-black font-mono">{formatINR(totalExpensePaise)}</span>
          </div>

          <div
            className={`px-3 py-2 rounded-xl border text-right tabular-nums ${
              isDark
                ? 'bg-black/25 border-emerald-400/20 text-teal-300'
                : 'bg-white/90 border-emerald-200 text-teal-800'
            }`}
          >
            <span className="block text-[10px] font-bold uppercase tracking-wider opacity-70">
              {settlementCount} {language === 'hi' ? 'सेटल' : 'Cleared'}
            </span>
            <span className="text-sm font-black font-mono">{formatINR(totalSettledPaise)}</span>
          </div>

          {onShareCard && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onShareCard();
              }}
              className="px-3.5 py-2.5 rounded-xl text-white text-xs font-bold shadow-sm active:scale-95 transition-all cursor-pointer"
              style={{ background: 'var(--rk-gradient)' }}
            >
              {language === 'hi' ? 'कार्ड शेयर करें' : 'Share Card'}
            </button>
          )}
        </div>
      </div>

      {onOpenFeedback && !hideFeedbackPrompt && (
        <div
          className={`relative z-10 mt-3.5 pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-[11.5px] ${
            isDark ? 'border-emerald-400/15 text-emerald-100/80' : 'border-emerald-200/80 text-emerald-900/80'
          }`}
        >
          <span>Enjoying the new RoomKhata experience?</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onOpenFeedback();
              }}
              className="px-2.5 py-1 rounded-lg font-bold text-white cursor-pointer"
              style={{ background: 'var(--rk-gradient)' }}
            >
              Share Feedback
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.setItem(FEEDBACK_DISMISSED_KEY, '1');
                } catch {
                  // ignore
                }
                setHideFeedbackPrompt(true);
              }}
              className="px-2 py-1 rounded-lg opacity-65 hover:opacity-100 cursor-pointer"
            >
              Later
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
};
