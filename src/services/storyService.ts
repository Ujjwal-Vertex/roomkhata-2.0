import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  arrayUnion,
  arrayRemove,
  getDoc,
  getDocs,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { RoomStory, StoryReaction, StoryComment, StoryViewerInfo } from '../types';
import { sanitizeForFirestore } from '../lib/cleanData';
import {
  sliceVideoIntoChunks,
  assembleChunksToBlob,
  getCachedVideoUrl,
  cacheVideoBlob,
} from '../lib/videoStorage';

export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Returns true only if the story is strictly less than 24 hours old
 * and has not passed its expiresAt timestamp.
 */
export function isStoryActive(
  story: Pick<RoomStory, 'createdAt' | 'expiresAt'>,
  nowMs: number = Date.now()
): boolean {
  if (!story) return false;

  if (story.createdAt) {
    const createdMs = new Date(story.createdAt).getTime();
    if (!Number.isFinite(createdMs)) return false;
    const age = nowMs - createdMs;
    if (age >= STORY_TTL_MS || age < -60_000) return false;
  }

  if (story.expiresAt) {
    const expiresMs = new Date(story.expiresAt).getTime();
    if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) return false;
  }

  return Boolean(story.createdAt || story.expiresAt);
}

/**
 * Automatically filters out any room stories older than 24 hours.
 */
export function filterActiveStories(
  stories: RoomStory[],
  nowMs: number = Date.now()
): RoomStory[] {
  return stories.filter((story) => isStoryActive(story, nowMs));
}

export const storyService = {
  subscribeStories(
    roomId: string,
    callback: (stories: RoomStory[]) => void,
    onError?: (err: Error) => void
  ) {
    const colRef = collection(db, 'rooms', roomId, 'stories');
    const q = query(colRef, orderBy('createdAt', 'desc'), limit(100));

    return onSnapshot(
      q,
      (snapshot) => {
        const rawList: RoomStory[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RoomStory, 'id'>),
        }));
        callback(filterActiveStories(rawList));
      },
      (err) => {
        console.error('Stories listener error:', err);
        if (onError) onError(err);
      }
    );
  },

  async createStory(
    roomId: string,
    data: {
      authorUid: string;
      authorName: string;
      authorPhotoURL?: string;
      mediaType: 'image' | 'video' | 'text';
      mediaUrl?: string;
      thumbnailUrl?: string;
      videoFile?: File | null;
      textBackground?: string;
      textContent?: string;
      caption?: string;
    },
    onProgress?: (stage: string, percent: number) => void
  ): Promise<string> {
    const now = Date.now();
    const createdAt = new Date(now).toISOString();
    // Exactly 24 hours expiry
    const expiresAt = new Date(now + 24 * 60 * 60 * 1000).toISOString();

    const isVideoWithFile = data.mediaType === 'video' && data.videoFile;
    const isLargeVideo = isVideoWithFile && (data.videoFile!.size > 350 * 1024 || !data.mediaUrl);

    let chunks: string[] = [];
    if (isLargeVideo && data.videoFile) {
      if (onProgress) onProgress('Preparing video chunks...', 15);
      chunks = await sliceVideoIntoChunks(data.videoFile, 500 * 1024, (sliceProgress) => {
        if (onProgress) onProgress('Slicing video...', Math.min(15 + Math.round(sliceProgress * 0.25), 40));
      });
    }

    const clean = sanitizeForFirestore({
      authorUid: data.authorUid,
      authorName: data.authorName,
      authorPhotoURL: data.authorPhotoURL || '',
      mediaType: data.mediaType,
      mediaUrl: isLargeVideo ? '' : (data.mediaUrl || ''),
      thumbnailUrl: data.thumbnailUrl || '',
      hasChunks: isLargeVideo,
      chunkCount: isLargeVideo ? chunks.length : 0,
      fileMimeType: isVideoWithFile ? (data.videoFile?.type || 'video/mp4') : '',
      fileSize: isVideoWithFile ? (data.videoFile?.size || 0) : 0,
      textBackground: data.textBackground || '',
      textContent: data.textContent || '',
      caption: data.caption ? data.caption.trim() : '',
      createdAt,
      expiresAt,
      likes: [],
      reactions: [],
      viewedBy: [data.authorUid], // author has viewed their own story
      viewerDetails: [
        {
          uid: data.authorUid,
          viewedAt: createdAt,
        },
      ],
      comments: [],
    });

    if (onProgress) onProgress('Creating story post...', 45);
    const colRef = collection(db, 'rooms', roomId, 'stories');
    const docRef = await addDoc(colRef, clean);
    const storyId = docRef.id;

    // Upload chunks if large video
    if (isLargeVideo && chunks.length > 0 && data.videoFile) {
      const total = chunks.length;
      let uploadedCount = 0;
      const CONCURRENCY = 4;

      for (let i = 0; i < total; i += CONCURRENCY) {
        const batchChunks = chunks.slice(i, i + CONCURRENCY);
        await Promise.all(
          batchChunks.map(async (chunkData, idx) => {
            const chunkIndex = i + idx;
            const chunkDocId = String(chunkIndex).padStart(5, '0');
            const chunkRef = doc(db, 'rooms', roomId, 'stories', storyId, 'chunks', chunkDocId);
            await setDoc(chunkRef, {
              index: chunkIndex,
              data: chunkData,
            });
            uploadedCount++;
            if (onProgress) {
              const pct = 45 + Math.round((uploadedCount / total) * 50);
              onProgress(`Uploading video data (${uploadedCount}/${total})...`, pct);
            }
          })
        );
      }

      // Pre-cache video blob on author's device so viewing is instantaneous
      try {
        await cacheVideoBlob(storyId, data.videoFile);
      } catch (err) {
        console.warn('Failed to pre-cache video blob:', err);
      }
    }

    if (onProgress) onProgress('Story published! ✨', 100);
    return storyId;
  },

  /**
   * Loads story video Blob URL for playback (cached in IndexedDB/memory)
   */
  async loadStoryVideo(
    roomId: string,
    story: RoomStory,
    onProgress?: (percent: number) => void
  ): Promise<string> {
    if (!story.hasChunks) {
      if (onProgress) onProgress(100);
      return story.mediaUrl || '';
    }

    // 1. Check local cache (memory & IndexedDB)
    const cachedUrl = await getCachedVideoUrl(story.id);
    if (cachedUrl) {
      if (onProgress) onProgress(100);
      return cachedUrl;
    }

    // 2. Fetch chunks from Firestore subcollection
    const chunksCol = collection(db, 'rooms', roomId, 'stories', story.id, 'chunks');
    const q = query(chunksCol, orderBy('index', 'asc'));
    const snap = await getDocs(q);

    if (snap.empty) {
      return story.mediaUrl || story.thumbnailUrl || '';
    }

    const chunks: string[] = [];
    const total = snap.docs.length;
    snap.docs.forEach((docSnap, i) => {
      const chunkData = docSnap.data();
      chunks.push(chunkData.data);
      if (onProgress) {
        onProgress(Math.round(((i + 1) / total) * 100));
      }
    });

    // 3. Assemble chunks to Blob
    const blob = assembleChunksToBlob(chunks, story.fileMimeType || 'video/mp4');

    // 4. Cache and return Object URL
    return await cacheVideoBlob(story.id, blob);
  },

  async toggleLike(roomId: string, storyId: string, userUid: string): Promise<boolean> {
    const docRef = doc(db, 'rooms', roomId, 'stories', storyId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return false;

    const data = snap.data() as RoomStory;
    const currentLikes = data.likes || [];
    const isLiked = currentLikes.includes(userUid);

    if (isLiked) {
      await updateDoc(docRef, {
        likes: arrayRemove(userUid),
      });
      return false;
    } else {
      await updateDoc(docRef, {
        likes: arrayUnion(userUid),
      });
      return true;
    }
  },

  async addReaction(
    roomId: string,
    storyId: string,
    reaction: StoryReaction
  ): Promise<void> {
    const docRef = doc(db, 'rooms', roomId, 'stories', storyId);
    const cleanReaction = sanitizeForFirestore(reaction);
    await updateDoc(docRef, {
      reactions: arrayUnion(cleanReaction),
    });
  },

  async markViewed(roomId: string, storyId: string, userUid: string): Promise<void> {
    try {
      const docRef = doc(db, 'rooms', roomId, 'stories', storyId);
      const snap = await getDoc(docRef);
      if (!snap.exists()) return;
      const data = snap.data() as RoomStory;

      const currentViewedBy = data.viewedBy || [];
      if (currentViewedBy.includes(userUid)) {
        return; // Already viewed
      }

      const viewerInfo: StoryViewerInfo = {
        uid: userUid,
        viewedAt: new Date().toISOString(),
      };

      await updateDoc(docRef, {
        viewedBy: arrayUnion(userUid),
        viewerDetails: arrayUnion(sanitizeForFirestore(viewerInfo)),
      });
    } catch (err) {
      console.warn('Failed to mark story as viewed:', err);
    }
  },

  async addComment(
    roomId: string,
    storyId: string,
    commentData: {
      authorUid: string;
      authorName: string;
      authorPhotoURL?: string;
      text: string;
    }
  ): Promise<StoryComment> {
    const docRef = doc(db, 'rooms', roomId, 'stories', storyId);
    const newComment: StoryComment = {
      id: 'c_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8),
      authorUid: commentData.authorUid,
      authorName: commentData.authorName,
      authorPhotoURL: commentData.authorPhotoURL || '',
      text: commentData.text.trim(),
      createdAt: new Date().toISOString(),
    };

    const clean = sanitizeForFirestore(newComment);
    await updateDoc(docRef, {
      comments: arrayUnion(clean),
    });
    return newComment;
  },

  async deleteComment(
    roomId: string,
    storyId: string,
    commentId: string
  ): Promise<void> {
    const docRef = doc(db, 'rooms', roomId, 'stories', storyId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;

    const data = snap.data() as RoomStory;
    const currentComments = data.comments || [];
    const updatedComments = currentComments.filter((c) => c.id !== commentId);

    await updateDoc(docRef, {
      comments: updatedComments,
    });
  },

  async deleteStory(roomId: string, storyId: string): Promise<void> {
    try {
      // Clean up any chunk documents
      const chunksCol = collection(db, 'rooms', roomId, 'stories', storyId, 'chunks');
      const snap = await getDocs(chunksCol);
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (err) {
      console.warn('Failed to clean up chunks on delete:', err);
    }

    const docRef = doc(db, 'rooms', roomId, 'stories', storyId);
    await deleteDoc(docRef);
  },
};
