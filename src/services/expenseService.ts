import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Expense } from '../types';
import { sanitizeForFirestore } from '../lib/cleanData';

export const expenseService = {
  async addExpense(
    roomId: string,
    expenseData: Omit<Expense, 'id' | 'createdAt' | 'createdByUid'>,
    userUid: string
  ): Promise<string> {
    const expensesCol = collection(db, 'rooms', roomId, 'expenses');
    const now = new Date().toISOString();

    const dataToSave = sanitizeForFirestore({
      ...expenseData,
      notes: expenseData.notes?.trim() || '',
      createdAt: now,
      createdByUid: userUid,
    });

    const docRef = await addDoc(expensesCol, dataToSave);

    // Optional activity log
    try {
      const activityCol = collection(db, 'rooms', roomId, 'activity');
      await addDoc(activityCol, {
        type: 'expense_added',
        text: `${expenseData.paidByName} added ${expenseData.title} for ₹${(expenseData.amountPaise / 100).toFixed(2)}`,
        timestamp: now,
        createdByUid: userUid,
      });
    } catch {
      // Non-blocking
    }

    return docRef.id;
  },

  async updateExpense(
    roomId: string,
    expenseId: string,
    updates: Partial<Omit<Expense, 'id' | 'createdAt' | 'createdByUid'>>,
    userUid: string
  ): Promise<void> {
    const expenseRef = doc(db, 'rooms', roomId, 'expenses', expenseId);
    const dataToSave = sanitizeForFirestore({
      ...updates,
      ...(updates.notes !== undefined ? { notes: updates.notes.trim() || '' } : {}),
      updatedAt: new Date().toISOString(),
      updatedByUid: userUid,
    });
    await updateDoc(expenseRef, dataToSave);
  },

  async deleteExpense(roomId: string, expenseId: string, title?: string): Promise<void> {
    const expenseRef = doc(db, 'rooms', roomId, 'expenses', expenseId);
    await deleteDoc(expenseRef);

    // Activity log
    try {
      const activityCol = collection(db, 'rooms', roomId, 'activity');
      await addDoc(activityCol, {
        type: 'expense_deleted',
        text: `Expense "${title || 'Expense'}" was deleted`,
        timestamp: new Date().toISOString(),
      });
    } catch {
      // Non-blocking
    }
  },
};
