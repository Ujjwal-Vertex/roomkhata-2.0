import React from 'react';
import { motion } from 'motion/react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import { AnimatedRupee } from '../common/AnimatedRupee';
import { Wallet, Receipt, PieChart, Lock } from 'lucide-react';

interface Props {
  onNavigateToTab?: (tab: string) => void;
}

const cardMotion = (index: number) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.24, delay: index * 0.045, ease: [0.16, 1, 0.3, 1] as const },
  whileHover: { y: -2 },
  whileTap: { scale: 0.98 },
});

export const SummaryCards: React.FC<Props> = ({ onNavigateToTab }) => {
  const { financialSummary, personalDues, expenses } = useRoom();
  const { currentUser } = useAuth();
  const { isDark } = useTheme();
  const { mySummary } = financialSummary;

  const myActivePersonalDues = personalDues.filter(
    (d) =>
      d.status !== 'settled' &&
      (d.lenderUid === currentUser?.uid || d.borrowerUid === currentUser?.uid)
  );

  const myPersonalLentPaise = myActivePersonalDues
    .filter((d) => d.lenderUid === currentUser?.uid)
    .reduce((acc, curr) => acc + curr.remainingPaise, 0);

  const myPersonalBorrowedPaise = myActivePersonalDues
    .filter((d) => d.borrowerUid === currentUser?.uid)
    .reduce((acc, curr) => acc + curr.remainingPaise, 0);

  const handleCardClick = (tab: string) => {
    triggerHaptic('medium');
    if (onNavigateToTab) onNavigateToTab(tab);
  };

  const personalNetPaise = myPersonalLentPaise - myPersonalBorrowedPaise;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {/* 1. Total Room Spend */}
      <motion.button
        type="button"
        onClick={() => handleCardClick('khata')}
        {...cardMotion(0)}
        className="rk-card rk-card-interactive p-4 sm:p-5 text-left cursor-pointer flex flex-col justify-between min-h-[116px]"
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span
            className={`text-xs sm:text-[13px] font-semibold truncate ${
              isDark ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            Total Room Spend
          </span>
          <div className="w-8 h-8 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
        </div>

        <p
          className={`text-xl sm:text-2xl font-extrabold font-mono tabular-nums leading-tight truncate my-1.5 ${
            isDark ? 'text-white' : 'text-slate-900'
          }`}
        >
          <AnimatedRupee paise={financialSummary.totalExpensePaise} />
        </p>

        <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
          {expenses.length} recorded {expenses.length === 1 ? 'bill' : 'bills'}
        </p>
      </motion.button>

      {/* 2. Paid by You */}
      <motion.button
        type="button"
        onClick={() => handleCardClick('khata')}
        {...cardMotion(1)}
        className="rk-card rk-card-interactive p-4 sm:p-5 text-left cursor-pointer flex flex-col justify-between min-h-[116px]"
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span
            className={`text-xs sm:text-[13px] font-semibold truncate ${
              isDark ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            Paid by You
          </span>
          <div className="w-8 h-8 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Receipt className="w-4 h-4" />
          </div>
        </div>

        <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums leading-tight truncate my-1.5 text-emerald-600 dark:text-[#4EE29A]">
          <AnimatedRupee paise={mySummary.totalPaidPaise} />
        </p>

        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
          Out-of-pocket payments
        </p>
      </motion.button>

      {/* 3. Your Fair Share */}
      <motion.button
        type="button"
        onClick={() => handleCardClick('khata')}
        {...cardMotion(2)}
        className="rk-card rk-card-interactive p-4 sm:p-5 text-left cursor-pointer flex flex-col justify-between min-h-[116px]"
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span
            className={`text-xs sm:text-[13px] font-semibold truncate ${
              isDark ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            Your Fair Share
          </span>
          <div className="w-8 h-8 rounded-xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <PieChart className="w-4 h-4" />
          </div>
        </div>

        <p
          className={`text-xl sm:text-2xl font-extrabold font-mono tabular-nums leading-tight truncate my-1.5 ${
            isDark ? 'text-indigo-300' : 'text-indigo-700'
          }`}
        >
          <AnimatedRupee paise={mySummary.totalSharePaise} />
        </p>

        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
          Your split consumption
        </p>
      </motion.button>

      {/* 4. Private 1-on-1 Dues */}
      <motion.button
        type="button"
        onClick={() => handleCardClick('personal_dues')}
        {...cardMotion(3)}
        className="rk-card rk-card-interactive p-4 sm:p-5 text-left cursor-pointer flex flex-col justify-between min-h-[116px]"
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span
            className={`text-xs sm:text-[13px] font-semibold truncate ${
              isDark ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            1-on-1 Dues
          </span>
          <div className="w-8 h-8 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </div>
        </div>

        <p
          className={`text-xl sm:text-2xl font-extrabold font-mono tabular-nums leading-tight truncate my-1.5 ${
            personalNetPaise > 0
              ? 'text-emerald-600 dark:text-emerald-400'
              : personalNetPaise < 0
              ? 'text-rose-600 dark:text-rose-400'
              : isDark
              ? 'text-slate-200'
              : 'text-slate-800'
          }`}
        >
          {myActivePersonalDues.length === 0 ? (
            '₹0'
          ) : (
            <AnimatedRupee paise={personalNetPaise} showSign />
          )}
        </p>

        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
          {myActivePersonalDues.length === 0
            ? 'No private peer dues'
            : `${myActivePersonalDues.length} active private ${myActivePersonalDues.length === 1 ? 'due' : 'dues'}`}
        </p>
      </motion.button>
    </div>
  );
};
