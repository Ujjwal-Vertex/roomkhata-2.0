import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useMusic } from '../../context/MusicContext';
import { triggerHaptic } from '../../lib/haptics';
import { WorkspaceWorld } from '../../lib/workspaceMode';
import { MusicEqualizerBars } from '../music/MusicAmbientGlow';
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
  FolderOpen,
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
  tabBadges?: Record<string, number>;
}

const ACTIVE_TAB_SHORT_LABELS: Record<string, { en: string; hi: string }> = {
  dashboard: { en: 'Home', hi: 'होम' },
  messenger: { en: 'Chat', hi: 'चैट' },
  khata: { en: 'Expenses', hi: 'खर्च' },
  settlements: { en: 'Settle', hi: 'निपटान' },
  personal_dues: { en: 'Dues', hi: 'उधार' },
  autopilot: { en: 'Bills', hi: 'बिल' },
  personal_wallet: { en: 'Wallet', hi: 'वॉलेट' },
  files: { en: 'Files', hi: 'फ़ाइलें' },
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
  files: FolderOpen,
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
  tabBadges = {},
}) => {
  const { language } = useLanguage();
  const { isDark } = useTheme();
  const { isPlaying, currentTrack, albumPalette, albumColorSyncEnabled } = useMusic();
  const isMusicLive = Boolean(isPlaying && currentTrack);
  const syncColors: [string, string, string] | undefined =
    albumColorSyncEnabled && !albumPalette.isDefault
      ? [albumPalette.primary, albumPalette.secondary, albumPalette.accent]
      : undefined;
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
      const hasImmersiveChat = document.body.hasAttribute('data-rk-immersive-chat');
      const hasModalInDOM = !!document.querySelector(
        '[role="dialog"], .fixed.inset-0.z-\\[55\\], .fixed.inset-0.z-\\[100\\], .fixed.inset-0.z-\\[105\\], .fixed.inset-0.z-\\[110\\], .fixed.inset-0.z-\\[120\\], .fixed.inset-0.z-\\[130\\], .fixed.inset-0.z-\\[150\\], .fixed.inset-0.z-\\[200\\], .fixed.inset-0.z-\\[220\\], .fixed.inset-0.z-\\[260\\], .fixed.inset-0.z-\\[300\\]'
      );
      const next = hasOverflowHidden || hasModalClass || hasImmersiveChat || hasModalInDOM;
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
      attributeFilter: ['style', 'class', 'data-rk-immersive-chat'],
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
  const isMusicPinned = dockTabs.includes('music');
  const isSubServiceActive = useMemo(
    () => !dockTabs.includes(activeTab),
    [dockTabs, activeTab]
  );

  const hiddenBadgeTotal = useMemo(() => {
    return Object.entries(tabBadges).reduce((sum, [tabId, count]) => {
      if (count > 0 && !dockTabs.includes(tabId)) {
        return sum + count;
      }
      return sum;
    }, 0);
  }, [tabBadges, dockTabs]);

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
          className={`min-h-[50px] flex flex-col items-center justify-center gap-1 rounded-2xl cursor-pointer transition-opacity opacity-55 hover:opacity-100 ${
            isDark ? 'text-slate-400' : 'text-slate-500'
          }`}
        >
          <Pin className="w-[19px] h-[19px]" strokeWidth={1.8} />
          <span className="text-[10.5px] font-medium leading-none">Pin</span>
        </button>
      );
    }

    const Icon = ROUTE_ICON_MAP[tabId] || Home;
    const meta = ACTIVE_TAB_SHORT_LABELS[tabId] || { en: tabId, hi: tabId };
    const isActive = activeTab === tabId;
    const showLiveEqHere = tabId === 'music' && isMusicLive;

    const activeAccentText = isWorkWorld
      ? isDark
        ? 'text-sky-300'
        : 'text-[#1D4ED8]'
      : isDark
      ? 'text-[#5DF0A6]'
      : 'text-[#0E3B2B]';

    const activePillBg = isWorkWorld
      ? isDark
        ? 'bg-sky-400/16 border border-sky-400/20'
        : 'bg-blue-500/12 border border-blue-500/15'
      : isDark
      ? 'bg-[#3CD088]/16 border border-[#3CD088]/22'
      : 'bg-[#143D2E]/10 border border-[#143D2E]/12';

    return (
      <button
        key={`dock-slot-${slotIdx}-${tabId}`}
        type="button"
        onClick={() => handleNavigate(tabId)}
        aria-label={language === 'hi' ? meta.hi : meta.en}
        aria-current={isActive ? 'page' : undefined}
        className="group relative min-h-[52px] w-full flex flex-col items-center justify-center gap-1 rounded-2xl cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34C782] active:scale-94 transition-transform duration-150 px-0.5"
      >
        {isActive && (
          <motion.span
            layoutId="mobileDockActivePill"
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            aria-hidden="true"
            className={`absolute inset-x-1 inset-y-0.5 rounded-[18px] ${activePillBg}`}
          />
        )}

        <motion.span
          animate={{ scale: isActive ? 1.06 : 1, y: isActive ? -0.5 : 0 }}
          transition={{ type: 'spring', stiffness: 460, damping: 28 }}
          className="relative z-10 inline-flex items-center justify-center h-[21px]"
        >
          {showLiveEqHere ? (
            <MusicEqualizerBars
              active
              paletteColors={syncColors}
              className="h-[18px] gap-[2.5px]"
              barClassName="w-[3px]"
            />
          ) : (
            <Icon
              className={`w-[20px] h-[20px] transition-colors duration-150 ${
                isActive
                  ? activeAccentText
                  : isDark
                  ? 'text-slate-400 group-hover:text-slate-100'
                  : 'text-slate-500 group-hover:text-slate-900'
              }`}
              strokeWidth={isActive ? 2.25 : 1.85}
            />
          )}

          {(tabBadges[tabId] || 0) > 0 && (
            <span
              className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9.5px] font-extrabold font-mono leading-none flex items-center justify-center ring-2 shadow-xs tabular-nums"
              style={{
                '--tw-ring-color': isDark ? '#0B1813' : '#FFFFFF',
              } as React.CSSProperties}
            >
              {tabBadges[tabId] > 9 ? '9+' : tabBadges[tabId]}
            </span>
          )}
        </motion.span>

        <span
          className={`relative z-10 text-[10.5px] leading-none tracking-tight truncate max-w-full px-0.5 transition-colors duration-150 ${
            isActive
              ? `font-bold ${activeAccentText}`
              : isDark
              ? 'font-medium text-slate-400 group-hover:text-slate-200'
              : 'font-medium text-slate-600 group-hover:text-slate-900'
          }`}
        >
          {language === 'hi' ? meta.hi : meta.en}
        </span>
      </button>
    );
  };

  const isDockHidden = isAnyModalOpen || isAllServicesOpen;

  return (
    <div
      className={`md:hidden fixed bottom-0 left-0 right-0 z-40 pl-[max(0.65rem,env(safe-area-inset-left))] pr-[max(0.65rem,env(safe-area-inset-right))] pb-[max(0.55rem,env(safe-area-inset-bottom))] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] transform-gpu pointer-events-none ${
        isDockHidden ? 'translate-y-[130%]' : 'translate-y-0'
      }`}
    >
      <nav
        aria-label="Mobile Navigation"
        className={`pointer-events-auto relative w-full rounded-[26px] border backdrop-blur-2xl px-1.5 py-1.5 grid grid-cols-5 items-center select-none overflow-visible ${
          isDark
            ? isWorkWorld
              ? 'bg-[#0B1426]/92 border-sky-400/18 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.1)]'
              : 'bg-[#0B1813]/92 border-emerald-400/16 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.1)]'
            : isWorkWorld
            ? 'bg-white/94 border-blue-500/14 shadow-[0_10px_28px_-12px_rgba(37,99,235,0.2),inset_0_1px_0_rgba(255,255,255,0.96)]'
            : 'bg-white/94 border-[#143D2E]/12 shadow-[0_10px_28px_-12px_rgba(15,36,27,0.16),inset_0_1px_0_rgba(255,255,255,0.96)]'
        }`}
      >
        {/* Subtle flowing colorful top accent strip when music is playing */}
        {isMusicLive && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 inset-x-5 h-[2px] rounded-full overflow-hidden"
          >
            <div
              className="h-full w-[200%] rk-music-spectrum"
              style={{
                backgroundImage: syncColors
                  ? `linear-gradient(90deg, ${syncColors[0]}, ${syncColors[1]}, ${syncColors[2]}, ${syncColors[0]}, ${syncColors[1]}, ${syncColors[2]}, ${syncColors[0]})`
                  : 'linear-gradient(90deg, #10B981, #06B6D4, #6366F1, #EC4899, #F59E0B, #10B981, #06B6D4, #6366F1, #EC4899, #F59E0B, #10B981)',
              }}
            />
          </div>
        )}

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
          className="group relative flex flex-col items-center justify-end pb-0.5 min-h-[52px] cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34C782] rounded-2xl"
        >
          <span className="relative -mt-6 flex items-center justify-center">
            {/* Animated colorful prism halo when music plays */}
            {isMusicLive && (
              <span
                aria-hidden="true"
                className="absolute -inset-[3.5px] rounded-[21px] overflow-hidden opacity-90 pointer-events-none"
              >
                <span
                  className="absolute -inset-[65%] rk-music-prism-border"
                  style={{
                    background: syncColors
                      ? `conic-gradient(from 0deg, ${syncColors[0]}, ${syncColors[1]}, ${syncColors[2]}, ${syncColors[0]})`
                      : 'conic-gradient(from 0deg, #10B981, #06B6D4, #6366F1, #EC4899, #F59E0B, #10B981)',
                  }}
                />
              </span>
            )}

            <span
              className={`relative w-[50px] h-[50px] rounded-[18px] flex items-center justify-center text-white ring-[3.5px] transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-active:scale-92 ${
                isWorkWorld
                  ? `bg-gradient-to-br from-[#38BDF8] via-[#2563EB] to-[#1D4ED8] shadow-[0_8px_22px_-4px_rgba(37,99,235,0.55)] ${
                      isDark ? 'ring-[#070B14]' : 'ring-[#F3F7FD]'
                    }`
                  : `shadow-[0_8px_22px_-4px_var(--rk-fab-shadow)] ${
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

              {isMusicLive && !isMusicPinned && (
                <span
                  className="absolute -top-1.5 -left-1.5 h-5 px-1.5 rounded-full bg-slate-950/90 border border-white/25 flex items-center justify-center shadow-sm"
                  aria-hidden="true"
                >
                  <MusicEqualizerBars
                    active
                    paletteColors={syncColors}
                    className="h-2.5 gap-[1.5px]"
                    barClassName="w-[2px]"
                  />
                </span>
              )}

              {hasUpdateBadge && (
                <span
                  className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-amber-300 ring-2 ring-emerald-950"
                  aria-hidden="true"
                />
              )}

              {!hasUpdateBadge && hiddenBadgeTotal > 0 && (
                <span
                  className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[9.5px] font-extrabold font-mono leading-none flex items-center justify-center ring-2 ring-emerald-950 shadow-sm tabular-nums"
                  aria-label={`${hiddenBadgeTotal} pending items in services`}
                >
                  {hiddenBadgeTotal > 9 ? '9+' : hiddenBadgeTotal}
                </span>
              )}
            </span>
          </span>

          <span
            className={`text-[10.5px] leading-none tracking-tight truncate max-w-full px-0.5 mt-1 transition-colors duration-150 ${
              isAllServicesOpen || isSubServiceActive
                ? `font-bold ${
                    isWorkWorld
                      ? isDark
                        ? 'text-sky-300'
                        : 'text-[#1D4ED8]'
                      : isDark
                      ? 'text-[#5DF0A6]'
                      : 'text-[#0E3B2B]'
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
