import React, { useEffect, useState } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import { RoomKhataLogo } from './RoomKhataLogo';
import {
  Palette,
  Sparkles,
  BarChart3,
  Bell,
  ArrowRight,
  ChevronLeft,
  X,
  Check,
} from 'lucide-react';

export const RK_V2_TOUR_STORAGE_KEY = 'rk_v2_tour_seen';

interface ReleaseTourModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToTab?: (tab: string) => void;
  onOpenNotifications?: () => void;
}

const TOUR_STEPS = [
  {
    id: 'themes',
    eyebrow: '01 · Visual Identity',
    title: '5-Theme Gradient Studio',
    description:
      'Switch effortlessly between Emerald Elite, Midnight Aurora, Royal Luxe, Arctic Glass, and Sunset Flame—with Day, Night, or System mode, UI density, and font scaling.',
    icon: Palette,
    actionLabel: 'Open Theme Studio',
    actionTab: 'settings',
  },
  {
    id: 'ai',
    eyebrow: '02 · High-Speed Assistant',
    title: 'Meet ROOMKHATA AI 2.0',
    description:
      'Ask natural questions about room expenses, settle balances, or calculate mess & overtime math directly inside Messenger with starter chips, Copy, and Regenerate controls.',
    icon: Sparkles,
    actionLabel: 'Try ROOMKHATA AI',
    actionTab: 'messenger',
  },
  {
    id: 'dashboard',
    eyebrow: '03 · Executive Analytics',
    title: 'Dashboard 2.0 & Date Filters',
    description:
      'Filter spending by Today, This Week, This Month, All Time, or a Custom window—complete with interactive Recharts breakdowns, Room Insights, and Activity Timeline.',
    icon: BarChart3,
    actionLabel: 'Explore Statements',
    actionTab: 'reports',
  },
  {
    id: 'notifications',
    eyebrow: '04 · Proactive Control',
    title: 'Smart Notification Center',
    description:
      'See pending dues, unread chats, budget alerts, and today’s missing job shift or mess meal reminders in one actionable inbox right from the top bar.',
    icon: Bell,
    actionLabel: 'Open Alerts Inbox',
    actionTab: 'notifications',
  },
];

export const ReleaseTourModal: React.FC<ReleaseTourModalProps> = ({
  isOpen,
  onClose,
  onNavigateToTab,
  onOpenNotifications,
}) => {
  const { isDark, paletteTheme } = useTheme();
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setStepIdx(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  const markSeen = () => {
    try {
      localStorage.setItem(RK_V2_TOUR_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleDismiss = () => {
    triggerHaptic('light');
    markSeen();
    onClose();
  };

  const handleStepAction = () => {
    const current = TOUR_STEPS[stepIdx];
    triggerHaptic('selection');
    markSeen();
    onClose();
    if (current.actionTab === 'notifications') {
      onOpenNotifications?.();
    } else if (onNavigateToTab) {
      onNavigateToTab(current.actionTab);
    }
  };

  if (!isOpen) return null;

  const step = TOUR_STEPS[stepIdx];
  const Icon = step.icon;
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-[125] flex items-center justify-center p-3.5 sm:p-5 bg-black/65 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to ROOMKHATA 2.0 Tour"
      onClick={handleDismiss}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`ios-glass-panel w-full max-w-lg rounded-3xl overflow-hidden animate-scale-up ${
          isDark ? 'text-slate-100' : 'text-slate-900'
        }`}
      >
        {/* Top Hero Banner */}
        <div
          className="px-5 py-5 text-white relative overflow-hidden"
          style={{ background: 'var(--rk-hero-gradient)' }}
        >
          <div className="flex items-center justify-between gap-3">
            <RoomKhataLogo variant="dark" size="sm" paletteId={paletteTheme} />
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Skip welcome tour"
              className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/80 mt-4">
            What&apos;s New in ROOMKHATA 2.0
          </p>
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight mt-0.5">
            Smart Living. Smarter Management.
          </h2>
        </div>

        {/* Step Content */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-3.5">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-sm"
              style={{ background: 'var(--rk-gradient)' }}
            >
              <Icon className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p
                className="text-[11px] font-mono font-bold uppercase tracking-wider"
                style={{ color: 'var(--rk-accent)' }}
              >
                {step.eyebrow}
              </p>
              <h3 className="text-base sm:text-lg font-extrabold tracking-tight mt-0.5">
                {step.title}
              </h3>
              <p className={`text-xs sm:text-sm mt-1.5 leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {step.description}
              </p>
            </div>
          </div>

          {/* Step Dots */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1.5">
              {TOUR_STEPS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setStepIdx(idx);
                  }}
                  aria-label={`Go to tour step ${idx + 1}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === stepIdx
                      ? 'w-7'
                      : `w-2 ${isDark ? 'bg-white/20 hover:bg-white/35' : 'bg-slate-300 hover:bg-slate-400'}`
                  }`}
                  style={idx === stepIdx ? { background: 'var(--rk-accent)' } : undefined}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={handleStepAction}
              className="text-xs font-bold hover:underline flex items-center gap-1 cursor-pointer"
              style={{ color: 'var(--rk-accent)' }}
            >
              <span>{step.actionLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Footer Buttons */}
          <div
            className={`pt-4 border-t flex items-center justify-between gap-2 ${
              isDark ? 'border-white/[0.08]' : 'border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={handleDismiss}
              className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Skip Tour
            </button>

            <div className="flex items-center gap-2">
              {stepIdx > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setStepIdx((prev) => Math.max(0, prev - 1));
                  }}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                    isDark
                      ? 'bg-white/[0.05] border-white/[0.1] text-slate-200'
                      : 'bg-slate-100 border-slate-200 text-slate-800'
                  }`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
              )}

              {!isLast ? (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setStepIdx((prev) => Math.min(TOUR_STEPS.length - 1, prev + 1));
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
                  style={{ background: 'var(--rk-gradient)' }}
                >
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
                  style={{ background: 'var(--rk-gradient)' }}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Get Started</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
