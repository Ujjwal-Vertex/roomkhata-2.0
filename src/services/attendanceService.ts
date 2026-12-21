import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { AttendanceRecord, SalarySettings } from '../types';
import { sanitizeForFirestore } from '../lib/cleanData';

export const attendanceService = {
  /**
   * Saves or updates an attendance record for a specific date and member
   */
  async saveAttendance(
    roomId: string,
    record: AttendanceRecord
  ): Promise<void> {
    const docId = `${record.date}_${record.memberUid}`;
    const docRef = doc(db, 'rooms', roomId, 'attendance', docId);

    const now = new Date().toISOString();
    const dataToSave = sanitizeForFirestore({
      ...record,
      id: docId,
      note: record.note?.trim() || '',
      updatedAt: now,
    });

    await setDoc(docRef, dataToSave);

    // Auto-sync to Mess Attendance:
    // "jis din job us din mess, jis din band us din absent"
    try {
      const messDocRef = doc(db, 'rooms', roomId, 'mess_attendance', docId);
      if (record.status === 'P') {
        await setDoc(
          messDocRef,
          sanitizeForFirestore({
            id: docId,
            date: record.date,
            memberUid: record.memberUid,
            memberName: record.memberName,
            status: 'P',
            reason: '',
            syncedFromJob: true,
            updatedAt: now,
            updatedByUid: record.updatedByUid,
          })
        );
      } else if (record.status === 'A') {
        await setDoc(
          messDocRef,
          sanitizeForFirestore({
            id: docId,
            date: record.date,
            memberUid: record.memberUid,
            memberName: record.memberName,
            status: 'A',
            reason: record.note?.trim() || 'Job Absent',
            syncedFromJob: true,
            updatedAt: now,
            updatedByUid: record.updatedByUid,
          })
        );
      }
    } catch (err) {
      console.warn('Auto-sync to mess attendance warning:', err);
    }
  },

  /**
   * Delete attendance record
   */
  async deleteAttendance(roomId: string, attendanceId: string): Promise<void> {
    const docRef = doc(db, 'rooms', roomId, 'attendance', attendanceId);
    await deleteDoc(docRef);
  },

  /**
   * Batch update attendance records (e.g. mark entire month or all members)
   */
  async batchSaveAttendance(roomId: string, records: AttendanceRecord[]): Promise<void> {
    const batch = writeBatch(db);
    const now = new Date().toISOString();

    records.forEach((record) => {
      const docId = `${record.date}_${record.memberUid}`;
      const docRef = doc(db, 'rooms', roomId, 'attendance', docId);
      const dataToSave = sanitizeForFirestore({
        ...record,
        id: docId,
        note: record.note?.trim() || '',
        updatedAt: now,
      });
      batch.set(docRef, dataToSave);
    });

    await batch.commit();
  },

  /**
   * Automatically marks past completed days as Absent ('A') for room members
   * if no attendance was recorded when the day ended.
   */
  async autoMarkPastUnrecordedAsAbsent(
    roomId: string,
    members: { uid: string; name: string; joinedAt?: string }[],
    existingRecords: AttendanceRecord[],
    currentYearMonth: string,
    performedByUid: string
  ): Promise<number> {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const existingMap = new Set(existingRecords.map((r) => `${r.date}_${r.memberUid}`));
    const [yearStr, monthStr] = currentYearMonth.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10) - 1;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const missingRecords: AttendanceRecord[] = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${yearStr}-${monthStr}-${String(d).padStart(2, '0')}`;
      if (dateStr >= todayStr) continue; // Only for completed past days!

      members.forEach((m) => {
        const key = `${dateStr}_${m.uid}`;
        if (!existingMap.has(key)) {
          const memberJoinedDate = m.joinedAt ? m.joinedAt.split('T')[0] : '';
          if (memberJoinedDate && dateStr < memberJoinedDate) return;

          missingRecords.push({
            id: key,
            date: dateStr,
            memberUid: m.uid,
            memberName: m.name,
            status: 'A',
            workingHours: 0,
            otHours: 0,
            baseSalaryPaise: 0,
            otSalaryPaise: 0,
            totalSalaryPaise: 0,
            note: 'Auto-marked Absent (Day ended without attendance)',
            updatedAt: new Date().toISOString(),
            updatedByUid: performedByUid || 'system',
          });
          existingMap.add(key);
        }
      });
    }

    if (missingRecords.length > 0) {
      // Chunk batches of up to 400
      for (let i = 0; i < missingRecords.length; i += 400) {
        const chunk = missingRecords.slice(i, i + 400);
        await attendanceService.batchSaveAttendance(roomId, chunk);
      }
    }

    return missingRecords.length;
  },

  /**
   * Updates room salary settings (Admin only)
   */
  async updateSalarySettings(roomId: string, settings: SalarySettings): Promise<void> {
    const docRef = doc(db, 'rooms', roomId, 'settings', 'general');
    await setDoc(docRef, sanitizeForFirestore(settings), { merge: true });
  },
};
