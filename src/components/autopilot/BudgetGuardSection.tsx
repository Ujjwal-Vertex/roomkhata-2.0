import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { useTheme } from '../../context/ThemeContext';
import { budgetService } from '../../services/budgetService';
import { formatINR, rupeesToPaise } from '../../lib/currency';
import { triggerHaptic } from '../../lib/haptics';
import type { CategoryBudgetLimit, ExpenseCategory } from '../../types';
import { ShieldAlert, Plus, Trash2, CheckCircle2, AlertTriangle } from 'lucide-react';

interface Props {
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (err: string) => void;
}

const CATEGORIES: ExpenseCategory[] = [
  'Food',
  'Groceries',
  'Milk',
  'Gas',
  'Electricity',
  'Water',
  'Rent',
  'Internet',
  'Other',
];

export const BudgetGuardSection: React.FC<Props> = ({ onNotifySuccess, onNotifyError }) => {
  const { currentUser } = useAuth();
  const { roomId, expenses } = useRoom();
  const { isDark } = useTheme();

  const [budgets, setBudgets] = useState<CategoryBudgetLimit[]>([]);
  const [category, setCategory] = useState<ExpenseCategory>('Food');
  const [limitRupees, setLimitRupees] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!currentUser?.uid || !roomId) {
      setBudgets([]);
      return;
    }
    return budgetService.subscribeBudgets(roomId, setBudgets);
  }, [currentUser?.uid, roomId]);

  const monthPrefix = new Date().toISOString().slice(0, 7);

  const spentByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    expenses.forEach((e) => {
      if (!e.date?.startsWith(monthPrefix)) return;
      map[e.category] = (map[e.category] || 0) + (e.amountPaise || 0);
    });
    return map;
  }, [expenses, monthPrefix]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId || !currentUser) return;
    const limitPaise = rupeesToPaise(limitRupees);
    if (limitPaise <= 0) {
      onNotifyError('Enter a valid monthly budget amount.');
      return;
    }
    setSaving(true);
    triggerHaptic('medium');
    try {
      await budgetService.saveBudget(roomId, category, limitPaise, currentUser.uid);
      setLimitRupees('');
      onNotifySuccess(`${category} monthly budget set to ${formatINR(limitPaise)}!`);
    } catch (err: unknown) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to save budget.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-extrabold">Monthly Budget Guard</h3>
        <p className="text-[11px] opacity-65">
          Set category limits for {monthPrefix} — get soft alerts at 80% &amp; over-budget warnings
        </p>
      </div>

      {/* Add / Update Budget Form */}
      <form
        onSubmit={handleSave}
        className={`rounded-[22px] border p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 ${
          isDark ? 'bg-white/[0.04] border-white/12' : 'bg-white border-slate-200'
        }`}
      >
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
          className={`h-10 px-3 rounded-xl text-xs font-semibold border sm:w-44 ${
            isDark
              ? 'bg-black/30 border-white/15 text-white'
              : 'bg-slate-50 border-slate-200 text-slate-900'
          }`}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <input
          type="number"
          min="1"
          step="1"
          required
          value={limitRupees}
          onChange={(e) => setLimitRupees(e.target.value)}
          placeholder="Monthly limit ₹ (e.g. 6000)"
          className={`flex-1 h-10 px-3 rounded-xl text-xs font-mono font-bold border focus:outline-none ${
            isDark
              ? 'bg-black/30 border-white/15 text-white'
              : 'bg-slate-50 border-slate-200 text-slate-900'
          }`}
        />

        <button
          type="submit"
          disabled={saving}
          className="min-h-[40px] px-4 rounded-xl text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
          style={{ background: 'var(--rk-gradient)' }}
        >
          <Plus className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Set Limit'}</span>
        </button>
      </form>

      {budgets.length === 0 ? (
        <div
          className={`rounded-[24px] border p-8 text-center text-xs opacity-75 ${
            isDark ? 'bg-white/[0.03] border-white/10' : 'bg-white/75 border-slate-200'
          }`}
        >
          No category limits set yet. Add a monthly target for Food, Groceries, or Electricity!
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {budgets.map((b) => {
            const spent = spentByCategory[b.category] || 0;
            const pct = b.monthlyLimitPaise > 0 ? Math.round((spent / b.monthlyLimitPaise) * 100) : 0;
            const isOver = pct >= 100;
            const isWarn = !isOver && pct >= 80;
            const remaining = b.monthlyLimitPaise - spent;

            return (
              <div
                key={b.id}
                className={`rounded-[22px] border p-4 space-y-2.5 ${
                  isOver
                    ? 'border-rose-500/45 bg-rose-500/8'
                    : isWarn
                    ? 'border-amber-400/45 bg-amber-500/8'
                    : isDark
                    ? 'bg-white/[0.04] border-white/12'
                    : 'bg-white/90 border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-extrabold">{b.category}</span>
                      {isOver ? (
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-rose-500">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Over Budget
                        </span>
                      ) : isWarn ? (
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-500">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Near Limit
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-500">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          On Track
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] opacity-75 tabular-nums mt-0.5">
                      Spent {formatINR(spent)} of {formatINR(b.monthlyLimitPaise)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-sm font-extrabold font-mono tabular-nums ${
                        isOver ? 'text-rose-500' : isWarn ? 'text-amber-500' : 'text-emerald-500'
                      }`}
                    >
                      {pct}%
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (roomId) void budgetService.deleteBudget(roomId, b.id);
                      }}
                      aria-label="Delete budget limit"
                      className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isOver
                        ? 'bg-rose-500'
                        : isWarn
                        ? 'bg-amber-400'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>

                <p className="text-[11px] opacity-70 tabular-nums">
                  {remaining >= 0
                    ? `${formatINR(remaining)} left for this month`
                    : `${formatINR(Math.abs(remaining))} over monthly limit`}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
