import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { PersonalDue, PersonalDueRepayment } from '../types';
import { sanitizeForFirestore } from '../lib/cleanData';

export const personalDueService = {
  /**
   * Subscribe to all personal 1-on-1 dues for a room in real time
   */
  subscribePersonalDues(
    roomId: string,
    callback: (dues: PersonalDue[]) => void
  ): Unsubscribe {
    const duesCol = collection(db, 'rooms', roomId, 'personal_dues');
    const q = query(duesCol, orderBy('date', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const dues: PersonalDue[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          const amountPaise = Number(data.amountPaise) || 0;
          const repaidPaise = Number(data.repaidPaise) || 0;
          const remainingPaise = Math.max(0, amountPaise - repaidPaise);

          return {
            id: docSnap.id,
            lenderUid: data.lenderUid || '',
            lenderName: data.lenderName || '',
            borrowerUid: data.borrowerUid || '',
            borrowerName: data.borrowerName || '',
            amountPaise,
            repaidPaise,
            remainingPaise,
            reason: data.reason || 'Personal Udhar',
            date: data.date || new Date().toISOString().split('T')[0],
            dueDate: data.dueDate || '',
            status: (data.status as any) || (remainingPaise === 0 ? 'settled' : repaidPaise > 0 ? 'partially_paid' : 'pending'),
            repayments: Array.isArray(data.repayments) ? data.repayments : [],
            settledAt: data.settledAt,
            createdAt: data.createdAt || new Date().toISOString(),
            createdByUid: data.createdByUid || '',
            updatedAt: data.updatedAt || new Date().toISOString(),
          };
        });
        callback(dues);
      },
      (error) => {
        console.error('Error in subscribePersonalDues:', error);
      }
    );
  },

  /**
   * Add a new personal 1-on-1 due/loan between two roommates
   */
  async addPersonalDue(
    roomId: string,
    data: {
      lenderUid: string;
      lenderName: string;
      borrowerUid: string;
      borrowerName: string;
      amountPaise: number;
      reason: string;
      date: string;
      dueDate?: string;
    },
    userUid: string
  ): Promise<string> {
    if (data.lenderUid === data.borrowerUid) {
      throw new Error('Lender aur Borrower alag-alag sadasya hone chahiye.');
    }
    if (data.amountPaise <= 0) {
      throw new Error('Amount zero se zyada hona chahiye.');
    }

    const duesCol = collection(db, 'rooms', roomId, 'personal_dues');
    const now = new Date().toISOString();

    const dataToSave = sanitizeForFirestore({
      lenderUid: data.lenderUid,
      lenderName: data.lenderName,
      borrowerUid: data.borrowerUid,
      borrowerName: data.borrowerName,
      amountPaise: data.amountPaise,
      repaidPaise: 0,
      remainingPaise: data.amountPaise,
      reason: data.reason.trim() || 'Personal Udhar',
      date: data.date,
      dueDate: data.dueDate?.trim() || '',
      status: 'pending',
      repayments: [],
      createdAt: now,
      createdByUid: userUid,
      updatedAt: now,
    });

    const docRef = await addDoc(duesCol, dataToSave);
    return docRef.id;
  },

  /**
   * Record a partial or full repayment for a personal due
   */
  async recordRepayment(
    roomId: string,
    due: PersonalDue,
    repaymentPaise: number,
    note: string,
    userUid: string
  ): Promise<void> {
    if (repaymentPaise <= 0) {
      throw new Error('Repayment amount zero se zyada hona chahiye.');
    }

    const dueRef = doc(db, 'rooms', roomId, 'personal_dues', due.id);
    const newRepaidPaise = (due.repaidPaise || 0) + repaymentPaise;
    const newRemainingPaise = Math.max(0, due.amountPaise - newRepaidPaise);
    const newStatus: 'pending' | 'partially_paid' | 'settled' =
      newRemainingPaise === 0 ? 'settled' : 'partially_paid';

    const now = new Date().toISOString();
    const newRepayment: PersonalDueRepayment = {
      id: `${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      amountPaise: repaymentPaise,
      date: now.split('T')[0],
      note: note.trim(),
      recordedByUid: userUid,
      createdAt: now,
    };

    const updatedRepayments = [...(due.repayments || []), newRepayment];

    await updateDoc(dueRef, sanitizeForFirestore({
      repaidPaise: newRepaidPaise,
      remainingPaise: newRemainingPaise,
      status: newStatus,
      repayments: updatedRepayments,
      settledAt: newStatus === 'settled' ? now : null,
      updatedAt: now,
    }));
  },

  /**
   * Mark a personal due as completely settled / paid in full
   */
  async markAsSettled(
    roomId: string,
    due: PersonalDue,
    userUid: string
  ): Promise<void> {
    const dueRef = doc(db, 'rooms', roomId, 'personal_dues', due.id);
    const now = new Date().toISOString();
    const remainingToSettle = due.remainingPaise;

    const updatedRepayments = [...(due.repayments || [])];
    if (remainingToSettle > 0) {
      updatedRepayments.push({
        id: `${Date.now()}_full_settle`,
        amountPaise: remainingToSettle,
        date: now.split('T')[0],
        note: 'Full settlement marked',
        recordedByUid: userUid,
        createdAt: now,
      });
    }

    await updateDoc(dueRef, sanitizeForFirestore({
      repaidPaise: due.amountPaise,
      remainingPaise: 0,
      status: 'settled',
      repayments: updatedRepayments,
      settledAt: now,
      updatedAt: now,
    }));
  },

  /**
   * Delete a personal due record
   */
  async deletePersonalDue(roomId: string, dueId: string): Promise<void> {
    const dueRef = doc(db, 'rooms', roomId, 'personal_dues', dueId);
    await deleteDoc(dueRef);
  },
};
