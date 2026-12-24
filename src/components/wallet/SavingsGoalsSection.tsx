import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { savingsGoalService } from '../../services/savingsGoalService';
import { formatINR, rupeesToPaise } from '../../lib/currency';
import { triggerHaptic } from '../../lib/haptics';
import type { PersonalSavingsGoal } from '../../types';
import { Target, Plus, Trash2, CheckCircle2 } from 'lucide-react';

interface Props {
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (err: string) => void;
}

const GOAL_EMOJIS = ['🎯', '📱', '🏍️', '🏠', '✈️', '💻', '🛡️'];

export const SavingsGoalsSection: React.FC<Props> = ({ onNotifySuccess, onNotifyError }) => {
  const { currentUser } = useAuth();
  const { isDark } = useTheme();

  const [goals, setGoals] = useState<PersonalSavingsGoal[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [targetRupees, setTargetRupees] = useState('');
  const [savedRupees, setSavedRupees] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [emoji, setEmoji] = useState('🎯');
  const [depositGoalId, setDepositGoalId] = useState<string | null>(null);
  const [depositAmount, setDepositAmount] = useState('');

  useEffect(() => {
    if (!currentUser?.uid) {
      setGoals([]);
      return;
    }
    return savingsGoalService.subscribeGoals(currentUser.uid, setGoals);
  }, [currentUser?.uid]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser?.uid) return;
    const targetPaise = rupeesToPaise(targetRupees);
    const savedPaise = savedRupees ? rupeesToPaise(savedRupees) : 0;
    if (!title.trim() || targetPaise <= 0) {
      onNotifyError('Enter goal name and target amount.');
      return;
    }
    triggerHaptic('medium');
    try {
      await savingsGoalService.addGoal(currentUser.uid, {
        title,
        targetPaise,
        savedPaise,
        targetDate: targetDate || undefined,
        emoji,
      });
      setTitle('');
      setTargetRupees('');
      setSavedRupees('');
      setTargetDate('');
      setShowAdd(false);
      onNotifySuccess('Savings goal added!');
    } catch (err: unknown) {
      onNotifyError(err instanceof Error ? err.message : 'Could not save goal.');
    }
  };

  const handleDeposit = async (goal: PersonalSavingsGoal) => {
    if (!currentUser?.uid) return;
    const addPaise = rupeesToPaise(depositAmount);
    if (addPaise <= 0) return;
    triggerHaptic('success');
    try {
      await savingsGoalService.depositToGoal(currentUser.uid, goal.id, addPaise);
      setDepositAmount('');
      setDepositGoalId(null);
      onNotifySuccess(`Added ${formatINR(addPaise)} to "${goal.title}"!`);
    } catch (err: unknown) {
      onNotifyError(err instanceof Error ? err.message : 'Could not update goal.');
    }
  };

  return (
    <div
      className={`rounded-[26px] border p-4 sm:p-5 space-y-3.5 ${
        isDark ? 'bg-white/[0.04] border-white/12' : 'bg-white/88 border-slate-200'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
            <Target className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold truncate">Personal Savings Goals</h3>
            <p className="text-[11px] opacity-65 truncate">Private targets — phone, trip home, bike or emergency fund</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="min-h-[36px] px-3 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
          style={{ background: 'var(--rk-gradient)' }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showAdd ? 'Close' : 'New Goal'}</span>
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className={`rounded-2xl border p-3.5 space-y-2.5 animate-fade-in ${
            isDark ? 'bg-black/25 border-white/12' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            {GOAL_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setEmoji(em)}
                className={`w-8 h-8 rounded-lg text-base flex items-center justify-center cursor-pointer border ${
                  emoji === em
                    ? 'border-[var(--rk-accent)] bg-white/15'
                    : 'border-transparent opacity-70 hover:opacity-100'
                }`}
              >
                {em}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Goal name (e.g. New Phone)"
              className={`sm:col-span-2 h-10 px-3 rounded-xl text-xs border focus:outline-none ${
                isDark
                  ? 'bg-white/[0.04] border-white/15 text-white'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            />
            <input
              type="number"
              min="1"
              required
              value={targetRupees}
              onChange={(e) => setTargetRupees(e.target.value)}
              placeholder="Target ₹"
              className={`h-10 px-3 rounded-xl text-xs font-mono font-bold border focus:outline-none ${
                isDark
                  ? 'bg-white/[0.04] border-white/15 text-white'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            />
            <input
              type="number"
              min="0"
              value={savedRupees}
              onChange={(e) => setSavedRupees(e.target.value)}
              placeholder="Saved so far ₹"
              className={`h-10 px-3 rounded-xl text-xs font-mono border focus:outline-none ${
                isDark
                  ? 'bg-white/[0.04] border-white/15 text-white'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className={`h-9 px-3 rounded-xl text-xs border ${
                isDark
                  ? 'bg-white/[0.04] border-white/15 text-white'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            />
            <button
              type="submit"
              className="min-h-[38px] px-4 rounded-xl text-white text-xs font-bold cursor-pointer"
              style={{ background: 'var(--rk-gradient)' }}
            >
              Create Goal
            </button>
          </div>
        </form>
      )}

      {goals.length === 0 ? (
        <p className="text-xs opacity-65 text-center py-2">
          No savings goals yet. Tap &ldquo;New Goal&rdquo; to start saving!
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {goals.map((goal) => {
            const pct =
              goal.targetPaise > 0
                ? Math.min(100, Math.round((goal.savedPaise / goal.targetPaise) * 100))
                : 0;
            const done = goal.savedPaise >= goal.targetPaise;

            return (
              <div
                key={goal.id}
                className={`rounded-2xl border p-3.5 space-y-2.5 ${
                  done
                    ? 'border-emerald-500/40 bg-emerald-500/8'
                    : isDark
                    ? 'bg-black/20 border-white/10'
                    : 'bg-slate-50/85 border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-extrabold flex items-center gap-1.5 truncate">
                      <span>{goal.emoji || '🎯'}</span>
                      <span className="truncate">{goal.title}</span>
                    </p>
                    <p className="text-[11px] opacity-70 tabular-nums mt-0.5">
                      {formatINR(goal.savedPaise)} / {formatINR(goal.targetPaise)}
                      {goal.targetDate ? ` · By ${goal.targetDate}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-xs font-extrabold font-mono text-sky-500 tabular-nums">
                      {pct}%
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (currentUser?.uid) void savingsGoalService.deleteGoal(currentUser.uid, goal.id);
                      }}
                      aria-label="Delete savings goal"
                      className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      done ? 'bg-emerald-500' : 'bg-sky-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {done ? (
                  <p className="text-[11px] font-bold text-emerald-500 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Goal Reached!</span>
                  </p>
                ) : depositGoalId === goal.id ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="1"
                      autoFocus
                      value={depositAmount}
                      onChange={(e) => setDepositAmount(e.target.value)}
                      placeholder="Amount ₹"
                      className={`flex-1 h-8 px-2.5 rounded-lg text-xs font-mono border focus:outline-none ${
                        isDark
                          ? 'bg-black/30 border-white/15 text-white'
                          : 'bg-white border-slate-200 text-slate-900'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => void handleDeposit(goal)}
                      className="h-8 px-3 rounded-lg text-white text-[11px] font-bold cursor-pointer"
                      style={{ background: 'var(--rk-gradient)' }}
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setDepositGoalId(null)}
                      className="h-8 px-2 rounded-lg text-[11px] opacity-65 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setDepositGoalId(goal.id);
                      setDepositAmount('');
                    }}
                    className={`min-h-[32px] px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                      isDark ? 'bg-white/10 hover:bg-white/16 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Money</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
