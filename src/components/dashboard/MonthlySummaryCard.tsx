import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  AreaChart,
  Area,
} from 'recharts';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { calculateRoomBalances } from '../../lib/balance';
import { formatINR } from '../../lib/currency';
import { triggerHaptic } from '../../lib/haptics';
import {
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  BarChart2,
  LineChart as LineChartIcon,
} from 'lucide-react';

interface Props {
  onNavigateToTab?: (tab: string) => void;
}

export const MonthlySummaryCard: React.FC<Props> = () => {
  const { expenses, settlements, members } = useRoom();
  const { currentUser, userProfile } = useAuth();
  const { isDark } = useTheme();

  const [chartMode, setChartMode] = useState<'comparison' | 'trend'>('comparison');

  const myUid = currentUser?.uid || '';
  const myName = userProfile?.name || currentUser?.displayName || 'You';

  const { thisMonthKey, lastMonthKey, thisMonthName, lastMonthName } = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const thisKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
    const prevDate = new Date(currentYear, currentMonth - 1, 1);
    const lastKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

    const thisName = now.toLocaleString('en-US', { month: 'short' });
    const lastName = prevDate.toLocaleString('en-US', { month: 'short' });

    return {
      thisMonthKey: thisKey,
      lastMonthKey: lastKey,
      thisMonthName: thisName,
      lastMonthName: lastName,
    };
  }, []);

  const {
    thisMonthMetrics,
    lastMonthMetrics,
    comparisonChartData,
    trendChartData,
    shareDiffPercent,
  } = useMemo(() => {
    const thisExpenses = expenses.filter((e) => e.date.startsWith(thisMonthKey));
    const thisSettlements = settlements.filter((s) => s.date.startsWith(thisMonthKey));

    const lastExpenses = expenses.filter((e) => e.date.startsWith(lastMonthKey));
    const lastSettlements = settlements.filter((s) => s.date.startsWith(lastMonthKey));

    const thisSummary = calculateRoomBalances(members, thisExpenses, thisSettlements, myUid);
    const lastSummary = calculateRoomBalances(members, lastExpenses, lastSettlements, myUid);

    const thisShare = thisSummary.mySummary.totalSharePaise;
    const thisPaid = thisSummary.mySummary.totalPaidPaise;
    const thisNet = thisSummary.mySummary.netBalancePaise;
    const thisDueToPay = thisNet < 0 ? Math.abs(thisNet) : 0;
    const thisDueToReceive = thisNet > 0 ? thisNet : 0;

    const lastShare = lastSummary.mySummary.totalSharePaise;
    const lastPaid = lastSummary.mySummary.totalPaidPaise;
    const lastNet = lastSummary.mySummary.netBalancePaise;
    const lastDueToPay = lastNet < 0 ? Math.abs(lastNet) : 0;
    const lastDueToReceive = lastNet > 0 ? lastNet : 0;

    let shareDiff = 0;
    if (lastShare > 0) {
      shareDiff = Math.round(((thisShare - lastShare) / lastShare) * 100);
    }

    const compData = [
      {
        metric: 'Your Share',
        [lastMonthName]: Math.round(lastShare / 100),
        [thisMonthName]: Math.round(thisShare / 100),
      },
      {
        metric: 'Paid Out',
        [lastMonthName]: Math.round(lastPaid / 100),
        [thisMonthName]: Math.round(thisPaid / 100),
      },
      {
        metric: 'Pending Due',
        [lastMonthName]: Math.round(lastDueToPay / 100),
        [thisMonthName]: Math.round(thisDueToPay / 100),
      },
    ];

    const getWeeklyShare = (monthExp: typeof expenses) => {
      const weeks = [0, 0, 0, 0];
      monthExp.forEach((e) => {
        const day = parseInt(e.date.split('-')[2], 10) || 1;
        let weekIdx = 0;
        if (day <= 7) weekIdx = 0;
        else if (day <= 14) weekIdx = 1;
        else if (day <= 21) weekIdx = 2;
        else weekIdx = 3;

        const mySplit = e.splitDetails?.find((d) => d.uid === myUid);
        if (mySplit) {
          weeks[weekIdx] += mySplit.sharePaise;
        } else if (Array.isArray(e.splitBetween) && e.splitBetween.includes(myUid)) {
          const count = e.splitBetween.length || 1;
          weeks[weekIdx] += Math.floor(e.amountPaise / count);
        } else if (e.paidByUid === myUid && (!e.splitBetween || e.splitBetween.length === 0)) {
          weeks[weekIdx] += e.amountPaise;
        }
      });
      return weeks;
    };

    const thisWeeks = getWeeklyShare(thisExpenses);
    const lastWeeks = getWeeklyShare(lastExpenses);

    const trendData = [
      { week: 'W1', [lastMonthName]: Math.round(lastWeeks[0] / 100), [thisMonthName]: Math.round(thisWeeks[0] / 100) },
      { week: 'W2', [lastMonthName]: Math.round(lastWeeks[1] / 100), [thisMonthName]: Math.round(thisWeeks[1] / 100) },
      { week: 'W3', [lastMonthName]: Math.round(lastWeeks[2] / 100), [thisMonthName]: Math.round(thisWeeks[2] / 100) },
      { week: 'W4', [lastMonthName]: Math.round(lastWeeks[3] / 100), [thisMonthName]: Math.round(thisWeeks[3] / 100) },
    ];

    return {
      thisMonthMetrics: {
        sharePaise: thisShare,
        paidPaise: thisPaid,
        dueToPayPaise: thisDueToPay,
        dueToReceivePaise: thisDueToReceive,
      },
      lastMonthMetrics: {
        sharePaise: lastShare,
        paidPaise: lastPaid,
        dueToPayPaise: lastDueToPay,
        dueToReceivePaise: lastDueToReceive,
      },
      comparisonChartData: compData,
      trendChartData: trendData,
      shareDiffPercent: shareDiff,
    };
  }, [expenses, settlements, members, myUid, thisMonthKey, lastMonthKey, thisMonthName, lastMonthName]);

  const customTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div
          className={`p-2.5 rounded-xl text-xs shadow-lg border ${
            isDark ? 'bg-[#121A16] border-white/15 text-white' : 'bg-white border-slate-200 text-slate-800'
          }`}
        >
          <p className="font-bold text-xs mb-1 text-slate-500">{label}</p>
          {payload.map((entry: any, index: number) => (
            <div key={`item-${index}`} className="flex items-center justify-between gap-4 text-xs">
              <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-300">
                <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: entry.color }} />
                {entry.name}
              </span>
              <span className="font-mono font-bold tabular-nums">₹{entry.value.toLocaleString('en-IN')}</span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <section aria-label="Monthly Summary" className="rk-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-200/80 dark:border-white/[0.08]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Calendar className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className={`text-sm sm:text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Monthly Trend · {thisMonthName} vs {lastMonthName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {myName}&apos;s spending &amp; payments compared to last month
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/[0.05] text-xs font-semibold self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setChartMode('comparison');
            }}
            className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              chartMode === 'comparison'
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {chartMode === 'comparison' && (
              <motion.span
                layoutId="monthlyChartModeTab"
                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-white dark:bg-[#17211C] shadow-2xs"
              />
            )}
            <BarChart2 className="w-3.5 h-3.5 relative z-10" />
            <span className="relative z-10">Compare</span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setChartMode('trend');
            }}
            className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              chartMode === 'trend'
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {chartMode === 'trend' && (
              <motion.span
                layoutId="monthlyChartModeTab"
                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-white dark:bg-[#17211C] shadow-2xs"
              />
            )}
            <LineChartIcon className="w-3.5 h-3.5 relative z-10" />
            <span className="relative z-10">Weekly</span>
          </button>
        </div>
      </div>

      {/* Flat Whitespace Metrics Row (zero nested boxes) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/75 dark:divide-white/[0.08]">
        <div className="py-2 sm:py-0 sm:pr-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Your {thisMonthName} Share</span>
            {lastMonthMetrics.sharePaise > 0 && (
              <span
                className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
                  shareDiffPercent > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : shareDiffPercent < 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500'
                }`}
              >
                {shareDiffPercent > 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                ) : shareDiffPercent < 0 ? (
                  <ArrowDownRight className="w-3.5 h-3.5" />
                ) : (
                  <Minus className="w-3.5 h-3.5" />
                )}
                {Math.abs(shareDiffPercent)}%
              </span>
            )}
          </div>
          <p className={`text-lg font-extrabold font-mono tabular-nums mt-1 ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {formatINR(thisMonthMetrics.sharePaise)}
          </p>
          <p className="text-xs text-slate-400 font-mono tabular-nums">
            {lastMonthName}: {formatINR(lastMonthMetrics.sharePaise)}
          </p>
        </div>

        <div className="py-2 sm:py-0 sm:px-4">
          <span className="text-xs text-slate-500 dark:text-slate-400 block">Paid Out</span>
          <p className="text-lg font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {formatINR(thisMonthMetrics.paidPaise)}
          </p>
          <p className="text-xs text-slate-400 font-mono tabular-nums">
            {lastMonthName}: {formatINR(lastMonthMetrics.paidPaise)}
          </p>
        </div>

        <div className="py-2 sm:py-0 sm:pl-4">
          <span className="text-xs text-slate-500 dark:text-slate-400 block">
            {thisMonthMetrics.dueToPayPaise > 0
              ? 'You Owe'
              : thisMonthMetrics.dueToReceivePaise > 0
              ? 'Owed to You'
              : 'Monthly Status'}
          </span>
          <p
            className={`text-lg font-extrabold font-mono tabular-nums mt-1 ${
              thisMonthMetrics.dueToPayPaise > 0
                ? 'text-rose-600 dark:text-rose-400'
                : thisMonthMetrics.dueToReceivePaise > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : isDark
                ? 'text-white'
                : 'text-slate-900'
            }`}
          >
            {thisMonthMetrics.dueToPayPaise > 0
              ? formatINR(thisMonthMetrics.dueToPayPaise)
              : thisMonthMetrics.dueToReceivePaise > 0
              ? formatINR(thisMonthMetrics.dueToReceivePaise)
              : '₹0'}
          </p>
          <p className="text-xs text-slate-400 font-mono tabular-nums">
            {lastMonthName}:{' '}
            {lastMonthMetrics.dueToPayPaise > 0
              ? formatINR(lastMonthMetrics.dueToPayPaise)
              : lastMonthMetrics.dueToReceivePaise > 0
              ? `+${formatINR(lastMonthMetrics.dueToReceivePaise)}`
              : '₹0'}
          </p>
        </div>
      </div>

      {/* Chart */}
      <div className="w-full h-44 min-h-[168px]">
        <ResponsiveContainer width="100%" height="100%">
          {chartMode === 'comparison' ? (
            <BarChart
              data={comparisonChartData}
              margin={{ top: 8, right: 10, left: -16, bottom: 0 }}
              barGap={6}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={isDark ? 'rgba(255,255,255,0.08)' : '#e2e8f0'}
                vertical={false}
              />
              <XAxis
                dataKey="metric"
                tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#475569' }}
                tickLine={false}
                axisLine={{ stroke: isDark ? '#334155' : '#e2e8f0' }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#475569' }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(val) => `₹${val}`}
              />
              <Tooltip content={customTooltip} />
              <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} iconSize={10} />
              <Bar dataKey={lastMonthName} fill={isDark ? '#475569' : '#94a3b8'} radius={[6, 6, 0, 0]} maxBarSize={32} />
              <Bar dataKey={thisMonthName} fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={32} />
            </BarChart>
          ) : (
            <AreaChart
              data={trendChartData}
              margin={{ top: 8, right: 10, left: -16, bottom: 0 }}
            >
              <defs>
                <linearGradient id="colorThis" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="colorLast" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#94a3b8" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#94a3b8" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={isDark ? 'rgba(255,255,255,0.08)' : '#e2e8f0'}
                vertical={false}
              />
              <XAxis
                dataKey="week"
                tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#475569' }}
                tickLine={false}
                axisLine={{ stroke: isDark ? '#334155' : '#e2e8f0' }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#475569' }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(val) => `₹${val}`}
              />
              <Tooltip content={customTooltip} />
              <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} iconSize={10} />
              <Area
                type="monotone"
                dataKey={lastMonthName}
                stroke={isDark ? '#64748b' : '#94a3b8'}
                strokeDasharray="4 4"
                fillOpacity={1}
                fill="url(#colorLast)"
              />
              <Area
                type="monotone"
                dataKey={thisMonthName}
                stroke="#10b981"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#colorThis)"
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
    </section>
  );
};
