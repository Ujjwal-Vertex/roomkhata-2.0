import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { PersonalSavingsGoal } from '../types';

function goalsCol(uid: string) {
  return collection(db, 'users', uid, 'savings_goals');
}

export const savingsGoalService = {
  subscribeGoals(
    uid: string,
    onData: (goals: PersonalSavingsGoal[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    const q = query(goalsCol(uid), orderBy('createdAt', 'desc'), limit(25));
    return onSnapshot(
      q,
      (snap) => {
        onData(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PersonalSavingsGoal, 'id'>),
          }))
        );
      },
      (err) => {
        if (onError) onError(err);
      }
    );
  },

  async addGoal(
    uid: string,
    input: {
      title: string;
      targetPaise: number;
      savedPaise?: number;
      targetDate?: string;
      emoji?: string;
    }
  ): Promise<void> {
    const now = new Date().toISOString();
    const payload: Record<string, unknown> = {
      uid,
      title: input.title.trim().slice(0, 100),
      targetPaise: Math.max(100, Math.min(1_000_000_000, Math.round(input.targetPaise))),
      savedPaise: Math.max(0, Math.min(1_000_000_000, Math.round(input.savedPaise || 0))),
      emoji: (input.emoji || '🎯').slice(0, 8),
      createdAt: now,
      updatedAt: now,
    };
    if (input.targetDate) {
      payload.targetDate = input.targetDate.slice(0, 32);
    }
    await addDoc(goalsCol(uid), payload);
  },

  async depositToGoal(uid: string, goalId: string, addPaise: number): Promise<void> {
    await updateDoc(doc(db, 'users', uid, 'savings_goals', goalId), {
      savedPaise: increment(Math.max(1, Math.round(addPaise))),
      updatedAt: new Date().toISOString(),
    });
  },

  async deleteGoal(uid: string, goalId: string): Promise<void> {
    await deleteDoc(doc(db, 'users', uid, 'savings_goals', goalId));
  },
};
