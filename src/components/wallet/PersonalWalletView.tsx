import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { personalWalletService } from '../../services/personalWalletService';
import { formatINR, rupeesToPaise } from '../../lib/currency';
import { triggerHaptic } from '../../lib/haptics';
import { PersonalWalletEntry, PersonalWalletKind } from '../../types';
import {
  Wallet,
  Lock,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  CreditCard,
  Plus,
  Trash2,
} from 'lucide-react';
import { SavingsGoalsSection } from './SavingsGoalsSection';

interface Props {
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (err: string) => void;
}

const KIND_META: Record<
  PersonalWalletKind,
  {
    label: string;
    color: string;
    bg: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  income: {
    label: 'Income',
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/15',
    icon: TrendingUp,
  },
  expense: {
    label: 'Personal Spend',
    color: 'text-rose-400',
    bg: 'bg-rose-500/15',
    icon: TrendingDown,
  },
  saving: {
    label: 'Savings / SIP',
    color: 'text-sky-400',
    bg: 'bg-sky-500/15',
    icon: PiggyBank,
  },
  emi: {
    label: 'EMI / Loan',
    color: 'text-amber-400',
    bg: 'bg-amber-500/15',
    icon: CreditCard,
  },
};

export const PersonalWalletView: React.FC<Props> = ({
  onNotifySuccess,
  onNotifyError,
}) => {
  const { currentUser } = useAuth();
  const { isDark } = useTheme();

  const [entries, setEntries] = useState<PersonalWalletEntry[]>([]);
  const [kind, setKind] = useState<PersonalWalletKind>('expense');
  const [title, setTitle] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [category, setCategory] = useState('Lifestyle');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [filterKind, setFilterKind] = useState<'all' | PersonalWalletKind>('all');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!currentUser?.uid) return;
    return personalWalletService.subscribeEntries(currentUser.uid, setEntries);
  }, [currentUser?.uid]);

  const totals = useMemo(() => {
    const monthPrefix = new Date().toISOString().slice(0, 7);
    let income = 0;
    let expense = 0;
    let savingTotal = 0;
    let emi = 0;
    entries.forEach((e) => {
      if (!e.date.startsWith(monthPrefix)) return;
      if (e.kind === 'income') income += e.amountPaise;
      else if (e.kind === 'expense') expense += e.amountPaise;
      else if (e.kind === 'saving') savingTotal += e.amountPaise;
      else if (e.kind === 'emi') emi += e.amountPaise;
    });
    const netRemaining = income - expense - savingTotal - emi;
    return { income, expense, savingTotal, emi, netRemaining };
  }, [entries]);

  const filtered = useMemo(() => {
    if (filterKind === 'all') return entries;
    return entries.filter((e) => e.kind === filterKind);
  }, [entries, filterKind]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const amountPaise = rupeesToPaise(amountRupees);
    if (amountPaise <= 0 || !title.trim()) {
      onNotifyError('Enter valid title and amount.');
      return;
    }
    setSaving(true);
    triggerHaptic('medium');
    try {
      await personalWalletService.addEntry(currentUser.uid, {
        kind,
        title: title.trim(),
        amountPaise,
        category: category.trim() || 'General',
        date,
        note: note.trim() || undefined,
      });
      setTitle('');
      setAmountRupees('');
      setNote('');
      triggerHaptic('success');
      onNotifySuccess('Added to your private wallet!');
    } catch (err: unknown) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to save entry');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header Card */}
      <div
        className={`rounded-[28px] border p-5 backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isDark
            ? 'bg-white/[0.04] border-white/12 text-white'
            : 'bg-white/85 border-emerald-900/10 text-slate-900 shadow-xs'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-emerald-500 text-white flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight flex items-center gap-2">
              <span>Private Personal Wallet</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500">
                <Lock className="w-3 h-3" />
                <span>Only You</span>
              </span>
            </h2>
            <p className="text-xs opacity-70">
              Your personal salary, savings, EMIs, and private expenses — completely hidden from roommates
            </p>
          </div>
        </div>

        <div className="text-left sm:text-right">
          <p className="text-[11px] opacity-65 font-semibold">This Month Cash Remaining</p>
          <p
            className={`text-xl font-extrabold font-mono tabular-nums ${
              totals.netRemaining >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatINR(totals.netRemaining)}
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            { k: 'income', val: totals.income },
            { k: 'expense', val: totals.expense },
            { k: 'saving', val: totals.savingTotal },
            { k: 'emi', val: totals.emi },
          ] as Array<{ k: PersonalWalletKind; val: number }>
        ).map(({ k, val }) => {
          const meta = KIND_META[k];
          const Icon = meta.icon;
          return (
            <div
              key={k}
              className={`rounded-2xl border p-3.5 ${
                isDark ? 'bg-white/[0.04] border-white/10' : 'bg-white/85 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[11px] font-semibold opacity-70">{meta.label}</span>
                <span className={`p-1.5 rounded-lg ${meta.bg} ${meta.color}`}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className={`text-base sm:text-lg font-extrabold font-mono tabular-nums ${meta.color}`}>
                {formatINR(val)}
              </p>
            </div>
          );
        })}
      </div>

      {/* Private Savings Goals */}
      <SavingsGoalsSection
        onNotifySuccess={onNotifySuccess}
        onNotifyError={onNotifyError}
      />

      {/* Quick Entry Form */}
      <form
        onSubmit={handleAdd}
        className={`rounded-[24px] border p-4 sm:p-5 space-y-3 ${
          isDark ? 'bg-white/[0.04] border-white/12' : 'bg-white/85 border-slate-200'
        }`}
      >
        <div className="flex flex-wrap gap-1.5">
          {(['income', 'expense', 'saving', 'emi'] as PersonalWalletKind[]).map((k) => {
            const meta = KIND_META[k];
            const active = kind === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                  active
                    ? 'text-white border-transparent'
                    : isDark
                    ? 'bg-white/5 border-white/10 text-slate-300'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
                style={active ? { background: 'var(--rk-gradient)' } : undefined}
              >
                {meta.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g. Salary, Mutual Fund SIP, Phone EMI)"
            className={`sm:col-span-2 px-3.5 py-2.5 rounded-xl text-xs border focus:outline-none ${
              isDark
                ? 'bg-black/30 border-white/15 text-white'
                : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
          />
          <input
            type="number"
            step="0.01"
            min="1"
            required
            value={amountRupees}
            onChange={(e) => setAmountRupees(e.target.value)}
            placeholder="Amount ₹"
            className={`px-3.5 py-2.5 rounded-xl text-xs font-mono font-bold border focus:outline-none ${
              isDark
                ? 'bg-black/30 border-white/15 text-emerald-400'
                : 'bg-slate-50 border-slate-200 text-emerald-700'
            }`}
          />
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={`px-3.5 py-2.5 rounded-xl text-xs border focus:outline-none ${
              isDark
                ? 'bg-black/30 border-white/15 text-white'
                : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
          />
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category (e.g. Salary, SIP, Travel)"
            className={`sm:w-48 px-3.5 py-2.5 rounded-xl text-xs border focus:outline-none ${
              isDark
                ? 'bg-black/30 border-white/15 text-white'
                : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional private note..."
            className={`flex-1 px-3.5 py-2.5 rounded-xl text-xs border focus:outline-none ${
              isDark
                ? 'bg-black/30 border-white/15 text-white'
                : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
          />
          <button
            type="submit"
            disabled={saving}
            className="min-h-[40px] px-4 py-2 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            style={{ background: 'var(--rk-gradient)' }}
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Private'}</span>
          </button>
        </div>
      </form>

      {/* Filter & Entries */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {(['all', 'income', 'expense', 'saving', 'emi'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilterKind(f)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize cursor-pointer shrink-0 ${
              filterKind === f
                ? 'bg-sky-500 text-white'
                : isDark
                ? 'bg-white/5 text-slate-300'
                : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {f === 'all' ? `All (${entries.length})` : KIND_META[f].label}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {filtered.length === 0 ? (
          <div
            className={`rounded-[24px] border p-8 text-center text-xs opacity-70 ${
              isDark ? 'bg-white/[0.03] border-white/10' : 'bg-white/75 border-slate-200'
            }`}
          >
            No private entries yet. Log your salary, savings, EMIs, or personal expenses above!
          </div>
        ) : (
          filtered.map((item) => {
            const meta = KIND_META[item.kind];
            return (
              <div
                key={item.id}
                className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                  isDark ? 'bg-white/[0.04] border-white/10' : 'bg-white/85 border-slate-200'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${meta.bg} ${meta.color}`}>
                      {meta.label}
                    </span>
                    <span className="text-[11px] opacity-60 font-mono">{item.date}</span>
                    <span className="text-[11px] opacity-60 truncate">{item.category}</span>
                  </div>
                  <p className="text-xs sm:text-sm font-bold truncate">{item.title}</p>
                  {item.note && <p className="text-[11px] opacity-70 truncate">{item.note}</p>}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-sm font-extrabold font-mono tabular-nums ${meta.color}`}>
                    {item.kind === 'income' ? '+' : ''}
                    {formatINR(item.amountPaise)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (currentUser) void personalWalletService.deleteEntry(currentUser.uid, item.id);
                    }}
                    aria-label="Delete private entry"
                    className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
