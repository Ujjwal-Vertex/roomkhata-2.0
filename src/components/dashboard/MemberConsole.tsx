import React, { useState, useMemo } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { RoomMember, DebtRelation } from '../../types';
import { formatINR } from '../../lib/currency';
import { copyToClipboard } from '../../lib/clipboard';
import { getMemberConsoleData, MemberConsoleData } from '../../lib/balance';
import {
  User,
  Users,
  Wallet,
  ArrowRight,
  ArrowDownLeft,
  ArrowUpRight,
  QrCode,
  MessageCircle,
  Share2,
  CheckCircle2,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Sparkles,
  Smartphone,
  BookOpen,
  ArrowLeftRight,
  Lock,
} from 'lucide-react';

interface Props {
  onQuickSettle?: (debt: DebtRelation) => void;
  onPayUPI?: (debt: DebtRelation) => void;
  onRemindWhatsApp?: (debt: DebtRelation) => void;
  onOpenPassbook?: (member: RoomMember) => void;
  onNavigateToDues?: () => void;
  onNotifySuccess?: (msg: string) => void;
  onNotifyError?: (msg: string) => void;
  initialSelectedUid?: string;
}

export const MemberConsole: React.FC<Props> = ({
  onQuickSettle,
  onPayUPI,
  onRemindWhatsApp,
  onOpenPassbook,
  onNavigateToDues,
  onNotifySuccess,
  onNotifyError,
  initialSelectedUid,
}) => {
  const { room, members, expenses, settlements, personalDues, financialSummary } = useRoom();
  const { currentUser } = useAuth();
  const { isDark } = useTheme();

  // Selected member for individual console
  const [selectedUid, setSelectedUid] = useState<string>(() => {
    if (initialSelectedUid && members.some((m) => m.uid === initialSelectedUid)) {
      return initialSelectedUid;
    }
    if (currentUser && members.some((m) => m.uid === currentUser.uid)) {
      return currentUser.uid;
    }
    return members[0]?.uid || '';
  });

  // Switch between "Direct Settlement View (Who Owes Whom)" and "1-on-1 Bilateral Matrix"
  const [activeTab, setActiveTab] = useState<'settlements' | 'pairwise'>('settlements');

  const selectedMember = useMemo(() => {
    return members.find((m) => m.uid === selectedUid) || members[0] || null;
  }, [members, selectedUid]);

  // Compute console data for selected member
  const consoleData: MemberConsoleData | null = useMemo(() => {
    if (!selectedMember) return null;
    return getMemberConsoleData(
      selectedMember.uid,
      members,
      expenses,
      settlements,
      financialSummary.debtRelations
    );
  }, [selectedMember, members, expenses, settlements, financialSummary.debtRelations]);

  // Precompute net status for every member to display live indicator badges in carousel
  const allMembersSummaries = useMemo(() => {
    return members.map((m) => {
      const data = getMemberConsoleData(
        m.uid,
        members,
        expenses,
        settlements,
        financialSummary.debtRelations
      );
      return {
        member: m,
        netPaise: data?.balanceSummary.netBalancePaise || 0,
      };
    });
  }, [members, expenses, settlements, financialSummary.debtRelations]);

  if (!selectedMember || !consoleData) {
    return null;
  }

  const { member, balanceSummary, debtsToPay, debtsToReceive, pairwise } = consoleData;
  const netPaise = balanceSummary.netBalancePaise;
  const isPositive = netPaise > 0;
  const isNegative = netPaise < 0;
  const isMe = currentUser?.uid === member.uid;

  // Share this member's statement on WhatsApp or copy
  const handleShareStatement = async () => {
    const lines = [
      `🏠 *ROOM LEDGER - ${member.name.toUpperCase()}'S STATEMENT*`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `🏢 *Room:* ${room?.name || 'Shared Living'}`,
      `👤 *Member:* ${member.name}${isMe ? ' (My Account)' : ''}`,
      `💰 *Net Position:* ${
        isPositive
          ? `🟢 +${formatINR(netPaise)} (Receivable - Creditor)`
          : isNegative
          ? `🔴 -${formatINR(Math.abs(netPaise))} (Payable - Debtor)`
          : `✅ Balanced (All Settled)`
      }`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━`,
    ];

    if (debtsToPay.length > 0) {
      lines.push(`🔴 *AMOUNTS TO PAY:*`);
      debtsToPay.forEach((d) => {
        lines.push(`• To *${d.toName}*: ${formatINR(d.amountPaise)}`);
      });
      lines.push(``);
    } else {
      lines.push(`🔴 *Amounts to Pay:* ₹0 (No pending payables)`);
      lines.push(``);
    }

    if (debtsToReceive.length > 0) {
      lines.push(`🟢 *AMOUNTS TO RECEIVE:*`);
      debtsToReceive.forEach((d) => {
        lines.push(`• From *${d.fromName}*: ${formatINR(d.amountPaise)}`);
      });
      lines.push(``);
    } else {
      lines.push(`🟢 *Amounts to Receive:* ₹0 (All receivables cleared)`);
      lines.push(``);
    }

    lines.push(`📊 *EXPENSE RECORD:*`);
    lines.push(`• Paid Out-of-Pocket: ${formatINR(balanceSummary.totalPaidPaise)}`);
    lines.push(`• Fair Share Consumed: ${formatINR(balanceSummary.totalSharePaise)}`);
    lines.push(`━━━━━━━━━━━━━━━━━━━━━━━━━`);
    lines.push(`📲 *View live itemized ledger:*`);
    lines.push(window.location.origin);

    const message = lines.join('\n');

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${member.name} - Room Account Statement`,
          text: message,
        });
        if (onNotifySuccess) onNotifySuccess('Statement shared successfully!');
        return;
      } catch {
        // user cancelled or fallback
      }
    }

    const ok = await copyToClipboard(message);
    if (ok) {
      if (onNotifySuccess) onNotifySuccess('Statement copied to clipboard!');
    } else {
      if (onNotifyError) onNotifyError('Failed to copy to clipboard.');
    }
  };

  return (
    <div className="ios-glass-card rounded-3xl p-4 sm:p-6 space-y-5 transition-colors">
      {/* Header with Title and Mode Switch */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b ${
          isDark ? 'border-white/[0.08]' : 'border-slate-900/[0.08]'
        }`}
      >
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-emerald-600 text-white shadow-xs">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3
                className={`text-base sm:text-lg font-bold tracking-tight flex items-center gap-2 ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                <span>Individual Roommate Ledger</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  Accounts
                </span>
              </h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Detailed receivables, payables, and peer-to-peer balance breakdown
              </p>
            </div>
          </div>
        </div>

        {/* View Mode Toggle */}
        <div className="ios-glass-tile flex items-center p-1 rounded-2xl shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('settlements')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'settlements'
                ? isDark
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Direct Clearances
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pairwise')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'pairwise'
                ? isDark
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>1-on-1 Matrix</span>
          </button>
        </div>
      </div>

      {/* Member Selector Bar (Tabs / Carousel) */}
      <div>
        <p
          className={`text-xs font-semibold mb-2.5 flex items-center justify-between ${
            isDark ? 'text-slate-400' : 'text-slate-500'
          }`}
        >
          <span>Select roommate to view account:</span>
          <span className="text-[11px] font-mono">{members.length} Roommates</span>
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {allMembersSummaries.map(({ member: m, netPaise: mNet }) => {
            const isSelected = m.uid === selectedUid;
            const isCurrent = m.uid === currentUser?.uid;

            let badgeColor = isDark
              ? 'bg-slate-800 text-slate-400 border-slate-700'
              : 'bg-slate-100 text-slate-600 border-slate-200';
            let badgeText = 'Settled';

            if (mNet > 0) {
              badgeColor = 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30';
              badgeText = `+${formatINR(mNet)} Owed`;
            } else if (mNet < 0) {
              badgeColor = 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30';
              badgeText = `-${formatINR(Math.abs(mNet))} Owes`;
            }

            return (
              <button
                key={m.uid}
                type="button"
                onClick={() => setSelectedUid(m.uid)}
                className={`p-2.5 sm:p-3 rounded-2xl border text-left transition-all relative flex flex-col justify-between cursor-pointer ${
                  isSelected
                    ? isDark
                      ? 'bg-emerald-950/35 border-emerald-500 ring-1 ring-emerald-500/25'
                      : 'bg-emerald-50/80 border-emerald-500 ring-1 ring-emerald-500/20 shadow-xs'
                    : isDark
                    ? 'bg-[#171E2B]/70 hover:bg-[#171E2B] border-white/[0.08]'
                    : 'bg-slate-50/70 hover:bg-slate-100/70 border-slate-200/80'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                      isSelected
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : isDark
                        ? 'bg-slate-800 text-slate-300'
                        : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {m.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs sm:text-sm font-semibold truncate ${
                        isDark ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {m.name}
                    </p>
                    {isCurrent && (
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold block -mt-0.5">
                        (You)
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between">
                  <span
                    className={`text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded-lg border font-mono truncate max-w-full ${badgeColor}`}
                  >
                    {badgeText}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Member's Dedicated Card */}
      <div
        className={`p-4 sm:p-5 rounded-2xl border transition-all ${
          isPositive
            ? isDark
              ? 'bg-gradient-to-br from-emerald-950/35 via-[#121721] to-[#0B0E14] border-emerald-500/30'
              : 'bg-gradient-to-br from-emerald-50/70 via-white to-slate-50 border-emerald-200 shadow-xs'
            : isNegative
            ? isDark
              ? 'bg-gradient-to-br from-rose-950/35 via-[#121721] to-[#0B0E14] border-rose-500/30'
              : 'bg-gradient-to-br from-rose-50/70 via-white to-rose-50/30 border-rose-200 shadow-xs'
            : isDark
            ? 'bg-[#171E2B]/60 border-white/[0.08]'
            : 'bg-white border-slate-200/90 shadow-xs'
        }`}
      >
        {/* Top Info Banner for Selected Member */}
        <div
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b ${
            isDark ? 'border-white/[0.08]' : 'border-slate-200/80'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-lg text-white shadow-xs shrink-0 ${
                member.role === 'admin' ? 'bg-amber-600' : 'bg-emerald-600'
              }`}
            >
              {member.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`text-base sm:text-lg font-bold ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {member.name}'s Account
                </span>
                {isMe && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    YOUR ACCOUNT
                  </span>
                )}
                {member.role === 'admin' && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    Admin
                  </span>
                )}
              </div>
              <p
                className={`text-xs sm:text-sm font-semibold mt-0.5 flex items-center gap-1.5 ${
                  isPositive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : isNegative
                    ? 'text-rose-600 dark:text-rose-400'
                    : isDark
                    ? 'text-slate-300'
                    : 'text-slate-600'
                }`}
              >
                {consoleData.statusTextEnglish}
              </p>
            </div>
          </div>

          {/* Quick Actions for this Member */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleShareStatement}
              title="Share statement on WhatsApp or copy"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600/10 hover:bg-emerald-600/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-semibold transition-all cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share Statement</span>
            </button>

            {onOpenPassbook && (
              <button
                type="button"
                onClick={() => onOpenPassbook(member)}
                title="View Full Passbook"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  isDark
                    ? 'bg-[#171E2B] hover:bg-[#1E2738] border-white/[0.08] text-slate-200'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700 shadow-xs'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                <span>Passbook</span>
              </button>
            )}
          </div>
        </div>

        {/* Member Expense Snapshot Numbers */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3">
          <div
            className={`p-2.5 rounded-xl border ${
              isDark ? 'bg-slate-900/60 border-white/5' : 'bg-slate-50/80 border-slate-200'
            }`}
          >
            <p className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Paid Out-of-Pocket
            </p>
            <p
              className={`text-sm sm:text-base font-bold font-mono tabular-nums mt-0.5 ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              {formatINR(balanceSummary.totalPaidPaise)}
            </p>
          </div>

          <div
            className={`p-2.5 rounded-xl border ${
              isDark ? 'bg-slate-900/60 border-white/5' : 'bg-slate-50/80 border-slate-200'
            }`}
          >
            <p className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Fair Share Consumed
            </p>
            <p
              className={`text-sm sm:text-base font-bold font-mono tabular-nums mt-0.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}
            >
              {formatINR(balanceSummary.totalSharePaise)}
            </p>
          </div>

          <div
            className={`p-2.5 rounded-xl border ${
              isDark ? 'bg-slate-900/60 border-white/5' : 'bg-slate-50/80 border-slate-200'
            }`}
          >
            <p className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Transfers Sent
            </p>
            <p className="text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
              {formatINR(balanceSummary.settlementsSentPaise)}
            </p>
          </div>

          <div
            className={`p-2.5 rounded-xl border ${
              isDark ? 'bg-slate-900/60 border-white/5' : 'bg-slate-50/80 border-slate-200'
            }`}
          >
            <p className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Transfers Received
            </p>
            <p className="text-sm sm:text-base font-bold font-mono tabular-nums text-cyan-600 dark:text-cyan-400 mt-0.5">
              {formatINR(balanceSummary.settlementsReceivedPaise)}
            </p>
          </div>
        </div>

        {/* Personal 1-on-1 Dues Snapshot for this Member */}
        {(() => {
          const myLent = personalDues
            .filter((d) => d.lenderUid === member.uid && d.status !== 'settled')
            .reduce((acc, curr) => acc + curr.remainingPaise, 0);
          const myBorrowed = personalDues
            .filter((d) => d.borrowerUid === member.uid && d.status !== 'settled')
            .reduce((acc, curr) => acc + curr.remainingPaise, 0);

          if (myLent === 0 && myBorrowed === 0) return null;

          return (
            <div className="mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                <div className="text-xs">
                  <span className="font-semibold text-amber-700 dark:text-amber-300">
                    Private 1-on-1 Loans:
                  </span>{' '}
                  <span className="text-slate-600 dark:text-slate-300">
                    {myLent > 0 && (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold font-mono">
                        +{formatINR(myLent)} Lent
                      </span>
                    )}
                    {myLent > 0 && myBorrowed > 0 && <span className="text-slate-400 mx-1">•</span>}
                    {myBorrowed > 0 && (
                      <span className="text-rose-600 dark:text-rose-400 font-semibold font-mono">
                        -{formatINR(myBorrowed)} Borrowed
                      </span>
                    )}
                  </span>
                </div>
              </div>

              {onNavigateToDues && (
                <button
                  type="button"
                  onClick={onNavigateToDues}
                  className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer self-start sm:self-auto"
                >
                  View Private Loans →
                </button>
              )}
            </div>
          );
        })()}
      </div>

      {/* VIEW 1: Direct Clearances (To Pay / To Receive) */}
      {activeTab === 'settlements' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* COLUMN 1: TO PAY */}
          <div
            className={`p-4 sm:p-5 rounded-2xl border space-y-3 flex flex-col justify-between ${
              isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50/70 border-slate-200'
            }`}
          >
            <div>
              <div
                className={`flex items-center justify-between pb-2 border-b ${
                  isDark ? 'border-slate-800' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                    <ArrowDownLeft className="w-4 h-4" />
                  </div>
                  <div>
                    <h4
                      className={`text-sm font-bold tracking-tight ${
                        isDark ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      Amounts to Pay
                    </h4>
                    <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {member.name} pays these roommates
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-rose-600 dark:text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-lg border border-rose-500/20">
                  Total: {formatINR(consoleData.totalToPayPaise)}
                </span>
              </div>

              {debtsToPay.length === 0 ? (
                <div
                  className={`py-8 text-center rounded-xl border border-dashed mt-3 ${
                    isDark ? 'bg-slate-900/40 border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-1.5 opacity-80" />
                  <p
                    className={`text-xs sm:text-sm font-semibold ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}
                  >
                    No pending amounts to pay!
                  </p>
                  <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                    All accounts settled
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 mt-3">
                  {debtsToPay.map((debt, idx) => (
                    <div
                      key={`topay_${debt.toUid}_${idx}`}
                      className={`p-3 sm:p-3.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isDark
                          ? 'bg-slate-900 border-rose-500/20 hover:border-rose-500/40'
                          : 'bg-white border-rose-200 hover:border-rose-300 shadow-sm'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs sm:text-sm font-semibold truncate ${
                              isDark ? 'text-white' : 'text-slate-900'
                            }`}
                          >
                            Pay to {debt.toName}
                          </span>
                        </div>
                        <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          From shared room expenses
                        </p>
                      </div>

                      <div
                        className={`flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 ${
                          isDark ? 'border-slate-800' : 'border-slate-100'
                        }`}
                      >
                        <span className="text-base font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                          {formatINR(debt.amountPaise)}
                        </span>

                        <div className="flex items-center gap-1.5">
                          {onPayUPI && (
                            <button
                              type="button"
                              onClick={() => onPayUPI(debt)}
                              title="Pay via UPI QR"
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition-all cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>UPI Pay</span>
                            </button>
                          )}

                          {onQuickSettle && (
                            <button
                              type="button"
                              onClick={() => onQuickSettle(debt)}
                              title="Mark this payment as settled"
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
                            >
                              Settle
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* COLUMN 2: TO RECEIVE */}
          <div
            className={`p-4 sm:p-5 rounded-2xl border space-y-3 flex flex-col justify-between ${
              isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50/70 border-slate-200'
            }`}
          >
            <div>
              <div
                className={`flex items-center justify-between pb-2 border-b ${
                  isDark ? 'border-slate-800' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    <ArrowUpRight className="w-4 h-4" />
                  </div>
                  <div>
                    <h4
                      className={`text-sm font-bold tracking-tight ${
                        isDark ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      Amounts to Receive
                    </h4>
                    <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      These roommates pay {member.name}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-lg border border-emerald-500/20">
                  Total: {formatINR(consoleData.totalToReceivePaise)}
                </span>
              </div>

              {debtsToReceive.length === 0 ? (
                <div
                  className={`py-8 text-center rounded-xl border border-dashed mt-3 ${
                    isDark ? 'bg-slate-900/40 border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <CheckCircle2 className="w-8 h-8 text-slate-400 mx-auto mb-1.5 opacity-60" />
                  <p
                    className={`text-xs sm:text-sm font-semibold ${
                      isDark ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    No pending amounts to receive
                  </p>
                  <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                    All receivables are clear
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 mt-3">
                  {debtsToReceive.map((debt, idx) => (
                    <div
                      key={`toreceive_${debt.fromUid}_${idx}`}
                      className={`p-3 sm:p-3.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isDark
                          ? 'bg-slate-900 border-emerald-500/20 hover:border-emerald-500/40'
                          : 'bg-white border-emerald-200 hover:border-emerald-300 shadow-sm'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs sm:text-sm font-semibold truncate ${
                              isDark ? 'text-white' : 'text-slate-900'
                            }`}
                          >
                            Receive from {debt.fromName}
                          </span>
                        </div>
                        <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          From shared room expenses
                        </p>
                      </div>

                      <div
                        className={`flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 ${
                          isDark ? 'border-slate-800' : 'border-slate-100'
                        }`}
                      >
                        <span className="text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatINR(debt.amountPaise)}
                        </span>

                        <div className="flex items-center gap-1.5">
                          {onRemindWhatsApp && (
                            <button
                              type="button"
                              onClick={() => onRemindWhatsApp(debt)}
                              title="Send friendly payment reminder on WhatsApp"
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-all cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Remind</span>
                            </button>
                          )}

                          {onQuickSettle && (
                            <button
                              type="button"
                              onClick={() => onQuickSettle(debt)}
                              title="Record payment received"
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                                isDark
                                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                              }`}
                            >
                              Settle
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: 1-on-1 Bilateral Matrix */}
      {activeTab === 'pairwise' && (
        <div className="space-y-3">
          <div
            className={`p-3 sm:p-4 rounded-2xl border flex items-start gap-3 ${
              isDark
                ? 'bg-emerald-950/25 border-emerald-500/20 text-slate-300'
                : 'bg-emerald-50/70 border-emerald-200 text-slate-800'
            }`}
          >
            <Sparkles className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p
                className={`font-semibold text-xs sm:text-sm ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                1-on-1 Direct Peer Calculation Matrix
              </p>
              <p className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                Here is the exact bilateral calculation between {member.name} and every roommate: how
                much was spent for each other, direct transfers, and resulting net balance.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {pairwise.map((pair) => {
              const isOtherOwesMe = pair.netPaise > 0;
              const isMeOwesOther = pair.netPaise < 0;
              const isPairSettled = pair.netPaise === 0;

              return (
                <div
                  key={pair.otherUid}
                  className={`p-3.5 sm:p-4 rounded-2xl border transition-all space-y-2.5 ${
                    isDark
                      ? 'bg-[#171E2B]/70 border-white/[0.08] hover:border-white/[0.15]'
                      : 'bg-white border-slate-200/90 hover:border-slate-300 shadow-xs'
                  }`}
                >
                  <div
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b ${
                      isDark ? 'border-white/[0.08]' : 'border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-semibold text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}
                      >
                        {member.name}
                      </span>
                      <ArrowLeftRight className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span
                        className={`font-semibold text-sm ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
                      >
                        {pair.otherName}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-xl border font-mono ${
                          isOtherOwesMe
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                            : isMeOwesOther
                            ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30'
                            : isDark
                            ? 'bg-slate-800 text-slate-400 border-slate-700'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {isOtherOwesMe
                          ? `Owed by ${pair.otherName}: ${formatINR(pair.netPaise)}`
                          : isMeOwesOther
                          ? `Owed to ${pair.otherName}: ${formatINR(Math.abs(pair.netPaise))}`
                          : 'Settled Up'}
                      </span>

                      {!isPairSettled && onQuickSettle && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isMeOwesOther) {
                              onQuickSettle({
                                fromUid: member.uid,
                                fromName: member.name,
                                toUid: pair.otherUid,
                                toName: pair.otherName,
                                amountPaise: Math.abs(pair.netPaise),
                              });
                            } else {
                              onQuickSettle({
                                fromUid: pair.otherUid,
                                fromName: pair.otherName,
                                toUid: member.uid,
                                toName: member.name,
                                amountPaise: pair.netPaise,
                              });
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer shadow-xs"
                        >
                          Settle
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 1-on-1 Math Details Breakdown */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div
                      className={`p-2 rounded-xl border ${
                        isDark ? 'bg-slate-900/60 border-white/5' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <span
                        className={`text-[10px] block truncate ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {member.name} paid for {pair.otherName}:
                      </span>
                      <span
                        className={`font-mono font-bold text-xs mt-0.5 block tabular-nums ${
                          isDark ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {formatINR(pair.paidForOtherPaise)}
                      </span>
                    </div>

                    <div
                      className={`p-2 rounded-xl border ${
                        isDark ? 'bg-slate-900/60 border-white/5' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <span
                        className={`text-[10px] block truncate ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {pair.otherName} paid for {member.name}:
                      </span>
                      <span
                        className={`font-mono font-bold text-xs mt-0.5 block tabular-nums ${
                          isDark ? 'text-slate-300' : 'text-slate-700'
                        }`}
                      >
                        {formatINR(pair.otherPaidForMePaise)}
                      </span>
                    </div>

                    <div
                      className={`p-2 rounded-xl border ${
                        isDark ? 'bg-slate-900/60 border-white/5' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <span
                        className={`text-[10px] block truncate ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        Direct transfers sent:
                      </span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-xs mt-0.5 block tabular-nums">
                        {formatINR(pair.settlementsSentPaise)}
                      </span>
                    </div>

                    <div
                      className={`p-2 rounded-xl border ${
                        isDark ? 'bg-slate-900/60 border-white/5' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <span
                        className={`text-[10px] block truncate ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        Direct transfers received:
                      </span>
                      <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400 text-xs mt-0.5 block tabular-nums">
                        {formatINR(pair.settlementsReceivedPaise)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
