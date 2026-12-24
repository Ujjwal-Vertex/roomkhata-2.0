import React, { useEffect, useMemo, useState } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { messengerService, getMessageThreadId, isAskSkyThreadId, getAskSkyThreadId } from '../../services/messengerService';
import { noticeService } from '../../services/noticeService';
import { RoomMessage, RoomNotice } from '../../types';
import { formatINR } from '../../lib/currency';
import { triggerHaptic } from '../../lib/haptics';
import {
  Bell,
  X,
  CheckCheck,
  Wallet,
  MessageCircle,
  Gauge,
  Clock,
  Pin,
  ArrowRight,
  Sparkles,
} from 'lucide-react';

export interface SmartNotificationItem {
  id: string;
  category: 'due' | 'chat' | 'budget' | 'reminder' | 'notice';
  title: string;
  body: string;
  targetTab: string;
  timestamp: string;
  urgent?: boolean;
}

const getStorageKey = (uid: string) => `rk_notif_read_v2_${uid || 'guest'}`;

export function useSmartNotifications() {
  const {
    room,
    roomId,
    expenses,
    personalDues,
    attendanceRecords,
    messAttendanceRecords,
    financialSummary,
  } = useRoom();
  const { currentUser } = useAuth();
  const { notificationPrefs } = useTheme();
  const { budgetSettings } = useSubscription();

  const myUid = currentUser?.uid || '';
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [notices, setNotices] = useState<RoomNotice[]>([]);
  const [readIds, setReadIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(getStorageKey(myUid));
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(getStorageKey(myUid));
      setReadIds(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setReadIds([]);
    }
  }, [myUid]);

  useEffect(() => {
    if (!myUid || !roomId) {
      setMessages([]);
      setNotices([]);
      return;
    }
    const unsubMsg = messengerService.subscribeMessages(
      roomId,
      (list) => setMessages(list),
      () => {}
    );
    const unsubNotice = noticeService.subscribeNotices(
      roomId,
      (list) => setNotices(list),
      () => {}
    );
    return () => {
      unsubMsg();
      unsubNotice();
    };
  }, [myUid, roomId]);

  const notifications = useMemo<SmartNotificationItem[]>(() => {
    if (!roomId || !myUid) return [];
    const items: SmartNotificationItem[] = [];
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const currentYm = todayStr.slice(0, 7);

    // 1. Bilateral Room Debt / Settlement Alerts
    if (notificationPrefs.dueAlerts) {
      financialSummary.debtRelations.forEach((rel) => {
        if (rel.fromUid === myUid) {
          items.push({
            id: `room_owe_${rel.toUid}_${rel.amountPaise}`,
            category: 'due',
            title: `You owe ${rel.toName} ${formatINR(rel.amountPaise)}`,
            body: 'Open Settlements to pay via UPI QR or record a cash clearance.',
            targetTab: 'settlements',
            timestamp: 'Room Balance',
            urgent: true,
          });
        } else if (rel.toUid === myUid) {
          items.push({
            id: `room_recv_${rel.fromUid}_${rel.amountPaise}`,
            category: 'due',
            title: `${rel.fromName} owes you ${formatINR(rel.amountPaise)}`,
            body: 'Tap to send a gentle WhatsApp reminder or mark settled.',
            targetTab: 'settlements',
            timestamp: 'Receivable',
          });
        }
      });

      // Private 1-on-1 Loans
      personalDues.forEach((due) => {
        if (due.status === 'settled') return;
        const isBorrower = due.borrowerUid === myUid;
        const isLender = due.lenderUid === myUid;
        if (!isBorrower && !isLender) return;
        const isOverdue = Boolean(due.dueDate && due.dueDate <= todayStr);
        items.push({
          id: `pdue_${due.id}_${due.remainingPaise}_${isOverdue ? 'od' : 'ok'}`,
          category: 'due',
          title: isBorrower
            ? `Private Loan Due: ${formatINR(due.remainingPaise)} to ${due.lenderName}`
            : `Private Loan Receivable: ${formatINR(due.remainingPaise)} from ${due.borrowerName}`,
          body: `${due.reason || '1-on-1 loan'}${isOverdue ? ' · Due date reached' : ''}`,
          targetTab: 'personal_dues',
          timestamp: due.dueDate ? `Due ${due.dueDate}` : due.date,
          urgent: isBorrower && isOverdue,
        });
      });
    }

    // 2. Budget Threshold Alert (>= 80%)
    if (notificationPrefs.budgetAlerts && budgetSettings.monthlyBudgetINR > 0) {
      const monthSpendPaise = expenses
        .filter((e) => e.date?.startsWith(currentYm))
        .reduce((acc, e) => acc + (e.amountPaise || 0), 0);
      const capPaise = budgetSettings.monthlyBudgetINR * 100;
      const pct = Math.round((monthSpendPaise / capPaise) * 100);
      if (pct >= 80) {
        items.push({
          id: `budget_${currentYm}_${pct >= 100 ? 'over' : 'warn'}`,
          category: 'budget',
          title:
            pct >= 100
              ? `Monthly budget exceeded (${pct}%)`
              : `Monthly budget at ${pct}% capacity`,
          body: `${formatINR(monthSpendPaise)} spent vs ₹${budgetSettings.monthlyBudgetINR.toLocaleString(
            'en-IN'
          )} target.`,
          targetTab: 'dashboard',
          timestamp: 'This Month',
          urgent: pct >= 100,
        });
      }
    }

    // 3. Today's Job Shift & Mess Meal Reminders
    if (notificationPrefs.shiftMessReminders) {
      if (room?.enableJobRegular !== false) {
        const hasTodayJob = attendanceRecords.some(
          (r) => r.memberUid === myUid && r.date === todayStr
        );
        if (!hasTodayJob) {
          items.push({
            id: `shift_missing_${todayStr}`,
            category: 'reminder',
            title: "Today's Job shift not logged yet",
            body: 'Mark Present, OT hours, Absent, or Weekly Off to keep salary sheet accurate.',
            targetTab: 'job',
            timestamp: 'Today',
          });
        }
      }

      if (room?.enableMess !== false) {
        const hasTodayMess = messAttendanceRecords.some(
          (r) => r.memberUid === myUid && r.date === todayStr
        );
        if (!hasTodayMess) {
          items.push({
            id: `mess_missing_${todayStr}`,
            category: 'reminder',
            title: "Today's Mess meal status pending",
            body: 'Mark Khana Khaya, Band, or Fast so daily meal bill calculation stays clean.',
            targetTab: 'mess',
            timestamp: 'Today',
          });
        }
      }
    }

    // 4. Unread Chat & Pinned Notices
    if (notificationPrefs.chatAlerts) {
      const visibleUnread = messages.filter((m) => {
        if (m.senderUid === myUid || (m.seenBy || []).includes(myUid)) return false;
        const tid = getMessageThreadId(m);
        if (isAskSkyThreadId(tid)) return tid === getAskSkyThreadId(myUid);
        if (tid.startsWith('dm_')) return tid.includes(myUid);
        return true;
      });
      if (visibleUnread.length > 0) {
        const latest = visibleUnread[visibleUnread.length - 1];
        items.push({
          id: `chat_unread_${latest.id}_${visibleUnread.length}`,
          category: 'chat',
          title: `${visibleUnread.length} unread ${visibleUnread.length === 1 ? 'message' : 'messages'} in Messenger`,
          body: `${latest.senderName}: ${latest.text || latest.mediaType || 'New attachment'}`,
          targetTab: 'messenger',
          timestamp: 'Messenger',
        });
      }

      const pinnedNotices = notices.filter((n) => n.pinned).slice(0, 2);
      pinnedNotices.forEach((n) => {
        items.push({
          id: `notice_${n.id}_${n.updatedAt || n.createdAt}`,
          category: 'notice',
          title: `Notice: ${n.title}`,
          body: n.content || 'Pinned announcement on your room board.',
          targetTab: 'notices',
          timestamp: n.category.toUpperCase(),
        });
      });
    }

    return items;
  }, [
    roomId,
    myUid,
    room?.enableJobRegular,
    room?.enableMess,
    notificationPrefs,
    financialSummary.debtRelations,
    personalDues,
    budgetSettings.monthlyBudgetINR,
    expenses,
    attendanceRecords,
    messAttendanceRecords,
    messages,
    notices,
  ]);

  const unreadChatCount = useMemo(() => {
    if (!roomId || !myUid) return 0;
    return messages.filter((m) => {
      if (m.senderUid === myUid || (m.seenBy || []).includes(myUid)) return false;
      const tid = getMessageThreadId(m);
      if (isAskSkyThreadId(tid)) return tid === getAskSkyThreadId(myUid);
      if (tid.startsWith('dm_')) return tid.includes(myUid);
      return true;
    }).length;
  }, [roomId, myUid, messages]);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const unreadCount = useMemo(
    () => notifications.filter((n) => !readSet.has(n.id)).length,
    [notifications, readSet]
  );

  const persistRead = (nextIds: string[]) => {
    const trimmed = nextIds.slice(-80);
    setReadIds(trimmed);
    try {
      localStorage.setItem(getStorageKey(myUid), JSON.stringify(trimmed));
    } catch {
      // ignore storage errors
    }
  };

  const markAsRead = (id: string) => {
    if (readSet.has(id)) return;
    persistRead([...readIds, id]);
  };

  const markAllAsRead = () => {
    const merged = Array.from(new Set([...readIds, ...notifications.map((n) => n.id)]));
    persistRead(merged);
  };

  return {
    notifications,
    unreadCount,
    unreadChatCount,
    readSet,
    markAsRead,
    markAllAsRead,
  };
}

interface NotificationCenterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToTab: (tab: string) => void;
  notifications: SmartNotificationItem[];
  unreadCount: number;
  readSet: Set<string>;
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
}

export const NotificationCenterDrawer: React.FC<NotificationCenterDrawerProps> = ({
  isOpen,
  onClose,
  onNavigateToTab,
  notifications,
  unreadCount,
  readSet,
  onMarkAsRead,
  onMarkAllAsRead,
}) => {
  const { isDark } = useTheme();

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const getCategoryIcon = (cat: SmartNotificationItem['category']) => {
    if (cat === 'due') return Wallet;
    if (cat === 'chat') return MessageCircle;
    if (cat === 'budget') return Gauge;
    if (cat === 'notice') return Pin;
    return Clock;
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex justify-end bg-black/55 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Notification Center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`ios-glass-panel w-full max-w-md h-full flex flex-col overflow-hidden border-l animate-scale-up ${
          isDark ? 'text-slate-100 border-white/[0.1]' : 'text-slate-900 border-slate-200'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0 ${
            isDark ? 'border-white/[0.08]' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{ background: 'var(--rk-gradient)' }}
            >
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                Notification Center
              </h2>
              <p className={`text-[11px] font-mono tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {unreadCount > 0 ? `${unreadCount} unread alerts` : 'All caught up'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  onMarkAllAsRead();
                }}
                className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                  isDark
                    ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.1] text-slate-200'
                    : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                }`}
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onClose();
              }}
              aria-label="Close notifications"
              className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer ${
                isDark
                  ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.1] text-slate-300'
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {notifications.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Sparkles className="w-8 h-8 mx-auto opacity-50" style={{ color: 'var(--rk-accent)' }} />
              <p className="text-sm font-bold">Everything is organized</p>
              <p className={`text-xs max-w-xs mx-auto ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                No pending dues, unread chats, budget warnings, or missing shift logs right now.
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const Icon = getCategoryIcon(item.category);
              const isRead = readSet.has(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    onMarkAsRead(item.id);
                    onClose();
                    onNavigateToTab(item.targetTab);
                  }}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                    isRead
                      ? isDark
                        ? 'bg-white/[0.02] border-white/[0.06] opacity-70 hover:opacity-100'
                        : 'bg-slate-50/70 border-slate-200/70 opacity-75 hover:opacity-100'
                      : isDark
                      ? 'bg-white/[0.06] border-white/[0.14] hover:border-white/[0.25]'
                      : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      item.urgent
                        ? 'bg-rose-500/15 text-rose-500'
                        : 'bg-emerald-500/12'
                    }`}
                    style={!item.urgent ? { color: 'var(--rk-accent)', backgroundColor: 'var(--rk-accent-soft)' } : undefined}
                  >
                    <Icon className="w-4 h-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs sm:text-[13px] font-bold leading-snug">{item.title}</p>
                      {!isRead && (
                        <span
                          className="w-2 h-2 rounded-full shrink-0 mt-1"
                          style={{ background: item.urgent ? '#F43F5E' : 'var(--rk-accent)' }}
                        />
                      )}
                    </div>
                    <p className={`text-[11.5px] mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {item.body}
                    </p>
                    <div className="flex items-center justify-between mt-2 text-[10.5px] font-semibold">
                      <span className="font-mono text-slate-400">{item.timestamp}</span>
                      <span className="inline-flex items-center gap-1" style={{ color: 'var(--rk-accent)' }}>
                        <span>Open</span>
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Prefs shortcut */}
        <div
          className={`px-5 py-3 border-t flex items-center justify-between text-xs shrink-0 ${
            isDark ? 'border-white/[0.08] bg-white/[0.02]' : 'border-slate-200 bg-slate-50/80'
          }`}
        >
          <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
            Customize alert categories
          </span>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              onClose();
              onNavigateToTab('settings');
            }}
            className="font-bold hover:underline cursor-pointer"
            style={{ color: 'var(--rk-accent)' }}
          >
            Notification Settings →
          </button>
        </div>
      </div>
    </div>
  );
};
