import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  orderBy,
} from 'firebase/firestore';
import { db, OperationType, buildFirestoreErrorInfo } from '../lib/firebase';
import { useAuth } from './AuthContext';
import {
  Room,
  RoomMember,
  Expense,
  Settlement,
  AttendanceRecord,
  SalarySettings,
  ConnectionStatus,
  PersonalDue,
  MessAttendanceRecord,
} from '../types';
import { DEFAULT_SALARY_SETTINGS } from '../lib/salary';
import { calculateRoomBalances, RoomFinancialSummary } from '../lib/balance';

interface RoomContextType {
  room: Room | null;
  roomId: string | null;
  members: RoomMember[];
  currentMember: RoomMember | null;
  isAdmin: boolean;
  isMember: boolean;
  expenses: Expense[];
  settlements: Settlement[];
  personalDues: PersonalDue[];
  attendanceRecords: AttendanceRecord[];
  messAttendanceRecords: MessAttendanceRecord[];
  salarySettings: SalarySettings;
  financialSummary: RoomFinancialSummary;
  connectionStatus: ConnectionStatus;
  loading: boolean;
  error: string | null;
  switchRoom: (newRoomId: string | null) => void;
}

const RoomContext = createContext<RoomContextType | undefined>(undefined);

export const RoomProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, userProfile, updateCurrentRoomId } = useAuth();
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);

  const [room, setRoom] = useState<Room | null>(null);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [personalDues, setPersonalDues] = useState<PersonalDue[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [messAttendanceRecords, setMessAttendanceRecords] = useState<MessAttendanceRecord[]>([]);
  const [salarySettings, setSalarySettings] = useState<SalarySettings>(DEFAULT_SALARY_SETTINGS);
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('online');

  // Monitor online / offline network state
  useEffect(() => {
    const handleOnline = () => setConnectionStatus('online');
    const handleOffline = () => setConnectionStatus('offline');

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if (!navigator.onLine) {
      setConnectionStatus('offline');
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Sync active room ID from userProfile
  useEffect(() => {
    if (userProfile?.currentRoomId) {
      setActiveRoomId(userProfile.currentRoomId);
    } else {
      setActiveRoomId(null);
      setRoom(null);
      setMembers([]);
      setExpenses([]);
      setSettlements([]);
      setPersonalDues([]);
      setAttendanceRecords([]);
      setMessAttendanceRecords([]);
      setLoading(false);
    }
  }, [userProfile?.currentRoomId]);

  // Real-time Firestore Listeners for Room Data
  useEffect(() => {
    if (!currentUser || !activeRoomId) {
      setRoom(null);
      setMembers([]);
      setExpenses([]);
      setSettlements([]);
      setPersonalDues([]);
      setAttendanceRecords([]);
      setMessAttendanceRecords([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setConnectionStatus('syncing');

    let isDisposed = false;
    const cleanups: (() => void)[] = [];
    const loadingGuard = window.setTimeout(() => {
      if (!isDisposed) setLoading(false);
    }, 6500);
    cleanups.push(() => window.clearTimeout(loadingGuard));

    // 1. Room document listener
    const roomRef = doc(db, 'rooms', activeRoomId);
    const unsubRoom = onSnapshot(
      roomRef,
      (snap) => {
        setConnectionStatus('online');
        if (snap.exists()) {
          setRoom(snap.data() as Room);
          setError(null);
        } else {
          setError('Room not found or you no longer have access.');
          setRoom(null);
          setLoading(false);
        }
      },
      (err) => {
        if (isDisposed) return;
        console.error(
          'Room listener error:',
          JSON.stringify(buildFirestoreErrorInfo(err, OperationType.GET, `rooms/${activeRoomId}`))
        );
        setError('Permission denied or network issue connecting to room.');
        setConnectionStatus('offline');
        setLoading(false);
      }
    );
    cleanups.push(unsubRoom);

    // 2. Members subcollection listener
    const membersRef = collection(db, 'rooms', activeRoomId, 'members');
    const unsubMembers = onSnapshot(
      membersRef,
      (snap) => {
        const list: RoomMember[] = [];
        snap.forEach((d) => list.push(d.data() as RoomMember));
        // Sort so admin comes first, then by joinedAt
        list.sort((a, b) => {
          if (a.role === 'admin' && b.role !== 'admin') return -1;
          if (b.role === 'admin' && a.role !== 'admin') return 1;
          return (a.name || '').localeCompare(b.name || '');
        });
        setMembers(list);
      },
      (err) => {
        if (isDisposed) return;
        console.error(
          'Members listener error:',
          JSON.stringify(buildFirestoreErrorInfo(err, OperationType.LIST, `rooms/${activeRoomId}/members`))
        );
      }
    );
    cleanups.push(unsubMembers);

    // 3. Expenses subcollection listener
    const expensesRef = collection(db, 'rooms', activeRoomId, 'expenses');
    const expensesQuery = query(expensesRef, orderBy('date', 'desc'));
    const unsubExpenses = onSnapshot(
      expensesQuery,
      (snap) => {
        const list: Expense[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...(d.data() as any) }));
        setExpenses(list);
      },
      (err) => {
        if (isDisposed) return;
        const code = (err as { code?: string })?.code;
        if (code !== 'failed-precondition') {
          console.error(
            'Expenses listener error:',
            JSON.stringify(buildFirestoreErrorInfo(err, OperationType.LIST, `rooms/${activeRoomId}/expenses`))
          );
          return;
        }
        console.warn('Expenses ordered listener error, trying base collection:', err);
        const fallbackUnsub = onSnapshot(
          expensesRef,
          (snap2) => {
            const list2: Expense[] = [];
            snap2.forEach((d) => list2.push({ id: d.id, ...(d.data() as any) }));
            list2.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
            setExpenses(list2);
          },
          (fallbackErr) => {
            if (isDisposed) return;
            console.error(
              'Expenses listener error:',
              JSON.stringify(buildFirestoreErrorInfo(fallbackErr, OperationType.LIST, `rooms/${activeRoomId}/expenses`))
            );
          }
        );
        cleanups.push(fallbackUnsub);
      }
    );
    cleanups.push(unsubExpenses);

    // 4. Settlements subcollection listener
    const settlementsRef = collection(db, 'rooms', activeRoomId, 'settlements');
    const settlementsQuery = query(settlementsRef, orderBy('date', 'desc'));
    const unsubSettlements = onSnapshot(
      settlementsQuery,
      (snap) => {
        const list: Settlement[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...(d.data() as any) }));
        setSettlements(list);
      },
      (err) => {
        if (isDisposed) return;
        const code = (err as { code?: string })?.code;
        if (code !== 'failed-precondition') {
          console.error(
            'Settlements listener error:',
            JSON.stringify(buildFirestoreErrorInfo(err, OperationType.LIST, `rooms/${activeRoomId}/settlements`))
          );
          return;
        }
        console.warn('Settlements ordered listener error, trying base collection:', err);
        const fallbackUnsub = onSnapshot(
          settlementsRef,
          (snap2) => {
            const list2: Settlement[] = [];
            snap2.forEach((d) => list2.push({ id: d.id, ...(d.data() as any) }));
            list2.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
            setSettlements(list2);
          },
          (fallbackErr) => {
            if (isDisposed) return;
            console.error(
              'Settlements listener error:',
              JSON.stringify(buildFirestoreErrorInfo(fallbackErr, OperationType.LIST, `rooms/${activeRoomId}/settlements`))
            );
          }
        );
        cleanups.push(fallbackUnsub);
      }
    );
    cleanups.push(unsubSettlements);

    // 5. Attendance subcollection listener
    const attendanceRef = collection(db, 'rooms', activeRoomId, 'attendance');
    const unsubAttendance = onSnapshot(
      attendanceRef,
      (snap) => {
        const list: AttendanceRecord[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...(d.data() as any) }));
        setAttendanceRecords(list);
      },
      (err) => {
        if (isDisposed) return;
        console.error(
          'Attendance listener error:',
          JSON.stringify(buildFirestoreErrorInfo(err, OperationType.LIST, `rooms/${activeRoomId}/attendance`))
        );
      }
    );
    cleanups.push(unsubAttendance);

    // 5b. Mess Attendance subcollection listener
    const messRef = collection(db, 'rooms', activeRoomId, 'mess_attendance');
    const unsubMess = onSnapshot(
      messRef,
      (snap) => {
        const list: MessAttendanceRecord[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...(d.data() as any) }));
        setMessAttendanceRecords(list);
      },
      (err) => {
        if (isDisposed) return;
        console.error(
          'Mess attendance listener error:',
          JSON.stringify(buildFirestoreErrorInfo(err, OperationType.LIST, `rooms/${activeRoomId}/mess_attendance`))
        );
      }
    );
    cleanups.push(unsubMess);

    // 6. Salary Settings listener
    const settingsRef = doc(db, 'rooms', activeRoomId, 'settings', 'general');
    const unsubSettings = onSnapshot(
      settingsRef,
      (snap) => {
        if (snap.exists()) {
          setSalarySettings(snap.data() as SalarySettings);
        } else {
          setSalarySettings(DEFAULT_SALARY_SETTINGS);
        }
        setLoading(false);
      },
      (err) => {
        if (isDisposed) return;
        console.error(
          'Settings listener error:',
          JSON.stringify(buildFirestoreErrorInfo(err, OperationType.GET, `rooms/${activeRoomId}/settings/general`))
        );
        setSalarySettings(DEFAULT_SALARY_SETTINGS);
        setLoading(false);
      }
    );
    cleanups.push(unsubSettings);

    // 7. Personal 1-on-1 Dues subcollection listener (Private Udhar-Baki)
    const duesRef = collection(db, 'rooms', activeRoomId, 'personal_dues');
    const duesQuery = query(duesRef, orderBy('date', 'desc'));
    const unsubDues = onSnapshot(
      duesQuery,
      (snap) => {
        const list: PersonalDue[] = [];
        snap.forEach((d) => {
          const data = d.data();
          const amountPaise = Number(data.amountPaise) || 0;
          const repaidPaise = Number(data.repaidPaise) || 0;
          const remainingPaise = Math.max(0, amountPaise - repaidPaise);
          list.push({
            id: d.id,
            lenderUid: data.lenderUid || '',
            lenderName: data.lenderName || '',
            borrowerUid: data.borrowerUid || '',
            borrowerName: data.borrowerName || '',
            amountPaise,
            repaidPaise,
            remainingPaise,
            reason: data.reason || 'Personal Udhar',
            date: data.date || '',
            dueDate: data.dueDate || '',
            status: (data.status as any) || (remainingPaise === 0 ? 'settled' : repaidPaise > 0 ? 'partially_paid' : 'pending'),
            repayments: Array.isArray(data.repayments) ? data.repayments : [],
            settledAt: data.settledAt,
            createdAt: data.createdAt || '',
            createdByUid: data.createdByUid || '',
            updatedAt: data.updatedAt || '',
          });
        });
        setPersonalDues(list);
      },
      (err) => {
        if (isDisposed) return;
        const code = (err as { code?: string })?.code;
        if (code !== 'failed-precondition') {
          console.error(
            'Personal dues listener error:',
            JSON.stringify(buildFirestoreErrorInfo(err, OperationType.LIST, `rooms/${activeRoomId}/personal_dues`))
          );
          return;
        }
        console.warn('Personal dues ordered query fallback:', err);
        const fallbackUnsub = onSnapshot(
          duesRef,
          (snap2) => {
            const list2: PersonalDue[] = [];
            snap2.forEach((d) => {
              const data = d.data();
              const amountPaise = Number(data.amountPaise) || 0;
              const repaidPaise = Number(data.repaidPaise) || 0;
              const remainingPaise = Math.max(0, amountPaise - repaidPaise);
              list2.push({
                id: d.id,
                lenderUid: data.lenderUid || '',
                lenderName: data.lenderName || '',
                borrowerUid: data.borrowerUid || '',
                borrowerName: data.borrowerName || '',
                amountPaise,
                repaidPaise,
                remainingPaise,
                reason: data.reason || 'Personal Udhar',
                date: data.date || '',
                dueDate: data.dueDate || '',
                status: (data.status as any) || (remainingPaise === 0 ? 'settled' : repaidPaise > 0 ? 'partially_paid' : 'pending'),
                repayments: Array.isArray(data.repayments) ? data.repayments : [],
                settledAt: data.settledAt,
                createdAt: data.createdAt || '',
                createdByUid: data.createdByUid || '',
                updatedAt: data.updatedAt || '',
              });
            });
            list2.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
            setPersonalDues(list2);
          },
          (fallbackErr) => {
            if (isDisposed) return;
            console.error(
              'Personal dues listener error:',
              JSON.stringify(buildFirestoreErrorInfo(fallbackErr, OperationType.LIST, `rooms/${activeRoomId}/personal_dues`))
            );
          }
        );
        cleanups.push(fallbackUnsub);
      }
    );
    cleanups.push(unsubDues);

    return () => {
      isDisposed = true;
      cleanups.forEach((unsub) => unsub());
    };
  }, [currentUser?.uid, activeRoomId]);

  // Derive Current Member and Role
  const currentMember = useMemo(() => {
    if (!currentUser || members.length === 0) return null;
    return members.find((m) => m.uid === currentUser.uid) || null;
  }, [currentUser, members]);

  const isAdmin = useMemo(() => {
    if (!currentUser) return false;
    if (room?.ownerUid === currentUser.uid) return true;
    return currentMember?.role === 'admin';
  }, [currentUser, room?.ownerUid, currentMember?.role]);

  const isMember = useMemo(() => {
    return Boolean(currentMember);
  }, [currentMember]);

  // Compute Balances dynamically from raw expenses and settlements
  const financialSummary = useMemo(() => {
    return calculateRoomBalances(members, expenses, settlements, currentUser?.uid);
  }, [members, expenses, settlements, currentUser?.uid]);

  const switchRoom = async (newRoomId: string | null) => {
    setActiveRoomId(newRoomId);
    await updateCurrentRoomId(newRoomId);
  };

  return (
    <RoomContext.Provider
      value={{
        room,
        roomId: activeRoomId,
        members,
        currentMember,
        isAdmin,
        isMember,
        expenses,
        settlements,
        personalDues,
        attendanceRecords,
        messAttendanceRecords,
        salarySettings,
        financialSummary,
        connectionStatus,
        loading,
        error,
        switchRoom,
      }}
    >
      {children}
    </RoomContext.Provider>
  );
};

export const useRoom = () => {
  const context = useContext(RoomContext);
  if (!context) throw new Error('useRoom must be used within a RoomProvider');
  return context;
};
