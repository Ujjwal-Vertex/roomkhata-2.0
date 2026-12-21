import React, { useState } from 'react';
import { useRoom } from '../../context/RoomContext';
import { roomService } from '../../services/roomService';
import { UserPlus, X, Users, Check, Sparkles } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (err: string) => void;
}

export const AddMemberModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSuccess,
  onError,
}) => {
  const { room, roomId, members } = useRoom();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const maxMembers = room?.maxMembers || 4;
  const remainingSeats = maxMembers - members.length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId) return;
    if (!name.trim()) {
      onError('Please enter member name');
      return;
    }
    if (remainingSeats <= 0) {
      onError(`Room is already full (maximum ${maxMembers} members).`);
      return;
    }

    setSubmitting(true);
    try {
      const added = await roomService.addMemberDirectly(roomId, name, email);
      onSuccess(`Added ${added.name} to room successfully!`);
      setName('');
      setEmail('');
      onClose();
    } catch (err: any) {
      console.error('Add member error:', err);
      onError(err.message || 'Failed to add member');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAndAddAnother = async () => {
    if (!roomId) return;
    if (!name.trim()) {
      onError('Please enter member name');
      return;
    }
    if (remainingSeats <= 1) {
      onError(`This will be the final (${maxMembers}th) member in this room.`);
    }

    setSubmitting(true);
    try {
      const added = await roomService.addMemberDirectly(roomId, name, email);
      onSuccess(`Added ${added.name}! You can now add the next member.`);
      setName('');
      setEmail('');
    } catch (err: any) {
      console.error('Add member error:', err);
      onError(err.message || 'Failed to add member');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm overflow-y-auto animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-5 sm:p-7 shadow-2xl relative my-auto animate-scale-up">
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white">Add Room Member</h3>
              <p className="text-xs text-slate-400">
                {members.length} / 4 Members ({remainingSeats} seats available)
              </p>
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

        {remainingSeats <= 0 ? (
          <div className="mt-4 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs sm:text-sm">
            <p className="font-bold">Room is full (4/4 members)</p>
            <p className="mt-1 text-slate-400">
              To add a new person, you must remove one of the existing members first.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-200">
              <div className="flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-white">Direct Member Addition:</p>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Enter your roommate's name. Once added, their name will immediately appear in shared expenses and duty shifts.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Member Full Name <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rahul Sharma"
                className="w-full px-3.5 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Email / Mobile (Optional)
              </label>
              <input
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. 9876543210 ya rahul@gmail.com"
                className="w-full px-3.5 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Optional: agar email nahi hai toh blank chhod dein.
              </p>
            </div>

            {/* Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-end gap-2 pt-3 border-t border-slate-800">
              {remainingSeats > 1 && (
                <button
                  type="button"
                  onClick={handleSaveAndAddAnother}
                  disabled={submitting || !name.trim()}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-indigo-300 hover:text-white bg-indigo-950/60 hover:bg-indigo-900/60 border border-indigo-500/30 rounded-xl transition-colors disabled:opacity-50"
                >
                  Save & Add Another
                </button>
              )}

              <button
                type="submit"
                disabled={submitting || !name.trim()}
                className="w-full sm:w-auto px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 disabled:opacity-50 transition-all"
              >
                {submitting && (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                )}
                <UserPlus className="w-4 h-4" />
                <span>Add Member</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
