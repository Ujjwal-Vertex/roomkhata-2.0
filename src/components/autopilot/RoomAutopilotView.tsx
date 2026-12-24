import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { useTheme } from '../../context/ThemeContext';
import { autopilotService } from '../../services/autopilotService';
import { formatINR, rupeesToPaise } from '../../lib/currency';
import { triggerHaptic } from '../../lib/haptics';
import { ExpenseCategory, RecurringBill, RoomDuty } from '../../types';
import {
  CalendarClock,
  CheckCircle2,
  Droplets,
  Flame,
  Plus,
  RotateCw,
  Sparkles,
  Trash2,
  Zap,
  ShoppingBag,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { RoomInfoVaultSection } from './RoomInfoVaultSection';
import { BudgetGuardSection } from './BudgetGuardSection';

interface Props {
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (err: string) => void;
  quickActionNonce?: number;
}

const BILL_CATEGORIES: ExpenseCategory[] = [
  'Rent',
  'Internet',
  'Electricity',
  'Water',
  'Gas',
  'Milk',
  'Groceries',
  'Food',
  'Other',
];

const DUTY_PRESETS = [
  { title: 'Drinking Water Jar', icon: 'water' },
  { title: 'Gas Cylinder Refill', icon: 'gas' },
  { title: 'Kitchen & Sink Cleaning', icon: 'clean' },
  { title: 'Sabzi & Ration Market', icon: 'market' },
];

function getDaysUntil(isoDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return 0;
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export const RoomAutopilotView: React.FC<Props> = ({
  onNotifySuccess,
  onNotifyError,
}) => {
  const { currentUser, userProfile } = useAuth();
  const { roomId, members } = useRoom();
  const { isDark } = useTheme();

  const [section, setSection] = useState<'bills' | 'duties' | 'info' | 'budgets'>('bills');
  const [bills, setBills] = useState<RecurringBill[]>([]);
  const [duties, setDuties] = useState<RoomDuty[]>([]);
  const [loggingId, setLoggingId] = useState<string | null>(null);
  const [rotatingId, setRotatingId] = useState<string | null>(null);

  // Add Bill Form State
  const [showAddBill, setShowAddBill] = useState(false);
  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billCategory, setBillCategory] = useState<ExpenseCategory>('Rent');
  const [billFrequency, setBillFrequency] = useState<'monthly' | 'weekly'>('monthly');
  const [billDueDay, setBillDueDay] = useState('5');
  const [billPayerUid, setBillPayerUid] = useState('');

  // Add Duty Form State
  const [showAddDuty, setShowAddDuty] = useState(false);
  const [dutyTitle, setDutyTitle] = useState('');
  const [dutyIcon, setDutyIcon] = useState('water');
  const [dutyOrderUids, setDutyOrderUids] = useState<string[]>([]);

  useEffect(() => {
    setBillPayerUid(currentUser?.uid || members[0]?.uid || '');
    setDutyOrderUids(members.map((m) => m.uid));
  }, [currentUser?.uid, members]);

  useEffect(() => {
    if (!currentUser?.uid || !roomId) {
      setBills([]);
      setDuties([]);
      return;
    }
    const unsubBills = autopilotService.subscribeRecurringBills(roomId, setBills);
    const unsubDuties = autopilotService.subscribeDuties(roomId, setDuties);
    return () => {
      unsubBills();
      unsubDuties();
    };
  }, [currentUser?.uid, roomId]);

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId || !currentUser) return;
    const amountPaise = rupeesToPaise(billAmount);
    if (amountPaise <= 0 || !billTitle.trim()) {
      onNotifyError('Enter valid bill title and amount.');
      return;
    }
    const payer = members.find((m) => m.uid === billPayerUid) || members[0];
    if (!payer) return;

    const dueDayNum = Math.min(31, Math.max(1, Number(billDueDay) || 1));
    const now = new Date();
    const nextDate = new Date(now.getFullYear(), now.getMonth(), Math.min(dueDayNum, 28));
    if (nextDate < now) {
      nextDate.setMonth(nextDate.getMonth() + 1);
    }

    triggerHaptic('medium');
    try {
      await autopilotService.addRecurringBill(
        roomId,
        {
          title: billTitle.trim(),
          amountPaise,
          category: billCategory,
          frequency: billFrequency,
          dueDay: dueDayNum,
          nextDueDate: nextDate.toISOString().slice(0, 10),
          paidByUid: payer.uid,
          paidByName: payer.name,
          splitBetween: members.map((m) => m.uid),
          active: true,
        },
        currentUser.uid
      );
      setBillTitle('');
      setBillAmount('');
      setShowAddBill(false);
      onNotifySuccess('Recurring bill scheduled!');
    } catch (err: unknown) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to save recurring bill');
    }
  };

  const handleLogBillNow = async (bill: RecurringBill) => {
    if (!roomId || !currentUser) return;
    setLoggingId(bill.id);
    triggerHaptic('medium');
    try {
      const nextDue = await autopilotService.logRecurringBillNow(
        roomId,
        bill,
        members,
        currentUser.uid
      );
      triggerHaptic('success');
      onNotifySuccess(`${bill.title} logged to Expenses! Next due: ${nextDue}`);
    } catch (err: unknown) {
      onNotifyError(err instanceof Error ? err.message : 'Could not log bill');
    } finally {
      setLoggingId(null);
    }
  };

  const handleCreateDuty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId || !currentUser || !dutyTitle.trim()) return;
    const order = dutyOrderUids.length > 0 ? dutyOrderUids : members.map((m) => m.uid);
    if (order.length === 0) return;

    triggerHaptic('medium');
    try {
      await autopilotService.addDuty(
        roomId,
        {
          title: dutyTitle.trim(),
          icon: dutyIcon,
          assigneeOrder: order,
        },
        currentUser.uid
      );
      setDutyTitle('');
      setShowAddDuty(false);
      onNotifySuccess('Rotating duty added!');
    } catch (err: unknown) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to add duty');
    }
  };

  const handleRotateDuty = async (duty: RoomDuty) => {
    if (!roomId) return;
    const currUid = duty.assigneeOrder[duty.currentIndex % duty.assigneeOrder.length];
    const currMember = members.find((m) => m.uid === currUid);
    const completedBy =
      currMember?.name || userProfile?.name || currentUser?.displayName || 'Member';
    setRotatingId(duty.id);
    triggerHaptic('success');
    try {
      await autopilotService.completeAndRotateDuty(roomId, duty, completedBy);
      onNotifySuccess(`Marked "${duty.title}" done and rotated to next roommate!`);
    } catch (err: unknown) {
      onNotifyError(err instanceof Error ? err.message : 'Could not update duty');
    } finally {
      setRotatingId(null);
    }
  };

  const renderDutyIcon = (iconKey: string) => {
    if (iconKey === 'water') return <Droplets className="w-5 h-5 text-sky-400" />;
    if (iconKey === 'gas') return <Flame className="w-5 h-5 text-amber-400" />;
    if (iconKey === 'market') return <ShoppingBag className="w-5 h-5 text-emerald-400" />;
    return <Sparkles className="w-5 h-5 text-indigo-400" />;
  };

  const dueSoonCount = bills.filter((b) => b.active && getDaysUntil(b.nextDueDate) <= 3).length;

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header Banner */}
      <div
        className={`rounded-[28px] border p-5 backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          isDark
            ? 'bg-white/[0.04] border-white/12 text-white'
            : 'bg-white/85 border-emerald-900/10 text-slate-900 shadow-xs'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-sky-500 text-white flex items-center justify-center shrink-0">
            <CalendarClock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
              Room Autopilot &amp; Vault
            </h2>
            <p className="text-xs opacity-70">
              Recurring bills, duty rotation, Wi-Fi/landlord info &amp; monthly budgets
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-2xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 self-start sm:self-auto overflow-x-auto no-scrollbar max-w-full">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              setSection('bills');
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
              section === 'bills'
                ? 'text-white shadow-sm'
                : 'opacity-70 hover:opacity-100'
            }`}
            style={section === 'bills' ? { background: 'var(--rk-gradient)' } : undefined}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Bills ({bills.length})</span>
            {dueSoonCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">
                {dueSoonCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              setSection('duties');
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
              section === 'duties'
                ? 'text-white shadow-sm'
                : 'opacity-70 hover:opacity-100'
            }`}
            style={section === 'duties' ? { background: 'var(--rk-gradient)' } : undefined}
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Duties ({duties.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              setSection('info');
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all shrink-0 ${
              section === 'info'
                ? 'text-white shadow-sm'
                : 'opacity-70 hover:opacity-100'
            }`}
            style={section === 'info' ? { background: 'var(--rk-gradient)' } : undefined}
          >
            <Info className="w-3.5 h-3.5" />
            <span>Room Info</span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              setSection('budgets');
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all shrink-0 ${
              section === 'budgets'
                ? 'text-white shadow-sm'
                : 'opacity-70 hover:opacity-100'
            }`}
            style={section === 'budgets' ? { background: 'var(--rk-gradient)' } : undefined}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Budgets</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: RECURRING BILLS */}
      {section === 'bills' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold">Monthly &amp; Weekly Room Bills</h3>
            <button
              type="button"
              onClick={() => setShowAddBill((p) => !p)}
              className="px-3.5 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--rk-gradient)' }}
            >
              <Plus className="w-4 h-4" />
              <span>{showAddBill ? 'Close' : 'Schedule Bill'}</span>
            </button>
          </div>

          {showAddBill && (
            <form
              onSubmit={handleCreateBill}
              className={`rounded-[24px] border p-4 space-y-3 ${
                isDark ? 'bg-white/[0.04] border-white/12' : 'bg-white border-slate-200'
              }`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={billTitle}
                  onChange={(e) => setBillTitle(e.target.value)}
                  placeholder="Title (e.g. Room Rent, JioFiber WiFi)"
                  className={`px-3.5 py-2.5 rounded-xl text-xs border focus:outline-none ${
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
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  placeholder="Amount ₹ (e.g. 8500)"
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-mono font-bold border focus:outline-none ${
                    isDark
                      ? 'bg-black/30 border-white/15 text-emerald-400'
                      : 'bg-slate-50 border-slate-200 text-emerald-700'
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <select
                  value={billCategory}
                  onChange={(e) => setBillCategory(e.target.value as ExpenseCategory)}
                  className={`px-3 py-2 rounded-xl text-xs border ${
                    isDark
                      ? 'bg-black/30 border-white/15 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                >
                  {BILL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <select
                  value={billFrequency}
                  onChange={(e) => setBillFrequency(e.target.value as 'monthly' | 'weekly')}
                  className={`px-3 py-2 rounded-xl text-xs border ${
                    isDark
                      ? 'bg-black/30 border-white/15 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                >
                  <option value="monthly">Monthly</option>
                  <option value="weekly">Weekly</option>
                </select>

                <input
                  type="number"
                  min={1}
                  max={31}
                  value={billDueDay}
                  onChange={(e) => setBillDueDay(e.target.value)}
                  placeholder="Due Day (1-31)"
                  className={`px-3 py-2 rounded-xl text-xs border ${
                    isDark
                      ? 'bg-black/30 border-white/15 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />

                <select
                  value={billPayerUid}
                  onChange={(e) => setBillPayerUid(e.target.value)}
                  className={`px-3 py-2 rounded-xl text-xs border ${
                    isDark
                      ? 'bg-black/30 border-white/15 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                >
                  {members.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      Paid by {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                >
                  Save Schedule
                </button>
              </div>
            </form>
          )}

          {bills.length === 0 ? (
            <div
              className={`rounded-[24px] border p-8 text-center text-xs opacity-75 ${
                isDark ? 'bg-white/[0.03] border-white/10' : 'bg-white/75 border-slate-200'
              }`}
            >
              No recurring bills scheduled yet. Tap &ldquo;Schedule Bill&rdquo; for Rent, Wi-Fi, Maid, or Electricity.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {bills.map((bill) => {
                const daysLeft = getDaysUntil(bill.nextDueDate);
                const isDue = daysLeft <= 3;
                return (
                  <div
                    key={bill.id}
                    className={`rounded-[24px] border p-4 flex flex-col justify-between gap-3 ${
                      isDue
                        ? 'border-amber-400/50 bg-amber-500/10'
                        : isDark
                        ? 'bg-white/[0.04] border-white/12'
                        : 'bg-white/85 border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-500">
                            {bill.category}
                          </span>
                          <span className="text-[10.5px] font-semibold opacity-70 capitalize">
                            {bill.frequency}
                          </span>
                        </div>
                        <h4 className="text-sm font-extrabold truncate">{bill.title}</h4>
                        <p className="text-[11px] opacity-75 mt-0.5">
                          Paid by {bill.paidByName} · Next due {bill.nextDueDate}{' '}
                          {daysLeft <= 0
                            ? '(Due today!)'
                            : daysLeft <= 3
                            ? `(In ${daysLeft}d)`
                            : ''}
                        </p>
                      </div>
                      <span className="text-base font-extrabold font-mono text-emerald-400 tabular-nums shrink-0">
                        {formatINR(bill.amountPaise)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        disabled={loggingId === bill.id}
                        onClick={() => void handleLogBillNow(bill)}
                        className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        style={{ background: 'var(--rk-gradient)' }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {loggingId === bill.id ? 'Logging...' : '1-Tap Log Expense'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (roomId) void autopilotService.deleteRecurringBill(roomId, bill.id);
                        }}
                        aria-label="Delete recurring bill"
                        className="w-9 h-9 rounded-xl text-slate-400 hover:text-rose-500 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: ROOMMATE DUTY ROTATION */}
      {section === 'duties' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold">Fair Roommate Duty Queue</h3>
            <button
              type="button"
              onClick={() => setShowAddDuty((p) => !p)}
              className="px-3.5 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--rk-gradient)' }}
            >
              <Plus className="w-4 h-4" />
              <span>{showAddDuty ? 'Close' : 'Add Duty'}</span>
            </button>
          </div>

          {showAddDuty && (
            <form
              onSubmit={handleCreateDuty}
              className={`rounded-[24px] border p-4 space-y-3 ${
                isDark ? 'bg-white/[0.04] border-white/12' : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex flex-wrap gap-1.5">
                {DUTY_PRESETS.map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    onClick={() => {
                      setDutyTitle(preset.title);
                      setDutyIcon(preset.icon);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                      dutyTitle === preset.title
                        ? 'bg-emerald-600 text-white border-emerald-500'
                        : isDark
                        ? 'bg-white/5 border-white/10 text-slate-300'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    {preset.title}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  value={dutyTitle}
                  onChange={(e) => setDutyTitle(e.target.value)}
                  placeholder="Duty name (e.g. Drinking Water Bottle, Safai)..."
                  className={`flex-1 px-3.5 py-2.5 rounded-xl text-xs border focus:outline-none ${
                    isDark
                      ? 'bg-black/30 border-white/15 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                >
                  Create
                </button>
              </div>
            </form>
          )}

          {duties.length === 0 ? (
            <div
              className={`rounded-[24px] border p-8 text-center text-xs opacity-75 ${
                isDark ? 'bg-white/[0.03] border-white/10' : 'bg-white/75 border-slate-200'
              }`}
            >
              No rotating duties added yet. Create duties like Drinking Water, Gas Cylinder, or Cleaning!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {duties.map((duty) => {
                const len = Math.max(1, duty.assigneeOrder.length);
                const currUid = duty.assigneeOrder[duty.currentIndex % len];
                const nextUid = duty.assigneeOrder[(duty.currentIndex + 1) % len];
                const currMember = members.find((m) => m.uid === currUid);
                const nextMember = members.find((m) => m.uid === nextUid);

                return (
                  <div
                    key={duty.id}
                    className={`rounded-[24px] border p-4 flex flex-col justify-between gap-3 ${
                      isDark ? 'bg-white/[0.04] border-white/12' : 'bg-white/85 border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
                          {renderDutyIcon(duty.icon)}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-extrabold truncate">{duty.title}</h4>
                          <p className="text-xs font-bold text-emerald-400 truncate mt-0.5">
                            Current Turn: {currMember?.name || 'Member'}
                          </p>
                          <p className="text-[11px] opacity-65 truncate">
                            Next: {nextMember?.name || 'Member'} · Done {duty.completionsCount || 0}×
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (roomId) void autopilotService.deleteDuty(roomId, duty.id);
                        }}
                        aria-label="Delete duty"
                        className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={rotatingId === duty.id}
                      onClick={() => void handleRotateDuty(duty)}
                      className="w-full min-h-[38px] px-3 py-2 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--rk-gradient)' }}
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>
                        {rotatingId === duty.id
                          ? 'Rotating...'
                          : 'Mark Done & Rotate Next'}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: ROOM INFO VAULT */}
      {section === 'info' && (
        <RoomInfoVaultSection
          onNotifySuccess={onNotifySuccess}
          onNotifyError={onNotifyError}
        />
      )}

      {/* SECTION 4: MONTHLY BUDGET GUARD */}
      {section === 'budgets' && (
        <BudgetGuardSection
          onNotifySuccess={onNotifySuccess}
          onNotifyError={onNotifyError}
        />
      )}
    </div>
  );
};
