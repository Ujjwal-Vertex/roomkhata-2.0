import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { useAdmin } from '../../context/AdminContext';
import { MemberAvatar } from './MemberAvatar';
import { EditAvatarModal } from '../members/EditAvatarModal';
import { BrandLogo } from './BrandLogo';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import { copyToClipboard } from '../../lib/clipboard';
import { WorkspaceWorld } from '../../lib/workspaceMode';
import { ThemeQuickPicker } from './ThemeQuickPicker';
import {
  ShieldCheck,
  Copy,
  Check,
  LogOut,
  DoorOpen,
  Home,
  Receipt,
  ArrowLeftRight,
  Briefcase,
  Utensils,
  Users,
  BarChart3,
  ShoppingCart,
  Pin,
  Lock,
  ChevronDown,
  LayoutGrid,
  Search,
  Sun,
  Moon,
  Languages,
  Camera,
  Fingerprint,
  MessageCircle,
  RefreshCw,
  Download,
  Settings,
  Bell,
  Music2,
  CalendarClock,
  Wallet,
  Palette,
  MessageSquareHeart,
  FolderOpen,
} from 'lucide-react';

interface Props {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  activeWorld?: WorkspaceWorld;
  onSwitchWorld?: (world: WorkspaceWorld) => void;
  onOpenSearch?: () => void;
  onOpenAllServices?: () => void;
  onOpenBiometricSettings?: () => void;
  isBiometricLockActive?: boolean;
  onCheckUpdates?: () => void;
  onInstallApk?: () => void;
  hasUpdateBadge?: boolean;
  onOpenNotifications?: () => void;
  unreadNotificationCount?: number;
  tabBadges?: Record<string, number>;
  onOpenFeedback?: () => void;
}

export const Navbar: React.FC<Props> = ({
  activeTab,
  setActiveTab,
  activeWorld = 'room',
  onSwitchWorld,
  onOpenSearch,
  onOpenAllServices,
  onOpenBiometricSettings,
  isBiometricLockActive = false,
  onCheckUpdates,
  onInstallApk,
  hasUpdateBadge = false,
  onOpenNotifications,
  unreadNotificationCount = 0,
  tabBadges = {},
  onOpenFeedback,
}) => {
  const { currentUser, userProfile, logout } = useAuth();
  const { room, isAdmin, connectionStatus, switchRoom } = useRoom();
  const { openAdminPanel, isAdminLoggedIn, appConfig } = useAdmin();
  const flags = appConfig.featureFlags;
  const { t, language, toggleLanguage } = useLanguage();
  const { isDark, toggleTheme } = useTheme();

  const [copied, setCopied] = useState(false);
  const [isToolsDropdownOpen, setIsToolsDropdownOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);

  const toolsRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef<HTMLDivElement>(null);

  const copyRoomId = async () => {
    if (!room?.roomId) return;
    triggerHaptic('light');
    const ok = await copyToClipboard(room.roomId);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) {
        setIsToolsDropdownOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setIsAccountMenuOpen(false);
      }
      if (themeRef.current && !themeRef.current.contains(e.target as Node)) {
        setIsThemeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isWorkWorld = activeWorld === 'work';

  const primaryNavItems = isWorkWorld
    ? [
        ...(room?.enableJobRegular !== false && flags.enableJobRegular !== false
          ? [{ id: 'job', label: t('nav.jobRegular'), icon: Briefcase, showOnMd: true }]
          : []),
        ...(room?.enableMess !== false && flags.enableMess !== false
          ? [{ id: 'mess', label: language === 'hi' ? 'मेस' : 'Mess Meals', icon: Utensils, showOnMd: true }]
          : []),
        ...(flags.enableMessenger !== false
          ? [{ id: 'messenger', label: t('nav.messenger'), icon: MessageCircle, showOnMd: true }]
          : []),
      ]
    : [
        { id: 'dashboard', label: t('nav.dashboard'), icon: Home, showOnMd: true },
        { id: 'khata', label: t('nav.khata'), icon: Receipt, showOnMd: true },
        { id: 'settlements', label: t('nav.settlements'), icon: ArrowLeftRight, showOnMd: true },
        ...(flags.enablePersonalDues !== false
          ? [{ id: 'personal_dues', label: t('nav.personalDues'), icon: Lock, showOnMd: false }]
          : []),
      ];

  const secondaryTools = isWorkWorld
    ? [
        { id: 'music', label: language === 'hi' ? 'म्यूज़िक स्टूडियो' : 'Music Studio', icon: Music2, desc: 'Liquid Glass radio, ambient & Spotify' },
        { id: 'files', label: language === 'hi' ? 'माय फ़ाइल्स' : 'My Files Vault', icon: FolderOpen, desc: 'In-app PDF, CSV & room docs' },
        { id: 'personal_wallet', label: language === 'hi' ? 'मेरा वॉलेट' : 'Private Wallet', icon: Wallet, desc: 'Owner-only savings, income & EMIs' },
        { id: 'settings', label: 'Settings & Team', icon: Settings, desc: '144Hz motion, app lock & developer bio' },
      ]
    : [
        ...(flags.enablePersonalDues !== false
          ? [{ id: 'personal_dues', label: t('nav.personalDues'), icon: Lock, desc: 'Private 1-on-1 loans & dues', lgHidden: true }]
          : []),
        { id: 'music', label: language === 'hi' ? 'म्यूज़िक स्टूडियो' : 'Music Studio', icon: Music2, desc: 'Liquid Glass player, lofi & Spotify' },
        { id: 'files', label: language === 'hi' ? 'माय फ़ाइल्स' : 'My Files Vault', icon: FolderOpen, desc: 'In-app PDF, CSV & room docs' },
        { id: 'autopilot', label: language === 'hi' ? 'बिल व ड्यूटी' : 'Bills & Duties', icon: CalendarClock, desc: 'Recurring bills, info & budgets' },
        { id: 'personal_wallet', label: language === 'hi' ? 'मेरा वॉलेट' : 'Private Wallet', icon: Wallet, desc: 'Owner-only savings, goals & EMIs' },
        ...(flags.enableGrocery !== false
          ? [{ id: 'grocery', label: t('nav.grocery'), icon: ShoppingCart, desc: t('grocery.subtitle') }]
          : []),
        ...(flags.enableNotices !== false
          ? [{ id: 'notices', label: t('nav.notices'), icon: Pin, desc: 'Room notice board & rules' }]
          : []),
        { id: 'members', label: t('nav.members'), icon: Users, desc: 'Roommates & UPI IDs' },
        ...(flags.enableReports !== false
          ? [{ id: 'reports', label: t('nav.reports'), icon: BarChart3, desc: 'Analytics & statements' }]
          : []),
        { id: 'settings', label: 'Settings & Team', icon: Settings, desc: '144Hz motion, app lock & developer bio' },
      ];

  const isToolActive = secondaryTools.some(
    (tool) => tool.id === activeTab && (!tool.lgHidden || activeTab === 'personal_dues')
  );

  const userName = userProfile?.name || currentUser?.displayName || 'Member';
  const userPhoto = userProfile?.photoURL || currentUser?.photoURL || undefined;

  return (
    <header className="ios-glass-bar sticky top-0 z-40 transition-colors duration-200 pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2.5 md:gap-6 h-14 sm:h-16">
          {/* ZONE 1: Brand Identity + Room Selector */}
          <div className="flex items-center gap-2.5 min-w-0 shrink">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                triggerHaptic('medium');
                openAdminPanel();
              }}
              title="Room Khata"
              className="relative shrink-0 rounded-xl transition-transform active:scale-95 hover:scale-[1.03] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <BrandLogo size="sm" />
              {isAdminLoggedIn && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 border-2 border-[#0B0E14]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                if (isWorkWorld && onSwitchWorld) {
                  onSwitchWorld('room');
                } else {
                  setActiveTab('dashboard');
                }
              }}
              className={`font-extrabold tracking-tight text-sm sm:text-base whitespace-nowrap shrink-0 cursor-pointer ${
                isDark ? 'text-[#F0FAF5]' : 'text-[#0F241B]'
              }`}
            >
              {appConfig.appName}
            </button>

            {room && (
              <div
                className={`flex items-center gap-1.5 pl-2.5 border-l min-w-0 ${
                  isDark ? 'border-white/10' : 'border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={copyRoomId}
                  title={`Room: ${room.name} (${room.roomId}) — Click to copy Room ID`}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-medium transition-colors min-w-0 max-w-[115px] xs:max-w-[150px] sm:max-w-[190px] cursor-pointer ${
                    isDark
                      ? 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <span className="truncate">{room.name}</span>
                  {copied ? (
                    <Check className="w-3 h-3 text-emerald-500 shrink-0" />
                  ) : (
                    <Copy className="w-3 h-3 opacity-50 shrink-0 hidden sm:inline" />
                  )}
                </button>
              </div>
            )}
          </div>

          {/* ZONE 2: Single-Line Desktop Navigation */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-1 lg:gap-1.5 shrink-0"
          >
            {primaryNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setActiveTab(item.id);
                    setIsToolsDropdownOpen(false);
                  }}
                  style={
                    isActive && !isWorkWorld
                      ? {
                          background: 'var(--rk-pill-active-bg)',
                          color: 'var(--rk-pill-active-text)',
                          borderColor: 'var(--rk-border-hover)',
                        }
                      : undefined
                  }
                  className={`${
                    item.showOnMd ? 'flex' : 'hidden lg:flex'
                  } items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? isWorkWorld
                        ? isDark
                          ? 'bg-blue-500/20 text-sky-300 border border-sky-400/35 shadow-xs'
                          : 'bg-[#2563EB] text-white border border-[#2563EB] shadow-xs'
                        : 'border shadow-xs'
                      : isDark
                      ? isWorkWorld
                        ? 'text-slate-300 hover:text-white hover:bg-blue-500/10 border border-transparent'
                        : 'text-[#A2C1B3] hover:text-[#F0FAF5] hover:bg-white/[0.06] border border-transparent'
                      : isWorkWorld
                      ? 'text-slate-600 hover:text-blue-700 hover:bg-blue-50 border border-transparent'
                      : 'text-[#486659] hover:text-[#0F241B] hover:bg-[#143D2E]/[0.06] border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                  {(tabBadges[item.id] || 0) > 0 && (
                    <span className="ml-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9.5px] font-extrabold font-mono leading-none flex items-center justify-center tabular-nums">
                      {tabBadges[item.id] > 9 ? '9+' : tabBadges[item.id]}
                    </span>
                  )}
                </button>
              );
            })}

            {/* More Tools Dropdown */}
            <div className="relative" ref={toolsRef}>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setIsToolsDropdownOpen((prev) => !prev);
                  setIsAccountMenuOpen(false);
                }}
                style={
                  isToolActive && !isWorkWorld
                    ? {
                        background: 'var(--rk-pill-active-bg)',
                        color: 'var(--rk-pill-active-text)',
                        borderColor: 'var(--rk-border-hover)',
                      }
                    : undefined
                }
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isToolActive
                    ? isWorkWorld
                      ? isDark
                        ? 'bg-blue-500/20 text-sky-300 border border-sky-400/35 shadow-xs'
                        : 'bg-[#2563EB] text-white border border-[#2563EB] shadow-xs'
                      : 'border shadow-xs'
                    : isDark
                    ? 'text-[#A2C1B3] hover:text-[#F0FAF5] hover:bg-white/[0.06] border border-transparent'
                    : 'text-[#486659] hover:text-[#0F241B] hover:bg-[#143D2E]/[0.06] border border-transparent'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                <span>{t('nav.more')}</span>
                {secondaryTools.some((st) => (tabBadges[st.id] || 0) > 0) && (
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    isToolsDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isToolsDropdownOpen && (
                <div
                  className={`ios-glass-panel absolute right-0 mt-2 w-64 rounded-2xl p-1.5 z-50 animate-scale-up ${
                    isDark ? 'text-slate-100' : 'text-slate-900'
                  }`}
                >
                  <div className="space-y-0.5">
                    {secondaryTools.map((tool) => {
                      const ToolIcon = tool.icon;
                      const isCurrent = activeTab === tool.id;
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic('selection');
                            setActiveTab(tool.id);
                            setIsToolsDropdownOpen(false);
                          }}
                          className={`w-full p-2.5 rounded-xl text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                            'lgHidden' in tool && tool.lgHidden ? 'lg:hidden' : ''
                          } ${
                            isCurrent
                              ? isWorkWorld
                                ? isDark
                                  ? 'bg-blue-500/20 text-sky-300'
                                  : 'bg-[#2563EB] text-white'
                                : isDark
                                ? 'bg-[#19543E] text-[#4EE29A]'
                                : 'bg-[#143D2E] text-white'
                              : isDark
                              ? 'hover:bg-white/[0.05] text-slate-300'
                              : 'hover:bg-[#E7F5EE] text-[#0F241B]'
                          }`}
                        >
                          <ToolIcon
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              isCurrent
                                ? isWorkWorld
                                  ? 'text-sky-300'
                                  : 'text-[#4EE29A]'
                                : isDark
                                ? 'text-[#8FB3A2]'
                                : 'text-[#506D60]'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold block truncate">{tool.label}</span>
                              {(tabBadges[tool.id] || 0) > 0 && (
                                <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[9.5px] font-extrabold font-mono leading-none flex items-center justify-center shrink-0 tabular-nums">
                                  {tabBadges[tool.id] > 9 ? '9+' : tabBadges[tool.id]}
                                </span>
                              )}
                            </div>
                            <span
                              className={`text-[10.5px] block truncate ${
                                isCurrent && !isDark ? 'text-white/80' : isDark ? 'text-slate-400' : 'text-slate-500'
                              }`}
                            >
                              {tool.desc}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                    {onOpenAllServices && (
                      <>
                        <div className="my-1 border-t border-slate-200/70 dark:border-white/[0.08]" />
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('selection');
                            setIsToolsDropdownOpen(false);
                            onOpenAllServices();
                          }}
                          className={`w-full p-2.5 rounded-xl text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                            isDark
                              ? 'hover:bg-emerald-500/15 text-[#4EE29A]'
                              : 'hover:bg-[#E7F5EE] text-[#143D2E]'
                          }`}
                        >
                          <LayoutGrid className="w-4 h-4 shrink-0" />
                          <div className="min-w-0">
                            <span className="text-xs font-bold block truncate">All Services &amp; Actions</span>
                            <span className="text-[10.5px] opacity-75 block truncate">
                              Quick 4-column launcher
                            </span>
                          </div>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* ZONE 3: Compact Utility Cluster (Theme + Notifications + Search + Account Menu) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                toggleTheme();
              }}
              title={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              className={`h-9 w-9 sm:h-10 sm:w-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 overflow-hidden ${
                isDark
                  ? 'hover:bg-white/[0.08] text-amber-300'
                  : 'hover:bg-slate-900/[0.06] text-slate-700'
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {isDark ? (
                  <motion.span
                    key="sun-icon"
                    initial={{ rotate: -45, scale: 0.6, opacity: 0 }}
                    animate={{ rotate: 0, scale: 1, opacity: 1 }}
                    exit={{ rotate: 45, scale: 0.6, opacity: 0 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="inline-flex"
                  >
                    <Sun className="w-4 h-4 shrink-0" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="moon-icon"
                    initial={{ rotate: 45, scale: 0.6, opacity: 0 }}
                    animate={{ rotate: 0, scale: 1, opacity: 1 }}
                    exit={{ rotate: -45, scale: 0.6, opacity: 0 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="inline-flex"
                  >
                    <Moon className="w-4 h-4 shrink-0" />
                  </motion.span>
                )}
              </AnimatePresence>
            </button>

            {/* Quick Color Theme Palette Popover */}
            <div className="relative hidden sm:block" ref={themeRef}>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setIsThemeMenuOpen((prev) => !prev);
                  setIsAccountMenuOpen(false);
                  setIsToolsDropdownOpen(false);
                }}
                title="Change Color Theme"
                aria-label="Change Color Theme"
                className={`h-9 w-9 sm:h-10 sm:w-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  isDark
                    ? 'hover:bg-white/[0.08] text-slate-200'
                    : 'hover:bg-slate-900/[0.06] text-slate-700'
                }`}
              >
                <Palette className="w-4 h-4 shrink-0" style={{ color: 'var(--rk-accent)' }} />
              </button>
              <AnimatePresence>
                {isThemeMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className={`ios-glass-panel absolute right-0 mt-2 w-64 rounded-2xl p-3.5 z-50 shadow-2xl ${
                      isDark ? 'text-slate-100' : 'text-slate-900'
                    }`}
                  >
                    <ThemeQuickPicker />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {room && onOpenNotifications && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  onOpenNotifications();
                }}
                title="Notifications Center"
                aria-label="Open notifications"
                className={`relative h-9 w-9 sm:h-10 sm:w-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  isDark
                    ? 'hover:bg-white/[0.08] text-slate-200'
                    : 'hover:bg-slate-900/[0.06] text-slate-700'
                }`}
              >
                <Bell className="w-4 h-4 shrink-0" style={{ color: 'var(--rk-accent)' }} />
                {unreadNotificationCount > 0 && (
                  <motion.span
                    initial={{ scale: 0.5 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 450, damping: 20 }}
                    className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold font-mono flex items-center justify-center shadow-xs"
                  >
                    {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                  </motion.span>
                )}
              </button>
            )}

            {onOpenSearch && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenSearch();
                }}
                title="Quick Search (Ctrl+K)"
                aria-label="Search"
                className={`h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  isDark
                    ? 'hover:bg-white/[0.08] text-slate-200'
                    : 'hover:bg-slate-900/[0.06] text-slate-700'
                }`}
              >
                <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--rk-accent)' }} />
                <span className="hidden xl:inline text-xs">Search</span>
                <span
                  className={`hidden xl:inline px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                    isDark
                      ? 'bg-[#0B0E14]/70 text-slate-400 border-white/10'
                      : 'bg-white/80 text-slate-500 border-slate-200'
                  }`}
                >
                  ⌘K
                </span>
              </button>
            )}

            {/* Account & Workspace Menu */}
            <div className="relative" ref={accountRef}>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setIsAccountMenuOpen((prev) => !prev);
                  setIsToolsDropdownOpen(false);
                }}
                aria-label="Account and Room Menu"
                className={`h-9 sm:h-10 pl-1.5 pr-2 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                  isDark
                    ? 'hover:bg-white/[0.08] text-slate-200'
                    : 'hover:bg-slate-900/[0.06] text-slate-800'
                }`}
              >
                <div className="relative flex items-center">
                  <MemberAvatar
                    name={userName}
                    photoURL={userPhoto}
                    size="xs"
                  />
                </div>
                <span className="hidden sm:inline text-xs font-semibold max-w-[84px] truncate">
                  {userName.split(' ')[0]}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                    isAccountMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isAccountMenuOpen && (
                <div
                  className={`ios-glass-panel absolute right-0 mt-2 w-64 rounded-2xl p-2 z-50 animate-scale-up ${
                    isDark ? 'text-slate-100' : 'text-slate-900'
                  }`}
                >
                  {/* Profile Header */}
                  <div
                    className={`px-2.5 py-2 mb-1.5 rounded-xl border ${
                      isDark
                        ? 'bg-[#0B0E14]/70 border-white/[0.06]'
                        : 'bg-slate-50 border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <MemberAvatar
                        name={userName}
                        photoURL={userPhoto}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="text-xs font-bold truncate">{userName}</p>
                          <div className="flex items-center gap-1 shrink-0">
                            {isAdmin && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-500 shrink-0">
                                <ShieldCheck className="w-3 h-3" />
                                Admin
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">{currentUser?.email}</p>
                      </div>
                    </div>
                    {room && (
                      <div className="mt-2 pt-2 border-t border-slate-200/60 dark:border-white/[0.06] flex items-center justify-between text-[11px]">
                        <span className="text-slate-500 font-mono truncate">ID: {room.roomId}</span>
                        <button
                          type="button"
                          onClick={copyRoomId}
                          className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer shrink-0"
                        >
                          {copied ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                      <span>Sync</span>
                      <span className="capitalize font-medium text-emerald-500">{connectionStatus}</span>
                    </div>
                  </div>

                  {/* Quick Color Theme Picker (Mobile & Desktop) */}
                  <div
                    className={`px-2.5 py-2.5 mb-1.5 rounded-xl border ${
                      isDark
                        ? 'bg-[#0B0E14]/55 border-white/[0.06]'
                        : 'bg-slate-50/90 border-slate-200/70'
                    }`}
                  >
                    <ThemeQuickPicker compact />
                  </div>

                  {/* Quick Preferences (Desktop + General) */}
                  <div className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setActiveTab('settings');
                        setIsAccountMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                        isDark ? 'hover:bg-white/[0.05] text-slate-200' : 'hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      <Settings className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Settings &amp; Developer Team</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsAvatarModalOpen(true);
                        setIsAccountMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                        isDark ? 'hover:bg-white/[0.05] text-slate-200' : 'hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      <Camera className="w-3.5 h-3.5 text-slate-400" />
                      <span>Update Profile Photo</span>
                    </button>

                    <button
                      type="button"
                      onClick={toggleLanguage}
                      className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                        isDark ? 'hover:bg-white/[0.05] text-slate-200' : 'hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Languages className="w-3.5 h-3.5 text-slate-400" />
                        <span>Language</span>
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-emerald-500">
                        {language === 'hi' ? 'हिंदी' : 'EN'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={toggleTheme}
                      className={`hidden md:flex w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium items-center justify-between transition-colors cursor-pointer ${
                        isDark ? 'hover:bg-white/[0.05] text-slate-200' : 'hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        {isDark ? (
                          <Sun className="w-3.5 h-3.5 text-amber-400" />
                        ) : (
                          <Moon className="w-3.5 h-3.5 text-slate-600" />
                        )}
                        <span>Appearance</span>
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">
                        {isDark ? 'Night' : 'Day'}
                      </span>
                    </button>

                    {onOpenBiometricSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          setIsAccountMenuOpen(false);
                          onOpenBiometricSettings();
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                          isDark ? 'hover:bg-white/[0.05] text-slate-200' : 'hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Fingerprint className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Face ID & App Lock</span>
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            isBiometricLockActive ? 'text-emerald-500' : 'text-slate-400'
                          }`}
                        >
                          {isBiometricLockActive ? 'On' : 'Off'}
                        </span>
                      </button>
                    )}

                    {onCheckUpdates && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          setIsAccountMenuOpen(false);
                          onCheckUpdates();
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                          isDark ? 'hover:bg-white/[0.05] text-slate-200' : 'hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <RefreshCw className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Check for Updates</span>
                        </span>
                        {hasUpdateBadge && (
                          <span className="text-[11px] font-semibold text-emerald-500">
                            New
                          </span>
                        )}
                      </button>
                    )}

                    {onInstallApk && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          setIsAccountMenuOpen(false);
                          onInstallApk();
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                          isDark ? 'hover:bg-white/[0.05] text-slate-200' : 'hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <Download className="w-3.5 h-3.5 text-sky-500" />
                        <span>Install APK / App</span>
                      </button>
                    )}

                    {room && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('medium');
                          setIsAccountMenuOpen(false);
                          switchRoom(null);
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                          isDark ? 'hover:bg-white/[0.05] text-slate-200' : 'hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <DoorOpen className="w-3.5 h-3.5 text-slate-400" />
                        <span>{t('nav.switchRoom')}</span>
                      </button>
                    )}

                    {onOpenFeedback && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          setIsAccountMenuOpen(false);
                          onOpenFeedback();
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                          isDark ? 'hover:bg-white/[0.05] text-slate-200' : 'hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <MessageSquareHeart className="w-3.5 h-3.5" style={{ color: 'var(--rk-accent)' }} />
                        <span>Send Feedback / Report Bug</span>
                      </button>
                    )}

                    <div className="my-1 border-t border-slate-200/70 dark:border-white/[0.06]" />

                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('medium');
                        setIsAccountMenuOpen(false);
                        logout();
                      }}
                      className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold flex items-center gap-2.5 text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{t('nav.logout')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {isAvatarModalOpen && (
        <EditAvatarModal
          isOpen={isAvatarModalOpen}
          onClose={() => setIsAvatarModalOpen(false)}
          roomId={room?.roomId || null}
          member={{
            uid: currentUser?.uid || '',
            name: userName,
            email: currentUser?.email || '',
            role: isAdmin ? 'admin' : 'member',
            joinedAt: new Date().toISOString(),
            photoURL: userPhoto,
          }}
          onSuccess={() => {}}
          onError={() => {}}
        />
      )}
    </header>
  );
};
