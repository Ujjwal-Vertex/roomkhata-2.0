import { Expense, ExpenseCategory } from '../types';
import { formatINR } from './currency';

export interface CategoryAnomaly {
  category: ExpenseCategory;
  currentPaise: number;
  previousPaise: number;
  deltaPercent: number;
}

export interface RecurringExpenseHint {
  title: string;
  category: ExpenseCategory;
  typicalPaise: number;
  loggedThisMonth: boolean;
}

export interface RoomSpendInsights {
  currentMonthKey: string;
  previousMonthKey: string;
  currentMonthLabel: string;
  previousMonthLabel: string;
  currentMonthPaise: number;
  previousMonthPaise: number;
  momDeltaPercent: number | null;
  projectedMonthPaise: number;
  budgetCapPaise: number;
  budgetPercent: number;
  budgetStatus: 'safe' | 'warning' | 'exceeded';
  topCategoryThisMonth: { category: ExpenseCategory; amountPaise: number } | null;
  anomalies: CategoryAnomaly[];
  recurringHints: RecurringExpenseHint[];
  insightsSummaryText: string;
}

function getMonthKey(dateObj: Date): string {
  return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', {
    month: 'short',
    year: 'numeric',
  });
}

const FIXED_RECURRING_CATEGORIES = new Set<ExpenseCategory>([
  'Rent',
  'Internet',
  'Electricity',
  'Gas',
  'Milk',
  'Water',
]);

export function computeRoomSpendInsights(
  expenses: Expense[],
  monthlyBudgetINR: number,
  alertThresholdPercent: number = 80
): RoomSpendInsights {
  const now = new Date();
  const currentMonthKey = getMonthKey(now);
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const previousMonthKey = getMonthKey(prevDate);

  const currentMonthLabel = formatMonthLabel(currentMonthKey);
  const previousMonthLabel = formatMonthLabel(previousMonthKey);

  let currentMonthPaise = 0;
  let previousMonthPaise = 0;

  const currCatMap = new Map<ExpenseCategory, number>();
  const prevCatMap = new Map<ExpenseCategory, number>();
  const recurringTracker = new Map<
    string,
    { title: string; category: ExpenseCategory; months: Set<string>; amounts: number[] }
  >();

  for (const exp of expenses) {
    const amt = exp.amountPaise || 0;
    const mKey = (exp.date || '').slice(0, 7);

    if (mKey === currentMonthKey) {
      currentMonthPaise += amt;
      currCatMap.set(exp.category, (currCatMap.get(exp.category) || 0) + amt);
    } else if (mKey === previousMonthKey) {
      previousMonthPaise += amt;
      prevCatMap.set(exp.category, (prevCatMap.get(exp.category) || 0) + amt);
    }

    if (mKey && (FIXED_RECURRING_CATEGORIES.has(exp.category) || exp.title.trim().length > 2)) {
      const normalizedTitle = exp.title.trim().toLowerCase().replace(/\s+/g, ' ');
      const recKey = FIXED_RECURRING_CATEGORIES.has(exp.category)
        ? `cat_${exp.category}`
        : `title_${normalizedTitle}`;
      const existing = recurringTracker.get(recKey) || {
        title: FIXED_RECURRING_CATEGORIES.has(exp.category) ? exp.category : exp.title.trim(),
        category: exp.category,
        months: new Set<string>(),
        amounts: [],
      };
      existing.months.add(mKey);
      existing.amounts.push(amt);
      recurringTracker.set(recKey, existing);
    }
  }

  const dayOfMonth = Math.max(1, now.getDate());
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const projectedMonthPaise =
    currentMonthPaise > 0 ? Math.round((currentMonthPaise / dayOfMonth) * daysInMonth) : 0;

  const momDeltaPercent =
    previousMonthPaise > 0
      ? Math.round(((currentMonthPaise - previousMonthPaise) / previousMonthPaise) * 100)
      : null;

  const safeBudgetINR = Math.max(500, monthlyBudgetINR || 15000);
  const budgetCapPaise = Math.round(safeBudgetINR * 100);
  const budgetPercent = Math.min(100, Math.round((currentMonthPaise / budgetCapPaise) * 100));
  const rawPct = Math.round((currentMonthPaise / budgetCapPaise) * 100);
  const budgetStatus: 'safe' | 'warning' | 'exceeded' =
    currentMonthPaise > budgetCapPaise
      ? 'exceeded'
      : rawPct >= alertThresholdPercent
      ? 'warning'
      : 'safe';

  let topCategoryThisMonth: { category: ExpenseCategory; amountPaise: number } | null = null;
  currCatMap.forEach((amountPaise, category) => {
    if (!topCategoryThisMonth || amountPaise > topCategoryThisMonth.amountPaise) {
      topCategoryThisMonth = { category, amountPaise };
    }
  });

  const anomalies: CategoryAnomaly[] = [];
  currCatMap.forEach((currVal, category) => {
    const prevVal = prevCatMap.get(category) || 0;
    if (prevVal > 0 && currVal - prevVal >= 20000) {
      const pct = Math.round(((currVal - prevVal) / prevVal) * 100);
      if (pct >= 20) {
        anomalies.push({
          category,
          currentPaise: currVal,
          previousPaise: prevVal,
          deltaPercent: pct,
        });
      }
    }
  });
  anomalies.sort((a, b) => b.deltaPercent - a.deltaPercent);

  const recurringHints: RecurringExpenseHint[] = [];
  recurringTracker.forEach((entry) => {
    const isFixedCat = FIXED_RECURRING_CATEGORIES.has(entry.category);
    if (entry.months.size >= 2 || (isFixedCat && entry.months.has(previousMonthKey))) {
      const avgPaise = Math.round(
        entry.amounts.reduce((s, v) => s + v, 0) / Math.max(1, entry.amounts.length)
      );
      recurringHints.push({
        title: entry.title,
        category: entry.category,
        typicalPaise: avgPaise,
        loggedThisMonth: entry.months.has(currentMonthKey),
      });
    }
  });
  recurringHints.sort((a, b) => Number(a.loggedThisMonth) - Number(b.loggedThisMonth) || b.typicalPaise - a.typicalPaise);

  const summaryBits: string[] = [
    `${currentMonthLabel}: ${formatINR(currentMonthPaise)} (Budget ${rawPct}% of ₹${safeBudgetINR.toLocaleString('en-IN')})`,
  ];
  if (previousMonthPaise > 0 && momDeltaPercent !== null) {
    summaryBits.push(
      `vs ${previousMonthLabel}: ${formatINR(previousMonthPaise)} (${momDeltaPercent >= 0 ? '+' : ''}${momDeltaPercent}%)`
    );
  }
  if (anomalies.length > 0) {
    summaryBits.push(`Spike: ${anomalies[0].category} +${anomalies[0].deltaPercent}%`);
  }
  const dueRecurring = recurringHints.filter((r) => !r.loggedThisMonth).slice(0, 2);
  if (dueRecurring.length > 0) {
    summaryBits.push(`Pending recurring: ${dueRecurring.map((d) => d.title).join(', ')}`);
  }

  return {
    currentMonthKey,
    previousMonthKey,
    currentMonthLabel,
    previousMonthLabel,
    currentMonthPaise,
    previousMonthPaise,
    momDeltaPercent,
    projectedMonthPaise,
    budgetCapPaise,
    budgetPercent,
    budgetStatus,
    topCategoryThisMonth,
    anomalies: anomalies.slice(0, 2),
    recurringHints: recurringHints.slice(0, 4),
    insightsSummaryText: summaryBits.join(' | '),
  };
}
