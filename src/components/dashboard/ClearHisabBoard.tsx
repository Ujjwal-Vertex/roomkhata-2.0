import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import { formatINR } from '../../lib/currency';
import { getPairwiseItemizedBreakdown } from '../../lib/balance';
import { DebtRelation } from '../../types';
import { MemberAvatar } from '../common/MemberAvatar';
import {
  CheckCircle2,
  QrCode,
  MessageCircle,
  Users,
  ChevronDown,
  Check,
} from 'lucide-react';

interface Props {
  onQuickSettle: (debt: DebtRelation) => void;
  onPayUPI: (debt: DebtRelation) => void;
  onRemindWhatsApp: (debt: DebtRelation) => void;
  onNavigateToTab?: (tab: string) => void;
}

type FilterTab = 'all' | 'receivable' | 'payable' | 'settled';

export const ClearHisabBoard: React.FC<Props> = ({
  onQuickSettle,
  onPayUPI,
  onRemindWhatsApp,
}) => {
  const { members, expenses, settlements, financialSummary } = useRoom();
  const { currentUser, userProfile } = useAuth();
  const { isDark } = useTheme();

  const myUid = currentUser?.uid || '';
  const myName = userProfile?.name || currentUser?.displayName || 'Your Account';
  const mySummary = financialSummary.mySummary;

  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [expandedOtherUid, setExpandedOtherUid] = useState<string | null>(null);

  const myRoommateDebts = useMemo(() => {
    if (!myUid || members.length <= 1) return [];

    return members
      .filter((m) => m.uid !== myUid)
      .map((other) => {
        const toPay = financialSummary.debtRelations.find(
          (d) => d.fromUid === myUid && d.toUid === other.uid
        );
        const toReceive = financialSummary.debtRelations.find(
          (d) => d.fromUid === other.uid && d.toUid === myUid
        );

        let status: 'to_receive' | 'to_pay' | 'settled' = 'settled';
        let amountPaise = 0;

        if (toReceive && toReceive.amountPaise > 0) {
          status = 'to_receive';
          amountPaise = toReceive.amountPaise;
        } else if (toPay && toPay.amountPaise > 0) {
          status = 'to_pay';
          amountPaise = toPay.amountPaise;
        }

        return {
          other,
          status,
          amountPaise,
          debtRelation: toReceive || toPay || {
            fromUid: myUid,
            fromName: myName,
            toUid: other.uid,
            toName: other.name,
            amountPaise: 0,
          },
        };
      })
      .sort((a, b) => {
        if (a.status === 'to_pay' && b.status !== 'to_pay') return -1;
        if (b.status === 'to_pay' && a.status !== 'to_pay') return 1;
        if (a.status === 'to_receive' && b.status !== 'to_receive') return -1;
        if (b.status === 'to_receive' && a.status !== 'to_receive') return 1;
        return b.amountPaise - a.amountPaise;
      });
  }, [myUid, members, financialSummary.debtRelations, myName]);

  const countReceivable = myRoommateDebts.filter((d) => d.status === 'to_receive').length;
  const countPayable = myRoommateDebts.filter((d) => d.status === 'to_pay').length;
  const countSettled = myRoommateDebts.filter((d) => d.status === 'settled').length;

  const displayedDebts = useMemo(() => {
    if (filterTab === 'receivable') return myRoommateDebts.filter((d) => d.status === 'to_receive');
    if (filterTab === 'payable') return myRoommateDebts.filter((d) => d.status === 'to_pay');
    if (filterTab === 'settled') return myRoommateDebts.filter((d) => d.status === 'settled');
    return myRoommateDebts;
  }, [myRoommateDebts, filterTab]);

  const toggleExpand = (otherUid: string) => {
    triggerHaptic('light');
    setExpandedOtherUid((prev) => (prev === otherUid ? null : otherUid));
  };

  return (
    <div className="rk-card p-4 sm:p-5 space-y-4">
      {/* Header & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-200/80 dark:border-white/[0.08]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Users className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <h3 className={`text-sm sm:text-base font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Roommate Balances
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Clear 1-on-1 ledger with every roommate
            </p>
          </div>
        </div>

        {/* Clean Animated Segmented Tabs */}
        <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-white/[0.05] text-xs font-semibold shrink-0 overflow-x-auto">
          {(
            [
              { id: 'all', label: `All (${myRoommateDebts.length})`, activeBg: 'bg-white dark:bg-[#17211C]', activeText: 'text-slate-900 dark:text-white', idleText: 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white' },
              { id: 'receivable', label: `To Get (${countReceivable})`, activeBg: 'bg-emerald-600', activeText: 'text-white', idleText: 'text-emerald-700 dark:text-emerald-400 hover:opacity-80' },
              { id: 'payable', label: `To Pay (${countPayable})`, activeBg: 'bg-rose-600', activeText: 'text-white', idleText: 'text-rose-700 dark:text-rose-400 hover:opacity-80' },
              { id: 'settled', label: `Settled (${countSettled})`, activeBg: 'bg-white dark:bg-[#17211C]', activeText: 'text-slate-900 dark:text-white', idleText: 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white' },
            ] as const
          ).map((tab) => {
            const active = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`relative px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active ? tab.activeText : tab.idleText
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="hisabFilterTab"
                    transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                    className={`absolute inset-0 rounded-lg shadow-2xs ${tab.activeBg}`}
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Roommates Clean Flat List */}
      {displayedDebts.length === 0 ? (
        <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
          <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-500" />
          <p className={`font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
            {filterTab === 'receivable'
              ? 'No roommates owe you right now.'
              : filterTab === 'payable'
              ? 'You owe nothing to any roommate.'
              : filterTab === 'settled'
              ? 'No settled balances yet.'
              : 'No roommates connected yet.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/75 dark:divide-white/[0.07]">
          {displayedDebts.map(({ other, status, amountPaise, debtRelation }, idx) => {
            const isExpanded = expandedOtherUid === other.uid;
            const breakdown = isExpanded
              ? getPairwiseItemizedBreakdown(myUid, other.uid, expenses, settlements)
              : [];

            return (
              <motion.div
                key={other.uid}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(idx * 0.035, 0.2), ease: [0.16, 1, 0.3, 1] }}
                className="py-3.5 first:pt-1 last:pb-1"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Left: Avatar & Readable Standing */}
                  <div className="flex items-center gap-3 min-w-0">
                    <MemberAvatar
                      name={other.name}
                      photoURL={other.photoURL}
                      size="sm"
                      isAdmin={other.role === 'admin'}
                    />

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`font-bold text-sm truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {other.name}
                        </span>
                        {other.role === 'admin' && (
                          <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                            · Room Admin
                          </span>
                        )}
                      </div>

                      <div className="text-xs sm:text-[13px] mt-0.5">
                        {status === 'to_receive' ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            Owes you <strong className="font-mono tabular-nums">{formatINR(amountPaise)}</strong>
                          </span>
                        ) : status === 'to_pay' ? (
                          <span className="text-rose-600 dark:text-rose-400 font-semibold">
                            You owe <strong className="font-mono tabular-nums">{formatINR(amountPaise)}</strong>
                          </span>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 font-medium">
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span>All settled</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Friendly Touch Actions */}
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {status === 'to_pay' && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        onClick={() => onPayUPI(debtRelation)}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Pay UPI</span>
                      </motion.button>
                    )}

                    {status === 'to_receive' && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        onClick={() => onRemindWhatsApp(debtRelation)}
                        className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                          isDark
                            ? 'border-white/[0.12] bg-white/[0.05] text-emerald-400 hover:bg-white/[0.1]'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Remind</span>
                      </motion.button>
                    )}

                    {status !== 'settled' && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        onClick={() => onQuickSettle(debtRelation)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        Settle
                      </motion.button>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleExpand(other.uid)}
                      className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                        isDark
                          ? 'border-white/[0.1] text-slate-300 hover:bg-white/[0.06]'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                      title={isExpanded ? 'Hide breakdown' : 'View breakdown'}
                    >
                      <span>{isExpanded ? 'Hide' : 'Details'}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Expandable Pairwise Breakdown */}
                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className={`mt-3 p-3.5 rounded-2xl border text-xs space-y-2.5 ${
                        isDark ? 'bg-black/25 border-white/[0.08]' : 'bg-slate-50/90 border-slate-200/80'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <span>Shared history with {other.name}</span>
                        <span className="font-mono tabular-nums">{breakdown.length} entries</span>
                      </div>

                      {breakdown.length === 0 ? (
                        <p className="text-xs text-slate-500 py-1">No shared transactions yet.</p>
                      ) : (
                        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] max-h-48 overflow-y-auto">
                          {breakdown.map((item) => {
                            const isPayerMe = item.payerUid === myUid;
                            return (
                              <div
                                key={item.id}
                                className="py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <span className={`font-semibold truncate block ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                    {item.title}
                                  </span>
                                  <span className="text-xs text-slate-500 dark:text-slate-400">
                                    {item.date} · {isPayerMe ? 'Paid by you' : `Paid by ${item.payerName}`}
                                  </span>
                                </div>
                                <span
                                  className={`font-mono font-bold tabular-nums shrink-0 ${
                                    item.effectOnNetPaise > 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }`}
                                >
                                  {item.effectOnNetPaise > 0 ? '+' : ''}
                                  {formatINR(item.effectOnNetPaise)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between font-bold text-xs">
                        <span className="text-slate-500 dark:text-slate-400">Net Result</span>
                        <span
                          className={`font-mono tabular-nums ${
                            status === 'to_receive'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : status === 'to_pay'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {status === 'to_receive'
                            ? `+${formatINR(amountPaise)} owed to you`
                            : status === 'to_pay'
                            ? `-${formatINR(amountPaise)} you owe`
                            : '₹0 (Settled)'}
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Clean Footer Math Summary */}
      <div className="pt-3 border-t border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 flex-wrap gap-2">
        <span className="tabular-nums">
          You paid {formatINR(mySummary.totalPaidPaise)} − Fair share {formatINR(mySummary.totalSharePaise)} ={' '}
          <strong
            className={
              mySummary.netBalancePaise > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : mySummary.netBalancePaise < 0
                ? 'text-rose-600 dark:text-rose-400'
                : ''
            }
          >
            {formatINR(mySummary.netBalancePaise, true)}
          </strong>
        </span>
      </div>
    </div>
  );
};
