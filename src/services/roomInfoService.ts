import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { RoomInfoCard, RoomInfoCategory } from '../types';

function infoCol(roomId: string) {
  return collection(db, 'rooms', roomId, 'info_cards');
}

export const roomInfoService = {
  subscribeCards(
    roomId: string,
    onData: (cards: RoomInfoCard[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    const q = query(infoCol(roomId), orderBy('updatedAt', 'desc'), limit(40));
    return onSnapshot(
      q,
      (snap) => {
        onData(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RoomInfoCard, 'id'>),
          }))
        );
      },
      (err) => {
        if (onError) onError(err);
      }
    );
  },

  async addCard(
    roomId: string,
    input: {
      category: RoomInfoCategory;
      label: string;
      value: string;
      secondaryValue?: string;
      isSecret?: boolean;
    },
    createdByUid: string
  ): Promise<void> {
    const payload: Record<string, unknown> = {
      category: input.category,
      label: input.label.trim().slice(0, 80),
      value: input.value.trim().slice(0, 200),
      isSecret: Boolean(input.isSecret),
      createdByUid,
      updatedAt: new Date().toISOString(),
    };
    if (input.secondaryValue?.trim()) {
      payload.secondaryValue = input.secondaryValue.trim().slice(0, 120);
    }
    await addDoc(infoCol(roomId), payload);
  },

  async deleteCard(roomId: string, cardId: string): Promise<void> {
    await deleteDoc(doc(db, 'rooms', roomId, 'info_cards', cardId));
  },
};
