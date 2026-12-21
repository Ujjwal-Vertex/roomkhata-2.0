import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { useTheme } from '../../context/ThemeContext';
import { roomService } from '../../services/roomService';
import { PlusCircle, UserCheck, ShieldCheck, DoorOpen, Users, AlertCircle, ArrowRight } from 'lucide-react';

interface Props {
  onRoomJoined?: () => void;
}

export const CreateJoinRoom: React.FC<Props> = ({ onRoomJoined }) => {
  const { currentUser, userProfile } = useAuth();
  const { switchRoom } = useRoom();
  const { isDark } = useTheme();

  const [activeTab, setActiveTab] = useState<'create' | 'join'>('create');
  const [roomName, setRoomName] = useState('');
  const [roomIdInput, setRoomIdInput] = useState('');
  const [maxMembers, setMaxMembers] = useState<number>(4);
  const [enableJobRegular, setEnableJobRegular] = useState<boolean>(true);
  const [enableMess, setEnableMess] = useState<boolean>(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-detect invite code from QR code scan or share link
  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const inviteCode = params.get('join') || params.get('room') || params.get('invite');
      if (inviteCode) {
        setRoomIdInput(inviteCode.trim());
        setActiveTab('join');
      }
    }
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setError(null);
    setLoading(true);

    try {
      const createdId = await roomService.createRoom(
        roomName,
        {
          uid: currentUser.uid,
          name: userProfile?.name || currentUser.displayName || 'Admin',
          email: currentUser.email || '',
        },
        {
          maxMembers,
          enableJobRegular,
          enableMess,
        }
      );
      switchRoom(createdId);
      if (onRoomJoined) onRoomJoined();
    } catch (err: any) {
      console.error('Create room error:', err);
      setError(err.message || 'Could not create room. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setError(null);
    setLoading(true);

    try {
      const joinedId = await roomService.joinRoom(roomIdInput, {
        uid: currentUser.uid,
        name: userProfile?.name || currentUser.displayName || 'Member',
        email: currentUser.email || '',
      });
      switchRoom(joinedId);
      if (onRoomJoined) onRoomJoined();
    } catch (err: any) {
      console.error('Join room error:', err);
      setError(err.message || 'Could not join room. Please check the Room ID.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-8 sm:py-16 relative">
      <div className="text-center mb-8">
        <div
          className={`inline-flex p-3 rounded-2xl border mb-3 ${
            isDark
              ? 'bg-emerald-500/12 text-emerald-400 border-emerald-500/20'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
          }`}
        >
          <DoorOpen className="w-8 h-8" />
        </div>
        <h2
          className={`text-2xl sm:text-3xl font-bold tracking-tight ${
            isDark ? 'text-white' : 'text-slate-900'
          }`}
        >
          Welcome to Room Khata
        </h2>
        <p className={`mt-2 text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
          Create a room as Admin or join an existing room with a Room ID.
        </p>
      </div>

      <div className="ios-glass-card rounded-3xl p-6 sm:p-8 transition-colors">
        {/* Tab Switcher */}
        <div className="ios-glass-tile grid grid-cols-2 gap-2 p-1.5 rounded-2xl mb-6">
          <button
            type="button"
            onClick={() => {
              setActiveTab('create');
              setError(null);
            }}
            className={`py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'create'
                ? 'bg-emerald-600 text-white shadow-xs'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PlusCircle className="w-4 h-4" />
            CREATE ROOM
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('join');
              setError(null);
            }}
            className={`py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'join'
                ? 'bg-emerald-600 text-white shadow-xs'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            JOIN ROOM
          </button>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
            <div>
              <p className="font-semibold">Unable to proceed</p>
              <p className="text-xs sm:text-sm mt-0.5 opacity-90">{error}</p>
            </div>
          </div>
        )}

        {activeTab === 'create' ? (
          <form onSubmit={handleCreate} className="space-y-5">
            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Room Name
              </label>
              <input
                type="text"
                required
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="e.g. Room 1, Flat 402, Green Valley"
                className={`w-full px-4 py-3 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all ${
                  isDark
                    ? 'bg-[#171E2B] border-white/[0.08] text-white placeholder-slate-500'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                }`}
              />
              <p className={`mt-1.5 text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                You will automatically become the <span className="text-amber-500 font-semibold">Admin / Owner</span> of this room.
              </p>
            </div>

            {/* Room Capacity (4 - 8 members) */}
            <div>
              <label className={`block text-xs font-semibold mb-1.5 flex items-center justify-between ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                <span>Room Capacity (Kitne Log Rahenge)</span>
                <span className="text-emerald-500 font-mono font-bold">{maxMembers} Members Max</span>
              </label>
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {[4, 5, 6, 7, 8].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setMaxMembers(count)}
                    className={`py-2 px-2 rounded-xl text-xs font-semibold transition-all border cursor-pointer ${
                      maxMembers === count
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                        : isDark
                        ? 'bg-[#171E2B] text-slate-300 border-white/[0.08] hover:bg-[#1E2738]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {count} Members
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Select between 4 to 8 roommates. All shared costs will be split transparently.
              </p>
            </div>

            {/* Job Regular Feature Toggle */}
            <div
              className={`p-3.5 rounded-2xl border ${
                isDark ? 'bg-[#171E2B] border-white/[0.08]' : 'bg-slate-50 border-slate-200/80'
              }`}
            >
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableJobRegular}
                  onChange={(e) => setEnableJobRegular(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-slate-700 bg-slate-900 text-teal-600 focus:ring-teal-500"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      Job Regular (Attendance & Salary Tracking)
                    </span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      enableJobRegular
                        ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                        : 'bg-slate-800 text-slate-400'
                    }`}>
                      {enableJobRegular ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    8hr (₹700) / 12hr (₹1,016) shifts, OT @ ₹79/hr aur Thursday off calculate karne ke liye ise on rakhein. Sirf kharcha baantna ho toh off kar sakte hain.
                  </p>
                </div>
              </label>
            </div>

            {/* Mess Meal Feature Toggle */}
            <div
              className={`p-3.5 rounded-2xl border ${
                isDark ? 'bg-[#171E2B] border-white/[0.08]' : 'bg-slate-50 border-slate-200/80'
              }`}
            >
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableMess}
                  onChange={(e) => setEnableMess(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-slate-700 bg-slate-900 text-amber-600 focus:ring-amber-500"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      मेस हाजिरी (Mess Meal Attendance)
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        enableMess
                          ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/30'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {enableMess ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    कमरे में खाना खाया या बंद ट्रैक करने के लिए। जॉब प्रेजेंट होने पर मेस में भी ऑटोमैटिक प्रेजेंट हो जाएगा।
                  </p>
                </div>
              </label>
            </div>

            <div
              className={`p-4 rounded-xl border space-y-2 text-xs ${
                isDark
                  ? 'bg-[#171E2B]/70 border-white/[0.08] text-slate-300'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 text-emerald-500 font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>Admin Capabilities:</span>
              </div>
              <ul className={`list-disc list-inside space-y-1 pl-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                <li>Manage shared expenses & splits</li>
                <li>Record balance settlements</li>
                <li>Manage Job Regular attendance & salary settings</li>
                <li>Share Room ID with roommates to join</li>
              </ul>
            </div>

            <button
              type="submit"
              disabled={loading || !roomName.trim()}
              className="w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {loading && (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
              )}
              Create Room & Generate ID
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleJoin} className="space-y-5">
            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Room ID
              </label>
              <input
                type="text"
                required
                value={roomIdInput}
                onChange={(e) => setRoomIdInput(e.target.value.toUpperCase())}
                placeholder="e.g. RK-48291"
                className={`w-full px-4 py-3 border rounded-xl font-mono text-sm tracking-wider focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all uppercase ${
                  isDark
                    ? 'bg-[#171E2B] border-white/[0.08] text-white placeholder-slate-500'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                }`}
              />
              <p className={`mt-1.5 text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Ask your Room Admin for the 5-digit Room ID (Format: RK-XXXXX).
              </p>
            </div>

            <div
              className={`p-4 rounded-xl border space-y-2 text-xs ${
                isDark
                  ? 'bg-[#171E2B]/70 border-white/[0.08] text-slate-300'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 text-emerald-500 font-semibold">
                <Users className="w-4 h-4" />
                <span>Room Member Access:</span>
              </div>
              <p className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                Supports 4 to 8 members per room. All room members can add expenses, record settlements, and mark their personal daily job attendance.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading || !roomIdInput.trim()}
              className="w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {loading && (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
              )}
              Join Room
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        <div
          className={`mt-6 pt-4 border-t text-center text-[11px] text-slate-500 ${
            isDark ? 'border-white/[0.08]' : 'border-slate-200'
          }`}
        >
          <span>© {new Date().getFullYear()} Room Khata • Developed by </span>
          <strong className="text-emerald-500 font-semibold">Ujjawal</strong>
        </div>
      </div>
    </div>
  );
};
