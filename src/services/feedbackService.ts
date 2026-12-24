import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { sanitizeForFirestore } from '../lib/cleanData';

export type FeedbackCategory = 'bug' | 'design' | 'feature' | 'love';
export type FeedbackStatus = 'new' | 'reviewed';

export interface UserFeedbackItem {
  id: string;
  uid: string;
  userName: string;
  userEmail?: string;
  category: FeedbackCategory;
  rating: number;
  message: string;
  status: FeedbackStatus;
  appVersion: string;
  theme?: string;
  activeTab?: string;
  createdAt: string;
}

export const FEEDBACK_SENT_KEY = 'roomkhata_feedback_submitted_v1';
export const FEEDBACK_DISMISSED_KEY = 'roomkhata_feedback_prompt_dismissed_v1';

export const feedbackService = {
  async submitFeedback(params: {
    uid: string;
    userName: string;
    userEmail?: string;
    category: FeedbackCategory;
    rating: number;
    message: string;
    appVersion: string;
    theme?: string;
    activeTab?: string;
  }): Promise<string> {
    const cleanMsg = params.message.trim();
    if (cleanMsg.length < 3) {
      throw new Error('Please write at least 3 characters.');
    }
    const id = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const ref = doc(db, 'user_feedback', id);
    const payload = sanitizeForFirestore({
      uid: params.uid,
      userName: (params.userName || 'RoomKhata User').slice(0, 120),
      ...(params.userEmail ? { userEmail: params.userEmail.slice(0, 180) } : {}),
      category: params.category,
      rating: Math.max(1, Math.min(5, Math.round(params.rating))),
      message: cleanMsg.slice(0, 1000),
      status: 'new',
      appVersion: (params.appVersion || 'v2.0').slice(0, 40),
      ...(params.theme ? { theme: params.theme.slice(0, 60) } : {}),
      ...(params.activeTab ? { activeTab: params.activeTab.slice(0, 40) } : {}),
      createdAt: new Date().toISOString(),
    });
    await setDoc(ref, payload);
    try {
      localStorage.setItem(FEEDBACK_SENT_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
    return id;
  },

  async listFeedback(maxCount = 80): Promise<UserFeedbackItem[]> {
    const colRef = collection(db, 'user_feedback');
    const q = query(colRef, orderBy('createdAt', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<UserFeedbackItem, 'id'>),
    }));
  },

  async updateFeedbackStatus(id: string, status: FeedbackStatus): Promise<void> {
    const ref = doc(db, 'user_feedback', id);
    await updateDoc(ref, { status });
  },

  async deleteFeedback(id: string): Promise<void> {
    const ref = doc(db, 'user_feedback', id);
    await deleteDoc(ref);
  },
};
