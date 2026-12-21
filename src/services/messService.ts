import {
  doc,
  setDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { MessAttendanceRecord } from '../types';
import { sanitizeForFirestore } from '../lib/cleanData';

export const messService = {
  /**
   * Saves or updates a mess attendance record for a specific date and member
   */
  async saveMessAttendance(
    roomId: string,
    record: MessAttendanceRecord
  ): Promise<void> {
    const docId = `${record.date}_${record.memberUid}`;
    const docRef = doc(db, 'rooms', roomId, 'mess_attendance', docId);

    const dataToSave = sanitizeForFirestore({
      ...record,
      id: docId,
      reason: record.reason?.trim() || '',
      updatedAt: new Date().toISOString(),
    });

    await setDoc(docRef, dataToSave);
  },

  /**
   * Delete a mess attendance record
   */
  async deleteMessAttendance(roomId: string, recordId: string): Promise<void> {
    const docRef = doc(db, 'rooms', roomId, 'mess_attendance', recordId);
    await deleteDoc(docRef);
  },

  /**
   * Batch save mess attendance records (e.g. month auto-fill or batch update)
   */
  async batchSaveMessAttendance(
    roomId: string,
    records: MessAttendanceRecord[]
  ): Promise<void> {
    const batch = writeBatch(db);
    const now = new Date().toISOString();

    records.forEach((record) => {
      const docId = `${record.date}_${record.memberUid}`;
      const docRef = doc(db, 'rooms', roomId, 'mess_attendance', docId);
      const dataToSave = sanitizeForFirestore({
        ...record,
        id: docId,
        reason: record.reason?.trim() || '',
        updatedAt: now,
      });
      batch.set(docRef, dataToSave);
    });

    await batch.commit();
  },
};
