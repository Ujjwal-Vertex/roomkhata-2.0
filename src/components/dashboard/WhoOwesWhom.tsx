import React from 'react';
import { useRoom } from '../../context/RoomContext';
import { useTheme } from '../../context/ThemeContext';
import { formatINR } from '../../lib/currency';
import { ArrowRight, CheckCircle2, HandCoins, QrCode, MessageCircle } from 'lucide-react';
import { DebtRelation } from '../../types';
import { MemberAvatar } from '../common/MemberAvatar';

interface Props {
  onQuickSettle?: (debt: DebtRelation) => void;
  onPayUPI?: (debt: DebtRelation) => void;
  onRemindWhatsApp?: (debt: DebtRelation) => void;
}

export const WhoOwesWhom: React.FC<Props> = ({ onQuickSettle, onPayUPI, onRemindWhatsApp }) => {
  const { financialSummary, members, isAdmin } = useRoom();
  const { isDark } = useTheme();
  const { debtRelations } = financialSummary;

  return (
    <div className="ios-glass-card rounded-3xl p-5 sm:p-6 transition-colors">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <HandCoins className="w-5 h-5" />
          </div>
          <div>
            <h3
              className={`text-base sm:text-lg font-bold tracking-tight ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              WHO OWES WHOM
            </h3>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Clear pending balances between room members
            </p>
          </div>
        </div>
        <span
          className={`ios-glass-tile text-xs font-semibold px-2.5 py-1 rounded-full ${
            isDark ? 'text-slate-300' : 'text-slate-700'
          }`}
        >
          {debtRelations.length} Pending
        </span>
      </div>

      {debtRelations.length === 0 ? (
        <div className="ios-glass-tile py-8 text-center rounded-2xl">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-90" />
          <p className={`text-sm font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
            All Balances Settled
          </p>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Nobody in this room owes money to anyone right now.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {debtRelations.map((debt, index) => {
            const fromMember = members.find((m) => m.uid === debt.fromUid);
            const toMember = members.find((m) => m.uid === debt.toUid);

            return (
              <div
                key={`${debt.fromUid}_${debt.toUid}_${index}`}
                className={`flex flex-col sm:flex-row items-start sm:items-center justify-between p-3.5 sm:p-4 rounded-2xl border transition-all gap-2.5 sm:gap-3 ${
                  isDark
                    ? 'bg-[#171E2B]/80 hover:bg-[#1E2738] border-white/[0.08]'
                    : 'bg-slate-50/80 hover:bg-slate-100/80 border-slate-200/80'
                }`}
              >
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MemberAvatar
                      name={debt.fromName}
                      photoURL={fromMember?.photoURL}
                      size="xs"
                    />
                    <span
                      className={`font-semibold text-sm sm:text-base truncate ${
                        isDark ? 'text-rose-300' : 'text-rose-600'
                      }`}
                    >
                      {debt.fromName}
                    </span>
                  </div>

                  <div className="flex items-center text-slate-500 shrink-0">
                    <ArrowRight className="w-4 h-4 sm:w-5 h-5 text-emerald-500" />
                  </div>

                  <div className="flex items-center gap-1.5 min-w-0">
                    <MemberAvatar
                      name={debt.toName}
                      photoURL={toMember?.photoURL}
                      size="xs"
                    />
                    <span
                      className={`font-semibold text-sm sm:text-base truncate ${
                        isDark ? 'text-emerald-300' : 'text-emerald-700'
                      }`}
                    >
                      {debt.toName}
                    </span>
                  </div>
                </div>

                <div
                  className={`flex items-center justify-between w-full sm:w-auto gap-2 pt-1.5 sm:pt-0 border-t sm:border-t-0 flex-wrap ${
                    isDark ? 'border-white/[0.08]' : 'border-slate-200'
                  }`}
                >
                  <span
                    className={`text-base sm:text-lg font-extrabold font-mono mr-1 ${
                      isDark ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {formatINR(debt.amountPaise)}
                  </span>

                  {onRemindWhatsApp && (
                    <button
                      onClick={() => onRemindWhatsApp(debt)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold transition-all shrink-0 cursor-pointer"
                      title="Send friendly payment reminder on WhatsApp"
                    >
                      <MessageCircle className="w-3.5 h-3.5 fill-emerald-500/20" />
                      <span>Remind</span>
                    </button>
                  )}

                  {onPayUPI && (
                    <button
                      onClick={() => onPayUPI(debt)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-600/15 hover:bg-cyan-600/25 border border-cyan-500/30 text-cyan-600 dark:text-cyan-400 text-xs font-semibold transition-all shrink-0 cursor-pointer"
                      title="Pay via UPI / Show QR Code"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Pay UPI</span>
                    </button>
                  )}

                  {isAdmin && onQuickSettle && (
                    <button
                      onClick={() => onQuickSettle(debt)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs transition-all shrink-0 cursor-pointer"
                    >
                      Settle
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
