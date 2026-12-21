import React, { useState, useMemo, useEffect } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { MessAttendanceRecord } from '../../types';
import { messService } from '../../services/messService';
import { copyToClipboard } from '../../lib/clipboard';
import { triggerHaptic } from '../../lib/haptics';
import { AbsentReasonModal } from '../common/AbsentReasonModal';
import { MemberAvatar } from '../common/MemberAvatar';
import {
  Utensils,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Share2,
  AlertCircle,
  Lock,
  Zap,
  Calendar,
  Bell,
  Clock,
} from 'lucide-react';

interface Props {
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (err: string) => void;
  quickActionNonce?: number;
}

function getLocalTodayStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export const MessView: React.FC<Props> = ({
  onNotifySuccess,
  onNotifyError,
  quickActionNonce,
}) => {
  const { room, roomId, members, messAttendanceRecords, isAdmin } = useRoom();
  const { currentUser } = useAuth();
  const { language } = useLanguage();
  const { isDark } = useTheme();

  // Current Month selector YYYY-MM
  const [selectedYearMonth, setSelectedYearMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  // Selected member for mess sheet
  const [selectedMemberUid, setSelectedMemberUid] = useState<string>(() => {
    return currentUser?.uid || (members[0]?.uid ?? '');
  });

  // Modal for compulsory absent reason
  const [absentModalDate, setAbsentModalDate] = useState<string | null>(null);
  const [savingDate, setSavingDate] = useState<string | null>(null);

  const todayStr = getLocalTodayStr();

  // Meal Cut-off Reminder config (Lunch & Dinner hours)
  const [cutoffConfig, setCutoffConfig] = useState<{ lunchHour: number; dinnerHour: number }>(() => {
    try {
      const raw = window.localStorage.getItem('roomkhata_mess_cutoff_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            lunchHour: Math.min(14, Math.max(7, Number(parsed.lunchHour) || 10)),
            dinnerHour: Math.min(22, Math.max(15, Number(parsed.dinnerHour) || 18)),
          };
        }
      }
    } catch {
      // Ignore storage error
    }
    return { lunchHour: 10, dinnerHour: 18 };
  });
  const [nowDate, setNowDate] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNowDate(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem('roomkhata_mess_cutoff_v1', JSON.stringify(cutoffConfig));
    } catch {
      // Ignore storage error
    }
  }, [cutoffConfig]);

  useEffect(() => {
    if (quickActionNonce && room?.status !== 'closed') {
      setAbsentModalDate(todayStr);
    }
  }, [quickActionNonce, room?.status, todayStr]);

  const nextCutoffInfo = useMemo(() => {
    const lunchTarget = new Date(nowDate);
    lunchTarget.setHours(cutoffConfig.lunchHour, 0, 0, 0);

    const dinnerTarget = new Date(nowDate);
    dinnerTarget.setHours(cutoffConfig.dinnerHour, 0, 0, 0);

    let label = 'Lunch Cut-off';
    let target = lunchTarget;
    if (nowDate >= lunchTarget && nowDate < dinnerTarget) {
      label = 'Dinner Cut-off';
      target = dinnerTarget;
    } else if (nowDate >= dinnerTarget) {
      label = 'Tomorrow Lunch';
      target = new Date(lunchTarget.getTime() + 24 * 60 * 60 * 1000);
    }

    const diffMs = Math.max(0, target.getTime() - nowDate.getTime());
    const diffMins = Math.floor(diffMs / 60000);
    const hrs = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    const isUrgent = diffMins <= 90 && label !== 'Tomorrow Lunch';

    return {
      label,
      countdownText: `${hrs}h ${String(mins).padStart(2, '0')}m`,
      cutoffClock: `${String(target.getHours()).padStart(2, '0')}:00`,
      isUrgent,
    };
  }, [nowDate, cutoffConfig]);

  // Sync selectedMemberUid if members load later
  const activeMember = useMemo(() => {
    return members.find((m) => m.uid === selectedMemberUid) || members[0] || null;
  }, [members, selectedMemberUid]);

  // Ensure regular members default to their own personal mess attendance
  useEffect(() => {
    if (!isAdmin && currentUser?.uid && (!selectedMemberUid || selectedMemberUid !== currentUser.uid)) {
      setSelectedMemberUid(currentUser.uid);
    }
  }, [currentUser?.uid, isAdmin, selectedMemberUid]);

  // Strict ownership: Member can ONLY edit their OWN work. Admin can manage all.
  const canEditActiveMember =
    (isAdmin || activeMember?.uid === currentUser?.uid) && room?.status !== 'closed';

  // Generate all dates in selected month
  const monthDays = useMemo(() => {
    const [yearStr, monthStr] = selectedYearMonth.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10) - 1;

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const days: {
      dateStr: string;
      dayNum: number;
      dayName: string;
    }[] = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month, d);
      const dateStr = `${yearStr}-${monthStr}-${String(d).padStart(2, '0')}`;
      const dayName = dateObj.toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-US', {
        weekday: 'short',
      });
      days.push({ dateStr, dayNum: d, dayName });
    }
    return days;
  }, [selectedYearMonth, language]);

  // Filter records for active member & month
  const memberMessMap = useMemo(() => {
    const map = new Map<string, MessAttendanceRecord>();
    if (!activeMember) return map;

    messAttendanceRecords
      .filter((r) => r.memberUid === activeMember.uid && r.date.startsWith(selectedYearMonth))
      .forEach((r) => map.set(r.date, r));

    return map;
  }, [messAttendanceRecords, activeMember, selectedYearMonth]);

  const todayRecord = memberMessMap.get(todayStr);
  const isTodayInSelectedMonth = selectedYearMonth === todayStr.slice(0, 7);

  // Monthly Mess Summary
  const monthlySummary = useMemo(() => {
    let daysEaten = 0;
    let daysAbsent = 0;
    let syncedCount = 0;

    monthDays.forEach(({ dateStr }) => {
      const rec = memberMessMap.get(dateStr);
      if (rec?.status === 'P') daysEaten++;
      else if (rec?.status === 'A') daysAbsent++;
      if (rec?.syncedFromJob) syncedCount++;
    });

    return { daysEaten, daysAbsent, syncedCount };
  }, [monthDays, memberMessMap]);

  // Navigation handlers
  const handlePrevMonth = () => {
    const [yearStr, monthStr] = selectedYearMonth.split('-');
    let year = parseInt(yearStr, 10);
    let month = parseInt(monthStr, 10) - 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
    setSelectedYearMonth(`${year}-${String(month).padStart(2, '0')}`);
  };

  const handleNextMonth = () => {
    const [yearStr, monthStr] = selectedYearMonth.split('-');
    let year = parseInt(yearStr, 10);
    let month = parseInt(monthStr, 10) + 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    setSelectedYearMonth(`${year}-${String(month).padStart(2, '0')}`);
  };

  // Quick Mark P (Present / Khana Khaya)
  const handleMarkPresent = async (dateStr: string) => {
    if (room?.status === 'closed') {
      onNotifyError('This room is closed.');
      return;
    }
    if (!canEditActiveMember || !activeMember || !roomId || !currentUser) {
      onNotifyError('You can only mark your own personal mess attendance. Admin can manage all.');
      return;
    }

    setSavingDate(dateStr);
    triggerHaptic('medium');
    try {
      const record: MessAttendanceRecord = {
        id: `${dateStr}_${activeMember.uid}`,
        date: dateStr,
        memberUid: activeMember.uid,
        memberName: activeMember.name,
        status: 'P',
        reason: '',
        syncedFromJob: false,
        updatedAt: new Date().toISOString(),
        updatedByUid: currentUser.uid,
      };

      await messService.saveMessAttendance(roomId, record);
      const dayNum = new Date(dateStr + 'T12:00:00').getDate();
      onNotifySuccess(`खाना दर्ज किया (Present) - ${dayNum} तारीख`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update mess attendance';
      onNotifyError(msg);
    } finally {
      setSavingDate(null);
    }
  };

  // Confirm Absent with Compulsory Reason
  const handleAbsentConfirm = async (reason: string) => {
    if (!absentModalDate || !activeMember || !roomId || !currentUser) return;
    const dateStr = absentModalDate;
    setSavingDate(dateStr);
    try {
      const record: MessAttendanceRecord = {
        id: `${dateStr}_${activeMember.uid}`,
        date: dateStr,
        memberUid: activeMember.uid,
        memberName: activeMember.name,
        status: 'A',
        reason: reason.trim(),
        syncedFromJob: false,
        updatedAt: new Date().toISOString(),
        updatedByUid: currentUser.uid,
      };

      await messService.saveMessAttendance(roomId, record);
      const dayNum = new Date(dateStr + 'T12:00:00').getDate();
      onNotifySuccess(`खाना बंद दर्ज किया (Absent: ${reason.trim()}) - ${dayNum} तारीख`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to record absence';
      onNotifyError(msg);
    } finally {
      setSavingDate(null);
    }
  };

  // Share summary via WhatsApp
  const handleShareSummary = async () => {
    if (!activeMember) return;
    triggerHaptic('medium');

    const [year, month] = selectedYearMonth.split('-');
    const dateObj = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
    const monthLabel = dateObj.toLocaleDateString('default', { month: 'long', year: 'numeric' });

    const lines = [
      `🍲 *MESS MEAL ATTENDANCE REPORT*`,
      `📅 *Month:* ${monthLabel}`,
      `👤 *Roommate:* ${activeMember.name}`,
      `🏠 *Room:* ${room?.name || 'Shared Room'}`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `✅ *Khana Khaya (Days Present):* ${monthlySummary.daysEaten} दिन`,
      `❌ *Khana Band (Days Absent):* ${monthlySummary.daysAbsent} दिन`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `📲 *Managed with RoomKhata Mess Engine:*`,
      window.location.origin,
    ];

    const text = lines.join('\n');
    if (navigator.share) {
      try {
        await navigator.share({ title: `Mess Report - ${activeMember.name}`, text });
        onNotifySuccess('Mess report shared successfully!');
        return;
      } catch {
        // Fallback to clipboard
      }
    }

    const ok = await copyToClipboard(text);
    if (ok) onNotifySuccess('Mess report copied to clipboard! Paste in WhatsApp.');
  };

  const monthHeaderLabel = useMemo(() => {
    const [year, month] = selectedYearMonth.split('-');
    const dateObj = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
    return dateObj.toLocaleDateString(language === 'hi' ? 'hi-IN' : 'default', {
      month: 'long',
      year: 'numeric',
    });
  }, [selectedYearMonth, language]);

  return (
    <div className="space-y-4 sm:space-y-5 pb-20">
      {/* V2 EXPRESS MESS HEADER */}
      <div className="ios-glass-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center shrink-0 shadow-md">
            <Utensils className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className={`text-lg sm:text-xl font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {language === 'hi' ? 'मेस हाजिरी v2' : 'Mess Meals v2'}
              </h2>
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-500">
                Job Auto-Sync
              </span>
            </div>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {language === 'hi'
                ? 'जॉब Present = मेस चालू · जॉब Absent = मेस बंद (कारण सहित)'
                : 'Auto-synced with Job Shifts · Work day = Meal On, Absent = Meal Off'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleShareSummary}
          className={`ios-glass-tile min-h-[40px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
            isDark ? 'text-sky-300 hover:bg-blue-500/15' : 'text-blue-700 hover:bg-blue-50'
          }`}
        >
          <Share2 className="w-4 h-4" />
          <span>Share Report</span>
        </button>
      </div>

      {/* TODAY'S INSTANT MESS CONSOLE */}
      {isTodayInSelectedMonth && canEditActiveMember && (
        <div
          className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isDark
              ? 'bg-gradient-to-r from-[#0F1B35] via-[#101C36] to-[#13192C] border-blue-500/30'
              : 'bg-gradient-to-r from-amber-50/70 via-white to-blue-50/70 border-blue-200/80 shadow-xs'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 font-black flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className={`text-xs sm:text-sm font-extrabold block ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {language === 'hi' ? 'आज का खाना:' : "Today's Mess:"}{' '}
                <span className="font-mono text-blue-600 dark:text-sky-400">
                  {new Date(todayStr + 'T12:00:00').toLocaleDateString('default', {
                    day: '2-digit',
                    month: 'short',
                    weekday: 'short',
                  })}
                </span>
              </span>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {todayRecord?.status === 'P'
                  ? language === 'hi'
                    ? 'आज का खाना चालू (Present) है'
                    : 'Marked Khana Khaya (Present)'
                  : todayRecord?.status === 'A'
                  ? language === 'hi'
                    ? `खाना बंद (${todayRecord.reason || 'Absent'})`
                    : `Marked Off (${todayRecord.reason || 'Absent'})`
                  : language === 'hi'
                  ? 'एक टैप में आज का खाना दर्ज करें'
                  : 'Tap once to log today’s meal status'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={savingDate === todayStr}
              onClick={() => handleMarkPresent(todayStr)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                todayRecord?.status === 'P'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : isDark
                  ? 'bg-white/[0.06] hover:bg-blue-500/20 text-sky-300 border border-blue-400/25'
                  : 'bg-white hover:bg-blue-50 text-blue-700 border border-blue-200'
              }`}
            >
              Khana Khaya (P)
            </button>

            <button
              type="button"
              disabled={savingDate === todayStr}
              onClick={() => {
                triggerHaptic('medium');
                setAbsentModalDate(todayStr);
              }}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                todayRecord?.status === 'A'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : isDark
                  ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/25'
                  : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
              }`}
            >
              Khana Band (A)
            </button>
          </div>
        </div>
      )}

      {/* DAILY MEAL CUT-OFF REMINDER WIDGET */}
      {isTodayInSelectedMonth && canEditActiveMember && (
        <div
          className={`ios-glass-card p-3.5 sm:px-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
            !todayRecord && nextCutoffInfo.isUrgent
              ? 'border-amber-400/50 dark:border-amber-400/35'
              : ''
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                !todayRecord && nextCutoffInfo.isUrgent
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
              }`}
            >
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {nextCutoffInfo.label} ({nextCutoffInfo.cutoffClock})
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-mono font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
                  <Clock className="w-3 h-3" />
                  <span>{nextCutoffInfo.countdownText} left</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {todayRecord
                  ? 'Today’s meal is marked — notify before cut-off if plans change'
                  : nextCutoffInfo.isUrgent
                  ? 'Mark Khana Khaya or Khana Band before cut-off to avoid extra tiffin charges'
                  : 'Set daily mess cut-off times so tiffin/cook gets timely updates'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap text-xs">
            <label className="flex items-center gap-1 text-[11px] text-slate-500">
              <span>Lunch</span>
              <select
                value={cutoffConfig.lunchHour}
                onChange={(e) =>
                  setCutoffConfig((prev) => ({ ...prev, lunchHour: Number(e.target.value) }))
                }
                aria-label="Lunch cut-off hour"
                className={`px-2 py-1 rounded-lg border font-mono text-xs ${
                  isDark ? 'bg-[#171E2B] border-white/10 text-white' : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                {[8, 9, 10, 11, 12].map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1 text-[11px] text-slate-500">
              <span>Dinner</span>
              <select
                value={cutoffConfig.dinnerHour}
                onChange={(e) =>
                  setCutoffConfig((prev) => ({ ...prev, dinnerHour: Number(e.target.value) }))
                }
                aria-label="Dinner cut-off hour"
                className={`px-2 py-1 rounded-lg border font-mono text-xs ${
                  isDark ? 'bg-[#171E2B] border-white/10 text-white' : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                {[16, 17, 18, 19, 20, 21].map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

      {/* DAILY MEAL CUT-OFF REMINDER WIDGET */}
      {isTodayInSelectedMonth && canEditActiveMember && (
        <div
          className={`ios-glass-card p-3.5 sm:px-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
            !todayRecord && nextCutoffInfo.isUrgent
              ? 'border-amber-400/50 dark:border-amber-400/35'
              : ''
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                !todayRecord && nextCutoffInfo.isUrgent
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
              }`}
            >
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {nextCutoffInfo.label} ({nextCutoffInfo.cutoffClock})
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-mono font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
                  <Clock className="w-3 h-3" />
                  <span>{nextCutoffInfo.countdownText} left</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {todayRecord
                  ? 'Today’s meal is marked — notify before cut-off if plans change'
                  : nextCutoffInfo.isUrgent
                  ? 'Mark Khana Khaya or Khana Band before cut-off to avoid extra tiffin charges'
                  : 'Set daily mess cut-off times so tiffin/cook gets timely updates'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap text-xs">
            <label className="flex items-center gap-1 text-[11px] text-slate-500">
              <span>Lunch</span>
              <select
                value={cutoffConfig.lunchHour}
                onChange={(e) =>
                  setCutoffConfig((prev) => ({ ...prev, lunchHour: Number(e.target.value) }))
                }
                aria-label="Lunch cut-off hour"
                className={`px-2 py-1 rounded-lg border font-mono text-xs ${
                  isDark ? 'bg-[#171E2B] border-white/10 text-white' : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                {[8, 9, 10, 11, 12].map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1 text-[11px] text-slate-500">
              <span>Dinner</span>
              <select
                value={cutoffConfig.dinnerHour}
                onChange={(e) =>
                  setCutoffConfig((prev) => ({ ...prev, dinnerHour: Number(e.target.value) }))
                }
                aria-label="Dinner cut-off hour"
                className={`px-2 py-1 rounded-lg border font-mono text-xs ${
                  isDark ? 'bg-[#171E2B] border-white/10 text-white' : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                {[16, 17, 18, 19, 20, 21].map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

      {/* Member Selection Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {members.map((m) => {
          const isSelected = m.uid === activeMember?.uid;
          const isMe = m.uid === currentUser?.uid;

          return (
            <button
              key={m.uid}
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setSelectedMemberUid(m.uid);
              }}
              className={`min-h-[42px] flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer border ${
                isSelected
                  ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                  : isDark
                  ? 'ios-glass-tile text-slate-300 hover:text-white border-transparent'
                  : 'ios-glass-tile text-slate-700 hover:text-slate-900 border-transparent'
              }`}
            >
              <MemberAvatar
                name={m.name}
                photoURL={m.photoURL}
                size="xs"
                isAdmin={m.role === 'admin'}
              />
              <span>{m.name}</span>
              {isMe && (
                <span
                  className={`text-[10px] font-extrabold uppercase ${
                    isSelected ? 'text-amber-300' : 'text-blue-600 dark:text-sky-400'
                  }`}
                >
                  You
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Non-admin viewing someone else banner */}
      {!isAdmin && activeMember?.uid !== currentUser?.uid && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between gap-3 flex-wrap ${
            isDark
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Lock className="w-4 h-4 text-amber-500 shrink-0" />
            <div className="min-w-0">
              <p className={`font-bold text-xs sm:text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {language === 'hi'
                  ? `${activeMember?.name} की मेस शीट (Read-Only)`
                  : `${activeMember?.name}'s Mess Sheet (Read-Only)`}
              </p>
              <p className="text-[11px] opacity-85">
                {language === 'hi'
                  ? 'आप केवल अपनी मेस हाजिरी में बदलाव कर सकते हैं।'
                  : 'You can view teammates for transparency; edits apply to your own sheet.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedMemberUid(currentUser?.uid || '')}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-500 text-white font-bold text-xs cursor-pointer shrink-0"
          >
            {language === 'hi' ? 'मेरी मेस खोलें' : 'Switch to My Mess'}
          </button>
        </div>
      )}

      {/* UNIFIED MONTH NAVIGATOR & MEAL SUMMARY CARD */}
      <div className="ios-glass-card rounded-2xl overflow-hidden">
        <div
          className={`p-4 sm:px-5 flex items-center justify-between gap-3 border-b ${
            isDark ? 'border-white/[0.08]' : 'border-slate-200/80'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Calendar className="w-5 h-5 text-amber-500 shrink-0" />
            <div>
              <h3 className={`text-base font-extrabold capitalize ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {monthHeaderLabel}
              </h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {activeMember?.name} · {monthDays.length} days
              </p>
            </div>
          </div>

          <div
            className={`flex items-center rounded-xl border p-0.5 ${
              isDark ? 'bg-[#090F1E] border-white/[0.08]' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                handlePrevMonth();
              }}
              title="Previous Month"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className={`px-2.5 text-xs font-bold font-mono tabular-nums ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
              {selectedYearMonth}
            </span>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                handleNextMonth();
              }}
              title="Next Month"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Hairline-Divided 3 Meal Summary Counters */}
        <div
          className={`grid grid-cols-3 divide-x ${
            isDark ? 'divide-white/[0.07]' : 'divide-slate-200/80'
          }`}
        >
          <div className="p-3.5 sm:p-4">
            <span className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              {language === 'hi' ? 'खाना खाया' : 'Present'}
            </span>
            <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-blue-600 dark:text-sky-400 mt-1 block">
              {monthlySummary.daysEaten} {language === 'hi' ? 'दिन' : 'd'}
            </span>
          </div>

          <div className="p-3.5 sm:p-4">
            <span className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              {language === 'hi' ? 'खाना बंद' : 'Absent'}
            </span>
            <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-1 block">
              {monthlySummary.daysAbsent} {language === 'hi' ? 'दिन' : 'd'}
            </span>
          </div>

          <div className="p-3.5 sm:p-4">
            <span className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Job Synced
            </span>
            <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-amber-500 mt-1 block">
              {monthlySummary.syncedCount} {language === 'hi' ? 'दिन' : 'd'}
            </span>
          </div>
        </div>
      </div>

      {/* DAILY MESS GRID V2 (2-Column Desktop, 1-Column Mobile) */}
      <div className="ios-glass-card rounded-2xl overflow-hidden">
        <div
          className={`p-4 border-b flex items-center justify-between gap-2 ${
            isDark ? 'border-white/[0.08]' : 'border-slate-200'
          }`}
        >
          <h4 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {language === 'hi' ? 'दैनिक मेस हाजिरी लिस्ट' : 'Daily Mess Meal Log'}
          </h4>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Tap P (Present) or A (Absent)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-transparent">
          {monthDays.map(({ dateStr, dayNum, dayName }) => {
            const record = memberMessMap.get(dateStr);
            const isPresent = record?.status === 'P';
            const isAbsent = record?.status === 'A';
            const isSaving = savingDate === dateStr;
            const isToday = dateStr === todayStr;

            return (
              <div
                key={dateStr}
                className={`p-3.5 sm:px-4 flex items-center justify-between gap-3 border-b ${
                  isDark ? 'border-white/[0.06]' : 'border-slate-200/75'
                } ${
                  isToday
                    ? isDark
                      ? 'bg-blue-500/[0.1]'
                      : 'bg-blue-50/75'
                    : isDark
                    ? 'hover:bg-white/[0.03]'
                    : 'hover:bg-slate-50/90'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center shrink-0 border font-mono tabular-nums ${
                      isToday
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : isPresent
                        ? isDark
                          ? 'bg-blue-500/15 border-blue-400/35 text-sky-300'
                          : 'bg-blue-50 border-blue-200 text-blue-700'
                        : isAbsent
                        ? isDark
                          ? 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                          : 'bg-rose-50 border-rose-200 text-rose-700'
                        : isDark
                        ? 'bg-[#0C1427] border-white/[0.08] text-slate-400'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <span className="text-sm font-black leading-none">
                      {String(dayNum).padStart(2, '0')}
                    </span>
                    <span className="text-[10px] uppercase mt-0.5 opacity-80">{dayName}</span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {isPresent && (
                        <span className="text-xs font-bold text-blue-600 dark:text-sky-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>खाना खाया (P)</span>
                        </span>
                      )}
                      {isAbsent && (
                        <span className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                          <XCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>खाना बंद (A)</span>
                        </span>
                      )}
                      {!isPresent && !isAbsent && (
                        <span className="text-xs font-medium text-slate-400">
                          दर्ज नहीं (Unmarked)
                        </span>
                      )}

                      {record?.syncedFromJob && (
                        <span className="text-[11px] font-semibold text-amber-500">
                          · Job Synced
                        </span>
                      )}
                    </div>

                    {isAbsent && record?.reason && (
                      <p className="text-[11px] text-rose-500 dark:text-rose-300/90 font-medium mt-0.5 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[200px] sm:max-w-[260px]">
                          {record.reason}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                {canEditActiveMember ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleMarkPresent(dateStr)}
                      className={`w-10 h-10 rounded-xl font-black text-xs transition-all flex items-center justify-center cursor-pointer border ${
                        isPresent
                          ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                          : isDark
                          ? 'bg-[#0C1427] text-sky-400 border-white/[0.08] hover:border-sky-400/50'
                          : 'bg-white text-blue-700 border-slate-200 hover:border-blue-400'
                      }`}
                      title="खाना खाया (Present)"
                    >
                      P
                    </button>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        triggerHaptic('medium');
                        setAbsentModalDate(dateStr);
                      }}
                      className={`w-10 h-10 rounded-xl font-black text-xs transition-all flex items-center justify-center cursor-pointer border ${
                        isAbsent
                          ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                          : isDark
                          ? 'bg-[#0C1427] text-rose-400 border-white/[0.08] hover:border-rose-500/50'
                          : 'bg-white text-rose-600 border-slate-200 hover:border-rose-400'
                      }`}
                      title="खाना बंद (Absent - कारण सहित)"
                    >
                      A
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1 shrink-0">
                    <Lock className="w-3 h-3 text-amber-500" />
                    <span>View</span>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Compulsory Absent Reason Modal */}
      {absentModalDate && activeMember && (
        <AbsentReasonModal
          isOpen={Boolean(absentModalDate)}
          onClose={() => setAbsentModalDate(null)}
          dateStr={absentModalDate}
          memberName={activeMember.name}
          contextType="mess"
          onConfirm={handleAbsentConfirm}
        />
      )}
    </div>
  );
};
