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
  auth,
  buildFirestoreErrorInfo,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { sanitizeForFirestore } from '../lib/cleanData';
import { AiMemoryCategory, AiMemoryItem } from '../types';
import { fetchWithApiFallback } from './apiBase';

export const skyMemoryService = {
  subscribeMemories(
    uid: string,
    onData: (items: AiMemoryItem[]) => void
  ): () => void {
    if (!uid) {
      onData([]);
      return () => {};
    }
    const path = `users/${uid}/ai_memories`;
    let isDisposed = false;
    let fallbackUnsub: (() => void) | null = null;
    const colRef = collection(db, 'users', uid, 'ai_memories');
    const q = query(colRef, orderBy('updatedAt', 'desc'), limit(40));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: AiMemoryItem[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AiMemoryItem, 'id'>),
        }));
        onData(items);
      },
      (err) => {
        if (isDisposed) return;
        const code = (err as { code?: string })?.code;
        if (code === 'failed-precondition') {
          fallbackUnsub = onSnapshot(
            query(colRef, limit(40)),
            (snap2) => {
              const items: AiMemoryItem[] = snap2.docs
                .map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<AiMemoryItem, 'id'>),
                }))
                .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
              onData(items);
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

  async addMemory(
    uid: string,
    input: {
      category: AiMemoryCategory;
      fact: string;
      importance?: 'high' | 'normal';
      source?: string;
    }
  ): Promise<string> {
    const cleanFact = input.fact.trim().slice(0, 400);
    if (!uid || !cleanFact) {
      throw new Error('Memory text cannot be empty.');
    }
    const now = new Date().toISOString();
    const path = `users/${uid}/ai_memories`;
    try {
      const ref = await addDoc(
        collection(db, 'users', uid, 'ai_memories'),
        sanitizeForFirestore({
          uid,
          category: input.category,
          fact: cleanFact,
          importance: input.importance === 'high' ? 'high' : 'normal',
          source: (input.source || 'manual').slice(0, 40),
          createdAt: now,
          updatedAt: now,
        })
      );
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  },

  async updateMemory(
    uid: string,
    memoryId: string,
    updates: { fact?: string; category?: AiMemoryCategory; importance?: 'high' | 'normal' }
  ): Promise<void> {
    const path = `users/${uid}/ai_memories/${memoryId}`;
    try {
      await updateDoc(
        doc(db, 'users', uid, 'ai_memories', memoryId),
        sanitizeForFirestore({
          ...(updates.fact !== undefined ? { fact: updates.fact.trim().slice(0, 400) } : {}),
          ...(updates.category !== undefined ? { category: updates.category } : {}),
          ...(updates.importance !== undefined ? { importance: updates.importance } : {}),
          updatedAt: new Date().toISOString(),
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  },

  async deleteMemory(uid: string, memoryId: string): Promise<void> {
    const path = `users/${uid}/ai_memories/${memoryId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'ai_memories', memoryId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  },

  buildMemorySummary(memories: AiMemoryItem[]): string {
    if (!memories || memories.length === 0) return '';
    const prioritized = [...memories].sort((a, b) => {
      if (a.importance !== b.importance) return a.importance === 'high' ? -1 : 1;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
    return prioritized
      .slice(0, 18)
      .map((m) => `- [${m.category}] ${m.fact}`)
      .join('\n');
  },

  async extractAndSaveMemories(params: {
    uid: string;
    transcript: string;
    mode: 'room' | 'friend';
    existingMemories: AiMemoryItem[];
  }): Promise<number> {
    if (!params.uid || params.transcript.trim().length < 20) return 0;
    const idToken = await auth.currentUser?.getIdToken().catch(() => '');
    if (!idToken) return 0;

    const existingFacts = params.existingMemories.map((m) => m.fact);
    const { response } = await fetchWithApiFallback({
      apiPaths: ['/api/sky-memory/extract', '/api/gemini/sky-memory/extract'],
      idToken,
      body: JSON.stringify({
        transcript: params.transcript.slice(0, 6000),
        mode: params.mode,
        existingFacts,
      }),
    });

    if (!response || !response.ok) return 0;
    const json = (await response.json()) as {
      memories?: Array<{
        category: AiMemoryCategory;
        fact: string;
        importance: 'high' | 'normal';
      }>;
    };

    const incoming = Array.isArray(json.memories) ? json.memories : [];
    const normalizedExisting = existingFacts.map((f) => f.toLowerCase().trim());

    let savedCount = 0;
    for (const item of incoming) {
      const clean = (item.fact || '').trim();
      if (clean.length < 8) continue;
      const lower = clean.toLowerCase();
      const alreadyDuplicate = normalizedExisting.some(
        (ex) => ex === lower || ex.includes(lower) || lower.includes(ex)
      );
      if (alreadyDuplicate) continue;

      await this.addMemory(params.uid, {
        category: item.category || 'personal',
        fact: clean,
        importance: item.importance || 'normal',
        source: params.mode === 'friend' ? 'voice_friend' : 'voice_room',
      });
      normalizedExisting.push(lower);
      savedCount++;
    }
    return savedCount;
  },
};
