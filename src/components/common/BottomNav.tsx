import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import { WorkspaceWorld } from '../../lib/workspaceMode';
import {
  getDockFavorites,
  subscribeDockFavorites,
} from '../../lib/dockFavorites';
import {
  Home,
  LayoutGrid,
  Settings,
  MessageCircle,
  Receipt,
  ArrowLeftRight,
  Lock,
  ShoppingCart,
  Pin,
  Briefcase,
  Utensils,
  Users,
  BarChart3,
  Music2,
  CalendarClock,
  Wallet,
} from 'lucide-react';

interface Props {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  activeWorld?: WorkspaceWorld;
  onSwitchWorld?: (world: WorkspaceWorld) => void;
  onOpenSearch?: () => void;
  onCheckUpdates?: () => void;
  onInstallApk?: () => void;
  hasUpdateBadge?: boolean;
  isCheckingUpdate?: boolean;
  isAllServicesOpen?: boolean;
  onToggleAllServices?: () => void;
  isSearchOpen?: boolean;
}

const ACTIVE_TAB_SHORT_LABELS: Record<string, { en: string; hi: string }> = {
  dashboard: { en: 'Home', hi: 'होम' },
  messenger: { en: 'Chat', hi: 'चैट' },
  khata: { en: 'Expenses', hi: 'खर्च' },
  settlements: { en: 'Settle', hi: 'निपटान' },
  personal_dues: { en: 'Dues', hi: 'उधार' },
  autopilot: { en: 'Autopilot', hi: 'ऑटोपायलट' },
  personal_wallet: { en: 'Wallet', hi: 'वॉलेट' },
  music: { en: 'Music', hi: 'म्यूज़िक' },
  grocery: { en: 'Grocery', hi: 'राशन' },
  notices: { en: 'Notices', hi: 'नोटिस' },
  job: { en: 'Shifts', hi: 'शिफ्ट' },
  mess: { en: 'Mess', hi: 'मेस' },
  members: { en: 'Members', hi: 'सदस्य' },
  reports: { en: 'Reports', hi: 'रिपोर्ट' },
  settings: { en: 'Settings', hi: 'सेटिंग्स' },
};

const ROUTE_ICON_MAP: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  dashboard: Home,
  messenger: MessageCircle,
  khata: Receipt,
  settlements: ArrowLeftRight,
  personal_dues: Lock,
  autopilot: CalendarClock,
  personal_wallet: Wallet,
  music: Music2,
  grocery: ShoppingCart,
  notices: Pin,
  job: Briefcase,
  mess: Utensils,
  members: Users,
  reports: BarChart3,
  settings: Settings,
};

export const BottomNav: React.FC<Props> = ({
  activeTab,
  setActiveTab,
  activeWorld = 'room',
  hasUpdateBadge = false,
  isAllServicesOpen = false,
  onToggleAllServices,
}) => {
  const { language } = useLanguage();
  const { isDark } = useTheme();
  const [isAnyModalOpen, setIsAnyModalOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => getDockFavorites(activeWorld));

  useEffect(() => {
    setFavorites(getDockFavorites(activeWorld));
    return subscribeDockFavorites(() => {
      setFavorites(getDockFavorites(activeWorld));
    });
  }, [activeWorld]);

  // Hide dock smoothly whenever any fullscreen modal or bottom sheet is open
  useEffect(() => {
    let rafId: number | null = null;
    const checkModalState = () => {
      rafId = null;
      const hasOverflowHidden = document.body.style.overflow === 'hidden';
      const hasModalClass = document.body.classList.contains('overflow-hidden');
      const hasModalInDOM = !!document.querySelector(
        '[role="dialog"], .fixed.inset-0.z-\\[100\\], .fixed.inset-0.z-\\[105\\], .fixed.inset-0.z-\\[110\\], .fixed.inset-0.z-\\[120\\], .fixed.inset-0.z-\\[130\\], .fixed.inset-0.z-\\[150\\], .fixed.inset-0.z-\\[200\\], .fixed.inset-0.z-\\[220\\], .fixed.inset-0.z-\\[260\\], .fixed.inset-0.z-\\[300\\]'
      );
      const next = hasOverflowHidden || hasModalClass || hasModalInDOM;
      setIsAnyModalOpen((prev) => (prev === next ? prev : next));
    };

    const scheduleCheck = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(checkModalState);
      }
    };

    checkModalState();
    const bodyAttrObserver = new MutationObserver(scheduleCheck);
    bodyAttrObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['style', 'class'],
    });
    const domTreeObserver = new MutationObserver(scheduleCheck);
    domTreeObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      bodyAttrObserver.disconnect();
      domTreeObserver.disconnect();
    };
  }, []);

  const isWorkWorld = activeWorld === 'work';
  const dockTabs = useMemo(() => favorites.slice(0, 4), [favorites]);
  const isSubServiceActive = useMemo(
    () => !dockTabs.includes(activeTab),
    [dockTabs, activeTab]
  );

  const centerCaption = useMemo(() => {
    if (isSubServiceActive && ACTIVE_TAB_SHORT_LABELS[activeTab]) {
      return language === 'hi'
        ? ACTIVE_TAB_SHORT_LABELS[activeTab].hi
        : ACTIVE_TAB_SHORT_LABELS[activeTab].en;
    }
    return language === 'hi' ? 'सेवाएं' : 'Services';
  }, [isSubServiceActive, activeTab, language]);

  const handleNavigate = (tab: string) => {
    triggerHaptic('selection');
    if (activeTab !== tab) {
      setActiveTab(tab);
    }
  };

  const renderDockSlot = (slotIdx: number) => {
    const tabId = dockTabs[slotIdx];
    if (!tabId) {
      return (
        <button
          key={`empty-slot-${slotIdx}`}
          type="button"
          onClick={() => {
            triggerHaptic('light');
            onToggleAllServices?.();
          }}
          aria-label="Choose shortcut"
          className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl cursor-pointer transition-opacity opacity-55 hover:opacity-100 ${
            isDark ? 'text-slate-400' : 'text-slate-500'
          }`}
        >
          <Pin className="w-[20px] h-[20px]" strokeWidth={1.8} />
          <span className="text-[10.5px] font-medium leading-none">Pin</span>
        </button>
      );
    }

    const Icon = ROUTE_ICON_MAP[tabId] || Home;
    const meta = ACTIVE_TAB_SHORT_LABELS[tabId] || { en: tabId, hi: tabId };
    const isActive = activeTab === tabId;

    return (
      <button
        key={`dock-slot-${slotIdx}-${tabId}`}
        type="button"
        onClick={() => handleNavigate(tabId)}
        aria-label={language === 'hi' ? meta.hi : meta.en}
        aria-current={isActive ? 'page' : undefined}
        className="group relative min-h-[50px] w-full flex flex-col items-center justify-center gap-1 rounded-xl cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34C782] active:scale-95 transition-transform duration-150"
      >
        <motion.span
          animate={{ scale: isActive ? 1.1 : 1, y: isActive ? -1 : 0 }}
          transition={{ type: 'spring', stiffness: 450, damping: 28 }}
          className="inline-flex"
        >
          <Icon
            className={`w-[21px] h-[21px] transition-colors duration-150 ${
              isActive
                ? isWorkWorld
                  ? isDark
                    ? 'text-sky-400'
                    : 'text-[#2563EB]'
                  : isDark
                  ? 'text-[#4EE29A]'
                  : 'text-[#143D2E]'
                : isDark
                ? 'text-slate-400 group-hover:text-slate-200'
                : 'text-slate-500 group-hover:text-slate-800'
            }`}
            strokeWidth={isActive ? 2.3 : 1.85}
          />
        </motion.span>

        <span
          className={`text-[10.5px] leading-none tracking-tight truncate max-w-full px-1 transition-colors duration-150 ${
            isActive
              ? `font-bold ${
                  isWorkWorld
                    ? isDark
                      ? 'text-sky-400'
                      : 'text-[#2563EB]'
                    : isDark
                    ? 'text-[#4EE29A]'
                    : 'text-[#143D2E]'
                }`
              : isDark
              ? 'font-medium text-slate-400'
              : 'font-medium text-slate-500'
          }`}
        >
          {language === 'hi' ? meta.hi : meta.en}
        </span>

        {isActive && (
          <motion.span
            layoutId="mobileDockActiveBar"
            transition={{ type: 'spring', stiffness: 480, damping: 32 }}
            aria-hidden="true"
            className={`w-5 h-[2.5px] rounded-full ${
              isWorkWorld
                ? isDark
                  ? 'bg-sky-400'
                  : 'bg-[#2563EB]'
                : isDark
                ? 'bg-[#4EE29A]'
                : 'bg-[#143D2E]'
            }`}
          />
        )}
      </button>
    );
  };

  const isDockHidden = isAnyModalOpen || isAllServicesOpen;

  return (
    <div
      className={`md:hidden fixed bottom-0 left-0 right-0 z-40 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] transform-gpu ${
        isDockHidden
          ? 'translate-y-[120%] pointer-events-none'
          : 'translate-y-0 pointer-events-auto'
      }`}
    >
      <nav
        aria-label="Mobile Navigation"
        className={`relative w-full rounded-t-[24px] border-t backdrop-blur-lg pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-5 items-end select-none ${
          isDark
            ? isWorkWorld
              ? 'bg-[#0B1324]/95 border-sky-400/15 shadow-[0_-10px_30px_-12px_rgba(0,0,0,0.75)]'
              : 'bg-[#0D1A14]/95 border-white/10 shadow-[0_-10px_30px_-12px_rgba(0,0,0,0.75)]'
            : isWorkWorld
            ? 'bg-white/95 border-blue-500/15 shadow-[0_-8px_28px_-12px_rgba(37,99,235,0.14)]'
            : 'bg-white/95 border-slate-200/90 shadow-[0_-8px_28px_-12px_rgba(15,23,42,0.12)]'
        }`}
      >
        {/* Left 2 Primary Tabs */}
        {renderDockSlot(0)}
        {renderDockSlot(1)}

        {/* Center Raised Primary Action Button (All Services) */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic('medium');
            onToggleAllServices?.();
          }}
          aria-label="All Services & Actions"
          aria-expanded={isAllServicesOpen}
          className="group relative flex flex-col items-center justify-end pb-0.5 min-h-[50px] cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34C782]"
        >
          <span
            className={`relative w-[50px] h-[50px] -mt-6 rounded-full flex items-center justify-center text-white ring-[4px] transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-active:scale-92 ${
              isWorkWorld
                ? `bg-gradient-to-br from-[#38BDF8] via-[#2563EB] to-[#1D4ED8] shadow-[0_8px_20px_-4px_rgba(37,99,235,0.52)] ${
                    isDark ? 'ring-[#070B14]' : 'ring-[#F1F5FD]'
                  }`
                : `shadow-[0_8px_20px_-4px_var(--rk-fab-shadow)] ${
                    isDark ? 'ring-[#08130F]' : 'ring-[#EFF9F4]'
                  }`
            } ${
              isAllServicesOpen || isSubServiceActive
                ? 'scale-105 brightness-105'
                : 'group-hover:scale-105'
            }`}
            style={!isWorkWorld ? { background: 'var(--rk-fab-gradient)' } : undefined}
          >
            <LayoutGrid className="w-[21px] h-[21px]" strokeWidth={2.15} />
            {hasUpdateBadge && (
              <span
                className="absolute top-2 right-2 w-2 h-2 rounded-full bg-amber-300 ring-2 ring-emerald-950"
                aria-hidden="true"
              />
            )}
          </span>

          <span
            className={`text-[10.5px] leading-none tracking-tight truncate max-w-full px-1 mt-1 transition-colors duration-150 ${
              isAllServicesOpen || isSubServiceActive
                ? `font-bold ${
                    isWorkWorld
                      ? isDark
                        ? 'text-sky-400'
                        : 'text-[#2563EB]'
                      : isDark
                      ? 'text-[#4EE29A]'
                      : 'text-[#143D2E]'
                  }`
                : isDark
                ? 'font-semibold text-slate-300'
                : 'font-semibold text-slate-700'
            }`}
          >
            {centerCaption}
          </span>
        </button>

        {/* Right 2 Primary Tabs */}
        {renderDockSlot(2)}
        {renderDockSlot(3)}
      </nav>
    </div>
  );
};
