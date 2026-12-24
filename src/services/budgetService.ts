import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { CategoryBudgetLimit, ExpenseCategory } from '../types';

function budgetsCol(roomId: string) {
  return collection(db, 'rooms', roomId, 'category_budgets');
}

export const budgetService = {
  subscribeBudgets(
    roomId: string,
    onData: (items: CategoryBudgetLimit[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    const q = query(budgetsCol(roomId), limit(20));
    return onSnapshot(
      q,
      (snap) => {
        onData(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CategoryBudgetLimit, 'id'>),
          }))
        );
      },
      (err) => {
        if (onError) onError(err);
      }
    );
  },

  async saveBudget(
    roomId: string,
    category: ExpenseCategory,
    monthlyLimitPaise: number,
    updatedByUid: string
  ): Promise<void> {
    const docId = category.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    await setDoc(doc(db, 'rooms', roomId, 'category_budgets', docId), {
      category,
      monthlyLimitPaise: Math.max(100, Math.min(100_000_000, Math.round(monthlyLimitPaise))),
      updatedByUid,
      updatedAt: new Date().toISOString(),
    });
  },

  async deleteBudget(roomId: string, budgetId: string): Promise<void> {
    await deleteDoc(doc(db, 'rooms', roomId, 'category_budgets', budgetId));
  },
};
