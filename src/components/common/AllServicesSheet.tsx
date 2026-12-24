import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useAdmin } from '../../context/AdminContext';
import { useMusic } from '../../context/MusicContext';
import { triggerHaptic } from '../../lib/haptics';
import { prewarmSkyLiveAudio } from '../../services/skyLiveService';
import { MusicEqualizerBars } from '../music/MusicAmbientGlow';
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
  Play,
  Pause,
  ChevronRight,
  FolderOpen,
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

type ServiceCategory = 'money' | 'daily' | 'media' | 'system';

interface ServiceItem {
  id: string;
  category: ServiceCategory;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  iconToneLight: string;
  iconToneDark: string;
  isRoute?: boolean;
  isActive: boolean;
  badge?: boolean;
  spin?: boolean;
  supportsQuickAction?: boolean;
  onClick: () => void;
}

const CATEGORY_META: Array<{ id: ServiceCategory; en: string; hi: string }> = [
  { id: 'money', en: 'Room & Money', hi: 'रूम और हिसाब' },
  { id: 'daily', en: 'Daily Life & Chat', hi: 'डेली लाइफ और चैट' },
  { id: 'media', en: 'Music & AI', hi: 'म्यूज़िक और AI' },
  { id: 'system', en: 'System & Tools', hi: 'सिस्टम और टूल्स' },
];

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
  const { currentTrack, isPlaying, togglePlayPause } = useMusic();
  const flags = appConfig.featureFlags;

  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const [isCustomizePins, setIsCustomizePins] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [favorites, setFavorites] = useState<string[]>(() => getDockFavorites(activeWorld));
  const [isCustomPins, setIsCustomPins] = useState<boolean>(() => hasCustomDockFavorites());

  const sheetRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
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
      setSearchQuery('');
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
      if (favorites.length <= 1) return;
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

  const navigateTo = useCallback(
    (tabId: string) => {
      if (isClosingRef.current) return;
      triggerHaptic('selection');
      if (activeTab !== tabId) {
        onSelectTab(tabId);
      }
      onClose();
    },
    [activeTab, onSelectTab, onClose]
  );

  const services: ServiceItem[] = useMemo(() => {
    const isHi = language === 'hi';
    return [
      // Room & Money
      {
        id: 'dashboard',
        category: 'money',
        label: isHi ? 'डैशबोर्ड' : 'Dashboard',
        subtitle: isHi ? 'रूम सारांश' : 'Home & balance',
        icon: Home,
        iconToneLight: 'bg-emerald-50 text-emerald-700',
        iconToneDark: 'bg-emerald-500/15 text-emerald-300',
        isRoute: true,
        isActive: activeTab === 'dashboard',
        onClick: () => navigateTo('dashboard'),
      },
      {
        id: 'khata',
        category: 'money',
        label: isHi ? 'रूम खर्च' : 'Room Expenses',
        subtitle: isHi ? 'बिल जोड़ें' : 'Split bills',
        icon: Receipt,
        iconToneLight: 'bg-teal-50 text-teal-700',
        iconToneDark: 'bg-teal-500/15 text-teal-300',
        isRoute: true,
        isActive: activeTab === 'khata',
        supportsQuickAction: true,
        onClick: () => navigateTo('khata'),
      },
      {
        id: 'settlements',
        category: 'money',
        label: isHi ? 'हिसाब निपटान' : 'Settlements',
        subtitle: isHi ? 'UPI / कैश' : 'Pay & clear',
        icon: ArrowLeftRight,
        iconToneLight: 'bg-cyan-50 text-cyan-700',
        iconToneDark: 'bg-cyan-500/15 text-cyan-300',
        isRoute: true,
        isActive: activeTab === 'settlements',
        supportsQuickAction: true,
        onClick: () => navigateTo('settlements'),
      },
      ...(flags.enablePersonalDues !== false
        ? [
            {
              id: 'personal_dues',
              category: 'money' as const,
              label: isHi ? 'उधार लेन-देन' : '1-on-1 Dues',
              subtitle: isHi ? 'निजी उधार' : 'Private loans',
              icon: Lock,
              iconToneLight: 'bg-amber-50 text-amber-700',
              iconToneDark: 'bg-amber-500/15 text-amber-300',
              isRoute: true,
              isActive: activeTab === 'personal_dues',
              supportsQuickAction: true,
              onClick: () => navigateTo('personal_dues'),
            },
          ]
        : []),
      {
        id: 'personal_wallet',
        category: 'money',
        label: isHi ? 'मेरा वॉलेट' : 'My Wallet',
        subtitle: isHi ? 'निजी खर्च' : 'Personal log',
        icon: Wallet,
        iconToneLight: 'bg-emerald-50 text-emerald-700',
        iconToneDark: 'bg-emerald-500/15 text-emerald-300',
        isRoute: true,
        isActive: activeTab === 'personal_wallet',
        onClick: () => navigateTo('personal_wallet'),
      },
      {
        id: 'autopilot',
        category: 'money',
        label: isHi ? 'बिल व ड्यूटी' : 'Bills & Duties',
        subtitle: isHi ? 'रिमाइंडर' : 'Auto schedule',
        icon: CalendarClock,
        iconToneLight: 'bg-indigo-50 text-indigo-700',
        iconToneDark: 'bg-indigo-500/15 text-indigo-300',
        isRoute: true,
        isActive: activeTab === 'autopilot',
        supportsQuickAction: true,
        onClick: () => navigateTo('autopilot'),
      },
      ...(flags.enableReports !== false
        ? [
            {
              id: 'reports',
              category: 'money' as const,
              label: isHi ? 'स्टेटमेंट' : 'Statements',
              subtitle: isHi ? 'PDF / Excel' : 'PDF & Excel',
              icon: BarChart3,
              iconToneLight: 'bg-violet-50 text-violet-700',
              iconToneDark: 'bg-violet-500/15 text-violet-300',
              isRoute: true,
              isActive: activeTab === 'reports',
              onClick: () => navigateTo('reports'),
            },
          ]
        : []),
      {
        id: 'files',
        category: 'money',
        label: isHi ? 'माय फ़ाइल्स' : 'My Files',
        subtitle: isHi ? 'इन-ऐप वॉल्ट' : 'In-app vault',
        icon: FolderOpen,
        iconToneLight: 'bg-sky-50 text-sky-700',
        iconToneDark: 'bg-sky-500/15 text-sky-300',
        isRoute: true,
        isActive: activeTab === 'files',
        onClick: () => navigateTo('files'),
      },

      // Daily Life & Chat
      ...(flags.enableMessenger !== false
        ? [
            {
              id: 'messenger',
              category: 'daily' as const,
              label: isHi ? 'मैसेंजर' : 'Messenger',
              subtitle: isHi ? 'चैट और AI' : 'Room chat & AI',
              icon: MessageCircle,
              iconToneLight: 'bg-sky-50 text-sky-700',
              iconToneDark: 'bg-sky-500/15 text-sky-300',
              isRoute: true,
              isActive: activeTab === 'messenger',
              onClick: () => navigateTo('messenger'),
            },
          ]
        : []),
      ...(flags.enableGrocery !== false
        ? [
            {
              id: 'grocery',
              category: 'daily' as const,
              label: isHi ? 'राशन सूची' : 'Groceries',
              subtitle: isHi ? 'शेयर लिस्ट' : 'Shared list',
              icon: ShoppingCart,
              iconToneLight: 'bg-lime-50 text-lime-700',
              iconToneDark: 'bg-lime-500/15 text-lime-300',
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
              category: 'daily' as const,
              label: isHi ? 'नोटिस बोर्ड' : 'Notice Board',
              subtitle: isHi ? 'पिन नोट्स' : 'Room notes',
              icon: Pin,
              iconToneLight: 'bg-indigo-50 text-indigo-700',
              iconToneDark: 'bg-indigo-500/15 text-indigo-300',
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
              category: 'daily' as const,
              label: isHi ? 'जॉब व शिफ्ट' : 'Job & Shifts',
              subtitle: isHi ? 'सैलरी / घंटे' : 'Attendance',
              icon: Briefcase,
              iconToneLight: 'bg-blue-50 text-blue-700',
              iconToneDark: 'bg-blue-500/15 text-blue-300',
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
              category: 'daily' as const,
              label: isHi ? 'मेस' : 'Mess Meals',
              subtitle: isHi ? 'आज का खाना' : 'Daily log',
              icon: Utensils,
              iconToneLight: 'bg-orange-50 text-orange-700',
              iconToneDark: 'bg-orange-500/15 text-orange-300',
              isRoute: true,
              isActive: activeTab === 'mess',
              supportsQuickAction: true,
              onClick: () => navigateTo('mess'),
            },
          ]
        : []),
      {
        id: 'members',
        category: 'daily',
        label: isHi ? 'सदस्य' : 'Members',
        subtitle: isHi ? 'रूममेट्स' : 'Roommates',
        icon: Users,
        iconToneLight: 'bg-slate-100 text-slate-700',
        iconToneDark: 'bg-white/10 text-slate-200',
        isRoute: true,
        isActive: activeTab === 'members',
        onClick: () => navigateTo('members'),
      },

      // Media & AI
      {
        id: 'music',
        category: 'media',
        label: isHi ? 'म्यूज़िक स्टूडियो' : 'Music Studio',
        subtitle: isPlaying && currentTrack ? 'Playing live' : isHi ? 'गाने व Spotify' : 'Songs & Spotify',
        icon: Music2,
        iconToneLight: 'bg-fuchsia-50 text-fuchsia-700',
        iconToneDark: 'bg-fuchsia-500/15 text-fuchsia-300',
        isRoute: true,
        isActive: activeTab === 'music',
        onClick: () => navigateTo('music'),
      },
      ...(onOpenSkyCall
        ? [
            {
              id: 'action-sky-call',
              category: 'media' as const,
              label: isHi ? 'स्काई AI कॉल' : 'Call Sky AI',
              subtitle: isHi ? 'वॉइस बात करें' : 'Live voice',
              icon: PhoneCall,
              iconToneLight: 'bg-sky-50 text-sky-700',
              iconToneDark: 'bg-sky-500/15 text-sky-300',
              isActive: false,
              onClick: () => {
                triggerHaptic('medium');
                prewarmSkyLiveAudio();
                handleCloseWithAction(() => onOpenSkyCall('friend'));
              },
            },
          ]
        : []),

      // System & Tools
      ...(onOpenSearch
        ? [
            {
              id: 'action-search',
              category: 'system' as const,
              label: isHi ? 'खोजें' : 'Global Search',
              subtitle: isHi ? 'तुरंत ढूंढें' : 'Find anything',
              icon: Search,
              iconToneLight: 'bg-slate-100 text-slate-700',
              iconToneDark: 'bg-white/10 text-slate-200',
              isActive: isSearchOpen,
              onClick: () => {
                triggerHaptic('selection');
                handleCloseWithAction(onOpenSearch);
              },
            },
          ]
        : []),
      {
        id: 'settings',
        category: 'system',
        label: isHi ? 'सेटिंग्स' : 'Settings',
        subtitle: isHi ? 'थीम व लॉक' : 'Theme & lock',
        icon: Settings,
        iconToneLight: 'bg-slate-100 text-slate-700',
        iconToneDark: 'bg-white/10 text-slate-200',
        isRoute: true,
        isActive: activeTab === 'settings',
        onClick: () => navigateTo('settings'),
      },
      ...(onCheckUpdates
        ? [
            {
              id: 'action-update',
              category: 'system' as const,
              label: isHi ? 'अपडेट चेक' : 'Updates',
              subtitle: hasUpdateBadge ? 'New ready' : 'Check latest',
              icon: RefreshCw,
              iconToneLight: 'bg-emerald-50 text-emerald-700',
              iconToneDark: 'bg-emerald-500/15 text-emerald-300',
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
              category: 'system' as const,
              label: isHi ? 'APK इंस्टॉल' : 'Install App',
              subtitle: 'Android / PWA',
              icon: Download,
              iconToneLight: 'bg-blue-50 text-blue-700',
              iconToneDark: 'bg-blue-500/15 text-blue-300',
              isActive: false,
              onClick: () => {
                triggerHaptic('medium');
                handleCloseWithAction(onInstallApk);
              },
            },
          ]
        : []),
    ];
  }, [
    activeTab,
    navigateTo,
    handleCloseWithAction,
    onOpenSearch,
    onOpenSkyCall,
    onCheckUpdates,
    onInstallApk,
    hasUpdateBadge,
    isCheckingUpdate,
    isSearchOpen,
    isPlaying,
    currentTrack,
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

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return services;
    return services.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
    );
  }, [services, searchQuery]);

  const groupedSections = useMemo(() => {
    return CATEGORY_META.map((cat) => ({
      ...cat,
      items: filteredServices.filter((s) => s.category === cat.id),
    })).filter((g) => g.items.length > 0);
  }, [filteredServices]);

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
      className="fixed inset-0 z-[105] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="all-services-sheet-title"
    >
      {/* Backdrop */}
      <div
        onClick={() => {
          triggerHaptic('light');
          onClose();
        }}
        aria-hidden="true"
        className={`fixed inset-0 backdrop-blur-md ${
          isDark ? 'bg-[#040D09]/72' : 'bg-[#0B2218]/36'
        } ${isClosing ? 'rk-backdrop-exit' : 'rk-backdrop-enter'}`}
      />

      {/* Sheet Panel */}
      <div
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: isDark ? 'rgba(11, 24, 19, 0.96)' : 'rgba(255, 255, 255, 0.97)',
          borderColor: 'var(--rk-border-hover)',
          color: 'var(--rk-fg)',
        }}
        className={`relative z-10 w-full sm:max-w-2xl rounded-t-[30px] sm:rounded-[30px] border backdrop-blur-2xl flex flex-col max-h-[calc(92dvh-env(safe-area-inset-top))] overflow-hidden transform-gpu ${
          isClosing ? 'rk-sheet-exit' : 'rk-sheet-enter'
        } ${
          isDark
            ? 'shadow-[0_-20px_56px_-12px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.1)]'
            : 'shadow-[0_-16px_48px_-12px_rgba(15,36,27,0.22),inset_0_1px_0_rgba(255,255,255,1)]'
        }`}
      >
        {/* Subtle spectrum or theme top highlight */}
        {isPlaying && currentTrack ? (
          <div aria-hidden="true" className="pointer-events-none absolute top-0 inset-x-0 h-[2.5px] overflow-hidden">
            <div
              className="h-full w-[200%] rk-music-spectrum"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #10B981, #06B6D4, #6366F1, #EC4899, #F59E0B, #10B981, #06B6D4, #6366F1, #EC4899, #F59E0B, #10B981)',
              }}
            />
          </div>
        ) : (
          <div
            aria-hidden="true"
            style={{
              background: 'linear-gradient(90deg, transparent 0%, var(--rk-accent) 50%, transparent 100%)',
              opacity: isDark ? 0.5 : 0.3,
            }}
            className="pointer-events-none absolute top-0 inset-x-10 h-px"
          />
        )}

        {/* Drag Handle + Header Zone */}
        <div
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          className="shrink-0 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
            <div
              className={`w-10 h-1.5 rounded-full ${
                isDark ? 'bg-white/20' : 'bg-slate-300'
              }`}
            />
          </div>

          <div
            className={`px-4 sm:px-6 pt-2 sm:pt-4 pb-3 flex items-center justify-between gap-2 border-b ${
              isDark ? 'border-white/[0.08]' : 'border-slate-200/80'
            }`}
          >
            <div className="min-w-0">
              <h2
                id="all-services-sheet-title"
                className={`text-base sm:text-lg font-extrabold tracking-tight truncate ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                {language === 'hi' ? 'सभी सेवाएं और टूल्स' : 'All Services'}
              </h2>
              <p className={`text-xs truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {language === 'hi'
                  ? `${services.length} उपलब्ध · होल्ड करके तेज़ जोड़ें`
                  : `${services.length} available · Tap to jump anywhere`}
              </p>
            </div>

            <div
              className="flex items-center gap-1.5 shrink-0"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setIsCustomizePins((prev) => !prev);
                }}
                aria-pressed={isCustomizePins}
                title="Pin 4 Favorite Shortcuts to Bottom Bar"
                className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 whitespace-nowrap ${
                  isCustomizePins
                    ? isDark
                      ? 'bg-[#3CD088]/20 border-[#3CD088]/55 text-[#5DF0A6]'
                      : 'bg-[#143D2E] border-[#143D2E] text-white'
                    : isDark
                    ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.12] text-slate-200'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>{isCustomizePins ? 'Done' : 'Edit Dock'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  toggleTheme();
                }}
                aria-label={isDark ? 'Switch to Day UI' : 'Switch to Night UI'}
                className={`w-[38px] h-[38px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer active:scale-90 shrink-0 ${
                  isDark
                    ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.12] text-amber-300'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onClose();
                }}
                aria-label="Close All Services"
                className={`w-[38px] h-[38px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer active:scale-90 shrink-0 ${
                  isDark
                    ? 'bg-white/[0.05] hover:bg-white/[0.12] border-white/[0.12] text-slate-200'
                    : 'bg-slate-100 hover:bg-slate-200 border-slate-200/80 text-slate-700'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Instant Search + Optional Customize Bar */}
        <div
          className={`px-4 sm:px-6 pt-3 pb-2.5 shrink-0 space-y-2.5 border-b ${
            isDark ? 'border-white/[0.06]' : 'border-slate-100'
          }`}
        >
          <div
            className={`flex items-center gap-2.5 px-3.5 min-h-[44px] rounded-2xl border transition-colors ${
              isDark
                ? 'bg-white/[0.05] border-white/[0.1] focus-within:border-[#3CD088]/55'
                : 'bg-slate-50 border-slate-200 focus-within:border-[#143D2E]/40 focus-within:bg-white'
            }`}
          >
            <Search className={`w-4 h-4 shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
            <input
              ref={searchInputRef}
              type="text"
              autoCorrect="on"
              autoCapitalize="sentences"
              spellCheck={true}
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={language === 'hi' ? 'सेवा खोजें (जैसे खर्च, राशन, म्यूज़िक)...' : 'Search services (Expenses, Mess, Music...)'}
              className={`w-full bg-transparent text-sm focus:outline-none placeholder:text-slate-400 ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear filter"
                className={`p-1 rounded-lg cursor-pointer ${
                  isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Live Music Mini Banner when a song is active */}
          {currentTrack && !isCustomizePins && !searchQuery && (
            <div
              onClick={() => navigateTo('music')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigateTo('music');
                }
              }}
              className={`px-3 py-2 rounded-2xl border flex items-center gap-3 cursor-pointer transition-colors ${
                isDark
                  ? 'bg-gradient-to-r from-emerald-500/12 via-cyan-500/10 to-fuchsia-500/12 border-white/[0.12] hover:border-white/25'
                  : 'bg-gradient-to-r from-emerald-50 via-cyan-50/70 to-fuchsia-50/70 border-slate-200/80 hover:border-slate-300'
              }`}
            >
              <MusicEqualizerBars active={isPlaying} className="h-4 gap-[2px]" barClassName="w-[2.5px]" />
              <div className="min-w-0 flex-1">
                <p className={`text-xs font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {currentTrack.title}
                </p>
                <p className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {isPlaying ? 'Now playing · Tap for Music Studio' : 'Paused · Tap to open'}
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic('light');
                  togglePlayPause();
                }}
                aria-label={isPlaying ? 'Pause music' : 'Play music'}
                className="w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0 cursor-pointer active:scale-90 transition-transform"
                style={{
                  background: isPlaying
                    ? 'linear-gradient(135deg, #10B981, #06B6D4, #6366F1)'
                    : 'var(--rk-gradient)',
                }}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />}
              </button>
              <ChevronRight className={`w-4 h-4 shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
            </div>
          )}

          {isCustomizePins && (
            <div
              className={`px-3.5 py-2 rounded-xl border flex items-center justify-between gap-2 flex-wrap text-xs ${
                isDark
                  ? 'bg-[#0E281D] border-[#3CD088]/25 text-[#CBE4D8]'
                  : 'bg-[#ECF9F1] border-[#143D2E]/15 text-[#143D2E]'
              }`}
            >
              <span className="font-semibold">
                Tap up to 4 services to pin on Dock ({favorites.length}/4)
              </span>
              {isCustomPins && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    resetDockFavorites();
                    setFavorites(getDockFavorites(activeWorld));
                    setIsCustomPins(false);
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    isDark
                      ? 'border-[#3CD088]/30 bg-white/[0.06] text-[#5DF0A6]'
                      : 'border-[#143D2E]/20 bg-white text-[#143D2E]'
                  }`}
                >
                  Reset
                </button>
              )}
            </div>
          )}
        </div>

        {/* Categorized Services Body */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 pt-3.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-5 no-scrollbar"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {groupedSections.length === 0 ? (
            <div className="py-12 text-center">
              <p className={`text-sm font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                No services match &ldquo;{searchQuery}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-2 text-xs font-bold hover:underline cursor-pointer"
                style={{ color: 'var(--rk-accent)' }}
              >
                Show all services
              </button>
            </div>
          ) : (
            groupedSections.map((group) => (
              <section key={group.id} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3
                    className={`text-xs font-bold uppercase tracking-wider ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {language === 'hi' ? group.hi : group.en}
                  </h3>
                  <span className={`text-[11px] tabular-nums ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                    {group.items.length}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = item.isActive;
                    const isPinned = Boolean(item.isRoute && favorites.includes(item.id));
                    const canPinHere = Boolean(isCustomizePins && item.isRoute);
                    const isMusicPlayingTile = item.id === 'music' && isPlaying && currentTrack;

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
                        className={`group relative flex items-center gap-3 p-3 rounded-2xl border min-h-[64px] text-left transition-all duration-150 cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34C782] ${
                          isCustomizePins && !item.isRoute
                            ? 'opacity-35 cursor-not-allowed'
                            : isCustomizePins && isPinned
                            ? isDark
                              ? 'bg-[#174A36]/90 border-[#4EE29A]/70'
                              : 'bg-[#DDF5E8] border-[#143D2E]/50'
                            : isActive
                            ? isDark
                              ? 'bg-[#133829] border-[#3CD088]/55'
                              : 'bg-[#EDF9F2] border-[#143D2E]/35'
                            : isDark
                            ? 'bg-white/[0.03] hover:bg-white/[0.07] border-white/[0.08] hover:border-white/20'
                            : 'bg-slate-50/80 hover:bg-white border-slate-200/80 hover:border-slate-300'
                        }`}
                      >
                        <div
                          className={`relative w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                            isDark ? item.iconToneDark : item.iconToneLight
                          }`}
                        >
                          {isMusicPlayingTile ? (
                            <MusicEqualizerBars active className="h-4 gap-[2px]" barClassName="w-[2.5px]" />
                          ) : (
                            <Icon
                              className={`w-[19px] h-[19px] ${item.spin ? 'animate-spin' : ''}`}
                              strokeWidth={isActive ? 2.25 : 1.9}
                            />
                          )}
                          {item.badge && (
                            <span
                              className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ${
                                isDark ? 'bg-amber-400 ring-[#0B1813]' : 'bg-amber-500 ring-white'
                              }`}
                            />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <span
                            className={`text-[13px] font-bold block truncate leading-tight ${
                              isDark ? 'text-white' : 'text-slate-900'
                            }`}
                          >
                            {item.label}
                          </span>
                          <span
                            className={`text-[11px] block truncate mt-0.5 ${
                              isMusicPlayingTile
                                ? 'text-emerald-500 dark:text-emerald-400 font-semibold'
                                : isDark
                                ? 'text-slate-400'
                                : 'text-slate-500'
                            }`}
                          >
                            {item.subtitle}
                          </span>
                        </div>

                        {canPinHere && (
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                              isPinned
                                ? isDark
                                  ? 'bg-[#4EE29A] text-[#05150E]'
                                  : 'bg-[#143D2E] text-white'
                                : isDark
                                ? 'bg-white/10 text-slate-400'
                                : 'bg-slate-200 text-slate-500'
                            }`}
                          >
                            {isPinned ? <Check className="w-3 h-3 stroke-[3]" /> : '+'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          )}

          {!isCustomizePins && onQuickCreateForTab && !searchQuery && (
            <p className={`pt-1 text-center text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Long-press Expenses, Settlements, Dues, Notices, Shifts, or Mess for instant add
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
