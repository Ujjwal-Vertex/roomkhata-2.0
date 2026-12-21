import React, { useMemo } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useTheme } from '../../context/ThemeContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { computeRoomSpendInsights } from '../../lib/spendInsights';
import { formatINR } from '../../lib/currency';
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Repeat,
  ArrowRight,
  Sparkles,
} from 'lucide-react';

interface Props {
  onNavigateToTab: (tab: string) => void;
  onQuickAddRecurring?: (title: string, category: string) => void;
}

export const SmartInsightsCard: React.FC<Props> = ({ onNavigateToTab }) => {
  const { expenses } = useRoom();
  const { isDark } = useTheme();
  const { budgetSettings } = useSubscription();

  const insights = useMemo(
    () =>
      computeRoomSpendInsights(
        expenses,
        budgetSettings.monthlyBudgetINR,
        budgetSettings.alertThresholdPercent
      ),
    [expenses, budgetSettings.monthlyBudgetINR, budgetSettings.alertThresholdPercent]
  );

  if (expenses.length === 0) return null;

  const isUp = insights.momDeltaPercent !== null && insights.momDeltaPercent > 0;
  const isDown = insights.momDeltaPercent !== null && insights.momDeltaPercent < 0;

  return (
    <div className="rk-card p-4 sm:p-5 space-y-3.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-white/[0.08]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className={`text-sm font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Smart Spend Guard
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {insights.currentMonthLabel} forecast &amp; anomaly alerts
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateToTab('reports')}
          className="text-xs font-bold inline-flex items-center gap-1 hover:underline cursor-pointer shrink-0"
          style={{ color: 'var(--rk-accent)' }}
        >
          <span>Reports</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Month-over-Month + Projected Run-rate */}
      <div className="grid grid-cols-2 gap-3">
        <div
          className={`p-3 rounded-2xl border ${
            isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-slate-50/85 border-slate-200/80'
          }`}
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            vs {insights.previousMonthLabel}
          </span>
          {insights.momDeltaPercent === null ? (
            <span className={`text-sm font-bold block mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              First Month
            </span>
          ) : (
            <span
              className={`text-sm font-mono font-bold tabular-nums inline-flex items-center gap-1 mt-0.5 ${
                isUp
                  ? 'text-rose-600 dark:text-rose-400'
                  : isDown
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : isDark
                  ? 'text-white'
                  : 'text-slate-900'
              }`}
            >
              {isUp ? (
                <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <TrendingDown className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {insights.momDeltaPercent >= 0 ? '+' : ''}
                {insights.momDeltaPercent}%
              </span>
            </span>
          )}
        </div>

        <div
          className={`p-3 rounded-2xl border ${
            isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-slate-50/85 border-slate-200/80'
          }`}
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Month-End Pace
          </span>
          <span
            className={`text-sm font-mono font-bold tabular-nums block mt-0.5 ${
              insights.budgetStatus === 'exceeded'
                ? 'text-rose-600 dark:text-rose-400'
                : insights.budgetStatus === 'warning'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatINR(insights.projectedMonthPaise)}
          </span>
        </div>
      </div>

      {/* Category Anomaly Alert */}
      {insights.anomalies.length > 0 && (
        <div
          className={`p-3 rounded-2xl border flex items-start gap-2.5 text-xs ${
            isDark
              ? 'bg-amber-500/10 border-amber-500/25 text-amber-200'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-bold">
              {insights.anomalies[0].category} is +{insights.anomalies[0].deltaPercent}% higher
            </p>
            <p className="opacity-85 mt-0.5 tabular-nums">
              {formatINR(insights.anomalies[0].currentPaise)} this month vs{' '}
              {formatINR(insights.anomalies[0].previousPaise)} last month
            </p>
          </div>
        </div>
      )}

      {/* Recurring Bills Tracker */}
      {insights.recurringHints.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Repeat className="w-3 h-3" />
              <span>Recurring Monthly Bills</span>
            </span>
            <button
              type="button"
              onClick={() => onNavigateToTab('khata')}
              className="text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Manage →
            </button>
          </div>

          <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
            {insights.recurringHints.slice(0, 3).map((rec) => (
              <div
                key={rec.title}
                className="py-1.5 flex items-center justify-between gap-2 text-xs"
              >
                <span className={`font-semibold truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                  {rec.title}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    ~{formatINR(rec.typicalPaise)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold ${
                      rec.loggedThisMonth
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {rec.loggedThisMonth ? 'Logged' : 'Due'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
