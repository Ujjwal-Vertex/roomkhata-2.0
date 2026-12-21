import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useAdmin } from '../../context/AdminContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { triggerHaptic } from '../../lib/haptics';
import { AnimatedRupee } from '../common/AnimatedRupee';
import { SummaryCards } from './SummaryCard';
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
import { StoriesTray } from '../stories/StoriesTray';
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

type ActivityFilter = 'all' | 'i_paid' | 'i_shared' | 'payments';
type DateRangeFilter = 'today' | 'week' | 'month' | 'all' | 'custom';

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
  const { isDark, dashboardPrefs } = useTheme();
  const { appConfig } = useAdmin();
  const { budgetSettings, saveBudgetSettings } = useSubscription();
  const flags = appConfig.featureFlags;

  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isSettlementModalOpen, setIsSettlementModalOpen] = useState(false);
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [prefilledDebt, setPrefilledDebt] = useState<DebtRelation | null>(null);
  const [upiModalDebt, setUpiModalDebt] = useState<DebtRelation | null>(null);
  const [whatsappReminderDebt, setWhatsappReminderDebt] = useState<DebtRelation | null>(null);

  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [dateRange, setDateRange] = useState<DateRangeFilter>('all');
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
    if (!roomId) {
      setRoomMessages([]);
      return;
    }
    const unsub = messengerService.subscribeMessages(
      roomId,
      (list) => setRoomMessages(list),
      () => {}
    );
    return () => unsub();
  }, [roomId]);

  const todayStr = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  }, []);

  const todayAttendance = useMemo(() => {
    if (!myUid) return undefined;
    return attendanceRecords.find((r) => r.memberUid === myUid && r.date === todayStr);
  }, [attendanceRecords, myUid, todayStr]);

  const todayMess = useMemo(() => {
    if (!myUid) return undefined;
    return messAttendanceRecords.find((r) => r.memberUid === myUid && r.date === todayStr);
  }, [messAttendanceRecords, myUid, todayStr]);

  const myNetBalancePaise = useMemo(() => {
    if (!myUid) return 0;
    return financialSummary.memberBalances.find((m) => m.uid === myUid)?.netBalancePaise ?? 0;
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
    } catch (err: any) {
      console.error('PDF export error:', err);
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
    } catch (err: any) {
      console.error('Excel export error:', err);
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
      return { dateStartStr: start, dateEndStr: todayStr, dateRangeLabel: 'Last 7 Days', activeWindowDays: 7 };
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
        dateRangeLabel: start || end ? `${start || '...'} → ${end || '...'}` : 'Custom Range',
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

    filteredExpenses.forEach((e) => {
      const isPayerMe = e.paidByUid === myUid;
      const mySplit = e.splitDetails?.find((d) => d.uid === myUid);
      const isParticipant = Boolean(mySplit) || (Array.isArray(e.splitBetween) && e.splitBetween.includes(myUid));

      if (!isPayerMe && !isParticipant) return;
      if (activityFilter === 'i_paid' && !isPayerMe) return;
      if (activityFilter === 'i_shared' && (!isParticipant || isPayerMe)) return;
      if (activityFilter === 'payments') return;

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

    filteredSettlements.forEach((s) => {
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
        title: `Payment: ${s.fromName} → ${s.toName}`,
        amountPaise: s.amountPaise,
        payerName: s.fromName,
        isPayerMe: isFromMe,
      });
    });

    combined.sort((a, b) => b.timestamp - a.timestamp);
    return combined.slice(0, 6);
  }, [filteredExpenses, filteredSettlements, activityFilter, myUid]);

  const quickServices = useMemo(() => {
    const list: Array<{
      id: string;
      label: string;
      subtitle: string;
      icon: React.ComponentType<{ className?: string }>;
      tone: string;
      badge?: number;
    }> = [
      {
        id: 'khata',
        label: 'Expenses',
        subtitle: 'Shared bills',
        icon: Receipt,
        tone: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
      },
      {
        id: 'settlements',
        label: 'Settle Up',
        subtitle: 'Pay or remind',
        icon: ArrowLeftRight,
        tone: 'bg-teal-500/12 text-teal-600 dark:text-teal-400',
      },
    ];

    if (flags.enableMessenger !== false) {
      list.push({
        id: 'messenger',
        label: 'Messenger',
        subtitle: 'Chat & AI',
        icon: MessageCircle,
        tone: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
        badge: chatSummary.unreadCount > 0 ? chatSummary.unreadCount : undefined,
      });
    }
    if (flags.enablePersonalDues !== false) {
      list.push({
        id: 'personal_dues',
        label: '1-on-1 Dues',
        subtitle: 'Private loans',
        icon: Lock,
        tone: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
      });
    }
    if (flags.enableGrocery !== false) {
      list.push({
        id: 'grocery',
        label: 'Groceries',
        subtitle: 'Room ration',
        icon: ShoppingCart,
        tone: 'bg-lime-500/15 text-lime-700 dark:text-lime-400',
      });
    }
    if (flags.enableNotices !== false) {
      list.push({
        id: 'notices',
        label: 'Notices',
        subtitle: 'Pinned notes',
        icon: Pin,
        tone: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
      });
    }
    if (flags.enableJobRegular !== false) {
      list.push({
        id: 'job',
        label: 'Job & Shifts',
        subtitle: 'Hours & salary',
        icon: Briefcase,
        tone: 'bg-blue-500/12 text-blue-600 dark:text-blue-400',
      });
    }
    if (flags.enableMess !== false) {
      list.push({
        id: 'mess',
        label: 'Mess Log',
        subtitle: 'Daily meals',
        icon: Utensils,
        tone: 'bg-orange-500/12 text-orange-600 dark:text-orange-400',
      });
    }
    if (flags.enableReports !== false) {
      list.push({
        id: 'reports',
        label: 'Statements',
        subtitle: 'PDF & Excel',
        icon: BarChart3,
        tone: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
      });
    }
    list.push({
      id: 'members',
      label: 'Members',
      subtitle: `${members.length} roommates`,
      icon: Users,
      tone: 'bg-slate-500/12 text-slate-600 dark:text-slate-300',
    });

    return list.slice(0, 8);
  }, [flags, chatSummary.unreadCount, members.length]);

  return (
    <div className="space-y-5">
      {/* 1. Stories Tray */}
      {flags.enableStories !== false && (
        <StoriesTray
          onOpenMessenger={() => setActiveTab('messenger')}
          onNotifySuccess={onNotifySuccess}
          onNotifyError={onNotifyError}
        />
      )}

      {/* 2. Calm Focal Hero + Dominant Net Balance Card */}
      <div>
        <div className="rk-hero-band rounded-[26px] px-4 pt-5 pb-12 sm:px-6 sm:pt-6 sm:pb-14 text-white relative">
          <div className="relative z-[1] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="shrink-0 ring-2 ring-white/25 rounded-2xl">
                <MemberAvatar
                  name={myName}
                  photoURL={userProfile?.photoURL || currentUser?.photoURL}
                  size="md"
                  isEditable
                  onEdit={() => {
                    triggerHaptic('light');
                    setIsAvatarModalOpen(true);
                  }}
                />
              </div>

              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate text-white">
                  Hi, {myName.split(' ')[0]}
                </h1>
                <div className="flex items-center gap-2 text-xs sm:text-[13px] text-white/85 mt-0.5 flex-wrap">
                  <span className="font-semibold text-white">{room?.name || 'Shared Living'}</span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={handleCopyRoomId}
                    className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer font-mono"
                    title="Copy Room ID"
                  >
                    <span>{roomId}</span>
                    <AnimatePresence mode="wait" initial={false}>
                      {copiedRoomId ? (
                        <motion.span
                          key="copied-check"
                          initial={{ scale: 0.5, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.5, opacity: 0 }}
                          transition={{ duration: 0.16 }}
                          className="inline-flex"
                        >
                          <Check className="w-3.5 h-3.5 text-emerald-300" />
                        </motion.span>
                      ) : (
                        <motion.span
                          key="copy-icon"
                          initial={{ scale: 0.8, opacity: 0 }}
                          animate={{ scale: 1, opacity: 0.85 }}
                          exit={{ scale: 0.8, opacity: 0 }}
                          transition={{ duration: 0.14 }}
                          className="inline-flex"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </button>
                  <span aria-hidden="true">·</span>
                  <span>{members.length} Members</span>
                </div>
              </div>
            </div>

            {/* Clean, uncrowded header actions */}
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('medium');
                  setIsQRModalOpen(true);
                }}
                className="flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/14 hover:bg-white/22 border border-white/15 text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <QrCode className="w-4 h-4" />
                <span>Room QR</span>
              </button>

              {isAdmin && remainingSeats > 0 && room?.status !== 'closed' && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('medium');
                    setIsAddMemberModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/14 hover:bg-white/22 border border-white/15 text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4 text-amber-300" />
                  <span>Invite ({remainingSeats})</span>
                </button>
              )}

              {/* Export Dropdown */}
              <div ref={exportMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsExportMenuOpen((v) => !v)}
                  className="flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/14 hover:bg-white/22 border border-white/15 text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>{isExportingPDF ? 'Exporting...' : 'Export'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 opacity-80 transition-transform duration-150 ${
                      isExportMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence>
                  {isExportMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.96 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className={`absolute right-0 mt-2 w-48 rounded-2xl border shadow-xl p-1.5 z-50 origin-top-right ${
                        isDark ? 'bg-[#121B17] border-white/15 text-white' : 'bg-white border-slate-200 text-slate-900'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={handleExportPDF}
                        disabled={isExportingPDF}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-left cursor-pointer transition-colors ${
                          isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
                        }`}
                      >
                        <FileDown className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>PDF Statement</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportExcel}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-left cursor-pointer transition-colors ${
                          isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
                        }`}
                      >
                        <FileSpreadsheet className="w-4 h-4 text-sky-500 shrink-0" />
                        <span>Excel Backup (.xls)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleShareHisabCard}
                        disabled={isSharingHisabCard}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-left cursor-pointer transition-colors ${
                          isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
                        }`}
                      >
                        <ImageDown className="w-4 h-4 text-amber-500 shrink-0" />
                        <span>{isSharingHisabCard ? 'Creating Card...' : 'Hisab Share Card'}</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        {/* Dominant Focal Balance Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10 -mt-7 mx-1.5 sm:mx-4 rk-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5"
        >
          <div className="flex items-center gap-4 min-w-0 flex-1">
            {/* Circular Settlement Progress Ring */}
            <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
              <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                <circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  stroke={isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.08)'}
                  strokeWidth="5"
                />
                <motion.circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  stroke={myNetBalancePaise < 0 ? '#F43F5E' : '#10B981'}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={163.36}
                  initial={{ strokeDashoffset: 163.36 }}
                  animate={{ strokeDashoffset: 163.36 * (1 - roomInsights.settlementRatio / 100) }}
                  transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                />
              </svg>
              <span className={`absolute text-xs font-extrabold font-mono tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {roomInsights.settlementRatio}%
              </span>
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-slate-500 dark:text-[#8FB3A2]">
                  Your Net Room Balance
                </span>
                <span className="text-slate-400">·</span>
                <span
                  className={`text-xs font-bold ${
                    myNetBalancePaise > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : myNetBalancePaise < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {myNetBalancePaise > 0 ? 'Owed to you' : myNetBalancePaise < 0 ? 'You owe' : 'All settled'}
                </span>
              </div>

              <p
                className={`text-2xl sm:text-3xl font-extrabold font-mono tabular-nums leading-tight ${
                  myNetBalancePaise > 0
                    ? 'text-emerald-600 dark:text-[#4EE29A]'
                    : myNetBalancePaise < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : isDark
                    ? 'text-white'
                    : 'text-slate-900'
                }`}
              >
                <AnimatedRupee paise={myNetBalancePaise} showSign />
              </p>

              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {financialSummary.debtRelations.length === 0
                  ? 'No pending settlements in room'
                  : `${financialSummary.debtRelations.length} pending roommate ${
                      financialSummary.debtRelations.length === 1 ? 'settlement' : 'settlements'
                    }`}
              </p>
            </div>
          </div>

          {/* 2 Generous, Unmistakable Primary Buttons */}
          {room?.status !== 'closed' && (
            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  triggerHaptic('medium');
                  setPrefilledDebt(null);
                  setIsSettlementModalOpen(true);
                }}
                className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  isDark
                    ? 'border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-white'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-900'
                }`}
              >
                <ArrowLeftRight className="w-4 h-4" />
                <span>Settle Up</span>
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  triggerHaptic('medium');
                  setIsExpenseModalOpen(true);
                }}
                style={{ background: 'var(--rk-gradient)' }}
                className="min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Add Expense</span>
              </motion.button>
            </div>
          )}
        </motion.div>
      </div>

      {/* 3. Easy Quick Actions Grid (Readable 2x4 on mobile, 4x2 on desktop) */}
      {dashboardPrefs.showQuickShortcuts && (
        <section aria-label="Quick Services" className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Quick Shortcuts
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">Tap to open</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            {quickServices.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: idx * 0.03, ease: [0.16, 1, 0.3, 1] }}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => handleNavigate(item.id)}
                  className="rk-card rk-card-interactive p-3.5 flex items-center gap-3 text-left cursor-pointer relative min-h-[72px] group"
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${item.tone}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className={`text-[13px] font-bold block truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {item.label}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block truncate">
                      {item.subtitle}
                    </span>
                  </div>
                  {item.badge ? (
                    <motion.span
                      initial={{ scale: 0.6 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                      className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-xs font-bold flex items-center justify-center tabular-nums shrink-0"
                    >
                      {item.badge > 99 ? '99+' : item.badge}
                    </motion.span>
                  ) : null}
                </motion.button>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. 4 Distinct Financial Summary Cards */}
      <SummaryCards onNavigateToTab={handleNavigate} />

      {/* 5. Unified Today Pulse + Monthly Budget Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Today Pulse: Shift · Mess · Chat */}
        <div className="lg:col-span-7 rk-card overflow-hidden grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/75 dark:divide-white/[0.08]">
          <button
            type="button"
            onClick={() => handleNavigate('job')}
            className="p-4 text-left transition-colors hover:bg-emerald-500/[0.05] cursor-pointer flex items-center gap-3 min-w-0"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Clock className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                Today&apos;s Shift
              </span>
              <span
                className={`text-sm font-bold font-mono tabular-nums block truncate ${
                  todayAttendance?.status === 'P'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : todayAttendance?.status === 'A'
                    ? 'text-rose-600 dark:text-rose-400'
                    : isDark
                    ? 'text-white'
                    : 'text-slate-900'
                }`}
              >
                {todayAttendance
                  ? todayAttendance.status === 'P'
                    ? `${todayAttendance.workingHours}h · ${formatINR(todayAttendance.totalSalaryPaise)}`
                    : todayAttendance.status === 'A'
                    ? 'Absent'
                    : todayAttendance.status === 'WO'
                    ? 'Weekly Off'
                    : 'Leave'
                  : 'Not logged'}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('mess')}
            className="p-4 text-left transition-colors hover:bg-amber-500/[0.05] cursor-pointer flex items-center gap-3 min-w-0"
          >
            <div className="w-9 h-9 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Utensils className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                Today&apos;s Mess
              </span>
              <span
                className={`text-sm font-bold block truncate ${
                  todayMess?.status === 'P'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : todayMess?.status === 'A'
                    ? 'text-rose-600 dark:text-rose-400'
                    : todayMess?.status === 'FAST'
                    ? 'text-amber-600 dark:text-amber-400'
                    : isDark
                    ? 'text-white'
                    : 'text-slate-900'
                }`}
              >
                {todayMess
                  ? todayMess.status === 'P'
                    ? 'Khana Khaya'
                    : todayMess.status === 'A'
                    ? 'Khana Band'
                    : 'Vrat / Fast'
                  : 'Tap to mark'}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('messenger')}
            className="p-4 text-left transition-colors hover:bg-sky-500/[0.05] cursor-pointer flex items-center gap-3 min-w-0"
          >
            <div className="w-9 h-9 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <MessageCircle className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                Room Chat
              </span>
              <span
                className={`text-sm font-bold block truncate ${
                  chatSummary.unreadCount > 0
                    ? 'text-sky-600 dark:text-sky-400'
                    : isDark
                    ? 'text-white'
                    : 'text-slate-900'
                }`}
              >
                {chatSummary.unreadCount > 0
                  ? `${chatSummary.unreadCount} unread`
                  : chatSummary.latest
                  ? `${chatSummary.latest.senderName.split(' ')[0]}: ${
                      chatSummary.latest.text ||
                      (chatSummary.latest.mediaType === 'voice' ? 'Voice note' : chatSummary.latest.mediaType)
                    }`
                  : 'Say hi'}
              </span>
            </div>
          </button>
        </div>

        {/* Monthly Budget Limit */}
        <div className="lg:col-span-5 rk-card p-4 flex flex-col justify-center space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Gauge className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className={`text-xs font-bold block ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Monthly Room Budget
                </span>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                  {formatINR(currentMonthSpendPaise)} / ₹{budgetSettings.monthlyBudgetINR.toLocaleString('en-IN')} ({budgetPct}%)
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsEditingBudget((v) => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
                isDark
                  ? 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-200'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{isEditingBudget ? 'Done' : 'Edit'}</span>
            </button>
          </div>

          <div className="h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <motion.div
              className={`h-full rounded-full origin-left ${
                currentMonthSpendPaise > budgetCapPaise ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: budgetPct / 100 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>

          <AnimatePresence>
            {isEditingBudget && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="pt-2 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center gap-2"
              >
                <label htmlFor="dashboard-budget-cap" className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Limit (₹):
                </label>
                <input
                  id="dashboard-budget-cap"
                  type="number"
                  min={500}
                  step={500}
                  value={budgetInputINR}
                  onChange={(e) => setBudgetInputINR(e.target.value)}
                  className={`w-28 px-2.5 py-1.5 rounded-lg border text-xs font-mono font-bold focus:outline-none ${
                    isDark ? 'bg-black/30 border-white/15 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
                <button
                  type="button"
                  onClick={handleSaveBudget}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                >
                  Save
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* 6. Dual-Pane Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 space-y-4">
          <ClearHisabBoard
            onQuickSettle={handleQuickSettle}
            onPayUPI={(debt) => setUpiModalDebt(debt)}
            onRemindWhatsApp={(debt) => setWhatsappReminderDebt(debt)}
            onNavigateToTab={setActiveTab}
          />

          <MonthlySummaryCard onNavigateToTab={handleNavigate} />
        </div>

        <div className="lg:col-span-5 space-y-4">
          {/* Date Range Filter */}
          <div className="rk-card p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 shrink-0" style={{ color: 'var(--rk-accent)' }} />
                <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Activity Timeframe
                </span>
              </div>
              {dateRange !== 'all' && (
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {filteredExpenses.length} bills · {formatINR(roomInsights.totalFilteredPaise)}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { id: 'today', label: 'Today' },
                { id: 'week', label: '7 Days' },
                { id: 'month', label: 'Month' },
                { id: 'all', label: 'All Time' },
                { id: 'custom', label: 'Custom' },
              ] as Array<{ id: DateRangeFilter; label: string }>).map((opt) => {
                const active = dateRange === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setDateRange(opt.id);
                    }}
                    className={`relative px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'shadow-2xs'
                        : isDark
                        ? 'bg-white/[0.05] text-slate-300 hover:text-white'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="dashboardTimeframePill"
                        transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                        style={{ background: 'var(--rk-pill-active-bg)' }}
                        className="absolute inset-0 rounded-xl"
                      />
                    )}
                    <span
                      className="relative z-10"
                      style={active ? { color: 'var(--rk-pill-active-text)' } : undefined}
                    >
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <AnimatePresence>
              {dateRange === 'custom' && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="flex items-center gap-2 pt-1 flex-wrap"
                >
                  <input
                    type="date"
                    aria-label="Start date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono ${
                      isDark ? 'bg-white/[0.05] border-white/[0.12] text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <input
                    type="date"
                    aria-label="End date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono ${
                      isDark ? 'bg-white/[0.05] border-white/[0.12] text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Room Insights (Clean 2x2 hairline grid without nested box clutter) */}
          {dashboardPrefs.showInsights && (
            <div className="rk-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-white/[0.08]">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 shrink-0" style={{ color: 'var(--rk-accent)' }} />
                  <h4 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Room Insights
                  </h4>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">{dateRangeLabel}</span>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Top Category</span>
                  <span className={`text-sm font-bold block truncate mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {roomInsights.topCategory
                      ? `${roomInsights.topCategory.name} (${roomInsights.topCategory.percent}%)`
                      : 'No spend'}
                  </span>
                </div>

                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Top Contributor</span>
                  <span className={`text-sm font-bold block truncate mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {roomInsights.topContributor
                      ? `${roomInsights.topContributor.name} (${roomInsights.topContributor.percent}%)`
                      : '—'}
                  </span>
                </div>

                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Daily Average</span>
                  <span className="text-sm font-mono font-bold tabular-nums block mt-0.5" style={{ color: 'var(--rk-accent)' }}>
                    {formatINR(roomInsights.dailyBurnPaise)}/day
                  </span>
                </div>

                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Settled Ratio</span>
                  <span className="text-sm font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 block mt-0.5">
                    {roomInsights.settlementRatio}% cleared
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Recent Activity Feed */}
          {dashboardPrefs.showTimeline && (
            <div className="rk-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-white/[0.08]">
                <h4 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Recent Activity
                </h4>

                <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-white/[0.05] text-xs font-semibold">
                  {([
                    { id: 'all', label: 'All' },
                    { id: 'i_paid', label: 'Paid' },
                    { id: 'i_shared', label: 'Share' },
                  ] as const).map((tab) => {
                    const isActive = activityFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActivityFilter(tab.id)}
                        className={`relative px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                          isActive
                            ? 'text-slate-900 dark:text-white'
                            : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="dashboardActivityPill"
                            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                            className="absolute inset-0 rounded-lg bg-white dark:bg-[#17211C] shadow-2xs"
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {myActivityItems.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                  No transactions in {dateRangeLabel}.
                </p>
              ) : (
                <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] max-h-64 overflow-y-auto">
                  {myActivityItems.map((item) => {
                    const isExpense = item.type === 'expense';
                    const isMePayer = item.isPayerMe;
                    const myShare = item.mySharePaise || 0;
                    const othersShare = isMePayer ? item.amountPaise - myShare : 0;

                    return (
                      <div
                        key={`${item.type}_${item.id}`}
                        className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className={`font-semibold text-[13px] block truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {item.title}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 block truncate">
                            {item.date} · {isExpense ? (isMePayer ? 'You paid' : `Paid by ${item.payerName}`) : 'Settlement'}
                          </span>
                        </div>

                        <div className="text-right shrink-0">
                          <span
                            className={`font-mono font-bold text-[13px] tabular-nums block ${
                              isExpense
                                ? isMePayer
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                                : isMePayer
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {isExpense
                              ? isMePayer
                                ? `+${formatINR(othersShare)}`
                                : `-${formatINR(myShare)}`
                              : isMePayer
                              ? `+${formatINR(item.amountPaise)}`
                              : `-${formatINR(item.amountPaise)}`}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 block">
                            {isExpense ? (isMePayer ? 'Receivable' : 'Your share') : 'Settled'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => handleNavigate('khata')}
                className="w-full text-center text-xs font-bold hover:underline pt-1 block cursor-pointer"
                style={{ color: 'var(--rk-accent)' }}
              >
                View Full Expense Ledger →
              </button>
            </div>
          )}

          <SmartInsightsCard onNavigateToTab={handleNavigate} />

          {dashboardPrefs.showAnalytics && (
            <SpendingAnalyticsCard
              onNavigateToTab={setActiveTab}
              filteredExpenses={filteredExpenses}
              dateLabel={dateRangeLabel}
            />
          )}
        </div>
      </div>

      {/* 7. Clean Compact Preferences Strip (links cleanly to Settings without duplicating huge bio/controls) */}
      <div className="rk-card p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--rk-accent-soft)', color: 'var(--rk-accent)' }}
          >
            <Palette className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <p className={`text-sm font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Themes, App Lock &amp; Support
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Customize appearance, text size, biometric lock, or check updates anytime
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {onOpenBiometricSettings && (
            <button
              type="button"
              onClick={onOpenBiometricSettings}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                isDark ? 'border-white/12 text-slate-200 hover:bg-white/[0.06]' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Fingerprint className="w-3.5 h-3.5 text-emerald-500" />
              <span>{isBiometricLockActive ? 'Lock On' : 'App Lock'}</span>
            </button>
          )}

          {onCheckUpdates && (
            <button
              type="button"
              onClick={onCheckUpdates}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                isDark ? 'border-white/12 text-slate-200 hover:bg-white/[0.06]' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-500" />
              <span>{hasUpdateBadge ? 'Update Ready' : 'Updates'}</span>
            </button>
          )}

          {onInstallApk && (
            <button
              type="button"
              onClick={onInstallApk}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                isDark ? 'border-white/12 text-slate-200 hover:bg-white/[0.06]' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Download className="w-3.5 h-3.5 text-sky-500" />
              <span>Install App</span>
            </button>
          )}

          {onOpenTour && (
            <button
              type="button"
              onClick={onOpenTour}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                isDark ? 'border-white/12 text-slate-200 hover:bg-white/[0.06]' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--rk-accent)' }} />
              <span>Tour</span>
            </button>
          )}

          {onOpenPublicPage && (
            <button
              type="button"
              onClick={() => onOpenPublicPage('support')}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                isDark ? 'border-white/12 text-slate-200 hover:bg-white/[0.06]' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Help
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNavigate('settings')}
            style={{ background: 'var(--rk-gradient)' }}
            className="min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer hover:opacity-95 transition-opacity"
          >
            All Settings →
          </button>
        </div>
      </div>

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
              console.error('Mark paid & notify error:', err);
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
