import type { AppFileFolder, SavedAppFile } from '../types';

const PREF_KEY = 'rk_in_app_files_only_v1';
const LOCAL_META_KEY = 'rk_saved_app_files_meta_v1';
const IDB_NAME = 'roomkhata_file_cache_v1';
const IDB_STORE = 'blobs';

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeInAppFiles(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}

export function getInAppOnlyMode(): boolean {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (raw === null) return true; // default: keep inside app, don't clutter phone Downloads
    return raw === 'true';
  } catch {
    return true;
  }
}

export function setInAppOnlyMode(enabled: boolean): void {
  try {
    localStorage.setItem(PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
  notify();
}

export function getLocalFileMetas(): SavedAppFile[] {
  try {
    const raw = localStorage.getItem(LOCAL_META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalFileMetas(items: SavedAppFile[]) {
  try {
    localStorage.setItem(LOCAL_META_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // ignore quota
  }
}

export function removeLocalFileMeta(fileId: string) {
  const next = getLocalFileMetas().filter((f) => f.id !== fileId);
  saveLocalFileMetas(next);
  notify();
}

function openCacheDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function putCachedBlob(fileId: string, blob: Blob): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, fileId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getCachedBlob(fileId: string): Promise<Blob | null> {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(fileId);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteCachedBlob(fileId: string): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(fileId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearAllCachedBlobs(): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  notify();
}

export async function getCacheStorageStats(): Promise<{ count: number; totalBytes: number }> {
  const db = await openCacheDb();
  if (!db) return { count: 0, totalBytes: 0 };
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const blobs = (req.result as Blob[]) || [];
        let totalBytes = 0;
        for (const b of blobs) {
          totalBytes += b?.size || 0;
        }
        resolve({ count: blobs.length, totalBytes });
      };
      req.onerror = () => resolve({ count: 0, totalBytes: 0 });
    } catch {
      resolve({ count: 0, totalBytes: 0 });
    }
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function triggerExternalDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export interface CaptureExportInput {
  blob: Blob;
  fileName: string;
  folder: AppFileFolder;
  source: SavedAppFile['source'];
  roomName?: string;
  note?: string;
}

type SyncCallback = (meta: SavedAppFile) => void;
let cloudSyncHook: SyncCallback | null = null;
export function registerInAppFileCloudHook(cb: SyncCallback | null) {
  cloudSyncHook = cb;
}

/**
 * Intercepts generated exports (PDF, CSV, Excel):
 * Always registers metadata + temporary preview blob in the In-App My Files Hub.
 * Only writes to the phone's external Downloads folder when "In-App Only" is turned OFF.
 */
export async function captureExportedFile(input: CaptureExportInput): Promise<SavedAppFile> {
  const id = `file_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const meta: SavedAppFile = {
    id,
    uid: 'local',
    name: input.fileName,
    folder: input.folder,
    mimeType: input.blob.type || 'application/octet-stream',
    sizeBytes: input.blob.size,
    source: input.source,
    roomName: input.roomName,
    note: input.note,
    createdAt: new Date().toISOString(),
  };

  await putCachedBlob(id, input.blob);
  const existing = getLocalFileMetas().filter((f) => f.id !== id);
  saveLocalFileMetas([meta, ...existing]);

  if (cloudSyncHook) {
    try {
      cloudSyncHook(meta);
    } catch {
      // non-blocking
    }
  }

  if (!getInAppOnlyMode()) {
    triggerExternalDownload(input.blob, input.fileName);
  }

  notify();
  return meta;
}
