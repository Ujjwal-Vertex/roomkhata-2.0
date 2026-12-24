import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AskSkyProposedAction,
  DebtRelation,
  ExpenseCategory,
  GroceryCategory,
  RoomMember,
  SalarySettings,
} from '../../types';
import { formatINR, rupeesToPaise, splitPaiseEqually } from '../../lib/currency';
import { calculateDailySalary, DEFAULT_SALARY_SETTINGS } from '../../lib/salary';
import { buildUPIPaymentUrl } from '../../lib/upi';
import { triggerHaptic } from '../../lib/haptics';
import { expenseService } from '../../services/expenseService';
import { settlementService } from '../../services/settlementService';
import { attendanceService } from '../../services/attendanceService';
import { messService } from '../../services/messService';
import { groceryService } from '../../services/groceryService';
import { messengerService, ROOM_THREAD_ID } from '../../services/messengerService';
import {
  CheckCircle2,
  Loader2,
  Receipt,
  ArrowLeftRight,
  Clock,
  Utensils,
  ShoppingCart,
  Bell,
  X,
  Smartphone,
  ExternalLink,
} from 'lucide-react';

interface Props {
  roomId: string;
  messageId: string;
  actions?: AskSkyProposedAction[];
  actionStatuses?: Record<string, 'applied' | 'dismissed'>;
  members: RoomMember[];
  myUid: string;
  myName: string;
  myPhotoURL?: string;
  isAdmin: boolean;
  salarySettings?: SalarySettings;
  debtsToPayWithUpi?: Array<{ debt: DebtRelation; upiId: string }>;
  isDark: boolean;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (err: string) => void;
  onOpenUpiDebt?: (debt: DebtRelation) => void;
}

const VALID_EXPENSE_CATS = new Set<ExpenseCategory>([
  'Gas',
  'Milk',
  'Electricity',
  'Water',
  'Food',
  'Rent',
  'Internet',
  'Groceries',
  'Other',
]);

const VALID_GROCERY_CATS = new Set<GroceryCategory>([
  'Ration',
  'Vegetables',
  'Dairy',
  'Cleaning',
  'Spices',
  'Other',
]);

function resolveMemberByName(
  nameHint: string | undefined,
  members: RoomMember[],
  fallbackUid: string,
  fallbackName: string
): RoomMember {
  const clean = (nameHint || '').trim().toLowerCase();
  if (clean && clean !== 'me' && clean !== 'you' && clean !== 'my' && clean !== 'mera') {
    const exact = members.find((m) => m.name.toLowerCase() === clean);
    if (exact) return exact;
    const partial = members.find(
      (m) =>
        m.name.toLowerCase().includes(clean) ||
        clean.includes((m.name.split(/\s+/)[0] || '').toLowerCase())
    );
    if (partial) return partial;
  }
  return (
    members.find((m) => m.uid === fallbackUid) ||
    members[0] || {
      uid: fallbackUid,
      name: fallbackName,
      email: '',
      role: 'member',
      joinedAt: new Date().toISOString(),
    }
  );
}

function getActionIcon(type: AskSkyProposedAction['type']) {
  switch (type) {
    case 'add_expense':
      return Receipt;
    case 'add_settlement':
      return ArrowLeftRight;
    case 'mark_attendance':
      return Clock;
    case 'mark_mess':
      return Utensils;
    case 'add_grocery':
      return ShoppingCart;
    case 'send_reminder':
      return Bell;
  }
}

export const AskSkyActionCards: React.FC<Props> = ({
  roomId,
  messageId,
  actions = [],
  actionStatuses = {},
  members,
  myUid,
  myName,
  myPhotoURL,
  isAdmin,
  salarySettings,
  debtsToPayWithUpi = [],
  isDark,
  onNotifySuccess,
  onNotifyError,
  onOpenUpiDebt,
}) => {
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [localStatuses, setLocalStatuses] = useState<Record<string, 'applied' | 'dismissed'>>({});

  if (actions.length === 0 && debtsToPayWithUpi.length === 0) return null;

  const todayIso = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  })();

  const handleConfirm = async (action: AskSkyProposedAction) => {
    if (!roomId || !myUid || busyActionId) return;
    triggerHaptic('medium');
    setBusyActionId(action.id);

    try {
      const targetDate = action.date && /^\d{4}-\d{2}-\d{2}$/.test(action.date) ? action.date : todayIso;

      if (action.type === 'add_expense') {
        const amountPaise = rupeesToPaise(action.amountRupees || 0);
        if (amountPaise <= 0) {
          throw new Error('Could not detect a valid ₹ amount for this expense.');
        }
        const payer = resolveMemberByName(action.paidByName, members, myUid, myName);
        let participants = members.map((m) => ({ uid: m.uid, name: m.name }));
        if (action.splitMode === 'custom' && action.splitMemberNames?.length) {
          const matched = action.splitMemberNames
            .map((n) => resolveMemberByName(n, members, myUid, myName))
            .filter((m, idx, arr) => arr.findIndex((x) => x.uid === m.uid) === idx);
          if (matched.length > 0) {
            participants = matched.map((m) => ({ uid: m.uid, name: m.name }));
          }
        }
        const splitDetails = splitPaiseEqually(amountPaise, participants);
        const category = VALID_EXPENSE_CATS.has(action.category as ExpenseCategory)
          ? (action.category as ExpenseCategory)
          : 'Other';

        await expenseService.addExpense(
          roomId,
          {
            title: (action.title || action.label || 'Room Expense').trim().slice(0, 140),
            amountPaise,
            category,
            paidByUid: payer.uid,
            paidByName: payer.name,
            date: targetDate,
            splitBetween: participants.map((p) => p.uid),
            splitDetails,
            notes: action.notes || 'Logged via Ask Sky AI',
          },
          myUid
        );
        onNotifySuccess(`Saved expense ${formatINR(amountPaise)} to Room Khata!`);
      } else if (action.type === 'add_settlement') {
        const amountPaise = rupeesToPaise(action.amountRupees || 0);
        if (amountPaise <= 0) {
          throw new Error('Invalid settlement amount.');
        }
        const fromMember = resolveMemberByName(action.fromName, members, myUid, myName);
        const toMember = resolveMemberByName(
          action.toName,
          members.filter((m) => m.uid !== fromMember.uid),
          members.find((m) => m.uid !== fromMember.uid)?.uid || myUid,
          action.toName || 'Roommate'
        );
        if (fromMember.uid === toMember.uid) {
          throw new Error('Payer and receiver must be two different roommates.');
        }
        await settlementService.addSettlement(
          roomId,
          {
            fromUid: fromMember.uid,
            fromName: fromMember.name,
            toUid: toMember.uid,
            toName: toMember.name,
            amountPaise,
            date: targetDate,
            note: action.notes || 'Settled via Ask Sky AI',
          },
          myUid
        );
        onNotifySuccess(
          `Recorded settlement ${formatINR(amountPaise)} (${fromMember.name} -> ${toMember.name})!`
        );
      } else if (action.type === 'mark_attendance') {
        const targetMember = resolveMemberByName(action.memberName, members, myUid, myName);
        if (!isAdmin && targetMember.uid !== myUid) {
          throw new Error('Only Room Admin can mark shift attendance for other members.');
        }
        const status = action.attendanceStatus || 'P';
        const effectiveSettings = salarySettings || DEFAULT_SALARY_SETTINGS;
        const rawHours =
          status === 'P'
            ? Math.max(
                1,
                action.workingHours ??
                  (action.otHours && action.otHours > 0
                    ? (effectiveSettings.standardHours || 8) + action.otHours
                    : effectiveSettings.standardHours || 8)
              )
            : 0;
        const dayIndex = new Date(`${targetDate}T12:00:00`).getDay();
        const isThursday = dayIndex === 4;
        const calc = calculateDailySalary(status, rawHours, effectiveSettings, isThursday);

        await attendanceService.saveAttendance(roomId, {
          id: `${targetDate}_${targetMember.uid}`,
          date: targetDate,
          memberUid: targetMember.uid,
          memberName: targetMember.name,
          status,
          workingHours: calc.workingHours,
          otHours: calc.otHours,
          baseSalaryPaise: calc.baseSalaryPaise,
          otSalaryPaise: calc.otSalaryPaise,
          totalSalaryPaise: calc.totalSalaryPaise,
          note: action.notes || 'Logged via Ask Sky AI',
          updatedAt: new Date().toISOString(),
          updatedByUid: myUid,
        });
        onNotifySuccess(
          status === 'P'
            ? `Shift saved: ${calc.workingHours}h (${formatINR(calc.totalSalaryPaise)})`
            : `Attendance marked ${status} for ${targetDate}`
        );
      } else if (action.type === 'mark_mess') {
        const targetMember = resolveMemberByName(action.memberName, members, myUid, myName);
        if (!isAdmin && targetMember.uid !== myUid) {
          throw new Error('Only Room Admin can update mess status for other members.');
        }
        const messStatus = action.messStatus || 'P';
        await messService.saveMessAttendance(roomId, {
          id: `${targetDate}_${targetMember.uid}`,
          date: targetDate,
          memberUid: targetMember.uid,
          memberName: targetMember.name,
          status: messStatus,
          reason:
            messStatus === 'A'
              ? action.reason || action.notes || 'Marked via Ask Sky AI'
              : action.reason || '',
          updatedAt: new Date().toISOString(),
          updatedByUid: myUid,
        });
        onNotifySuccess(`Mess marked (${messStatus}) for ${targetMember.name}!`);
      } else if (action.type === 'add_grocery') {
        const items = action.groceryItems || [];
        if (items.length === 0) {
          throw new Error('No grocery items found to add.');
        }
        await Promise.all(
          items.map((item) => {
            const cat = VALID_GROCERY_CATS.has(item.category as GroceryCategory)
              ? (item.category as GroceryCategory)
              : 'Ration';
            return groceryService.addGroceryItem(roomId, {
              name: item.name,
              quantity: item.quantity,
              category: cat,
              addedByUid: myUid,
              addedByName: myName,
            });
          })
        );
        onNotifySuccess(`Added ${items.length} item${items.length > 1 ? 's' : ''} to Grocery List!`);
      } else if (action.type === 'send_reminder') {
        const text = (action.reminderMessage || action.title || action.label || '').trim();
        if (!text) throw new Error('Reminder text is empty.');
        await messengerService.sendTextMessage(roomId, {
          threadId: ROOM_THREAD_ID,
          senderUid: myUid,
          senderName: myName,
          senderPhotoURL: myPhotoURL,
          text,
        });
        onNotifySuccess('Reminder posted to Room Group chat!');
      }

      setLocalStatuses((prev) => ({ ...prev, [action.id]: 'applied' }));
      await messengerService.updateAiActionStatus(roomId, messageId, action.id, 'applied').catch(() => {});
      triggerHaptic('success');
    } catch (err: any) {
      triggerHaptic('error');
      onNotifyError(err?.message || 'Could not apply this Sky action.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDismiss = async (actionId: string) => {
    triggerHaptic('light');
    setLocalStatuses((prev) => ({ ...prev, [actionId]: 'dismissed' }));
    await messengerService.updateAiActionStatus(roomId, messageId, actionId, 'dismissed').catch(() => {});
  };

  return (
    <div className="space-y-2 pt-1.5" onClick={(e) => e.stopPropagation()}>
      {actions.map((act) => {
        const status = localStatuses[act.id] || actionStatuses[act.id];
        if (status === 'dismissed') return null;

        const Icon = getActionIcon(act.type);
        const isApplied = status === 'applied';
        const isBusy = busyActionId === act.id;

        const settlementReceiver =
          act.type === 'add_settlement' && act.toName
            ? resolveMemberByName(act.toName, members, myUid, myName)
            : null;
        const settlementUpiLink =
          settlementReceiver?.upiId && act.amountRupees
            ? buildUPIPaymentUrl({
                upiId: settlementReceiver.upiId,
                payeeName: settlementReceiver.name,
                amountRupees: act.amountRupees,
                note: 'RoomKhata Settle',
              })
            : null;

        return (
          <motion.div
            key={act.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className={`rounded-2xl border p-3 text-xs transition-colors ${
              isApplied
                ? isDark
                  ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : isDark
                ? 'bg-black/28 border-white/15 text-slate-100'
                : 'bg-white/95 border-slate-200 text-slate-900 shadow-xs'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    isApplied
                      ? 'bg-emerald-500/20 text-emerald-500'
                      : 'rk-accent-soft'
                  }`}
                >
                  {isApplied ? <CheckCircle2 className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold leading-snug break-words">{act.label}</p>
                  <p className="text-[11px] opacity-80 leading-snug mt-0.5 break-words tabular-nums">
                    {act.type === 'add_expense' &&
                      `${act.title || 'Expense'} · ₹${act.amountRupees} (${act.category || 'Other'}) · Paid by ${
                        act.paidByName || myName
                      }`}
                    {act.type === 'add_settlement' &&
                      `${act.fromName || myName} → ${act.toName || 'Roommate'} · ₹${act.amountRupees}`}
                    {act.type === 'mark_attendance' &&
                      `${act.memberName || myName} · ${act.date || todayIso} · ${act.attendanceStatus || 'P'}${
                        act.workingHours ? ` (${act.workingHours}h)` : ''
                      }`}
                    {act.type === 'mark_mess' &&
                      `${act.memberName || myName} · ${act.date || todayIso} · Mess ${act.messStatus || 'P'}`}
                    {act.type === 'add_grocery' &&
                      (act.groceryItems || [])
                        .map((g) => (g.quantity ? `${g.name} (${g.quantity})` : g.name))
                        .join(', ')}
                    {act.type === 'send_reminder' && (act.reminderMessage || act.title)}
                  </p>
                </div>
              </div>

              {!isApplied && (
                <button
                  type="button"
                  onClick={() => handleDismiss(act.id)}
                  aria-label="Dismiss action"
                  className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg opacity-55 hover:opacity-100 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="mt-2.5 flex items-center gap-2 flex-wrap">
              {isApplied ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Saved to Room Ledger</span>
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleConfirm(act)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl disabled:opacity-60 text-white text-[11.5px] font-bold cursor-pointer transition-transform active:scale-95 hover:brightness-105"
                    style={{ background: 'var(--rk-gradient)' }}
                  >
                    {isBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>{isBusy ? 'Saving...' : 'Confirm & Save'}</span>
                  </button>

                  {settlementUpiLink && (
                    <a
                      href={settlementUpiLink}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11.5px] font-bold transition-colors tabular-nums"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>Pay ₹{act.amountRupees} UPI</span>
                      <ExternalLink className="w-3 h-3 opacity-75" />
                    </a>
                  )}
                </>
              )}
            </div>
          </motion.div>
        );
      })}

      {/* Contextual 1-Tap Pay UPI Quick Buttons when Ask Sky answers balance/dues queries */}
      {debtsToPayWithUpi.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {debtsToPayWithUpi.map(({ debt, upiId }) => (
            <button
              key={`${debt.fromUid}_${debt.toUid}`}
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                if (onOpenUpiDebt) {
                  onOpenUpiDebt(debt);
                } else {
                  window.location.href = buildUPIPaymentUrl({
                    upiId,
                    payeeName: debt.toName,
                    amountRupees: debt.amountPaise / 100,
                    note: `RoomKhata to ${debt.toName}`,
                  });
                }
              }}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11.5px] font-bold shadow-xs transition-colors cursor-pointer tabular-nums"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>
                Pay {debt.toName.split(' ')[0]} {formatINR(debt.amountPaise)} UPI
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
