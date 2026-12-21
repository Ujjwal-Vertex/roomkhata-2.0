import React, { useState, useMemo, useEffect } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { AttendanceRecord, AttendanceStatus } from '../../types';
import { formatINR } from '../../lib/currency';
import { calculateDailySalary } from '../../lib/salary';
import { copyToClipboard } from '../../lib/clipboard';
import { attendanceService } from '../../services/attendanceService';
import { AttendanceModal } from './AttendanceModal';
import { ShiftHoursModal } from './ShiftHoursModal';
import { AbsentReasonModal } from '../common/AbsentReasonModal';
import { SalarySettingsModal } from './SalarySettingsModal';
import { ConfirmModal } from '../common/ConfirmModal';
import { PersonalStatementModal } from '../statements/PersonalStatementModal';
import { JobAttendanceSkeleton } from '../common/Skeletons';
import { MemberAvatar } from '../common/MemberAvatar';
import { exportAttendanceToPDF } from '../../lib/pdfExport';
import { triggerHaptic } from '../../lib/haptics';
import {
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Settings,
  Calendar,
  Sparkles,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Coffee,
  Edit2,
  Table,
  LayoutGrid,
  Zap,
  BookOpen,
  Share2,
  Eye,
  Lock,
  FileDown,
  Clock,
  Play,
  Pause,
  RotateCcw,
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

export const JobRegularView: React.FC<Props> = ({
  onNotifySuccess,
  onNotifyError,
  quickActionNonce,
}) => {
  const { room, roomId, members, attendanceRecords, salarySettings, isAdmin, loading } = useRoom();
  const { currentUser } = useAuth();
  const { language } = useLanguage();
  const { isDark } = useTheme();

  // Selected Month: YYYY-MM (defaults to current month)
  const [selectedYearMonth, setSelectedYearMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  // Selected member for attendance sheet
  const [selectedMemberUid, setSelectedMemberUid] = useState<string>(() => {
    return currentUser?.uid || (members[0]?.uid ?? '');
  });

  // View mode: 'table' | 'cards' (responsive default)
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'cards' : 'table'
  );

  // Modals state
  const [modalDate, setModalDate] = useState<string | null>(null);
  const [shiftModalDate, setShiftModalDate] = useState<string | null>(null);
  const [absentModalDate, setAbsentModalDate] = useState<string | null>(null);
  const [isSalarySettingsOpen, setIsSalarySettingsOpen] = useState(false);
  const [isBatchConfirmOpen, setIsBatchConfirmOpen] = useState(false);
  const [batchPresetHours, setBatchPresetHours] = useState<number>(8);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [savingDate, setSavingDate] = useState<string | null>(null);
  const [isPassbookOpen, setIsPassbookOpen] = useState(false);

  const todayStr = getLocalTodayStr();

  // Persisted Live Shift Timer state
  const [shiftTimer, setShiftTimer] = useState<{
    running: boolean;
    startedAtMs: number | null;
    accumulatedSec: number;
  }>(() => {
    try {
      const raw = window.localStorage.getItem('roomkhata_active_shift_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            running: Boolean(parsed.running),
            startedAtMs: typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : null,
            accumulatedSec: Math.max(0, Number(parsed.accumulatedSec) || 0),
          };
        }
      }
    } catch {
      // Ignore storage error
    }
    return { running: false, startedAtMs: null, accumulatedSec: 0 };
  });
  const [timerNowMs, setTimerNowMs] = useState(() => Date.now());

  useEffect(() => {
    try {
      window.localStorage.setItem('roomkhata_active_shift_v1', JSON.stringify(shiftTimer));
    } catch {
      // Ignore storage error
    }
  }, [shiftTimer]);

  useEffect(() => {
    if (!shiftTimer.running) return;
    setTimerNowMs(Date.now());
    const id = window.setInterval(() => setTimerNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [shiftTimer.running]);

  useEffect(() => {
    if (quickActionNonce && room?.status !== 'closed') {
      setModalDate(todayStr);
    }
  }, [quickActionNonce, room?.status, todayStr]);

  const elapsedShiftSec =
    shiftTimer.accumulatedSec +
    (shiftTimer.running && shiftTimer.startedAtMs
      ? Math.max(0, Math.floor((timerNowMs - shiftTimer.startedAtMs) / 1000))
      : 0);

  const formatDurationHMS = (totalSec: number) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(
      2,
      '0'
    )}`;
  };

  const roundedTimerHours = Math.max(1, Math.round((elapsedShiftSec / 3600) * 2) / 2);
  const timerPreviewPay = useMemo(() => {
    if (elapsedShiftSec < 60) return 0;
    const isThu = new Date(todayStr + 'T12:00:00').getDay() === 4;
    return calculateDailySalary('P', roundedTimerHours, salarySettings, isThu).totalSalaryPaise;
  }, [elapsedShiftSec, roundedTimerHours, salarySettings, todayStr]);

  const handleToggleShiftTimer = () => {
    triggerHaptic('medium');
    if (shiftTimer.running) {
      const now = Date.now();
      const delta = shiftTimer.startedAtMs ? Math.max(0, Math.floor((now - shiftTimer.startedAtMs) / 1000)) : 0;
      setShiftTimer({
        running: false,
        startedAtMs: null,
        accumulatedSec: shiftTimer.accumulatedSec + delta,
      });
    } else {
      setShiftTimer((prev) => ({
        ...prev,
        running: true,
        startedAtMs: Date.now(),
      }));
    }
  };

  const handleResetShiftTimer = () => {
    triggerHaptic('light');
    setShiftTimer({ running: false, startedAtMs: null, accumulatedSec: 0 });
  };

  const handleLogTimerShift = async () => {
    if (elapsedShiftSec < 60) {
      onNotifyError('Run the shift timer for at least 1 minute before logging.');
      return;
    }
    await handleExpressShiftSave(todayStr, roundedTimerHours);
    setShiftTimer({ running: false, startedAtMs: null, accumulatedSec: 0 });
  };

  // Sync selectedMemberUid if members load later
  const activeMember = useMemo(() => {
    return members.find((m) => m.uid === selectedMemberUid) || members[0] || null;
  }, [members, selectedMemberUid]);

  // Ensure regular members default to their own personal attendance sheet
  useEffect(() => {
    if (!isAdmin && currentUser?.uid && (!selectedMemberUid || selectedMemberUid !== currentUser.uid)) {
      setSelectedMemberUid(currentUser.uid);
    }
  }, [currentUser?.uid, isAdmin, selectedMemberUid]);

  // Strict ownership: Member can ONLY edit their OWN work. Admin can manage all.
  const canEditActiveMember =
    (isAdmin || activeMember?.uid === currentUser?.uid) && room?.status !== 'closed';

  // Generate all dates in selected month with Thursday as Weekly Off
  const monthDays = useMemo(() => {
    const [yearStr, monthStr] = selectedYearMonth.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10) - 1;

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const days: {
      dateStr: string;
      dayNum: number;
      dayName: string;
      isThursday: boolean;
    }[] = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month, d);
      const dateStr = `${yearStr}-${monthStr}-${String(d).padStart(2, '0')}`;
      const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
      const isThursday = dateObj.getDay() === 4;

      days.push({
        dateStr,
        dayNum: d,
        dayName,
        isThursday,
      });
    }

    return days;
  }, [selectedYearMonth]);

  // Attendance map for selected member: dateStr -> AttendanceRecord
  const memberAttendanceMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    if (!activeMember) return map;

    attendanceRecords.forEach((record) => {
      if (record.memberUid === activeMember.uid && record.date.startsWith(selectedYearMonth)) {
        map.set(record.date, record);
      }
    });

    return map;
  }, [attendanceRecords, activeMember, selectedYearMonth]);

  const todayRecord = memberAttendanceMap.get(todayStr);
  const isTodayInSelectedMonth = selectedYearMonth === todayStr.slice(0, 7);

  // Compute Monthly Job Summary for active member (100% transparent + Auto-absent for passed days)
  const monthlySummary = useMemo(() => {
    let presentCount = 0;
    let absentCount = 0;
    let leaveCount = 0;
    let weeklyOffCount = 0;
    let totalWorkingHours = 0;
    let totalOtHours = 0;
    let totalBaseSalaryPaise = 0;
    let totalOtSalaryPaise = 0;
    let totalSalaryPaise = 0;

    monthDays.forEach((day) => {
      const rec = memberAttendanceMap.get(day.dateStr);
      if (rec) {
        if (rec.status === 'P') presentCount++;
        else if (rec.status === 'A') absentCount++;
        else if (rec.status === 'L') leaveCount++;
        else if (rec.status === 'WO') weeklyOffCount++;

        totalWorkingHours += rec.workingHours || 0;
        totalOtHours += rec.otHours || 0;
        totalBaseSalaryPaise += rec.baseSalaryPaise || 0;
        totalOtSalaryPaise += rec.otSalaryPaise || 0;
        totalSalaryPaise += rec.totalSalaryPaise || 0;
      } else if (day.dateStr < todayStr) {
        absentCount++;
      }
    });

    return {
      presentCount,
      absentCount,
      leaveCount,
      weeklyOffCount,
      totalWorkingHours: Math.round(totalWorkingHours * 100) / 100,
      totalOtHours: Math.round(totalOtHours * 100) / 100,
      totalBaseSalaryPaise,
      totalOtSalaryPaise,
      totalSalaryPaise,
    };
  }, [monthDays, memberAttendanceMap, todayStr]);

  // Auto-sync unrecorded past days to 'A' (Absent) in Firestore in background
  useEffect(() => {
    if (!roomId || members.length === 0) return;
    attendanceService
      .autoMarkPastUnrecordedAsAbsent(
        roomId,
        members,
        attendanceRecords,
        selectedYearMonth,
        currentUser?.uid || 'system'
      )
      .catch((err) => {
        console.warn('Auto-mark absent background sync notice:', err);
      });
  }, [roomId, members, selectedYearMonth, attendanceRecords.length, currentUser?.uid]);

  // Month navigation handlers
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

  // Direct Express Save for Today's 8h or 12h shift
  const handleExpressShiftSave = async (dateStr: string, hours: number) => {
    if (room?.status === 'closed') {
      onNotifyError('This room is closed. Reopen the room to update attendance.');
      return;
    }
    if (!canEditActiveMember || !activeMember || !roomId || !currentUser) {
      onNotifyError('You can only mark or edit your own personal attendance.');
      return;
    }

    setSavingDate(dateStr);
    triggerHaptic('medium');
    try {
      const isThursday = new Date(dateStr + 'T12:00:00').getDay() === 4;
      const calc = calculateDailySalary('P', hours, salarySettings, isThursday);
      const record: AttendanceRecord = {
        id: `${dateStr}_${activeMember.uid}`,
        date: dateStr,
        memberUid: activeMember.uid,
        memberName: activeMember.name,
        status: 'P',
        workingHours: hours,
        otHours: calc.otHours,
        baseSalaryPaise: calc.baseSalaryPaise,
        otSalaryPaise: calc.otSalaryPaise,
        totalSalaryPaise: calc.totalSalaryPaise,
        note: isThursday ? `Thursday OT (${hours}h Shift)` : `${hours}h Shift`,
        updatedAt: new Date().toISOString(),
        updatedByUid: currentUser.uid,
      };
      await attendanceService.saveAttendance(roomId, record);
      onNotifySuccess(`Marked Present (${hours}h = ${formatINR(calc.totalSalaryPaise)})`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save shift';
      onNotifyError(msg);
    } finally {
      setSavingDate(null);
    }
  };

  // Quick 1-Tap Shortcut for P (Prompts shift hours) and A (Absent 0h)
  const handleQuickMark = async (
    dateStr: string,
    targetStatus: 'P' | 'A',
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    if (room?.status === 'closed') {
      onNotifyError('This room is closed. Reopen the room to update attendance.');
      return;
    }
    if (!canEditActiveMember || !activeMember || !roomId || !currentUser) {
      onNotifyError('You can only mark or edit your own personal attendance. Room Admin can manage all members.');
      return;
    }

    if (targetStatus === 'P') {
      triggerHaptic('medium');
      setShiftModalDate(dateStr);
      return;
    }

    if (targetStatus === 'A') {
      triggerHaptic('medium');
      setAbsentModalDate(dateStr);
      return;
    }
  };

  // Compulsory Reason Absent Confirm (auto-syncs to Mess as well)
  const handleAbsentConfirm = async (reason: string) => {
    if (!absentModalDate || !activeMember || !roomId || !currentUser) return;
    const dateStr = absentModalDate;
    setSavingDate(dateStr);
    try {
      const record: AttendanceRecord = {
        id: `${dateStr}_${activeMember.uid}`,
        date: dateStr,
        memberUid: activeMember.uid,
        memberName: activeMember.name,
        status: 'A',
        workingHours: 0,
        otHours: 0,
        baseSalaryPaise: 0,
        otSalaryPaise: 0,
        totalSalaryPaise: 0,
        note: reason.trim(),
        updatedAt: new Date().toISOString(),
        updatedByUid: currentUser.uid,
      };

      await attendanceService.saveAttendance(roomId, record);
      const dayNum = new Date(dateStr + 'T12:00:00').getDate();
      const monthShort = new Date(dateStr + 'T12:00:00').toLocaleDateString('default', { month: 'short' });
      onNotifySuccess(`Marked Absent (${reason.trim()}) for ${dayNum} ${monthShort}. Mess auto-synced to Off.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to record absence';
      onNotifyError(msg);
    } finally {
      setSavingDate(null);
    }
  };

  const handleShiftModalConfirm = async (
    hours: number,
    note?: string,
    customOtRatePaise?: number,
    isThursdayOT?: boolean
  ) => {
    if (!shiftModalDate || !activeMember || !roomId || !currentUser) return;
    const dateStr = shiftModalDate;
    setSavingDate(dateStr);
    try {
      const isThursday = new Date(dateStr + 'T12:00:00').getDay() === 4;
      const effectiveIsThursdayOT = isThursday && (isThursdayOT !== undefined ? isThursdayOT : true);
      const calc = calculateDailySalary('P', hours, salarySettings, effectiveIsThursdayOT, customOtRatePaise);

      const record: AttendanceRecord = {
        id: `${dateStr}_${activeMember.uid}`,
        date: dateStr,
        memberUid: activeMember.uid,
        memberName: activeMember.name,
        status: 'P',
        workingHours: hours,
        otHours: calc.otHours,
        baseSalaryPaise: calc.baseSalaryPaise,
        otSalaryPaise: calc.otSalaryPaise,
        totalSalaryPaise: calc.totalSalaryPaise,
        note:
          note ||
          (isThursday
            ? effectiveIsThursdayOT
              ? `Thursday OT (${hours}h @ ₹${(customOtRatePaise || 7900) / 100}/hr)`
              : `Thursday Regular (${hours}h Shift)`
            : `${hours}h Shift`),
        updatedAt: new Date().toISOString(),
        updatedByUid: currentUser.uid,
      };

      await attendanceService.saveAttendance(roomId, record);
      const dayNum = new Date(dateStr + 'T12:00:00').getDate();
      const monthShort = new Date(dateStr + 'T12:00:00').toLocaleDateString('default', { month: 'short' });
      onNotifySuccess(
        isThursday
          ? effectiveIsThursdayOT
            ? `Marked Thursday OT (${hours}h @ ₹${(calc.effectiveOtRatePaise || 7900) / 100}/hr = ${formatINR(calc.totalSalaryPaise)}) for ${dayNum} ${monthShort}`
            : `Marked Thursday Regular (${hours}h = ${formatINR(calc.totalSalaryPaise)}) for ${dayNum} ${monthShort}`
          : `Marked Present (${hours}h = ${formatINR(calc.totalSalaryPaise)}) for ${dayNum} ${monthShort}`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save attendance';
      onNotifyError(msg);
    } finally {
      setSavingDate(null);
    }
  };

  // Batch Auto-Fill Month with Thursday as Weekly Off
  const handleBatchFillConfirm = async () => {
    if (!roomId || !activeMember || !currentUser) return;
    if (!canEditActiveMember) {
      onNotifyError('You can only auto-fill your own personal attendance sheet.');
      return;
    }

    setIsBatchRunning(true);

    try {
      const recordsToSave: AttendanceRecord[] = [];

      monthDays.forEach((day) => {
        const isThu = day.isThursday;
        const status: AttendanceStatus = isThu ? 'WO' : 'P';
        const hours = isThu ? 0 : batchPresetHours;
        const calc = calculateDailySalary(status, hours, salarySettings);

        recordsToSave.push({
          id: `${day.dateStr}_${activeMember.uid}`,
          date: day.dateStr,
          memberUid: activeMember.uid,
          memberName: activeMember.name,
          status,
          workingHours: hours,
          otHours: calc.otHours,
          baseSalaryPaise: calc.baseSalaryPaise,
          otSalaryPaise: calc.otSalaryPaise,
          totalSalaryPaise: calc.totalSalaryPaise,
          note: isThu ? 'Thursday Weekly Off' : `${batchPresetHours}h Shift`,
          updatedAt: new Date().toISOString(),
          updatedByUid: currentUser.uid,
        });
      });

      await attendanceService.batchSaveAttendance(roomId, recordsToSave);
      onNotifySuccess(`Auto-filled ${batchPresetHours}h shifts for ${activeMember.name} (Thursdays Off)`);
      setIsBatchConfirmOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to auto-fill month';
      onNotifyError(msg);
    } finally {
      setIsBatchRunning(false);
    }
  };

  // Share summary via WhatsApp
  const handleShareAttendance = async () => {
    if (!activeMember) return;
    const monthLabel = new Date(`${selectedYearMonth}-01`).toLocaleString('default', {
      month: 'long',
      year: 'numeric',
    });

    const lines = [
      `💼 *JOB REGULAR - ATTENDANCE & SALARY*`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `👤 *Member:* ${activeMember.name}`,
      `🗓️ *Month:* ${monthLabel}`,
      `🏠 *Room:* ${room?.name || 'Shared Room'}`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `📊 *ATTENDANCE STATS:*`,
      `• Present: ${monthlySummary.presentCount} days`,
      `• Absent: ${monthlySummary.absentCount} days`,
      `• Leaves: ${monthlySummary.leaveCount} days`,
      `• Weekly Off (Thu): ${monthlySummary.weeklyOffCount} days`,
      `• Total Work Hours: ${monthlySummary.totalWorkingHours} hrs`,
      `• Overtime: ${monthlySummary.totalOtHours} hrs`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `💰 *MONTHLY SALARY:* ${formatINR(monthlySummary.totalSalaryPaise)}`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `📲 *View live daily sheet in RoomKhata App:*`,
      window.location.origin,
    ];

    const text = lines.join('\n');

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${activeMember.name}'s ${monthLabel} Attendance`,
          text,
        });
        onNotifySuccess('Attendance summary shared successfully!');
        return;
      } catch {
        // Fallback to copy
      }
    }

    const ok = await copyToClipboard(text);
    if (ok) {
      onNotifySuccess('Attendance summary copied to clipboard! You can paste in WhatsApp.');
    } else {
      onNotifyError('Could not copy to clipboard.');
    }
  };

  const handleDownloadSalarySlipPDF = async () => {
    if (!activeMember) return;
    triggerHaptic('medium');
    try {
      const memberRecs = attendanceRecords.filter(
        (r) => r.memberUid === activeMember.uid && r.date.startsWith(selectedYearMonth)
      );

      await exportAttendanceToPDF(
        memberRecs,
        activeMember.name,
        selectedYearMonth,
        room?.name || 'Shared Room',
        monthlySummary,
        roomId || undefined
      );

      triggerHaptic('success');
      onNotifySuccess(`Salary Slip PDF downloaded for ${activeMember.name}!`);
    } catch (err) {
      console.error(err);
      triggerHaptic('error');
      onNotifyError('Failed to generate salary slip PDF.');
    }
  };

  const handleCellClick = (dateStr: string) => {
    if (room?.status === 'closed') {
      onNotifyError('This room is closed. Reopen the room to update attendance.');
      return;
    }
    setModalDate(dateStr);
  };

  // Clean unboxed v2 status readout (zero pill clutter)
  const renderStatusText = (status?: AttendanceStatus, isPast?: boolean, isAutoAbsent?: boolean) => {
    if (!status && isPast) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-500 dark:text-rose-400 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Absent (Auto)</span>
        </span>
      );
    }
    if (!status) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400/70" />
          <span>Unmarked</span>
        </span>
      );
    }
    if (status === 'P') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-sky-400 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Present</span>
        </span>
      );
    }
    if (status === 'A') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Absent{isAutoAbsent ? ' (Auto)' : ''}</span>
        </span>
      );
    }
    if (status === 'L') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap">
          <HelpCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Leave</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-300 whitespace-nowrap">
        <Coffee className="w-3.5 h-3.5 shrink-0" />
        <span>Weekly Off</span>
      </span>
    );
  };

  if (loading && attendanceRecords.length === 0) {
    return <JobAttendanceSkeleton />;
  }

  const monthTitle = new Date(`${selectedYearMonth}-01`).toLocaleString(
    language === 'hi' ? 'hi-IN' : 'default',
    { month: 'long', year: 'numeric' }
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* V2 EXPRESS TOP HEADER + RATES + ACTIONS */}
      <div className="rk-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white flex items-center justify-center shrink-0 shadow-md">
            <Briefcase className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                className={`text-lg sm:text-xl font-extrabold tracking-tight ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                {language === 'hi' ? 'जॉब और शिफ्ट शीट v2' : 'Job & Shifts v2'}
              </h2>
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-sky-400">
                Express Payroll
              </span>
            </div>
            <p className={`text-xs mt-0.5 font-mono tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              8h Base: ₹{salarySettings.standardDailyRatePaise / 100} · OT: ₹{salarySettings.otHourlyRatePaise / 100}/hr · Thu Weekly Off
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleDownloadSalarySlipPDF}
            title="Download Salary Slip PDF"
            className={`ios-glass-tile min-h-[40px] flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              isDark ? 'text-sky-300 hover:bg-blue-500/15' : 'text-blue-700 hover:bg-blue-50'
            }`}
          >
            <FileDown className="w-4 h-4" />
            <span>PDF Slip</span>
          </button>

          <button
            type="button"
            onClick={() => setIsPassbookOpen(true)}
            title="Digital Passbook & Salary Statement"
            className={`ios-glass-tile min-h-[40px] flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              isDark ? 'text-slate-200 hover:bg-white/[0.08]' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-4 h-4 text-amber-500" />
            <span>Passbook</span>
          </button>

          <button
            type="button"
            onClick={handleShareAttendance}
            title="Share Monthly Summary"
            className={`ios-glass-tile min-h-[40px] flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              isDark ? 'text-slate-200 hover:bg-white/[0.08]' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Share2 className="w-4 h-4 text-blue-500" />
            <span className="hidden sm:inline">Share</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSalarySettingsOpen(true)}
            title="Official Shift Price List & OT Rate"
            className={`ios-glass-tile min-h-[40px] flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              isDark ? 'text-slate-200 hover:bg-white/[0.08]' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Settings className="w-4 h-4 text-amber-500" />
            <span>Rates</span>
          </button>
        </div>
      </div>

      {/* EXPRESS TODAY CONSOLE (1-Tap Shift Action without scrolling) */}
      {isTodayInSelectedMonth && canEditActiveMember && (
        <div
          className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isDark
              ? 'bg-gradient-to-r from-[#0F1B35] via-[#101C36] to-[#13192C] border-blue-500/30'
              : 'bg-gradient-to-r from-blue-50 via-white to-amber-50/40 border-blue-200/90 shadow-xs'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 font-black flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs sm:text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {language === 'hi' ? 'आज की शिफ्ट:' : "Today's Shift:"}{' '}
                  <span className="font-mono text-blue-600 dark:text-sky-400">
                    {new Date(todayStr + 'T12:00:00').toLocaleDateString('default', {
                      day: '2-digit',
                      month: 'short',
                      weekday: 'short',
                    })}
                  </span>
                </span>
              </div>
              <p className={`text-xs font-mono tabular-nums mt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {todayRecord
                  ? `${todayRecord.status === 'P' ? `Present · ${todayRecord.workingHours}h` : todayRecord.status} · ${formatINR(
                      todayRecord.totalSalaryPaise
                    )}`
                  : language === 'hi'
                  ? 'अभी तक आज की शिफ्ट दर्ज नहीं है'
                  : 'Not marked yet — tap a shift preset'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={savingDate === todayStr}
              onClick={() => handleExpressShiftSave(todayStr, 8)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                todayRecord?.status === 'P' && todayRecord.workingHours === 8
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : isDark
                  ? 'bg-white/[0.06] hover:bg-blue-500/20 text-sky-300 border border-blue-400/25'
                  : 'bg-white hover:bg-blue-50 text-blue-700 border border-blue-200'
              }`}
            >
              8h Shift
            </button>

            <button
              type="button"
              disabled={savingDate === todayStr}
              onClick={() => handleExpressShiftSave(todayStr, 12)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                todayRecord?.status === 'P' && todayRecord.workingHours === 12
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : isDark
                  ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-400/25'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
              }`}
            >
              12h + OT
            </button>

            <button
              type="button"
              disabled={savingDate === todayStr}
              onClick={(e) => handleQuickMark(todayStr, 'A', e)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                todayRecord?.status === 'A'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : isDark
                  ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/25'
                  : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
              }`}
            >
              Absent
            </button>

            <button
              type="button"
              onClick={() => handleCellClick(todayStr)}
              className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                isDark
                  ? 'bg-white/[0.06] hover:bg-white/[0.1] text-slate-200'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              Custom
            </button>
          </div>
        </div>
      )}

      {/* LIVE SHIFT TIMER WIDGET */}
      {isTodayInSelectedMonth && canEditActiveMember && (
        <div className="rk-card p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                shiftTimer.running
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'bg-blue-500/12 text-blue-600 dark:text-sky-400'
              }`}
            >
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Live Shift Timer
                </span>
                <span className="font-mono font-extrabold text-base sm:text-lg tabular-nums text-blue-600 dark:text-sky-300">
                  {formatDurationHMS(elapsedShiftSec)}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                {elapsedShiftSec >= 60
                  ? `Will log ${roundedTimerHours}h (${formatINR(timerPreviewPay)}) for today`
                  : shiftTimer.running
                  ? 'Timer running — persists even if you switch tabs'
                  : 'Start when your shift begins to log exact hours'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handleToggleShiftTimer}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                shiftTimer.running
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  : 'bg-[#2563EB] hover:bg-blue-500 text-white'
              }`}
            >
              {shiftTimer.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{shiftTimer.running ? 'Pause' : elapsedShiftSec > 0 ? 'Resume' : 'Start Shift'}</span>
            </button>

            {elapsedShiftSec >= 60 && (
              <button
                type="button"
                disabled={savingDate === todayStr}
                onClick={handleLogTimerShift}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all cursor-pointer active:scale-95"
              >
                End &amp; Log ({roundedTimerHours}h)
              </button>
            )}

            {elapsedShiftSec > 0 && (
              <button
                type="button"
                onClick={handleResetShiftTimer}
                aria-label="Reset shift timer"
                title="Reset shift timer"
                className={`min-h-[38px] p-2 rounded-xl border transition-colors cursor-pointer ${
                  isDark
                    ? 'border-white/10 text-slate-400 hover:text-white hover:bg-white/[0.06]'
                    : 'border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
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

      {/* Non-admin viewing someone else notice */}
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
                  ? `${activeMember?.name} की शीट (Read-Only Mode)`
                  : `${activeMember?.name}'s Sheet (Read-Only)`}
              </p>
              <p className="text-[11px] opacity-85">
                {language === 'hi'
                  ? 'आप केवल अपनी शिफ्ट में बदलाव कर सकते हैं।'
                  : 'You can view teammates for transparency; edits are locked to your own sheet.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedMemberUid(currentUser?.uid || '')}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-500 text-white font-bold text-xs cursor-pointer shrink-0"
          >
            {language === 'hi' ? 'मेरी शीट खोलें' : 'Switch to My Sheet'}
          </button>
        </div>
      )}

      {/* UNIFIED PAYROLL SUMMARY + MONTH NAVIGATOR CARD (No nested boxes) */}
      <div className="ios-glass-card rounded-2xl overflow-hidden">
        {/* Month Header & Batch Tools */}
        <div
          className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b ${
            isDark ? 'border-white/[0.08]' : 'border-slate-200/80'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Calendar className="w-5 h-5 text-blue-500 dark:text-sky-400 shrink-0" />
            <div>
              <h3 className={`text-base font-extrabold capitalize ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {monthTitle}
              </h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {activeMember?.name} · {monthDays.length} days · Thursday Weekly Off
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-between sm:justify-end">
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

            {canEditActiveMember && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setBatchPresetHours(8);
                    setIsBatchConfirmOpen(true);
                  }}
                  className={`min-h-[38px] flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    isDark
                      ? 'bg-blue-500/15 hover:bg-blue-500/25 border-blue-400/30 text-sky-300'
                      : 'bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-700'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Fill 8h</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBatchPresetHours(12);
                    setIsBatchConfirmOpen(true);
                  }}
                  className={`min-h-[38px] flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    isDark
                      ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/30 text-amber-300'
                      : 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Fill 12h</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Hairline-Divided 4 Attendance Counters */}
        <div
          className={`grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x ${
            isDark ? 'divide-white/[0.07]' : 'divide-slate-200/80'
          }`}
        >
          <div className="p-3.5 sm:p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Present Days
            </span>
            <span className="text-2xl font-black font-mono tabular-nums text-blue-600 dark:text-sky-400 mt-1 block">
              {monthlySummary.presentCount}
            </span>
          </div>
          <div className="p-3.5 sm:p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Absent Days
            </span>
            <span className="text-2xl font-black font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-1 block">
              {monthlySummary.absentCount}
            </span>
          </div>
          <div className="p-3.5 sm:p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Leave
            </span>
            <span className="text-2xl font-black font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1 block">
              {monthlySummary.leaveCount}
            </span>
          </div>
          <div className="p-3.5 sm:p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Thu Off
            </span>
            <span className="text-2xl font-black font-mono tabular-nums text-indigo-600 dark:text-indigo-300 mt-1 block">
              {monthlySummary.weeklyOffCount}
            </span>
          </div>
        </div>

        {/* Hairline-Divided Bottom Payroll Strip */}
        <div
          className={`p-4 sm:px-5 border-t grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 items-center ${
            isDark
              ? 'border-white/[0.08] bg-[#0B1222]/70'
              : 'border-slate-200/80 bg-slate-50/75'
          }`}
        >
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Hours Tracked
            </span>
            <div className="flex items-baseline gap-2 mt-0.5 font-mono tabular-nums">
              <span className={`text-xl font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {monthlySummary.totalWorkingHours}h
              </span>
              {monthlySummary.totalOtHours > 0 && (
                <span className="text-xs font-bold text-amber-500">
                  incl. {monthlySummary.totalOtHours}h OT
                </span>
              )}
            </div>
          </div>

          <div className="font-mono tabular-nums text-xs space-y-0.5">
            <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
              Regular Pay: <strong>{formatINR(monthlySummary.totalBaseSalaryPaise)}</strong>
            </p>
            <p className="text-amber-600 dark:text-amber-400 font-semibold">
              Overtime Pay: {formatINR(monthlySummary.totalOtSalaryPaise)}
            </p>
          </div>

          <div className="sm:text-right">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-sky-400 block">
              Total Monthly Salary
            </span>
            <span className="text-2xl sm:text-3xl font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400 block">
              {formatINR(monthlySummary.totalSalaryPaise)}
            </span>
          </div>
        </div>
      </div>

      {/* DAILY SHIFT SHEET V2 */}
      <div className="ios-glass-card rounded-2xl overflow-hidden">
        <div
          className={`p-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isDark ? 'border-white/[0.08]' : 'border-slate-200'
          }`}
        >
          <div>
            <h3 className={`font-bold text-sm sm:text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Daily Shift Ledger
            </h3>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Tap any row to edit hours or use 1-tap P / A controls
            </p>
          </div>

          {/* Segmented Table / Cards Toggle */}
          <div className="ios-glass-tile flex items-center gap-1 p-1 rounded-xl text-xs font-semibold self-start sm:self-auto">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setViewMode('table');
              }}
              className={`min-h-[34px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-[#2563EB] text-white font-bold shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setViewMode('cards');
              }}
              className={`min-h-[34px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-[#2563EB] text-white font-bold shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Cards</span>
            </button>
          </div>
        </div>

        {viewMode === 'cards' ? (
          <div className={`divide-y ${isDark ? 'divide-white/[0.06]' : 'divide-slate-200/75'}`}>
            {monthDays.map((day) => {
              const rec = memberAttendanceMap.get(day.dateStr);
              const isThu = day.isThursday;
              const isSaving = savingDate === day.dateStr;
              const isPast = day.dateStr < todayStr;
              const isAutoAbsent = !rec && isPast;
              const isToday = day.dateStr === todayStr;

              return (
                <div
                  key={day.dateStr}
                  onClick={() => handleCellClick(day.dateStr)}
                  className={`p-3.5 sm:px-5 transition-colors cursor-pointer ${
                    isToday
                      ? isDark
                        ? 'bg-blue-500/[0.1] hover:bg-blue-500/[0.15]'
                        : 'bg-blue-50/75 hover:bg-blue-100/60'
                      : isThu
                      ? isDark
                        ? 'bg-indigo-950/25 hover:bg-indigo-950/40'
                        : 'bg-indigo-50/45 hover:bg-indigo-50/80'
                      : isDark
                      ? 'hover:bg-white/[0.03]'
                      : 'hover:bg-slate-50/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    {/* Left Date + Status */}
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center shrink-0 font-mono tabular-nums border ${
                          isToday
                            ? 'bg-[#2563EB] border-[#2563EB] text-white'
                            : isThu
                            ? isDark
                              ? 'bg-indigo-500/15 border-indigo-400/30 text-indigo-300'
                              : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                            : isDark
                            ? 'bg-[#0C1427] border-white/[0.08] text-slate-200'
                            : 'bg-slate-50 border-slate-200 text-slate-800'
                        }`}
                      >
                        <span className="text-sm font-black leading-none">
                          {String(day.dayNum).padStart(2, '0')}
                        </span>
                        <span className="text-[10px] uppercase mt-0.5 opacity-80">{day.dayName}</span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {renderStatusText(rec?.status, isPast, isAutoAbsent)}
                          {isToday && (
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-sky-400">
                              · Today
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs font-mono tabular-nums mt-0.5">
                          <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                            {rec ? `${rec.workingHours}h` : '—'}
                          </span>
                          {rec && rec.otHours > 0 && (
                            <span className="text-amber-500 font-bold">+{rec.otHours}h OT</span>
                          )}
                          <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                            {rec ? formatINR(rec.totalSalaryPaise) : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right Quick Controls */}
                    {canEditActiveMember ? (
                      <div
                        className="flex items-center gap-1.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={(e) => handleQuickMark(day.dateStr, 'P', e)}
                          disabled={isSaving}
                          title="Mark Present / Shift Hours"
                          className={`w-10 h-10 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                            rec?.status === 'P'
                              ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                              : isDark
                              ? 'bg-[#0C1427] text-sky-400 border-white/[0.08] hover:border-sky-400/50'
                              : 'bg-white text-blue-700 border-slate-200 hover:border-blue-400'
                          }`}
                        >
                          {isSaving ? '·' : 'P'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleQuickMark(day.dateStr, 'A', e)}
                          disabled={isSaving}
                          title="Mark Absent (with reason)"
                          className={`w-10 h-10 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                            rec?.status === 'A'
                              ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                              : isDark
                              ? 'bg-[#0C1427] text-rose-400 border-white/[0.08] hover:border-rose-500/50'
                              : 'bg-white text-rose-600 border-slate-200 hover:border-rose-400'
                          }`}
                        >
                          {isSaving ? '·' : 'A'}
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1 shrink-0">
                        <Lock className="w-3 h-3 text-amber-500" />
                        <span>View</span>
                      </span>
                    )}
                  </div>

                  {rec?.note && (
                    <p
                      className={`text-[11px] mt-2 pl-14 truncate ${
                        isDark ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      Note: {rec.note}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto w-full no-scrollbar">
            <table className="w-full text-left text-xs sm:text-sm min-w-[760px]">
              <thead>
                <tr
                  className={`border-b uppercase text-[10px] font-semibold tracking-wider ${
                    isDark
                      ? 'border-white/[0.08] bg-[#0B1222] text-slate-400'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Status &amp; Quick Mark</th>
                  <th className="py-3 px-4">Shift</th>
                  <th className="py-3 px-4">Base Pay</th>
                  <th className="py-3 px-4">OT Hrs</th>
                  <th className="py-3 px-4">OT Pay</th>
                  <th className="py-3 px-4 font-bold text-blue-600 dark:text-sky-400">Total Pay</th>
                  <th className="py-3 px-4">Notes</th>
                  <th className="py-3 px-3 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className={isDark ? 'divide-y divide-white/[0.06]' : 'divide-y divide-slate-100'}>
                {monthDays.map((day) => {
                  const rec = memberAttendanceMap.get(day.dateStr);
                  const isThu = day.isThursday;
                  const isSaving = savingDate === day.dateStr;
                  const isPast = day.dateStr < todayStr;
                  const isAutoAbsent = !rec && isPast;
                  const isToday = day.dateStr === todayStr;

                  return (
                    <tr
                      key={day.dateStr}
                      onClick={() => handleCellClick(day.dateStr)}
                      className={`transition-colors cursor-pointer ${
                        isToday
                          ? isDark
                            ? 'bg-blue-500/[0.1] hover:bg-blue-500/[0.16]'
                            : 'bg-blue-50/75 hover:bg-blue-100/60'
                          : isThu
                          ? isDark
                            ? 'bg-indigo-950/25 hover:bg-indigo-950/40'
                            : 'bg-indigo-50/45 hover:bg-indigo-50/80'
                          : isDark
                          ? 'hover:bg-white/[0.04]'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 sm:py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                        <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {String(day.dayNum).padStart(2, '0')}{' '}
                          {new Date(day.dateStr).toLocaleDateString('default', { month: 'short' })}
                        </span>
                        <span
                          className={`ml-2 text-xs font-sans ${
                            isThu
                              ? 'text-indigo-500 dark:text-indigo-300 font-bold'
                              : isDark
                              ? 'text-slate-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {day.dayName}
                        </span>
                      </td>

                      <td className="py-2.5 sm:py-3 px-4">
                        <div className="flex items-center justify-between gap-2">
                          {renderStatusText(rec?.status, isPast, isAutoAbsent)}

                          {canEditActiveMember && (
                            <div
                              className="flex items-center gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={(e) => handleQuickMark(day.dateStr, 'P', e)}
                                disabled={isSaving}
                                className={`w-7 h-7 rounded-lg font-black text-xs transition-all cursor-pointer border ${
                                  rec?.status === 'P'
                                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                    : isDark
                                    ? 'bg-[#0C1427] text-sky-400 border-white/[0.08] hover:border-sky-400/50'
                                    : 'bg-white text-blue-700 border-slate-200 hover:border-blue-400'
                                }`}
                              >
                                {isSaving ? '·' : 'P'}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleQuickMark(day.dateStr, 'A', e)}
                                disabled={isSaving}
                                className={`w-7 h-7 rounded-lg font-black text-xs transition-all cursor-pointer border ${
                                  rec?.status === 'A'
                                    ? 'bg-rose-600 text-white border-rose-500'
                                    : isDark
                                    ? 'bg-[#0C1427] text-rose-400 border-white/[0.08] hover:border-rose-500/50'
                                    : 'bg-white text-rose-600 border-slate-200 hover:border-rose-400'
                                }`}
                              >
                                {isSaving ? '·' : 'A'}
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className={`py-2.5 sm:py-3 px-4 font-mono tabular-nums font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {rec ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {rec.workingHours}h
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>

                      <td className={`py-2.5 sm:py-3 px-4 font-mono tabular-nums ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        {rec ? formatINR(rec.baseSalaryPaise) : '—'}
                      </td>

                      <td className="py-2.5 sm:py-3 px-4 font-mono tabular-nums text-amber-500 font-semibold">
                        {rec && rec.otHours > 0 ? `${rec.otHours}h` : '—'}
                      </td>

                      <td className="py-2.5 sm:py-3 px-4 font-mono tabular-nums text-amber-500 font-semibold">
                        {rec && rec.otSalaryPaise > 0 ? formatINR(rec.otSalaryPaise) : '—'}
                      </td>

                      <td className="py-2.5 sm:py-3 px-4 font-mono tabular-nums font-extrabold text-emerald-600 dark:text-emerald-400">
                        {rec ? formatINR(rec.totalSalaryPaise) : '—'}
                      </td>

                      <td className={`py-2.5 sm:py-3 px-4 text-xs truncate max-w-[150px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        {rec?.note || '—'}
                      </td>

                      <td className="py-2.5 sm:py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCellClick(day.dateStr);
                          }}
                          className="p-1.5 text-slate-400 hover:text-blue-500 transition-colors cursor-pointer"
                          title={canEditActiveMember ? 'Edit Shift / Notes' : 'View Shift Details'}
                        >
                          {canEditActiveMember ? (
                            <Edit2 className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Shift Hours Selection Modal (12h, 8h, Custom & Thursday OT Rule) */}
      {shiftModalDate && activeMember && (
        <ShiftHoursModal
          isOpen={Boolean(shiftModalDate)}
          onClose={() => setShiftModalDate(null)}
          dateStr={shiftModalDate}
          memberName={activeMember.name}
          initialHours={memberAttendanceMap.get(shiftModalDate)?.workingHours || 8}
          onConfirm={handleShiftModalConfirm}
        />
      )}

      {/* Compulsory Absent Reason Modal */}
      {absentModalDate && activeMember && (
        <AbsentReasonModal
          isOpen={Boolean(absentModalDate)}
          onClose={() => setAbsentModalDate(null)}
          dateStr={absentModalDate}
          memberName={activeMember.name}
          contextType="job"
          onConfirm={handleAbsentConfirm}
        />
      )}

      {/* Attendance Modal (For 12h shifts, Leave, Custom hours, Notes) */}
      {modalDate && activeMember && (
        <AttendanceModal
          isOpen={Boolean(modalDate)}
          onClose={() => setModalDate(null)}
          dateStr={modalDate}
          member={activeMember}
          currentRecord={memberAttendanceMap.get(modalDate)}
          onSuccess={(msg) => onNotifySuccess(msg)}
          onError={(err) => onNotifyError(err)}
        />
      )}

      {/* Salary Settings Modal */}
      <SalarySettingsModal
        isOpen={isSalarySettingsOpen}
        onClose={() => setIsSalarySettingsOpen(false)}
        onSuccess={(msg) => onNotifySuccess(msg)}
        onError={(err) => onNotifyError(err)}
      />

      {/* Batch Auto-Fill Confirmation Modal */}
      <ConfirmModal
        isOpen={isBatchConfirmOpen}
        title={`Auto-fill Month with ${batchPresetHours}h shifts?`}
        message={`This will mark every day of ${selectedYearMonth} as Present (${batchPresetHours}h shift) for ${activeMember?.name}, with all Thursdays set to Weekly Off.`}
        confirmText={`Yes, Fill ${batchPresetHours}h Shifts`}
        isDestructive={false}
        isLoading={isBatchRunning}
        onConfirm={handleBatchFillConfirm}
        onCancel={() => setIsBatchConfirmOpen(false)}
      />

      {/* In-App Personal Passbook & Statement Modal */}
      {isPassbookOpen && (
        <PersonalStatementModal
          isOpen={isPassbookOpen}
          onClose={() => setIsPassbookOpen(false)}
          initialMemberUid={activeMember?.uid}
          onNotifySuccess={onNotifySuccess}
          onNotifyError={onNotifyError}
        />
      )}
    </div>
  );
};
