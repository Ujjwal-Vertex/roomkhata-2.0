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
  getDoc,
  getDocs,
  writeBatch,
  arrayUnion,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { sanitizeForFirestore } from '../lib/cleanData';
import {
  AiMessageLink,
  AskSkyProposedAction,
  ChatPresence,
  MessageMediaType,
  MessageReaction,
  MessageReplyTo,
  PollOption,
  RoomMessage,
} from '../types';
import {
  sliceVideoIntoChunks,
  assembleChunksToBlob,
  getCachedVideoUrl,
  cacheVideoBlob,
  readBlobAsDataUrl,
  generateHdImagePreview,
} from '../lib/videoStorage';

export enum MessengerOperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: MessengerOperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
  };
}

function handleFirestoreError(
  error: unknown,
  operationType: MessengerOperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path,
  };
  console.error('Firestore Messenger Error:', JSON.stringify(errInfo));
  throw new Error(errInfo.error || 'Messenger operation failed');
}

export const ROOM_THREAD_ID = 'room';
export const ASK_SKY_THREAD_PREFIX = 'ai_sky_';

export function getAskSkyThreadId(uid: string): string {
  return `${ASK_SKY_THREAD_PREFIX}${uid}`;
}

export function isAskSkyThreadId(threadId?: string): boolean {
  return Boolean(threadId && threadId.startsWith(ASK_SKY_THREAD_PREFIX));
}

export function getDmThreadId(uidA: string, uidB: string): string {
  return `dm_${[uidA, uidB].sort().join('_')}`;
}

export function getMessageThreadId(msg: Pick<RoomMessage, 'threadId'>): string {
  return msg.threadId || ROOM_THREAD_ID;
}

async function uploadChunksForMessage(
  roomId: string,
  messageId: string,
  blob: Blob,
  chunks: string[],
  onProgress?: (stage: string, percent: number) => void
) {
  const total = chunks.length;
  let uploadedCount = 0;
  const CONCURRENCY = 4;

  for (let i = 0; i < total; i += CONCURRENCY) {
    const batchChunks = chunks.slice(i, i + CONCURRENCY);
    await Promise.all(
      batchChunks.map(async (chunkData, idx) => {
        const chunkIndex = i + idx;
        const chunkDocId = String(chunkIndex).padStart(5, '0');
        const chunkRef = doc(
          db,
          'rooms',
          roomId,
          'messages',
          messageId,
          'chunks',
          chunkDocId
        );
        await setDoc(chunkRef, {
          index: chunkIndex,
          data: chunkData,
        });
        uploadedCount++;
        if (onProgress) {
          const pct = 45 + Math.round((uploadedCount / total) * 50);
          onProgress(`Uploading media (${uploadedCount}/${total})...`, pct);
        }
      })
    );
  }

  try {
    await cacheVideoBlob(`msg_${messageId}`, blob);
  } catch (err) {
    console.warn('Failed to pre-cache message media blob:', err);
  }
}

export const messengerService = {
  subscribeMessages(
    roomId: string,
    callback: (messages: RoomMessage[]) => void,
    onError?: (err: Error) => void
  ) {
    const path = `rooms/${roomId}/messages`;
    const colRef = collection(db, 'rooms', roomId, 'messages');
    const q = query(colRef, orderBy('createdAt', 'desc'), limit(350));

    return onSnapshot(
      q,
      (snapshot) => {
        const list: RoomMessage[] = snapshot.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RoomMessage, 'id'>),
          }))
          .reverse();
        callback(list);
      },
      (err) => {
        console.error('Messenger listener error:', path, err);
        if (onError) onError(err);
      }
    );
  },

  subscribePresence(
    roomId: string,
    callback: (presenceMap: Record<string, ChatPresence>) => void
  ) {
    const colRef = collection(db, 'rooms', roomId, 'chat_presence');
    return onSnapshot(
      colRef,
      (snapshot) => {
        const map: Record<string, ChatPresence> = {};
        snapshot.docs.forEach((d) => {
          map[d.id] = d.data() as ChatPresence;
        });
        callback(map);
      },
      (err) => {
        console.warn('Presence listener warning:', err);
      }
    );
  },

  async updatePresence(
    roomId: string,
    data: {
      uid: string;
      name: string;
      photoURL?: string;
      typingThreadId?: string;
      typingAt?: string;
    }
  ): Promise<void> {
    if (!roomId || !data.uid) return;
    try {
      const ref = doc(db, 'rooms', roomId, 'chat_presence', data.uid);
      const payload = sanitizeForFirestore({
        uid: data.uid,
        name: data.name,
        photoURL: data.photoURL || '',
        lastActiveAt: new Date().toISOString(),
        typingThreadId: data.typingThreadId ?? '',
        typingAt: data.typingAt ?? '',
      });
      await setDoc(ref, payload, { merge: true });
    } catch (err) {
      console.warn('Presence update skipped:', err);
    }
  },

  async sendTextMessage(
    roomId: string,
    data: {
      threadId?: string;
      senderUid: string;
      senderName: string;
      senderPhotoURL?: string;
      text: string;
      mentions?: string[];
      replyTo?: MessageReplyTo;
      isAiResponse?: boolean;
      aiMode?: 'fast' | 'deep';
      aiLatencyMs?: number;
      aiAskedByName?: string;
      aiSenderName?: string;
      aiLinks?: AiMessageLink[];
      aiActions?: AskSkyProposedAction[];
    }
  ): Promise<string> {
    const path = `rooms/${roomId}/messages`;
    try {
      const createdAt = new Date().toISOString();
      const rawTrimmed = data.text.trim();
      const safeText =
        rawTrimmed.length > 7800 ? `${rawTrimmed.slice(0, 7796).trimEnd()}...` : rawTrimmed;
      const payload = sanitizeForFirestore({
        threadId: data.threadId || ROOM_THREAD_ID,
        senderUid: data.senderUid,
        senderName: data.senderName,
        senderPhotoURL: data.senderPhotoURL || '',
        mediaType: 'text' as MessageMediaType,
        text: safeText,
        mentions: data.mentions && data.mentions.length > 0 ? data.mentions : [],
        replyTo: data.replyTo,
        isAiResponse: data.isAiResponse ? true : undefined,
        aiMode: data.aiMode,
        aiLatencyMs: data.aiLatencyMs,
        aiAskedByName: data.aiAskedByName,
        aiSenderName: data.aiSenderName,
        aiLinks: data.aiLinks && data.aiLinks.length > 0 ? data.aiLinks : undefined,
        aiActions: data.aiActions && data.aiActions.length > 0 ? data.aiActions : undefined,
        reactions: [],
        seenBy: [data.senderUid],
        createdAt,
      });

      const docRef = await addDoc(collection(db, 'rooms', roomId, 'messages'), payload);
      return docRef.id;
    } catch (err) {
      handleFirestoreError(err, MessengerOperationType.CREATE, path);
    }
  },

  async sendPollMessage(
    roomId: string,
    data: {
      threadId?: string;
      senderUid: string;
      senderName: string;
      senderPhotoURL?: string;
      question: string;
      options: string[];
      allowMultiple?: boolean;
    }
  ): Promise<string> {
    const path = `rooms/${roomId}/messages`;
    try {
      const createdAt = new Date().toISOString();
      const pollOptions: PollOption[] = data.options
        .map((opt, idx) => ({
          id: `opt_${idx}_${Date.now().toString(36)}`,
          label: opt.trim(),
          voterUids: [],
        }))
        .filter((o) => o.label.length > 0);

      const payload = sanitizeForFirestore({
        threadId: data.threadId || ROOM_THREAD_ID,
        senderUid: data.senderUid,
        senderName: data.senderName,
        senderPhotoURL: data.senderPhotoURL || '',
        mediaType: 'poll' as MessageMediaType,
        text: data.question.trim(),
        pollQuestion: data.question.trim(),
        pollOptions,
        pollAllowMultiple: Boolean(data.allowMultiple),
        reactions: [],
        seenBy: [data.senderUid],
        createdAt,
      });

      const docRef = await addDoc(collection(db, 'rooms', roomId, 'messages'), payload);
      return docRef.id;
    } catch (err) {
      handleFirestoreError(err, MessengerOperationType.CREATE, path);
    }
  },

  async votePollOption(
    roomId: string,
    messageId: string,
    optionId: string,
    voterUid: string
  ): Promise<void> {
    const path = `rooms/${roomId}/messages/${messageId}`;
    try {
      const docRef = doc(db, 'rooms', roomId, 'messages', messageId);
      const snap = await getDoc(docRef);
      if (!snap.exists()) return;

      const msg = snap.data() as RoomMessage;
      const options = msg.pollOptions || [];
      const allowMultiple = Boolean(msg.pollAllowMultiple);

      const nextOptions = options.map((opt) => {
        const hasVoted = opt.voterUids.includes(voterUid);
        if (opt.id === optionId) {
          return {
            ...opt,
            voterUids: hasVoted
              ? opt.voterUids.filter((u) => u !== voterUid)
              : [...opt.voterUids, voterUid],
          };
        }
        return allowMultiple
          ? opt
          : {
              ...opt,
              voterUids: opt.voterUids.filter((u) => u !== voterUid),
            };
      });

      await updateDoc(docRef, { pollOptions: nextOptions });
    } catch (err) {
      handleFirestoreError(err, MessengerOperationType.UPDATE, path);
    }
  },

  async editTextMessage(
    roomId: string,
    messageId: string,
    newText: string,
    mentions?: string[]
  ): Promise<void> {
    const path = `rooms/${roomId}/messages/${messageId}`;
    try {
      const docRef = doc(db, 'rooms', roomId, 'messages', messageId);
      await updateDoc(
        docRef,
        sanitizeForFirestore({
          text: newText.trim(),
          mentions: mentions ?? [],
          isEdited: true,
          editedAt: new Date().toISOString(),
        })
      );
    } catch (err) {
      handleFirestoreError(err, MessengerOperationType.UPDATE, path);
    }
  },

  async togglePinMessage(
    roomId: string,
    messageId: string,
    isPinned: boolean,
    pinnedByName?: string
  ): Promise<void> {
    const path = `rooms/${roomId}/messages/${messageId}`;
    try {
      const docRef = doc(db, 'rooms', roomId, 'messages', messageId);
      await updateDoc(
        docRef,
        sanitizeForFirestore({
          isPinned,
          pinnedByName: isPinned ? pinnedByName || 'Roommate' : '',
        })
      );
    } catch (err) {
      handleFirestoreError(err, MessengerOperationType.UPDATE, path);
    }
  },

  async sendImageMessage(
    roomId: string,
    data: {
      threadId?: string;
      senderUid: string;
      senderName: string;
      senderPhotoURL?: string;
      file: File;
      caption?: string;
      mentions?: string[];
      replyTo?: MessageReplyTo;
    },
    onProgress?: (stage: string, percent: number) => void
  ): Promise<string> {
    const path = `rooms/${roomId}/messages`;
    try {
      const { file } = data;
      if (onProgress) onProgress('Preparing HD photo...', 15);

      const { previewUrl, width, height } = await generateHdImagePreview(file);
      const needsChunks = file.size > 280 * 1024;

      let mediaUrl = '';
      let chunks: string[] = [];

      if (!needsChunks) {
        mediaUrl = await readBlobAsDataUrl(file);
        if (onProgress) onProgress('Sending HD photo...', 75);
      } else {
        chunks = await sliceVideoIntoChunks(file, 500 * 1024, (pct) => {
          if (onProgress) {
            onProgress('Packaging lossless HD image...', 15 + Math.round(pct * 0.3));
          }
        });
      }

      const payload = sanitizeForFirestore({
        threadId: data.threadId || ROOM_THREAD_ID,
        senderUid: data.senderUid,
        senderName: data.senderName,
        senderPhotoURL: data.senderPhotoURL || '',
        mediaType: 'image' as MessageMediaType,
        text: data.caption?.trim() || '',
        mentions: data.mentions && data.mentions.length > 0 ? data.mentions : [],
        mediaUrl: needsChunks ? '' : mediaUrl,
        thumbnailUrl: previewUrl || '',
        hasChunks: needsChunks,
        chunkCount: needsChunks ? chunks.length : 0,
        isHd: true,
        imageWidth: width || undefined,
        imageHeight: height || undefined,
        fileName: file.name,
        fileMimeType: file.type || 'image/jpeg',
        fileSize: file.size,
        replyTo: data.replyTo,
        reactions: [],
        seenBy: [data.senderUid],
        createdAt: new Date().toISOString(),
      });

      const docRef = await addDoc(collection(db, 'rooms', roomId, 'messages'), payload);
      const messageId = docRef.id;

      if (needsChunks && chunks.length > 0) {
        await uploadChunksForMessage(roomId, messageId, file, chunks, onProgress);
      } else {
        try {
          await cacheVideoBlob(`msg_${messageId}`, file);
        } catch {
          // ignore pre-cache failure
        }
      }

      if (onProgress) onProgress('Sent!', 100);
      return messageId;
    } catch (err) {
      handleFirestoreError(err, MessengerOperationType.CREATE, path);
    }
  },

  async sendVoiceMessage(
    roomId: string,
    data: {
      threadId?: string;
      senderUid: string;
      senderName: string;
      senderPhotoURL?: string;
      audioBlob: Blob;
      durationSec: number;
      waveform?: number[];
      text?: string;
      replyTo?: MessageReplyTo;
      isAiResponse?: boolean;
      aiMode?: 'fast' | 'deep';
      aiLatencyMs?: number;
      aiAskedByName?: string;
      aiSenderName?: string;
      aiLinks?: AiMessageLink[];
      aiActions?: AskSkyProposedAction[];
    },
    onProgress?: (stage: string, percent: number) => void
  ): Promise<string> {
    const path = `rooms/${roomId}/messages`;
    try {
      const { audioBlob } = data;
      if (onProgress) onProgress('Preparing voice note...', 20);

      const needsChunks = audioBlob.size > 280 * 1024;
      let mediaUrl = '';
      let chunks: string[] = [];

      if (!needsChunks) {
        mediaUrl = await readBlobAsDataUrl(audioBlob);
        if (onProgress) onProgress('Sending voice note...', 70);
      } else {
        chunks = await sliceVideoIntoChunks(audioBlob, 500 * 1024, (pct) => {
          if (onProgress) {
            onProgress('Packaging voice note...', 20 + Math.round(pct * 0.25));
          }
        });
      }

      const payload = sanitizeForFirestore({
        threadId: data.threadId || ROOM_THREAD_ID,
        senderUid: data.senderUid,
        senderName: data.senderName,
        senderPhotoURL: data.senderPhotoURL || '',
        mediaType: 'voice' as MessageMediaType,
        text: data.text?.trim() || undefined,
        mediaUrl: needsChunks ? '' : mediaUrl,
        hasChunks: needsChunks,
        chunkCount: needsChunks ? chunks.length : 0,
        fileMimeType: audioBlob.type || 'audio/webm',
        fileSize: audioBlob.size,
        durationSec: Math.max(1, Math.round(data.durationSec)),
        waveform: data.waveform && data.waveform.length > 0 ? data.waveform : undefined,
        replyTo: data.replyTo,
        isAiResponse: data.isAiResponse ? true : undefined,
        aiMode: data.aiMode,
        aiLatencyMs: data.aiLatencyMs,
        aiAskedByName: data.aiAskedByName,
        aiSenderName: data.aiSenderName,
        aiLinks: data.aiLinks && data.aiLinks.length > 0 ? data.aiLinks : undefined,
        aiActions: data.aiActions && data.aiActions.length > 0 ? data.aiActions : undefined,
        reactions: [],
        seenBy: [data.senderUid],
        createdAt: new Date().toISOString(),
      });

      const docRef = await addDoc(collection(db, 'rooms', roomId, 'messages'), payload);
      const messageId = docRef.id;

      if (needsChunks && chunks.length > 0) {
        await uploadChunksForMessage(roomId, messageId, audioBlob, chunks, onProgress);
      } else {
        try {
          await cacheVideoBlob(`msg_${messageId}`, audioBlob);
        } catch {
          // ignore cache error
        }
      }

      if (onProgress) onProgress('Voice sent!', 100);
      return messageId;
    } catch (err) {
      handleFirestoreError(err, MessengerOperationType.CREATE, path);
    }
  },

  async sendFileMessage(
    roomId: string,
    data: {
      threadId?: string;
      senderUid: string;
      senderName: string;
      senderPhotoURL?: string;
      file: File;
      caption?: string;
      mentions?: string[];
      replyTo?: MessageReplyTo;
    },
    onProgress?: (stage: string, percent: number) => void
  ): Promise<string> {
    const path = `rooms/${roomId}/messages`;
    try {
      const { file } = data;
      if (onProgress) onProgress('Preparing file...', 15);

      const needsChunks = file.size > 280 * 1024;
      let mediaUrl = '';
      let chunks: string[] = [];

      if (!needsChunks) {
        mediaUrl = await readBlobAsDataUrl(file);
        if (onProgress) onProgress('Sending file...', 70);
      } else {
        chunks = await sliceVideoIntoChunks(file, 500 * 1024, (pct) => {
          if (onProgress) {
            onProgress('Preparing file chunks...', 15 + Math.round(pct * 0.3));
          }
        });
      }

      const payload = sanitizeForFirestore({
        threadId: data.threadId || ROOM_THREAD_ID,
        senderUid: data.senderUid,
        senderName: data.senderName,
        senderPhotoURL: data.senderPhotoURL || '',
        mediaType: 'file' as MessageMediaType,
        text: data.caption?.trim() || '',
        mentions: data.mentions && data.mentions.length > 0 ? data.mentions : [],
        mediaUrl: needsChunks ? '' : mediaUrl,
        hasChunks: needsChunks,
        chunkCount: needsChunks ? chunks.length : 0,
        fileName: file.name,
        fileMimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        replyTo: data.replyTo,
        reactions: [],
        seenBy: [data.senderUid],
        createdAt: new Date().toISOString(),
      });

      const docRef = await addDoc(collection(db, 'rooms', roomId, 'messages'), payload);
      const messageId = docRef.id;

      if (needsChunks && chunks.length > 0) {
        await uploadChunksForMessage(roomId, messageId, file, chunks, onProgress);
      } else {
        try {
          await cacheVideoBlob(`msg_${messageId}`, file);
        } catch {
          // ignore
        }
      }

      if (onProgress) onProgress('File shared!', 100);
      return messageId;
    } catch (err) {
      handleFirestoreError(err, MessengerOperationType.CREATE, path);
    }
  },

  async loadMessageMediaUrl(
    roomId: string,
    msg: RoomMessage,
    onProgress?: (percent: number) => void
  ): Promise<string> {
    if (!msg.hasChunks) {
      if (onProgress) onProgress(100);
      return msg.mediaUrl || msg.thumbnailUrl || '';
    }

    const cacheKey = `msg_${msg.id}`;
    const cachedUrl = await getCachedVideoUrl(cacheKey);
    if (cachedUrl) {
      if (onProgress) onProgress(100);
      return cachedUrl;
    }

    const chunksCol = collection(db, 'rooms', roomId, 'messages', msg.id, 'chunks');
    const q = query(chunksCol, orderBy('index', 'asc'));
    const snap = await getDocs(q);

    if (snap.empty) {
      return msg.mediaUrl || msg.thumbnailUrl || '';
    }

    const chunks: string[] = [];
    const total = snap.docs.length;
    snap.docs.forEach((docSnap, idx) => {
      const data = docSnap.data();
      chunks.push(data.data);
      if (onProgress) {
        onProgress(Math.round(((idx + 1) / total) * 100));
      }
    });

    const blob = assembleChunksToBlob(
      chunks,
      msg.fileMimeType || 'application/octet-stream'
    );
    return await cacheVideoBlob(cacheKey, blob);
  },

  async toggleReaction(
    roomId: string,
    messageId: string,
    reaction: MessageReaction
  ): Promise<void> {
    const path = `rooms/${roomId}/messages/${messageId}`;
    try {
      const docRef = doc(db, 'rooms', roomId, 'messages', messageId);
      const snap = await getDoc(docRef);
      if (!snap.exists()) return;

      const msg = snap.data() as RoomMessage;
      const existing = msg.reactions || [];
      const alreadySame = existing.some(
        (r) => r.uid === reaction.uid && r.emoji === reaction.emoji
      );

      const filtered = existing.filter((r) => r.uid !== reaction.uid);
      const nextReactions = alreadySame
        ? filtered
        : [...filtered, sanitizeForFirestore(reaction)];

      await updateDoc(docRef, { reactions: nextReactions });
    } catch (err) {
      handleFirestoreError(err, MessengerOperationType.UPDATE, path);
    }
  },

  async updateAiActionStatus(
    roomId: string,
    messageId: string,
    actionId: string,
    status: 'applied' | 'dismissed'
  ): Promise<void> {
    const path = `rooms/${roomId}/messages/${messageId}`;
    try {
      const docRef = doc(db, 'rooms', roomId, 'messages', messageId);
      const snap = await getDoc(docRef);
      if (!snap.exists()) return;
      const msg = snap.data() as RoomMessage;
      const current = msg.aiActionStatuses || {};
      await updateDoc(docRef, {
        aiActionStatuses: {
          ...current,
          [actionId]: status,
        },
      });
    } catch (err) {
      handleFirestoreError(err, MessengerOperationType.UPDATE, path);
    }
  },

  async markMessagesSeen(
    roomId: string,
    messages: RoomMessage[],
    userUid: string,
    threadId?: string
  ): Promise<void> {
    if (!userUid) return;
    const unseen = messages.filter((m) => {
      if (threadId && getMessageThreadId(m) !== threadId) return false;
      return m.senderUid !== userUid && !(m.seenBy || []).includes(userUid);
    });
    if (unseen.length === 0) return;

    try {
      const batch = writeBatch(db);
      unseen.slice(-25).forEach((m) => {
        const ref = doc(db, 'rooms', roomId, 'messages', m.id);
        batch.update(ref, { seenBy: arrayUnion(userUid) });
      });
      await batch.commit();
    } catch (err) {
      console.warn('Could not mark messages as seen:', err);
    }
  },

  async deleteMessage(roomId: string, messageId: string): Promise<void> {
    const path = `rooms/${roomId}/messages/${messageId}`;
    try {
      try {
        const chunksCol = collection(
          db,
          'rooms',
          roomId,
          'messages',
          messageId,
          'chunks'
        );
        const snap = await getDocs(chunksCol);
        if (!snap.empty) {
          const batch = writeBatch(db);
          snap.docs.forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      } catch (chunkErr) {
        console.warn('Chunk cleanup warning on delete:', chunkErr);
      }

      await deleteDoc(doc(db, 'rooms', roomId, 'messages', messageId));
    } catch (err) {
      handleFirestoreError(err, MessengerOperationType.DELETE, path);
    }
  },

  async clearThreadMessages(roomId: string, threadId: string): Promise<number> {
    const path = `rooms/${roomId}/messages`;
    try {
      const snap = await getDocs(collection(db, 'rooms', roomId, 'messages'));
      const targets = snap.docs.filter((d) => {
        const data = d.data() as { threadId?: string };
        return (data.threadId || ROOM_THREAD_ID) === threadId;
      });
      if (targets.length === 0) return 0;

      for (let i = 0; i < targets.length; i += 400) {
        const batch = writeBatch(db);
        targets.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
      return targets.length;
    } catch (err) {
      handleFirestoreError(err, MessengerOperationType.DELETE, path);
    }
  },
};
