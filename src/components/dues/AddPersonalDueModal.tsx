import React, { useState } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { personalDueService } from '../../services/personalDueService';
import { formatINR } from '../../lib/currency';
import {
  X,
  Lock,
  Plus,
  ArrowRight,
  Calendar,
  AlertCircle,
  Sparkles,
  Info,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
  prefillLenderUid?: string;
  prefillBorrowerUid?: string;
}

const COMMON_REASONS = [
  'Personal Cash',
  'Mobile Recharge',
  'Fuel / Bike Service',
  'Medical & Pharmacy',
  'Train / Bus Ticket',
  'Emergency Loan',
  'Online Shopping',
];

export const AddPersonalDueModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSuccess,
  onError,
  prefillLenderUid,
  prefillBorrowerUid,
}) => {
  const { roomId, members } = useRoom();
  const { currentUser } = useAuth();

  const [lenderUid, setLenderUid] = useState<string>(() => {
    if (prefillLenderUid && members.some((m) => m.uid === prefillLenderUid)) {
      return prefillLenderUid;
    }
    return currentUser?.uid || members[0]?.uid || '';
  });

  const [borrowerUid, setBorrowerUid] = useState<string>(() => {
    if (prefillBorrowerUid && members.some((m) => m.uid === prefillBorrowerUid)) {
      return prefillBorrowerUid;
    }
    const other = members.find((m) => m.uid !== (currentUser?.uid || members[0]?.uid));
    return other?.uid || '';
  });

  const [amountStr, setAmountStr] = useState('');
  const [reason, setReason] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState('');
  const [loading, setLoading] = useState(false);

  // Sync prefills if modal opens and lock body scroll
  React.useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      document.body.classList.add('modal-open');
      if (prefillLenderUid) setLenderUid(prefillLenderUid);
      if (prefillBorrowerUid) setBorrowerUid(prefillBorrowerUid);
    } else {
      document.body.style.overflow = '';
      document.body.classList.remove('modal-open');
    }
    return () => {
      document.body.style.overflow = '';
      document.body.classList.remove('modal-open');
    };
  }, [isOpen, prefillLenderUid, prefillBorrowerUid]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId || !currentUser) return;

    if (!lenderUid || !borrowerUid) {
      onError('Please select both lender and borrower.');
      return;
    }
    if (lenderUid === borrowerUid) {
      onError('Lender and borrower must be different roommates.');
      return;
    }

    const amt = parseFloat(amountStr);
    if (isNaN(amt) || amt <= 0) {
      onError('Please enter a valid amount.');
      return;
    }

    const amountPaise = Math.round(amt * 100);
    const lender = members.find((m) => m.uid === lenderUid);
    const borrower = members.find((m) => m.uid === borrowerUid);

    if (!lender || !borrower) {
      onError('Invalid roommate selection.');
      return;
    }

    setLoading(true);
    try {
      await personalDueService.addPersonalDue(
        roomId,
        {
          lenderUid: lender.uid,
          lenderName: lender.name,
          borrowerUid: borrower.uid,
          borrowerName: borrower.name,
          amountPaise,
          reason: reason.trim() || 'Private Loan',
          date,
          dueDate: dueDate || undefined,
        },
        currentUser.uid
      );

      onSuccess(
        `Private loan recorded: ${borrower.name} owes ${lender.name} ₹${amt.toLocaleString('en-IN')}`
      );
      setAmountStr('');
      setReason('');
      setDueDate('');
      onClose();
    } catch (err: any) {
      console.error('Error adding personal due:', err);
      onError(err.message || 'Failed to record personal loan.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl my-8">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-white tracking-tight flex items-center gap-2">
                <span>Private 1-on-1 Loan</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono">
                  Confidential
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Direct loan between two roommates (separate from shared living costs)
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clear Notice Banner */}
        <div className="mt-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-200">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <p>
            <strong>Private Ledger:</strong> This loan is strictly between these two individuals and does not impact shared room expenses or other roommates' balances.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Lender & Borrower Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Who Lent the Money? (Lender)
              </label>
              <select
                value={lenderUid}
                onChange={(e) => setLenderUid(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs sm:text-sm focus:outline-none focus:border-amber-500"
              >
                {members.map((m) => (
                  <option key={`lender_${m.uid}`} value={m.uid}>
                    {m.name} {m.uid === currentUser?.uid ? '(You)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Who Borrowed? (Borrower)
              </label>
              <select
                value={borrowerUid}
                onChange={(e) => setBorrowerUid(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs sm:text-sm focus:outline-none focus:border-amber-500"
              >
                {members.map((m) => (
                  <option key={`borrower_${m.uid}`} value={m.uid}>
                    {m.name} {m.uid === currentUser?.uid ? '(You)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Amount in Rupees */}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Loan Amount (₹) *
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                ₹
              </span>
              <input
                type="number"
                step="1"
                min="1"
                required
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                placeholder="500"
                className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-base font-bold focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Reason / Purpose */}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Purpose / Reason *
            </label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Phone recharge, Fuel, Pharmacy cash"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs sm:text-sm focus:outline-none focus:border-amber-500"
            />

            {/* Quick Reason Chips */}
            <div className="flex flex-wrap gap-1.5 mt-2">
              {COMMON_REASONS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setReason(chip)}
                  className="px-2 py-0.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700/60 text-slate-300 text-[11px] font-medium transition-colors cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {/* Dates: Date & Expected Repayment Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Loan Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs sm:text-sm focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Expected Repayment Date (Optional)
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs sm:text-sm focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-bold shadow-lg shadow-amber-500/20 transition-all cursor-pointer flex items-center gap-1.5"
            >
              {loading ? 'Saving...' : 'Record Private Loan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
