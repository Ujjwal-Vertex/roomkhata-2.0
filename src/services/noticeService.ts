import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  setDoc,
  onSnapshot,
  query,
  orderBy,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { RoomNotice, NoticeCategory } from '../types';
import { sanitizeForFirestore } from '../lib/cleanData';

export const noticeService = {
  subscribeNotices(
    roomId: string,
    callback: (notices: RoomNotice[]) => void,
    onError?: (err: Error) => void
  ) {
    const noticesCol = collection(db, 'rooms', roomId, 'notices');
    const q = query(noticesCol, orderBy('createdAt', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const notices: RoomNotice[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RoomNotice, 'id'>),
        }));
        callback(notices);
      },
      (err) => {
        console.error('Notices listener error:', err);
        if (onError) onError(err);
      }
    );
  },

  async saveNotice(
    roomId: string,
    noticeData: {
      id?: string;
      category: NoticeCategory;
      title: string;
      content: string;
      pinned?: boolean;
      meta?: Record<string, any>;
      createdByUid: string;
      createdByName: string;
    }
  ): Promise<string> {
    const now = new Date().toISOString();
    const cleanData = sanitizeForFirestore({
      category: noticeData.category,
      title: noticeData.title.trim(),
      content: noticeData.content.trim(),
      pinned: noticeData.pinned ?? true,
      meta: noticeData.meta || {},
      createdByUid: noticeData.createdByUid,
      createdByName: noticeData.createdByName,
      updatedAt: now,
    });

    if (noticeData.id) {
      const noticeRef = doc(db, 'rooms', roomId, 'notices', noticeData.id);
      await updateDoc(noticeRef, cleanData);
      return noticeData.id;
    } else {
      const noticesCol = collection(db, 'rooms', roomId, 'notices');
      const docRef = await addDoc(noticesCol, {
        ...cleanData,
        createdAt: now,
      });
      return docRef.id;
    }
  },

  async deleteNotice(roomId: string, noticeId: string): Promise<void> {
    const noticeRef = doc(db, 'rooms', roomId, 'notices', noticeId);
    await deleteDoc(noticeRef);
  },

  async seedDefaultNoticesIfEmpty(
    roomId: string,
    userUid: string,
    userName: string
  ): Promise<void> {
    const defaultCards: Array<Omit<RoomNotice, 'id'>> = [
      {
        category: 'wifi',
        title: 'Room High-Speed Wi-Fi',
        content: 'Connect to room router. Click password to copy!',
        pinned: true,
        meta: {
          wifiSSID: 'Room_5G_Fiber',
          wifiPassword: 'RoomPassword@123',
        },
        createdByUid: userUid,
        createdByName: userName,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        category: 'landlord',
        title: 'Makan Malik / Landlord Info',
        content: 'Rent due on 1st of every month. Call for maintenance & repairs.',
        pinned: true,
        meta: {
          landlordName: 'Sharma Ji (Landlord)',
          landlordPhone: '9876543210',
          landlordUPI: 'landlord@upi',
        },
        createdByUid: userUid,
        createdByName: userName,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        category: 'electricity',
        title: 'Bijli / Meter Details',
        content: 'Electricity bill consumer number and meter reading note.',
        pinned: true,
        meta: {
          consumerNumber: 'CA-1029384756',
          subdivision: 'City North Division',
        },
        createdByUid: userUid,
        createdByName: userName,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        category: 'rule',
        title: 'Room Rules & Gate Timing',
        content: 'Main gate closes at 11:00 PM. Please switch off geyser & AC before leaving the room!',
        pinned: true,
        meta: {},
        createdByUid: userUid,
        createdByName: userName,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    const noticesCol = collection(db, 'rooms', roomId, 'notices');
    for (const item of defaultCards) {
      await addDoc(noticesCol, sanitizeForFirestore(item));
    }
  },
};
