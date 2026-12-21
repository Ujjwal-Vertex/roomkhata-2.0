import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  buildFirestoreErrorInfo,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { sanitizeForFirestore } from '../lib/cleanData';
import { formatINR } from '../lib/currency';
import { PersonalWalletEntry, PersonalWalletKind } from '../types';

export const personalWalletService = {
  subscribeEntries(
    uid: string,
    onData: (entries: PersonalWalletEntry[]) => void
  ): () => void {
    if (!uid) {
      onData([]);
      return () => {};
    }
    const path = `users/${uid}/personal_wallet`;
    let isDisposed = false;
    let fallbackUnsub: (() => void) | null = null;
    const colRef = collection(db, 'users', uid, 'personal_wallet');
    const q = query(colRef, orderBy('date', 'desc'), limit(120));
    const unsub = onSnapshot(
      q,
      (snap) => {
        onData(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PersonalWalletEntry, 'id'>),
          }))
        );
      },
      (err) => {
        if (isDisposed) return;
        const code = (err as { code?: string })?.code;
        if (code === 'failed-precondition') {
          fallbackUnsub = onSnapshot(
            query(colRef, limit(120)),
            (snap2) => {
              onData(
                snap2.docs
                  .map((d) => ({
                    id: d.id,
                    ...(d.data() as Omit<PersonalWalletEntry, 'id'>),
                  }))
                  .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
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

  async addEntry(
    uid: string,
    entry: {
      kind: PersonalWalletKind;
      title: string;
      amountPaise: number;
      category: string;
      date: string;
      note?: string;
    }
  ): Promise<string> {
    const path = `users/${uid}/personal_wallet`;
    try {
      const ref = await addDoc(
        collection(db, 'users', uid, 'personal_wallet'),
        sanitizeForFirestore({
          uid,
          kind: entry.kind,
          title: entry.title.trim().slice(0, 140),
          amountPaise: Math.round(entry.amountPaise),
          category: entry.category.trim().slice(0, 60) || 'General',
          date: entry.date.slice(0, 32),
          ...(entry.note?.trim() ? { note: entry.note.trim().slice(0, 240) } : {}),
          createdAt: new Date().toISOString(),
        })
      );
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  },

  async deleteEntry(uid: string, entryId: string): Promise<void> {
    const path = `users/${uid}/personal_wallet/${entryId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'personal_wallet', entryId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  },

  buildPersonalSummaryForSky(entries: PersonalWalletEntry[]): string {
    if (!entries || entries.length === 0) return '';
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const monthItems = entries.filter((e) => (e.date || '').startsWith(monthPrefix));
    let income = 0;
    let expense = 0;
    let saving = 0;
    let emi = 0;
    monthItems.forEach((e) => {
      if (e.kind === 'income') income += e.amountPaise;
      else if (e.kind === 'expense') expense += e.amountPaise;
      else if (e.kind === 'saving') saving += e.amountPaise;
      else if (e.kind === 'emi') emi += e.amountPaise;
    });
    return `This month private wallet: Income ${formatINR(income)}, Personal Spend ${formatINR(expense)}, Savings ${formatINR(saving)}, EMIs ${formatINR(emi)}.`;
  },
};
