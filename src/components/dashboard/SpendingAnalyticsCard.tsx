import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { useRoom } from '../../context/RoomContext';
import { useTheme } from '../../context/ThemeContext';
import { formatINR, paiseToRupees } from '../../lib/currency';
import { Expense } from '../../types';
import { PieChart } from 'lucide-react';

interface Props {
  onNavigateToTab: (tab: string) => void;
  filteredExpenses?: Expense[];
  dateLabel?: string;
}

const CATEGORY_COLORS: Record<string, string> = {
  Groceries: '#10B981',
  Food: '#F59E0B',
  Milk: '#3B82F6',
  Electricity: '#EAB308',
  Gas: '#F97316',
  Internet: '#06B6D4',
  Rent: '#8B5CF6',
  Water: '#0EA5E9',
  Other: '#94A3B8',
};

export const SpendingAnalyticsCard: React.FC<Props> = ({
  onNavigateToTab,
  filteredExpenses,
  dateLabel,
}) => {
  const { expenses, financialSummary } = useRoom();
  const { isDark } = useTheme();

  const sourceExpenses = filteredExpenses ?? expenses;

  const { categoryStats, totalPaise, topSpender } = useMemo(() => {
    const map = new Map<string, number>();
    let sum = 0;
    const payerMap = new Map<string, { name: string; totalPaise: number }>();

    sourceExpenses.forEach((exp) => {
      const amt = exp.amountPaise || 0;
      sum += amt;
      map.set(exp.category, (map.get(exp.category) || 0) + amt);
      const prev = payerMap.get(exp.paidByUid) || { name: exp.paidByName, totalPaise: 0 };
      prev.totalPaise += amt;
      payerMap.set(exp.paidByUid, prev);
    });

    const divisor = sum || 1;
    const stats = Array.from(map.entries())
      .map(([category, amountPaise]) => ({
        category,
        amountPaise,
        amountRupees: Math.round(paiseToRupees(amountPaise)),
        percent: Math.min(100, Math.round((amountPaise / divisor) * 100)),
        colorHex: CATEGORY_COLORS[category] || CATEGORY_COLORS.Other,
      }))
      .sort((a, b) => b.amountPaise - a.amountPaise);

    const sortedPayers = Array.from(payerMap.values()).sort((a, b) => b.totalPaise - a.totalPaise);
    const fallbackTop = [...financialSummary.memberBalances].sort(
      (a, b) => b.totalPaidPaise - a.totalPaidPaise
    )[0];

    return {
      categoryStats: stats,
      totalPaise: sum,
      topSpender: sortedPayers[0]?.totalPaise
        ? sortedPayers[0].name
        : fallbackTop?.totalPaidPaise
        ? fallbackTop.name
        : null,
    };
  }, [sourceExpenses, financialSummary.memberBalances]);

  if (sourceExpenses.length === 0) return null;

  const topChartStats = categoryStats.slice(0, 6);

  return (
    <div className="rk-card p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-white/[0.08]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--rk-accent-soft)', color: 'var(--rk-accent)' }}
          >
            <PieChart className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className={`text-sm font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Spending by Category
            </h4>
            {dateLabel && (
              <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                {dateLabel} · {formatINR(totalPaise)}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateToTab('reports')}
          className="text-xs font-bold hover:underline cursor-pointer shrink-0"
          style={{ color: 'var(--rk-accent)' }}
        >
          Full Report →
        </button>
      </div>

      {topSpender && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Top contributor:{' '}
          <strong className={isDark ? 'text-white' : 'text-slate-900'}>{topSpender}</strong>
        </p>
      )}

      {/* Recharts Category Distribution Chart */}
      <div className="w-full h-[175px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={topChartStats} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'}
              vertical={false}
            />
            <XAxis
              dataKey="category"
              tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#475569' }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#475569' }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(val) => `₹${val}`}
            />
            <Tooltip
              cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0].payload as (typeof topChartStats)[number];
                return (
                  <div
                    className={`p-2.5 rounded-xl text-xs shadow-lg border ${
                      isDark
                        ? 'bg-[#121A16] border-white/15 text-white'
                        : 'bg-white border-slate-200 text-slate-900'
                    }`}
                  >
                    <p className="font-bold">{row.category}</p>
                    <p
                      className="font-mono font-bold tabular-nums"
                      style={{ color: 'var(--rk-accent)' }}
                    >
                      {formatINR(row.amountPaise)} ({row.percent}%)
                    </p>
                  </div>
                );
              }}
            />
            <Bar dataKey="amountRupees" radius={[8, 8, 2, 2]} maxBarSize={32}>
              {topChartStats.map((entry) => (
                <Cell key={entry.category} fill={entry.colorHex} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Category Share Bars */}
      <div className="space-y-2.5 pt-1">
        {topChartStats.map((stat) => (
          <div key={stat.category} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: stat.colorHex }}
                />
                <span className={`font-semibold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {stat.category}
                </span>
                <span className="text-slate-400 tabular-nums">{stat.percent}%</span>
              </span>
              <span
                className="font-mono font-bold tabular-nums shrink-0"
                style={{ color: isDark ? '#F0FAF5' : '#0F241B' }}
              >
                {formatINR(stat.amountPaise)}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.max(4, stat.percent)}%`,
                  backgroundColor: stat.colorHex,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
