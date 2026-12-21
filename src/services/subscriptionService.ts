import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { formatINR } from '../lib/currency';
import {
  DebtRelation,
  Expense,
  MemberBalanceSummary,
  ProBudgetSettings,
  Settlement,
} from '../types';

const LOCAL_BUDGET_KEY_PREFIX = 'rk_pro_budget_v1_';

function logBudgetNotice(op: string, err: unknown) {
  console.warn(
    'Budget Firestore notice:',
    JSON.stringify({
      op,
      uid: auth.currentUser?.uid || null,
      error: err instanceof Error ? err.message : String(err),
    })
  );
}

export function downloadRoomLedgerCSV(params: {
  roomName: string;
  expenses: Expense[];
  settlements: Settlement[];
  memberBalances: MemberBalanceSummary[];
}): void {
  const escapeCsv = (val: string | number | undefined) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines: string[] = [];
  lines.push(`Room Khata Ledger Export,${escapeCsv(params.roomName)},Exported,${escapeCsv(new Date().toISOString())}`);
  lines.push('');
  lines.push('MEMBER NET BALANCES');
  lines.push('Member,Total Paid,Total Share,Settlements Sent,Settlements Received,Net Balance');
  params.memberBalances.forEach((m) => {
    lines.push(
      [
        escapeCsv(m.name),
        escapeCsv(formatINR(m.totalPaidPaise)),
        escapeCsv(formatINR(m.totalSharePaise)),
        escapeCsv(formatINR(m.settlementsSentPaise)),
        escapeCsv(formatINR(m.settlementsReceivedPaise)),
        escapeCsv(formatINR(m.netBalancePaise)),
      ].join(',')
    );
  });

  lines.push('');
  lines.push('EXPENSES');
  lines.push('Date,Title,Category,Amount (INR),Paid By,Split Between,Notes');
  params.expenses.forEach((e) => {
    const splitNames = (e.splitDetails || []).map((s) => `${s.name} (${formatINR(s.sharePaise)})`).join('; ');
    lines.push(
      [
        escapeCsv(e.date),
        escapeCsv(e.title),
        escapeCsv(e.category),
        escapeCsv((e.amountPaise / 100).toFixed(2)),
        escapeCsv(e.paidByName),
        escapeCsv(splitNames),
        escapeCsv(e.notes || ''),
      ].join(',')
    );
  });

  lines.push('');
  lines.push('SETTLEMENTS');
  lines.push('Date,From,To,Amount (INR),Note');
  params.settlements.forEach((s) => {
    lines.push(
      [
        escapeCsv(s.date),
        escapeCsv(s.fromName),
        escapeCsv(s.toName),
        escapeCsv((s.amountPaise / 100).toFixed(2)),
        escapeCsv(s.note || ''),
      ].join(',')
    );
  });

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeRoom = params.roomName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  a.href = url;
  a.download = `roomkhata-ledger-${safeRoom}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadRoomLedgerJSON(params: {
  roomName: string;
  expenses: Expense[];
  settlements: Settlement[];
  memberBalances: MemberBalanceSummary[];
  debts: DebtRelation[];
}): void {
  const payload = {
    exportedBy: 'Room Khata',
    exportedAt: new Date().toISOString(),
    roomName: params.roomName,
    summary: {
      totalExpensesCount: params.expenses.length,
      totalSettlementsCount: params.settlements.length,
      memberBalances: params.memberBalances,
      simplifiedDebts: params.debts,
    },
    expenses: params.expenses,
    settlements: params.settlements,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeRoom = params.roomName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  a.href = url;
  a.download = `roomkhata-backup-${safeRoom}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const subscriptionService = {
  getMonthlyBudget(uid: string): ProBudgetSettings {
    const fallback: ProBudgetSettings = {
      monthlyBudgetINR: 12000,
      alertThresholdPercent: 80,
      updatedAt: new Date().toISOString(),
    };
    if (!uid) return fallback;
    try {
      const raw = localStorage.getItem(`${LOCAL_BUDGET_KEY_PREFIX}${uid}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ProBudgetSettings>;
        return {
          monthlyBudgetINR: Math.max(500, Number(parsed.monthlyBudgetINR || 12000)),
          alertThresholdPercent: Math.max(50, Math.min(100, Number(parsed.alertThresholdPercent || 80))),
          updatedAt: parsed.updatedAt || fallback.updatedAt,
        };
      }
    } catch {
      // ignore
    }
    return fallback;
  },

  async saveMonthlyBudget(uid: string, settings: ProBudgetSettings): Promise<ProBudgetSettings> {
    const clean: ProBudgetSettings = {
      monthlyBudgetINR: Math.max(500, Number(settings.monthlyBudgetINR || 12000)),
      alertThresholdPercent: Math.max(50, Math.min(100, Number(settings.alertThresholdPercent || 80))),
      updatedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(`${LOCAL_BUDGET_KEY_PREFIX}${uid}`, JSON.stringify(clean));
    } catch {
      // ignore
    }
    if (uid) {
      try {
        await setDoc(doc(db, 'users', uid), { proBudgetSettings: clean }, { merge: true });
      } catch (err) {
        logBudgetNotice('saveMonthlyBudget', err);
      }
    }
    return clean;
  },
};
