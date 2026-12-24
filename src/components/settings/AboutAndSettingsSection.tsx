import React, { useEffect, useState } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { triggerHaptic, getHapticsEnabled, setHapticsEnabled } from '../../lib/haptics';
import {
  MotionRefreshMode,
  getMotionMode,
  setMotionMode,
  subscribeMotionMode,
} from '../../lib/motionSettings';
import { APP_BUILD_ID, APP_RELEASE_DATE, APP_VERSION } from '../../lib/appVersion';
import { openExternalBrowserUrl } from '../../lib/appPermissions';
import { ADMIN_OWNER_EMAIL, getPreferredWebOrigin, isNativeOrBundledShell } from '../../services/apiBase';
import { BrandLogo } from '../common/BrandLogo';
import { ThemeStudioPanel } from './ThemeStudioPanel';
import {
  Gauge,
  Sun,
  Moon,
  Languages,
  Fingerprint,
  RefreshCw,
  Download,
  Shield,
  ShieldCheck,
  Sparkles,
  Code2,
  Cpu,
  Smartphone,
  ChevronRight,
  MessageCircle,
  Check,
  DoorOpen,
  FileText,
  HelpCircle,
  ExternalLink,
  Vibrate,
  MessageSquareHeart,
  Lock,
} from 'lucide-react';

interface AboutAndSettingsSectionProps {
  compact?: boolean;
  onNavigateToTab?: (tab: string) => void;
  onOpenBiometricSettings?: () => void;
  isBiometricLockActive?: boolean;
  onLockAppNow?: () => void;
  onCheckUpdates?: () => void;
  onInstallApk?: () => void;
  hasUpdateBadge?: boolean;
  onOpenPublicPage?: (page: 'about' | 'privacy' | 'terms' | 'support') => void;
  onOpenTour?: () => void;
  onOpenPermissions?: () => void;
  onOpenFeedback?: () => void;
}

const DEVELOPER_TEAM = [
  {
    id: 'lead',
    name: 'Ujjawal Kumar',
    role: 'Founder & Lead Full-Stack Architect',
    focus: 'Product Vision · Settlement Math · Real-Time Cloud Architecture',
    bio: 'Created Room Khata to replace messy notebooks and group-chat confusion with an instant, dispute-free shared ledger, Job Regular attendance calculator, and high-speed roommate workspace.',
    icon: Code2,
  },
  {
    id: 'ai_systems',
    name: 'RoomKhata AI & Cloud Team',
    role: 'Intelligence & Sync Engineering',
    focus: 'RoomKhata AI · Firestore Security · Chunked HD Media Pipeline',
    bio: 'Engineered RoomKhata AI inside Messenger alongside end-to-end room synchronization, offline resilience, and privacy-first 1-on-1 ledger isolation.',
    icon: Cpu,
  },
  {
    id: 'motion_ui',
    name: 'Room Khata Motion & Mobile Lab',
    role: '144Hz Gestures & Native Android/PWA',
    focus: '144Hz Slide Transitions · Drag-Left Reply · Frosted Glass UI',
    bio: 'Crafted GPU-composited 144Hz slide transitions, finger-following drag-to-reply chat physics, adaptive Day Mist and Deep Pine themes, and native Capacitor biometric security.',
    icon: Smartphone,
  },
];

export const AboutAndSettingsSection: React.FC<AboutAndSettingsSectionProps> = ({
  compact = false,
  onNavigateToTab,
  onOpenBiometricSettings,
  isBiometricLockActive = false,
  onLockAppNow,
  onCheckUpdates,
  onInstallApk,
  hasUpdateBadge = false,
  onOpenPublicPage,
  onOpenTour,
  onOpenPermissions,
  onOpenFeedback,
}) => {
  const { isDark, setTheme } = useTheme();
  const { language, toggleLanguage } = useLanguage();
  const { appConfig, openAdminPanel } = useAdmin();
  const { room, connectionStatus, switchRoom } = useRoom();
  const { currentUser } = useAuth();
  const isOwner = (currentUser?.email || '').trim().toLowerCase() === ADMIN_OWNER_EMAIL;

  const [motionMode, setMotionState] = useState<MotionRefreshMode>(() => getMotionMode());
  const [hapticsOn, setHapticsOn] = useState<boolean>(() => getHapticsEnabled());
  const [selectedMemberId, setSelectedMemberId] = useState<string>('lead');

  useEffect(() => {
    return subscribeMotionMode(setMotionState);
  }, []);

  const handleSelectMotion = (mode: MotionRefreshMode) => {
    triggerHaptic('selection');
    setMotionMode(mode);
    setMotionState(mode);
  };

  return (
    <section
      id="about-and-settings"
      aria-label="App Settings and Developer Team Bio"
      className="space-y-4 pt-2"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1">
        <div>
          <p
            className="text-[11px] font-bold uppercase tracking-[0.14em]"
            style={{ color: 'var(--rk-accent)' }}
          >
            Preferences &amp; Studio Profile
          </p>
          <h2
            className={`text-lg sm:text-xl font-extrabold tracking-tight ${
              isDark ? 'text-[#F0FAF5]' : 'text-[#0F241B]'
            }`}
          >
            Settings &amp; Developer Team
          </h2>
        </div>

        <p className="text-xs text-[#506D60] dark:text-[#8FB3A2] font-mono tabular-nums">
          {appConfig.appName} · v{APP_VERSION} · Build {APP_BUILD_ID}
        </p>
      </div>

      {/* 5-Theme Gradient Studio, Density, Font Scale & Widget Controls */}
      {!compact && <ThemeStudioPanel />}

      {/* Main Split Layout: Advanced Controls + Developer Team Bio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Advanced Interactive App Settings */}
        <div className="lg:col-span-5 ios-glass-card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200/75 dark:border-white/[0.08]">
            <div>
              <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-[#0F241B]'}`}>
                App Settings
              </h3>
              <p className="text-[11.5px] text-[#506D60] dark:text-[#8FB3A2]">
                Display refresh rate, theme, lock &amp; updates
              </p>
            </div>
            <span className="text-[11px] font-mono font-semibold text-[#143D2E] dark:text-[#3CD088] capitalize">
              {connectionStatus}
            </span>
          </div>

          {/* 1. 144Hz Resolution Gesture & Transition Engine */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold flex items-center gap-2 text-[#0F241B] dark:text-slate-100">
                <Gauge className="w-4 h-4 text-[#34C782]" />
                <span>Slide &amp; Drag Motion Rate</span>
              </span>
              <span className="font-mono text-[11px] font-bold text-[#143D2E] dark:text-[#3CD088]">
                {motionMode === '144hz'
                  ? '144Hz Fluid'
                  : motionMode === '60hz'
                  ? '60Hz Standard'
                  : 'Reduced'}
              </span>
            </div>

            <div
              className={`grid grid-cols-3 p-1 rounded-xl border text-[11.5px] font-semibold ${
                isDark
                  ? 'bg-[#08130F]/70 border-white/[0.08]'
                  : 'bg-[#E5F4EC]/75 border-[#143D2E]/10'
              }`}
            >
              {(
                [
                  { id: '144hz', label: '144Hz' },
                  { id: '60hz', label: '60Hz' },
                  { id: 'reduced', label: 'Reduced' },
                ] as Array<{ id: MotionRefreshMode; label: string }>
              ).map((opt) => {
                const active = motionMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectMotion(opt.id)}
                    className={`h-9 rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      active
                        ? 'bg-[#143D2E] dark:bg-[#278A5B] text-white shadow-xs'
                        : isDark
                        ? 'text-slate-300 hover:text-white'
                        : 'text-[#486659] hover:text-[#0F241B]'
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#506D60] dark:text-[#8FB3A2] leading-relaxed">
              Hardware-composited GPU drag transitions for tab slides, Messenger edge-back, and drag-left message replies.
            </p>
          </div>

          <div className="border-t border-slate-200/70 dark:border-white/[0.07]" />

          {/* 2. Appearance (Day Mist / Deep Pine) */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {isDark ? (
                <Moon className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <Sun className="w-4 h-4 text-amber-500 shrink-0" />
              )}
              <div className="min-w-0">
                <p className={`text-xs font-semibold ${isDark ? 'text-white' : 'text-[#0F241B]'}`}>
                  Appearance Mode
                </p>
                <p className="text-[11px] text-[#506D60] dark:text-[#8FB3A2] truncate">
                  {isDark ? 'Deep Pine Night' : 'Mint Mist Day'}
                </p>
              </div>
            </div>

            <div
              className={`grid grid-cols-2 p-0.5 rounded-xl border text-[11px] font-semibold shrink-0 ${
                isDark
                  ? 'bg-[#08130F]/70 border-white/[0.08]'
                  : 'bg-[#E5F4EC]/75 border-[#143D2E]/10'
              }`}
            >
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                  !isDark
                    ? 'bg-white text-[#0F241B] shadow-2xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Day
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-[#278A5B] text-white shadow-2xs'
                    : 'text-[#486659] hover:text-[#0F241B]'
                }`}
              >
                Night
              </button>
            </div>
          </div>

          <div className="border-t border-slate-200/70 dark:border-white/[0.07]" />

          {/* 3. Utility Action Rows */}
          <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06] text-xs">
            <button
              type="button"
              onClick={() => {
                const next = !hapticsOn;
                setHapticsEnabled(next);
                setHapticsOn(next);
                if (next) triggerHaptic('selection');
              }}
              className="w-full py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity min-h-[44px]"
            >
              <span className="flex items-center gap-2.5 font-semibold">
                <Vibrate className="w-4 h-4 shrink-0" style={{ color: 'var(--rk-accent)' }} />
                <span>Haptic Touch Feedback</span>
              </span>
              <span
                className={`inline-flex w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                  hapticsOn ? '' : isDark ? 'bg-white/15' : 'bg-slate-300'
                }`}
                style={hapticsOn ? { background: 'var(--rk-accent)' } : undefined}
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                    hapticsOn ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>

            {onOpenFeedback && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenFeedback();
                }}
                className="w-full py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity min-h-[44px]"
              >
                <span className="flex items-center gap-2.5 font-semibold">
                  <MessageSquareHeart className="w-4 h-4 shrink-0" style={{ color: 'var(--rk-accent)' }} />
                  <span>Send Feedback / Report Bug</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                toggleLanguage();
              }}
              className="w-full py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity min-h-[44px]"
            >
              <span className="flex items-center gap-2.5 font-semibold">
                <Languages className="w-4 h-4 shrink-0" style={{ color: 'var(--rk-accent)' }} />
                <span>App Language</span>
              </span>
              <span className="font-mono text-[11.5px] font-bold" style={{ color: 'var(--rk-accent)' }}>
                {language === 'hi' ? 'हिंदी (Hindi)' : 'English (EN)'}
              </span>
            </button>

            {onOpenPermissions && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenPermissions();
                }}
                className="w-full py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity min-h-[44px]"
              >
                <span className="flex items-center gap-2.5 font-semibold">
                  <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>App Permissions (Mic, Camera, Media)</span>
                </span>
                <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-300">
                  <span>Manage</span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                </span>
              </button>
            )}

            {onOpenBiometricSettings && (
              <div className="w-full py-2 flex items-center justify-between gap-2 min-h-[44px]">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    onOpenBiometricSettings();
                  }}
                  className="flex-1 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity py-1"
                >
                  <span className="flex items-center gap-2.5 font-semibold min-w-0">
                    <Fingerprint className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span className="truncate">Face ID &amp; Biometric App Lock</span>
                  </span>
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-300 shrink-0">
                    <span className={isBiometricLockActive ? 'text-emerald-500 font-bold' : ''}>
                      {isBiometricLockActive ? 'Active' : 'Configure'}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                  </span>
                </button>
                {isBiometricLockActive && onLockAppNow && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('medium');
                      onLockAppNow();
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Lock Now</span>
                  </button>
                )}
              </div>
            )}

            {onNavigateToTab && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  onNavigateToTab('messenger');
                }}
                className="w-full py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity min-h-[44px]"
              >
                <span className="flex items-center gap-2.5 font-semibold">
                  <Sparkles className="w-4 h-4 text-[#0A84FF] shrink-0" />
                  <span>RoomKhata AI in Messenger</span>
                </span>
                <span className="flex items-center gap-1 text-[11px] font-semibold text-[#0A84FF]">
                  <span>Open Chat</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </button>
            )}

            {onCheckUpdates && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onCheckUpdates();
                }}
                className="w-full py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity min-h-[44px]"
              >
                <span className="flex items-center gap-2.5 font-semibold">
                  <RefreshCw className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>Check App Updates</span>
                </span>
                <span className="text-[11px] font-mono font-semibold text-emerald-500">
                  {hasUpdateBadge ? 'Update Ready' : `v${APP_VERSION}`}
                </span>
              </button>
            )}

            {onInstallApk && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onInstallApk();
                }}
                className="w-full py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity min-h-[44px]"
              >
                <span className="flex items-center gap-2.5 font-semibold">
                  <Download className="w-4 h-4 text-sky-500 shrink-0" />
                  <span>Install App / Android APK</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            )}

            {isNativeOrBundledShell() && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  void openExternalBrowserUrl(getPreferredWebOrigin(isOwner));
                }}
                className="w-full py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity min-h-[44px]"
              >
                <span className="flex items-center gap-2.5 font-semibold">
                  <ExternalLink className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>Open Live Web App in Chrome</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            )}

            {room && !compact && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('medium');
                  switchRoom(null);
                }}
                className="w-full py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity min-h-[44px]"
              >
                <span className="flex items-center gap-2.5 font-semibold">
                  <DoorOpen className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Switch Active Room ({room.roomId})</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                triggerHaptic('medium');
                openAdminPanel();
              }}
              className="w-full py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity min-h-[44px]"
            >
              <span className="flex items-center gap-2.5 font-semibold">
                <Shield className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Admin Control Portal</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            </button>

            {onOpenPublicPage && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    onOpenPublicPage('privacy');
                  }}
                  className="w-full py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity min-h-[44px]"
                >
                  <span className="flex items-center gap-2.5 font-semibold">
                    <FileText className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Privacy Policy &amp; Terms</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    onOpenPublicPage('support');
                  }}
                  className="w-full py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity min-h-[44px]"
                >
                  <span className="flex items-center gap-2.5 font-semibold">
                    <HelpCircle className="w-4 h-4 text-sky-500 shrink-0" />
                    <span>Support &amp; Help Desk</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                </button>
              </>
            )}

            {onOpenTour && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  onOpenTour();
                }}
                className="w-full py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity min-h-[44px]"
              >
                <span className="flex items-center gap-2.5 font-semibold">
                  <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--rk-accent)' }} />
                  <span>Replay RoomKhata Tour</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: RoomKhata Developer Team Bio */}
        <div className="lg:col-span-7 ios-glass-card p-4 sm:p-5 space-y-4">
          {/* Team Identity Masthead */}
          <div className="flex items-start sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-200/75 dark:border-white/[0.08] flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <BrandLogo size="sm" />
              <div className="min-w-0">
                <h3
                  className={`text-sm sm:text-base font-extrabold tracking-tight truncate ${
                    isDark ? 'text-white' : 'text-[#0F241B]'
                  }`}
                >
                  RoomKhata Developer Team
                </h3>
                <p className="text-[11.5px] text-[#506D60] dark:text-[#8FB3A2] truncate">
                  Led by {appConfig.developerCredit} · Shared Living &amp; Ledger Engineering
                </p>
              </div>
            </div>

            <span className="text-[11px] font-mono text-[#506D60] dark:text-[#8FB3A2] tabular-nums">
              Released {APP_RELEASE_DATE}
            </span>
          </div>

          {/* Engineering Story / Mission */}
          <p className="text-xs sm:text-[13px] leading-relaxed text-[#355346] dark:text-[#C5E0D3]">
            Built for hostel rooms, flatmates, and working teams sharing daily bills. Every rupee, shift, meal log, voice note, and settlement stays crystal clear in real time—with zero spreadsheet friction and native mobile responsiveness.
          </p>

          {/* Interactive Team Roster Cards */}
          <div className="divide-y divide-slate-200/70 dark:divide-white/[0.07]">
            {DEVELOPER_TEAM.map((member) => {
              const Icon = member.icon;
              const isExpanded = selectedMemberId === member.id;
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setSelectedMemberId(member.id);
                  }}
                  className="w-full py-3 first:pt-1 last:pb-1 text-left transition-colors cursor-pointer group"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
                        isExpanded
                          ? 'bg-[#143D2E] dark:bg-[#278A5B] border-transparent text-white'
                          : isDark
                          ? 'bg-white/[0.05] border-white/[0.08] text-[#3CD088]'
                          : 'bg-[#E5F4EC] border-[#143D2E]/10 text-[#143D2E]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2 flex-wrap">
                        <span
                          className={`text-xs sm:text-[13.5px] font-bold ${
                            isDark ? 'text-white' : 'text-[#0F241B]'
                          }`}
                        >
                          {member.name}
                        </span>
                        <span className="text-[11px] font-medium text-[#143D2E] dark:text-[#3CD088]">
                          {member.role}
                        </span>
                      </div>

                      <p className="text-[11px] text-[#506D60] dark:text-[#8FB3A2] mt-0.5">
                        {member.focus}
                      </p>

                      {isExpanded && (
                        <p className="mt-2 text-xs leading-relaxed text-[#2D483C] dark:text-slate-300 animate-fade-in">
                          {member.bio}
                        </p>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Footer Capabilities & Quick Launch to RoomKhata AI */}
          <div className="pt-3 border-t border-slate-200/75 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="text-[11.5px] text-[#506D60] dark:text-[#8FB3A2]">
              Stack: React 19 · Firestore Live Sync · 144Hz Gesture Engine · RoomKhata AI
            </div>

            {onNavigateToTab && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('medium');
                  onNavigateToTab('messenger');
                }}
                className="inline-flex items-center gap-1.5 font-bold hover:underline cursor-pointer shrink-0"
                style={{ color: 'var(--rk-accent)' }}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Try RoomKhata AI</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
