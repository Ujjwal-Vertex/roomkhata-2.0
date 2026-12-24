import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useAdmin } from '../../context/AdminContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { useMusic } from '../../context/MusicContext';
import { MusicEqualizerBars } from '../music/MusicAmbientGlow';
import { triggerHaptic } from '../../lib/haptics';
import { AnimatedRupee } from '../common/AnimatedRupee';
import { MonthlySummaryCard } from './MonthlySummaryCard';
import { ClearHisabBoard } from './ClearHisabBoard';
import { SpendingAnalyticsCard } from './SpendingAnalyticsCard';
import { SmartInsightsCard } from './SmartInsightsCard';
import { MemberAvatar } from '../common/MemberAvatar';
import { EditAvatarModal } from '../members/EditAvatarModal';
import { ExpenseModal } from '../khata/ExpenseModal';
import { SettlementModal } from '../settlements/SettlementModal';
import { AddMemberModal } from '../members/AddMemberModal';
import { UPIQRCodeModal } from '../settlements/UPIQRCodeModal';
import { WhatsAppReminderModal } from '../settlements/WhatsAppReminderModal';
import { RoomInviteQRCodeModal } from '../room/RoomInviteQRCodeModal';
import type { PublicPageId } from '../common/PublicPagesModal';
import { DebtRelation, RoomMessage } from '../../types';
import { formatINR } from '../../lib/currency';
import { copyToClipboard } from '../../lib/clipboard';
import { exportMonthlyReportToPDF } from '../../lib/pdfExport';
import { exportRoomLedgerToExcel } from '../../lib/export';
import { shareOrDownloadHisabCard } from '../../lib/hisabCardGenerator';
import { settlementService } from '../../services/settlementService';
import {
  messengerService,
  getMessageThreadId,
  isAskSkyThreadId,
  getAskSkyThreadId,
  ROOM_THREAD_ID,
} from '../../services/messengerService';
import {
  Plus,
  ArrowLeftRight,
  Users,
  UserPlus,
  Lock,
  ShoppingCart,
  Pin,
  FileDown,
  FileSpreadsheet,
  Copy,
  Check,
  QrCode,
  Gauge,
  Clock,
  Utensils,
  MessageCircle,
  Calendar,
  TrendingUp,
  Briefcase,
  BarChart3,
  Receipt,
  SlidersHorizontal,
  ChevronDown,
  Download,
  Palette,
  Sparkles,
  Fingerprint,
  RefreshCw,
  ImageDown,
  Eye,
  EyeOff,
  Play,
  Pause,
  SkipForward,
  Wallet,
  Scale,
  ArrowUpRight,
  ArrowDownLeft,
  LayoutGrid,
  Activity,
  Music2,
} from 'lucide-react';

interface Props {
  setActiveTab: (tab: string) => void;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
  onOpenBiometricSettings?: () => void;
  isBiometricLockActive?: boolean;
  onCheckUpdates?: () => void;
  onInstallApk?: () => void;
  hasUpdateBadge?: boolean;
  onOpenPublicPage?: (page: PublicPageId) => void;
  onOpenTour?: () => void;
}

type ActivityFilter = 'all' | 'i_paid' | 'i_shared';
type DateRangeFilter = 'today' | 'week' | 'month' | 'all' | 'custom';
type CockpitTab = 'overview' | 'analytics' | 'insights' | 'shortcuts';

const PRIVACY_KEY = 'rk_hide_amounts_v1';

export const DashboardView: React.FC<Props> = ({
  setActiveTab,
  onNotifySuccess,
  onNotifyError,
  onOpenBiometricSettings,
  isBiometricLockActive = false,
  onCheckUpdates,
  onInstallApk,
  hasUpdateBadge = false,
  onOpenPublicPage,
  onOpenTour,
}) => {
  const {
    room,
    roomId,
    expenses,
    settlements,
    personalDues,
    members,
    attendanceRecords,
    messAttendanceRecords,
    isAdmin,
    financialSummary,
  } = useRoom();
  const { userProfile, currentUser } = useAuth();
  const { isDark } = useTheme();
  const { appConfig } = useAdmin();
  const { budgetSettings, saveBudgetSettings } = useSubscription();
  const {
    currentTrack,
    isPlaying,
    albumPalette,
    albumColorSyncEnabled,
    togglePlayPause,
    playNext,
  } = useMusic();
  const flags = appConfig.featureFlags;

  const [cockpitTab, setCockpitTab] = useState<CockpitTab>('overview');
  const [hideAmounts, setHideAmounts] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(PRIVACY_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isSettlementModalOpen, setIsSettlementModalOpen] = useState(false);
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [prefilledDebt, setPrefilledDebt] = useState<DebtRelation | null>(null);
  const [upiModalDebt, setUpiModalDebt] = useState<DebtRelation | null>(null);
  const [whatsappReminderDebt, setWhatsappReminderDebt] = useState<DebtRelation | null>(null);

  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [dateRange, setDateRange] = useState<DateRangeFilter>('month');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [copiedRoomId, setCopiedRoomId] = useState(false);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [isSharingHisabCard, setIsSharingHisabCard] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isQRModalOpen, setIsQRModalOpen] = useState(false);
  const [roomMessages, setRoomMessages] = useState<RoomMessage[]>([]);
  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const [budgetInputINR, setBudgetInputINR] = useState(() => String(budgetSettings.monthlyBudgetINR));

  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const myName = userProfile?.name || currentUser?.displayName || 'Roommate';
  const myUid = currentUser?.uid || '';

  const useSyncPalette = albumColorSyncEnabled && isPlaying && Boolean(currentTrack) && !albumPalette.isDefault;
  const syncColors: [string, string, string] | undefined = useSyncPalette
    ? [albumPalette.primary, albumPalette.secondary, albumPalette.accent]
    : undefined;

  const maskMoney = (paise: number, showSign = false) => {
    if (hideAmounts) return showSign ? '₹••••' : '₹••••';
    const formatted = formatINR(Math.abs(paise));
    if (!showSign) return paise < 0 ? `-${formatted}` : formatted;
    return paise > 0 ? `+${formatted}` : paise < 0 ? `-${formatted}` : formatted;
  };

  const togglePrivacyMode = () => {
    triggerHaptic('selection');
    setHideAmounts((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(PRIVACY_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    setBudgetInputINR(String(budgetSettings.monthlyBudgetINR));
  }, [budgetSettings.monthlyBudgetINR]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };
    if (isExportMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isExportMenuOpen]);

  const handleSaveBudget = async () => {
    const parsed = Math.round(Number(budgetInputINR) || 0);
    if (!Number.isFinite(parsed) || parsed < 500) {
      onNotifyError('Enter a monthly limit of at least ₹500.');
      return;
    }
    await saveBudgetSettings({
      ...budgetSettings,
      monthlyBudgetINR: parsed,
      updatedAt: new Date().toISOString(),
    });
    setIsEditingBudget(false);
    onNotifySuccess(`Monthly budget limit updated to ₹${parsed.toLocaleString('en-IN')}`);
  };

  useEffect(() => {
    if (!currentUser?.uid || !roomId) {
      setRoomMessages([]);
      return;
    }
    const unsub = messengerService.subscribeMessages(
      roomId,
      (list) => setRoomMessages(list),
      () => {}
    );
    return () => unsub();
  }, [currentUser?.uid, roomId]);

  const todayStr = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  }, []);

  const daysMeta = useMemo(() => {
    const now = new Date();
    const totalDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const passed = Math.max(1, now.getDate());
    return {
      totalDays,
      passed,
      left: Math.max(0, totalDays - now.getDate()),
    };
  }, []);

  const todayAttendance = useMemo(() => {
    if (!myUid) return undefined;
    return attendanceRecords.find((r) => r.memberUid === myUid && r.date === todayStr);
  }, [attendanceRecords, myUid, todayStr]);

  const todayMess = useMemo(() => {
    if (!myUid) return undefined;
    return messAttendanceRecords.find((r) => r.memberUid === myUid && r.date === todayStr);
  }, [messAttendanceRecords, myUid, todayStr]);

  const myBalanceStats = useMemo(() => {
    const found = myUid ? financialSummary.memberBalances.find((m) => m.uid === myUid) : undefined;
    return {
      netPaise: found?.netBalancePaise ?? 0,
      paidPaise: found?.totalPaidPaise ?? 0,
      sharePaise: found?.totalSharePaise ?? 0,
    };
  }, [financialSummary.memberBalances, myUid]);

  const chatSummary = useMemo(() => {
    const visible = roomMessages.filter((m) => {
      const threadId = getMessageThreadId(m);
      if (isAskSkyThreadId(threadId)) {
        return threadId === getAskSkyThreadId(myUid);
      }
      if (threadId.startsWith('dm_')) {
        return Boolean(myUid) && threadId.includes(myUid);
      }
      return true;
    });
    const unreadCount = visible.filter(
      (m) => m.senderUid !== myUid && !(m.seenBy || []).includes(myUid)
    ).length;
    const latest = visible[visible.length - 1] || null;
    return { unreadCount, latest };
  }, [roomMessages, myUid]);

  const handleQuickSettle = (debt: { fromUid: string; toUid: string; amountPaise: number }) => {
    triggerHaptic('medium');
    setPrefilledDebt({
      fromUid: debt.fromUid,
      fromName: members.find((m) => m.uid === debt.fromUid)?.name || 'Payer',
      toUid: debt.toUid,
      toName: members.find((m) => m.uid === debt.toUid)?.name || 'Receiver',
      amountPaise: debt.amountPaise,
    });
    setIsSettlementModalOpen(true);
  };

  const handleNavigate = (tab: string) => {
    triggerHaptic('selection');
    setActiveTab(tab);
  };

  const handleCopyRoomId = async () => {
    if (!roomId) return;
    triggerHaptic('light');
    const ok = await copyToClipboard(roomId);
    if (ok) {
      setCopiedRoomId(true);
      setTimeout(() => setCopiedRoomId(false), 2000);
      onNotifySuccess('Room ID copied');
    }
  };

  const handleExportPDF = async () => {
    triggerHaptic('medium');
    setIsExportMenuOpen(false);
    setIsExportingPDF(true);
    try {
      const memberBalances = financialSummary.memberBalances.map((m) => ({
        name: m.name,
        paidPaise: m.totalPaidPaise,
        sharePaise: m.totalSharePaise,
        netPaise: m.netBalancePaise,
      }));
      await exportMonthlyReportToPDF(
        room?.name || 'Shared Living',
        roomId || 'RL',
        financialSummary.totalExpensePaise,
        expenses,
        settlements,
        memberBalances
      );
      onNotifySuccess('PDF statement downloaded!');
    } catch {
      onNotifyError('Failed to generate PDF statement.');
    } finally {
      setIsExportingPDF(false);
    }
  };

  const handleExportExcel = () => {
    triggerHaptic('medium');
    setIsExportMenuOpen(false);
    try {
      const memberBalances = financialSummary.memberBalances.map((m) => ({
        name: m.name,
        paidPaise: m.totalPaidPaise,
        sharePaise: m.totalSharePaise,
        netPaise: m.netBalancePaise,
      }));
      exportRoomLedgerToExcel({
        roomName: room?.name || 'Shared Living',
        expenses,
        settlements,
        memberBalances,
        personalDues,
      });
      onNotifySuccess('Excel workbook (.xls) exported!');
    } catch {
      onNotifyError('Failed to export Excel workbook.');
    }
  };

  const handleShareHisabCard = async () => {
    if (isSharingHisabCard) return;
    triggerHaptic('medium');
    setIsExportMenuOpen(false);
    setIsSharingHisabCard(true);
    try {
      const monthLabel = new Date().toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric',
      });
      const result = await shareOrDownloadHisabCard({
        roomName: room?.name || 'Room Khata',
        monthLabel,
        totalExpensePaise: financialSummary.totalExpensePaise,
        totalSettledPaise: financialSummary.totalSettledPaise,
        totalPendingPaise: financialSummary.totalPendingPaise,
        memberBalances: financialSummary.memberBalances,
        debtRelations: financialSummary.debtRelations,
      });
      triggerHaptic('success');
      onNotifySuccess(
        result === 'shared'
          ? 'Monthly Hisab Card shared!'
          : 'Monthly Hisab Card image downloaded!'
      );
    } catch (err: any) {
      onNotifyError(err?.message || 'Could not generate Hisab card image.');
    } finally {
      setIsSharingHisabCard(false);
    }
  };

  const maxCapacity = room?.maxMembers || 4;
  const remainingSeats = Math.max(0, maxCapacity - members.length);

  const currentMonthSpendPaise = useMemo(() => {
    const ym = new Date().toISOString().slice(0, 7);
    return expenses
      .filter((e) => e.date?.startsWith(ym))
      .reduce((acc, e) => acc + (e.amountPaise || 0), 0);
  }, [expenses]);

  const budgetCapPaise = Math.max(100, budgetSettings.monthlyBudgetINR) * 100;
  const budgetPct = Math.min(100, Math.round((currentMonthSpendPaise / budgetCapPaise) * 100));
  const dailyPacePaise = Math.round(currentMonthSpendPaise / daysMeta.passed);
  const dailyTargetPaise = Math.round(budgetCapPaise / daysMeta.totalDays);
  const isOverPace = dailyPacePaise > dailyTargetPaise;

  const { dateStartStr, dateEndStr, dateRangeLabel, activeWindowDays } = useMemo(() => {
    if (dateRange === 'today') {
      return { dateStartStr: todayStr, dateEndStr: todayStr, dateRangeLabel: 'Today', activeWindowDays: 1 };
    }
    if (dateRange === 'week') {
      const now = new Date();
      const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      const start = `${weekAgo.getFullYear()}-${String(weekAgo.getMonth() + 1).padStart(2, '0')}-${String(
        weekAgo.getDate()
      ).padStart(2, '0')}`;
      return { dateStartStr: start, dateEndStr: todayStr, dateRangeLabel: '7 Days', activeWindowDays: 7 };
    }
    if (dateRange === 'month') {
      const now = new Date();
      const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      return {
        dateStartStr: `${ym}-01`,
        dateEndStr: todayStr,
        dateRangeLabel: 'This Month',
        activeWindowDays: Math.max(1, now.getDate()),
      };
    }
    if (dateRange === 'custom') {
      const start = customStartDate || '';
      const end = customEndDate || '';
      let days = 1;
      if (start && end && end >= start) {
        const diff = Math.round((new Date(end).getTime() - new Date(start).getTime()) / (1000 * 60 * 60 * 24));
        days = Math.max(1, diff + 1);
      }
      return {
        dateStartStr: start,
        dateEndStr: end,
        dateRangeLabel: start || end ? `${start || '...'} → ${end || '...'}` : 'Custom',
        activeWindowDays: days,
      };
    }
    const dates = expenses.map((e) => e.date).filter(Boolean).sort();
    let days = 1;
    if (dates.length > 0) {
      const first = new Date(dates[0]).getTime();
      const last = new Date(todayStr).getTime();
      if (Number.isFinite(first) && Number.isFinite(last) && last >= first) {
        days = Math.max(1, Math.round((last - first) / (1000 * 60 * 60 * 24)) + 1);
      }
    }
    return { dateStartStr: '', dateEndStr: '', dateRangeLabel: 'All Time', activeWindowDays: days };
  }, [dateRange, todayStr, customStartDate, customEndDate, expenses]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (dateStartStr && e.date < dateStartStr) return false;
      if (dateEndStr && e.date > dateEndStr) return false;
      return true;
    });
  }, [expenses, dateStartStr, dateEndStr]);

  const filteredSettlements = useMemo(() => {
    return settlements.filter((s) => {
      if (dateStartStr && s.date < dateStartStr) return false;
      if (dateEndStr && s.date > dateEndStr) return false;
      return true;
    });
  }, [settlements, dateStartStr, dateEndStr]);

  const roomInsights = useMemo(() => {
    const totalFilteredPaise = filteredExpenses.reduce((acc, e) => acc + (e.amountPaise || 0), 0);
    const catTotals = new Map<string, number>();
    const payerTotals = new Map<string, { name: string; paise: number }>();

    filteredExpenses.forEach((e) => {
      catTotals.set(e.category, (catTotals.get(e.category) || 0) + (e.amountPaise || 0));
      const curr = payerTotals.get(e.paidByUid) || { name: e.paidByName, paise: 0 };
      curr.paise += e.amountPaise || 0;
      payerTotals.set(e.paidByUid, curr);
    });

    const topCatEntry = Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1])[0];
    const topPayerEntry = Array.from(payerTotals.values()).sort((a, b) => b.paise - a.paise)[0];

    const totalOutstandingDebtPaise = financialSummary.debtRelations.reduce(
      (acc, d) => acc + (d.amountPaise || 0),
      0
    );
    const totalSettledAllTimePaise = settlements.reduce((acc, s) => acc + (s.amountPaise || 0), 0);
    const denom = totalSettledAllTimePaise + totalOutstandingDebtPaise;
    const settlementRatio =
      denom > 0 ? Math.min(100, Math.round((totalSettledAllTimePaise / denom) * 100)) : 100;

    return {
      totalFilteredPaise,
      dailyBurnPaise: Math.round(totalFilteredPaise / Math.max(1, activeWindowDays)),
      topCategory: topCatEntry
        ? {
            name: topCatEntry[0],
            percent: totalFilteredPaise > 0 ? Math.round((topCatEntry[1] / totalFilteredPaise) * 100) : 0,
          }
        : null,
      topContributor: topPayerEntry
        ? {
            name: topPayerEntry.name,
            percent: totalFilteredPaise > 0 ? Math.round((topPayerEntry.paise / totalFilteredPaise) * 100) : 0,
          }
        : null,
      settlementRatio,
    };
  }, [filteredExpenses, activeWindowDays, financialSummary.debtRelations, settlements]);

  const myActivityItems = useMemo(() => {
    const combined: Array<{
      id: string;
      type: 'expense' | 'settlement';
      date: string;
      timestamp: number;
      title: string;
      amountPaise: number;
      payerName: string;
      mySharePaise?: number;
      isPayerMe: boolean;
    }> = [];

    expenses.forEach((e) => {
      const isPayerMe = e.paidByUid === myUid;
      const mySplit = e.splitDetails?.find((d) => d.uid === myUid);
      const isParticipant = Boolean(mySplit) || (Array.isArray(e.splitBetween) && e.splitBetween.includes(myUid));
      if (!isPayerMe && !isParticipant) return;
      if (activityFilter === 'i_paid' && !isPayerMe) return;
      if (activityFilter === 'i_shared' && (!isParticipant || isPayerMe)) return;

      combined.push({
        id: e.id,
        type: 'expense',
        date: e.date,
        timestamp: new Date(e.date).getTime(),
        title: e.title,
        amountPaise: e.amountPaise,
        payerName: e.paidByName,
        mySharePaise: mySplit ? mySplit.sharePaise : 0,
        isPayerMe,
      });
    });

    settlements.forEach((s) => {
      const isFromMe = s.fromUid === myUid;
      const isToMe = s.toUid === myUid;
      if (!isFromMe && !isToMe) return;
      if (activityFilter === 'i_paid' && !isFromMe) return;
      if (activityFilter === 'i_shared') return;

      combined.push({
        id: s.id,
        type: 'settlement',
        date: s.date,
        timestamp: new Date(s.date).getTime(),
        title: `${s.fromName} → ${s.toName}`,
        amountPaise: s.amountPaise,
        payerName: s.fromName,
        isPayerMe: isFromMe,
      });
    });

    combined.sort((a, b) => b.timestamp - a.timestamp);
    return combined.slice(0, 6);
  }, [expenses, settlements, activityFilter, myUid]);

  const quickServices = useMemo(() => {
    const list: Array<{
      id: string;
      label: string;
      subtitle: string;
      icon: React.ComponentType<{ className?: string }>;
      tone: string;
      badge?: number;
    }> = [
      { id: 'khata', label: 'Expenses', subtitle: 'Shared bills', icon: Receipt, tone: 'bg-emerald-500/12 text-emerald-500' },
      { id: 'settlements', label: 'Settle Up', subtitle: 'Pay or remind', icon: ArrowLeftRight, tone: 'bg-teal-500/12 text-teal-500' },
    ];
    if (flags.enableMessenger !== false) {
      list.push({
        id: 'messenger',
        label: 'Messenger',
        subtitle: 'Chat & Ask Sky',
        icon: MessageCircle,
        tone: 'bg-sky-500/12 text-sky-500',
        badge: chatSummary.unreadCount > 0 ? chatSummary.unreadCount : undefined,
      });
    }
    if (flags.enablePersonalDues !== false) {
      list.push({ id: 'personal_dues', label: '1-on-1 Dues', subtitle: 'Private loans', icon: Lock, tone: 'bg-amber-500/12 text-amber-500' });
    }
    if (flags.enableGrocery !== false) {
      list.push({ id: 'grocery', label: 'Groceries', subtitle: 'Room ration', icon: ShoppingCart, tone: 'bg-lime-500/15 text-lime-600 dark:text-lime-400' });
    }
    if (flags.enableNotices !== false) {
      list.push({ id: 'notices', label: 'Notices', subtitle: 'Pinned notes', icon: Pin, tone: 'bg-indigo-500/12 text-indigo-500' });
    }
    if (flags.enableJobRegular !== false) {
      list.push({ id: 'job', label: 'Job & Shifts', subtitle: 'Hours & salary', icon: Briefcase, tone: 'bg-blue-500/12 text-blue-500' });
    }
    if (flags.enableMess !== false) {
      list.push({ id: 'mess', label: 'Mess Log', subtitle: 'Daily meals', icon: Utensils, tone: 'bg-orange-500/12 text-orange-500' });
    }
    if (flags.enableReports !== false) {
      list.push({ id: 'reports', label: 'Statements', subtitle: 'PDF & Excel', icon: BarChart3, tone: 'bg-violet-500/12 text-violet-500' });
    }
    list.push({ id: 'music', label: 'Music Studio', subtitle: 'Sync & Sleep', icon: Music2, tone: 'bg-pink-500/12 text-pink-500' });
    list.push({ id: 'members', label: 'Members', subtitle: `${members.length} roommates`, icon: Users, tone: 'bg-slate-500/12 text-slate-500 dark:text-slate-300' });
    return list;
  }, [flags, chatSummary.unreadCount, members.length]);

  const greetingText = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const balancePositive = myBalanceStats.netPaise > 0;
  const balanceNegative = myBalanceStats.netPaise < 0;

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* 1. COMPACT EXECUTIVE HERO COCKPIT (synced with Album Art Color Sync) */}
      <motion.section
        aria-label="Room Overview"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="rk-hero-band rounded-[24px] text-white relative overflow-hidden"
      >
        {/* Dynamic ambient aura synced to active song artwork */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 w-60 h-60 rounded-full blur-[65px] opacity-40 transition-all duration-1000"
          style={{
            background: useSyncPalette
              ? `radial-gradient(circle, rgba(${albumPalette.rgb1},0.9) 0%, rgba(${albumPalette.rgb2},0.55) 50%, transparent 74%)`
              : isPlaying && currentTrack
              ? 'radial-gradient(circle, #38BDF8 0%, #A855F7 48%, transparent 72%)'
              : 'radial-gradient(circle, #34D399 0%, transparent 70%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-16 w-56 h-56 rounded-full blur-[70px] opacity-28 transition-all duration-1000"
          style={{
            background: useSyncPalette
              ? `radial-gradient(circle, rgba(${albumPalette.rgb3},0.85) 0%, transparent 72%)`
              : 'radial-gradient(circle, #10B981 0%, transparent 72%)',
          }}
        />

        {/* Row A: Identity + Quick Header Actions */}
        <div className="relative z-[1] px-3.5 pt-3.5 sm:px-5 sm:pt-4 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="shrink-0 ring-2 ring-white/25 rounded-xl shadow-sm">
              <MemberAvatar
                name={myName}
                photoURL={userProfile?.photoURL || currentUser?.photoURL}
                size="sm"
                isEditable
                onEdit={() => {
                  triggerHaptic('light');
                  setIsAvatarModalOpen(true);
                }}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight truncate text-white leading-tight">
                  {greetingText}, {myName.split(' ')[0]}
                </h1>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-white/75 mt-0.5 truncate">
                <span className="font-semibold text-white/95 truncate">{room?.name || 'Shared Living'}</span>
                <span>·</span>
                <button
                  type="button"
                  onClick={handleCopyRoomId}
                  className="inline-flex items-center gap-1 hover:text-white cursor-pointer font-mono shrink-0"
                  title="Copy Room ID"
                >
                  <span>{roomId}</span>
                  {copiedRoomId ? (
                    <Check className="w-3 h-3 text-emerald-300" />
                  ) : (
                    <Copy className="w-3 h-3 opacity-80" />
                  )}
                </button>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline tabular-nums">{members.length} members</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* NEW: Privacy Hide/Show Amounts Toggle */}
            <button
              type="button"
              onClick={togglePrivacyMode}
              title={hideAmounts ? 'Show amounts' : 'Hide amounts (privacy mode)'}
              aria-label={hideAmounts ? 'Show amounts' : 'Hide amounts'}
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                hideAmounts ? 'bg-amber-400/25 text-amber-200' : 'bg-white/12 hover:bg-white/22 text-white'
              }`}
            >
              {hideAmounts ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('medium');
                setIsQRModalOpen(true);
              }}
              aria-label="Room QR"
              title="Room QR"
              className="h-8 px-2.5 rounded-xl text-[11px] font-semibold bg-white/12 hover:bg-white/22 text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">QR</span>
            </button>

            {isAdmin && remainingSeats > 0 && room?.status !== 'closed' && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('medium');
                  setIsAddMemberModalOpen(true);
                }}
                aria-label="Invite roommate"
                className="h-8 px-2.5 rounded-xl text-[11px] font-semibold bg-white/12 hover:bg-white/22 text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5 text-amber-300" />
                <span className="hidden sm:inline">+{remainingSeats}</span>
              </button>
            )}

            <div ref={exportMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setIsExportMenuOpen((v) => !v)}
                className="h-8 px-2.5 rounded-xl text-[11px] font-semibold bg-white/12 hover:bg-white/22 text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isExportingPDF ? '...' : 'Export'}</span>
                <ChevronDown className={`w-3 h-3 opacity-80 transition-transform ${isExportMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              <AnimatePresence>
                {isExportMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -5, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -5, scale: 0.96 }}
                    transition={{ duration: 0.14 }}
                    className={`absolute right-0 mt-1.5 w-44 rounded-2xl border shadow-xl p-1 z-50 origin-top-right ${
                      isDark ? 'bg-[#121B17] border-white/15 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}
                  >
                    <button type="button" onClick={handleExportPDF} disabled={isExportingPDF} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-slate-500/10 cursor-pointer">
                      <FileDown className="w-3.5 h-3.5 text-emerald-500" /> PDF Statement
                    </button>
                    <button type="button" onClick={handleExportExcel} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-slate-500/10 cursor-pointer">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-sky-500" /> Excel Backup
                    </button>
                    <button type="button" onClick={handleShareHisabCard} disabled={isSharingHisabCard} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-slate-500/10 cursor-pointer">
                      <ImageDown className="w-3.5 h-3.5 text-amber-500" /> {isSharingHisabCard ? 'Creating...' : 'Hisab Card'}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Row B: Net Balance + Settlement Ring + Primary CTAs */}
        <div className="relative z-[1] px-3.5 py-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-12 h-12 sm:w-14 sm:h-14 shrink-0 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="5.5" />
                <motion.circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  stroke={balanceNegative ? '#FB7185' : '#4ADE80'}
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  strokeDasharray={163.36}
                  initial={{ strokeDashoffset: 163.36 }}
                  animate={{ strokeDashoffset: 163.36 * (1 - roomInsights.settlementRatio / 100) }}
                  transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                />
              </svg>
              <span className="absolute text-[10px] sm:text-[11px] font-extrabold font-mono tabular-nums text-white">
                {roomInsights.settlementRatio}%
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-white/75 flex-wrap">
                <span>Net Balance</span>
                <span>·</span>
                <span className={`font-bold ${balancePositive ? 'text-emerald-300' : balanceNegative ? 'text-rose-300' : 'text-white/90'}`}>
                  {balancePositive ? 'Owed to you' : balanceNegative ? 'You owe' : 'All settled'}
                </span>
                <span className="hidden md:inline">·</span>
                <span className={`hidden md:inline font-semibold ${isOverPace ? 'text-amber-300' : 'text-emerald-200'}`}>
                  {hideAmounts ? 'Pace hidden' : `${formatINR(dailyPacePaise)}/day · ${daysMeta.left}d left`}
                </span>
              </div>
              <p className={`rk-balance-heading text-[26px] sm:text-[32px] font-extrabold font-mono tabular-nums tracking-tight leading-tight mt-0.5 ${balancePositive ? 'text-emerald-200' : balanceNegative ? 'text-rose-200' : 'text-white'}`}>
                {hideAmounts ? '₹••••' : <AnimatedRupee paise={myBalanceStats.netPaise} showSign />}
              </p>
            </div>
          </div>

          {room?.status !== 'closed' && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('medium');
                  setPrefilledDebt(null);
                  setIsSettlementModalOpen(true);
                }}
                className="flex-1 sm:flex-initial h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer bg-white/15 hover:bg-white/25 text-white transition-colors active:scale-95"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Settle</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('medium');
                  setIsExpenseModalOpen(true);
                }}
                className="flex-1 sm:flex-initial h-9 px-4 rounded-xl text-xs font-bold bg-white text-[#0B3526] hover:bg-emerald-50 shadow-sm inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors active:scale-95"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
                <span>Add Expense</span>
              </button>
            </div>
          )}
        </div>

        {/* Row C: Integrated 4-Slot Today Pulse + Live Music Controls */}
        <div className="relative z-[1] border-t border-white/12 bg-black/16 grid grid-cols-3 sm:grid-cols-4 divide-x divide-white/12">
          <button type="button" onClick={() => handleNavigate('job')} className="px-2.5 py-2 sm:px-4 text-left hover:bg-white/[0.06] cursor-pointer flex items-center gap-2 min-w-0">
            <Clock className="w-3.5 h-3.5 text-emerald-300 shrink-0 hidden sm:block" />
            <div className="min-w-0">
              <span className="text-[10px] text-white/60 block leading-none">Shift</span>
              <span className="text-[11px] sm:text-xs font-bold font-mono text-white block truncate mt-0.5">
                {todayAttendance
                  ? todayAttendance.status === 'P'
                    ? `${todayAttendance.workingHours}h`
                    : todayAttendance.status
                  : 'Log'}
              </span>
            </div>
          </button>

          <button type="button" onClick={() => handleNavigate('mess')} className="px-2.5 py-2 sm:px-4 text-left hover:bg-white/[0.06] cursor-pointer flex items-center gap-2 min-w-0">
            <Utensils className="w-3.5 h-3.5 text-amber-300 shrink-0 hidden sm:block" />
            <div className="min-w-0">
              <span className="text-[10px] text-white/60 block leading-none">Mess</span>
              <span className="text-[11px] sm:text-xs font-bold text-white block truncate mt-0.5">
                {todayMess ? (todayMess.status === 'P' ? 'Khaya' : todayMess.status === 'A' ? 'Band' : 'Vrat') : 'Mark'}
              </span>
            </div>
          </button>

          <button type="button" onClick={() => handleNavigate('messenger')} className="px-2.5 py-2 sm:px-4 text-left hover:bg-white/[0.06] cursor-pointer flex items-center gap-2 min-w-0">
            <MessageCircle className="w-3.5 h-3.5 text-sky-300 shrink-0 hidden sm:block" />
            <div className="min-w-0">
              <span className="text-[10px] text-white/60 block leading-none">Chat</span>
              <span className="text-[11px] sm:text-xs font-bold text-white block truncate mt-0.5">
                {chatSummary.unreadCount > 0 ? `${chatSummary.unreadCount} new` : chatSummary.latest ? chatSummary.latest.senderName.split(' ')[0] : 'Open'}
              </span>
            </div>
          </button>

          {/* NEW: Live Music Mini-Controller inside hero pulse bar */}
          <div className="hidden sm:flex items-center justify-between gap-2 px-3 py-2 min-w-0">
            <button type="button" onClick={() => handleNavigate('music')} className="flex items-center gap-2 min-w-0 text-left cursor-pointer flex-1">
              {isPlaying && currentTrack ? (
                <MusicEqualizerBars active paletteColors={syncColors} className="h-3.5 gap-[1.5px]" barClassName="w-[2px]" />
              ) : (
                <Music2 className="w-3.5 h-3.5 text-pink-300 shrink-0" />
              )}
              <span className="text-[11px] font-bold text-white truncate">
                {currentTrack ? currentTrack.title : 'Play music'}
              </span>
            </button>
            {currentTrack && (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => { triggerHaptic('light'); togglePlayPause(); }}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current translate-x-[0.5px]" />}
                </button>
                <button
                  type="button"
                  onClick={() => { triggerHaptic('light'); playNext(); }}
                  aria-label="Next song"
                  className="w-6 h-6 rounded-full hover:bg-white/20 flex items-center justify-center cursor-pointer"
                >
                  <SkipForward className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </div>
      </motion.section>

      {/* 2. QUIET FLAGSHIP 4-KPI STRIP (Single-elevation, tabular alignment, zero rainbow bars) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        {[
          {
            label: 'Total Room Spend',
            value: maskMoney(financialSummary.totalExpensePaise),
            sub: `${expenses.length} bills`,
            icon: Wallet,
            iconTone: isDark ? 'bg-emerald-500/12 text-emerald-300' : 'bg-emerald-500/10 text-emerald-700',
            tab: 'khata',
          },
          {
            label: 'You Paid',
            value: maskMoney(myBalanceStats.paidPaise),
            sub: `Share ${maskMoney(myBalanceStats.sharePaise)}`,
            icon: ArrowUpRight,
            iconTone: isDark ? 'bg-sky-500/12 text-sky-300' : 'bg-sky-500/10 text-sky-700',
            tab: 'khata',
          },
          {
            label: 'Pending Settle',
            value: maskMoney(financialSummary.totalPendingPaise),
            sub: `${financialSummary.debtRelations.length} pending`,
            icon: ArrowDownLeft,
            iconTone: isDark ? 'bg-amber-500/12 text-amber-300' : 'bg-amber-500/10 text-amber-700',
            tab: 'settlements',
          },
          {
            label: 'Month Budget',
            value: `${budgetPct}%`,
            sub: hideAmounts ? 'Hidden' : `${formatINR(currentMonthSpendPaise)} / ₹${Math.round(budgetSettings.monthlyBudgetINR / 1000)}k`,
            icon: Gauge,
            iconTone:
              budgetPct >= 85
                ? isDark
                  ? 'bg-rose-500/14 text-rose-300'
                  : 'bg-rose-500/10 text-rose-700'
                : isDark
                ? 'bg-violet-500/14 text-violet-300'
                : 'bg-violet-500/10 text-violet-700',
            tab: 'khata',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => handleNavigate(kpi.tab)}
              className="rk-kpi-card px-3.5 py-3 sm:px-4 sm:py-3.5 text-left cursor-pointer group flex flex-col justify-between min-h-[82px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {kpi.label}
                </span>
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${kpi.iconTone}`}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="mt-1.5">
                <p className={`text-base sm:text-lg font-extrabold font-mono tabular-nums truncate leading-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {kpi.value}
                </p>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {kpi.sub}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* 3. UNBOXED ROOMMATE BALANCE RADAR (Clean hairline strip, zero pill clutter) */}
      {financialSummary.memberBalances.length > 0 && (
        <div
          className={`flex items-center overflow-x-auto no-scrollbar divide-x border-y py-2 ${
            isDark
              ? 'border-white/[0.07] divide-white/[0.07]'
              : 'border-slate-900/[0.07] divide-slate-900/[0.07]'
          }`}
        >
          {financialSummary.memberBalances.map((mb) => {
            const isPos = mb.netBalancePaise > 0;
            const isNeg = mb.netBalancePaise < 0;
            const mem = members.find((m) => m.uid === mb.uid);
            return (
              <button
                key={mb.uid}
                type="button"
                onClick={() => handleNavigate('settlements')}
                className={`shrink-0 inline-flex items-center gap-2.5 px-3.5 first:pl-1 py-1 text-left cursor-pointer transition-opacity hover:opacity-80 ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                <MemberAvatar name={mb.name} photoURL={mem?.photoURL} size="xs" />
                <div className="leading-tight">
                  <span className="text-[11.5px] font-semibold block">
                    {mb.uid === myUid ? 'You' : mb.name.split(' ')[0]}
                  </span>
                  <span
                    className={`text-[10.5px] font-mono font-bold tabular-nums ${
                      isPos
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : isNeg
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {mb.netBalancePaise === 0 ? 'Settled' : maskMoney(mb.netBalancePaise, true)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 4. COCKPIT VIEW SWITCHER (Zero-scroll tabbed main workspace!) */}
      <div className="flex items-center justify-between gap-2">
        <div
          className={`flex items-center p-1 rounded-2xl border gap-0.5 overflow-x-auto no-scrollbar ${
            isDark ? 'bg-white/[0.04] border-white/10' : 'bg-slate-100/90 border-slate-200/70'
          }`}
        >
          {([
            { id: 'overview', label: 'Overview', icon: Scale },
            { id: 'analytics', label: 'Charts', icon: BarChart3 },
            { id: 'insights', label: 'Insights', icon: Activity },
            { id: 'shortcuts', label: 'Quick Apps', icon: LayoutGrid },
          ] as Array<{ id: CockpitTab; label: string; icon: React.ComponentType<{ className?: string }> }>).map((tab) => {
            const Icon = tab.icon;
            const active = cockpitTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setCockpitTab(tab.id);
                }}
                className={`relative px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? isDark
                      ? 'text-white'
                      : 'text-slate-900'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="cockpitTabPill"
                    transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                    className={`absolute inset-0 rounded-xl shadow-xs ${
                      isDark ? 'bg-[#18251F] border border-emerald-400/25' : 'bg-white border border-slate-200/80'
                    }`}
                  />
                )}
                <Icon className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Inline Budget Limit Editor toggle */}
        <button
          type="button"
          onClick={() => setIsEditingBudget((v) => !v)}
          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 border transition-colors ${
            isDark
              ? 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.09]'
              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <SlidersHorizontal className="w-3 h-3" />
          <span className="hidden sm:inline">Budget</span>
        </button>
      </div>

      {/* Inline expandable Budget Cap strip */}
      <AnimatePresence>
        {isEditingBudget && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="rk-card px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 text-xs">
              <Gauge className="w-4 h-4 text-emerald-500" />
              <span className="font-bold">Monthly Limit (₹):</span>
              <input
                type="number"
                min={500}
                step={500}
                value={budgetInputINR}
                onChange={(e) => setBudgetInputINR(e.target.value)}
                className={`w-24 px-2 py-1 rounded-lg border text-xs font-mono font-bold focus:outline-none ${
                  isDark ? 'bg-black/30 border-white/15 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                }`}
              />
              <button
                type="button"
                onClick={handleSaveBudget}
                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                Save
              </button>
            </div>
            <div className="w-full sm:w-44 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full ${currentMonthSpendPaise > budgetCapPaise ? 'bg-rose-500' : budgetPct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                style={{ width: `${budgetPct}%` }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 5. ACTIVE COCKPIT PANEL (Fits neatly inside viewport with zero endless scroll!) */}
      <AnimatePresence mode="wait">
        {cockpitTab === 'overview' && (
          <motion.div
            key="tab-overview"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start"
          >
            {/* Left: Clear Hisab Board */}
            <div className="lg:col-span-7">
              <ClearHisabBoard
                onQuickSettle={handleQuickSettle}
                onPayUPI={(debt) => setUpiModalDebt(debt)}
                onRemindWhatsApp={(debt) => setWhatsappReminderDebt(debt)}
                onNavigateToTab={setActiveTab}
              />
            </div>

            {/* Right: Compact Recent Activity */}
            <div className="lg:col-span-5 rk-card p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-white/[0.07]">
                <h3 className={`text-xs sm:text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Recent Activity
                </h3>
                <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-[11px] font-semibold">
                  {([
                    { id: 'all', label: 'All' },
                    { id: 'i_paid', label: 'Paid' },
                    { id: 'i_shared', label: 'Share' },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActivityFilter(tab.id)}
                      className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                        activityFilter === tab.id
                          ? 'bg-white dark:bg-[#18251F] text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {myActivityItems.length === 0 ? (
                <div className="py-7 px-3 text-center space-y-2.5">
                  <div
                    className={`w-10 h-10 rounded-2xl mx-auto flex items-center justify-center ${
                      isDark ? 'bg-white/[0.05] text-slate-400' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <Receipt className="w-5 h-5" />
                  </div>
                  <div>
                    <p className={`text-xs font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      No transactions yet
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Add your first bill to start tracking splits.
                    </p>
                  </div>
                  {room?.status !== 'closed' && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('medium');
                        setIsExpenseModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[11.5px] font-bold text-white cursor-pointer transition-transform active:scale-95"
                      style={{ background: 'var(--rk-gradient)' }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add first expense</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06] max-h-[248px] overflow-y-auto pr-0.5">
                  {myActivityItems.map((item) => {
                    const isExpense = item.type === 'expense';
                    const isMePayer = item.isPayerMe;
                    const myShare = item.mySharePaise || 0;
                    const amountVal = isExpense
                      ? isMePayer
                        ? item.amountPaise - myShare
                        : -myShare
                      : isMePayer
                      ? item.amountPaise
                      : -item.amountPaise;

                    return (
                      <div key={`${item.type}_${item.id}`} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className={`text-xs font-semibold block truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {item.title}
                          </span>
                          <span className="text-[10.5px] text-slate-500 dark:text-slate-400 block truncate">
                            {item.date} · {isExpense ? (isMePayer ? 'You paid' : item.payerName.split(' ')[0]) : 'Settled'}
                          </span>
                        </div>
                        <span
                          className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
                            amountVal >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {maskMoney(amountVal, true)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => handleNavigate('khata')}
                className="w-full text-center text-[11px] font-bold pt-1 cursor-pointer hover:underline"
                style={{ color: 'var(--rk-accent)' }}
              >
                Open Full Expense Ledger →
              </button>
            </div>
          </motion.div>
        )}

        {cockpitTab === 'analytics' && (
          <motion.div
            key="tab-analytics"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start"
          >
            <div className="lg:col-span-7">
              <SpendingAnalyticsCard
                onNavigateToTab={setActiveTab}
                filteredExpenses={filteredExpenses}
                dateLabel={dateRangeLabel}
              />
            </div>
            <div className="lg:col-span-5">
              <MonthlySummaryCard onNavigateToTab={handleNavigate} />
            </div>
          </motion.div>
        )}

        {cockpitTab === 'insights' && (
          <motion.div
            key="tab-insights"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="space-y-3"
          >
            {/* Compact Date Filter */}
            <div className="rk-card px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Calendar className="w-3.5 h-3.5" style={{ color: 'var(--rk-accent)' }} />
                <span>{dateRangeLabel}</span>
                <span className="text-slate-400 font-normal">· {filteredExpenses.length} bills</span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {([
                  { id: 'today', label: 'Today' },
                  { id: 'week', label: '7D' },
                  { id: 'month', label: 'Month' },
                  { id: 'all', label: 'All' },
                  { id: 'custom', label: 'Custom' },
                ] as Array<{ id: DateRangeFilter; label: string }>).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDateRange(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      dateRange === opt.id
                        ? 'bg-emerald-600 text-white'
                        : isDark
                        ? 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {dateRange === 'custom' && (
                <div className="w-full flex items-center gap-2 pt-1 flex-wrap">
                  <input type="date" value={customStartDate} onChange={(e) => setCustomStartDate(e.target.value)} className={`px-2 py-1 rounded-lg border text-xs font-mono ${isDark ? 'bg-black/30 border-white/15 text-white' : 'bg-white border-slate-200'}`} />
                  <span className="text-xs text-slate-400">to</span>
                  <input type="date" value={customEndDate} onChange={(e) => setCustomEndDate(e.target.value)} className={`px-2 py-1 rounded-lg border text-xs font-mono ${isDark ? 'bg-black/30 border-white/15 text-white' : 'bg-white border-slate-200'}`} />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
              <div className="lg:col-span-6 rk-card p-4 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-200/70 dark:border-white/[0.07]">
                  <TrendingUp className="w-4 h-4" style={{ color: 'var(--rk-accent)' }} />
                  <h4 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Room Snapshot</h4>
                </div>
                <div className="grid grid-cols-2 divide-x divide-y divide-slate-200/70 dark:divide-white/[0.07]">
                  <div className="pr-3 pb-3">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Top Category</span>
                    <span className={`text-sm font-bold block truncate mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {roomInsights.topCategory ? `${roomInsights.topCategory.name} (${roomInsights.topCategory.percent}%)` : '—'}
                    </span>
                  </div>
                  <div className="pl-3 pb-3">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Top Contributor</span>
                    <span className={`text-sm font-bold block truncate mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {roomInsights.topContributor ? `${roomInsights.topContributor.name} (${roomInsights.topContributor.percent}%)` : '—'}
                    </span>
                  </div>
                  <div className="pr-3 pt-3">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Daily Average</span>
                    <span className="text-sm font-mono font-bold tabular-nums block mt-0.5" style={{ color: 'var(--rk-accent)' }}>
                      {hideAmounts ? '₹••••' : `${formatINR(roomInsights.dailyBurnPaise)}/day`}
                    </span>
                  </div>
                  <div className="pl-3 pt-3">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Cleared Ratio</span>
                    <span className="text-sm font-mono font-bold tabular-nums text-emerald-500 block mt-0.5">
                      {roomInsights.settlementRatio}% settled
                    </span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <SmartInsightsCard onNavigateToTab={handleNavigate} />
              </div>
            </div>
          </motion.div>
        )}

        {cockpitTab === 'shortcuts' && (
          <motion.div
            key="tab-shortcuts"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {quickServices.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className="rk-card rk-card-interactive p-3 flex items-center gap-2.5 text-left cursor-pointer relative group"
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${item.tone}`}>
                      <Icon className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className={`text-xs font-bold block truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {item.label}
                      </span>
                      <span className="text-[10.5px] text-slate-500 dark:text-slate-400 block truncate">
                        {item.subtitle}
                      </span>
                    </div>
                    {item.badge ? (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Compact Utility Strip */}
            <div className="rk-card px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold">
                <Palette className="w-4 h-4" style={{ color: 'var(--rk-accent)' }} />
                <span>App Controls</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {onOpenBiometricSettings && (
                  <button type="button" onClick={onOpenBiometricSettings} className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/12 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-slate-500/10">
                    <Fingerprint className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{isBiometricLockActive ? 'Lock On' : 'Lock'}</span>
                  </button>
                )}
                {onCheckUpdates && (
                  <button type="button" onClick={onCheckUpdates} className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/12 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-slate-500/10">
                    <RefreshCw className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{hasUpdateBadge ? 'Update!' : 'Updates'}</span>
                  </button>
                )}
                {onInstallApk && (
                  <button type="button" onClick={onInstallApk} className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/12 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-slate-500/10">
                    <Download className="w-3.5 h-3.5 text-sky-500" />
                    <span>APK</span>
                  </button>
                )}
                {onOpenTour && (
                  <button type="button" onClick={onOpenTour} className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/12 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-slate-500/10">
                    <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--rk-accent)' }} />
                    <span>Tour</span>
                  </button>
                )}
                {onOpenPublicPage && (
                  <button type="button" onClick={() => onOpenPublicPage('support')} className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/12 text-[11px] font-semibold cursor-pointer hover:bg-slate-500/10">
                    Help
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleNavigate('settings')}
                  style={{ background: 'var(--rk-gradient)' }}
                  className="px-3 py-1.5 rounded-xl text-[11px] font-bold text-white cursor-pointer"
                >
                  Settings →
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals */}
      {isExpenseModalOpen && (
        <ExpenseModal
          isOpen={isExpenseModalOpen}
          onClose={() => setIsExpenseModalOpen(false)}
          onSuccess={(msg) => onNotifySuccess(msg)}
          onError={(err) => onNotifyError(err)}
        />
      )}

      {isSettlementModalOpen && (
        <SettlementModal
          isOpen={isSettlementModalOpen}
          onClose={() => {
            setIsSettlementModalOpen(false);
            setPrefilledDebt(null);
          }}
          prefill={
            prefilledDebt
              ? {
                  fromUid: prefilledDebt.fromUid,
                  toUid: prefilledDebt.toUid,
                  amountPaise: prefilledDebt.amountPaise,
                }
              : null
          }
          onSuccess={(msg) => onNotifySuccess(msg)}
          onError={(err) => onNotifyError(err)}
        />
      )}

      {isAddMemberModalOpen && (
        <AddMemberModal
          isOpen={isAddMemberModalOpen}
          onClose={() => setIsAddMemberModalOpen(false)}
          onSuccess={(msg) => onNotifySuccess(msg)}
          onError={(err) => onNotifyError(err)}
        />
      )}

      {upiModalDebt && (
        <UPIQRCodeModal
          isOpen={Boolean(upiModalDebt)}
          onClose={() => setUpiModalDebt(null)}
          payeeName={upiModalDebt.toName}
          payeeUpiId={members.find((m) => m.uid === upiModalDebt.toUid)?.upiId}
          amountPaise={upiModalDebt.amountPaise}
          onRecordSettlement={() => {
            const debt = upiModalDebt;
            setUpiModalDebt(null);
            handleQuickSettle(debt);
          }}
          onMarkPaidAndNotify={async () => {
            if (!roomId || !myUid || !upiModalDebt) return;
            try {
              await settlementService.addSettlement(
                roomId,
                {
                  fromUid: upiModalDebt.fromUid,
                  fromName: upiModalDebt.fromName,
                  toUid: upiModalDebt.toUid,
                  toName: upiModalDebt.toName,
                  amountPaise: upiModalDebt.amountPaise,
                  date: todayStr,
                  note: 'Paid via Smart UPI',
                },
                myUid
              );
              await messengerService.sendTextMessage(roomId, {
                threadId: ROOM_THREAD_ID,
                senderUid: myUid,
                senderName: myName,
                senderPhotoURL: userProfile?.photoURL || currentUser?.photoURL || undefined,
                text: `✅ ${upiModalDebt.fromName} paid ${formatINR(upiModalDebt.amountPaise)} to ${upiModalDebt.toName} via UPI — recorded & notified!`,
              });
              triggerHaptic('success');
              onNotifySuccess(`Payment recorded & notified in Room Chat!`);
            } catch (err: any) {
              onNotifyError(err?.message || 'Failed to record payment');
            }
          }}
        />
      )}

      {whatsappReminderDebt && (
        <WhatsAppReminderModal
          isOpen={Boolean(whatsappReminderDebt)}
          onClose={() => setWhatsappReminderDebt(null)}
          debtorName={whatsappReminderDebt.fromName}
          creditorName={whatsappReminderDebt.toName}
          amountPaise={whatsappReminderDebt.amountPaise}
          creditorUpiId={members.find((m) => m.uid === whatsappReminderDebt.toUid)?.upiId}
          roomName={room?.name || 'Shared Living'}
        />
      )}

      {isAvatarModalOpen && (
        <EditAvatarModal
          isOpen={isAvatarModalOpen}
          onClose={() => setIsAvatarModalOpen(false)}
          roomId={roomId}
          member={{
            uid: myUid,
            name: myName,
            email: currentUser?.email || '',
            role: isAdmin ? 'admin' : 'member',
            joinedAt: new Date().toISOString(),
            photoURL: userProfile?.photoURL || currentUser?.photoURL || undefined,
          }}
          onSuccess={(msg) => onNotifySuccess(msg)}
          onError={(err) => onNotifyError(err)}
        />
      )}

      {isQRModalOpen && (
        <RoomInviteQRCodeModal
          isOpen={isQRModalOpen}
          onClose={() => setIsQRModalOpen(false)}
          onNotifySuccess={onNotifySuccess}
          onNotifyError={onNotifyError}
        />
      )}
    </div>
  );
};
