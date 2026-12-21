/**
 * videoStorage.ts
 * Unlimited short video handler:
 * - Extracts video thumbnails via offscreen canvas
 * - Slices large videos of ANY size into lightweight Firestore subcollection chunks
 * - Reassembles chunked video data into native Blob URLs
 * - Caches reconstructed video blobs in memory & IndexedDB for instant zero-lag playback
 */

const DB_NAME = 'room_khata_video_cache_v1';
const STORE_NAME = 'videos';

// In-memory cache for ultra-fast instant playback
const memoryBlobUrlCache = new Map<string, string>();

/**
 * Open or create IndexedDB storage for video blobs
 */
function openVideoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB not supported'));
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Get cached video blob URL from memory or IndexedDB
 */
export async function getCachedVideoUrl(storyId: string): Promise<string | null> {
  // 1. Check in-memory Map
  if (memoryBlobUrlCache.has(storyId)) {
    return memoryBlobUrlCache.get(storyId)!;
  }

  // 2. Check IndexedDB
  try {
    const db = await openVideoDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(storyId);
      req.onsuccess = () => {
        if (req.result && req.result.blob) {
          const url = URL.createObjectURL(req.result.blob);
          memoryBlobUrlCache.set(storyId, url);
          resolve(url);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/**
 * Save video blob to memory and IndexedDB
 */
export async function cacheVideoBlob(storyId: string, blob: Blob): Promise<string> {
  const url = URL.createObjectURL(blob);
  memoryBlobUrlCache.set(storyId, url);

  try {
    const db = await openVideoDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put({ id: storyId, blob, cachedAt: Date.now() });
  } catch (err) {
    console.warn('Failed to cache video in IndexedDB:', err);
  }

  return url;
}

/**
 * Generates a lightweight JPEG thumbnail from a video file (frame at 0.5s)
 */
export async function generateVideoThumbnail(file: File): Promise<{
  thumbnailUrl: string;
  duration: number;
}> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const fileUrl = URL.createObjectURL(file);
    video.src = fileUrl;

    const cleanup = () => {
      URL.revokeObjectURL(fileUrl);
      video.remove();
    };

    video.onloadedmetadata = () => {
      const duration = video.duration || 0;
      // Seek slightly into the video to avoid black first frame
      const seekTime = Math.min(Math.max(duration * 0.1, 0.3), 1.5);
      video.currentTime = seekTime;
    };

    video.onseeked = () => {
      try {
        const canvas = document.createElement('canvas');
        const maxDim = 640;
        let width = video.videoWidth || 480;
        let height = video.videoHeight || 854;

        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else {
          if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, width, height);
          const thumbnailUrl = canvas.toDataURL('image/jpeg', 0.72);
          cleanup();
          resolve({ thumbnailUrl, duration: video.duration || 0 });
          return;
        }
      } catch (err) {
        console.warn('Thumbnail generation warning:', err);
      }
      cleanup();
      resolve({ thumbnailUrl: '', duration: video.duration || 0 });
    };

    video.onerror = () => {
      cleanup();
      resolve({ thumbnailUrl: '', duration: 0 });
    };

    // Safety timeout in case video seeking stalls
    setTimeout(() => {
      cleanup();
      resolve({ thumbnailUrl: '', duration: 0 });
    }, 4500);
  });
}

/**
 * Read a slice of a blob as pure base64 (without prefix)
 */
function readBlobSliceAsBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = (e) => reject(e);
    reader.readAsDataURL(blob);
  });
}

/**
 * Read a Blob/File as a full base64 data URL
 */
export function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (e) => reject(e);
    reader.readAsDataURL(blob);
  });
}

/**
 * Generates an ultra-crisp quick preview JPEG for large HD photos (> 280 KB)
 * while the full original lossless/HD file is stored via chunks.
 */
export function generateHdImagePreview(
  file: File
): Promise<{ previewUrl: string; width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      const width = img.naturalWidth || 0;
      const height = img.naturalHeight || 0;
      try {
        const maxDim = 960;
        let targetW = width || 720;
        let targetH = height || 720;

        if (targetW > targetH && targetW > maxDim) {
          targetH = Math.round((targetH * maxDim) / targetW);
          targetW = maxDim;
        } else if (targetH >= targetW && targetH > maxDim) {
          targetW = Math.round((targetW * maxDim) / targetH);
          targetH = maxDim;
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const previewUrl = canvas.toDataURL('image/jpeg', 0.84);
          URL.revokeObjectURL(objectUrl);
          resolve({ previewUrl, width, height });
          return;
        }
      } catch (err) {
        console.warn('HD preview generation warning:', err);
      }
      URL.revokeObjectURL(objectUrl);
      resolve({ previewUrl: '', width, height });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ previewUrl: '', width: 0, height: 0 });
    };

    img.src = objectUrl;
  });
}

/**
 * Slices ANY size Blob/File into chunks suited for Firestore storage
 * Each chunk is ~500 KB binary (~670 KB base64), well below Firestore's 1MB limit.
 */
export async function sliceVideoIntoChunks(
  file: Blob,
  chunkSizeBytes = 500 * 1024,
  onProgress?: (progressPercent: number) => void
): Promise<string[]> {
  const totalSize = file.size;
  const chunks: string[] = [];
  let offset = 0;

  while (offset < totalSize) {
    const nextOffset = Math.min(offset + chunkSizeBytes, totalSize);
    const slice = file.slice(offset, nextOffset);
    const base64Chunk = await readBlobSliceAsBase64(slice);
    chunks.push(base64Chunk);
    offset = nextOffset;

    if (onProgress) {
      onProgress(Math.min(Math.round((offset / totalSize) * 100), 100));
    }
  }

  return chunks;
}

/**
 * Assembles an array of base64 chunks into a native browser Blob
 */
export function assembleChunksToBlob(chunks: string[], mimeType: string): Blob {
  const byteArrays: BlobPart[] = [];

  for (let c = 0; c < chunks.length; c++) {
    const base64 = chunks[c];
    const binaryStr = atob(base64);
    const len = binaryStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    byteArrays.push(bytes.buffer as ArrayBuffer);
  }

  return new Blob(byteArrays, { type: mimeType || 'application/octet-stream' });
}

/**
 * Formats byte size into human readable string (e.g. 14.5 MB, 820 KB)
 */
export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

/**
 * Formats seconds into mm:ss (e.g. 0:15)
 */
export function formatDuration(seconds: number): string {
  if (!seconds || isNaN(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}
