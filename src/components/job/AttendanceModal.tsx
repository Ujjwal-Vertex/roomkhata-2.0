import React, { useState, useEffect, useMemo } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { attendanceService } from '../../services/attendanceService';
import { AttendanceRecord, AttendanceStatus, RoomMember } from '../../types';
import { calculateDailySalary } from '../../lib/salary';
import { formatINR } from '../../lib/currency';
import {
  X,
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  HelpCircle,
  Coffee,
  AlertCircle,
  Info,
  Lock,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  dateStr: string;
  member: RoomMember;
  currentRecord?: AttendanceRecord;
  onSuccess: (msg: string) => void;
  onError: (err: string) => void;
}

export const AttendanceModal: React.FC<Props> = ({
  isOpen,
  onClose,
  dateStr,
  member,
  currentRecord,
  onSuccess,
  onError,
}) => {
  const { roomId, room, salarySettings, isAdmin } = useRoom();
  const { currentUser } = useAuth();

  const [status, setStatus] = useState<AttendanceStatus>('P');
  const [workingHours, setWorkingHours] = useState('8');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Check if date is Thursday (Weekly Off)
  const isThursday = useMemo(() => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    return d.getDay() === 4;
  }, [dateStr]);

  // Initial populate
  useEffect(() => {
    if (currentRecord) {
      setStatus(currentRecord.status);
      setWorkingHours(currentRecord.workingHours.toString());
      setNote(currentRecord.note || '');
    } else {
      const todayStr = new Date().toISOString().split('T')[0];
      const isPastDay = Boolean(dateStr && dateStr < todayStr);

      if (isThursday) {
        setStatus('WO');
        setWorkingHours('0');
        setNote('Thursday Weekly Off');
      } else if (isPastDay) {
        setStatus('A');
        setWorkingHours('0');
        setNote('Auto-marked Absent (Day ended)');
      } else {
        setStatus('P');
        setWorkingHours('8');
        setNote('');
      }
    }
  }, [currentRecord, isThursday, isOpen, dateStr]);

  // Permission: Member can only edit their own attendance. Admin can manage all.
  const canEdit = (isAdmin || member.uid === currentUser?.uid) && room?.status !== 'closed';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId || !currentUser) return;
    if (!canEdit) {
      onError('You can only edit your own personal attendance.');
      return;
    }

    if (status === 'A' && !note.trim()) {
      onError('अनुपस्थिति का कारण अनिवार्य (Compulsory) है! कृपया कारण भरें।');
      return;
    }

    setSubmitting(true);

    try {
      const hoursNum = parseFloat(workingHours) || 0;
      const calc = calculateDailySalary(status, hoursNum, salarySettings, isThursday);

      const record: AttendanceRecord = {
        id: `${dateStr}_${member.uid}`,
        date: dateStr,
        memberUid: member.uid,
        memberName: member.name,
        status,
        workingHours: hoursNum,
        otHours: calc.otHours,
        baseSalaryPaise: calc.baseSalaryPaise,
        otSalaryPaise: calc.otSalaryPaise,
        totalSalaryPaise: calc.totalSalaryPaise,
        note: note.trim() || (status === 'WO' ? 'Weekly Off' : `${hoursNum}h Shift`),
        updatedAt: new Date().toISOString(),
        updatedByUid: currentUser.uid,
      };

      await attendanceService.saveAttendance(roomId, record);
      onSuccess(`Attendance recorded for ${member.name} (${dateStr})`);
      onClose();
    } catch (err: any) {
      console.error('Save attendance error:', err);
      onError(err.message || 'Failed to save attendance');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = (newStatus: AttendanceStatus) => {
    if (!canEdit) return;
    setStatus(newStatus);
    if (newStatus === 'WO' || newStatus === 'A' || newStatus === 'L') {
      setWorkingHours('0');
      if (newStatus === 'WO') setNote('Thursday Weekly Off');
      else if (newStatus === 'A') setNote('Absent');
      else if (newStatus === 'L') setNote('Approved Leave');
    } else if (newStatus === 'P' && (workingHours === '0' || !workingHours)) {
      setWorkingHours('8');
      setNote('8h Shift');
    }
  };

  const hoursNum = parseFloat(workingHours) || 0;
  const salaryCalc = calculateDailySalary(status, hoursNum, salarySettings, isThursday);

  const formattedDate = useMemo(() => {
    if (!dateStr) return '';
    const dateObj = new Date(dateStr);
    return dateObj.toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, [dateStr]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm overflow-y-auto animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-5 sm:p-7 shadow-2xl relative my-auto animate-scale-up">
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <span>{member.name}</span>
                {!canEdit && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                    Read-Only
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-400 font-mono">{formattedDate}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Read-Only Notice when viewing another member */}
        {!canEdit && (
          <div className="mt-3.5 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <span className="font-bold">Read-Only Mode (केवल देखने के लिए):</span>
              <p className="text-[11px] text-slate-300 mt-0.5">
                आप <strong>{member.name}</strong> की हाजिरी देख रहे हैं। रूममेट्स केवल अपनी व्यक्तिगत हाजिरी ही एडिट कर सकते हैं।
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          {/* Status Selection Buttons */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-2">
              Attendance Status
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => handleStatusChange('P')}
                className={`flex flex-col items-center justify-center p-2.5 rounded-2xl border text-xs font-bold transition-all ${
                  status === 'P'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 ring-1 ring-emerald-500/50'
                    : 'bg-slate-800/40 border-slate-700 text-slate-400 hover:bg-slate-800'
                } disabled:cursor-not-allowed`}
              >
                <CheckCircle className="w-4 h-4 mb-1" />
                <span>Present</span>
              </button>

              <button
                type="button"
                disabled={!canEdit}
                onClick={() => handleStatusChange('A')}
                className={`flex flex-col items-center justify-center p-2.5 rounded-2xl border text-xs font-bold transition-all ${
                  status === 'A'
                    ? 'bg-rose-500/20 border-rose-500 text-rose-400 ring-1 ring-rose-500/50'
                    : 'bg-slate-800/40 border-slate-700 text-slate-400 hover:bg-slate-800'
                } disabled:cursor-not-allowed`}
              >
                <XCircle className="w-4 h-4 mb-1" />
                <span>Absent</span>
              </button>

              <button
                type="button"
                disabled={!canEdit}
                onClick={() => handleStatusChange('L')}
                className={`flex flex-col items-center justify-center p-2.5 rounded-2xl border text-xs font-bold transition-all ${
                  status === 'L'
                    ? 'bg-amber-500/20 border-amber-500 text-amber-400 ring-1 ring-amber-500/50'
                    : 'bg-slate-800/40 border-slate-700 text-slate-400 hover:bg-slate-800'
                } disabled:cursor-not-allowed`}
              >
                <HelpCircle className="w-4 h-4 mb-1" />
                <span>Leave</span>
              </button>

              <button
                type="button"
                disabled={!canEdit}
                onClick={() => handleStatusChange('WO')}
                className={`flex flex-col items-center justify-center p-2.5 rounded-2xl border text-xs font-bold transition-all ${
                  status === 'WO'
                    ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300 ring-1 ring-cyan-500/50'
                    : 'bg-slate-800/40 border-slate-700 text-slate-400 hover:bg-slate-800'
                } disabled:cursor-not-allowed`}
              >
                <Coffee className="w-4 h-4 mb-1" />
                <span>Off (Thu)</span>
              </button>
            </div>
          </div>

          {/* Shift Hours Selection (When Present) */}
          {status === 'P' && (
            <div className="space-y-3 pt-1">
              <label className="block text-xs font-semibold text-slate-300">
                Shift Type & Hours
              </label>

              {/* 8hr & 12hr prominent options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* 8 Hours Option */}
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setWorkingHours('8')}
                  className={`p-3 rounded-2xl border text-left transition-all ${
                    workingHours === '8'
                      ? 'bg-indigo-600/20 border-indigo-500 text-white ring-1 ring-indigo-400'
                      : 'bg-slate-800/50 border-slate-700/70 text-slate-300 hover:bg-slate-800'
                  } disabled:cursor-not-allowed`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">8hr Regular</span>
                    <span className="font-mono text-xs font-bold text-indigo-300">
                      ₹{salarySettings.standardDailyRatePaise / 100}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Standard shift (8h base, 0h OT)
                  </p>
                </button>

                {/* 12 Hours Option */}
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setWorkingHours('12')}
                  className={`p-3 rounded-2xl border text-left transition-all ${
                    workingHours === '12'
                      ? 'bg-amber-600/20 border-amber-500 text-white ring-1 ring-amber-400'
                      : 'bg-slate-800/50 border-slate-700/70 text-slate-300 hover:bg-slate-800'
                  } disabled:cursor-not-allowed`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">12hr Shift</span>
                    <span className="font-mono text-xs font-bold text-amber-300">
                      ₹{salarySettings.extendedDailyRatePaise / 100}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    8h shift + 4h OT @ ₹{salarySettings.otHourlyRatePaise / 100}/hr
                  </p>
                </button>
              </div>

              {/* Custom Hours Input */}
              <div className="pt-1">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-400">
                    Total Hours Worked:
                  </label>
                  <span className="text-xs font-mono font-bold text-indigo-300">
                    {hoursNum} Hours
                  </span>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                    <Clock className="w-4 h-4" />
                  </div>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="24"
                    disabled={!canEdit}
                    value={workingHours}
                    onChange={(e) => setWorkingHours(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-slate-800/80 border border-slate-700 rounded-xl text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-80"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Salary Breakdown (100% Transparent to All Members) */}
          {status === 'P' && (
            <div className="p-3.5 rounded-2xl bg-slate-800/70 border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">Calculated Payout</span>
                <span className="text-indigo-400 font-mono text-[11px]">
                  Base: 8h = ₹{salarySettings.standardDailyRatePaise / 100}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-slate-900/70 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Regular Pay (8h):</span>
                  <span className="font-mono font-bold text-slate-100 text-sm">
                    {formatINR(salaryCalc.baseSalaryPaise)}
                  </span>
                </div>
                <div className="bg-slate-900/70 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">
                    OT Pay ({salaryCalc.otHours}h × ₹{salarySettings.otHourlyRatePaise / 100}/hr):
                  </span>
                  <span className="font-mono font-bold text-amber-400 text-sm">
                    {formatINR(salaryCalc.otSalaryPaise)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-700/70">
                <span className="text-xs font-bold text-slate-300">Total Day Earnings:</span>
                <span className="text-lg font-extrabold text-emerald-400 font-mono">
                  {formatINR(salaryCalc.totalSalaryPaise)}
                </span>
              </div>
            </div>
          )}

          {/* Note Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Shift Note (Optional)
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. 12hr shift, Thursday off"
              className="w-full px-3.5 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-80"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors"
            >
              {canEdit ? 'Cancel' : 'Close'}
            </button>
            {canEdit && (
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-lg shadow-indigo-600/30 flex items-center gap-2 disabled:opacity-50 transition-all"
              >
                {submitting && (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                )}
                Save Attendance
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
