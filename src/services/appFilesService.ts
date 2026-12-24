import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { SavedAppFile } from '../types';

function filesCollection(uid: string) {
  return collection(db, 'users', uid, 'saved_files');
}

export const appFilesService = {
  subscribeFiles(
    uid: string,
    onData: (files: SavedAppFile[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    const q = query(filesCollection(uid), orderBy('createdAt', 'desc'), limit(80));
    return onSnapshot(
      q,
      (snap) => {
        const list: SavedAppFile[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SavedAppFile, 'id'>),
        }));
        onData(list);
      },
      (err) => {
        if (onError) onError(err);
      }
    );
  },

  async saveFileMeta(uid: string, meta: Omit<SavedAppFile, 'uid'>): Promise<void> {
    const safeId = meta.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100) || `file_${Date.now()}`;
    const payload: Record<string, unknown> = {
      uid,
      name: String(meta.name || 'Untitled').slice(0, 180),
      folder: meta.folder,
      mimeType: String(meta.mimeType || 'application/octet-stream').slice(0, 120),
      sizeBytes: Math.max(0, Math.min(500_000_000, Math.round(meta.sizeBytes || 0))),
      source: meta.source,
      createdAt: meta.createdAt || new Date().toISOString(),
    };
    if (meta.note) payload.note = String(meta.note).slice(0, 400);
    if (meta.externalUrl && /^https?:\/\//i.test(meta.externalUrl)) {
      payload.externalUrl = String(meta.externalUrl).slice(0, 500);
    }
    if (meta.roomName) payload.roomName = String(meta.roomName).slice(0, 100);

    await setDoc(doc(db, 'users', uid, 'saved_files', safeId), payload);
  },

  async deleteFileMeta(uid: string, fileId: string): Promise<void> {
    await deleteDoc(doc(db, 'users', uid, 'saved_files', fileId));
  },
};
