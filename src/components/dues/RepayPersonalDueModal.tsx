import React, { useState } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { personalDueService } from '../../services/personalDueService';
import { PersonalDue } from '../../types';
import { formatINR } from '../../lib/currency';
import { X, CheckCircle2, ArrowRight } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  due: PersonalDue | null;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const RepayPersonalDueModal: React.FC<Props> = ({
  isOpen,
  onClose,
  due,
  onSuccess,
  onError,
}) => {
  const { roomId } = useRoom();
  const { currentUser } = useAuth();

  const [amountStr, setAmountStr] = useState('');
  const [note, setNote] = useState('Payment returned via UPI / Cash');
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      document.body.classList.add('modal-open');
    } else {
      document.body.style.overflow = '';
      document.body.classList.remove('modal-open');
    }
    return () => {
      document.body.style.overflow = '';
      document.body.classList.remove('modal-open');
    };
  }, [isOpen]);

  React.useEffect(() => {
    if (due) {
      setAmountStr((due.remainingPaise / 100).toString());
      setNote('Payment returned via UPI / Cash');
    }
  }, [due]);

  if (!isOpen || !due) return null;

  const remainingRupees = due.remainingPaise / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId || !currentUser) return;

    const amt = parseFloat(amountStr);
    if (isNaN(amt) || amt <= 0) {
      onError('Please enter a valid repayment amount.');
      return;
    }

    const repaymentPaise = Math.round(amt * 100);
    if (repaymentPaise > due.remainingPaise) {
      onError(`Remaining due is only ${formatINR(due.remainingPaise)}. Repayment cannot exceed this.`);
      return;
    }

    setLoading(true);
    try {
      await personalDueService.recordRepayment(
        roomId,
        due,
        repaymentPaise,
        note.trim() || 'Payment received',
        currentUser.uid
      );

      const isFull = repaymentPaise >= due.remainingPaise;
      onSuccess(
        isFull
          ? `Private loan fully cleared! (${due.borrowerName} to ${due.lenderName})`
          : `Partial payment recorded: ₹${amt.toLocaleString('en-IN')} (${due.borrowerName} to ${due.lenderName})`
      );
      onClose();
    } catch (err: any) {
      console.error('Error recording repayment:', err);
      onError(err.message || 'Failed to record repayment.');
    } finally {
      setLoading(false);
    }
  };

  const handleFullSettle = () => {
    setAmountStr(remainingRupees.toString());
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl my-8">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
              Record Loan Repayment
            </h3>
            <p className="text-xs text-slate-400">
              Record a partial or full loan settlement
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Info Card */}
        <div className="mt-4 p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Transfer:</span>
            <span className="font-semibold text-white flex items-center gap-1.5">
              <span className="text-rose-300">{due.borrowerName}</span>
              <ArrowRight className="w-3.5 h-3.5 text-indigo-400" />
              <span className="text-emerald-300">{due.lenderName}</span>
            </span>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Loan:</span>
            <span className="font-mono font-bold text-slate-300">
              {formatINR(due.amountPaise)}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Already Repaid:</span>
            <span className="font-mono font-bold text-emerald-400">
              {formatINR(due.repaidPaise)}
            </span>
          </div>

          <div className="pt-2 border-t border-slate-700/60 flex items-center justify-between text-sm">
            <span className="font-bold text-white">Remaining Balance:</span>
            <span className="font-mono font-extrabold text-amber-400 text-base">
              {formatINR(due.remainingPaise)}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-300">
                Repayment Amount (₹) *
              </label>
              <button
                type="button"
                onClick={handleFullSettle}
                className="text-xs font-bold text-indigo-400 hover:text-indigo-300 cursor-pointer"
              >
                Pay Full (₹{remainingRupees})
              </button>
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                ₹
              </span>
              <input
                type="number"
                step="1"
                min="1"
                max={remainingRupees}
                required
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-base font-bold focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Payment Note / Method
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Paid via Google Pay / UPI / Cash"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs sm:text-sm focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold shadow-lg shadow-emerald-600/25 cursor-pointer flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{loading ? 'Recording...' : 'Record Payment'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
