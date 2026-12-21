import React, { useState, useMemo } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import { calculateDailySalary } from '../../lib/salary';
import { formatINR } from '../../lib/currency';
import {
  Clock,
  Zap,
  CheckCircle2,
  X,
  Calendar,
  Edit2,
  Check,
  Briefcase,
  HelpCircle,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  dateStr: string;
  memberName: string;
  initialHours?: number;
  onConfirm: (hours: number, note?: string, customOtRatePaise?: number, isThursdayOT?: boolean) => Promise<void>;
}

export const ShiftHoursModal: React.FC<Props> = ({
  isOpen,
  onClose,
  dateStr,
  memberName,
  initialHours = 8,
  onConfirm,
}) => {
  const { salarySettings } = useRoom();
  const { language } = useLanguage();
  const { isDark } = useTheme();

  const [selectedPreset, setSelectedPreset] = useState<'8' | '12' | 'custom'>('12');
  const [customHours, setCustomHours] = useState('10');
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Thursday Shift Choice: "OT wala" vs "Regular wala"
  const [thursdayShiftType, setThursdayShiftType] = useState<'ot' | 'regular'>('ot');

  // Editable Thursday OT Rate (default from settings or ₹79/hr)
  const defaultThursdayRate = (salarySettings.thursdayOtHourlyRatePaise || salarySettings.otHourlyRatePaise || 7900) / 100;
  const [thursdayRateStr, setThursdayRateStr] = useState<string>(defaultThursdayRate.toString());
  const [isEditingRate, setIsEditingRate] = useState(false);

  // Check if date is Thursday (0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu)
  const isThursday = useMemo(() => {
    if (!dateStr) return false;
    const parts = dateStr.split('-');
    if (parts.length !== 3) return false;
    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    return d.getDay() === 4;
  }, [dateStr]);

  const effectiveHours = useMemo(() => {
    if (selectedPreset === '8') return 8;
    if (selectedPreset === '12') return 12;
    const val = parseFloat(customHours);
    return isNaN(val) ? 0 : Math.max(0, Math.min(24, val));
  }, [selectedPreset, customHours]);

  const parsedRate = useMemo(() => {
    const val = parseFloat(thursdayRateStr);
    return isNaN(val) || val <= 0 ? defaultThursdayRate : val;
  }, [thursdayRateStr, defaultThursdayRate]);

  // Is this shift counted as 100% Thursday OT?
  const isThursdayOTMode = isThursday && thursdayShiftType === 'ot';

  // Live calculation based on OT vs Regular choice
  const calculation = useMemo(() => {
    return calculateDailySalary(
      'P',
      effectiveHours,
      salarySettings,
      isThursdayOTMode,
      parsedRate * 100
    );
  }, [effectiveHours, salarySettings, isThursdayOTMode, parsedRate]);

  // Regular alternative calculation for preview
  const regularCalculation = useMemo(() => {
    return calculateDailySalary('P', effectiveHours, salarySettings, false);
  }, [effectiveHours, salarySettings]);

  // OT alternative calculation for preview
  const otCalculation = useMemo(() => {
    return calculateDailySalary('P', effectiveHours, salarySettings, true, parsedRate * 100);
  }, [effectiveHours, salarySettings, parsedRate]);

  if (!isOpen) return null;

  const formattedDate = new Date(dateStr + 'T12:00:00').toLocaleDateString(
    language === 'hi' ? 'hi-IN' : 'en-IN',
    { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (effectiveHours <= 0) return;
    setIsSubmitting(true);
    triggerHaptic('medium');
    try {
      const shiftNote = note.trim()
        ? note.trim()
        : isThursday
        ? thursdayShiftType === 'ot'
          ? `Thursday OT (${effectiveHours}h @ ₹${parsedRate}/hr)`
          : `Thursday Regular (${effectiveHours}h Shift)`
        : `${effectiveHours}h Shift`;

      await onConfirm(effectiveHours, shiftNote, parsedRate * 100, isThursdayOTMode);
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div
        className={`w-full max-w-md rounded-3xl p-5 sm:p-6 shadow-2xl relative border my-auto animate-scale-up ${
          isDark
            ? 'bg-slate-900 border-white/10 text-white'
            : 'bg-white border-blue-100 text-slate-900'
        }`}
      >
        {/* Top Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center font-bold">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base">
                {language === 'hi' ? 'कितने घंटे काम किया?' : 'Select Working Hours'}
              </h3>
              <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                <Calendar className="w-3 h-3 text-indigo-400" />
                <span>{formattedDate}</span> • <span className="font-semibold text-slate-300">{memberName}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Thursday Special Shift Type Question (OT wala ya Regular wala) */}
        {isThursday && (
          <div className="mt-4 p-4 rounded-2xl bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-500/15 border border-amber-500/35 text-amber-200 space-y-3">
            <div className="flex items-start gap-2.5">
              <Zap className="w-5 h-5 text-amber-400 shrink-0 mt-0.5 animate-pulse" />
              <div>
                <h4 className="text-xs font-black uppercase tracking-wide text-amber-300">
                  {language === 'hi' ? '⚡ गुरुवार शिफ्ट का प्रकार चुनें' : '⚡ Select Thursday Shift Type'}
                </h4>
                <p className="text-[11px] text-amber-200/90 mt-0.5 leading-relaxed">
                  {language === 'hi'
                    ? 'यह काम OT (Overtime) वाला था या रेगुलर ड्यूटी?'
                    : 'Was this shift 100% Overtime (OT) or Regular Duty?'}
                </p>
              </div>
            </div>

            {/* Choice: OT wala ya Regular wala */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              {/* Option A: OT wala */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setThursdayShiftType('ot');
                }}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative ${
                  thursdayShiftType === 'ot'
                    ? 'bg-amber-500/30 border-amber-400 text-white shadow-md ring-2 ring-amber-400/30'
                    : 'bg-slate-900/60 border-amber-500/20 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-extrabold flex items-center gap-1 text-amber-300">
                    <Zap className="w-3.5 h-3.5" />
                    <span>OT वाला ({effectiveHours}h)</span>
                  </span>
                  {thursdayShiftType === 'ot' && (
                    <Check className="w-3.5 h-3.5 text-amber-400" />
                  )}
                </div>
                <p className="text-[10px] text-slate-300 line-clamp-1">
                  100% OT @ ₹{parsedRate}/hr
                </p>
                <p className="text-xs font-mono font-black text-emerald-400 mt-1">
                  {formatINR(otCalculation.totalSalaryPaise)}
                </p>
              </button>

              {/* Option B: Regular wala */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setThursdayShiftType('regular');
                }}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative ${
                  thursdayShiftType === 'regular'
                    ? 'bg-indigo-500/30 border-indigo-400 text-white shadow-md ring-2 ring-indigo-400/30'
                    : 'bg-slate-900/60 border-amber-500/20 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-extrabold flex items-center gap-1 text-indigo-300">
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>रेगुलर ({effectiveHours}h)</span>
                  </span>
                  {thursdayShiftType === 'regular' && (
                    <Check className="w-3.5 h-3.5 text-indigo-400" />
                  )}
                </div>
                <p className="text-[10px] text-slate-300 line-clamp-1">
                  8h Base + Extra OT
                </p>
                <p className="text-xs font-mono font-black text-emerald-400 mt-1">
                  {formatINR(regularCalculation.totalSalaryPaise)}
                </p>
              </button>
            </div>

            {/* Editable Rate Pod if OT wala is selected */}
            {thursdayShiftType === 'ot' && (
              <div className="pt-2 border-t border-amber-500/25 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-amber-300">
                  {language === 'hi' ? 'गुरुवार OT दर:' : 'Thursday OT Rate:'}
                </span>

                {isEditingRate ? (
                  <div className="flex items-center gap-1.5 animate-scale-up">
                    <span className="text-xs font-bold text-amber-400">₹</span>
                    <input
                      type="number"
                      min="1"
                      max="2000"
                      step="1"
                      value={thursdayRateStr}
                      onChange={(e) => setThursdayRateStr(e.target.value)}
                      className="w-20 py-1 px-2 rounded-lg bg-slate-900 border border-amber-400 text-white font-mono font-bold text-xs text-center focus:outline-none focus:ring-2 focus:ring-amber-400"
                      autoFocus
                    />
                    <span className="text-[11px] text-slate-400">/hr</span>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        setIsEditingRate(false);
                      }}
                      className="p-1 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30 cursor-pointer"
                      title="Done"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-extrabold text-amber-300 px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/30">
                      ₹{parsedRate} / hr
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setIsEditingRate(true);
                      }}
                      className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-800 text-amber-300 hover:text-white hover:bg-slate-700 border border-amber-500/30 flex items-center gap-1 transition-all cursor-pointer"
                    >
                      <Edit2 className="w-2.5 h-2.5" />
                      <span>{language === 'hi' ? 'रेट बदलें' : 'Edit Rate'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Preset Buttons (12h, 8h, Custom) */}
          <div>
            <label className="text-xs font-bold text-slate-400 block mb-2">
              {language === 'hi' ? 'काम किए गए कुल घंटे चुनें:' : 'Choose Shift Duration:'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {/* 12 Hours Option */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setSelectedPreset('12');
                }}
                className={`py-3 px-2 rounded-2xl border text-center transition-all cursor-pointer ${
                  selectedPreset === '12'
                    ? 'bg-gradient-to-br from-indigo-600 to-blue-600 text-white border-indigo-400 shadow-lg shadow-indigo-600/30 font-black scale-102'
                    : isDark
                    ? 'bg-slate-800/80 text-slate-300 border-white/10 hover:border-slate-600'
                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:border-blue-300'
                }`}
              >
                <span className="text-sm font-extrabold block">12 Hours</span>
                <span className="text-[10px] opacity-80 block mt-0.5">
                  {language === 'hi' ? '12 घंटे शिफ्ट' : 'Double / 12h'}
                </span>
              </button>

              {/* 8 Hours Option */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setSelectedPreset('8');
                }}
                className={`py-3 px-2 rounded-2xl border text-center transition-all cursor-pointer ${
                  selectedPreset === '8'
                    ? 'bg-gradient-to-br from-indigo-600 to-blue-600 text-white border-indigo-400 shadow-lg shadow-indigo-600/30 font-black scale-102'
                    : isDark
                    ? 'bg-slate-800/80 text-slate-300 border-white/10 hover:border-slate-600'
                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:border-blue-300'
                }`}
              >
                <span className="text-sm font-extrabold block">8 Hours</span>
                <span className="text-[10px] opacity-80 block mt-0.5">
                  {language === 'hi' ? '8 घंटे शिफ्ट' : 'Standard 8h'}
                </span>
              </button>

              {/* Custom Hours Option */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setSelectedPreset('custom');
                }}
                className={`py-3 px-2 rounded-2xl border text-center transition-all cursor-pointer ${
                  selectedPreset === 'custom'
                    ? 'bg-gradient-to-br from-indigo-600 to-blue-600 text-white border-indigo-400 shadow-lg shadow-indigo-600/30 font-black scale-102'
                    : isDark
                    ? 'bg-slate-800/80 text-slate-300 border-white/10 hover:border-slate-600'
                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:border-blue-300'
                }`}
              >
                <span className="text-sm font-extrabold block">Custom</span>
                <span className="text-[10px] opacity-80 block mt-0.5">
                  {language === 'hi' ? 'कस्टम घंटे' : 'Other Hours'}
                </span>
              </button>
            </div>
          </div>

          {/* Custom Hours Input if selected */}
          {selectedPreset === 'custom' && (
            <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 space-y-2 animate-scale-up">
              <label className="text-xs font-bold text-indigo-300 block">
                {language === 'hi' ? 'काम किए गए कुल घंटे भरें (Hours worked):' : 'Enter exact hours worked:'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="24"
                  value={customHours}
                  onChange={(e) => setCustomHours(e.target.value)}
                  placeholder="e.g. 10 or 14"
                  className={`flex-1 py-2 px-3 rounded-xl border text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-blue-200 text-slate-900'
                  }`}
                  autoFocus
                />
                <span className="text-xs font-bold text-slate-400">Hours (घंटे)</span>
              </div>
            </div>
          )}

          {/* Live Pay Calculation Breakdown Card */}
          <div
            className={`p-3.5 rounded-2xl border transition-all ${
              isDark ? 'bg-slate-800/70 border-white/10' : 'bg-blue-50/80 border-blue-200'
            }`}
          >
            <div className="flex items-center justify-between text-xs mb-2 pb-2 border-b border-white/10">
              <span className="font-bold text-slate-400">
                {language === 'hi' ? 'हिसाब का विवरण (Calculation):' : 'Pay Calculation:'}
              </span>
              <span className="font-mono font-bold text-indigo-400">
                {effectiveHours} hrs {isThursday ? `(${thursdayShiftType === 'ot' ? 'OT Mode' : 'Regular Mode'})` : ''}
              </span>
            </div>

            {isThursdayOTMode ? (
              /* Thursday 100% OT Pay Details */
              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between text-amber-300">
                  <span>⚡ 100% Overtime (OT @ ₹{parsedRate}/hr):</span>
                  <span className="font-mono font-bold">{effectiveHours}h × ₹{parsedRate}</span>
                </div>
                <div className="flex items-center justify-between text-sm font-extrabold text-emerald-400 pt-1 border-t border-white/10 mt-1">
                  <span>{language === 'hi' ? 'कुल गुरुवार OT वेतन:' : 'Total Thursday OT Pay:'}</span>
                  <span className="font-mono text-base">{formatINR(calculation.totalSalaryPaise)}</span>
                </div>
              </div>
            ) : (
              /* Standard / Regular Day Pay Details */
              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between text-slate-300">
                  <span>Regular Shift ({calculation.regularHours}h):</span>
                  <span className="font-mono font-semibold">{formatINR(calculation.baseSalaryPaise)}</span>
                </div>
                {calculation.otHours > 0 && (
                  <div className="flex items-center justify-between text-amber-400">
                    <span>Overtime ({calculation.otHours}h @ ₹{(salarySettings.otHourlyRatePaise || 7900)/100}/hr):</span>
                    <span className="font-mono font-semibold">{formatINR(calculation.otSalaryPaise)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-sm font-extrabold text-emerald-400 pt-1 border-t border-white/10 mt-1">
                  <span>{language === 'hi' ? 'कुल दिन का वेतन:' : 'Total Day Pay:'}</span>
                  <span className="font-mono text-base">{formatINR(calculation.totalSalaryPaise)}</span>
                </div>
              </div>
            )}
          </div>

          {/* Optional Note */}
          <div>
            <label className="text-xs font-semibold text-slate-400 block mb-1">
              {language === 'hi' ? 'कोई टिप्पणी / Note (वैकल्पिक):' : 'Note (Optional):'}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isThursday
                  ? thursdayShiftType === 'ot'
                    ? `Thursday OT (${effectiveHours}h @ ₹${parsedRate}/hr)`
                    : `Thursday Regular (${effectiveHours}h Shift)`
                  : 'e.g. Day shift / Night shift'
              }
              className={`w-full py-2 px-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-blue-200 text-slate-900'
              }`}
            />
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`flex-1 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                isDark ? 'bg-slate-800 border-white/10 text-slate-300' : 'bg-slate-100 border-slate-300 text-slate-700'
              }`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || effectiveHours <= 0}
              className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSubmitting ? 'Saving...' : language === 'hi' ? 'उपस्थिति दर्ज करें' : 'Confirm Present'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
