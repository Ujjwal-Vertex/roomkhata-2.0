import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  Receipt,
  ShoppingCart,
  ArrowLeftRight,
  Lock,
  Pin,
  Briefcase,
  Utensils,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useMusic } from '../../context/MusicContext';
import { triggerHaptic } from '../../lib/haptics';
import { WorkspaceWorld } from '../../lib/workspaceMode';

interface QuickActionItem {
  id: string;
  tab: string;
  labelEn: string;
  labelHi: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  tone: string;
}

interface QuickAddFabProps {
  activeTab: string;
  activeWorld: WorkspaceWorld;
  hidden?: boolean;
  canCreateExpense?: boolean;
  enableGrocery?: boolean;
  enablePersonalDues?: boolean;
  enableNotices?: boolean;
  enableJob?: boolean;
  enableMess?: boolean;
  onQuickAction: (tab: string) => void;
}

export const QuickAddFab: React.FC<QuickAddFabProps> = ({
  activeTab,
  activeWorld,
  hidden = false,
  canCreateExpense = true,
  enableGrocery = true,
  enablePersonalDues = true,
  enableNotices = true,
  enableJob = true,
  enableMess = true,
  onQuickAction,
}) => {
  const { isDark } = useTheme();
  const { language } = useLanguage();
  const { currentTrack, isMiniDismissed } = useMusic();
  const [isOpen, setIsOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const isMusicBarVisible = Boolean(currentTrack) && activeTab !== 'music' && !isMiniDismissed;

  useEffect(() => {
    setIsOpen(false);
  }, [activeTab, activeWorld]);

  useEffect(() => {
    if (hidden) setIsOpen(false);
  }, [hidden]);

  // Hide cleanly whenever a dialog / fullscreen overlay is active
  useEffect(() => {
    let rafId: number | null = null;
    const check = () => {
      rafId = null;
      const hasOverflowHidden =
        document.body.style.overflow === 'hidden' ||
        document.body.classList.contains('overflow-hidden');
      const hasDialog = Boolean(document.querySelector('[role="dialog"]'));
      const next = hasOverflowHidden || hasDialog;
      setIsModalOpen((prev) => (prev === next ? prev : next));
      if (next) setIsOpen(false);
    };
    const schedule = () => {
      if (rafId === null) rafId = window.requestAnimationFrame(check);
    };
    check();
    const obs = new MutationObserver(schedule);
    obs.observe(document.body, {
      attributes: true,
      attributeFilter: ['style', 'class'],
      childList: true,
      subtree: true,
    });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      obs.disconnect();
    };
  }, []);

  const actions = useMemo<QuickActionItem[]>(() => {
    if (activeWorld === 'work') {
      const items: QuickActionItem[] = [];
      if (enableJob) {
        items.push({
          id: 'job',
          tab: 'job',
          labelEn: 'Log Shift',
          labelHi: 'शिफ्ट जोड़ें',
          icon: Briefcase,
          tone: 'from-sky-500 to-blue-600',
        });
      }
      if (enableMess) {
        items.push({
          id: 'mess',
          tab: 'mess',
          labelEn: 'Mark Meal',
          labelHi: 'मेस मील',
          icon: Utensils,
          tone: 'from-emerald-500 to-teal-600',
        });
      }
      if (canCreateExpense) {
        items.push({
          id: 'khata',
          tab: 'khata',
          labelEn: 'Add Expense',
          labelHi: 'खर्च जोड़ें',
          icon: Receipt,
          tone: 'from-amber-500 to-orange-600',
        });
      }
      return items;
    }

    const items: QuickActionItem[] = [];
    if (canCreateExpense) {
      items.push({
        id: 'khata',
        tab: 'khata',
        labelEn: 'Add Expense',
        labelHi: 'खर्च जोड़ें',
        icon: Receipt,
        tone: 'from-emerald-500 to-teal-600',
      });
      items.push({
        id: 'settlements',
        tab: 'settlements',
        labelEn: 'Settle Payment',
        labelHi: 'पेमेंट दर्ज करें',
        icon: ArrowLeftRight,
        tone: 'from-sky-500 to-indigo-600',
      });
    }
    if (enableGrocery) {
      items.push({
        id: 'grocery',
        tab: 'grocery',
        labelEn: 'Add Grocery',
        labelHi: 'राशन जोड़ें',
        icon: ShoppingCart,
        tone: 'from-amber-500 to-orange-500',
      });
    }
    if (enablePersonalDues) {
      items.push({
        id: 'personal_dues',
        tab: 'personal_dues',
        labelEn: 'Private Loan',
        labelHi: 'पर्सनल उधार',
        icon: Lock,
        tone: 'from-violet-500 to-purple-600',
      });
    }
    if (enableNotices) {
      items.push({
        id: 'notices',
        tab: 'notices',
        labelEn: 'Post Notice',
        labelHi: 'नोटिस लिखें',
        icon: Pin,
        tone: 'from-rose-500 to-pink-600',
      });
    }
    return items;
  }, [
    activeWorld,
    canCreateExpense,
    enableGrocery,
    enablePersonalDues,
    enableNotices,
    enableJob,
    enableMess,
  ]);

  if (hidden || isModalOpen || actions.length === 0) return null;

  // Position cleanly above bottom dock on mobile and shift above FloatingMusicPlayer when visible
  const mobileBottomClass = isMusicBarVisible
    ? 'bottom-[calc(9.5rem+env(safe-area-inset-bottom))]'
    : 'bottom-[calc(5.6rem+env(safe-area-inset-bottom))]';
  const desktopBottomClass = isMusicBarVisible ? 'md:bottom-[5.5rem]' : 'md:bottom-6';

  return (
    <>
      {/* Subtle scrim when expanded */}
      <AnimatePresence>
        {isOpen && (
          <motion.button
            type="button"
            aria-label="Close quick add menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-30 bg-slate-950/35 backdrop-blur-[2px] cursor-default"
          />
        )}
      </AnimatePresence>

      <div
        className={`fixed z-36 right-[max(0.95rem,env(safe-area-inset-right))] md:right-6 ${mobileBottomClass} ${desktopBottomClass} flex flex-col items-end gap-2.5 transition-[bottom] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)]`}
      >
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-end gap-2 mb-0.5"
            >
              {actions.map((action, idx) => {
                const Icon = action.icon;
                return (
                  <motion.button
                    key={action.id}
                    type="button"
                    initial={{ opacity: 0, scale: 0.86, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.86, y: 6 }}
                    transition={{
                      duration: 0.18,
                      delay: (actions.length - 1 - idx) * 0.028,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    onClick={() => {
                      triggerHaptic('medium');
                      setIsOpen(false);
                      onQuickAction(action.tab);
                    }}
                    className={`group flex items-center gap-2.5 pl-3.5 pr-1.5 py-1.5 rounded-full border shadow-xl backdrop-blur-xl cursor-pointer active:scale-95 transition-transform ${
                      isDark
                        ? 'bg-[#0D1A15]/94 border-white/12 text-slate-100 hover:bg-[#13261F]'
                        : 'bg-white/95 border-slate-200/90 text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-xs font-bold tracking-tight whitespace-nowrap">
                      {language === 'hi' ? action.labelHi : action.labelEn}
                    </span>
                    <span
                      className={`w-9 h-9 rounded-full bg-gradient-to-br ${action.tone} text-white flex items-center justify-center shadow-sm shrink-0`}
                    >
                      <Icon className="w-4 h-4" strokeWidth={2.2} />
                    </span>
                  </motion.button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Primary Floating + Trigger */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          whileHover={{ scale: 1.05 }}
          onClick={() => {
            triggerHaptic(isOpen ? 'light' : 'medium');
            setIsOpen((prev) => !prev);
          }}
          aria-label={isOpen ? 'Close quick add' : 'Quick add'}
          aria-expanded={isOpen}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-[0_10px_28px_-6px_var(--rk-fab-shadow)] border border-white/20 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 transition-transform ${
            activeWorld === 'work' ? 'bg-gradient-to-br from-sky-400 via-blue-600 to-indigo-700' : ''
          }`}
          style={
            activeWorld !== 'work'
              ? { background: 'var(--rk-fab-gradient)' }
              : undefined
          }
        >
          <motion.span
            animate={{ rotate: isOpen ? 45 : 0 }}
            transition={{ type: 'spring', stiffness: 460, damping: 28 }}
            className="inline-flex"
          >
            <Plus className="w-6 h-6" strokeWidth={2.5} />
          </motion.span>
        </motion.button>
      </div>
    </>
  );
};
