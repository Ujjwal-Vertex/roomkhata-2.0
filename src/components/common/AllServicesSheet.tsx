import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useAdmin } from '../../context/AdminContext';
import { triggerHaptic } from '../../lib/haptics';
import { prewarmSkyLiveAudio } from '../../services/skyLiveService';
import {
  getDockFavorites,
  hasCustomDockFavorites,
  MAX_DOCK_FAVORITES,
  resetDockFavorites,
  saveDockFavorites,
  subscribeDockFavorites,
} from '../../lib/dockFavorites';
import { WorkspaceWorld } from '../../lib/workspaceMode';
import {
  Home,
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
  Settings,
  Search,
  RefreshCw,
  Download,
  Sun,
  Moon,
  X,
  Check,
  SlidersHorizontal,
  Music2,
  CalendarClock,
  Wallet,
  PhoneCall,
} from 'lucide-react';

export interface AllServicesSheetProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: string;
  activeWorld?: WorkspaceWorld;
  onSelectTab: (tab: string) => void;
  onQuickCreateForTab?: (tab: string) => void;
  onOpenSearch?: () => void;
  onOpenSkyCall?: (mode?: 'friend' | 'room') => void;
  onCheckUpdates?: () => void;
  onInstallApk?: () => void;
  hasUpdateBadge?: boolean;
  isCheckingUpdate?: boolean;
  isSearchOpen?: boolean;
}

const QUICK_ACTION_TABS = new Set([
  'khata',
  'settlements',
  'personal_dues',
  'autopilot',
  'grocery',
  'notices',
  'job',
  'mess',
]);

interface ServiceItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  isRoute?: boolean;
  isActive: boolean;
  badge?: boolean;
  spin?: boolean;
  supportsQuickAction?: boolean;
  onClick: () => void;
}

export const AllServicesSheet: React.FC<AllServicesSheetProps> = ({
  isOpen,
  onClose,
  activeTab,
  activeWorld = 'room',
  onSelectTab,
  onQuickCreateForTab,
  onOpenSearch,
  onOpenSkyCall,
  onCheckUpdates,
  onInstallApk,
  hasUpdateBadge = false,
  isCheckingUpdate = false,
  isSearchOpen = false,
}) => {
  const { room } = useRoom();
  const { language } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const { appConfig } = useAdmin();
  const flags = appConfig.featureFlags;

  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const [isCustomizePins, setIsCustomizePins] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => getDockFavorites(activeWorld));
  const [isCustomPins, setIsCustomPins] = useState<boolean>(() => hasCustomDockFavorites());

  const sheetRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const isClosingRef = useRef(false);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);
  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startY: 0,
    startTime: 0,
    currentDy: 0,
  });

  useEffect(() => {
    const sync = () => {
      setFavorites(getDockFavorites(activeWorld));
      setIsCustomPins(hasCustomDockFavorites());
    };
    sync();
    return subscribeDockFavorites(sync);
  }, [activeWorld]);

  // Mount immediately when opened; slide-down smoothly before unmounting when closed
  useEffect(() => {
    if (isOpen) {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      isClosingRef.current = false;
      setIsClosing(false);
      setShouldRender(true);
    } else if (shouldRender && !isClosingRef.current) {
      isClosingRef.current = true;
      setIsClosing(true);
      setIsCustomizePins(false);
      closeTimerRef.current = window.setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
        isClosingRef.current = false;
      }, 185);
    }
  }, [isOpen, shouldRender]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
      if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    };
  }, []);

  // Lock body scroll & close on Escape while visible
  useEffect(() => {
    if (!shouldRender) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        triggerHaptic('light');
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [shouldRender, onClose]);

  const handleCloseWithAction = useCallback(
    (afterClose?: () => void) => {
      if (isClosingRef.current) return;
      onClose();
      if (afterClose) {
        window.setTimeout(() => {
          afterClose();
        }, 120);
      }
    },
    [onClose]
  );

  // Drag-to-dismiss handle interaction (GPU translate3d)
  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      startTime: performance.now(),
      currentDy: 0,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (sheetRef.current) {
      sheetRef.current.style.transition = 'none';
    }
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dy = Math.max(0, e.clientY - d.startY);
    d.currentDy = dy;
    if (sheetRef.current) {
      sheetRef.current.style.transform = `translate3d(0, ${dy}px, 0)`;
    }
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    const elapsed = Math.max(16, performance.now() - d.startTime);
    const velocity = d.currentDy / elapsed;

    if (d.currentDy >= 76 || (d.currentDy >= 32 && velocity >= 0.45)) {
      triggerHaptic('light');
      if (sheetRef.current) {
        sheetRef.current.style.transform = '';
        sheetRef.current.style.transition = '';
      }
      onClose();
    } else if (sheetRef.current) {
      sheetRef.current.style.transition = 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)';
      sheetRef.current.style.transform = 'translate3d(0, 0, 0)';
    }
  };

  const handleTogglePin = (tabId: string) => {
    triggerHaptic('selection');
    let next: string[];
    if (favorites.includes(tabId)) {
      if (favorites.length <= 1) return; // keep at least 1 favorite
      next = favorites.filter((id) => id !== tabId);
    } else if (favorites.length >= MAX_DOCK_FAVORITES) {
      next = [...favorites.slice(1), tabId];
    } else {
      next = [...favorites, tabId];
    }
    const saved = saveDockFavorites(next);
    setFavorites(saved);
    setIsCustomPins(true);
  };

  const services: ServiceItem[] = useMemo(() => {
    const navigateTo = (tabId: string) => {
      if (isClosingRef.current) return;
      triggerHaptic('selection');
      if (activeTab !== tabId) {
        onSelectTab(tabId);
      }
      onClose();
    };

    const list: ServiceItem[] = [
      {
        id: 'dashboard',
        label: language === 'hi' ? 'डैशबोर्ड' : 'Dashboard',
        icon: Home,
        isRoute: true,
        isActive: activeTab === 'dashboard',
        onClick: () => navigateTo('dashboard'),
      },
      ...(flags.enableMessenger !== false
        ? [
            {
              id: 'messenger',
              label: language === 'hi' ? 'मैसेंजर' : 'Messenger',
              icon: MessageCircle,
              isRoute: true,
              isActive: activeTab === 'messenger',
              onClick: () => navigateTo('messenger'),
            },
          ]
        : []),
      {
        id: 'khata',
        label: language === 'hi' ? 'रूम खर्च' : 'Room Expenses',
        icon: Receipt,
        isRoute: true,
        isActive: activeTab === 'khata',
        supportsQuickAction: true,
        onClick: () => navigateTo('khata'),
      },
      {
        id: 'settlements',
        label: language === 'hi' ? 'हिसाब निपटान' : 'Settlements',
        icon: ArrowLeftRight,
        isRoute: true,
        isActive: activeTab === 'settlements',
        supportsQuickAction: true,
        onClick: () => navigateTo('settlements'),
      },
      ...(flags.enablePersonalDues !== false
        ? [
            {
              id: 'personal_dues',
              label: language === 'hi' ? 'उधार लेन-देन' : '1-on-1 Dues',
              icon: Lock,
              isRoute: true,
              isActive: activeTab === 'personal_dues',
              supportsQuickAction: true,
              onClick: () => navigateTo('personal_dues'),
            },
          ]
        : []),
      ...(flags.enableGrocery !== false
        ? [
            {
              id: 'grocery',
              label: language === 'hi' ? 'राशन सूची' : 'Groceries',
              icon: ShoppingCart,
              isRoute: true,
              isActive: activeTab === 'grocery',
              supportsQuickAction: true,
              onClick: () => navigateTo('grocery'),
            },
          ]
        : []),
      ...(flags.enableNotices !== false
        ? [
            {
              id: 'notices',
              label: language === 'hi' ? 'नोटिस बोर्ड' : 'Notice Board',
              icon: Pin,
              isRoute: true,
              isActive: activeTab === 'notices',
              supportsQuickAction: true,
              onClick: () => navigateTo('notices'),
            },
          ]
        : []),
      ...(room?.enableJobRegular !== false && flags.enableJobRegular !== false
        ? [
            {
              id: 'job',
              label: language === 'hi' ? 'जॉब व शिफ्ट' : 'Job & Shifts',
              icon: Briefcase,
              isRoute: true,
              isActive: activeTab === 'job',
              supportsQuickAction: true,
              onClick: () => navigateTo('job'),
            },
          ]
        : []),
      ...(room?.enableMess !== false && flags.enableMess !== false
        ? [
            {
              id: 'mess',
              label: language === 'hi' ? 'मेस' : 'Mess',
              icon: Utensils,
              isRoute: true,
              isActive: activeTab === 'mess',
              supportsQuickAction: true,
              onClick: () => navigateTo('mess'),
            },
          ]
        : []),
      {
        id: 'members',
        label: language === 'hi' ? 'सदस्य' : 'Members',
        icon: Users,
        isRoute: true,
        isActive: activeTab === 'members',
        onClick: () => navigateTo('members'),
      },
      ...(flags.enableReports !== false
        ? [
            {
              id: 'reports',
              label: language === 'hi' ? 'स्टेटमेंट' : 'Statements',
              icon: BarChart3,
              isRoute: true,
              isActive: activeTab === 'reports',
              onClick: () => navigateTo('reports'),
            },
          ]
        : []),
      {
        id: 'music',
        label: language === 'hi' ? 'म्यूज़िक' : 'Music Studio',
        icon: Music2,
        isRoute: true,
        isActive: activeTab === 'music',
        onClick: () => navigateTo('music'),
      },
      {
        id: 'autopilot',
        label: language === 'hi' ? 'बिल व ड्यूटी' : 'Bills & Duties',
        icon: CalendarClock,
        isRoute: true,
        isActive: activeTab === 'autopilot',
        supportsQuickAction: true,
        onClick: () => navigateTo('autopilot'),
      },
      {
        id: 'personal_wallet',
        label: language === 'hi' ? 'मेरा वॉलेट' : 'My Wallet',
        icon: Wallet,
        isRoute: true,
        isActive: activeTab === 'personal_wallet',
        onClick: () => navigateTo('personal_wallet'),
      },
      ...(onOpenSkyCall
        ? [
            {
              id: 'action-sky-call',
              label: language === 'hi' ? 'स्काई कॉल' : 'Call Sky AI',
              icon: PhoneCall,
              isActive: false,
              onClick: () => {
                triggerHaptic('medium');
                prewarmSkyLiveAudio();
                handleCloseWithAction(() => onOpenSkyCall('friend'));
              },
            },
          ]
        : []),
      {
        id: 'settings',
        label: language === 'hi' ? 'सेटिंग्स' : 'Settings',
        icon: Settings,
        isRoute: true,
        isActive: activeTab === 'settings',
        onClick: () => navigateTo('settings'),
      },
      ...(onOpenSearch
        ? [
            {
              id: 'action-search',
              label: language === 'hi' ? 'खोजें' : 'Search',
              icon: Search,
              isActive: isSearchOpen,
              onClick: () => {
                triggerHaptic('selection');
                handleCloseWithAction(onOpenSearch);
              },
            },
          ]
        : []),
      ...(onCheckUpdates
        ? [
            {
              id: 'action-update',
              label: language === 'hi' ? 'अपडेट' : 'Update',
              icon: RefreshCw,
              isActive: false,
              badge: hasUpdateBadge,
              spin: isCheckingUpdate,
              onClick: () => {
                triggerHaptic('medium');
                handleCloseWithAction(onCheckUpdates);
              },
            },
          ]
        : []),
      ...(onInstallApk
        ? [
            {
              id: 'action-install',
              label: language === 'hi' ? 'APK इंस्टॉल' : 'Install APK',
              icon: Download,
              isActive: false,
              onClick: () => {
                triggerHaptic('medium');
                handleCloseWithAction(onInstallApk);
              },
            },
          ]
        : []),
    ];

    return list;
  }, [
    activeTab,
    onSelectTab,
    onClose,
    handleCloseWithAction,
    onOpenSearch,
    onOpenSkyCall,
    onCheckUpdates,
    onInstallApk,
    hasUpdateBadge,
    isCheckingUpdate,
    isSearchOpen,
    language,
    room?.enableJobRegular,
    room?.enableMess,
    flags.enableMessenger,
    flags.enablePersonalDues,
    flags.enableGrocery,
    flags.enableNotices,
    flags.enableJobRegular,
    flags.enableMess,
    flags.enableReports,
  ]);

  const startLongPress = (item: ServiceItem) => {
    if (isCustomizePins || !item.isRoute || !item.supportsQuickAction || !onQuickCreateForTab) return;
    longPressFiredRef.current = false;
    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      longPressFiredRef.current = true;
      triggerHaptic('heavy');
      onClose();
      onQuickCreateForTab(item.id);
    }, 430);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  if (!shouldRender) return null;

  return (
    <div
      className="fixed inset-0 z-[105] flex items-end justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="all-services-sheet-title"
    >
      {/* Blurred Translucent Backdrop */}
      <div
        onClick={() => {
          triggerHaptic('light');
          onClose();
        }}
        aria-hidden="true"
        className={`fixed inset-0 backdrop-blur-md ${
          isDark ? 'bg-[#040D09]/70' : 'bg-[#0B2218]/38'
        } ${isClosing ? 'rk-backdrop-exit' : 'rk-backdrop-enter'}`}
      />

      {/* Bottom Sheet Panel */}
      <div
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'var(--rk-surface-panel)',
          borderColor: 'var(--rk-border-hover)',
          color: 'var(--rk-fg)',
        }}
        className={`relative z-10 w-full sm:max-w-xl rounded-t-[28px] sm:rounded-[28px] border backdrop-blur-2xl flex flex-col max-h-[calc(90dvh-env(safe-area-inset-top))] overflow-hidden transform-gpu ${
          isClosing ? 'rk-sheet-exit' : 'rk-sheet-enter'
        } ${
          isDark
            ? 'shadow-[0_-18px_52px_-12px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.12)]'
            : 'shadow-[0_-14px_44px_-12px_rgba(15,36,27,0.2),inset_0_1px_0_rgba(255,255,255,0.96)]'
        }`}
      >
        {/* Subtle inner theme highlight along top border */}
        <div
          aria-hidden="true"
          style={{
            background: 'linear-gradient(90deg, transparent 0%, var(--rk-accent) 50%, transparent 100%)',
            opacity: isDark ? 0.55 : 0.35,
          }}
          className="pointer-events-none absolute top-0 inset-x-8 h-px"
        />

        {/* Drag Handle + Header Zone */}
        <div
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          className="shrink-0 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          {/* Draggable Pill Handle */}
          <div className="flex justify-center pt-2.5 pb-1">
            <div
              className={`w-10 h-1.5 rounded-full transition-colors ${
                isDark ? 'bg-[#3CD088]/35' : 'bg-[#143D2E]/20'
              }`}
            />
          </div>

          {/* Header Bar */}
          <div
            className={`px-4 sm:px-5 pt-1.5 pb-3 flex items-center justify-between gap-2 border-b ${
              isDark ? 'border-[#3CD088]/14' : 'border-[#143D2E]/10'
            }`}
          >
            <h2
              id="all-services-sheet-title"
              className={`text-[15px] sm:text-base font-bold tracking-tight truncate ${
                isDark ? 'text-[#F2FBF6]' : 'text-[#0F241B]'
              }`}
            >
              All Services &amp; Actions
            </h2>

            <div
              className="flex items-center gap-1.5 sm:gap-2 shrink-0"
              onPointerDown={(e) => e.stopPropagation()}
            >
              {/* Pin 4 Favorites Customize Toggle */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setIsCustomizePins((prev) => !prev);
                }}
                aria-pressed={isCustomizePins}
                title="Pin 4 Favorite Shortcuts to Bottom Bar"
                className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 cursor-pointer active:scale-95 whitespace-nowrap shrink-0 ${
                  isCustomizePins
                    ? isDark
                      ? 'bg-[#3CD088]/20 border-[#3CD088]/55 text-[#5DF0A6]'
                      : 'bg-[#143D2E] border-[#143D2E] text-white'
                    : isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.11] border-white/[0.12] text-[#CBE4D8]'
                    : 'bg-white/85 hover:bg-[#E5F5EC] border-[#143D2E]/15 text-[#143D2E]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xs:inline">{isCustomizePins ? 'Done' : 'Pin 4'}</span>
              </button>

              {/* Working Day UI / Night UI Theme Toggle */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  toggleTheme();
                }}
                aria-label={isDark ? 'Switch to Day UI' : 'Switch to Night UI'}
                className={`min-h-[38px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 cursor-pointer active:scale-95 whitespace-nowrap shrink-0 ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.11] border-[#3CD088]/25 text-amber-300'
                    : 'bg-[#E5F5EC] hover:bg-[#D7EFE1] border-[#143D2E]/15 text-[#143D2E]'
                }`}
              >
                {isDark ? (
                  <Sun className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Moon className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{isDark ? 'Day UI' : 'Night UI'}</span>
              </button>

              {/* Close Button */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onClose();
                }}
                aria-label="Close All Services & Actions"
                className={`w-[38px] h-[38px] rounded-xl border flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-90 shrink-0 ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.12] text-[#D7EDE2]'
                    : 'bg-slate-100/90 hover:bg-slate-200/80 border-[#143D2E]/10 text-[#143D2E]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Optional Bottom Dock Pin Editor Bar */}
        {isCustomizePins && (
          <div
            className={`px-4 sm:px-5 py-2.5 border-b flex items-center justify-between gap-2 flex-wrap ${
              isDark
                ? 'bg-[#0C261B]/90 border-[#3CD088]/18 text-[#CBE4D8]'
                : 'bg-[#EAF8F0] border-[#143D2E]/10 text-[#143D2E]'
            }`}
          >
            <div className="text-xs">
              <span className="font-bold">Tap services below to pin ({favorites.length}/4)</span>
              <span className="opacity-75 ml-1.5 hidden sm:inline">· Shown on your Bottom Bar</span>
            </div>

            {isCustomPins && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  resetDockFavorites();
                  setFavorites(getDockFavorites(activeWorld));
                  setIsCustomPins(false);
                }}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                  isDark
                    ? 'border-[#3CD088]/30 bg-white/[0.06] hover:bg-white/[0.12] text-[#4EE29A]'
                    : 'border-[#143D2E]/20 bg-white hover:bg-[#D7EFE1] text-[#143D2E]'
                }`}
              >
                Reset Default
              </button>
            )}
          </div>
        )}

        {/* Scrollable 4-Column Responsive Service Grid */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain px-3.5 sm:px-5 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] no-scrollbar"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {services.map((item) => {
              const Icon = item.icon;
              const isActive = item.isActive;
              const isPinned = Boolean(item.isRoute && favorites.includes(item.id));
              const canPinHere = Boolean(isCustomizePins && item.isRoute);

              return (
                <button
                  key={item.id}
                  type="button"
                  onPointerDown={() => startLongPress(item)}
                  onPointerUp={cancelLongPress}
                  onPointerLeave={cancelLongPress}
                  onPointerCancel={cancelLongPress}
                  onContextMenu={(e) => {
                    if (!isCustomizePins && item.isRoute && item.supportsQuickAction && onQuickCreateForTab) {
                      e.preventDefault();
                      triggerHaptic('heavy');
                      onClose();
                      onQuickCreateForTab(item.id);
                    }
                  }}
                  onClick={() => {
                    if (longPressFiredRef.current) {
                      longPressFiredRef.current = false;
                      return;
                    }
                    if (isCustomizePins) {
                      if (item.isRoute) handleTogglePin(item.id);
                      return;
                    }
                    item.onClick();
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  style={
                    isActive && !(isCustomizePins && isPinned)
                      ? {
                          backgroundColor: 'var(--rk-accent-soft)',
                          borderColor: 'var(--rk-accent)',
                        }
                      : undefined
                  }
                  className={`group relative flex flex-col items-center justify-center gap-1.5 p-2 sm:p-2.5 rounded-2xl border min-h-[78px] sm:min-h-[86px] transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34C782] ${
                    isCustomizePins && !item.isRoute
                      ? 'opacity-40 cursor-not-allowed'
                      : isCustomizePins && isPinned
                      ? isDark
                        ? 'bg-[#174A36]/90 border-[#4EE29A]/70 shadow-[0_6px_16px_-6px_rgba(78,226,154,0.38)]'
                        : 'bg-[#D6F3E4] border-[#143D2E]/55 shadow-xs'
                      : isActive
                      ? 'shadow-sm'
                      : isDark
                      ? 'bg-white/[0.035] hover:bg-white/[0.08] border-white/[0.08] hover:border-white/25'
                      : 'bg-white/85 hover:bg-white border-slate-900/[0.08] hover:border-slate-900/20 shadow-2xs'
                  }`}
                >
                  {/* Pin indicator badge during customization */}
                  {canPinHere && (
                    <span
                      className={`absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold transition-colors ${
                        isPinned
                          ? isDark
                            ? 'bg-[#4EE29A] text-[#05150E]'
                            : 'bg-[#143D2E] text-white'
                          : isDark
                          ? 'bg-white/10 text-slate-400'
                          : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {isPinned ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : '+'}
                    </span>
                  )}

                  {/* Outline Icon Well */}
                  <div
                    style={
                      isActive
                        ? {
                            background: 'var(--rk-pill-active-bg)',
                            color: 'var(--rk-pill-active-text)',
                          }
                        : {
                            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'var(--rk-accent-soft)',
                            color: 'var(--rk-accent)',
                          }
                    }
                    className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center transition-all duration-150 group-hover:scale-105 group-active:scale-95 shadow-2xs"
                  >
                    <Icon
                      className={`w-[20px] h-[20px] sm:w-[21px] sm:h-[21px] transition-transform duration-150 ${
                        item.spin ? 'animate-spin' : ''
                      }`}
                      strokeWidth={isActive ? 2.2 : 1.85}
                    />
                    {item.badge && (
                      <span
                        className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-2 ${
                          isDark
                            ? 'bg-[#4EE29A] ring-[#0B231A]'
                            : 'bg-emerald-600 ring-[#E6F5ED]'
                        }`}
                      />
                    )}
                  </div>

                  {/* Readable Service Label */}
                  <span
                    className={`text-[10.5px] sm:text-[11.5px] leading-[1.2] text-center line-clamp-2 w-full px-0.5 transition-colors duration-150 ${
                      isActive
                        ? isDark
                          ? 'font-bold text-white'
                          : 'font-bold text-[#092318]'
                        : isDark
                        ? 'font-medium text-[#CBE4D8] group-hover:text-white'
                        : 'font-semibold text-[#2B4B3E] group-hover:text-[#0F241B]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quiet Interaction Tip */}
          {!isCustomizePins && onQuickCreateForTab && (
            <p
              className={`mt-3 text-center text-[11px] leading-snug ${
                isDark ? 'text-[#89AD9C]' : 'text-[#506E61]'
              }`}
            >
              Hold Expenses, Settlements, Dues, Notices, Shifts, or Mess for quick add · Tap Pin 4 to customize bottom bar
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
