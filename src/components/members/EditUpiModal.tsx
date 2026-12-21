import React, { useState, useEffect } from 'react';
import { roomService } from '../../services/roomService';
import { RoomMember } from '../../types';
import { QrCode, X, Check, Smartphone } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  roomId: string;
  member: RoomMember;
  onSuccess: (msg: string) => void;
  onError: (err: string) => void;
}

export const EditUpiModal: React.FC<Props> = ({
  isOpen,
  onClose,
  roomId,
  member,
  onSuccess,
  onError,
}) => {
  const [upiId, setUpiId] = useState(member.upiId || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setUpiId(member.upiId || '');
  }, [member, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId) return;

    setSaving(true);
    try {
      await roomService.updateMemberUpiId(roomId, member.uid, upiId.trim());
      onSuccess(`UPI ID updated for ${member.name}`);
      onClose();
    } catch (err: any) {
      console.error('Update UPI ID error:', err);
      onError(err.message || 'Failed to update UPI ID');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-sm p-5 sm:p-6 shadow-2xl relative animate-scale-up">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm sm:text-base">Set UPI ID</h3>
              <p className="text-xs text-slate-400">{member.name}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              UPI ID (GPay / PhonePe / Paytm / BHIM)
            </label>
            <div className="relative">
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="e.g. 9876543210@paytm / name@okaxis"
                className="w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5">
              Roommates can scan your QR code or 1-click pay directly to this UPI ID for instant settlement.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/30 flex items-center gap-1.5 disabled:opacity-50"
            >
              {saving && <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>}
              Save UPI ID
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
