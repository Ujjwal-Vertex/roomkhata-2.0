import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import { AlertCircle, Calendar, Check, X, User } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  dateStr: string;
  memberName: string;
  contextType?: 'job' | 'mess';
  onConfirm: (reason: string) => Promise<void>;
}

const PRESET_REASONS = [
  'घर गए (Went Home)',
  'तबीयत खराब (Sick / Unwell)',
  'कंपनी बंद (Company Off)',
  'पर्सनल काम (Personal Work)',
  'सफर / यात्रा (Traveling)',
  'साप्ताहिक विश्राम (Weekly Rest)',
];

export const AbsentReasonModal: React.FC<Props> = ({
  isOpen,
  onClose,
  dateStr,
  memberName,
  contextType = 'job',
  onConfirm,
}) => {
  const { language } = useLanguage();
  const { isDark } = useTheme();

  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const formattedDate = new Date(dateStr + 'T12:00:00').toLocaleDateString(
    language === 'hi' ? 'hi-IN' : 'en-IN',
    { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setErrorMsg(
        language === 'hi'
          ? 'कारण भरना अनिवार्य (Compulsory) है!'
          : 'Reason is compulsory! Please enter why you are absent.'
      );
      triggerHaptic('error');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    triggerHaptic('medium');
    try {
      await onConfirm(trimmed);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to record absence');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[220] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div
        className={`w-full max-w-md rounded-3xl p-5 sm:p-6 shadow-2xl relative border my-auto animate-scale-up ${
          isDark
            ? 'bg-slate-900 border-rose-500/20 text-white'
            : 'bg-white border-rose-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center font-bold">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base flex items-center gap-1.5 text-rose-400">
                <span>{language === 'hi' ? 'अनुपस्थिति का कारण' : 'Absent Reason'}</span>
                <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-black">
                  Compulsory
                </span>
              </h3>
              <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                <Calendar className="w-3 h-3 text-indigo-400" />
                <span>{formattedDate}</span> • <span>{memberName}</span>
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

        {/* Sync Info Banner */}
        <div className="mt-3.5 p-3 rounded-2xl bg-slate-800/80 border border-slate-700/60 text-xs text-slate-300 space-y-1">
          <p className="font-bold text-amber-300 flex items-center gap-1.5">
            <span>⚡ ऑटो-सिंक (Auto-Sync Notice):</span>
          </p>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            {language === 'hi'
              ? 'जॉब पर एब्सेंट होने पर मेस में भी उसी दिन खाना ऑटोमैटिक बंद (Absent) दर्ज हो जाएगा।'
              : 'Marking absent will also automatically mark your mess food as off/absent for this date.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Quick preset chips */}
          <div>
            <label className="text-xs font-bold text-slate-400 block mb-2">
              {language === 'hi' ? 'जल्दी से कारण चुनें (Quick Reasons):' : 'Select Quick Reason:'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {PRESET_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setReason(preset);
                    setErrorMsg('');
                  }}
                  className={`p-2.5 rounded-xl border text-left text-xs font-medium transition-all cursor-pointer ${
                    reason === preset
                      ? 'bg-rose-500/25 border-rose-500 text-white font-bold ring-1 ring-rose-400/30'
                      : isDark
                      ? 'bg-slate-800/60 border-slate-700/80 text-slate-300 hover:bg-slate-800'
                      : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Reason Input */}
          <div>
            <label className="text-xs font-bold text-slate-300 block mb-1">
              {language === 'hi'
                ? 'या कारण यहाँ लिखें (अनिवार्य / Compulsory):'
                : 'Or write reason (Compulsory):'}
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (e.target.value.trim()) setErrorMsg('');
              }}
              placeholder={
                language === 'hi'
                  ? 'जैसे: जरूरी काम से 2 दिन के लिए घर गए हैं...'
                  : 'e.g. Went home for urgent family work...'
              }
              className={`w-full py-2 px-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-rose-500 ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-white placeholder-slate-500'
                  : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400'
              }`}
            />
            {errorMsg && (
              <p className="text-xs text-rose-400 font-semibold mt-1 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </p>
            )}
          </div>

          {/* Action buttons */}
          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`flex-1 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                isDark
                  ? 'bg-slate-800 border-white/10 text-slate-300'
                  : 'bg-slate-100 border-slate-300 text-slate-700'
              }`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !reason.trim()}
              className="flex-1 py-3 rounded-xl text-white text-xs font-bold shadow-lg transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? 'Saving...'
                  : language === 'hi'
                  ? 'एब्सेंट दर्ज करें'
                  : 'Confirm Absent'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
