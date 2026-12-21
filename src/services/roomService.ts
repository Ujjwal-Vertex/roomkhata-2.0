import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  runTransaction,
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { Room, RoomMember } from '../types';
import { DEFAULT_SALARY_SETTINGS } from '../lib/salary';

/**
 * Generates random 5-digit room code, e.g. RK-48291
 */
export function generateRoomId(): string {
  const digits = Math.floor(10000 + Math.random() * 90000);
  return `RK-${digits}`;
}

export const roomService = {
  /**
   * Creates a new room and sets current user as Admin / Owner
   */
  async createRoom(
    roomName: string,
    user: { uid: string; name: string; email: string },
    options?: {
      maxMembers?: number;
      enableJobRegular?: boolean;
      enableMess?: boolean;
    }
  ): Promise<string> {
    const trimmedName = roomName.trim();
    if (!trimmedName) throw new Error('Please enter a room name');

    // Generate unique Room ID
    let roomId = generateRoomId();
    let attempts = 0;
    while (attempts < 5) {
      const existing = await getDoc(doc(db, 'rooms', roomId));
      if (!existing.exists()) break;
      roomId = generateRoomId();
      attempts++;
    }

    const now = new Date().toISOString();
    const maxMembers = Math.min(8, Math.max(4, options?.maxMembers || 4));
    const enableJobRegular = options?.enableJobRegular !== undefined ? options.enableJobRegular : true;
    const enableMess = options?.enableMess !== undefined ? options.enableMess : true;

    // 1. Create Room Document
    const roomRef = doc(db, 'rooms', roomId);
    await setDoc(roomRef, {
      roomId,
      name: trimmedName,
      ownerUid: user.uid,
      createdAt: now,
      memberCount: 1,
      maxMembers,
      enableJobRegular,
      enableMess,
      status: 'active',
    });

    // 2. Add creator as Admin member
    const memberRef = doc(db, 'rooms', roomId, 'members', user.uid);
    await setDoc(memberRef, {
      uid: user.uid,
      name: user.name || user.email.split('@')[0],
      email: user.email,
      role: 'admin',
      joinedAt: now,
    });

    // 3. Create default salary settings
    const settingsRef = doc(db, 'rooms', roomId, 'settings', 'general');
    await setDoc(settingsRef, DEFAULT_SALARY_SETTINGS);

    // 4. Update user's current room pointer
    const userRef = doc(db, 'users', user.uid);
    await setDoc(
      userRef,
      {
        uid: user.uid,
        name: user.name || user.email.split('@')[0],
        email: user.email,
        currentRoomId: roomId,
      },
      { merge: true }
    );

    return roomId;
  },

  /**
   * Joins an existing room with validation (< maxMembers)
   */
  async joinRoom(
    roomIdInput: string,
    user: { uid: string; name: string; email: string }
  ): Promise<string> {
    const roomId = roomIdInput.trim().toUpperCase();
    if (!roomId) throw new Error('Please enter a Room ID');

    const roomRef = doc(db, 'rooms', roomId);
    const memberRef = doc(db, 'rooms', roomId, 'members', user.uid);

    await runTransaction(db, async (transaction) => {
      const roomSnap = await transaction.get(roomRef);
      if (!roomSnap.exists()) {
        throw new Error(`Room "${roomId}" not found. Please verify the Room ID with your room admin.`);
      }

      const roomData = roomSnap.data() as Room;

      if (roomData.status === 'closed') {
        throw new Error('This room is closed by the Admin. You cannot join a closed room.');
      }

      // Check if already a member
      const memberSnap = await transaction.get(memberRef);
      if (memberSnap.exists()) {
        return; // already member, simply proceed
      }

      // Check member count limit
      const maxAllowed = roomData.maxMembers || 4;
      const currentCount = roomData.memberCount || 0;
      if (currentCount >= maxAllowed) {
        throw new Error(`Room is full. Maximum ${maxAllowed} members allowed.`);
      }

      const now = new Date().toISOString();

      // Add as member
      transaction.set(memberRef, {
        uid: user.uid,
        name: user.name || user.email.split('@')[0],
        email: user.email,
        role: 'member',
        joinedAt: now,
      });

      // Increment count
      transaction.update(roomRef, {
        memberCount: currentCount + 1,
      });
    });

    // Update user profile pointer
    const userRef = doc(db, 'users', user.uid);
    await setDoc(
      userRef,
      {
        uid: user.uid,
        name: user.name || user.email.split('@')[0],
        email: user.email,
        currentRoomId: roomId,
      },
      { merge: true }
    );

    return roomId;
  },

  /**
   * Directly adds a roommate/worker to the room (Admin only)
   */
  async addMemberDirectly(
    roomId: string,
    memberName: string,
    memberEmail?: string
  ): Promise<RoomMember> {
    const trimmedName = memberName.trim();
    if (!trimmedName) throw new Error('Please enter member name');

    const roomRef = doc(db, 'rooms', roomId);
    const memberUid = `mem_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
    const memberRef = doc(db, 'rooms', roomId, 'members', memberUid);
    const now = new Date().toISOString();

    const cleanEmail =
      memberEmail?.trim() ||
      `${trimmedName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'member'}@roomkhata.local`;

    const newMember: RoomMember = {
      uid: memberUid,
      name: trimmedName,
      email: cleanEmail,
      role: 'member',
      joinedAt: now,
    };

    await runTransaction(db, async (transaction) => {
      const roomSnap = await transaction.get(roomRef);
      if (!roomSnap.exists()) {
        throw new Error('Room not found');
      }
      const roomData = roomSnap.data() as Room;

      if (roomData.status === 'closed') {
        throw new Error('Cannot add member: This room is closed by Admin.');
      }

      const maxAllowed = roomData.maxMembers || 4;
      const currentCount = roomData.memberCount || 1;
      if (currentCount >= maxAllowed) {
        throw new Error(`Room is full. Maximum ${maxAllowed} members allowed.`);
      }

      transaction.set(memberRef, newMember);
      transaction.update(roomRef, {
        memberCount: currentCount + 1,
      });
    });

    return newMember;
  },

  /**
   * Removes a member from the room (Admin only)
   */
  async removeMember(roomId: string, memberUid: string): Promise<void> {
    const roomRef = doc(db, 'rooms', roomId);
    const memberRef = doc(db, 'rooms', roomId, 'members', memberUid);

    await runTransaction(db, async (transaction) => {
      const roomSnap = await transaction.get(roomRef);
      if (!roomSnap.exists()) return;

      const roomData = roomSnap.data() as Room;
      if (roomData.ownerUid === memberUid) {
        throw new Error('Room Owner / Admin cannot be removed.');
      }

      const currentCount = roomData.memberCount || 1;
      transaction.delete(memberRef);
      transaction.update(roomRef, {
        memberCount: Math.max(1, currentCount - 1),
      });
    });

    // Clear currentRoomId only if the user is leaving on their own
    if (auth.currentUser && auth.currentUser.uid === memberUid) {
      try {
        const userRef = doc(db, 'users', memberUid);
        await setDoc(userRef, { currentRoomId: null }, { merge: true });
      } catch (e) {
        console.warn('Could not reset currentRoomId for user:', e);
      }
    }
  },

  /**
   * Updates a member's UPI ID for direct payments
   */
  async updateMemberUpiId(
    roomId: string,
    memberUid: string,
    upiId: string
  ): Promise<void> {
    const memberRef = doc(db, 'rooms', roomId, 'members', memberUid);
    await updateDoc(memberRef, { upiId: upiId.trim() });
  },

  /**
   * Updates a member's display photo (DP) in room and user profile
   */
  async updateMemberPhotoURL(
    roomId: string | null,
    memberUid: string,
    photoURL: string
  ): Promise<void> {
    const userRef = doc(db, 'users', memberUid);
    await setDoc(userRef, { photoURL }, { merge: true });

    if (roomId) {
      const memberRef = doc(db, 'rooms', roomId, 'members', memberUid);
      await setDoc(memberRef, { photoURL }, { merge: true });
    }
  },

  /**
   * Updates room settings: name, max members (4-8), enableJobRegular
   */
  async updateRoomSettings(
    roomId: string,
    settings: {
      name?: string;
      maxMembers?: number;
      enableJobRegular?: boolean;
      enableMess?: boolean;
    }
  ): Promise<void> {
    const roomRef = doc(db, 'rooms', roomId);
    const updates: Partial<Room> = {};

    if (settings.name !== undefined) {
      const trimmed = settings.name.trim();
      if (!trimmed) throw new Error('Room name cannot be empty');
      updates.name = trimmed;
    }

    if (settings.maxMembers !== undefined) {
      updates.maxMembers = Math.min(8, Math.max(4, settings.maxMembers));
    }

    if (settings.enableJobRegular !== undefined) {
      updates.enableJobRegular = settings.enableJobRegular;
    }

    if (settings.enableMess !== undefined) {
      updates.enableMess = settings.enableMess;
    }

    await updateDoc(roomRef, updates);
  },

  /**
   * Closes / Archives a Room (Admin only)
   */
  async closeRoom(roomId: string, closedByUid: string): Promise<void> {
    const roomRef = doc(db, 'rooms', roomId);
    await updateDoc(roomRef, {
      status: 'closed',
      closedAt: new Date().toISOString(),
      closedByUid,
    });
  },

  /**
   * Reopens a closed room (Admin only)
   */
  async reopenRoom(roomId: string): Promise<void> {
    const roomRef = doc(db, 'rooms', roomId);
    await updateDoc(roomRef, {
      status: 'active',
      closedAt: null,
      closedByUid: null,
    });
  },

  /**
   * Permanently deletes a room and clears references (Admin only)
   */
  async deleteRoomPermanently(roomId: string): Promise<void> {
    const roomRef = doc(db, 'rooms', roomId);
    await deleteDoc(roomRef);
  },

  /**
   * Update Room Configuration (Admin only): capacity, job regular, mess
   */
  async updateRoomConfig(
    roomId: string,
    config: {
      maxMembers?: number;
      enableJobRegular?: boolean;
      enableMess?: boolean;
    }
  ): Promise<void> {
    const roomRef = doc(db, 'rooms', roomId);
    await updateDoc(roomRef, config);
  },

  /**
   * Update Room Name (Admin only)
   */
  async updateRoomName(roomId: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Room name cannot be empty');
    const roomRef = doc(db, 'rooms', roomId);
    await updateDoc(roomRef, { name: trimmed });
  },
};
