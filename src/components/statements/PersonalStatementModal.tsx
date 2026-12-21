import React, { useState, useMemo, useRef } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { RoomMember } from '../../types';
import { formatINR } from '../../lib/currency';
import { copyToClipboard } from '../../lib/clipboard';
import {
  X,
  Share2,
  Copy,
  Check,
  Printer,
  FileText,
  Calendar,
  Wallet,
  Receipt,
  User,
  ShieldCheck,
  Smartphone,
  Briefcase,
  CheckCircle,
  Clock,
  Sparkles,
  QrCode,
  Download,
} from 'lucide-react';
import { MemberAvatar } from '../common/MemberAvatar';
import { AUTHORIZED_SIGNATURE_PNG } from '../../assets/authorizedSignatureData';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  initialMemberUid?: string;
  onNotifySuccess?: (msg: string) => void;
  onNotifyError?: (msg: string) => void;
}

type PeriodFilter = 'all' | 'this_month' | 'last_month';

interface PassbookEntry {
  id: string;
  date: string;
  type: 'expense_paid' | 'expense_share' | 'settlement_sent' | 'settlement_received' | 'job_salary';
  title: string;
  category: string;
  subtitle: string;
  debitPaise: number; // Member owes / Share liability
  creditPaise: number; // Member paid out / Spent for room
  tag?: string;
}

export const PersonalStatementModal: React.FC<Props> = ({
  isOpen,
  onClose,
  initialMemberUid,
  onNotifySuccess,
}) => {
  const { room, members, expenses, settlements, attendanceRecords, salarySettings, financialSummary } = useRoom();
  const { currentUser } = useAuth();

  const [selectedUid, setSelectedUid] = useState<string>(
    initialMemberUid || currentUser?.uid || members[0]?.uid || ''
  );
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [themeMode, setThemeMode] = useState<'paper' | 'dark'>('paper');
  const [copied, setCopied] = useState(false);
  const receiptRef = useRef<HTMLDivElement>(null);

  // If initialMemberUid changes or is passed, update selected
  React.useEffect(() => {
    if (initialMemberUid) {
      setSelectedUid(initialMemberUid);
    }
  }, [initialMemberUid]);

  const activeMember: RoomMember | undefined = useMemo(() => {
    return members.find((m) => m.uid === selectedUid) || members[0];
  }, [members, selectedUid]);

  // Date filtering logic
  const now = new Date();
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthStr = `${lastMonthDate.getFullYear()}-${String(lastMonthDate.getMonth() + 1).padStart(2, '0')}`;

  const periodLabel = useMemo(() => {
    if (period === 'all') return 'All Time (Complete)';
    if (period === 'this_month') {
      return now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    }
    return lastMonthDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  }, [period]);

  const isDateInPeriod = (dateStr: string): boolean => {
    if (period === 'all') return true;
    if (period === 'this_month') return dateStr.startsWith(currentMonthStr);
    if (period === 'last_month') return dateStr.startsWith(lastMonthStr);
    return true;
  };

  // Compile member ledger / passbook entries
  const { ledgerEntries, stats } = useMemo(() => {
    if (!activeMember) {
      return {
        ledgerEntries: [],
        stats: {
          totalPaidPaise: 0,
          totalSharePaise: 0,
          netBalancePaise: 0,
          settlementsSentPaise: 0,
          settlementsReceivedPaise: 0,
          jobEarnedSalaryPaise: 0,
          jobDaysPresent: 0,
        },
      };
    }

    const entries: PassbookEntry[] = [];
    let totalPaidPaise = 0;
    let totalSharePaise = 0;
    let settlementsSentPaise = 0;
    let settlementsReceivedPaise = 0;

    // 1. Process Expenses
    expenses.forEach((expense) => {
      if (!isDateInPeriod(expense.date)) return;

      const isPayer = expense.paidByUid === activeMember.uid;
      const mySplit = (expense.splitDetails || []).find((s) => s.uid === activeMember.uid);

      if (isPayer) {
        totalPaidPaise += expense.amountPaise;
        entries.push({
          id: `exp_paid_${expense.id}`,
          date: expense.date,
          type: 'expense_paid',
          title: expense.title,
          category: expense.category,
          subtitle: `Paid full bill for room • Shared amongst ${expense.splitBetween?.length || 4}`,
          creditPaise: expense.amountPaise,
          debitPaise: 0,
          tag: 'Spent (Cr)',
        });
      }

      if (mySplit && mySplit.sharePaise > 0) {
        totalSharePaise += mySplit.sharePaise;
        // If not payer, show as expense share liability
        if (!isPayer) {
          entries.push({
            id: `exp_share_${expense.id}`,
            date: expense.date,
            type: 'expense_share',
            title: expense.title,
            category: expense.category,
            subtitle: `Split share (Paid by ${expense.paidByName})`,
            debitPaise: mySplit.sharePaise,
            creditPaise: 0,
            tag: 'Room Share (Dr)',
          });
        }
      }
    });

    // 2. Process Settlements
    settlements.forEach((settlement) => {
      if (!isDateInPeriod(settlement.date)) return;

      if (settlement.fromUid === activeMember.uid) {
        // Active member paid someone (acts as credit, clearing liability)
        settlementsSentPaise += settlement.amountPaise;
        entries.push({
          id: `stl_sent_${settlement.id}`,
          date: settlement.date,
          type: 'settlement_sent',
          title: `Settlement Paid → ${settlement.toName}`,
          category: 'Settlement',
          subtitle: settlement.note || 'Balance clearance payment',
          creditPaise: settlement.amountPaise,
          debitPaise: 0,
          tag: 'Transfer Sent (Cr)',
        });
      }

      if (settlement.toUid === activeMember.uid) {
        // Active member received money (acts as debit against what room owed them)
        settlementsReceivedPaise += settlement.amountPaise;
        entries.push({
          id: `stl_rec_${settlement.id}`,
          date: settlement.date,
          type: 'settlement_received',
          title: `Settlement Received ← ${settlement.fromName}`,
          category: 'Settlement',
          subtitle: settlement.note || 'Balance clearance payment',
          debitPaise: settlement.amountPaise,
          creditPaise: 0,
          tag: 'Transfer Rec\'d (Dr)',
        });
      }
    });

    // 3. Process Job Regular Salary (if applicable)
    let jobEarnedSalaryPaise = 0;
    let jobDaysPresent = 0;
    if (room?.enableJobRegular !== false) {
      const activeRecords = attendanceRecords.filter(
        (r) => r.memberUid === activeMember.uid && isDateInPeriod(r.date)
      );

      activeRecords.forEach((rec) => {
        if (rec.status === 'P') {
          jobDaysPresent++;
          jobEarnedSalaryPaise += rec.totalSalaryPaise || 0;
        }
      });
    }

    // Sort entries newest date first
    entries.sort((a, b) => b.date.localeCompare(a.date));

    // Net balance = (Total Paid + Settlements Sent) - (Total Share + Settlements Received)
    const netBalancePaise =
      totalPaidPaise + settlementsSentPaise - (totalSharePaise + settlementsReceivedPaise);

    return {
      ledgerEntries: entries,
      stats: {
        totalPaidPaise,
        totalSharePaise,
        netBalancePaise,
        settlementsSentPaise,
        settlementsReceivedPaise,
        jobEarnedSalaryPaise,
        jobDaysPresent,
      },
    };
  }, [activeMember, expenses, settlements, attendanceRecords, period, room?.enableJobRegular]);

  // Generate unique receipt number
  const receiptNo = useMemo(() => {
    const code = (activeMember?.uid || 'MBR').substring(0, 4).toUpperCase();
    const dateCode = now.toISOString().slice(2, 10).replace(/-/g, '');
    return `RK-${dateCode}-${code}`;
  }, [activeMember]);

  // Print as PDF handler
  const handlePrintPDF = () => {
    window.print();
  };

  // WhatsApp / Clipboard share format
  const handleShareStatement = async () => {
    if (!activeMember) return;

    const netStatus =
      stats.netBalancePaise > 0
        ? `🟢 RECEIVABLE (+${formatINR(stats.netBalancePaise)}) - Owed by roommates`
        : stats.netBalancePaise < 0
        ? `🔴 PAYABLE (-${formatINR(Math.abs(stats.netBalancePaise))}) - Owed to roommates`
        : `✅ ALL SETTLED - Zero pending balance`;

    const text = [
      `🧾 *ROOM STATEMENT & PASSBOOK RECEIPT*`,
      `Receipt No: ${receiptNo}`,
      `Date: ${now.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `👤 *Member:* ${activeMember.name}`,
      `🏠 *Room:* ${room?.name || 'Shared Living'} (ID: ${room?.roomId || 'RK'})`,
      `🗓️ *Period:* ${periodLabel}`,
      activeMember.upiId ? `💳 *UPI ID:* ${activeMember.upiId}` : '',
      `━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `💰 *FINANCIAL SUMMARY:*`,
      `• Total Spent Out-of-Pocket: ${formatINR(stats.totalPaidPaise)}`,
      `• Fair Consumed Share: ${formatINR(stats.totalSharePaise)}`,
      `• Settlements Sent: ${formatINR(stats.settlementsSentPaise)}`,
      `• Settlements Received: ${formatINR(stats.settlementsReceivedPaise)}`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `📌 *FINAL NET POSITION:*`,
      netStatus,
      `━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `Transactions recorded: ${ledgerEntries.length} items.`,
      `Automated receipt generated via Room Management App.`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      if (navigator.share) {
        await navigator.share({
          title: `Account Statement - ${activeMember.name}`,
          text,
        });
      } else {
        await copyToClipboard(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
        if (onNotifySuccess) {
          onNotifySuccess('Statement receipt copied to clipboard! You can paste in WhatsApp.');
        }
      }
    } catch {
      await copyToClipboard(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in overflow-y-auto print:p-0 print:bg-white print:static">
      {/* Print Specific CSS to format perfectly as an A4 PDF Receipt */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #official-receipt-sheet, #official-receipt-sheet * {
            visibility: visible;
          }
          #official-receipt-sheet {
            position: absolute;
            left: 0;
            top: 0;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 24px !important;
            background: white !important;
            color: black !important;
            box-shadow: none !important;
            border: 1px solid #ccc !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-3xl w-full max-h-[94vh] flex flex-col shadow-2xl overflow-hidden my-auto animate-scale-up print:border-none print:shadow-none print:max-h-none print:m-0">
        {/* Top Control Bar (Hidden in Print) */}
        <div className="p-3 sm:p-4 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-950/80 shrink-0 no-print">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-white text-sm sm:text-base flex items-center gap-2">
                <span>Passbook Statement Receipt</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono">
                  PDF Format
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Official digital invoice & financial record for room
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Theme Toggle (Paper / Dark) */}
            <div className="hidden sm:flex items-center bg-slate-800/80 p-0.5 rounded-xl border border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setThemeMode('paper')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  themeMode === 'paper'
                    ? 'bg-amber-100 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                📄 Paper PDF
              </button>
              <button
                type="button"
                onClick={() => setThemeMode('dark')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  themeMode === 'dark'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                🌙 Dark Passbook
              </button>
            </div>

            {/* Print / Save as PDF Button */}
            <button
              onClick={handlePrintPDF}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md shadow-indigo-600/25 transition-all cursor-pointer"
              title="Print or Save as PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print / Save PDF</span>
            </button>

            {/* Share / WhatsApp Button */}
            <button
              onClick={handleShareStatement}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/25 transition-all cursor-pointer"
              title="Share on WhatsApp or copy"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copied ? 'Copied' : 'Share'}</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Member Selector & Period Bar (Hidden in Print) */}
        <div className="px-4 py-2.5 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between gap-3 flex-wrap shrink-0 no-print">
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full no-scrollbar py-0.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0 mr-1">
              Select Member:
            </span>
            {members.map((m) => {
              const isSelected = m.uid === activeMember?.uid;
              return (
                <button
                  key={m.uid}
                  onClick={() => setSelectedUid(m.uid)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-md'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700/60'
                  }`}
                >
                  <User className="w-3 h-3" />
                  <span>{m.name}</span>
                  {m.uid === currentUser?.uid && <span className="text-[9px] opacity-75">(You)</span>}
                </button>
              );
            })}
          </div>

          <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              onClick={() => setPeriod('all')}
              className={`px-2.5 py-0.5 rounded-lg font-medium transition-colors cursor-pointer ${
                period === 'all' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              All Time
            </button>
            <button
              onClick={() => setPeriod('this_month')}
              className={`px-2.5 py-0.5 rounded-lg font-medium transition-colors cursor-pointer ${
                period === 'this_month' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              This Month
            </button>
            <button
              onClick={() => setPeriod('last_month')}
              className={`px-2.5 py-0.5 rounded-lg font-medium transition-colors cursor-pointer ${
                period === 'last_month' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              Last Month
            </button>
          </div>
        </div>

        {/* Scrollable Receipt Area */}
        <div className="p-3 sm:p-6 overflow-y-auto flex justify-center bg-slate-950/40">
          {/* THE RECEIPT / INVOICE DOCUMENT SHEET */}
          <div
            id="official-receipt-sheet"
            ref={receiptRef}
            className={`w-full max-w-2xl rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-2xl transition-all relative border ${
              themeMode === 'paper'
                ? 'bg-gradient-to-b from-[#faf9f5] to-[#f4f2ea] text-slate-900 border-[#e5e0d4]'
                : 'bg-slate-900 text-slate-100 border-slate-800'
            }`}
          >
            {/* Top Security Strip / Receipt Watermark */}
            <div className="flex items-center justify-between pb-4 border-b border-dashed border-slate-300 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xl shadow-md ${
                    themeMode === 'paper'
                      ? 'bg-slate-900 text-amber-300'
                      : 'bg-indigo-600 text-white shadow-indigo-600/30'
                  }`}
                >
                  RK
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-black tracking-tight leading-none uppercase">
                    ROOM LEDGER FINANCIAL STATEMENT
                  </h2>
                  <p
                    className={`text-[11px] font-semibold tracking-wider uppercase mt-1 ${
                      themeMode === 'paper' ? 'text-slate-600' : 'text-slate-400'
                    }`}
                  >
                    Official Member Passbook Receipt
                  </p>
                </div>
              </div>

              {/* Receipt Seal / Status Stamp */}
              <div className="text-right">
                <span
                  className={`inline-block px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider border font-mono ${
                    stats.netBalancePaise > 0
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-600'
                      : stats.netBalancePaise < 0
                      ? 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-600'
                      : 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-600'
                  }`}
                >
                  {stats.netBalancePaise > 0
                    ? '● TO RECEIVE (CREDIT)'
                    : stats.netBalancePaise < 0
                    ? '● TO PAY (DEBIT)'
                    : '✔ SETTLED (NIL)'}
                </span>
                <p
                  className={`text-[10px] font-mono mt-0.5 ${
                    themeMode === 'paper' ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  {receiptNo}
                </p>
              </div>
            </div>

            {/* Bill Info Grid: Room Details & Member Account */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-4 border-b border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider block ${
                    themeMode === 'paper' ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  Room Name
                </span>
                <span className="font-extrabold text-sm block mt-0.5 truncate">
                  {room?.name || 'Shared Room'}
                </span>
                <span
                  className={`text-[10px] font-mono ${
                    themeMode === 'paper' ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  ID: {room?.roomId}
                </span>
              </div>

              <div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider block ${
                    themeMode === 'paper' ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  Account Member
                </span>
                <div className="flex items-center gap-2 mt-1">
                  {activeMember && (
                    <MemberAvatar
                      name={activeMember.name}
                      photoURL={activeMember.photoURL}
                      size="sm"
                      isAdmin={activeMember.role === 'admin'}
                    />
                  )}
                  <div>
                    <span className="font-extrabold text-sm block leading-tight">
                      {activeMember?.name}
                    </span>
                    <span
                      className={`text-[10px] uppercase font-semibold ${
                        activeMember?.role === 'admin' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500'
                      }`}
                    >
                      {activeMember?.role === 'admin' ? 'Admin' : 'Roommate'}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider block ${
                    themeMode === 'paper' ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  Statement Period
                </span>
                <span className="font-bold text-xs block mt-0.5">
                  {periodLabel}
                </span>
                <span
                  className={`text-[10px] ${
                    themeMode === 'paper' ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  {ledgerEntries.length} Records
                </span>
              </div>

              <div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider block ${
                    themeMode === 'paper' ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  Issued Date
                </span>
                <span className="font-bold text-xs block mt-0.5">
                  {now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
                <span
                  className={`text-[10px] font-mono ${
                    themeMode === 'paper' ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  {now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>

            {/* Member UPI ID Banner (if set) */}
            {activeMember?.upiId && (
              <div
                className={`my-3 p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                  themeMode === 'paper'
                    ? 'bg-amber-50/70 border-amber-200/80 text-amber-950'
                    : 'bg-slate-800/60 border-slate-700 text-slate-200'
                }`}
              >
                <span className="flex items-center gap-1.5 font-medium">
                  <Smartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Member UPI Virtual Payment Address (VPA):</span>
                </span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  {activeMember.upiId}
                </span>
              </div>
            )}

            {/* Financial Summary Box (Tax-Invoice Style Table) */}
            <div
              className={`my-4 rounded-2xl border p-4 ${
                themeMode === 'paper'
                  ? 'bg-white border-slate-200 shadow-sm'
                  : 'bg-slate-950/70 border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-indigo-500" />
                  <span>Financial Summary Breakdown</span>
                </span>
                <span
                  className={`text-[10px] font-mono ${
                    themeMode === 'paper' ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Currency: INR (₹)
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {/* 1. Paid for room */}
                <div
                  className={`p-2.5 rounded-xl ${
                    themeMode === 'paper' ? 'bg-slate-50 border border-slate-200/60' : 'bg-slate-900 border border-slate-800'
                  }`}
                >
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider block ${
                      themeMode === 'paper' ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    1. Jeb Se Bhara
                  </span>
                  <span className="text-base sm:text-lg font-black font-mono text-emerald-600 dark:text-emerald-400 block mt-0.5">
                    {formatINR(stats.totalPaidPaise)}
                  </span>
                  <span
                    className={`text-[9px] block ${
                      themeMode === 'paper' ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    Paid for expenses
                  </span>
                </div>

                {/* 2. Share liability */}
                <div
                  className={`p-2.5 rounded-xl ${
                    themeMode === 'paper' ? 'bg-slate-50 border border-slate-200/60' : 'bg-slate-900 border border-slate-800'
                  }`}
                >
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider block ${
                      themeMode === 'paper' ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    2. Room Me Hissa
                  </span>
                  <span className="text-base sm:text-lg font-black font-mono text-slate-800 dark:text-slate-200 block mt-0.5">
                    {formatINR(stats.totalSharePaise)}
                  </span>
                  <span
                    className={`text-[9px] block ${
                      themeMode === 'paper' ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    Split consumption
                  </span>
                </div>

                {/* 3. Direct Transfers */}
                <div
                  className={`p-2.5 rounded-xl ${
                    themeMode === 'paper' ? 'bg-slate-50 border border-slate-200/60' : 'bg-slate-900 border border-slate-800'
                  }`}
                >
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider block ${
                      themeMode === 'paper' ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    3. Transfers Sent
                  </span>
                  <span className="text-base sm:text-lg font-black font-mono text-indigo-600 dark:text-indigo-400 block mt-0.5">
                    {formatINR(stats.settlementsSentPaise)}
                  </span>
                  <span
                    className={`text-[9px] block ${
                      themeMode === 'paper' ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    Rec'd: {formatINR(stats.settlementsReceivedPaise)}
                  </span>
                </div>

                {/* 4. NET DUE STAMP */}
                <div
                  className={`p-2.5 rounded-xl border flex flex-col justify-between ${
                    stats.netBalancePaise > 0
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : stats.netBalancePaise < 0
                      ? 'bg-rose-500/10 border-rose-500/30'
                      : 'bg-slate-500/10 border-slate-500/30'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider block">
                    {stats.netBalancePaise > 0
                      ? 'NET: RECEIVABLE'
                      : stats.netBalancePaise < 0
                      ? 'NET: PAYABLE'
                      : 'NET: SETTLED'}
                  </span>
                  <span
                    className={`text-base sm:text-lg font-black font-mono block mt-0.5 ${
                      stats.netBalancePaise > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : stats.netBalancePaise < 0
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {stats.netBalancePaise > 0
                      ? `+${formatINR(stats.netBalancePaise)}`
                      : stats.netBalancePaise < 0
                      ? `-${formatINR(Math.abs(stats.netBalancePaise))}`
                      : '₹0'}
                  </span>
                  <span className="text-[9px] font-semibold opacity-85 block">
                    {stats.netBalancePaise > 0
                      ? 'To Receive'
                      : stats.netBalancePaise < 0
                      ? 'To Settle/Pay'
                      : 'All Clear'}
                  </span>
                </div>
              </div>
            </div>

            {/* Job Regular Attendance Summary (if enabled) */}
            {room?.enableJobRegular !== false && stats.jobEarnedSalaryPaise > 0 && (
              <div
                className={`my-3 p-3 rounded-xl border flex items-center justify-between text-xs ${
                  themeMode === 'paper'
                    ? 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
                    : 'bg-indigo-950/30 border-indigo-500/20 text-indigo-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-indigo-500" />
                  <span>
                    <strong>Job Regular Sheet:</strong> {stats.jobDaysPresent} Days Present
                  </span>
                </div>
                <div className="font-mono font-bold">
                  Earned Salary: {formatINR(stats.jobEarnedSalaryPaise)}
                </div>
              </div>
            )}

            {/* ITEMISED PASSBOOK STATEMENT TABLE */}
            <div className="my-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Itemised Statement Ledger ({ledgerEntries.length} Items)</span>
                </span>
                <span
                  className={`text-[10px] font-mono ${
                    themeMode === 'paper' ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  Cr = Spent (+) | Dr = Share (-)
                </span>
              </div>

              {ledgerEntries.length === 0 ? (
                <div
                  className={`text-center py-8 rounded-xl border border-dashed ${
                    themeMode === 'paper'
                      ? 'bg-white border-slate-200 text-slate-500'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <p className="text-xs font-semibold">No transactions recorded in this period</p>
                </div>
              ) : (
                <div
                  className={`rounded-xl border overflow-hidden ${
                    themeMode === 'paper'
                      ? 'bg-white border-slate-200'
                      : 'bg-slate-950/70 border-slate-800'
                  }`}
                >
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr
                        className={`border-b text-[10px] font-bold uppercase tracking-wider ${
                          themeMode === 'paper'
                            ? 'bg-slate-100/80 border-slate-200 text-slate-600'
                            : 'bg-slate-900 border-slate-800 text-slate-400'
                        }`}
                      >
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Particulars / Description</th>
                        <th className="py-2.5 px-3 text-right">Debit (Dr)</th>
                        <th className="py-2.5 px-3 text-right">Credit (Cr)</th>
                      </tr>
                    </thead>
                    <tbody
                      className={`divide-y ${
                        themeMode === 'paper' ? 'divide-slate-100' : 'divide-slate-800/80'
                      }`}
                    >
                      {ledgerEntries.map((item) => (
                        <tr
                          key={item.id}
                          className={`hover:bg-slate-500/5 transition-colors ${
                            item.creditPaise > 0
                              ? themeMode === 'paper'
                                ? 'hover:bg-emerald-50/40'
                                : 'hover:bg-emerald-950/20'
                              : themeMode === 'paper'
                              ? 'hover:bg-rose-50/40'
                              : 'hover:bg-rose-950/20'
                          }`}
                        >
                          <td className="py-2 px-3 font-mono text-[11px] whitespace-nowrap align-top">
                            {new Date(item.date).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                            })}
                          </td>

                          <td className="py-2 px-3 align-top">
                            <div className="font-semibold text-xs leading-tight">
                              {item.title}
                            </div>
                            <div
                              className={`text-[10px] truncate max-w-xs mt-0.5 ${
                                themeMode === 'paper' ? 'text-slate-500' : 'text-slate-400'
                              }`}
                            >
                              {item.subtitle}
                            </div>
                          </td>

                          {/* Debit Column (Liability / Share) */}
                          <td className="py-2 px-3 text-right font-mono font-bold align-top text-rose-600 dark:text-rose-400 whitespace-nowrap">
                            {item.debitPaise > 0 ? `-${formatINR(item.debitPaise)}` : '—'}
                          </td>

                          {/* Credit Column (Spent / Out of pocket) */}
                          <td className="py-2 px-3 text-right font-mono font-bold align-top text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            {item.creditPaise > 0 ? `+${formatINR(item.creditPaise)}` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>

                    {/* Table Totals Row */}
                    <tfoot>
                      <tr
                        className={`border-t font-black font-mono text-xs ${
                          themeMode === 'paper'
                            ? 'bg-slate-100/90 border-slate-200 text-slate-900'
                            : 'bg-slate-900 border-slate-800 text-white'
                        }`}
                      >
                        <td colSpan={2} className="py-2.5 px-3 uppercase tracking-wider text-[10px]">
                          Grand Total (Dr / Cr)
                        </td>
                        <td className="py-2.5 px-3 text-right text-rose-600 dark:text-rose-400 whitespace-nowrap">
                          -{formatINR(stats.totalSharePaise + stats.settlementsReceivedPaise)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          +{formatINR(stats.totalPaidPaise + stats.settlementsSentPaise)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>

            {/* Official Receipt Footer / Signature Block */}
            <div className="pt-4 mt-6 border-t border-dashed border-slate-300 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-3">
                <div
                  className={`p-2 rounded-xl border ${
                    themeMode === 'paper'
                      ? 'bg-white border-slate-200'
                      : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  <QrCode className="w-8 h-8 text-slate-800 dark:text-slate-200" />
                </div>
                <div className="text-[10px] leading-tight">
                  <p className="font-bold uppercase tracking-wider">
                    Room Ledger Verified Digital Passbook
                  </p>
                  <p
                    className={
                      themeMode === 'paper' ? 'text-slate-500' : 'text-slate-400'
                    }
                  >
                    Computer generated statement for bachelor room & mess settlement.
                  </p>
                  <p className="font-mono text-slate-400 text-[9px] mt-0.5">
                    Hash: {receiptNo} • Real-time Sync
                  </p>
                </div>
              </div>

              {/* Digital Stamp & Authorized Signatory */}
              <div className="flex flex-col items-center sm:items-end shrink-0">
                <div className="flex items-center gap-2 mb-1">
                  <div
                    className={`inline-block px-3 py-1 rounded-xl border-2 border-dashed font-mono font-black text-[11px] uppercase tracking-widest ${
                      stats.netBalancePaise > 0
                        ? 'border-emerald-500 text-emerald-600'
                        : stats.netBalancePaise < 0
                        ? 'border-rose-500 text-rose-600'
                        : 'border-indigo-500 text-indigo-600'
                    }`}
                  >
                    {stats.netBalancePaise > 0
                      ? 'RECEIVE VERIFIED'
                      : stats.netBalancePaise < 0
                      ? 'DUE VERIFIED'
                      : 'CLEARED & SETTLED'}
                  </div>
                </div>

                {/* Authorized Signature Graphic */}
                <div className="my-1 p-1 bg-white/10 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center">
                  <img
                    src={AUTHORIZED_SIGNATURE_PNG}
                    alt="Authorized Signatory"
                    className="h-9 object-contain"
                    style={{ filter: 'drop-shadow(0 1px 2px rgba(37,99,235,0.4))' }}
                  />
                </div>

                <p
                  className={`text-[9px] uppercase tracking-wider font-bold text-center sm:text-right ${
                    themeMode === 'paper' ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  Ujjawal Tripathi • Official Signature & Audit Seal
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Bottom Action Bar (Hidden in Print) */}
        <div className="p-3 sm:p-4 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between gap-3 shrink-0 no-print">
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrintPDF}
              className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-indigo-400" />
              <span>Print / Download PDF</span>
            </button>

            <button
              onClick={handleShareStatement}
              className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition-colors cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-emerald-400" />
              <span>{copied ? 'Copied Receipt!' : 'Copy Receipt'}</span>
            </button>
          </div>

          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md shadow-indigo-600/30 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
