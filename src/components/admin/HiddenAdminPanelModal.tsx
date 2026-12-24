import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { triggerHaptic } from '../../lib/haptics';
import { copyToClipboard } from '../../lib/clipboard';
import {
  APP_LOGO_PRESETS,
  AppAccentTheme,
  AppLogoPresetId,
  compressAppLogoFile,
  resolveLogoUrl,
} from '../../lib/appBranding';
import {
  adminService,
  AdminRoomSummary,
  AdminUserSummary,
  AppFeatureFlags,
  GlobalAnnouncementConfig,
} from '../../services/adminService';
import { appUpdateService } from '../../services/appUpdateService';
import {
  feedbackService,
  FeedbackCategory,
  UserFeedbackItem,
} from '../../services/feedbackService';
import { normalizeBaseOrigin } from '../../services/apiBase';
import { APP_BUILD_ID, APP_VERSION } from '../../lib/appVersion';
import {
  ShieldAlert,
  ShieldCheck,
  Lock,
  User,
  Key,
  X,
  Power,
  AlertTriangle,
  Clock,
  RefreshCw,
  Trash2,
  CheckCircle2,
  Sliders,
  Activity,
  LogOut,
  Rocket,
  Download,
  LayoutDashboard,
  Palette,
  Image as ImageIcon,
  Upload,
  RotateCcw,
  Megaphone,
  ToggleRight,
  Users,
  Home,
  Search,
  Copy,
  Check,
  Sparkles,
  Wrench,
  MessageSquareHeart,
} from 'lucide-react';

type AdminTab =
  | 'dashboard'
  | 'branding'
  | 'controls'
  | 'explorer'
  | 'feedback'
  | 'maintenance'
  | 'release'
  | 'security'
  | 'system';

const ACCENT_OPTIONS: Array<{ id: AppAccentTheme; label: string; dot: string }> = [
  { id: 'emerald', label: 'Emerald Pine', dot: 'bg-emerald-500' },
  { id: 'sapphire', label: 'Sapphire Sky', dot: 'bg-sky-500' },
  { id: 'indigo', label: 'Royal Indigo', dot: 'bg-indigo-500' },
  { id: 'amber', label: 'Warm Amber', dot: 'bg-amber-500' },
  { id: 'rose', label: 'Crimson Rose', dot: 'bg-rose-500' },
];

const FEATURE_LIST: Array<{
  key: keyof AppFeatureFlags;
  label: string;
  desc: string;
}> = [
  { key: 'enableStories', label: 'Top Stories Tray', desc: 'Dashboard & Messenger 24h stories' },
  { key: 'enableMessenger', label: 'Room Messenger', desc: 'Group & DM voice, HD photos & polls' },
  { key: 'enableJobRegular', label: 'Job Regular', desc: 'Shift duty, OT hours & salary sheet' },
  { key: 'enableMess', label: 'Mess Meals', desc: 'Daily meal attendance & bill split' },
  { key: 'enableGrocery', label: 'Groceries / Ration', desc: 'Shared ration checklist & auto-khata' },
  { key: 'enableNotices', label: 'Notice Board', desc: 'WiFi, landlord details & room rules' },
  { key: 'enablePersonalDues', label: '1-on-1 Dues', desc: 'Private roommate udhar-baki ledger' },
  { key: 'enableReports', label: 'Reports & Export', desc: 'Analytics charts & PDF ledger export' },
];

export const HiddenAdminPanelModal: React.FC = () => {
  const {
    isPanelOpen,
    closeAdminPanel,
    isAdminLoggedIn,
    loginAdmin,
    logoutAdmin,
    isMaintenanceActive,
    maintenanceConfig,
    setMaintenance,
    appConfig,
    resolvedLogoUrl,
    updateAppConfig,
    resetAppConfig,
    securityLogs,
    clearSecurityLogs,
    refreshLogs,
  } = useAdmin();

  const { currentUser } = useAuth();
  const { room, roomId } = useRoom();

  // Login form state
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Active Admin Tab (lands on Master Control Dashboard)
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');

  // Maintenance form state
  const [mActive, setMActive] = useState(maintenanceConfig.maintenanceActive);
  const [mTitle, setMTitle] = useState(maintenanceConfig.maintenanceTitle);
  const [mMessage, setMMessage] = useState(maintenanceConfig.maintenanceMessage);
  const [mTime, setMTime] = useState(maintenanceConfig.estimatedTime);
  const [mSavedNotice, setMSavedNotice] = useState(false);

  // Branding & Logo Studio state
  const [bAppName, setBAppName] = useState(appConfig.appName);
  const [bTagline, setBTagline] = useState(appConfig.appTagline);
  const [bDevCredit, setBDevCredit] = useState(appConfig.developerCredit);
  const [bLogoPreset, setBLogoPreset] = useState<AppLogoPresetId>(appConfig.logoPreset);
  const [bLogoUrl, setBLogoUrl] = useState(appConfig.logoUrl);
  const [bAccentTheme, setBAccentTheme] = useState<AppAccentTheme>(appConfig.accentTheme);
  const [bUploadError, setBUploadError] = useState('');
  const [bSavedNotice, setBSavedNotice] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  // Global Controls & Announcement state
  const [cFlags, setCFlags] = useState<AppFeatureFlags>(appConfig.featureFlags);
  const [cAnnouncement, setCAnnouncement] = useState<GlobalAnnouncementConfig>(appConfig.announcement);
  const [cSavedNotice, setCSavedNotice] = useState(false);

  // Explorer state (All Rooms & Registered Users)
  const [explorerMode, setExplorerMode] = useState<'rooms' | 'users'>('rooms');
  const [explorerSearch, setExplorerSearch] = useState('');
  const [allRooms, setAllRooms] = useState<AdminRoomSummary[]>([]);
  const [allUsers, setAllUsers] = useState<AdminUserSummary[]>([]);
  const [explorerLoading, setExplorerLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // User Feedback inbox state
  const [feedbackItems, setFeedbackItems] = useState<UserFeedbackItem[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackFilter, setFeedbackFilter] = useState<'all' | FeedbackCategory>('all');

  useEffect(() => {
    if (!isAdminLoggedIn || activeTab !== 'feedback') return;
    let active = true;
    setFeedbackLoading(true);
    feedbackService
      .listFeedback(80)
      .then((items) => {
        if (active) setFeedbackItems(items);
      })
      .catch((err) => console.error('Load feedback error:', err))
      .finally(() => {
        if (active) setFeedbackLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAdminLoggedIn, activeTab]);

  // Release & APK form state
  const [rVersion, setRVersion] = useState(APP_VERSION);
  const [rBuildId, setRBuildId] = useState(APP_BUILD_ID);
  const [rTitle, setRTitle] = useState('');
  const [rNotes, setRNotes] = useState('');
  const [rFeaturesText, setRFeaturesText] = useState('');
  const [rApkUrl, setRApkUrl] = useState('');
  const [rApkSize, setRApkSize] = useState('');
  const [rPublicServerUrl, setRPublicServerUrl] = useState(appConfig.publicServerUrl || '');
  const [rServerUrlError, setRServerUrlError] = useState('');
  const [rForcePrompt, setRForcePrompt] = useState(true);
  const [rSavedNotice, setRSavedNotice] = useState(false);

  // Quick status banner for dashboard toggles
  const [quickToast, setQuickToast] = useState<string | null>(null);
  const [isResettingCache, setIsResettingCache] = useState(false);

  const showQuickNotice = (msg: string) => {
    setQuickToast(msg);
    setTimeout(() => setQuickToast(null), 2400);
  };

  useEffect(() => {
    setMActive(maintenanceConfig.maintenanceActive);
    setMTitle(maintenanceConfig.maintenanceTitle);
    setMMessage(maintenanceConfig.maintenanceMessage);
    setMTime(maintenanceConfig.estimatedTime);
  }, [maintenanceConfig]);

  useEffect(() => {
    setBAppName(appConfig.appName);
    setBTagline(appConfig.appTagline);
    setBDevCredit(appConfig.developerCredit);
    setBLogoPreset(appConfig.logoPreset);
    setBLogoUrl(appConfig.logoUrl);
    setBAccentTheme(appConfig.accentTheme);
    setCFlags(appConfig.featureFlags);
    setCAnnouncement(appConfig.announcement);
    setRPublicServerUrl(appConfig.publicServerUrl || '');
  }, [appConfig]);

  const loadExplorerData = async () => {
    setExplorerLoading(true);
    try {
      const [roomsRes, usersRes] = await Promise.all([
        adminService.getAllRoomsSummary(),
        adminService.getAllUsersSummary(),
      ]);
      setAllRooms(roomsRes);
      setAllUsers(usersRes);
    } finally {
      setExplorerLoading(false);
    }
  };

  useEffect(() => {
    if (!isPanelOpen || !isAdminLoggedIn) return;

    loadExplorerData();
    appUpdateService.getReleaseConfig().then((cfg) => {
      setRVersion(cfg.version || APP_VERSION);
      setRBuildId(cfg.buildId || APP_BUILD_ID);
      setRTitle(cfg.title || '');
      setRNotes(cfg.notes || '');
      setRFeaturesText((cfg.features || []).join('\n'));
      setRApkUrl(cfg.apkUrl || '');
      setRApkSize(cfg.apkSizeLabel || '');
      setRForcePrompt(Boolean(cfg.forcePrompt));
    });
  }, [isPanelOpen, isAdminLoggedIn]);

  const previewLogoUrl = useMemo(
    () => resolveLogoUrl(bLogoUrl, bLogoPreset),
    [bLogoUrl, bLogoPreset]
  );

  const filteredRooms = useMemo(() => {
    const q = explorerSearch.trim().toLowerCase();
    if (!q) return allRooms;
    return allRooms.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.roomId.toLowerCase().includes(q)
    );
  }, [allRooms, explorerSearch]);

  const filteredUsers = useMemo(() => {
    const q = explorerSearch.trim().toLowerCase();
    if (!q) return allUsers;
    return allUsers.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.currentRoomId || '').toLowerCase().includes(q)
    );
  }, [allUsers, explorerSearch]);

  if (!isPanelOpen) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setLoginError('');

    try {
      const res = await loginAdmin(usernameInput, passwordInput);
      if (!res.success) {
        setLoginError(res.error || 'Authentication failed');
      } else {
        setUsernameInput('');
        setPasswordInput('');
        setActiveTab('dashboard');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFirebaseAdminSignIn = async () => {
    if (!currentUser) return;
    setIsSubmitting(true);
    setLoginError('');
    try {
      const token = await currentUser.getIdToken();
      const res = await loginAdmin('', '', token);
      if (!res.success) {
        setLoginError(res.error || 'Verified Firebase Admin check failed');
      } else {
        setActiveTab('dashboard');
      }
    } catch {
      setLoginError('Could not retrieve Firebase verification token.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBUploadError('');

    try {
      const compressed = await compressAppLogoFile(file);
      setBLogoPreset('custom');
      setBLogoUrl(compressed);
      triggerHaptic('success');
    } catch (err: any) {
      setBUploadError(err?.message || 'Could not process selected image.');
      triggerHaptic('error');
    }
  };

  const handleSaveBranding = async () => {
    setIsSubmitting(true);
    setBUploadError('');
    try {
      await updateAppConfig({
        appName: bAppName.trim() || 'Room Khata',
        appTagline: bTagline.trim() || 'Shared Living Ledger & Duty Tracker',
        developerCredit: bDevCredit.trim() || 'Ujjawal',
        logoPreset: bLogoPreset,
        logoUrl: bLogoPreset === 'custom' ? bLogoUrl.trim() : '',
        accentTheme: bAccentTheme,
      });
      setBSavedNotice(true);
      setTimeout(() => setBSavedNotice(false), 2600);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetBranding = async () => {
    setIsSubmitting(true);
    try {
      await resetAppConfig();
      showQuickNotice('All branding & controls reset to defaults.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveControls = async () => {
    setIsSubmitting(true);
    try {
      await updateAppConfig({
        featureFlags: cFlags,
        announcement: cAnnouncement,
      });
      setCSavedNotice(true);
      setTimeout(() => setCSavedNotice(false), 2600);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickToggleFlag = async (key: keyof AppFeatureFlags) => {
    const nextVal = !cFlags[key];
    const nextFlags = { ...cFlags, [key]: nextVal };
    setCFlags(nextFlags);
    await updateAppConfig({ featureFlags: nextFlags });
    showQuickNotice(
      `${FEATURE_LIST.find((f) => f.key === key)?.label || key} turned ${nextVal ? 'ON' : 'OFF'}`
    );
  };

  const handleQuickToggleMaintenance = async () => {
    const next = !isMaintenanceActive;
    await setMaintenance(next);
    showQuickNotice(`Maintenance Mode ${next ? 'ACTIVATED' : 'TURNED OFF'}`);
  };

  const handleQuickToggleAnnouncement = async () => {
    const nextActive = !cAnnouncement.active;
    const nextAnnouncement: GlobalAnnouncementConfig = {
      ...cAnnouncement,
      active: nextActive,
      title: cAnnouncement.title || 'App Notice',
      message: cAnnouncement.message || 'Important update from Room Khata Admin.',
    };
    setCAnnouncement(nextAnnouncement);
    await updateAppConfig({ announcement: nextAnnouncement });
    showQuickNotice(`Broadcast Banner ${nextActive ? 'LIVE' : 'HIDDEN'}`);
  };

  const handleSaveMaintenance = async () => {
    setIsSubmitting(true);
    try {
      await setMaintenance(mActive, mTitle, mMessage, mTime);
      setMSavedNotice(true);
      setTimeout(() => setMSavedNotice(false), 2500);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveRelease = async () => {
    setRServerUrlError('');
    const trimmedServer = rPublicServerUrl.trim();
    const normalizedServer = trimmedServer ? normalizeBaseOrigin(trimmedServer) : '';
    if (trimmedServer && !normalizedServer) {
      setRServerUrlError('Please enter a valid https:// server URL (e.g. https://your-app.run.app).');
      return;
    }
    setIsSubmitting(true);
    try {
      const features = rFeaturesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      await appUpdateService.saveReleaseConfig({
        version: rVersion.trim() || APP_VERSION,
        buildId: rBuildId.trim() || `${APP_BUILD_ID}.${Date.now()}`,
        title: rTitle.trim() || `${bAppName || 'Room Khata'} v${rVersion.trim()}`,
        notes: rNotes.trim(),
        features,
        apkUrl: rApkUrl.trim(),
        apkSizeLabel: rApkSize.trim(),
        forcePrompt: rForcePrompt,
      });
      await updateAppConfig({ publicServerUrl: normalizedServer });
      setRPublicServerUrl(normalizedServer);
      triggerHaptic('success');
      setRSavedNotice(true);
      setTimeout(() => setRSavedNotice(false), 2500);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleHardCacheReset = async () => {
    setIsResettingCache(true);
    triggerHaptic('medium');
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(names.map((n) => caches.delete(n)));
      }
    } catch {
      // continue reload even if cache api unavailable
    } finally {
      window.location.reload();
    }
  };

  const failedAttempts = securityLogs.filter((l) => l.status === 'FAILED');

  const tabs: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'branding', label: 'Logo & Brand', icon: Palette },
    { id: 'controls', label: 'App Controls', icon: ToggleRight },
    { id: 'explorer', label: 'Rooms & Users', icon: Users },
    {
      id: 'feedback',
      label: 'Feedback',
      icon: MessageSquareHeart,
      badge: feedbackItems.filter((f) => f.status === 'new').length,
    },
    { id: 'maintenance', label: 'Maintenance', icon: Power },
    { id: 'release', label: 'Release & APK', icon: Rocket },
    { id: 'security', label: 'Security', icon: ShieldAlert, badge: failedAttempts.length },
    { id: 'system', label: 'Health', icon: Activity },
  ];

  const modalMarkup = (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[210] flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in"
      onClick={closeAdminPanel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-950 border border-slate-800 rounded-3xl w-full max-w-3xl max-h-[92dvh] flex flex-col shadow-2xl relative overflow-hidden animate-scale-up"
      >
        {/* Top Accent Gradient Border */}
        <div className="h-1.5 w-full bg-gradient-to-r from-emerald-500 via-amber-400 to-indigo-500 shrink-0" />

        {/* Sticky Modal Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/75 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={resolvedLogoUrl}
              alt={appConfig.appName}
              className="w-10 h-10 rounded-xl object-cover ring-1 ring-white/20 shrink-0 bg-[#09241B]"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/rk-icon-192-v3.png';
              }}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-black text-white truncate">
                  {isAdminLoggedIn ? 'Super Admin Control Center' : 'Core Security Gateway'}
                </h2>
                {isAdminLoggedIn && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    Verified Admin
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {isAdminLoggedIn
                  ? `${appConfig.appName} · Live System & Branding Controller`
                  : 'Restricted administrative portal. Authorized access only.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isAdminLoggedIn && (
              <button
                type="button"
                onClick={logoutAdmin}
                title="Logout Admin"
                className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={closeAdminPanel}
              aria-label="Close Admin Panel"
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Bar (when signed in) */}
        {isAdminLoggedIn && (
          <div className="px-3 sm:px-5 py-2.5 bg-slate-900/50 border-b border-slate-800/80 shrink-0">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setActiveTab(tab.id);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
                        : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    {tab.badge && tab.badge > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500/30 text-rose-200">
                        {tab.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {quickToast && isAdminLoggedIn && (
            <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{quickToast}</span>
            </div>
          )}

          {!isAdminLoggedIn ? (
            /* VIEW 1: SECRET ADMIN LOGIN FORM */
            <div className="max-w-md mx-auto py-4 space-y-5">
              <div className="text-center space-y-2">
                <div className="inline-flex p-3 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/20 mb-1">
                  <ShieldAlert className="w-7 h-7" />
                </div>
                <h3 className="text-lg font-bold text-white">Administrative Verification</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Enter master security credentials to unlock full app branding, feature flags, rooms monitor, and release controls.
                </p>
              </div>

              {loginError && (
                <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5 animate-scale-up">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{loginError}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Admin Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      autoFocus
                      required
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      placeholder="Enter admin username"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Admin Password
                  </label>
                  <div className="relative">
                    <Key className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Enter security password"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700/80 text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                    />
                  </div>
                </div>

                <div className="pt-2 space-y-2.5">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-sm shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-98 disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <Lock className="w-4 h-4" />
                    )}
                    <span>Unlock Admin Portal</span>
                  </button>
                  {currentUser?.email?.toLowerCase() === 'ujjwalkumartripathi@gmail.com' && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleFirebaseAdminSignIn}
                      className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Verify via Signed-in Google Admin</span>
                    </button>
                  )}
                </div>
              </form>

              <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 text-[11px] text-slate-400 flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  <strong>Security Policy:</strong> Unsuccessful authentication attempts are permanently audited and tracked.
                </span>
              </div>
            </div>
          ) : (
            <>
              {/* TAB 1: MASTER CONTROL DASHBOARD */}
              {activeTab === 'dashboard' && (
                <div className="space-y-5">
                  {/* Live Platform Telemetry */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                        Total Users
                      </span>
                      <span className="text-xl font-black text-white mt-0.5 block">
                        {explorerLoading ? '…' : allUsers.length}
                      </span>
                      <span className="text-[10px] text-emerald-400 font-medium">Registered accounts</span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                        Total Rooms
                      </span>
                      <span className="text-xl font-black text-white mt-0.5 block">
                        {explorerLoading ? '…' : allRooms.length}
                      </span>
                      <span className="text-[10px] text-sky-400 font-medium">
                        {allRooms.filter((r) => r.status === 'active').length} active rooms
                      </span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                        Live Version
                      </span>
                      <span className="text-xl font-black text-emerald-400 mt-0.5 block font-mono">
                        v{APP_VERSION}
                      </span>
                      <span className="text-[10px] text-slate-400 truncate block font-mono">
                        {APP_BUILD_ID}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                        Failed Logins
                      </span>
                      <span
                        className={`text-xl font-black mt-0.5 block ${
                          failedAttempts.length > 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {failedAttempts.length}
                      </span>
                      <span className="text-[10px] text-slate-400">Security audit alerts</span>
                    </div>
                  </div>

                  {/* Active Brand & Logo Card */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-[#0F2C21] via-slate-900 to-slate-900 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <img
                        src={resolvedLogoUrl}
                        alt={appConfig.appName}
                        className="w-14 h-14 rounded-2xl object-cover ring-2 ring-emerald-400/35 shadow-xl shrink-0 bg-[#09241B]"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300">
                            Active Brand
                          </span>
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                              isMaintenanceActive
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-sky-500/20 text-sky-300'
                            }`}
                          >
                            {isMaintenanceActive ? 'Maintenance ON' : 'App Live'}
                          </span>
                        </div>
                        <h3 className="text-base font-extrabold text-white truncate mt-1">
                          {appConfig.appName}
                        </h3>
                        <p className="text-xs text-slate-300 truncate">{appConfig.appTagline}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveTab('branding')}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-lg"
                    >
                      <Palette className="w-3.5 h-3.5" />
                      <span>Change Logo &amp; Brand</span>
                    </button>
                  </div>

                  {/* 1-Click Master App Control Switches */}
                  <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                        <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Master Instant Controls</span>
                      </h4>
                      <span className="text-[10px] text-slate-400">Synced live to all devices</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {/* Maintenance Switch */}
                      <button
                        type="button"
                        onClick={handleQuickToggleMaintenance}
                        className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                          isMaintenanceActive
                            ? 'bg-rose-950/35 border-rose-500/40 text-rose-200'
                            : 'bg-slate-950/70 border-slate-800 text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-bold block">Maintenance Lock</span>
                          <span className="text-[10px] text-slate-400 block truncate">
                            {isMaintenanceActive ? 'Users see maintenance lock' : 'Everyone has access'}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-1 rounded-lg text-[10px] font-black shrink-0 ${
                            isMaintenanceActive
                              ? 'bg-rose-500 text-white'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {isMaintenanceActive ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      {/* Broadcast Banner Switch */}
                      <button
                        type="button"
                        onClick={handleQuickToggleAnnouncement}
                        className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                          cAnnouncement.active
                            ? 'bg-amber-950/35 border-amber-500/40 text-amber-200'
                            : 'bg-slate-950/70 border-slate-800 text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-bold block">Global Banner Notice</span>
                          <span className="text-[10px] text-slate-400 block truncate">
                            {cAnnouncement.active ? cAnnouncement.title || 'Active banner' : 'No banner shown'}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-1 rounded-lg text-[10px] font-black shrink-0 ${
                            cAnnouncement.active
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {cAnnouncement.active ? 'LIVE' : 'OFF'}
                        </span>
                      </button>

                      {/* Core Module Switches */}
                      {FEATURE_LIST.slice(0, 6).map((feat) => {
                        const enabled = cFlags[feat.key];
                        return (
                          <button
                            key={feat.key}
                            type="button"
                            onClick={() => handleQuickToggleFlag(feat.key)}
                            className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                              enabled
                                ? 'bg-slate-950/70 border-emerald-500/25 text-slate-100 hover:border-emerald-500/45'
                                : 'bg-slate-950/40 border-slate-800 text-slate-400'
                            }`}
                          >
                            <div className="min-w-0">
                              <span className="text-xs font-bold block truncate">{feat.label}</span>
                              <span className="text-[10px] text-slate-400 block truncate">
                                {feat.desc}
                              </span>
                            </div>
                            <span
                              className={`px-2 py-1 rounded-lg text-[10px] font-black shrink-0 ${
                                enabled
                                  ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-slate-800 text-slate-500'
                              }`}
                            >
                              {enabled ? 'ON' : 'OFF'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quick Navigation Actions */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('branding')}
                      className="p-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5 text-amber-400" />
                      <span>Logo &amp; Brand</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('controls')}
                      className="p-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ToggleRight className="w-3.5 h-3.5 text-emerald-400" />
                      <span>App Controls</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('explorer')}
                      className="p-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5 text-sky-400" />
                      <span>All Rooms</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('release')}
                      className="p-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Rocket className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Push Update</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: APP LOGO & BRANDING CONTROL STUDIO */}
              {activeTab === 'branding' && (
                <div className="space-y-4">
                  {/* Live Multi-Surface Preview */}
                  <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Live App Icon &amp; Branding Preview</span>
                      </h4>
                      <button
                        type="button"
                        onClick={handleResetBranding}
                        className="text-[11px] font-semibold text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset Default</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Phone Home Screen Tile Mock */}
                      <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex items-center gap-3.5">
                        <div className="flex flex-col items-center gap-1.5 shrink-0">
                          <img
                            src={previewLogoUrl}
                            alt="App Icon Preview"
                            className="w-16 h-16 rounded-[18px] object-cover ring-1 ring-white/25 shadow-xl bg-[#09241B]"
                          />
                          <span className="text-[10px] font-semibold text-slate-300 max-w-[68px] truncate">
                            {bAppName || 'Room Khata'}
                          </span>
                        </div>
                        <div className="min-w-0 space-y-1">
                          <p className="text-xs font-bold text-white">Home Screen &amp; Navbar Logo</p>
                          <p className="text-[11px] text-slate-400 leading-snug">
                            Updates Navbar, Splash Screen, Auth Gateway, Browser Tab Icon &amp; Install Sheet across all devices.
                          </p>
                        </div>
                      </div>

                      {/* Upload Custom Image Control */}
                      <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-2.5">
                        <input
                          ref={logoInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={handleLogoFileSelected}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => logoInputRef.current?.click()}
                          className="w-full py-2.5 px-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                        >
                          <Upload className="w-4 h-4" />
                          <span>Upload Custom Logo Image</span>
                        </button>
                        <input
                          type="url"
                          value={bLogoPreset === 'custom' ? bLogoUrl : ''}
                          onChange={(e) => {
                            setBLogoPreset('custom');
                            setBLogoUrl(e.target.value);
                          }}
                          placeholder="Or paste HTTPS logo image URL..."
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    {bUploadError && (
                      <p className="text-xs text-rose-400 font-medium">{bUploadError}</p>
                    )}

                    {/* Preset Icons Picker */}
                    <div>
                      <p className="text-[11px] font-semibold text-slate-400 mb-2">
                        Choose Built-In Studio App Icon Style
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {APP_LOGO_PRESETS.map((preset) => {
                          const selected = bLogoPreset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                triggerHaptic('selection');
                                setBLogoPreset(preset.id);
                                setBLogoUrl('');
                              }}
                              className={`p-2.5 rounded-2xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                                selected
                                  ? 'bg-emerald-600/20 border-emerald-400 text-white shadow-md'
                                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                              }`}
                            >
                              <img
                                src={preset.url}
                                alt={preset.name}
                                className="w-10 h-10 rounded-xl object-cover shrink-0 ring-1 ring-white/20"
                              />
                              <div className="min-w-0">
                                <span className="text-[11px] font-bold block truncate">
                                  {preset.name.split(' (')[0]}
                                </span>
                                <span className="text-[9.5px] text-slate-400 block truncate">
                                  {preset.subtitle}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Text Identity & Theme Accent */}
                  <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>App Name, Tagline &amp; Accent Theme</span>
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          Application Name
                        </label>
                        <input
                          type="text"
                          value={bAppName}
                          onChange={(e) => setBAppName(e.target.value)}
                          placeholder="Room Khata"
                          className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          Developer / Brand Credit
                        </label>
                        <input
                          type="text"
                          value={bDevCredit}
                          onChange={(e) => setBDevCredit(e.target.value)}
                          placeholder="Ujjawal"
                          className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Subtitle / Tagline (Splash &amp; Auth Screen)
                      </label>
                      <input
                        type="text"
                        value={bTagline}
                        onChange={(e) => setBTagline(e.target.value)}
                        placeholder="Shared Living Ledger & Duty Tracker"
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                        Global Banner &amp; Accent Style
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {ACCENT_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setBAccentTheme(opt.id)}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all ${
                              bAccentTheme === opt.id
                                ? 'bg-slate-800 border-white/40 text-white'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                            }`}
                          >
                            <span className={`w-2.5 h-2.5 rounded-full ${opt.dot}`} />
                            <span>{opt.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                      {bSavedNotice ? (
                        <span className="text-xs text-emerald-400 font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>App logo &amp; branding updated live!</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-500">
                          Synced to Firestore for all active sessions
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={handleSaveBranding}
                        disabled={isSubmitting}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Save &amp; Broadcast Branding</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: GLOBAL APP CONTROLS & ANNOUNCEMENT BROADCAST */}
              {activeTab === 'controls' && (
                <div className="space-y-4">
                  {/* Feature Flags Grid */}
                  <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <ToggleRight className="w-4 h-4 text-emerald-400" />
                      <span>Global Module Availability</span>
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Turn any module ON or OFF globally across Navbar, Mobile Dock &amp; Dashboard shortcuts.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {FEATURE_LIST.map((item) => {
                        const isOn = cFlags[item.key];
                        return (
                          <div
                            key={item.key}
                            onClick={() => setCFlags((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                            className={`p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                              isOn
                                ? 'bg-slate-950/90 border-emerald-500/30'
                                : 'bg-slate-950/40 border-slate-800 opacity-75'
                            }`}
                          >
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-white block">{item.label}</span>
                              <span className="text-[10.5px] text-slate-400 block truncate">{item.desc}</span>
                            </div>
                            <button
                              type="button"
                              aria-label={`Toggle ${item.label}`}
                              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                                isOn ? 'bg-emerald-500' : 'bg-slate-700'
                              }`}
                            >
                              <div
                                className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                                  isOn ? 'translate-x-5' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Global Announcement Builder */}
                  <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                        <Megaphone className="w-4 h-4 text-amber-400" />
                        <span>Global Broadcast Banner</span>
                      </h4>
                      <label className="flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cAnnouncement.active}
                          onChange={(e) =>
                            setCAnnouncement((prev) => ({ ...prev, active: e.target.checked }))
                          }
                          className="rounded border-slate-600 text-emerald-500"
                        />
                        <span>Show Live Banner</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          Banner Headline
                        </label>
                        <input
                          type="text"
                          value={cAnnouncement.title}
                          onChange={(e) =>
                            setCAnnouncement((prev) => ({ ...prev, title: e.target.value }))
                          }
                          placeholder="e.g. Monthly Rent Due Tonight!"
                          className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          Banner Style &amp; Deep-Link Tab
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={cAnnouncement.tone}
                            onChange={(e) =>
                              setCAnnouncement((prev) => ({
                                ...prev,
                                tone: e.target.value as GlobalAnnouncementConfig['tone'],
                              }))
                            }
                            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none"
                          >
                            <option value="info">Info (Blue)</option>
                            <option value="success">Success (Green)</option>
                            <option value="warning">Warning (Amber)</option>
                            <option value="urgent">Urgent (Red)</option>
                          </select>
                          <select
                            value={cAnnouncement.targetTab || ''}
                            onChange={(e) =>
                              setCAnnouncement((prev) => ({ ...prev, targetTab: e.target.value }))
                            }
                            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none"
                          >
                            <option value="">No Button</option>
                            <option value="dashboard">Dashboard</option>
                            <option value="messenger">Messenger</option>
                            <option value="khata">Room Khata</option>
                            <option value="settlements">Settlements</option>
                            <option value="notices">Notices</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Announcement Message
                      </label>
                      <textarea
                        rows={2}
                        value={cAnnouncement.message}
                        onChange={(e) =>
                          setCAnnouncement((prev) => ({ ...prev, message: e.target.value }))
                        }
                        placeholder="Write a global message for all users..."
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                      {cSavedNotice ? (
                        <span className="text-xs text-emerald-400 font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Controls &amp; broadcast saved!</span>
                        </span>
                      ) : (
                        <span />
                      )}

                      <button
                        type="button"
                        onClick={handleSaveControls}
                        disabled={isSubmitting}
                        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-lg flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Save Global Controls</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: LIVE ROOMS & USERS EXPLORER */}
              {activeTab === 'explorer' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setExplorerMode('rooms')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                          explorerMode === 'rooms'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Home className="w-3.5 h-3.5" />
                        <span>Rooms ({allRooms.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setExplorerMode('users')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                          explorerMode === 'users'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Users ({allUsers.length})</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={loadExplorerData}
                      disabled={explorerLoading}
                      className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${explorerLoading ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>

                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={explorerSearch}
                      onChange={(e) => setExplorerSearch(e.target.value)}
                      placeholder={
                        explorerMode === 'rooms'
                          ? 'Search rooms by name or Room ID...'
                          : 'Search users by name, email, or Room ID...'
                      }
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white placeholder-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {explorerMode === 'rooms' ? (
                      filteredRooms.length === 0 ? (
                        <div className="text-center py-8 text-xs text-slate-500">
                          {explorerLoading
                            ? 'Loading rooms from Firestore...'
                            : 'No matching rooms found (sign in with an account to query rooms).'}
                        </div>
                      ) : (
                        filteredRooms.map((r) => (
                          <div
                            key={r.id}
                            className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-white truncate">
                                  {r.name}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase ${
                                    r.status === 'active'
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : 'bg-slate-800 text-slate-400'
                                  }`}
                                >
                                  {r.status}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                                ID: {r.roomId} · {r.memberCount}/{r.maxMembers} members
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                await copyToClipboard(r.roomId);
                                setCopiedId(r.id);
                                setTimeout(() => setCopiedId(null), 1500);
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              {copiedId === r.id ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{copiedId === r.id ? 'Copied' : 'Copy ID'}</span>
                            </button>
                          </div>
                        ))
                      )
                    ) : filteredUsers.length === 0 ? (
                      <div className="text-center py-8 text-xs text-slate-500">
                        {explorerLoading
                          ? 'Loading users from Firestore...'
                          : 'No matching users found.'}
                      </div>
                    ) : (
                      filteredUsers.map((u) => (
                        <div
                          key={u.uid}
                          className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-emerald-600/25 border border-emerald-500/30 text-emerald-300 text-xs font-black flex items-center justify-center shrink-0">
                              {u.name.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-white block truncate">
                                {u.name}
                              </span>
                              <span className="text-[11px] text-slate-400 block truncate">
                                {u.email || 'No email'}
                              </span>
                            </div>
                          </div>
                          <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[10px] font-mono text-sky-300 shrink-0">
                            {u.currentRoomId || 'No Room'}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 5: MAINTENANCE MODE CONTROLLER */}
              {activeTab === 'maintenance' && (
                <div className="space-y-4">
                  <div
                    className={`p-5 rounded-2xl border transition-all ${
                      mActive
                        ? 'bg-gradient-to-br from-rose-950/40 via-red-900/20 to-slate-900 border-rose-500/40 shadow-xl'
                        : 'bg-gradient-to-br from-emerald-950/30 via-slate-900 to-slate-900 border-emerald-500/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-3 h-3 rounded-full ${
                              mActive ? 'bg-rose-500 animate-ping' : 'bg-emerald-500'
                            }`}
                          />
                          <h4 className="text-base font-extrabold text-white">
                            {mActive
                              ? 'Maintenance Mode: ACTIVE (ON)'
                              : 'Maintenance Mode: INACTIVE (OFF)'}
                          </h4>
                        </div>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                          {mActive
                            ? 'The application is locked. Regular users only see the maintenance notice.'
                            : 'The application is live. All members can use the workspace normally.'}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('medium');
                          setMActive(!mActive);
                        }}
                        className={`w-14 h-8 rounded-full p-1 transition-colors duration-200 ease-in-out cursor-pointer relative shrink-0 ${
                          mActive ? 'bg-rose-600' : 'bg-slate-700'
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-full bg-white shadow-md transform transition-transform duration-200 ease-in-out ${
                            mActive ? 'translate-x-6' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3.5">
                    <h5 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-amber-400" />
                      <span>Custom Maintenance Message</span>
                    </h5>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Maintenance Headline / Title
                      </label>
                      <input
                        type="text"
                        value={mTitle}
                        onChange={(e) => setMTitle(e.target.value)}
                        placeholder="e.g. App is Under Maintenance / मेंटेनेंस कार्य चल रहा है"
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Detailed Explanation for Roommates
                      </label>
                      <textarea
                        rows={3}
                        value={mMessage}
                        onChange={(e) => setMMessage(e.target.value)}
                        placeholder="Explain why the app is undergoing maintenance..."
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Estimated Completion Time
                      </label>
                      <input
                        type="text"
                        value={mTime}
                        onChange={(e) => setMTime(e.target.value)}
                        placeholder="e.g. 15-20 minutes"
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div className="pt-2 flex items-center justify-between gap-3">
                      {mSavedNotice ? (
                        <span className="text-xs text-emerald-400 font-bold flex items-center gap-1.5 animate-fade-in">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Settings broadcasted across all devices!</span>
                        </span>
                      ) : (
                        <span />
                      )}

                      <button
                        type="button"
                        onClick={handleSaveMaintenance}
                        disabled={isSubmitting}
                        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-lg shadow-indigo-600/30 flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>Save &amp; Apply Maintenance Mode</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 6: APP RELEASE & APK PUBLISHER */}
              {activeTab === 'release' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3.5">
                    <h5 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Rocket className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Broadcast Live App Update &amp; APK</span>
                    </h5>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          Version (e.g. 3.3.0)
                        </label>
                        <input
                          type="text"
                          value={rVersion}
                          onChange={(e) => setRVersion(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          Build ID
                        </label>
                        <input
                          type="text"
                          value={rBuildId}
                          onChange={(e) => setRBuildId(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Update Title
                      </label>
                      <input
                        type="text"
                        value={rTitle}
                        onChange={(e) => setRTitle(e.target.value)}
                        placeholder="e.g. Messenger HD & Glass Dock Update"
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        New Features (one per line)
                      </label>
                      <textarea
                        rows={3}
                        value={rFeaturesText}
                        onChange={(e) => setRFeaturesText(e.target.value)}
                        placeholder={'Room Messenger HD & Voice\nTop Stories Carousel'}
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          Hosted Android APK Download URL (Optional)
                        </label>
                        <input
                          type="url"
                          value={rApkUrl}
                          onChange={(e) => setRApkUrl(e.target.value)}
                          placeholder="https://.../RoomKhata-latest.apk"
                          className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          APK Size Label
                        </label>
                        <input
                          type="text"
                          value={rApkSize}
                          onChange={(e) => setRApkSize(e.target.value)}
                          placeholder="e.g. 14.2 MB"
                          className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Published Server URL (Unlocks APK AI &amp; Live Voice Calls)
                      </label>
                      <input
                        type="url"
                        value={rPublicServerUrl}
                        onChange={(e) => {
                          setRPublicServerUrl(e.target.value);
                          setRServerUrlError('');
                        }}
                        placeholder="https://your-published-app.run.app"
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      {rServerUrlError ? (
                        <p className="text-[11px] text-rose-400 mt-1">{rServerUrlError}</p>
                      ) : (
                        <p className="text-[10.5px] text-slate-500 mt-1">
                          After publishing the app, paste its public URL here once so every installed Android APK connects to AI chat and voice calls automatically without rebuilding.
                        </p>
                      )}
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={rForcePrompt}
                        onChange={(e) => setRForcePrompt(e.target.checked)}
                        className="rounded border-slate-600 text-emerald-500"
                      />
                      <span>Auto-open Update dialog for all users when they open the app</span>
                    </label>

                    <div className="pt-2 flex items-center justify-between gap-3">
                      {rSavedNotice ? (
                        <span className="text-xs text-emerald-400 font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Release pushed live!</span>
                        </span>
                      ) : (
                        <span />
                      )}

                      <button
                        type="button"
                        onClick={handleSaveRelease}
                        disabled={isSubmitting}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Publish Release</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 7: SECURITY LOGS */}
              {activeTab === 'security' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400 block font-semibold">
                        Total Audit Logs
                      </span>
                      <span className="text-lg font-black text-white">{securityLogs.length}</span>
                    </div>

                    <div className="p-3 rounded-2xl bg-rose-950/20 border border-rose-500/30">
                      <span className="text-[10px] text-rose-300 block font-semibold">
                        Failed Attempts
                      </span>
                      <span className="text-lg font-black text-rose-400">
                        {failedAttempts.length}
                      </span>
                    </div>

                    <div className="p-3 rounded-2xl bg-emerald-950/20 border border-emerald-500/30">
                      <span className="text-[10px] text-emerald-300 block font-semibold">
                        Threat Monitor
                      </span>
                      <span className="text-xs font-bold text-emerald-400 mt-1 block">
                        {failedAttempts.length > 5 ? 'Elevated' : 'Normal'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                      <span>Security Audit Log Timeline</span>
                    </h5>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={refreshLogs}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Refresh</span>
                      </button>
                      <button
                        type="button"
                        onClick={clearSecurityLogs}
                        className="px-2.5 py-1 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Clear Logs</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {securityLogs.length === 0 ? (
                      <div className="text-center py-8 text-slate-500 text-xs">
                        No security attempts recorded yet.
                      </div>
                    ) : (
                      securityLogs.map((log) => {
                        const isFailed = log.status === 'FAILED';
                        const dateFormatted = new Date(log.timestamp).toLocaleString('en-IN', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        });

                        return (
                          <div
                            key={log.id}
                            className={`p-3 rounded-2xl border text-xs transition-all ${
                              isFailed
                                ? 'bg-rose-950/15 border-rose-500/30 text-rose-200'
                                : 'bg-emerald-950/15 border-emerald-500/30 text-emerald-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                    isFailed
                                      ? 'bg-rose-500/25 text-rose-400 border border-rose-500/30'
                                      : 'bg-emerald-500/25 text-emerald-400 border border-emerald-500/30'
                                  }`}
                                >
                                  {log.status}
                                </span>
                                <span className="font-mono font-bold text-white">
                                  User: "{log.attemptedUsername}"
                                </span>
                              </div>
                              <span className="text-[11px] text-slate-400 font-mono">
                                {dateFormatted}
                              </span>
                            </div>

                            <p className="text-slate-300 text-[11px]">{log.reason}</p>

                            <div className="mt-1 pt-1 border-t border-white/5 text-[10px] text-slate-500 truncate">
                              Device: {log.userAgent}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* TAB: USER FEEDBACK & BUG REPORTS */}
              {activeTab === 'feedback' && (
                <div className="space-y-4">
                  {(() => {
                    const filtered =
                      feedbackFilter === 'all'
                        ? feedbackItems
                        : feedbackItems.filter((f) => f.category === feedbackFilter);
                    const avgRating =
                      feedbackItems.length > 0
                        ? (
                            feedbackItems.reduce((acc, item) => acc + item.rating, 0) /
                            feedbackItems.length
                          ).toFixed(1)
                        : '—';
                    return (
                      <>
                        <div className="grid grid-cols-3 gap-2.5 text-xs">
                          <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800">
                            <span className="text-[10.5px] text-slate-400 block">Total</span>
                            <span className="text-lg font-black text-white">{feedbackItems.length}</span>
                          </div>
                          <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800">
                            <span className="text-[10.5px] text-slate-400 block">Avg Rating</span>
                            <span className="text-lg font-black text-amber-400">{avgRating} ★</span>
                          </div>
                          <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800">
                            <span className="text-[10.5px] text-slate-400 block">Unread</span>
                            <span className="text-lg font-black text-emerald-400">
                              {feedbackItems.filter((f) => f.status === 'new').length}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                            {(['all', 'design', 'feature', 'bug', 'love'] as const).map((cat) => (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => setFeedbackFilter(cat)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize cursor-pointer ${
                                  feedbackFilter === cat
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                                }`}
                              >
                                {cat}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setFeedbackLoading(true);
                              feedbackService
                                .listFeedback(80)
                                .then(setFeedbackItems)
                                .finally(() => setFeedbackLoading(false));
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-bold text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw className={`w-3 h-3 ${feedbackLoading ? 'animate-spin' : ''}`} />
                            <span>Refresh</span>
                          </button>
                        </div>

                        <div className="space-y-2.5">
                          {feedbackLoading ? (
                            <p className="text-xs text-slate-400 py-8 text-center">Loading feedback...</p>
                          ) : filtered.length === 0 ? (
                            <p className="text-xs text-slate-400 py-8 text-center">
                              No feedback messages in this category yet.
                            </p>
                          ) : (
                            filtered.map((item) => (
                              <div
                                key={item.id}
                                className={`p-3.5 rounded-2xl border space-y-2 ${
                                  item.status === 'new'
                                    ? 'bg-emerald-950/25 border-emerald-500/30'
                                    : 'bg-slate-900 border-slate-800'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-xs font-extrabold text-white truncate">
                                      {item.userName}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded-md bg-white/10 text-[10px] font-bold uppercase text-sky-300">
                                      {item.category}
                                    </span>
                                    <span className="text-[11px] font-bold text-amber-400">
                                      {'★'.repeat(item.rating)}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const next = item.status === 'new' ? 'reviewed' : 'new';
                                        await feedbackService.updateFeedbackStatus(item.id, next);
                                        setFeedbackItems((prev) =>
                                          prev.map((f) => (f.id === item.id ? { ...f, status: next } : f))
                                        );
                                      }}
                                      className={`px-2 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                                        item.status === 'reviewed'
                                          ? 'bg-emerald-600/25 text-emerald-300'
                                          : 'bg-white/10 text-slate-300 hover:bg-white/20'
                                      }`}
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>{item.status === 'reviewed' ? 'Reviewed' : 'Mark Done'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      aria-label="Delete feedback"
                                      onClick={async () => {
                                        await feedbackService.deleteFeedback(item.id);
                                        setFeedbackItems((prev) => prev.filter((f) => f.id !== item.id));
                                      }}
                                      className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                                <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
                                  {item.message}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 font-mono">
                                  <span>{item.appVersion}</span>
                                  {item.theme && <span>· {item.theme}</span>}
                                  {item.activeTab && <span>· tab:{item.activeTab}</span>}
                                  <span>· {new Date(item.createdAt).toLocaleString()}</span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}

              {/* TAB 8: SYSTEM HEALTH & CACHE RESET */}
              {activeTab === 'system' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                      <span className="text-slate-400 text-[11px] block">Active Room ID</span>
                      <span className="font-mono font-bold text-indigo-400 text-sm">
                        {roomId || 'None'}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                      <span className="text-slate-400 text-[11px] block">Room Name</span>
                      <span className="font-bold text-white text-sm truncate block">
                        {room?.name || 'Shared Room'}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                      <span className="text-slate-400 text-[11px] block">Members Registered</span>
                      <span className="font-bold text-emerald-400 text-sm">
                        {room?.memberCount || 0} members
                      </span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                      <span className="text-slate-400 text-[11px] block">Active Logo Preset</span>
                      <span className="font-bold text-cyan-400 text-sm capitalize">
                        {appConfig.logoPreset}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                    <div>
                      <span className="font-bold text-white text-xs block">
                        Force Refresh App Cache &amp; Icons
                      </span>
                      <p className="text-slate-400 text-[11px] mt-0.5 leading-relaxed">
                        Unregisters cached Service Workers and reloads fresh assets, icons, and manifest files immediately on this device.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleHardCacheReset}
                      disabled={isResettingCache}
                      className="w-full py-2.5 px-4 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/35 text-rose-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isResettingCache ? 'animate-spin' : ''}`} />
                      <span>
                        {isResettingCache
                          ? 'Clearing Caches & Reloading...'
                          : 'Clear Service Worker Cache & Hard Reload'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalMarkup, document.body) : modalMarkup;
};
