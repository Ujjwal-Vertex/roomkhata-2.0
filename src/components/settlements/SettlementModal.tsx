import React, { useState, useEffect } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { settlementService } from '../../services/settlementService';
import { Settlement } from '../../types';
import { rupeesToPaise } from '../../lib/currency';
import { ArrowLeftRight, X, AlertCircle, QrCode } from 'lucide-react';
import { UPIQRCodeModal } from './UPIQRCodeModal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  prefill?: { fromUid: string; toUid: string; amountPaise: number } | null;
  editingSettlement?: Settlement | null;
  onSuccess: (msg: string) => void;
  onError: (err: string) => void;
}

export const SettlementModal: React.FC<Props> = ({
  isOpen,
  onClose,
  prefill,
  editingSettlement,
  onSuccess,
  onError,
}) => {
  const { roomId, members } = useRoom();
  const { currentUser } = useAuth();

  const [fromUid, setFromUid] = useState('');
  const [toUid, setToUid] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [showUpiQR, setShowUpiQR] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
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

  useEffect(() => {
    if (editingSettlement) {
      setFromUid(editingSettlement.fromUid);
      setToUid(editingSettlement.toUid);
      setAmountRupees((editingSettlement.amountPaise / 100).toString());
      setDate(editingSettlement.date);
      setNote(editingSettlement.note || '');
    } else if (prefill) {
      setFromUid(prefill.fromUid);
      setToUid(prefill.toUid);
      setAmountRupees((prefill.amountPaise / 100).toString());
      setDate(new Date().toISOString().slice(0, 10));
      setNote('Balance settlement');
    } else {
      const myMember = members.find((m) => m.uid === currentUser?.uid);
      const otherMember = members.find((m) => m.uid !== (myMember?.uid || currentUser?.uid));
      setFromUid(myMember?.uid || members[0]?.uid || '');
      setToUid(otherMember?.uid || members[1]?.uid || members[0]?.uid || '');
      setAmountRupees('');
      setDate(new Date().toISOString().slice(0, 10));
      setNote('');
    }
  }, [editingSettlement, prefill, members, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId || !currentUser) return;

    if (fromUid === toUid) {
      onError('Payer and Recipient cannot be the same member');
      return;
    }

    const totalPaise = rupeesToPaise(amountRupees);
    if (totalPaise <= 0) {
      onError('Please enter an amount greater than ₹0');
      return;
    }

    const fromMember = members.find((m) => m.uid === fromUid);
    const toMember = members.find((m) => m.uid === toUid);

    if (!fromMember || !toMember) {
      onError('Selected members are invalid');
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        fromUid: fromMember.uid,
        fromName: fromMember.name,
        toUid: toMember.uid,
        toName: toMember.name,
        amountPaise: totalPaise,
        date,
        note: note.trim() || '',
      };

      if (editingSettlement) {
        await settlementService.updateSettlement(
          roomId,
          editingSettlement.id,
          payload,
          currentUser.uid
        );
        onSuccess('Settlement updated successfully');
      } else {
        await settlementService.addSettlement(roomId, payload, currentUser.uid);
        onSuccess(
          `Settlement recorded: ${fromMember.name} paid ₹${(totalPaise / 100).toFixed(2)} to ${toMember.name}`
        );
      }

      onClose();
    } catch (err: any) {
      console.error('Save settlement error:', err);
      onError(err.message || 'Failed to record settlement');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md overflow-y-auto animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-5 sm:p-7 shadow-2xl relative my-auto animate-scale-up">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">
                {editingSettlement ? 'Edit Settlement' : 'Record Settlement / Payment'}
              </h3>
              <p className="text-xs text-slate-400">Reduce outstanding room balances</p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Payer (From) */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Who Paid? (Payer)
            </label>
            <select
              value={fromUid}
              onChange={(e) => setFromUid(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {members.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.name} ({m.role})
                </option>
              ))}
            </select>
          </div>

          {/* Receiver (To) */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Paid To (Recipient)
            </label>
            <select
              value={toUid}
              onChange={(e) => setToUid(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {members.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.name} ({m.role})
                </option>
              ))}
            </select>
          </div>

          {fromUid === toUid && (
            <p className="text-xs text-rose-400 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              Payer and recipient cannot be the same member.
            </p>
          )}

          {/* Amount & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Amount (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-white placeholder-slate-500 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Note */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Note (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Paid via Google Pay / UPI"
              className="w-full px-3.5 py-2 bg-slate-800/80 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Instant UPI Pay / QR Option */}
          {parseFloat(amountRupees) > 0 && toUid && fromUid !== toUid && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowUpiQR(true)}
                className="w-full py-2 px-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                <span>Show Payment QR Code or Open UPI App</span>
              </button>
            </div>
          )}

          {/* Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-300 hover:text-white bg-slate-800 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || fromUid === toUid}
              className="bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-white rounded-xl shadow-sm flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {submitting && (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
              )}
              {editingSettlement ? 'Update Settlement' : 'Confirm Settlement'}
            </button>
          </div>
        </form>

        {/* UPI QR Payment Modal */}
        {showUpiQR && toUid && (
          <UPIQRCodeModal
            isOpen={showUpiQR}
            onClose={() => setShowUpiQR(false)}
            payeeName={members.find((m) => m.uid === toUid)?.name || 'Receiver'}
            payeeUpiId={members.find((m) => m.uid === toUid)?.upiId}
            amountPaise={rupeesToPaise(amountRupees)}
            onRecordSettlement={() => {
              setShowUpiQR(false);
            }}
          />
        )}
      </div>
    </div>
  );
};
