import React, { useState, useEffect } from 'react';
import { useRoom } from '../../context/RoomContext';
import { SalarySettings } from '../../types';
import { attendanceService } from '../../services/attendanceService';
import { rupeesToPaise } from '../../lib/currency';
import { Settings, X, Info, ShieldCheck } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (err: string) => void;
}

export const SalarySettingsModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSuccess,
  onError,
}) => {
  const { roomId, salarySettings, isAdmin } = useRoom();

  const [standardHours, setStandardHours] = useState(
    (salarySettings.standardHours || 8).toString()
  );
  const [standardDailyRate, setStandardDailyRate] = useState(
    ((salarySettings.standardDailyRatePaise || 70000) / 100).toString()
  );
  const [extendedHours, setExtendedHours] = useState(
    (salarySettings.extendedHours || 12).toString()
  );
  const [extendedDailyRate, setExtendedDailyRate] = useState(
    ((salarySettings.extendedDailyRatePaise || 101600) / 100).toString()
  );
  const [otHourlyRate, setOtHourlyRate] = useState(
    ((salarySettings.otHourlyRatePaise || 7900) / 100).toString()
  );
  const [thursdayOtRate, setThursdayOtRate] = useState(
    ((salarySettings.thursdayOtHourlyRatePaise || salarySettings.otHourlyRatePaise || 7900) / 100).toString()
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setStandardHours((salarySettings.standardHours || 8).toString());
    setStandardDailyRate(((salarySettings.standardDailyRatePaise || 70000) / 100).toString());
    setExtendedHours((salarySettings.extendedHours || 12).toString());
    setExtendedDailyRate(((salarySettings.extendedDailyRatePaise || 101600) / 100).toString());
    setOtHourlyRate(((salarySettings.otHourlyRatePaise || 7900) / 100).toString());
    setThursdayOtRate(((salarySettings.thursdayOtHourlyRatePaise || salarySettings.otHourlyRatePaise || 7900) / 100).toString());
  }, [salarySettings, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId) return;
    if (!isAdmin) {
      onClose();
      return;
    }
    setSubmitting(true);

    try {
      const stdRatePaise = rupeesToPaise(standardDailyRate) || 70000;
      const otRatePaise = rupeesToPaise(otHourlyRate) || 7900;
      const extRatePaise = rupeesToPaise(extendedDailyRate) || 101600;
      const thuRatePaise = rupeesToPaise(thursdayOtRate) || 7900;

      const updated: SalarySettings = {
        standardHours: parseFloat(standardHours) || 8,
        standardDailyRatePaise: stdRatePaise,
        extendedHours: parseFloat(extendedHours) || 12,
        extendedDailyRatePaise: extRatePaise,
        otHourlyRatePaise: otRatePaise,
        thursdayOtHourlyRatePaise: thuRatePaise,
        referenceMonthlySalaryPaise: stdRatePaise * 30,
      };

      await attendanceService.updateSalarySettings(roomId, updated);
      onSuccess('Salary settings updated successfully!');
      onClose();
    } catch (err: any) {
      console.error('Update salary settings error:', err);
      onError(err.message || 'Failed to update salary settings');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm overflow-y-auto animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg p-5 sm:p-7 shadow-2xl relative my-auto animate-scale-up">
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white">
                Official Shift Rates & Price List
              </h3>
              <p className="text-xs text-slate-400">
                {isAdmin ? 'Admin: Configure shift pays and OT rate' : 'Official rates visible to all members (Transparent)'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Informational banner */}
        <div className="my-4 p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-start gap-2.5 text-xs text-indigo-300">
          <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-indigo-400" />
          <span>
            {isAdmin
              ? 'These rates automatically calculate all members daily shift pay and overtime earnings.'
              : 'These official rates apply equally to all members. Rates are transparent and managed by the Room Admin.'}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 8 Hours Standard Shift */}
          <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/70 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-white">1. Standard 8-Hour Shift</span>
              <span className="text-xs font-mono font-bold text-emerald-400">
                ₹{standardDailyRate}/day
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Shift Duration (Hours)
                </label>
                <input
                  type="number"
                  step="0.5"
                  disabled={!isAdmin}
                  value={standardHours}
                  onChange={(e) => setStandardHours(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-sm disabled:opacity-80"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Standard Shift Pay (₹)
                </label>
                <input
                  type="number"
                  step="1"
                  disabled={!isAdmin}
                  value={standardDailyRate}
                  onChange={(e) => setStandardDailyRate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-sm disabled:opacity-80"
                />
              </div>
            </div>
          </div>

          {/* 12 Hours Extended Shift */}
          <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/70 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-white">2. Extended 12-Hour Shift</span>
              <span className="text-xs font-mono font-bold text-amber-400">
                ₹{extendedDailyRate}/day
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Shift Duration (Hours)
                </label>
                <input
                  type="number"
                  step="0.5"
                  disabled={!isAdmin}
                  value={extendedHours}
                  onChange={(e) => setExtendedHours(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-sm disabled:opacity-80"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  12hr Shift Pay (₹)
                </label>
                <input
                  type="number"
                  step="1"
                  disabled={!isAdmin}
                  value={extendedDailyRate}
                  onChange={(e) => setExtendedDailyRate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-sm disabled:opacity-80"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              Calculation: 8h base (₹{standardDailyRate}) + 4h OT @ ₹{otHourlyRate}/hr = ₹{extendedDailyRate}
            </p>
          </div>

          {/* Overtime (OT) Hourly Rate */}
          <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/70 space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-200">
                3. Overtime (OT) Rate per Hour
              </label>
              <span className="text-xs font-mono font-bold text-amber-400">
                ₹{otHourlyRate}/hr
              </span>
            </div>
            <input
              type="number"
              step="1"
              disabled={!isAdmin}
              value={otHourlyRate}
              onChange={(e) => setOtHourlyRate(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-sm disabled:opacity-80"
            />
            <p className="text-[11px] text-slate-400">
              Applied automatically for any hours worked beyond 8 hours on standard days.
            </p>
          </div>

          {/* Thursday Special Overtime (OT) Hourly Rate */}
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-amber-200">
                4. Thursday Special Overtime (OT) Rate
              </label>
              <span className="text-xs font-mono font-bold text-amber-300">
                ₹{thursdayOtRate}/hr
              </span>
            </div>
            <input
              type="number"
              step="1"
              disabled={!isAdmin}
              value={thursdayOtRate}
              onChange={(e) => setThursdayOtRate(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-900 border border-amber-500/50 rounded-xl text-white font-mono text-sm disabled:opacity-80 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <p className="text-[11px] text-amber-200/80">
              ⚡ All hours worked on Thursday (weekly off) count 100% at this Overtime rate.
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors"
            >
              {isAdmin ? 'Cancel' : 'Close'}
            </button>
            {isAdmin && (
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-amber-600 hover:bg-amber-500 rounded-xl shadow-lg shadow-amber-600/30 flex items-center gap-2 disabled:opacity-50 transition-all"
              >
                {submitting && (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                )}
                Save Rates
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
