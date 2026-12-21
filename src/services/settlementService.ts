import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Settlement } from '../types';
import { sanitizeForFirestore } from '../lib/cleanData';

export const settlementService = {
  async addSettlement(
    roomId: string,
    settlementData: Omit<Settlement, 'id' | 'createdAt' | 'createdByUid'>,
    userUid: string
  ): Promise<string> {
    if (settlementData.fromUid === settlementData.toUid) {
      throw new Error('Payer and recipient cannot be the same person.');
    }
    if (settlementData.amountPaise <= 0) {
      throw new Error('Settlement amount must be greater than zero.');
    }

    const settlementsCol = collection(db, 'rooms', roomId, 'settlements');
    const now = new Date().toISOString();

    const dataToSave = sanitizeForFirestore({
      ...settlementData,
      note: settlementData.note?.trim() || '',
      createdAt: now,
      createdByUid: userUid,
    });

    const docRef = await addDoc(settlementsCol, dataToSave);

    try {
      const activityCol = collection(db, 'rooms', roomId, 'activity');
      await addDoc(activityCol, {
        type: 'settlement_added',
        text: `${settlementData.fromName} paid ₹${(settlementData.amountPaise / 100).toFixed(2)} to ${settlementData.toName}`,
        timestamp: now,
        createdByUid: userUid,
      });
    } catch {
      // Non-blocking
    }

    return docRef.id;
  },

  async updateSettlement(
    roomId: string,
    settlementId: string,
    updates: Partial<Omit<Settlement, 'id' | 'createdAt' | 'createdByUid'>>,
    userUid: string
  ): Promise<void> {
    const settlementRef = doc(db, 'rooms', roomId, 'settlements', settlementId);
    const dataToSave = sanitizeForFirestore({
      ...updates,
      ...(updates.note !== undefined ? { note: updates.note.trim() || '' } : {}),
      updatedAt: new Date().toISOString(),
      updatedByUid: userUid,
    });
    await updateDoc(settlementRef, dataToSave);
  },

  async deleteSettlement(roomId: string, settlementId: string): Promise<void> {
    const settlementRef = doc(db, 'rooms', roomId, 'settlements', settlementId);
    await deleteDoc(settlementRef);
  },
};
