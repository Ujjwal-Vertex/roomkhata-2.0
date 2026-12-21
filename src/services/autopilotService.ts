import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
} from 'firebase/firestore';
import {
  buildFirestoreErrorInfo,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { sanitizeForFirestore } from '../lib/cleanData';
import { splitPaiseEqually } from '../lib/currency';
import { expenseService } from './expenseService';
import { RecurringBill, RoomDuty, RoomMember } from '../types';

export function computeNextDueDate(
  currentIso: string,
  frequency: 'monthly' | 'weekly',
  dueDay: number
): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(currentIso)
    ? new Date(`${currentIso}T00:00:00`)
    : new Date();

  if (frequency === 'weekly') {
    const next = new Date(base);
    next.setDate(next.getDate() + 7);
    return next.toISOString().slice(0, 10);
  }

  const nextMonth = new Date(base.getFullYear(), base.getMonth() + 1, 1);
  const maxDayInMonth = new Date(
    nextMonth.getFullYear(),
    nextMonth.getMonth() + 1,
    0
  ).getDate();
  const clampedDay = Math.min(Math.max(1, dueDay), maxDayInMonth);
  nextMonth.setDate(clampedDay);
  const yyyy = nextMonth.getFullYear();
  const mm = String(nextMonth.getMonth() + 1).padStart(2, '0');
  const dd = String(nextMonth.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const autopilotService = {
  subscribeRecurringBills(
    roomId: string,
    onData: (bills: RecurringBill[]) => void
  ): () => void {
    if (!roomId) {
      onData([]);
      return () => {};
    }
    const path = `rooms/${roomId}/recurring_bills`;
    let isDisposed = false;
    let fallbackUnsub: (() => void) | null = null;
    const colRef = collection(db, 'rooms', roomId, 'recurring_bills');
    const q = query(colRef, orderBy('nextDueDate', 'asc'), limit(40));
    const unsub = onSnapshot(
      q,
      (snap) => {
        onData(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RecurringBill, 'id'>),
          }))
        );
      },
      (err) => {
        if (isDisposed) return;
        const code = (err as { code?: string })?.code;
        if (code === 'failed-precondition') {
          fallbackUnsub = onSnapshot(
            query(colRef, limit(40)),
            (snap2) => {
              onData(
                snap2.docs
                  .map((d) => ({
                    id: d.id,
                    ...(d.data() as Omit<RecurringBill, 'id'>),
                  }))
                  .sort((a, b) => (a.nextDueDate || '').localeCompare(b.nextDueDate || ''))
              );
            },
            (err2) => {
              console.error(
                'Firestore Error: ',
                JSON.stringify(buildFirestoreErrorInfo(err2, OperationType.LIST, path))
              );
              onData([]);
            }
          );
          return;
        }
        console.error(
          'Firestore Error: ',
          JSON.stringify(buildFirestoreErrorInfo(err, OperationType.LIST, path))
        );
        onData([]);
      }
    );
    return () => {
      isDisposed = true;
      unsub();
      if (fallbackUnsub) fallbackUnsub();
    };
  },

  async addRecurringBill(
    roomId: string,
    bill: Omit<RecurringBill, 'id' | 'createdAt' | 'createdByUid'>,
    userUid: string
  ): Promise<string> {
    const path = `rooms/${roomId}/recurring_bills`;
    try {
      const ref = await addDoc(
        collection(db, 'rooms', roomId, 'recurring_bills'),
        sanitizeForFirestore({
          ...bill,
          title: bill.title.trim().slice(0, 140),
          createdByUid: userUid,
          createdAt: new Date().toISOString(),
        })
      );
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  },

  async toggleRecurringBillActive(
    roomId: string,
    billId: string,
    active: boolean
  ): Promise<void> {
    const path = `rooms/${roomId}/recurring_bills/${billId}`;
    try {
      await updateDoc(doc(db, 'rooms', roomId, 'recurring_bills', billId), {
        active,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  },

  async deleteRecurringBill(roomId: string, billId: string): Promise<void> {
    const path = `rooms/${roomId}/recurring_bills/${billId}`;
    try {
      await deleteDoc(doc(db, 'rooms', roomId, 'recurring_bills', billId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  },

  async logRecurringBillNow(
    roomId: string,
    bill: RecurringBill,
    members: RoomMember[],
    userUid: string
  ): Promise<string> {
    const todayIso = new Date().toISOString().slice(0, 10);
    const participants = members
      .filter((m) =>
        bill.splitBetween.length === 0 ? true : bill.splitBetween.includes(m.uid)
      )
      .map((m) => ({ uid: m.uid, name: m.name }));

    const effectiveParticipants =
      participants.length > 0
        ? participants
        : members.map((m) => ({ uid: m.uid, name: m.name }));

    const splitDetails = splitPaiseEqually(bill.amountPaise, effectiveParticipants);

    await expenseService.addExpense(
      roomId,
      {
        title: `${bill.title} (Auto)`,
        amountPaise: bill.amountPaise,
        category: bill.category,
        paidByUid: bill.paidByUid,
        paidByName: bill.paidByName,
        date: todayIso,
        splitBetween: effectiveParticipants.map((p) => p.uid),
        splitDetails,
        notes: `Logged from Recurring Bill (${bill.frequency})`,
      },
      userUid
    );

    const nextDueDate = computeNextDueDate(
      bill.nextDueDate || todayIso,
      bill.frequency,
      bill.dueDay
    );

    const path = `rooms/${roomId}/recurring_bills/${bill.id}`;
    try {
      await updateDoc(doc(db, 'rooms', roomId, 'recurring_bills', bill.id), {
        lastLoggedAt: new Date().toISOString(),
        nextDueDate,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }

    return nextDueDate;
  },

  subscribeDuties(roomId: string, onData: (duties: RoomDuty[]) => void): () => void {
    if (!roomId) {
      onData([]);
      return () => {};
    }
    const path = `rooms/${roomId}/duties`;
    let isDisposed = false;
    let fallbackUnsub: (() => void) | null = null;
    const colRef = collection(db, 'rooms', roomId, 'duties');
    const q = query(colRef, orderBy('createdAt', 'desc'), limit(40));
    const unsub = onSnapshot(
      q,
      (snap) => {
        onData(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RoomDuty, 'id'>),
          }))
        );
      },
      (err) => {
        if (isDisposed) return;
        const code = (err as { code?: string })?.code;
        if (code === 'failed-precondition') {
          fallbackUnsub = onSnapshot(
            query(colRef, limit(40)),
            (snap2) => {
              onData(
                snap2.docs
                  .map((d) => ({
                    id: d.id,
                    ...(d.data() as Omit<RoomDuty, 'id'>),
                  }))
                  .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
              );
            },
            (err2) => {
              console.error(
                'Firestore Error: ',
                JSON.stringify(buildFirestoreErrorInfo(err2, OperationType.LIST, path))
              );
              onData([]);
            }
          );
          return;
        }
        console.error(
          'Firestore Error: ',
          JSON.stringify(buildFirestoreErrorInfo(err, OperationType.LIST, path))
        );
        onData([]);
      }
    );
    return () => {
      isDisposed = true;
      unsub();
      if (fallbackUnsub) fallbackUnsub();
    };
  },

  async addDuty(
    roomId: string,
    input: { title: string; icon: string; assigneeOrder: string[] },
    userUid: string
  ): Promise<string> {
    const path = `rooms/${roomId}/duties`;
    try {
      const ref = await addDoc(
        collection(db, 'rooms', roomId, 'duties'),
        sanitizeForFirestore({
          title: input.title.trim().slice(0, 120),
          icon: input.icon || 'Sparkles',
          assigneeOrder: input.assigneeOrder.slice(0, 12),
          currentIndex: 0,
          completionsCount: 0,
          createdByUid: userUid,
          createdAt: new Date().toISOString(),
        })
      );
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  },

  async completeAndRotateDuty(
    roomId: string,
    duty: RoomDuty,
    completedByName: string
  ): Promise<void> {
    const orderLen = Math.max(1, duty.assigneeOrder.length);
    const nextIndex = (duty.currentIndex + 1) % orderLen;
    const path = `rooms/${roomId}/duties/${duty.id}`;
    try {
      await updateDoc(doc(db, 'rooms', roomId, 'duties', duty.id), {
        currentIndex: nextIndex,
        completionsCount: (duty.completionsCount || 0) + 1,
        lastCompletedByName: completedByName,
        lastCompletedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  },

  async deleteDuty(roomId: string, dutyId: string): Promise<void> {
    const path = `rooms/${roomId}/duties/${dutyId}`;
    try {
      await deleteDoc(doc(db, 'rooms', roomId, 'duties', dutyId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  },
};
