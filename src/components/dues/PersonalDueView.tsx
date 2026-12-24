import React, { useState, useMemo, useEffect } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { PersonalDue, DebtRelation } from '../../types';
import { personalDueService } from '../../services/personalDueService';
import {
  messengerService,
  getDmThreadId,
  ROOM_THREAD_ID,
} from '../../services/messengerService';
import { formatINR } from '../../lib/currency';
import { triggerHaptic } from '../../lib/haptics';
import { AddPersonalDueModal } from './AddPersonalDueModal';
import { RepayPersonalDueModal } from './RepayPersonalDueModal';
import { UPIQRCodeModal } from '../settlements/UPIQRCodeModal';
import { WhatsAppReminderModal } from '../settlements/WhatsAppReminderModal';
import { ConfirmModal } from '../common/ConfirmModal';
import { EmptyState } from '../common/EmptyState';
import {
  Lock,
  Plus,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  MessageCircle,
  QrCode,
  Trash2,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Info,
  Wallet,
  ShieldCheck,
  User,
} from 'lucide-react';

interface Props {
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
  onNotifyUndo?: (msg: string, onUndo: () => void) => void;
  quickActionNonce?: number;
}

type DueFilter = 'all_active' | 'my_lend' | 'my_borrow' | 'settled';

export const PersonalDueView: React.FC<Props> = ({
  onNotifySuccess,
  onNotifyError,
  onNotifyUndo,
  quickActionNonce,
}) => {
  const { room, roomId, members, personalDues, isAdmin } = useRoom();
  const { currentUser, userProfile } = useAuth();
  const { isDark } = useTheme();

  const [activeFilter, setActiveFilter] = useState<DueFilter>('all_active');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [repayingDue, setRepayingDue] = useState<PersonalDue | null>(null);
  const [deletingDue, setDeletingDue] = useState<PersonalDue | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [expandedDueId, setExpandedDueId] = useState<string | null>(null);

  // UPI modal
  const [upiModalInfo, setUpiModalInfo] = useState<{
    payeeName: string;
    payeeUpiId?: string;
    amountPaise: number;
    dueId: string;
  } | null>(null);

  const myUid = currentUser?.uid;

  useEffect(() => {
    if (quickActionNonce) {
      setIsAddModalOpen(true);
    }
  }, [quickActionNonce]);

  // Filtered dues
  const filteredDues = useMemo(() => {
    return personalDues.filter((due) => {
      const isSettled = due.status === 'settled';
      if (activeFilter === 'settled') return isSettled;

      // active filters
      if (isSettled) return false;
      if (activeFilter === 'my_lend') return due.lenderUid === myUid;
      if (activeFilter === 'my_borrow') return due.borrowerUid === myUid;
      return true; // all_active
    });
  }, [personalDues, activeFilter, myUid]);

  // Overall statistics
  const stats = useMemo(() => {
    let myToReceivePaise = 0;
    let myToPayPaise = 0;
    let totalActivePaise = 0;
    let activeCount = 0;
    let settledCount = 0;

    personalDues.forEach((due) => {
      if (due.status === 'settled') {
        settledCount++;
      } else {
        activeCount++;
        totalActivePaise += due.remainingPaise;
        if (due.lenderUid === myUid) {
          myToReceivePaise += due.remainingPaise;
        }
        if (due.borrowerUid === myUid) {
          myToPayPaise += due.remainingPaise;
        }
      }
    });

    return {
      myToReceivePaise,
      myToPayPaise,
      totalActivePaise,
      activeCount,
      settledCount,
    };
  }, [personalDues, myUid]);

  // Handle Mark Fully Settled
  const handleMarkSettled = async (due: PersonalDue) => {
    if (!roomId || !currentUser) return;
    try {
      await personalDueService.markAsSettled(roomId, due, currentUser.uid);
      onNotifySuccess(`Private loan settled: ${due.borrowerName} to ${due.lenderName}`);
    } catch (err: any) {
      console.error('Error marking settled:', err);
      onNotifyError(err.message || 'Failed to update settlement status.');
    }
  };

  // Handle Delete with optional Undo restore
  const handleConfirmDelete = async () => {
    if (!roomId || !deletingDue) return;
    const deleted = deletingDue;
    setIsDeleting(true);
    try {
      await personalDueService.deletePersonalDue(roomId, deleted.id);
      if (onNotifyUndo && currentUser) {
        onNotifyUndo(`Deleted loan "${deleted.reason}"`, () => {
          personalDueService
            .addPersonalDue(
              roomId,
              {
                lenderUid: deleted.lenderUid,
                lenderName: deleted.lenderName,
                borrowerUid: deleted.borrowerUid,
                borrowerName: deleted.borrowerName,
                amountPaise: deleted.amountPaise,
                reason: deleted.reason,
                date: deleted.date,
                dueDate: deleted.dueDate,
              },
              currentUser.uid
            )
            .then(() => {
              triggerHaptic('success');
              onNotifySuccess(`Restored loan "${deleted.reason}"`);
            })
            .catch(() => onNotifyError('Could not restore loan.'));
        });
      } else {
        onNotifySuccess('Private loan record deleted successfully.');
      }
      setDeletingDue(null);
    } catch (err: any) {
      console.error('Error deleting personal due:', err);
      onNotifyError(err.message || 'Failed to delete record.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Handle WhatsApp Reminder for personal due
  const handleRemindWhatsApp = (due: PersonalDue) => {
    const lender = members.find((m) => m.uid === due.lenderUid);
    const amountStr = (due.remainingPaise / 100).toLocaleString('en-IN');
    const text = `Hi ${due.borrowerName}, this is a gentle reminder regarding the private loan for "${due.reason}". There is a remaining balance of ₹${amountStr}. Please clear this when convenient.${
      lender?.upiId ? ` My UPI ID: ${lender.upiId}` : ''
    }\n\n- ${due.lenderName}`;

    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-500 border border-amber-500/20 shadow-md">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2
                className={`text-xl sm:text-2xl font-extrabold tracking-tight flex items-center gap-2 ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                <span>Private 1-on-1 Loans</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 font-mono">
                  Confidential
                </span>
              </h2>
              <p className={`text-xs sm:text-sm ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Direct peer loans between roommates that remain separate from shared room splits
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm shadow-lg shadow-amber-500/20 transition-all cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>+ Record Private Loan</span>
        </button>
      </div>

      {/* Info Explainer Banner */}
      <div
        className={`p-3.5 sm:p-4 rounded-2xl border flex items-start gap-3 ${
          isDark
            ? 'bg-gradient-to-r from-amber-500/10 via-slate-900 to-slate-900 border-amber-500/20 text-slate-300'
            : 'bg-amber-50/70 border-amber-200 text-slate-800'
        }`}
      >
        <Sparkles className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <p className="font-bold text-xs sm:text-sm">
            💡 Separate from Shared Room Ledger
          </p>
          <p className={isDark ? 'text-slate-400' : 'text-slate-600'}>
            When roommates lend personal cash, mobile recharges, or emergency funds directly to each other, records stay here. This prevents confusing the group rent, groceries, and utility splits!
          </p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* To Receive */}
        <div className="ios-glass-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>OWED TO YOU (RECEIVABLE)</span>
            <div className="p-1 rounded bg-emerald-500/10 text-emerald-500">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-1.5">
            {formatINR(stats.myToReceivePaise)}
          </p>
          <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            Money you lent to individual roommates
          </p>
        </div>

        {/* To Repay */}
        <div className="ios-glass-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>YOU OWE (PAYABLE)</span>
            <div className="p-1 rounded bg-rose-500/10 text-rose-500">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 font-mono tabular-nums mt-1.5">
            {formatINR(stats.myToPayPaise)}
          </p>
          <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            Money you borrowed from a roommate
          </p>
        </div>

        {/* Total Active Private Dues */}
        <div className="ios-glass-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>TOTAL ACTIVE PRIVATE DUES</span>
            <div className="p-1 rounded bg-amber-500/10 text-amber-500">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p
            className={`text-2xl font-extrabold font-mono tabular-nums mt-1.5 ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            {formatINR(stats.totalActivePaise)}
          </p>
          <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            {stats.activeCount} active · {stats.settledCount} completed
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveFilter('all_active')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
            activeFilter === 'all_active'
              ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
              : isDark
              ? 'bg-slate-800/80 text-slate-400 hover:text-white border border-slate-700/60'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200 shadow-sm'
          }`}
        >
          All Active ({stats.activeCount})
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('my_lend')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
            activeFilter === 'my_lend'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : isDark
              ? 'bg-slate-800/80 text-slate-400 hover:text-white border border-slate-700/60'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200 shadow-sm'
          }`}
        >
          Owed to Me 🟢
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('my_borrow')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
            activeFilter === 'my_borrow'
              ? 'bg-rose-600 text-white shadow-md shadow-rose-600/20'
              : isDark
              ? 'bg-slate-800/80 text-slate-400 hover:text-white border border-slate-700/60'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200 shadow-sm'
          }`}
        >
          I Owe 🔴
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('settled')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
            activeFilter === 'settled'
              ? 'bg-emerald-600 text-white shadow-sm'
              : isDark
              ? 'bg-[#171E2B] text-slate-400 hover:text-white border border-white/[0.08]'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200 shadow-xs'
          }`}
        >
          Settled History ({stats.settledCount})
        </button>
      </div>

      {/* Dues List */}
      <div className="space-y-3">
        {filteredDues.length === 0 ? (
          <EmptyState
            variant="dues"
            title={
              activeFilter === 'settled'
                ? 'No settled private loan history found'
                : 'No pending private loans recorded'
            }
            description="Record confidential 1-on-1 IOUs visible only to the lender and borrower."
            actionLabel={
              activeFilter !== 'settled' && room?.status !== 'closed'
                ? 'Record Private Loan'
                : undefined
            }
            onAction={
              activeFilter !== 'settled' && room?.status !== 'closed'
                ? () => {
                    triggerHaptic('medium');
                    setIsAddModalOpen(true);
                  }
                : undefined
            }
          />
        ) : (
          filteredDues.map((due) => {
            const isLenderMe = due.lenderUid === myUid;
            const isBorrowerMe = due.borrowerUid === myUid;
            const isSettled = due.status === 'settled';
            const percentPaid = Math.min(
              100,
              Math.round((due.repaidPaise / due.amountPaise) * 100) || 0
            );

            const isExpanded = expandedDueId === due.id;
            const lenderMember = members.find((m) => m.uid === due.lenderUid);

            return (
              <div
                key={due.id}
                className={`border rounded-[22px] backdrop-blur-2xl backdrop-saturate-180 p-4 sm:p-5 transition-all space-y-3 ${
                  isSettled
                    ? 'ios-glass-card opacity-80'
                    : isBorrowerMe
                    ? isDark
                      ? 'bg-[#121721]/65 border-rose-500/30 hover:border-rose-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
                      : 'bg-rose-50/55 border-rose-200 hover:border-rose-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]'
                    : isLenderMe
                    ? isDark
                      ? 'bg-[#121721]/65 border-emerald-500/30 hover:border-emerald-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
                      : 'bg-emerald-50/55 border-emerald-200 hover:border-emerald-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]'
                    : 'ios-glass-card'
                }`}
              >
                {/* Top Row: Parties & Status */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {/* Borrower (Who owes) */}
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-extrabold text-sm sm:text-base ${
                          isDark ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {due.borrowerName}
                      </span>
                      {isBorrowerMe && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 font-bold border border-rose-500/30">
                          YOU (Borrower)
                        </span>
                      )}
                    </div>

                    <div className="flex items-center text-slate-400">
                      <ArrowRight className="w-4 h-4 text-amber-500" />
                    </div>

                    {/* Lender (Who gave) */}
                    <div className="flex items-center gap-1.5">
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm sm:text-base">
                        {due.lenderName}
                      </span>
                      {isLenderMe && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-500/30">
                          YOU (Lender)
                        </span>
                      )}
                    </div>

                    {/* Status Badge */}
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        isSettled
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                          : due.repaidPaise > 0
                          ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                      }`}
                    >
                      {isSettled
                        ? 'Settled ✓'
                        : due.repaidPaise > 0
                        ? `Partially Paid (${percentPaid}%)`
                        : 'Pending'}
                    </span>
                  </div>

                  {/* Amounts */}
                  <div className="flex items-baseline gap-2">
                    <div>
                      <span className="text-[11px] text-slate-400 block sm:text-right">
                        Remaining Balance
                      </span>
                      <span
                        className={`text-lg sm:text-xl font-extrabold font-mono tabular-nums ${
                          isSettled
                            ? 'text-slate-400 line-through'
                            : isBorrowerMe
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {formatINR(due.remainingPaise)}
                      </span>
                    </div>

                    <span className="text-xs text-slate-400 font-mono tabular-nums">
                      / Total {formatINR(due.amountPaise)}
                    </span>
                  </div>
                </div>

                {/* Reason & Dates */}
                <div className="flex items-center gap-3 text-xs text-slate-400 flex-wrap">
                  <span
                    className={`px-2.5 py-0.5 rounded-md border font-medium ${
                      isDark
                        ? 'bg-slate-800 text-slate-300 border-slate-700/60'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    📌 {due.reason}
                  </span>

                  <span className="flex items-center gap-1 text-slate-400">
                    <Calendar className="w-3.5 h-3.5" />
                    Issued: {new Date(due.date).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}
                  </span>

                  {due.dueDate && (
                    <span className="text-amber-600 dark:text-amber-400 font-medium">
                      Due by: {new Date(due.dueDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}
                    </span>
                  )}
                </div>

                {/* Repayment Progress Bar */}
                {due.amountPaise > 0 && !isSettled && due.repaidPaise > 0 && (
                  <div className="space-y-1">
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 to-indigo-500 rounded-full transition-all"
                        style={{ width: `${percentPaid}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                      <span>Repaid: {formatINR(due.repaidPaise)}</span>
                      <span>{percentPaid}% cleared</span>
                    </div>
                  </div>
                )}

                {/* Actions Row */}
                <div
                  className={`flex items-center justify-between pt-2 border-t gap-2 flex-wrap ${
                    isDark ? 'border-slate-800/80' : 'border-slate-200/80'
                  }`}
                >
                  {/* Left: Repayment history toggle */}
                  {due.repayments && due.repayments.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setExpandedDueId(isExpanded ? null : due.id)}
                      className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <span>{due.repayments.length} Payments Recorded</span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">No partial repayments yet</span>
                  )}

                  {/* Right: Action Buttons */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {!isSettled && (
                      <>
                        {/* Repay / Partial Repayment */}
                        <button
                          type="button"
                          onClick={() => setRepayingDue(due)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Record Payment</span>
                        </button>

                        {/* Pay via UPI (if lender has UPI) */}
                        <button
                          type="button"
                          onClick={() => {
                            setUpiModalInfo({
                              payeeName: due.lenderName,
                              payeeUpiId: lenderMember?.upiId,
                              amountPaise: due.remainingPaise,
                              dueId: due.id,
                            });
                          }}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition-all cursor-pointer"
                          title="Pay via UPI QR"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>UPI QR</span>
                        </button>

                        {/* WhatsApp Remind */}
                        <button
                          type="button"
                          onClick={() => handleRemindWhatsApp(due)}
                          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                            isDark
                              ? 'bg-slate-800 hover:bg-slate-700 text-emerald-400 border-slate-700'
                              : 'bg-white hover:bg-slate-50 text-emerald-700 border-slate-200 shadow-sm'
                          }`}
                          title="Send WhatsApp reminder"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Remind</span>
                        </button>

                        {/* Quick Mark Full Settled */}
                        {(isLenderMe || isAdmin) && (
                          <button
                            type="button"
                            onClick={() => handleMarkSettled(due)}
                            className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all cursor-pointer"
                            title="Mark as completely settled"
                          >
                            Mark Settled
                          </button>
                        )}
                      </>
                    )}

                    {/* Delete Option */}
                    {(isLenderMe || isBorrowerMe || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => setDeletingDue(due)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-slate-800/40 transition-colors cursor-pointer"
                        title="Delete this record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded Repayment History Accordion */}
                {isExpanded && due.repayments && due.repayments.length > 0 && (
                  <div
                    className={`pt-2 mt-2 border-t space-y-1.5 ${
                      isDark ? 'border-slate-800' : 'border-slate-200'
                    }`}
                  >
                    <p className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      Payment History:
                    </p>
                    {due.repayments.map((rep) => (
                      <div
                        key={rep.id}
                        className={`flex items-center justify-between p-2 rounded-xl text-xs border ${
                          isDark
                            ? 'bg-slate-950/70 text-slate-300 border-slate-800'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        <div>
                          <span>{rep.note || 'Payment recorded'}</span>
                          <span className="text-[10px] text-slate-400 block">
                            {new Date(rep.date).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {formatINR(rep.amountPaise)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Add Personal Due Modal */}
      <AddPersonalDueModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={onNotifySuccess}
        onError={onNotifyError}
      />

      {/* Repay Modal */}
      <RepayPersonalDueModal
        isOpen={Boolean(repayingDue)}
        onClose={() => setRepayingDue(null)}
        due={repayingDue}
        onSuccess={onNotifySuccess}
        onError={onNotifyError}
      />

      {/* UPI QR Payment Modal */}
      {upiModalInfo && (
        <UPIQRCodeModal
          isOpen={Boolean(upiModalInfo)}
          onClose={() => setUpiModalInfo(null)}
          payeeName={upiModalInfo.payeeName}
          payeeUpiId={upiModalInfo.payeeUpiId}
          amountPaise={upiModalInfo.amountPaise}
          onRecordSettlement={() => {
            const targetDue = personalDues.find((d) => d.id === upiModalInfo.dueId);
            if (targetDue) {
              setRepayingDue(targetDue);
            }
            setUpiModalInfo(null);
          }}
          onMarkPaidAndNotify={async () => {
            if (!roomId || !currentUser || !upiModalInfo) return;
            const targetDue = personalDues.find((d) => d.id === upiModalInfo.dueId);
            if (!targetDue) return;
            try {
              await personalDueService.markAsSettled(roomId, targetDue, currentUser.uid);
              const threadId =
                targetDue.lenderUid !== currentUser.uid
                  ? getDmThreadId(currentUser.uid, targetDue.lenderUid)
                  : ROOM_THREAD_ID;
              await messengerService.sendTextMessage(roomId, {
                threadId,
                senderUid: currentUser.uid,
                senderName: userProfile?.name || currentUser.displayName || 'Roommate',
                senderPhotoURL: userProfile?.photoURL || currentUser.photoURL || undefined,
                text: `✅ Private loan settled via UPI: ${targetDue.borrowerName} paid ${formatINR(
                  targetDue.remainingPaise
                )} to ${targetDue.lenderName} (${targetDue.reason}).`,
              });
              triggerHaptic('success');
              onNotifySuccess('Private loan settled & notified in Chat!');
            } catch (err: any) {
              console.error('Mark loan settled & notify error:', err);
              onNotifyError(err?.message || 'Failed to settle loan');
            }
          }}
        />
      )}

      {/* Confirm Delete Modal */}
      <ConfirmModal
        isOpen={Boolean(deletingDue)}
        title="Delete Private Loan Record?"
        message="Are you sure you want to delete this private loan record? All associated repayment history will also be permanently removed."
        confirmText="Yes, Delete Record"
        isDestructive={true}
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingDue(null)}
      />
    </div>
  );
};
