import React, { useState } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { triggerHaptic } from '../../lib/haptics';
import { copyToClipboard } from '../../lib/clipboard';
import { formatINR } from '../../lib/currency';
import { calculateSmartSettle, SmartSettleTransaction } from '../../lib/smartSettle';
import { MemberAvatar } from '../common/MemberAvatar';
import {
  Sparkles,
  ArrowRight,
  QrCode,
  Share2,
  Copy,
  CheckCircle2,
  Zap,
  Check,
  TrendingDown,
  ShieldCheck,
} from 'lucide-react';

interface Props {
  onQuickSettle: (tx: { fromUid: string; toUid: string; amountPaise: number }) => void;
  onPayUPI: (tx: { fromUid: string; toUid: string; toName: string; amountPaise: number; toUpiId?: string }) => void;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}

export const SmartSettleCard: React.FC<Props> = ({
  onQuickSettle,
  onPayUPI,
  onNotifySuccess,
  onNotifyError,
}) => {
  const { room, members, financialSummary, expenses, settlements, isAdmin } = useRoom();
  const { currentUser } = useAuth();
  const { isDark } = useTheme();
  const { language } = useLanguage();

  const [copiedPlan, setCopiedPlan] = useState(false);

  // Compute Smart Settle result
  const smartResult = React.useMemo(() => {
    return calculateSmartSettle(
      members,
      financialSummary.memberBalances,
      expenses,
      settlements
    );
  }, [members, financialSummary.memberBalances, expenses, settlements]);

  const {
    isAllSettled,
    totalOutstandingPaise,
    transactions,
    rawTransactionsCount,
    optimizedCount,
    savedCount,
    efficiencyPercent,
    explanationHindi,
    explanationEnglish,
  } = smartResult;

  const handleSharePlan = async () => {
    triggerHaptic('medium');
    if (transactions.length === 0) {
      onNotifySuccess('All debts are already cleared! No settle plan needed.');
      return;
    }

    const lines = [
      `⚡ *ROOM LEDGER - SMART SETTLEMENT PLAN*`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `🏠 *Room:* ${room?.name || 'Shared Room'}`,
      `💡 *Minimum Transactions Engine:*`,
      `Total Pending: *${formatINR(totalOutstandingPaise)}*`,
      `Optimal Payments: *${optimizedCount} transfers* (instead of ${rawTransactionsCount})`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `🎯 *OPTIMAL TRANSFER STEPS:*`,
      ...transactions.map((tx, idx) => {
        const upiText = tx.toUpiId ? `\n   📲 *UPI ID:* \`${tx.toUpiId}\`` : '';
        return `${idx + 1}️⃣ *${tx.fromName}* ➔ pays *${formatINR(tx.amountPaise)}* to *${tx.toName}*${upiText}`;
      }),
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `✅ *After these ${optimizedCount} transfers, everyone's balance becomes ₹0!*`,
      `📲 Live passbook & 1-tap UPI QR:`,
      window.location.origin,
    ];

    const message = lines.join('\n');

    if (navigator.share) {
      try {
        await navigator.share({
          title: `Smart Settle Plan - ${room?.name || 'Room Khata'}`,
          text: message,
        });
        triggerHaptic('success');
        onNotifySuccess('Smart Settle plan shared!');
        return;
      } catch {
        // Fallback to copy
      }
    }

    const ok = await copyToClipboard(message);
    if (ok) {
      triggerHaptic('success');
      setCopiedPlan(true);
      setTimeout(() => setCopiedPlan(false), 2500);
      onNotifySuccess('Smart Settle plan copied to clipboard! Paste in WhatsApp.');
    } else {
      onNotifyError('Could not copy plan to clipboard.');
    }
  };

  return (
    <div
      className={`ios-glass-card transition-all duration-200 relative ${
        isDark ? 'text-white' : 'text-slate-900'
      }`}
    >
      {/* Card Header */}
      <div className="p-5 sm:p-6 pb-4 sm:pb-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-white/[0.08]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl flex items-center justify-center bg-emerald-600 text-white shadow-xs shrink-0">
              <Zap className="w-5 h-5" />
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-black tracking-tight flex items-center gap-1.5">
                  <span>{language === 'hi' ? '💡 शॉर्टकट: न्यूनतम ट्रांसफर में हिसाब निपटाएं' : 'Smart Settle (Min Cash Flow Shortcut)'}</span>
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  {language === 'hi' ? 'ग्रुप शॉर्टकट' : 'Group Shortcut'}
                </span>
              </div>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {language === 'hi'
                  ? 'आपस में 4-5 बार पैसे भेजने के बजाय, सिर्फ इन आसान ट्रांसफर से पूरे कमरे का हिसाब एक बार में खत्म हो जाएगा!'
                  : explanationEnglish}
              </p>
            </div>
          </div>

          {!isAllSettled && (
            <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
              <button
                type="button"
                onClick={handleSharePlan}
                title="Share or Copy Smart Settle Plan"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border active:scale-95 ${
                  copiedPlan
                    ? 'bg-emerald-600 text-white border-emerald-500 shadow-md'
                    : isDark
                    ? 'bg-slate-800 hover:bg-slate-700 text-indigo-300 border-white/10'
                    : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200'
                }`}
              >
                {copiedPlan ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>{language === 'hi' ? 'कॉपी हुआ!' : 'Copied!'}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{language === 'hi' ? 'प्लान शेयर करें' : 'Share Plan'}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Metric Insights Ribbon */}
        {!isAllSettled && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-3.5">
            <div
              className={`p-3 rounded-2xl border ${
                isDark ? 'bg-[#171E2B]/80 border-white/[0.06]' : 'bg-slate-50 border-slate-200/80'
              }`}
            >
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                {language === 'hi' ? 'कुल बकाया (Outstanding)' : 'Total Outstanding'}
              </span>
              <span className="text-base sm:text-lg font-black font-mono text-emerald-500 dark:text-emerald-400 block mt-0.5">
                {formatINR(totalOutstandingPaise)}
              </span>
            </div>

            <div
              className={`p-3 rounded-2xl border ${
                isDark ? 'bg-[#171E2B]/80 border-white/[0.06]' : 'bg-slate-50 border-slate-200/80'
              }`}
            >
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                {language === 'hi' ? 'जरूरी ट्रांजेक्शन' : 'Optimal Transfers'}
              </span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-base sm:text-lg font-black font-mono text-emerald-500">
                  {optimizedCount}
                </span>
                <span className="text-xs text-slate-400 font-medium">
                  {language === 'hi' ? `(पहले ${rawTransactionsCount} थे)` : `(vs ${rawTransactionsCount} raw)`}
                </span>
              </div>
            </div>

            <div
              className={`col-span-2 sm:col-span-1 p-3 rounded-2xl border flex items-center justify-between sm:block ${
                isDark ? 'bg-[#171E2B]/80 border-white/[0.06]' : 'bg-slate-50 border-slate-200/80'
              }`}
            >
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                {language === 'hi' ? 'लेनदेन बचत' : 'Efficiency Boost'}
              </span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-base sm:text-lg font-black font-mono text-emerald-400">
                  {savedCount > 0 ? `-${savedCount}` : '0'}
                </span>
                <span className="text-xs text-slate-400 font-medium">
                  {savedCount > 0 ? `(${efficiencyPercent}% less hassle)` : 'already minimal'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Transaction Flow List */}
      <div className="px-5 sm:px-6 pb-5 sm:pb-6 space-y-3">
        {isAllSettled ? (
          <div
            className={`p-6 rounded-2xl border text-center flex flex-col items-center justify-center gap-2 ${
              isDark
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <CheckCircle2 className="w-10 h-10 text-emerald-400" />
            <h4 className="text-base font-extrabold">
              {language === 'hi' ? 'कमरे का सारा हिसाब बराबर है!' : 'Room Balances Are 100% Settled!'}
            </h4>
            <p className="text-xs max-w-sm text-slate-400">
              {language === 'hi'
                ? 'किसी साथी का किसी पर कोई बकाया नहीं है। नया खर्चा जोड़ने पर स्मार्ट सेटल इंजन फिर से न्यूनतम ट्रांसफर सुझाएगा।'
                : 'No pending balances among roommates. When anyone logs a new expense, Smart Settle will automatically recalculate.'}
            </p>
          </div>
        ) : (
          transactions.map((tx, index) => {
            const isMyDebt = tx.fromUid === currentUser?.uid;
            const isMyCredit = tx.toUid === currentUser?.uid;

            const fromMember = members.find((m) => m.uid === tx.fromUid);
            const toMember = members.find((m) => m.uid === tx.toUid);

            return (
              <div
                key={tx.id}
                className={`p-4 rounded-2xl border transition-all duration-200 flex flex-col md:flex-row md:items-center justify-between gap-3.5 ${
                  isDark
                    ? isMyDebt
                      ? 'bg-gradient-to-r from-rose-950/30 via-slate-900 to-slate-900 border-rose-500/30 hover:border-rose-400/50'
                      : isMyCredit
                      ? 'bg-gradient-to-r from-emerald-950/30 via-slate-900 to-slate-900 border-emerald-500/30 hover:border-emerald-400/50'
                      : 'bg-slate-950/60 border-white/5 hover:border-white/15'
                    : isMyDebt
                    ? 'bg-rose-50/60 border-rose-200 hover:border-rose-300'
                    : isMyCredit
                    ? 'bg-emerald-50/60 border-emerald-200 hover:border-emerald-300'
                    : 'bg-blue-50/30 border-blue-100 hover:border-blue-200'
                }`}
              >
                {/* Left: Step Index & Transfer Path */}
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-xl font-mono text-xs font-black flex items-center justify-center shrink-0 border ${
                      isDark
                        ? 'bg-slate-800 text-blue-300 border-white/10'
                        : 'bg-blue-100 text-blue-700 border-blue-200'
                    }`}
                  >
                    #{index + 1}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap text-sm font-black">
                      <span className="flex items-center gap-1.5">
                        <MemberAvatar
                          name={tx.fromName}
                          photoURL={fromMember?.photoURL}
                          size="xs"
                        />
                        <span className={isMyDebt ? 'text-rose-400 font-extrabold' : ''}>
                          {tx.fromName}
                        </span>
                        {isMyDebt && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-rose-500/20 text-rose-300 border border-rose-500/30 font-bold">
                            You Pay
                          </span>
                        )}
                      </span>

                      <span className="text-slate-400 flex items-center">
                        <ArrowRight className="w-3.5 h-3.5 text-blue-500" />
                      </span>

                      <span className="flex items-center gap-1.5">
                        <MemberAvatar
                          name={tx.toName}
                          photoURL={toMember?.photoURL}
                          size="xs"
                        />
                        <span className={isMyCredit ? 'text-emerald-400 font-extrabold' : 'text-blue-500'}>
                          {tx.toName}
                        </span>
                        {isMyCredit && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                            You Receive
                          </span>
                        )}
                      </span>
                    </div>

                    {tx.toUpiId && (
                      <div className="flex items-center gap-1 mt-1 text-[11px] font-mono text-slate-400">
                        <span>UPI:</span>
                        <span className="text-blue-400 font-medium truncate max-w-[200px]">
                          {tx.toUpiId}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Amount & 1-Tap Settle Actions */}
                <div className="flex items-center justify-between md:justify-end gap-3 pt-2 md:pt-0 border-t md:border-t-0 border-inherit/10">
                  <div className="text-left md:text-right">
                    <span className="text-base sm:text-lg font-black font-mono text-emerald-400 block leading-tight">
                      {formatINR(tx.amountPaise)}
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      {language === 'hi' ? 'सीधा ट्रांसफर' : 'Direct settle'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* Pay via UPI QR Button */}
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('medium');
                        onPayUPI({
                          fromUid: tx.fromUid,
                          toUid: tx.toUid,
                          toName: tx.toName,
                          amountPaise: tx.amountPaise,
                          toUpiId: tx.toUpiId,
                        });
                      }}
                      title="Scan UPI QR Code to Pay"
                      className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border active:scale-95 ${
                        isDark
                          ? 'bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border-indigo-500/30'
                          : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200'
                      }`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">UPI / QR</span>
                    </button>

                    {/* 1-Tap Record Settlement Button */}
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('heavy');
                        onQuickSettle({
                          fromUid: tx.fromUid,
                          toUid: tx.toUid,
                          amountPaise: tx.amountPaise,
                        });
                      }}
                      title="Record this settlement transfer"
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer active:scale-95"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>{language === 'hi' ? 'सेटल करें' : 'Settle'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
