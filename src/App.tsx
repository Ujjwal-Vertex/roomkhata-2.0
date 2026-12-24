/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { MotionConfig } from 'motion/react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RoomProvider, useRoom } from './context/RoomContext';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { initGlobalHaptics, triggerHaptic } from './lib/haptics';
import { initSmartKeyboardDefaults } from './lib/smartKeyboard';
import { BiometryType } from '@capgo/capacitor-native-biometric';
import {
  BiometricCapability,
  BiometricLockSettings,
  checkBiometricCapability,
  getBiometricSettings,
  shouldLockOnStartup,
  subscribeBiometryChange,
} from './lib/biometricAuth';
import {
  areAllCorePermissionsGranted,
  checkAllAppPermissions,
  hasCompletedPermissionsOnboarding,
  markPermissionsOnboardingCompleted,
  syncNativeSystemBars,
} from './lib/appPermissions';
import { PermissionsOnboardingModal } from './components/common/PermissionsOnboardingModal';
import { AuthScreen } from './components/auth/AuthScreen';
import { NativeGoogleAuthRelay } from './components/auth/NativeGoogleAuthRelay';
import { isNativeGoogleAuthRelayRequest } from './lib/nativeGoogleAuth';
import { BiometricLockScreen } from './components/auth/BiometricLockScreen';
import { BiometricSettingsModal } from './components/auth/BiometricSettingsModal';
import { CreateJoinRoom } from './components/room/CreateJoinRoom';
import { Navbar } from './components/common/Navbar';
import { BottomNav } from './components/common/BottomNav';
import { AllServicesSheet } from './components/common/AllServicesSheet';
import { WorkspaceSwitcher } from './components/common/WorkspaceSwitcher';
import { WORK_TABS, WorkspaceWorld } from './lib/workspaceMode';
import { SplashScreen } from './components/common/SplashScreen';
import { ToastContainer, ToastMessage } from './components/common/Toast';
import { BackToTopButton } from './components/common/BackToTopButton';
import { QuickAddFab } from './components/common/QuickAddFab';
import { FeedbackModal } from './components/common/FeedbackModal';
import { PullToRefresh } from './components/common/PullToRefresh';
import { SwipeableViewFrame } from './components/common/SwipeableViewFrame';
import { groceryService } from './services/groceryService';
import { applyMotionMode, getMotionMode, subscribeMotionMode } from './lib/motionSettings';
import { AdminProvider, useAdmin } from './context/AdminContext';
import { MaintenanceScreen } from './components/admin/MaintenanceScreen';
import { AppUpdateModal } from './components/common/AppUpdateModal';
import { InstallApkModal } from './components/common/InstallApkModal';
import { useAppInstallAndUpdate } from './hooks/useAppInstallAndUpdate';
import { SubscriptionProvider } from './context/SubscriptionContext';
import {
  NotificationCenterDrawer,
  useSmartNotifications,
} from './components/common/NotificationCenterDrawer';
import { ReleaseTourModal, RK_V2_TOUR_STORAGE_KEY } from './components/common/ReleaseTourModal';
import { OfflineStatusBanner } from './components/pwa/OfflineStatusBanner';
import type { PublicPageId } from './components/common/PublicPagesModal';
import { MusicProvider } from './context/MusicContext';
import { FloatingMusicPlayer } from './components/music/FloatingMusicPlayer';
import { MusicAmbientGlow } from './components/music/MusicAmbientGlow';
import { SkyLiveCallModal } from './components/messenger/SkyLiveCallModal';
import { SkyMemoryVaultModal } from './components/messenger/SkyMemoryVaultModal';
import { skyMemoryService } from './services/skyMemoryService';
import { personalWalletService } from './services/personalWalletService';
import { appFilesService } from './services/appFilesService';
import { registerInAppFileCloudHook } from './lib/inAppFileVault';
import { prewarmSkyLiveAudio, type SkyCallMode } from './services/skyLiveService';
import type { AiMemoryItem, PersonalWalletEntry } from './types';
import { formatINR } from './lib/currency';
import { Megaphone, X, ArrowRight } from 'lucide-react';

const DashboardView = React.lazy(() =>
  import('./components/dashboard/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const ExpenseView = React.lazy(() =>
  import('./components/khata/ExpenseView').then((m) => ({ default: m.ExpenseView }))
);
const SettlementView = React.lazy(() =>
  import('./components/settlements/SettlementView').then((m) => ({ default: m.SettlementView }))
);
const JobRegularView = React.lazy(() =>
  import('./components/job/JobRegularView').then((m) => ({ default: m.JobRegularView }))
);
const MessView = React.lazy(() =>
  import('./components/mess/MessView').then((m) => ({ default: m.MessView }))
);
const MemberView = React.lazy(() =>
  import('./components/members/MemberView').then((m) => ({ default: m.MemberView }))
);
const ReportView = React.lazy(() =>
  import('./components/reports/ReportView').then((m) => ({ default: m.ReportView }))
);
const PersonalDueView = React.lazy(() =>
  import('./components/dues/PersonalDueView').then((m) => ({ default: m.PersonalDueView }))
);
const GroceryView = React.lazy(() =>
  import('./components/grocery/GroceryView').then((m) => ({ default: m.GroceryView }))
);
const NoticeBoardView = React.lazy(() =>
  import('./components/notice/NoticeBoardView').then((m) => ({ default: m.NoticeBoardView }))
);
const MessengerView = React.lazy(() =>
  import('./components/messenger/MessengerView').then((m) => ({ default: m.MessengerView }))
);
const MusicStudioView = React.lazy(() =>
  import('./components/music/MusicStudioView').then((m) => ({ default: m.MusicStudioView }))
);
const RoomAutopilotView = React.lazy(() =>
  import('./components/autopilot/RoomAutopilotView').then((m) => ({ default: m.RoomAutopilotView }))
);
const PersonalWalletView = React.lazy(() =>
  import('./components/wallet/PersonalWalletView').then((m) => ({ default: m.PersonalWalletView }))
);
const MyFilesView = React.lazy(() =>
  import('./components/files/MyFilesView').then((m) => ({ default: m.MyFilesView }))
);
const AboutAndSettingsSection = React.lazy(() =>
  import('./components/settings/AboutAndSettingsSection').then((m) => ({
    default: m.AboutAndSettingsSection,
  }))
);
const HiddenAdminPanelModal = React.lazy(() =>
  import('./components/admin/HiddenAdminPanelModal').then((m) => ({
    default: m.HiddenAdminPanelModal,
  }))
);
const SpotlightSearchModal = React.lazy(() =>
  import('./components/common/SpotlightSearchModal').then((m) => ({
    default: m.SpotlightSearchModal,
  }))
);
const PublicPagesModal = React.lazy(() =>
  import('./components/common/PublicPagesModal').then((m) => ({ default: m.PublicPagesModal }))
);

const ViewFallback: React.FC = () => (
  <div className="space-y-4 py-2" aria-label="Loading view..." role="status">
    <div className="ios-glass-card rounded-3xl p-5 animate-shimmer space-y-3">
      <div className="h-5 w-44 rounded-lg bg-slate-500/20" />
      <div className="h-3.5 w-64 max-w-full rounded-lg bg-slate-500/12" />
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="ios-glass-card rounded-2xl p-4 animate-shimmer space-y-2.5"
          style={{ animationDelay: `${i * 120}ms` }}
        >
          <div className="h-3 w-20 rounded bg-slate-500/15" />
          <div className="h-6 w-28 rounded-lg bg-slate-500/20" />
        </div>
      ))}
    </div>
    <div className="ios-glass-card rounded-2xl p-5 animate-shimmer space-y-3">
      <div className="h-4 w-52 rounded bg-slate-500/20" />
      <div className="h-4 w-full rounded bg-slate-500/10" />
      <div className="h-4 w-4/5 rounded bg-slate-500/10" />
    </div>
  </div>
);

function MainApp() {
  const { currentUser, userProfile, loading: authLoading, logout } = useAuth();
  const {
    roomId,
    room,
    members,
    personalDues,
    financialSummary,
    loading: roomLoading,
    error: roomError,
    switchRoom,
  } = useRoom();
  const { isMaintenanceActive, isAdminLoggedIn, openAdminPanel, appConfig } = useAdmin();
  const { isDark, activePalette } = useTheme();
  const flags = appConfig.featureFlags;

  const [skyMemories, setSkyMemories] = useState<AiMemoryItem[]>([]);
  const [personalWalletEntries, setPersonalWalletEntries] = useState<PersonalWalletEntry[]>([]);
  const [isSkyCallOpen, setIsSkyCallOpen] = useState(false);
  const [skyCallMode, setSkyCallMode] = useState<SkyCallMode>('friend');
  const [isMemoryVaultOpen, setIsMemoryVaultOpen] = useState(false);

  useEffect(() => {
    if (!currentUser?.uid) {
      setSkyMemories([]);
      setPersonalWalletEntries([]);
      return;
    }
    const unsubMem = skyMemoryService.subscribeMemories(currentUser.uid, setSkyMemories);
    const unsubWallet = personalWalletService.subscribeEntries(
      currentUser.uid,
      setPersonalWalletEntries
    );
    return () => {
      unsubMem();
      unsubWallet();
    };
  }, [currentUser?.uid]);

  const skyMemorySummary = React.useMemo(
    () => skyMemoryService.buildMemorySummary(skyMemories),
    [skyMemories]
  );

  const personalWalletSummary = React.useMemo(
    () => personalWalletService.buildPersonalSummaryForSky(personalWalletEntries),
    [personalWalletEntries]
  );

  const roomContextSummary = React.useMemo(() => {
    if (!room) return '';
    const debts = financialSummary.debtRelations
      .slice(0, 5)
      .map((d) => `${d.fromName} owes ${d.toName} ${formatINR(d.amountPaise)}`)
      .join('; ');
    return `Room "${room.name}" (${members.length} members), Total Spend: ${formatINR(
      financialSummary.totalExpensePaise
    )}. Pending settlements: ${debts || 'All settled!'}`;
  }, [room, members.length, financialSummary]);

  const openSkyVoiceCall = React.useCallback((mode: SkyCallMode = 'friend') => {
    prewarmSkyLiveAudio();
    setSkyCallMode(mode);
    setIsSkyCallOpen(true);
  }, []);

  const [activeTab, setActiveTabState] = useState<string>('dashboard');
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [activeWorld, setActiveWorld] = useState<WorkspaceWorld>('room');
  const lastRoomTabRef = useRef<string>('dashboard');
  const lastWorkTabRef = useRef<string>('job');

  const firstEnabledWorkTab = (() => {
    if (room?.enableJobRegular !== false && flags.enableJobRegular !== false) return 'job';
    if (room?.enableMess !== false && flags.enableMess !== false) return 'mess';
    if (flags.enableMessenger !== false) return 'messenger';
    return 'job';
  })();

  const showWorkWorld =
    (room?.enableJobRegular !== false && flags.enableJobRegular !== false) ||
    (room?.enableMess !== false && flags.enableMess !== false) ||
    flags.enableMessenger !== false;

  const setActiveTab = React.useCallback((nextTab: string) => {
    setActiveTabState(nextTab);
    if (WORK_TABS.has(nextTab)) {
      lastWorkTabRef.current = nextTab;
      setActiveWorld('work');
    } else if (nextTab !== 'settings') {
      lastRoomTabRef.current = nextTab;
      setActiveWorld('room');
    }
  }, []);

  const handleSelectWorld = React.useCallback(
    (world: WorkspaceWorld) => {
      setActiveWorld(world);
      if (world === 'work') {
        const candidate = lastWorkTabRef.current;
        const isCandidateValid =
          (candidate === 'job' && room?.enableJobRegular !== false && flags.enableJobRegular !== false) ||
          (candidate === 'mess' && room?.enableMess !== false && flags.enableMess !== false) ||
          (candidate === 'messenger' && flags.enableMessenger !== false);
        setActiveTabState(isCandidateValid ? candidate : firstEnabledWorkTab);
      } else {
        setActiveTabState(lastRoomTabRef.current || 'dashboard');
      }
    },
    [room?.enableJobRegular, room?.enableMess, flags.enableJobRegular, flags.enableMess, flags.enableMessenger, firstEnabledWorkTab]
  );

  const [dismissedBannerKey, setDismissedBannerKey] = useState<string>('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isAllServicesOpen, setIsAllServicesOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [isPermissionsModalOpen, setIsPermissionsModalOpen] = useState(false);
  const [isPermissionsFirstLaunch, setIsPermissionsFirstLaunch] = useState(false);
  const permissionsCheckedRef = useRef(false);
  const [publicPage, setPublicPage] = useState<PublicPageId | null>(null);
  const [isBootSplashVisible, setIsBootSplashVisible] = useState(true);
  const [quickActionSignal, setQuickActionSignal] = useState<{ tab: string; nonce: number } | null>(
    null
  );
  const pendingDeepLinkRef = useRef<{ open: string | null; tab: string | null } | null>(
    (() => {
      if (typeof window === 'undefined') return null;
      const p = new URLSearchParams(window.location.search);
      const open = p.get('open');
      const tab = p.get('tab');
      return open || tab ? { open, tab } : null;
    })()
  );

  const {
    notifications,
    unreadCount,
    unreadChatCount,
    readSet,
    markAsRead,
    markAllAsRead,
  } = useSmartNotifications();

  const [pendingGroceryCount, setPendingGroceryCount] = useState(0);

  useEffect(() => {
    if (!currentUser?.uid || !roomId || flags.enableGrocery === false) {
      setPendingGroceryCount(0);
      return;
    }
    let disposed = false;
    const unsub = groceryService.subscribeGroceries(
      roomId,
      (items) => {
        if (!disposed) {
          setPendingGroceryCount(items.filter((i) => i.status === 'pending').length);
        }
      },
      () => {
        if (!disposed) setPendingGroceryCount(0);
      }
    );
    return () => {
      disposed = true;
      unsub();
    };
  }, [currentUser?.uid, roomId, flags.enableGrocery]);

  // Sync generated export metadata (PDF/CSV/Excel) to the user's private Firestore saved_files vault
  useEffect(() => {
    const uid = currentUser?.uid;
    if (!uid) {
      registerInAppFileCloudHook(null);
      return;
    }
    registerInAppFileCloudHook((meta) => {
      const { uid: _localUid, ...rest } = meta;
      void appFilesService.saveFileMeta(uid, rest).catch(() => {
        // Metadata remains available in local IndexedDB vault if offline
      });
    });
    return () => {
      registerInAppFileCloudHook(null);
    };
  }, [currentUser?.uid]);

  const tabBadges = React.useMemo<Record<string, number>>(() => {
    const myUid = currentUser?.uid || '';
    const myActiveDues = personalDues.filter(
      (d) => d.status !== 'settled' && (d.lenderUid === myUid || d.borrowerUid === myUid)
    ).length;
    const myActiveDebts = financialSummary.debtRelations.filter(
      (r) => r.fromUid === myUid || r.toUid === myUid
    ).length;
    return {
      messenger: unreadChatCount,
      grocery: pendingGroceryCount,
      personal_dues: myActiveDues,
      settlements: myActiveDebts,
    };
  }, [currentUser?.uid, personalDues, financialSummary.debtRelations, unreadChatCount, pendingGroceryCount]);

  // Capacitor Face ID / Fingerprint Startup Lock State
  const [biometricCapability, setBiometricCapability] = useState<BiometricCapability | null>(null);
  const [biometricSettings, setBiometricSettings] = useState<BiometricLockSettings>(() =>
    getBiometricSettings()
  );
  const [biometricChecked, setBiometricChecked] = useState(false);
  const [isAppLocked, setIsAppLocked] = useState(false);
  const [isBiometricSettingsOpen, setIsBiometricSettingsOpen] = useState(false);

  const startupEvaluatedRef = useRef(false);
  const sawSignedOutBeforeSessionRef = useRef(false);
  const lastBackgroundAtRef = useRef<number | null>(null);

  const {
    isInstalled,
    isNativeAndroid,
    isIOS,
    isAndroidBrowser,
    canOneClickNativeInstall,
    apkDownloadUrl,
    apkSizeLabel,
    triggerOneClickInstall,
    isInstallModalOpen,
    setIsInstallModalOpen,
    currentVersion,
    currentBuildId,
    serverManifest,
    remoteRelease,
    hasServerOrSwUpdate,
    hasUpdateBadge,
    isCheckingUpdate,
    isApplyingUpdate,
    lastCheckedAt,
    checkForUpdates,
    applyFullAppUpdate,
    isUpdateModalOpen,
    setIsUpdateModalOpen,
    dismissUpdateModal,
  } = useAppInstallAndUpdate({
    enabledAutoPrompt: Boolean(
      currentUser && !isBootSplashVisible && !isAppLocked && !isPermissionsModalOpen
    ),
  });

  useEffect(() => {
    applyMotionMode(getMotionMode());
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsBootSplashVisible(false);
    }, 450);
    return () => clearTimeout(timer);
  }, []);

  // Handle ?open=sky-call and ?tab=... deep links (e.g. launched from APK "Open in Chrome")
  useEffect(() => {
    const pending = pendingDeepLinkRef.current;
    if (!pending) return;
    if (!currentUser || authLoading || isBootSplashVisible || !biometricChecked || isAppLocked) {
      return;
    }
    if (pending.open === 'sky-call') {
      if (!roomId && !room) {
        return;
      }
      if (roomLoading && !room) {
        return;
      }
    }
    pendingDeepLinkRef.current = null;
    try {
      window.history.replaceState({}, '', window.location.pathname || '/');
    } catch {
      // ignore
    }
    const allowedTabs = new Set([
      'dashboard',
      'messenger',
      'khata',
      'settlements',
      'personal_dues',
      'autopilot',
      'personal_wallet',
      'music',
      'grocery',
      'notices',
      'job',
      'mess',
      'members',
      'reports',
      'settings',
    ]);
    if (pending.tab && allowedTabs.has(pending.tab)) {
      setActiveTab(pending.tab);
    }
    if (pending.open === 'sky-call' && room) {
      setActiveTab('messenger');
      openSkyVoiceCall('friend');
    }
  }, [
    currentUser,
    authLoading,
    isBootSplashVisible,
    biometricChecked,
    isAppLocked,
    roomId,
    room,
    roomLoading,
    setActiveTab,
    openSkyVoiceCall,
  ]);

  // Keep native status & navigation bar colors/icons synced with active screen & workspace
  useEffect(() => {
    if (isSkyCallOpen) {
      syncNativeSystemBars(true, '#060D12');
    } else if (currentUser && room && activeWorld === 'work') {
      syncNativeSystemBars(isDark, isDark ? '#070B14' : '#F3F7FD');
    } else {
      syncNativeSystemBars(isDark, isDark ? activePalette.dark.bg : activePalette.light.bg);
    }
  }, [isSkyCallOpen, currentUser, room, activeWorld, isDark, activePalette]);

  // Ask for required app permissions once right after signing in (keeps Email login completely unobstructed first)
  useEffect(() => {
    if (
      !currentUser ||
      permissionsCheckedRef.current ||
      isBootSplashVisible ||
      authLoading ||
      !biometricChecked ||
      isAppLocked ||
      (isMaintenanceActive && !isAdminLoggedIn)
    ) {
      return;
    }
    permissionsCheckedRef.current = true;

    if (hasCompletedPermissionsOnboarding()) return;

    let cancelled = false;
    checkAllAppPermissions()
      .then((status) => {
        if (cancelled) return;
        if (areAllCorePermissionsGranted(status)) {
          markPermissionsOnboardingCompleted();
        } else {
          setIsPermissionsFirstLaunch(true);
          setIsPermissionsModalOpen(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsPermissionsFirstLaunch(true);
          setIsPermissionsModalOpen(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    currentUser,
    isBootSplashVisible,
    authLoading,
    biometricChecked,
    isAppLocked,
    isMaintenanceActive,
    isAdminLoggedIn,
  ]);

  useEffect(() => {
    if (
      !currentUser ||
      !room ||
      authLoading ||
      isBootSplashVisible ||
      isAppLocked ||
      isPermissionsModalOpen
    ) {
      return;
    }
    try {
      if (!localStorage.getItem(RK_V2_TOUR_STORAGE_KEY)) {
        const timer = setTimeout(() => setIsTourOpen(true), 600);
        return () => clearTimeout(timer);
      }
    } catch {
      // ignore storage errors
    }
  }, [currentUser, room, authLoading, isBootSplashVisible, isAppLocked, isPermissionsModalOpen]);

  useEffect(() => {
    let isMounted = true;
    let settled = false;
    let cleanupListener: (() => void) | null = null;

    const fallbackCap: BiometricCapability = {
      isNative: false,
      hardwareAvailable: false,
      webAuthnAvailable: false,
      deviceIsSecure: false,
      biometryType: BiometryType.NONE,
      methodKind: 'none',
      label: 'Biometrics Unavailable',
    };

    const bioGuard = window.setTimeout(() => {
      if (!settled && isMounted) {
        settled = true;
        setBiometricCapability((prev) => prev || fallbackCap);
        setBiometricChecked(true);
      }
    }, 2500);

    checkBiometricCapability()
      .then((cap) => {
        if (!settled && isMounted) {
          settled = true;
          window.clearTimeout(bioGuard);
          setBiometricCapability(cap);
          setBiometricChecked(true);
        }
      })
      .catch(() => {
        if (!settled && isMounted) {
          settled = true;
          window.clearTimeout(bioGuard);
          setBiometricCapability(fallbackCap);
          setBiometricChecked(true);
        }
      });

    subscribeBiometryChange((cap) => {
      if (isMounted) setBiometricCapability(cap);
    })
      .then((unsub) => {
        cleanupListener = unsub;
      })
      .catch(() => {});

    return () => {
      isMounted = false;
      window.clearTimeout(bioGuard);
      if (cleanupListener) cleanupListener();
    };
  }, []);

  // Engage startup biometric lock when an existing session is restored on launch
  useEffect(() => {
    if (authLoading || !biometricChecked || !biometricCapability) return;

    if (!currentUser) {
      sawSignedOutBeforeSessionRef.current = true;
      startupEvaluatedRef.current = true;
      setIsAppLocked(false);
      return;
    }

    if (!startupEvaluatedRef.current) {
      startupEvaluatedRef.current = true;
      // Only lock on restored startup session (skip immediately after manual interactive sign-in)
      if (!sawSignedOutBeforeSessionRef.current && shouldLockOnStartup(biometricCapability, biometricSettings)) {
        setIsAppLocked(true);
      }
    }
  }, [authLoading, biometricChecked, biometricCapability, biometricSettings, currentUser]);

  // Auto re-lock when returning from background if enabled
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        lastBackgroundAtRef.current = Date.now();
        return;
      }

      if (
        document.visibilityState === 'visible' &&
        lastBackgroundAtRef.current &&
        currentUser &&
        biometricCapability &&
        biometricSettings.relockOnBackground &&
        shouldLockOnStartup(biometricCapability, biometricSettings)
      ) {
        const elapsedMs = Date.now() - lastBackgroundAtRef.current;
        if (elapsedMs >= biometricSettings.relockGraceSeconds * 1000) {
          setIsAppLocked(true);
        }
        lastBackgroundAtRef.current = null;
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [biometricCapability, biometricSettings, currentUser]);

  useEffect(() => {
    const cleanupHaptics = initGlobalHaptics();
    const cleanupSmartKbd = initSmartKeyboardDefaults();
    return () => {
      cleanupHaptics();
      cleanupSmartKbd();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        triggerHaptic('medium');
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const isMessengerTab = activeTab === 'messenger';
  const isMessengerTabRef = useRef(isMessengerTab);
  isMessengerTabRef.current = isMessengerTab;
  const [isMobileKeyboardOpen, setIsMobileKeyboardOpen] = useState(false);
  const [isChatImmersive, setIsChatImmersive] = useState(false);
  const [messengerViewportHeight, setMessengerViewportHeight] = useState<number | null>(null);
  const activeChatImmersive = isMessengerTab && isChatImmersive;

  useEffect(() => {
    if (!isMessengerTab) {
      setIsChatImmersive(false);
    }
  }, [isMessengerTab]);

  useEffect(() => {
    if (isMessengerTab) {
      window.scrollTo(0, 0);
    }
  }, [isMessengerTab]);

  // Track mobile soft keyboard cleanly across all tabs without resetting baseline maxHeight on tab switch
  useEffect(() => {
    const vv = window.visualViewport;
    let lastWidth = vv ? vv.width : window.innerWidth;
    let maxHeight = Math.max(window.innerHeight, vv ? vv.height : 0);

    const checkViewport = () => {
      const width = vv ? vv.width : window.innerWidth;
      const currentHeight = vv ? vv.height : window.innerHeight;
      if (Math.abs(width - lastWidth) > 40) {
        lastWidth = width;
        maxHeight = Math.max(window.innerHeight, currentHeight);
      } else if (currentHeight > maxHeight) {
        maxHeight = currentHeight;
      }
      const isNarrow = width < 768;
      const keyboardVisible = isNarrow && maxHeight > 0 && currentHeight < maxHeight * 0.78;
      setIsMobileKeyboardOpen((prev) => (prev === keyboardVisible ? prev : keyboardVisible));
      if (isNarrow && vv) {
        setMessengerViewportHeight(Math.round(currentHeight));
      } else {
        setMessengerViewportHeight(null);
      }
      if (isMessengerTabRef.current && window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }
    };

    checkViewport();
    window.addEventListener('resize', checkViewport);
    vv?.addEventListener('resize', checkViewport);
    vv?.addEventListener('scroll', checkViewport);
    return () => {
      window.removeEventListener('resize', checkViewport);
      vv?.removeEventListener('resize', checkViewport);
      vv?.removeEventListener('scroll', checkViewport);
    };
  }, []);

  // Automatically redirect back to safe world tab if admin disables the currently active tab
  useEffect(() => {
    const disabledMap: Record<string, boolean> = {
      messenger: flags.enableMessenger === false,
      personal_dues: flags.enablePersonalDues === false,
      grocery: flags.enableGrocery === false,
      notices: flags.enableNotices === false,
      job: flags.enableJobRegular === false || room?.enableJobRegular === false,
      mess: flags.enableMess === false || room?.enableMess === false,
      reports: flags.enableReports === false,
    };
    if (disabledMap[activeTab]) {
      if (WORK_TABS.has(activeTab) && showWorkWorld) {
        setActiveTab(firstEnabledWorkTab);
      } else {
        setActiveTab('dashboard');
      }
    }
  }, [activeTab, flags, room?.enableJobRegular, room?.enableMess, showWorkWorld, firstEnabledWorkTab, setActiveTab]);

  const addToast = (
    type: 'success' | 'error' | 'info',
    message: string,
    title?: string,
    options?: { actionLabel?: string; onAction?: () => void; durationMs?: number }
  ) => {
    const id = `${Date.now()}_${Math.random()}`;
    setToasts((prev) => [...prev, { id, type, message, title, ...options }]);
  };

  const addUndoToast = (message: string, onUndo: () => void) => {
    addToast('info', message, undefined, {
      actionLabel: 'Undo',
      onAction: onUndo,
      durationMs: 5500,
    });
  };

  const handlePullRefresh = async () => {
    window.dispatchEvent(new CustomEvent('rk:refresh'));
    await new Promise((resolve) => window.setTimeout(resolve, 420));
    addToast('success', 'Workspace synced');
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const handleDockCheckUpdates = async () => {
    const res = await checkForUpdates(true);
    if (!res.hasUpdate) {
      addToast('info', `You are on the latest Room Khata v${currentVersion}.`);
    }
  };

  const handleDockInstallApk = async () => {
    const outcome = await triggerOneClickInstall();
    if (outcome === 'native_prompt_accepted') {
      addToast('success', 'Room Khata app installation started!');
    } else if (outcome === 'apk_download') {
      addToast('success', 'Downloading Room Khata Android APK...');
    }
  };

  if (isMaintenanceActive && !isAdminLoggedIn) {
    return (
      <>
        <MaintenanceScreen />
        <Suspense fallback={null}>
          <HiddenAdminPanelModal />
        </Suspense>
      </>
    );
  }

  // 1. Animated Brand Splash Screen (initial reveal, auth handshake, biometric check, or initial room sync)
  if (
    isBootSplashVisible ||
    authLoading ||
    !biometricChecked ||
    (currentUser && roomId && roomLoading && !room)
  ) {
    const splashStatus = authLoading
      ? 'Connecting to your account...'
      : roomLoading
      ? 'Syncing room ledger...'
      : `Initializing ${appConfig.appName}...`;
    return (
      <>
        <SplashScreen statusText={splashStatus} onLogoClick={openAdminPanel} />
        <Suspense fallback={null}>
          <HiddenAdminPanelModal />
        </Suspense>
      </>
    );
  }

  // 2. Not logged in -> Show Authentication Screen
  if (!currentUser) {
    return (
      <>
        <AuthScreen
          onOpenPublicPage={(page) => setPublicPage(page)}
          onOpenPermissions={() => {
            setIsPermissionsFirstLaunch(false);
            setIsPermissionsModalOpen(true);
          }}
        />
        <PermissionsOnboardingModal
          isOpen={isPermissionsModalOpen}
          isFirstLaunch={isPermissionsFirstLaunch}
          onClose={() => setIsPermissionsModalOpen(false)}
        />
        <Suspense fallback={null}>
          <HiddenAdminPanelModal />
          <PublicPagesModal
            isOpen={Boolean(publicPage)}
            initialPage={publicPage || 'about'}
            onClose={() => setPublicPage(null)}
          />
        </Suspense>
      </>
    );
  }

  // 2.5 Startup / Resume Biometric App Lock (Face ID / Fingerprint / PIN)
  if (isAppLocked && biometricCapability) {
    const lockUserName = userProfile?.name || currentUser.displayName || 'Member';
    return (
      <>
        <BiometricLockScreen
          userName={lockUserName}
          userEmail={currentUser.email || undefined}
          capability={biometricCapability}
          settings={biometricSettings}
          onUnlock={() => setIsAppLocked(false)}
          onSignOut={() => {
            setIsAppLocked(false);
            logout();
          }}
        />
        <Suspense fallback={null}>
          <HiddenAdminPanelModal />
        </Suspense>
      </>
    );
  }

  // 3. User is logged in, but not in any active room -> Show Create / Join Room
  if (!roomId || (!roomLoading && !room)) {
    return (
      <div
        className="min-h-[100dvh] flex flex-col justify-between relative overflow-x-hidden transition-colors"
        style={{ backgroundColor: 'var(--rk-bg)', color: 'var(--rk-fg)' }}
      >
        <Navbar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onOpenSearch={() => setIsSearchOpen(true)}
          onOpenNotifications={() => setIsNotificationsOpen(true)}
          unreadNotificationCount={unreadCount}
          onOpenBiometricSettings={() => setIsBiometricSettingsOpen(true)}
          isBiometricLockActive={
            biometricCapability ? shouldLockOnStartup(biometricCapability, biometricSettings) : false
          }
          onCheckUpdates={handleDockCheckUpdates}
          onInstallApk={handleDockInstallApk}
          hasUpdateBadge={hasUpdateBadge}
        />
        <main className="flex-1 flex items-center justify-center p-4">
          <CreateJoinRoom onRoomJoined={() => setActiveTab('dashboard')} />
        </main>
        <footer
          className={`pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] px-4 text-center text-xs border-t relative z-10 ${
            isDark ? 'border-white/[0.08] text-slate-400' : 'border-slate-900/[0.08] text-slate-600'
          }`}
        >
          <p>
            © {new Date().getFullYear()} {appConfig.appName} · Developed by{' '}
            <span className="font-semibold" style={{ color: 'var(--rk-accent)' }}>
              {appConfig.developerCredit}
            </span>
          </p>
          <div className="flex items-center justify-center gap-3 mt-1.5 text-[11px]">
            {(['about', 'privacy', 'terms', 'support'] as PublicPageId[]).map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => setPublicPage(page)}
                className="hover:underline capitalize cursor-pointer"
              >
                {page === 'privacy' ? 'Privacy Policy' : page}
              </button>
            ))}
          </div>
        </footer>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <Suspense fallback={null}>
          <HiddenAdminPanelModal />
          <PublicPagesModal
            isOpen={Boolean(publicPage)}
            initialPage={publicPage || 'about'}
            onClose={() => setPublicPage(null)}
          />
        </Suspense>
        <NotificationCenterDrawer
          isOpen={isNotificationsOpen}
          onClose={() => setIsNotificationsOpen(false)}
          onNavigateToTab={setActiveTab}
          notifications={notifications}
          unreadCount={unreadCount}
          readSet={readSet}
          onMarkAsRead={markAsRead}
          onMarkAllAsRead={markAllAsRead}
        />
        <AppUpdateModal
          isOpen={isUpdateModalOpen && !isPermissionsModalOpen}
          onClose={dismissUpdateModal}
          currentVersion={currentVersion}
          currentBuildId={currentBuildId}
          hasServerOrSwUpdate={hasServerOrSwUpdate}
          isCheckingUpdate={isCheckingUpdate}
          isApplyingUpdate={isApplyingUpdate}
          lastCheckedAt={lastCheckedAt}
          serverManifest={serverManifest}
          remoteRelease={remoteRelease}
          apkDownloadUrl={apkDownloadUrl}
          onCheckAgain={() => checkForUpdates(true)}
          onApplyUpdate={applyFullAppUpdate}
          onDownloadApk={handleDockInstallApk}
        />
        <InstallApkModal
          isOpen={isInstallModalOpen}
          onClose={() => setIsInstallModalOpen(false)}
          isInstalled={isInstalled}
          isNativeAndroid={isNativeAndroid}
          isIOS={isIOS}
          isAndroidBrowser={isAndroidBrowser}
          canOneClickNativeInstall={canOneClickNativeInstall}
          apkDownloadUrl={apkDownloadUrl}
          apkSizeLabel={apkSizeLabel}
          currentVersion={currentVersion}
          onOneClickInstall={handleDockInstallApk}
          onCheckUpdates={() => {
            setIsInstallModalOpen(false);
            setIsUpdateModalOpen(true);
            checkForUpdates(true);
          }}
        />
        <BiometricSettingsModal
          isOpen={isBiometricSettingsOpen}
          onClose={() => setIsBiometricSettingsOpen(false)}
          userName={userProfile?.name || currentUser.displayName || 'Member'}
          userEmail={currentUser.email || undefined}
          onLockNow={() => setIsAppLocked(true)}
          onSettingsUpdated={(next) => setBiometricSettings(next)}
        />
        <PermissionsOnboardingModal
          isOpen={isPermissionsModalOpen}
          isFirstLaunch={isPermissionsFirstLaunch}
          onClose={() => setIsPermissionsModalOpen(false)}
        />
      </div>
    );
  }

  const isWorkWorld = activeWorld === 'work';

  return (
    <div
      data-workspace={activeWorld}
      style={{
        ...(!isWorkWorld
          ? { backgroundColor: 'var(--rk-bg)', color: 'var(--rk-fg)' }
          : undefined),
        ...(isMessengerTab && messengerViewportHeight
          ? { height: `${messengerViewportHeight}px` }
          : undefined),
      }}
      className={`${
        isMessengerTab
          ? 'h-[100dvh] flex flex-col overflow-hidden'
          : 'min-h-[100dvh] flex flex-col pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6 overflow-x-hidden'
      } relative transition-colors duration-200 ${
        isWorkWorld
          ? isDark
            ? 'bg-[#070B14] text-slate-50 selection:bg-blue-500/30 selection:text-white'
            : 'bg-[#F3F7FD] text-slate-900 selection:bg-blue-500/20 selection:text-slate-950'
          : 'selection:bg-emerald-500/25'
      }`}
    >

      {/* Colorful Live Music Ambient Glow & Top Spectrum Bar */}
      <MusicAmbientGlow />

      {/* Master Admin Mode Banner when Maintenance is Active */}
      {isMaintenanceActive && isAdminLoggedIn && (
        <div className="bg-rose-600 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between sticky top-0 z-50 shadow-md flex-wrap gap-2">
          <span>
            <strong>Maintenance Active:</strong> Regular users are seeing the maintenance screen.
          </span>
          <button
            onClick={openAdminPanel}
            className="px-3 py-1 rounded-lg bg-black/30 hover:bg-black/50 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Manage
          </button>
        </div>
      )}

      {/* Top Navbar (hidden during active mobile/fullscreen chat so header & composer stay 100% clear) */}
      {!activeChatImmersive && (
        <Navbar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          activeWorld={activeWorld}
          onSwitchWorld={handleSelectWorld}
          onOpenSearch={() => setIsSearchOpen(true)}
          onOpenNotifications={() => setIsNotificationsOpen(true)}
          unreadNotificationCount={unreadCount}
          onOpenAllServices={() => setIsAllServicesOpen(true)}
          onOpenBiometricSettings={() => setIsBiometricSettingsOpen(true)}
          isBiometricLockActive={
            biometricCapability ? shouldLockOnStartup(biometricCapability, biometricSettings) : false
          }
          onCheckUpdates={handleDockCheckUpdates}
          onInstallApk={handleDockInstallApk}
          hasUpdateBadge={hasUpdateBadge}
          tabBadges={tabBadges}
          onOpenFeedback={() => setIsFeedbackOpen(true)}
        />
      )}

      {/* Offline / Reconnection Sync Status */}
      {!isMessengerTab && <OfflineStatusBanner />}

      {/* Global Broadcast Announcement Banner from Super Admin */}
      {!activeChatImmersive && (() => {
        const ann = appConfig.announcement;
        const bannerKey = `${ann.title}|${ann.message}|${ann.tone}`;
        if (!ann.active || (!ann.title && !ann.message) || dismissedBannerKey === bannerKey) {
          return null;
        }
        const toneClasses =
          ann.tone === 'urgent'
            ? 'bg-rose-600/95 border-rose-400/40 text-white'
            : ann.tone === 'warning'
            ? 'bg-amber-500/95 border-amber-300/50 text-slate-950'
            : ann.tone === 'success'
            ? 'bg-emerald-600/95 border-emerald-400/40 text-white'
            : 'bg-sky-600/95 border-sky-400/40 text-white';

        return (
          <div className="max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 pt-3 relative z-20">
            <div
              className={`px-3.5 py-2.5 rounded-2xl border shadow-lg flex items-center justify-between gap-3 text-xs ${toneClasses}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Megaphone className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  {ann.title && <strong className="mr-1.5">{ann.title}:</strong>}
                  <span className="opacity-95">{ann.message}</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {ann.targetTab && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setActiveTab(ann.targetTab!);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-black/20 hover:bg-black/30 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <span>Open</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDismissedBannerKey(bannerKey)}
                  aria-label="Dismiss announcement"
                  className="p-1 rounded-lg hover:bg-black/15 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Main Content Container */}
      <main
        className={
          activeChatImmersive
            ? 'flex-1 min-h-0 w-full p-0 m-0 flex flex-col overflow-hidden relative z-20'
            : isMessengerTab
            ? `flex-1 min-h-0 max-w-6xl w-full mx-auto px-2 sm:px-5 lg:px-8 pt-2 sm:pt-3 ${
                isMobileKeyboardOpen
                  ? 'pb-2'
                  : 'pb-[calc(env(safe-area-inset-bottom)+5.1rem)] sm:pb-[calc(env(safe-area-inset-bottom)+5.2rem)]'
              } md:pb-4 flex flex-col overflow-hidden relative z-10`
            : 'flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-8 md:pb-10 relative z-10'
        }
      >
        {roomError && !activeChatImmersive && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-sm flex items-center justify-between">
            <span>{roomError}</span>
            <button
              onClick={() => switchRoom(null)}
              className="px-3 py-1 bg-rose-600 hover:bg-rose-500 text-xs font-semibold rounded-lg text-white cursor-pointer"
            >
              Switch Room
            </button>
          </div>
        )}

        {/* Flipkart-Style Dual-Section Switcher: Room Space vs Work & Mess v2 */}
        {!activeChatImmersive && (
          <WorkspaceSwitcher
            activeWorld={activeWorld}
            onSelectWorld={handleSelectWorld}
            showWorkWorld={showWorkWorld}
            compact={isMessengerTab}
          />
        )}

        {(() => {
          const swipeTabOrder = isWorkWorld
            ? [
                ...(room?.enableJobRegular !== false && flags.enableJobRegular !== false ? ['job'] : []),
                ...(room?.enableMess !== false && flags.enableMess !== false ? ['mess'] : []),
                ...(flags.enableMessenger !== false ? ['messenger'] : []),
                'settings',
              ]
            : [
                'dashboard',
                'khata',
                'settlements',
                ...(flags.enablePersonalDues !== false ? ['personal_dues'] : []),
                'autopilot',
                'personal_wallet',
                'files',
                'music',
                ...(flags.enableGrocery !== false ? ['grocery'] : []),
                ...(flags.enableNotices !== false ? ['notices'] : []),
                'members',
                ...(flags.enableReports !== false ? ['reports'] : []),
                'settings',
              ];

          const swipeTabLabels: Record<string, string> = {
            dashboard: 'Dashboard',
            messenger: 'Messenger',
            khata: 'Room Expenses',
            settlements: 'Settlements',
            personal_dues: '1-on-1 Dues',
            autopilot: 'Bills & Duties',
            personal_wallet: 'My Private Wallet',
            files: 'My Files',
            music: 'Liquid Glass Music',
            grocery: 'Groceries',
            notices: 'Notices',
            job: 'Job & Shifts',
            mess: 'Mess Meals',
            members: 'Members',
            reports: 'Reports',
            settings: 'Settings & Team',
          };

          const isBiometricActive = biometricCapability
            ? shouldLockOnStartup(biometricCapability, biometricSettings)
            : false;

          return (
            <PullToRefresh enabled={!isMessengerTab} onRefresh={handlePullRefresh}>
            <SwipeableViewFrame
              activeTab={activeTab}
              tabOrder={swipeTabOrder}
              tabLabels={swipeTabLabels}
              onSelectTab={setActiveTab}
              fullHeight={isMessengerTab}
            >
              <Suspense fallback={<ViewFallback />}>
                {activeTab === 'dashboard' && (
                  <DashboardView
                    setActiveTab={setActiveTab}
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg) => addToast('error', msg)}
                    onOpenBiometricSettings={() => setIsBiometricSettingsOpen(true)}
                    isBiometricLockActive={isBiometricActive}
                    onCheckUpdates={handleDockCheckUpdates}
                    onInstallApk={handleDockInstallApk}
                    hasUpdateBadge={hasUpdateBadge}
                    onOpenPublicPage={(page) => setPublicPage(page)}
                    onOpenTour={() => setIsTourOpen(true)}
                  />
                )}

                {activeTab === 'messenger' && (
                  <MessengerView
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg) => addToast('error', msg)}
                    onNavigateToTab={setActiveTab}
                    onOpenSkyCall={(mode) => openSkyVoiceCall(mode || 'friend')}
                    onOpenMemoryVault={() => setIsMemoryVaultOpen(true)}
                    onImmersiveChange={setIsChatImmersive}
                    skyMemorySummary={skyMemorySummary}
                    personalWalletSummary={personalWalletSummary}
                  />
                )}

                {activeTab === 'music' && (
                  <MusicStudioView
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg) => addToast('error', msg)}
                  />
                )}

                {activeTab === 'autopilot' && (
                  <RoomAutopilotView
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg) => addToast('error', msg)}
                    quickActionNonce={
                      quickActionSignal?.tab === 'autopilot' ? quickActionSignal.nonce : undefined
                    }
                  />
                )}

                {activeTab === 'personal_wallet' && (
                  <PersonalWalletView
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg) => addToast('error', msg)}
                  />
                )}

                {activeTab === 'files' && (
                  <MyFilesView
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg) => addToast('error', msg)}
                  />
                )}

                {activeTab === 'khata' && (
                  <ExpenseView
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg) => addToast('error', msg)}
                    onNotifyUndo={addUndoToast}
                    quickActionNonce={
                      quickActionSignal?.tab === 'khata' ? quickActionSignal.nonce : undefined
                    }
                  />
                )}

                {activeTab === 'settlements' && (
                  <SettlementView
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg) => addToast('error', msg)}
                    onNotifyUndo={addUndoToast}
                    onOpenFeedback={() => setIsFeedbackOpen(true)}
                    quickActionNonce={
                      quickActionSignal?.tab === 'settlements' ? quickActionSignal.nonce : undefined
                    }
                  />
                )}

                {activeTab === 'personal_dues' && (
                  <PersonalDueView
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg) => addToast('error', msg)}
                    onNotifyUndo={addUndoToast}
                    quickActionNonce={
                      quickActionSignal?.tab === 'personal_dues' ? quickActionSignal.nonce : undefined
                    }
                  />
                )}

                {activeTab === 'grocery' && (
                  <GroceryView
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg) => addToast('error', msg)}
                    onNotifyUndo={addUndoToast}
                    quickActionNonce={
                      quickActionSignal?.tab === 'grocery' ? quickActionSignal.nonce : undefined
                    }
                  />
                )}

                {activeTab === 'notices' && (
                  <NoticeBoardView
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg: string) => addToast('error', msg)}
                    onNotifyUndo={addUndoToast}
                    onNavigateToTab={setActiveTab}
                    quickActionNonce={
                      quickActionSignal?.tab === 'notices' ? quickActionSignal.nonce : undefined
                    }
                  />
                )}

                {activeTab === 'job' && (
                  <JobRegularView
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg) => addToast('error', msg)}
                    quickActionNonce={
                      quickActionSignal?.tab === 'job' ? quickActionSignal.nonce : undefined
                    }
                  />
                )}

                {activeTab === 'mess' && (
                  <MessView
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg) => addToast('error', msg)}
                    quickActionNonce={
                      quickActionSignal?.tab === 'mess' ? quickActionSignal.nonce : undefined
                    }
                  />
                )}

                {activeTab === 'members' && (
                  <MemberView
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg) => addToast('error', msg)}
                  />
                )}

                {activeTab === 'reports' && (
                  <ReportView
                    onNotifySuccess={(msg) => addToast('success', msg)}
                    onNotifyError={(msg) => addToast('error', msg)}
                  />
                )}

                {activeTab === 'settings' && (
                  <AboutAndSettingsSection
                    onNavigateToTab={setActiveTab}
                    onOpenBiometricSettings={() => setIsBiometricSettingsOpen(true)}
                    isBiometricLockActive={isBiometricActive}
                    onLockAppNow={() => setIsAppLocked(true)}
                    onCheckUpdates={handleDockCheckUpdates}
                    onInstallApk={handleDockInstallApk}
                    hasUpdateBadge={hasUpdateBadge}
                    onOpenPublicPage={(page) => setPublicPage(page)}
                    onOpenTour={() => setIsTourOpen(true)}
                    onOpenPermissions={() => {
                      setIsPermissionsFirstLaunch(false);
                      setIsPermissionsModalOpen(true);
                    }}
                    onOpenFeedback={() => setIsFeedbackOpen(true)}
                  />
                )}
              </Suspense>
            </SwipeableViewFrame>
            </PullToRefresh>
          );
        })()}
      </main>

      {/* App Footer */}
      {!isMessengerTab && (
        <footer
          className={`w-full mt-auto py-5 px-4 text-center text-xs border-t relative z-10 ${
            isDark ? 'border-white/[0.08] text-slate-400' : 'border-slate-900/[0.08] text-slate-600'
          }`}
        >
          <div className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2">
            <span>© {new Date().getFullYear()} {appConfig.appName}</span>
            <span className="hidden sm:inline opacity-60">·</span>
            <span>
              Developed by{' '}
              <strong className="font-semibold" style={{ color: 'var(--rk-accent)' }}>
                {appConfig.developerCredit}
              </strong>
            </span>
          </div>
          <div className="flex items-center justify-center gap-4 mt-2 text-xs">
            {(['about', 'privacy', 'terms', 'support'] as PublicPageId[]).map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => setPublicPage(page)}
                className="hover:underline capitalize cursor-pointer"
              >
                {page === 'privacy' ? 'Privacy Policy' : page}
              </button>
            ))}
          </div>
        </footer>
      )}

      {/* Mobile Dock Navigation (hidden when keyboard open or inside an active full-screen chat) */}
      {!isMobileKeyboardOpen && !activeChatImmersive && (
        <BottomNav
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          activeWorld={activeWorld}
          onSwitchWorld={handleSelectWorld}
          onOpenSearch={() => setIsSearchOpen(true)}
          onCheckUpdates={handleDockCheckUpdates}
          onInstallApk={handleDockInstallApk}
          hasUpdateBadge={hasUpdateBadge}
          isCheckingUpdate={isCheckingUpdate}
          isAllServicesOpen={isAllServicesOpen}
          onToggleAllServices={() => setIsAllServicesOpen((prev) => !prev)}
          isSearchOpen={isSearchOpen}
          tabBadges={tabBadges}
        />
      )}

      {/* All Services & Actions Glass Bottom Sheet */}
      <AllServicesSheet
        isOpen={isAllServicesOpen}
        onClose={() => setIsAllServicesOpen(false)}
        activeTab={activeTab}
        activeWorld={activeWorld}
        onSelectTab={setActiveTab}
        onQuickCreateForTab={(tab) => {
          setActiveTab(tab);
          setQuickActionSignal({ tab, nonce: Date.now() });
        }}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenSkyCall={(mode) => openSkyVoiceCall(mode || 'friend')}
        onCheckUpdates={handleDockCheckUpdates}
        onInstallApk={handleDockInstallApk}
        hasUpdateBadge={hasUpdateBadge}
        isCheckingUpdate={isCheckingUpdate}
        isSearchOpen={isSearchOpen}
      />

      {/* Persistent Root Floating Music Player Bar */}
      <FloatingMusicPlayer
        activeTab={activeTab}
        onOpenStudio={() => setActiveTab('music')}
        hideOnMessengerKeyboard={isMobileKeyboardOpen}
        shiftForImmersiveChat={activeChatImmersive}
      />

      {/* Sky Voice-to-Voice Live AI Call & Private Memory Vault */}
      {isSkyCallOpen && (
        <SkyLiveCallModal
          isOpen={isSkyCallOpen}
          onClose={() => setIsSkyCallOpen(false)}
          userName={userProfile?.name || currentUser.displayName || 'Friend'}
          memories={skyMemories}
          roomContextSummary={roomContextSummary}
          personalSummary={personalWalletSummary}
          initialMode={skyCallMode}
          onOpenMemoryVault={() => {
            setIsSkyCallOpen(false);
            setIsMemoryVaultOpen(true);
          }}
          onNotifySuccess={(msg) => addToast('success', msg)}
          onNotifyError={(err) => addToast('error', err)}
        />
      )}

      <SkyMemoryVaultModal
        isOpen={isMemoryVaultOpen}
        onClose={() => setIsMemoryVaultOpen(false)}
        memories={skyMemories}
        onNotifySuccess={(msg) => addToast('success', msg)}
        onNotifyError={(err) => addToast('error', err)}
      />

      {/* Lazy Modals & Notification / Tour Drawers */}
      <Suspense fallback={null}>
        <SpotlightSearchModal
          isOpen={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
          onNavigateToTab={(tab) => {
            setActiveTab(tab);
            setIsSearchOpen(false);
          }}
        />
        <HiddenAdminPanelModal />
        <PublicPagesModal
          isOpen={Boolean(publicPage)}
          initialPage={publicPage || 'about'}
          onClose={() => setPublicPage(null)}
        />
      </Suspense>

      <NotificationCenterDrawer
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        onNavigateToTab={setActiveTab}
        notifications={notifications}
        unreadCount={unreadCount}
        readSet={readSet}
        onMarkAsRead={markAsRead}
        onMarkAllAsRead={markAllAsRead}
      />

      <ReleaseTourModal
        isOpen={isTourOpen}
        onClose={() => setIsTourOpen(false)}
        onNavigateToTab={setActiveTab}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
      />

      <QuickAddFab
        activeTab={activeTab}
        activeWorld={activeWorld}
        hidden={
          isMessengerTab ||
          isMobileKeyboardOpen ||
          isAllServicesOpen ||
          isSearchOpen ||
          isNotificationsOpen ||
          isTourOpen ||
          isSkyCallOpen ||
          isMemoryVaultOpen ||
          Boolean(publicPage)
        }
        canCreateExpense={room?.status !== 'closed'}
        enableGrocery={flags.enableGrocery !== false}
        enablePersonalDues={flags.enablePersonalDues !== false}
        enableNotices={flags.enableNotices !== false}
        enableJob={room?.enableJobRegular !== false && flags.enableJobRegular !== false}
        enableMess={room?.enableMess !== false && flags.enableMess !== false}
        onQuickAction={(tab) => {
          setActiveTab(tab);
          setQuickActionSignal({ tab, nonce: Date.now() });
        }}
      />

      {!isMessengerTab && <BackToTopButton />}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <FeedbackModal
        isOpen={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
        activeTab={activeTab}
        onSuccess={(msg) => addToast('success', msg)}
        onError={(msg) => addToast('error', msg)}
      />
      <AppUpdateModal
        isOpen={isUpdateModalOpen && !isPermissionsModalOpen}
        onClose={dismissUpdateModal}
        onNavigateToTab={(tab) => setActiveTab(tab)}
        currentVersion={currentVersion}
        currentBuildId={currentBuildId}
        hasServerOrSwUpdate={hasServerOrSwUpdate}
        isCheckingUpdate={isCheckingUpdate}
        isApplyingUpdate={isApplyingUpdate}
        lastCheckedAt={lastCheckedAt}
        serverManifest={serverManifest}
        remoteRelease={remoteRelease}
        apkDownloadUrl={apkDownloadUrl}
        onCheckAgain={() => checkForUpdates(true)}
        onApplyUpdate={applyFullAppUpdate}
        onDownloadApk={handleDockInstallApk}
      />
      <InstallApkModal
        isOpen={isInstallModalOpen}
        onClose={() => setIsInstallModalOpen(false)}
        isInstalled={isInstalled}
        isNativeAndroid={isNativeAndroid}
        isIOS={isIOS}
        isAndroidBrowser={isAndroidBrowser}
        canOneClickNativeInstall={canOneClickNativeInstall}
        apkDownloadUrl={apkDownloadUrl}
        apkSizeLabel={apkSizeLabel}
        currentVersion={currentVersion}
        onOneClickInstall={handleDockInstallApk}
        onCheckUpdates={() => {
          setIsInstallModalOpen(false);
          setIsUpdateModalOpen(true);
          checkForUpdates(true);
        }}
      />
      <BiometricSettingsModal
        isOpen={isBiometricSettingsOpen}
        onClose={() => setIsBiometricSettingsOpen(false)}
        userName={userProfile?.name || currentUser.displayName || 'Member'}
        userEmail={currentUser.email || undefined}
        onLockNow={() => setIsAppLocked(true)}
        onSettingsUpdated={(next) => setBiometricSettings(next)}
      />
      <PermissionsOnboardingModal
        isOpen={isPermissionsModalOpen}
        isFirstLaunch={isPermissionsFirstLaunch}
        onClose={() => setIsPermissionsModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  const [isAuthRelay] = useState(() => isNativeGoogleAuthRelayRequest());
  const [motionMode, setMotionModeState] = useState(() => getMotionMode());

  useEffect(() => {
    return subscribeMotionMode((next) => setMotionModeState(next));
  }, []);

  if (isAuthRelay) {
    return <NativeGoogleAuthRelay />;
  }

  return (
    <MotionConfig reducedMotion={motionMode === 'reduced' ? 'always' : 'user'}>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <RoomProvider>
              <MusicProvider>
                <AdminProvider>
                  <SubscriptionProvider>
                    <MainApp />
                  </SubscriptionProvider>
                </AdminProvider>
              </MusicProvider>
            </RoomProvider>
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
