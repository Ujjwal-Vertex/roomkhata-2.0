import React from 'react';
import { motion } from 'motion/react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import { AnimatedRupee } from '../common/AnimatedRupee';
import { Wallet, Receipt, PieChart, Lock, ArrowUpRight } from 'lucide-react';

interface Props {
  onNavigateToTab?: (tab: string) => void;
}

const cardMotion = (index: number) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.24, delay: index * 0.04, ease: [0.16, 1, 0.3, 1] as const },
  whileHover: { y: -2 },
  whileTap: { scale: 0.985 },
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

  const cards = [
    {
      id: 'total',
      tab: 'khata',
      label: 'Room Spend',
      icon: Wallet,
      accentBar: 'bg-emerald-500',
      iconTone: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
      valueColor: isDark ? 'text-white' : 'text-slate-900',
      value: <AnimatedRupee paise={financialSummary.totalExpensePaise} />,
      sub: `${expenses.length} recorded ${expenses.length === 1 ? 'bill' : 'bills'}`,
    },
    {
      id: 'paid',
      tab: 'khata',
      label: 'Paid by You',
      icon: Receipt,
      accentBar: 'bg-sky-500',
      iconTone: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
      valueColor: 'text-emerald-600 dark:text-[#4EE29A]',
      value: <AnimatedRupee paise={mySummary.totalPaidPaise} />,
      sub: 'Total out-of-pocket',
    },
    {
      id: 'share',
      tab: 'khata',
      label: 'Your Fair Share',
      icon: PieChart,
      accentBar: 'bg-indigo-500',
      iconTone: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
      valueColor: isDark ? 'text-indigo-300' : 'text-indigo-700',
      value: <AnimatedRupee paise={mySummary.totalSharePaise} />,
      sub: 'Your split portion',
    },
    {
      id: 'dues',
      tab: 'personal_dues',
      label: '1-on-1 Dues',
      icon: Lock,
      accentBar: 'bg-amber-500',
      iconTone: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
      valueColor:
        personalNetPaise > 0
          ? 'text-emerald-600 dark:text-emerald-400'
          : personalNetPaise < 0
          ? 'text-rose-600 dark:text-rose-400'
          : isDark
          ? 'text-slate-200'
          : 'text-slate-800',
      value:
        myActivePersonalDues.length === 0 ? (
          '₹0'
        ) : (
          <AnimatedRupee paise={personalNetPaise} showSign />
        ),
      sub:
        myActivePersonalDues.length === 0
          ? 'No private dues'
          : `${myActivePersonalDues.length} active ${myActivePersonalDues.length === 1 ? 'due' : 'dues'}`,
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5">
      {cards.map((card, idx) => {
        const Icon = card.icon;
        return (
          <motion.button
            key={card.id}
            type="button"
            onClick={() => handleCardClick(card.tab)}
            {...cardMotion(idx)}
            className="group rk-card rk-card-interactive p-4 text-left cursor-pointer flex flex-col justify-between min-h-[112px] relative overflow-hidden"
          >
            {/* Subtle top semantic hairline */}
            <span
              aria-hidden="true"
              className={`absolute top-0 inset-x-0 h-[2px] opacity-70 ${card.accentBar}`}
            />

            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${card.iconTone}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <span
                  className={`text-xs font-semibold truncate ${
                    isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {card.label}
                </span>
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-0 group-hover:opacity-60 transition-opacity text-slate-400" />
            </div>

            <p
              className={`text-xl sm:text-[23px] font-extrabold font-mono tabular-nums tracking-tight leading-tight truncate mt-2.5 ${card.valueColor}`}
            >
              {card.value}
            </p>

            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate tabular-nums mt-1">
              {card.sub}
            </p>
          </motion.button>
        );
      })}
    </div>
  );
};
