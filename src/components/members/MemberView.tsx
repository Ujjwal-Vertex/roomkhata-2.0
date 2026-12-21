import React, { useState } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { roomService } from '../../services/roomService';
import { RoomMember, DebtRelation } from '../../types';
import { ConfirmModal } from '../common/ConfirmModal';
import { copyToClipboard } from '../../lib/clipboard';
import { AddMemberModal } from './AddMemberModal';
import { EditUpiModal } from './EditUpiModal';
import { EditAvatarModal } from './EditAvatarModal';
import { MemberAvatar } from '../common/MemberAvatar';
import { PersonalStatementModal } from '../statements/PersonalStatementModal';
import { MemberConsole } from '../dashboard/MemberConsole';
import { RoomMiniFeed } from './RoomMiniFeed';
import { UPIQRCodeModal } from '../settlements/UPIQRCodeModal';
import { WhatsAppReminderModal } from '../settlements/WhatsAppReminderModal';
import { SettlementModal } from '../settlements/SettlementModal';
import {
  Users,
  Copy,
  Check,
  ShieldCheck,
  User,
  Trash2,
  DoorOpen,
  Edit2,
  UserPlus,
  Share2,
  Settings,
  Lock,
  Unlock,
  Briefcase,
  Utensils,
  QrCode,
  Smartphone,
  BookOpen,
  Wallet,
  Camera,
} from 'lucide-react';

interface Props {
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}

export const MemberView: React.FC<Props> = ({ onNotifySuccess, onNotifyError }) => {
  const {
    room,
    roomId,
    members,
    isAdmin,
    switchRoom,
  } = useRoom();
  const { currentUser } = useAuth();
  const { isDark } = useTheme();

  const [copied, setCopied] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [newRoomName, setNewRoomName] = useState(room?.name || '');
  const [savingName, setSavingName] = useState(false);

  const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
  const [removingMember, setRemovingMember] = useState<RoomMember | null>(null);
  const [editingUpiMember, setEditingUpiMember] = useState<RoomMember | null>(null);
  const [editingAvatarMember, setEditingAvatarMember] = useState<RoomMember | null>(null);
  const [viewingStatementMember, setViewingStatementMember] = useState<RoomMember | null>(null);
  const [selectedConsoleUid, setSelectedConsoleUid] = useState<string>(currentUser?.uid || '');
  const [upiModalDebt, setUpiModalDebt] = useState<DebtRelation | null>(null);
  const [whatsappReminderDebt, setWhatsappReminderDebt] = useState<DebtRelation | null>(null);
  const [settleDebt, setSettleDebt] = useState<DebtRelation | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  // Room Settings State (Capacity, Job Regular, Close Room)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [capacity, setCapacity] = useState<number>(room?.maxMembers || 4);
  const [jobRegularEnabled, setJobRegularEnabled] = useState<boolean>(
    room?.enableJobRegular !== false
  );
  const [messEnabled, setMessEnabled] = useState<boolean>(
    room?.enableMess !== false
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // Close Room State
  const [isCloseRoomModalOpen, setIsCloseRoomModalOpen] = useState(false);
  const [isClosingRoom, setIsClosingRoom] = useState(false);
  const [isReopenRoomModalOpen, setIsReopenRoomModalOpen] = useState(false);
  const [isReopeningRoom, setIsReopeningRoom] = useState(false);
  const [isDeleteRoomModalOpen, setIsDeleteRoomModalOpen] = useState(false);
  const [isDeletingRoom, setIsDeletingRoom] = useState(false);

  const maxAllowed = room?.maxMembers || 4;
  const isRoomFull = members.length >= maxAllowed;
  const remainingSeats = Math.max(0, maxAllowed - members.length);
  const isRoomClosed = room?.status === 'closed';

  const copyRoomId = async () => {
    if (!room?.roomId) return;
    const ok = await copyToClipboard(room.roomId);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShareWhatsApp = () => {
    if (!room?.roomId) return;
    const text = `Join my room "${room.name}" on Room Khata!\n\nRoom ID: ${room.roomId}\nApp Link: ${window.location.origin}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleSaveRoomName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId || !newRoomName.trim()) return;
    setSavingName(true);
    try {
      await roomService.updateRoomName(roomId, newRoomName);
      onNotifySuccess('Room name updated!');
      setEditingName(false);
    } catch (err: any) {
      console.error('Update room name error:', err);
      onNotifyError(err.message || 'Failed to update room name');
    } finally {
      setSavingName(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId) return;
    if (capacity < members.length) {
      onNotifyError(`Cannot set capacity to ${capacity} because room already has ${members.length} members.`);
      return;
    }

    setSavingSettings(true);
    try {
      await roomService.updateRoomSettings(roomId, {
        maxMembers: capacity,
        enableJobRegular: jobRegularEnabled,
        enableMess: messEnabled,
      });
      onNotifySuccess('Room settings updated successfully!');
      setIsSettingsOpen(false);
    } catch (err: any) {
      console.error('Save settings error:', err);
      onNotifyError(err.message || 'Failed to update settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCloseRoom = async () => {
    if (!roomId || !currentUser) return;
    setIsClosingRoom(true);
    try {
      await roomService.closeRoom(roomId, currentUser.uid);
      onNotifySuccess('Room has been closed / archived.');
      setIsCloseRoomModalOpen(false);
    } catch (err: any) {
      console.error('Close room error:', err);
      onNotifyError(err.message || 'Failed to close room');
    } finally {
      setIsClosingRoom(false);
    }
  };

  const handleReopenRoom = async () => {
    if (!roomId) return;
    setIsReopeningRoom(true);
    try {
      await roomService.reopenRoom(roomId);
      onNotifySuccess('Room has been reopened!');
      setIsReopenRoomModalOpen(false);
    } catch (err: any) {
      console.error('Reopen room error:', err);
      onNotifyError(err.message || 'Failed to reopen room');
    } finally {
      setIsReopeningRoom(false);
    }
  };

  const handleDeleteRoom = async () => {
    if (!roomId) return;
    setIsDeletingRoom(true);
    try {
      await roomService.deleteRoomPermanently(roomId);
      await switchRoom(null);
      onNotifySuccess('Room deleted permanently.');
      setIsDeleteRoomModalOpen(false);
    } catch (err: any) {
      console.error('Delete room error:', err);
      onNotifyError(err.message || 'Failed to delete room');
    } finally {
      setIsDeletingRoom(false);
    }
  };

  const handleRemoveConfirm = async () => {
    if (!roomId || !removingMember) return;
    setIsRemoving(true);
    try {
      await roomService.removeMember(roomId, removingMember.uid);
      onNotifySuccess(`Removed ${removingMember.name} from room`);
      setRemovingMember(null);
    } catch (err: any) {
      console.error('Remove member error:', err);
      onNotifyError(err.message || 'Failed to remove member');
    } finally {
      setIsRemoving(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (!roomId || !currentUser) return;
    setIsRemoving(true);
    try {
      await roomService.removeMember(roomId, currentUser.uid);
      await switchRoom(null);
      onNotifySuccess('You left the room.');
    } catch (err: any) {
      console.error('Leave room error:', err);
      onNotifyError(err.message || 'Failed to leave room');
    } finally {
      setIsRemoving(false);
      setIsLeaving(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Closed Room Warning Banner */}
      {isRoomClosed && (
        <div className="p-4 sm:p-5 rounded-3xl bg-rose-950/80 border border-rose-500/40 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-rose-500/20 text-rose-300 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-white text-sm sm:text-base flex items-center gap-2">
                <span>Room is Closed (Archived)</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/30 text-rose-200 uppercase font-mono">
                  Closed
                </span>
              </p>
              <p className="text-xs text-rose-200/80 mt-0.5">
                New expenses and attendance cannot be added while the room is closed.
              </p>
            </div>
          </div>

          {isAdmin && (
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                onClick={() => setIsReopenRoomModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/30 transition-all flex items-center gap-1.5"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Reopen Room</span>
              </button>
              <button
                onClick={() => setIsDeleteRoomModalOpen(true)}
                className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-rose-900/40 text-rose-300 border border-rose-500/30 text-xs font-semibold transition-all"
              >
                Delete
              </button>
            </div>
          )}
        </div>
      )}

      {/* Header Info Banner */}
      <div className="ios-glass-card rounded-2xl p-5 sm:p-6 transition-colors">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                ROOM MANAGEMENT
              </span>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-bold border ${
                  isRoomFull
                    ? 'bg-rose-500/10 text-rose-500 dark:text-rose-400 border-rose-500/30'
                    : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                }`}
              >
                {members.length} / {maxAllowed} Members
              </span>

              {room?.enableJobRegular !== false ? (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-semibold flex items-center gap-1">
                  <Briefcase className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
                  Job Regular ON
                </span>
              ) : (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700 font-semibold">
                  Job Regular OFF
                </span>
              )}

              {room?.enableMess !== false ? (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 font-semibold flex items-center gap-1">
                  <Utensils className="w-3 h-3 text-amber-500 dark:text-amber-400" />
                  Mess ON
                </span>
              ) : (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700 font-semibold">
                  Mess OFF
                </span>
              )}

              {remainingSeats > 0 && !isRoomClosed && (
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold hidden sm:inline">
                  ({remainingSeats} seats available)
                </span>
              )}
            </div>

            {editingName ? (
              <form onSubmit={handleSaveRoomName} className="flex items-center gap-2 mt-2">
                <input
                  type="text"
                  required
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  className={`px-3 py-1.5 border rounded-xl font-bold text-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                    isDark ? 'bg-[#171E2B] border-white/[0.1] text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
                <button
                  type="submit"
                  disabled={savingName}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingName(false)}
                  className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2 sm:gap-3 mt-1.5">
                <h2 className={`text-xl sm:text-3xl font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {room?.name}
                </h2>
                {isAdmin && !isRoomClosed && (
                  <button
                    onClick={() => {
                      setNewRoomName(room?.name || '');
                      setEditingName(true);
                    }}
                    className="p-1.5 text-slate-400 hover:text-emerald-600 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                    title="Rename Room"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span className="text-xs text-slate-400">Room ID:</span>
              <button
                onClick={copyRoomId}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-xs font-bold transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-[#171E2B] hover:bg-white/[0.08] border-white/[0.08] text-emerald-300'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                }`}
              >
                <span>{room?.roomId}</span>
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              </button>

              <button
                onClick={handleShareWhatsApp}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share WhatsApp</span>
              </button>
            </div>
          </div>

          {/* Action Buttons: Add Roommate & Room Settings */}
          {isAdmin && (
            <div className="flex items-center gap-2 self-start lg:self-center flex-wrap">
              {!isRoomClosed && (
                <button
                  onClick={() => setIsAddMemberOpen(true)}
                  disabled={isRoomFull}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs sm:text-sm font-bold text-white shadow-sm transition-all cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>+ Add Roommate</span>
                </button>
              )}

              <button
                onClick={() => {
                  setCapacity(room?.maxMembers || 4);
                  setJobRegularEnabled(room?.enableJobRegular !== false);
                  setMessEnabled(room?.enableMess !== false);
                  setIsSettingsOpen(!isSettingsOpen);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  isDark
                    ? 'bg-[#171E2B] hover:bg-white/[0.08] border-white/[0.08] text-slate-200'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                }`}
              >
                <Settings className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                <span>Room Settings</span>
              </button>
            </div>
          )}
        </div>

        {/* Room Settings Dropdown Panel (Admin only) */}
        {isAdmin && isSettingsOpen && (
          <form
            onSubmit={handleSaveSettings}
            className={`mt-5 pt-5 border-t grid grid-cols-1 md:grid-cols-2 gap-4 animate-scale-up ${
              isDark ? 'border-white/[0.08]' : 'border-slate-200'
            }`}
          >
            {/* Member Capacity Selector (4-8) */}
            <div
              className={`p-4 rounded-2xl border space-y-2 ${
                isDark ? 'bg-[#171E2B] border-white/[0.08]' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <label className={`block text-xs font-bold flex items-center justify-between ${isDark ? 'text-white' : 'text-slate-900'}`}>
                <span>Room Capacity (Kitne Log Rahenge)</span>
                <span className="text-emerald-500 font-mono">{capacity} Members</span>
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {[4, 5, 6, 7, 8].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setCapacity(count)}
                    className={`py-1.5 px-1 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      capacity === count
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                        : isDark
                        ? 'bg-[#121721] text-slate-300 border-white/[0.08] hover:bg-white/[0.06]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {count} Log
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-400">
                Aap 4 se lekar 8 members tak set kar sakte hain. Current members: {members.length}.
              </p>
            </div>

            {/* Job Regular Toggle & Close Room */}
            <div
              className={`p-4 rounded-2xl border space-y-3 ${
                isDark ? 'bg-[#171E2B] border-white/[0.08]' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={jobRegularEnabled}
                  onChange={(e) => setJobRegularEnabled(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                />
                <div>
                  <span className={`text-xs font-bold block ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Job Regular (Shift & Salary Sheet)
                  </span>
                  <p className="text-[11px] text-slate-400">
                    Agar aapko 8h (₹700)/12h shifts aur OT calculate karna hai toh ON rakhein. Sirf kharcha baantna ho toh OFF kar sakte hain.
                  </p>
                </div>
              </label>

              {/* Mess Attendance Toggle */}
              <label className={`flex items-start gap-3 cursor-pointer pt-2 border-t ${isDark ? 'border-white/[0.08]' : 'border-slate-200'}`}>
                <input
                  type="checkbox"
                  checked={messEnabled}
                  onChange={(e) => setMessEnabled(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-slate-400 text-amber-600 focus:ring-amber-500"
                />
                <div>
                  <span className={`text-xs font-bold block flex items-center gap-1.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    <span>मेस हाजिरी (Mess Meal Attendance)</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-600 dark:text-amber-300 font-bold">
                      Food
                    </span>
                  </span>
                  <p className="text-[11px] text-slate-400">
                    कमरे में भोजन/मेस हाजिरी (खाया या बंद) ट्रैक करने के लिए। जॉब प्रेजेंट होने पर मेस भी ऑटोमैटिक प्रेजेंट हो जाएगा।
                  </p>
                </div>
              </label>

              {/* Close Room Danger Zone Option */}
              <div className={`pt-2 border-t flex items-center justify-between ${isDark ? 'border-white/[0.08]' : 'border-slate-200'}`}>
                <div>
                  <span className="text-xs font-bold text-rose-500 dark:text-rose-400 block">Close Room</span>
                  <span className="text-[10px] text-slate-400">Stop new entries & archive</span>
                </div>
                {!isRoomClosed ? (
                  <button
                    type="button"
                    onClick={() => setIsCloseRoomModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-300 border border-rose-500/30 text-xs font-bold transition-all cursor-pointer"
                  >
                    Close Room
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsReopenRoomModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-all cursor-pointer"
                  >
                    Reopen Room
                  </button>
                )}
              </div>
            </div>

            <div className="md:col-span-2 flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  isDark ? 'bg-[#171E2B] text-slate-300 hover:bg-white/[0.08]' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingSettings}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
              >
                {savingSettings ? 'Saving...' : 'Apply Room Settings'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Quick Navigation Anchor Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none text-xs">
        <a
          href="#members-list-section"
          className={`ios-glass-tile px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 shrink-0 transition-all ${
            isDark
              ? 'hover:border-emerald-500/40 text-slate-200 hover:text-white'
              : 'hover:border-emerald-400 text-slate-800'
          }`}
        >
          <Users className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
          <span>Members ({members.length})</span>
        </a>
        <a
          href="#member-console-section"
          className={`ios-glass-tile px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 shrink-0 transition-all ${
            isDark
              ? 'hover:border-emerald-500/40 text-slate-200 hover:text-white'
              : 'hover:border-emerald-400 text-slate-800'
          }`}
        >
          <Wallet className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
          <span>Hisab Console</span>
        </a>
      </div>

      {/* Sbka Apna Console section inside Members view */}
      <div id="member-console-section">
        <MemberConsole
          initialSelectedUid={selectedConsoleUid}
          onQuickSettle={(debt) => setSettleDebt(debt)}
          onPayUPI={(debt) => setUpiModalDebt(debt)}
          onRemindWhatsApp={(debt) => setWhatsappReminderDebt(debt)}
          onOpenPassbook={(m) => setViewingStatementMember(m)}
          onNotifySuccess={onNotifySuccess}
          onNotifyError={onNotifyError}
        />
      </div>

      {/* Live Room Mini-Feed for 100% Transparency */}
      <RoomMiniFeed />

      {/* Members List Section */}
      <div id="members-list-section" className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className={`text-sm sm:text-base font-bold flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
            <Users className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
            <span>Room Members ({members.length} / {maxAllowed})</span>
          </h3>
          <span className="text-xs text-slate-400">
            {remainingSeats > 0 ? `${remainingSeats} empty slots` : 'Room Full'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {members.map((member) => {
            const isOwner = member.uid === room?.ownerUid;
            const isMe = member.uid === currentUser?.uid;

            return (
              <div
                key={member.uid}
                className={`ios-glass-card rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3 transition-all ${
                  isDark ? 'hover:border-emerald-500/35' : 'hover:border-emerald-400/70'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <MemberAvatar
                    name={member.name}
                    photoURL={member.photoURL}
                    size="lg"
                    isAdmin={member.role === 'admin'}
                    showRoleBadge={member.role === 'admin'}
                    isEditable={isMe || isAdmin}
                    onEdit={() => setEditingAvatarMember(member)}
                  />

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className={`font-bold text-sm sm:text-base truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {member.name}
                      </p>
                      {isMe && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-500/30">
                          YOU
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-400 truncate">
                      {member.email}
                    </p>

                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      {member.role === 'admin' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                          <ShieldCheck className="w-3 h-3" />
                          ADMIN / OWNER
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-300 bg-slate-800 px-2 py-0.5 rounded-full border border-slate-700">
                          <User className="w-3 h-3" />
                          MEMBER
                        </span>
                      )}

                      <span className="text-[10px] text-slate-500">
                        Joined {new Date(member.joinedAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                      </span>
                    </div>

                    {/* UPI ID Badge & DP Action */}
                    <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                      {(isMe || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => setEditingAvatarMember(member)}
                          className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/20 text-[11px] font-medium transition-colors cursor-pointer"
                          title="Change Profile Photo (DP)"
                        >
                          <Camera className="w-3 h-3 text-indigo-400" />
                          <span>{member.photoURL ? 'Change DP' : '+ Set DP'}</span>
                        </button>
                      )}

                      {member.upiId ? (
                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-mono">
                          <Smartphone className="w-3 h-3 text-emerald-400" />
                          <span>{member.upiId}</span>
                          {(isMe || isAdmin) && (
                            <button
                              type="button"
                              onClick={() => setEditingUpiMember(member)}
                              className="ml-1 text-slate-400 hover:text-white"
                              title="Edit UPI ID"
                            >
                              <Edit2 className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      ) : (isMe || isAdmin) ? (
                        <button
                          type="button"
                          onClick={() => setEditingUpiMember(member)}
                          className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 hover:text-indigo-200 border border-indigo-500/30 text-[11px] font-medium transition-colors"
                        >
                          <QrCode className="w-3 h-3 text-indigo-400" />
                          <span>+ Set UPI ID (GPay / PhonePe)</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap sm:flex-nowrap">
                  {/* Dedicated Hisab Console button */}
                  <button
                    onClick={() => {
                      setSelectedConsoleUid(member.uid);
                      document.getElementById('member-console-section')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/25 text-emerald-300 hover:text-white text-xs font-semibold transition-all cursor-pointer"
                    title={`View ${member.name}'s Ledger Console`}
                  >
                    <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Console</span>
                  </button>

                  {/* In-App Personal Passbook / Statement button */}
                  <button
                    onClick={() => setViewingStatementMember(member)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-600/15 hover:bg-indigo-600/25 border border-indigo-500/25 text-indigo-300 hover:text-white text-xs font-semibold transition-all cursor-pointer"
                    title={`View ${member.name}'s Personal Passbook & Statement`}
                  >
                    <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Passbook</span>
                  </button>

                  {/* Remove member button (Admin only, cannot remove self/owner) */}
                  {isAdmin && !isOwner && !isRoomClosed && (
                    <button
                      onClick={() => setRemovingMember(member)}
                      className="p-2 text-slate-500 hover:text-rose-400 rounded-xl hover:bg-slate-800 transition-colors shrink-0"
                      title={`Remove ${member.name} from room`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {/* Dynamic Empty Seat Cards based on maxAllowed */}
          {!isRoomClosed &&
            Array.from({ length: remainingSeats }).map((_, idx) => (
              <div
                key={`empty_${idx}`}
                onClick={() => {
                  if (isAdmin) setIsAddMemberOpen(true);
                }}
                className={`border-2 border-dashed rounded-2xl p-4 sm:p-5 flex items-center justify-center gap-2.5 transition-all text-slate-500 ${
                  isDark
                    ? 'border-white/[0.1] hover:border-emerald-500/40'
                    : 'border-slate-200 hover:border-emerald-400'
                } ${isAdmin ? 'cursor-pointer hover:bg-emerald-500/[0.03]' : ''}`}
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 ${isDark ? 'bg-[#171E2B]' : 'bg-slate-100'}`}>
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <p className={`text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    Empty Slot #{members.length + idx + 1}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {isAdmin ? 'Tap to add roommate' : 'Waiting for roommate'}
                  </p>
                </div>
              </div>
            ))}
        </div>
      </div>

      {/* Leave Room Option for regular members */}
      {!isAdmin && (
        <div className={`pt-4 border-t flex justify-end ${isDark ? 'border-white/[0.08]' : 'border-slate-200'}`}>
          <button
            onClick={() => setIsLeaving(true)}
            className={`ios-glass-tile flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              isDark
                ? 'hover:bg-rose-950/40 text-slate-300 hover:text-rose-400 hover:border-rose-900/40'
                : 'hover:bg-rose-50 text-slate-600 hover:text-rose-600 hover:border-rose-300'
            }`}
          >
            <DoorOpen className="w-4 h-4" />
            <span>Leave This Room</span>
          </button>
        </div>
      )}

      {/* Footer Branding */}
      <div className={`pt-6 border-t text-center text-xs text-slate-500 ${isDark ? 'border-white/[0.08]' : 'border-slate-200'}`}>
        <span>© {new Date().getFullYear()} Room Khata • Developed by </span>
        <strong className="text-emerald-600 dark:text-emerald-400 font-semibold">Ujjawal</strong>
      </div>

      {/* Add Member Modal */}
      <AddMemberModal
        isOpen={isAddMemberOpen}
        onClose={() => setIsAddMemberOpen(false)}
        onSuccess={(msg) => onNotifySuccess(msg)}
        onError={(err) => onNotifyError(err)}
      />

      {/* Remove Member Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(removingMember)}
        title={`Remove ${removingMember?.name}?`}
        message={`Are you sure you want to remove ${removingMember?.name} from this room? They will no longer have access to this room's records.`}
        confirmText="Remove Member"
        isDestructive={true}
        isLoading={isRemoving}
        onConfirm={handleRemoveConfirm}
        onCancel={() => setRemovingMember(null)}
      />

      {/* Leave Room Confirmation */}
      <ConfirmModal
        isOpen={isLeaving}
        title="Leave Room?"
        message="Are you sure you want to leave this room? You will need to re-enter the Room ID to rejoin."
        confirmText="Leave Room"
        isDestructive={true}
        isLoading={isRemoving}
        onConfirm={handleLeaveRoom}
        onCancel={() => setIsLeaving(false)}
      />

      {/* Close Room Confirmation Modal */}
      <ConfirmModal
        isOpen={isCloseRoomModalOpen}
        title="Close this Room?"
        message="Are you sure you want to close this room? When closed, no new expenses or attendance can be marked. You can reopen it anytime."
        confirmText="Yes, Close Room"
        isDestructive={true}
        isLoading={isClosingRoom}
        onConfirm={handleCloseRoom}
        onCancel={() => setIsCloseRoomModalOpen(false)}
      />

      {/* Reopen Room Confirmation Modal */}
      <ConfirmModal
        isOpen={isReopenRoomModalOpen}
        title="Reopen Room?"
        message="Are you sure you want to reopen this room? Members will be able to add expenses and attendance again."
        confirmText="Yes, Reopen Room"
        isDestructive={false}
        isLoading={isReopeningRoom}
        onConfirm={handleReopenRoom}
        onCancel={() => setIsReopenRoomModalOpen(false)}
      />

      {/* Delete Room Permanently Modal */}
      <ConfirmModal
        isOpen={isDeleteRoomModalOpen}
        title="Permanently Delete Room?"
        message="WARNING: This cannot be undone. All expense records, settlements, and attendance for this room will be permanently removed."
        confirmText="Delete Permanently"
        isDestructive={true}
        isLoading={isDeletingRoom}
        onConfirm={handleDeleteRoom}
        onCancel={() => setIsDeleteRoomModalOpen(false)}
      />

      {/* Edit UPI Modal */}
      {editingUpiMember && (
        <EditUpiModal
          isOpen={Boolean(editingUpiMember)}
          onClose={() => setEditingUpiMember(null)}
          roomId={roomId || ''}
          member={editingUpiMember}
          onSuccess={(msg) => onNotifySuccess(msg)}
          onError={(err) => onNotifyError(err)}
        />
      )}

      {/* In-App Personal Passbook & Statement Modal */}
      {viewingStatementMember && (
        <PersonalStatementModal
          isOpen={Boolean(viewingStatementMember)}
          onClose={() => setViewingStatementMember(null)}
          initialMemberUid={viewingStatementMember.uid}
          onNotifySuccess={onNotifySuccess}
          onNotifyError={onNotifyError}
        />
      )}

      {/* UPI QR Payment Modal */}
      {upiModalDebt && (
        <UPIQRCodeModal
          isOpen={Boolean(upiModalDebt)}
          onClose={() => setUpiModalDebt(null)}
          payeeName={upiModalDebt.toName}
          payeeUpiId={members.find((m) => m.uid === upiModalDebt.toUid)?.upiId}
          amountPaise={upiModalDebt.amountPaise}
          onRecordSettlement={() => {
            setSettleDebt(upiModalDebt);
            setUpiModalDebt(null);
          }}
        />
      )}

      {/* WhatsApp Payment Reminder Modal */}
      {whatsappReminderDebt && (
        <WhatsAppReminderModal
          isOpen={Boolean(whatsappReminderDebt)}
          onClose={() => setWhatsappReminderDebt(null)}
          debtorName={whatsappReminderDebt.fromName}
          creditorName={whatsappReminderDebt.toName}
          amountPaise={whatsappReminderDebt.amountPaise}
          creditorUpiId={members.find((m) => m.uid === whatsappReminderDebt.toUid)?.upiId}
          roomName={room?.name || 'Shared Room'}
        />
      )}

      {/* Record / Quick Settlement Modal */}
      {settleDebt && (
        <SettlementModal
          isOpen={Boolean(settleDebt)}
          onClose={() => setSettleDebt(null)}
          prefill={{
            fromUid: settleDebt.fromUid,
            toUid: settleDebt.toUid,
            amountPaise: settleDebt.amountPaise,
          }}
          onSuccess={(msg) => onNotifySuccess(msg)}
          onError={(err) => onNotifyError(err)}
        />
      )}

      {/* Edit Avatar / DP Modal */}
      {editingAvatarMember && (
        <EditAvatarModal
          isOpen={Boolean(editingAvatarMember)}
          onClose={() => setEditingAvatarMember(null)}
          roomId={roomId}
          member={editingAvatarMember}
          onSuccess={(msg) => onNotifySuccess(msg)}
          onError={(err) => onNotifyError(err)}
        />
      )}
    </div>
  );
};
