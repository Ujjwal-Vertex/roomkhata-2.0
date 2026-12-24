import React, { useState, useEffect } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { noticeService } from '../../services/noticeService';
import { RoomNotice, NoticeCategory } from '../../types';
import { copyToClipboard } from '../../lib/clipboard';
import { EmptyState } from '../common/EmptyState';
import {
  Pin,
  Wifi,
  Phone,
  Zap,
  ShieldCheck,
  Plus,
  Copy,
  Check,
  Edit2,
  Trash2,
  X,
  ExternalLink,
  MessageSquare,
  Sparkles,
} from 'lucide-react';

interface Props {
  onNotifySuccess?: (msg: string) => void;
  onNotifyError?: (msg: string) => void;
  onNotifyUndo?: (msg: string, onUndo: () => Promise<void> | void) => void;
  onNavigateToTab?: (tab: string) => void;
  quickActionNonce?: number;
}

export const NoticeBoardView: React.FC<Props> = ({
  onNotifySuccess = () => {},
  onNotifyError = () => {},
  onNotifyUndo,
  onNavigateToTab,
  quickActionNonce,
}) => {
  const { roomId, room } = useRoom();
  const { currentUser, userProfile } = useAuth();
  const { isDark } = useTheme();

  const [notices, setNotices] = useState<RoomNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Edit / Add Modal
  const [showModal, setShowModal] = useState(false);
  const [editingNotice, setEditingNotice] = useState<RoomNotice | null>(null);

  const [category, setCategory] = useState<NoticeCategory>('general');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [wifiSSID, setWifiSSID] = useState('');
  const [wifiPassword, setWifiPassword] = useState('');
  const [landlordName, setLandlordName] = useState('');
  const [landlordPhone, setLandlordPhone] = useState('');
  const [landlordUPI, setLandlordUPI] = useState('');
  const [consumerNumber, setConsumerNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!roomId) return;
    setLoading(true);

    const unsubscribe = noticeService.subscribeNotices(
      roomId,
      (fetched) => {
        setNotices(fetched);
        setLoading(false);

        // If empty, auto-seed default cards for WiFi, Landlord, Electricity, Rules!
        if (fetched.length === 0 && currentUser) {
          const myName = userProfile?.name || currentUser.displayName || 'Admin';
          noticeService.seedDefaultNoticesIfEmpty(roomId, currentUser.uid, myName);
        }
      },
      () => setLoading(false)
    );

    return () => unsubscribe();
  }, [roomId, currentUser]);

  const handleCopy = async (text: string, key: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
      if (onNotifySuccess) onNotifySuccess('Copied to clipboard!');
    }
  };

  const handleOpenAdd = () => {
    setEditingNotice(null);
    setCategory('general');
    setTitle('');
    setContent('');
    setWifiSSID('');
    setWifiPassword('');
    setLandlordName('');
    setLandlordPhone('');
    setLandlordUPI('');
    setConsumerNumber('');
    setShowModal(true);
  };

  useEffect(() => {
    if (quickActionNonce) {
      handleOpenAdd();
    }
  }, [quickActionNonce]);

  const handleOpenEdit = (n: RoomNotice) => {
    setEditingNotice(n);
    setCategory(n.category);
    setTitle(n.title);
    setContent(n.content || '');
    setWifiSSID(n.meta?.wifiSSID || '');
    setWifiPassword(n.meta?.wifiPassword || '');
    setLandlordName(n.meta?.landlordName || '');
    setLandlordPhone(n.meta?.landlordPhone || '');
    setLandlordUPI(n.meta?.landlordUPI || '');
    setConsumerNumber(n.meta?.consumerNumber || '');
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId || !currentUser || !title.trim()) return;

    setSubmitting(true);
    try {
      const myName = userProfile?.name || currentUser.displayName || 'Member';
      const meta: Record<string, any> = {};
      if (category === 'wifi') {
        if (wifiSSID) meta.wifiSSID = wifiSSID.trim();
        if (wifiPassword) meta.wifiPassword = wifiPassword.trim();
      } else if (category === 'landlord') {
        if (landlordName) meta.landlordName = landlordName.trim();
        if (landlordPhone) meta.landlordPhone = landlordPhone.trim();
        if (landlordUPI) meta.landlordUPI = landlordUPI.trim();
      } else if (category === 'electricity') {
        if (consumerNumber) meta.consumerNumber = consumerNumber.trim();
      }

      await noticeService.saveNotice(roomId, {
        id: editingNotice ? editingNotice.id : undefined,
        category,
        title,
        content,
        meta,
        createdByUid: currentUser.uid,
        createdByName: myName,
      });

      setShowModal(false);
      if (onNotifySuccess) {
        onNotifySuccess(editingNotice ? 'Notice updated!' : 'Notice posted to room board!');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (noticeId: string) => {
    if (!roomId) return;
    const snapshot = notices.find((n) => n.id === noticeId);
    try {
      await noticeService.deleteNotice(roomId, noticeId);
      if (snapshot && onNotifyUndo && currentUser) {
        onNotifyUndo('Notice removed', async () => {
          await noticeService.saveNotice(roomId, {
            category: snapshot.category,
            title: snapshot.title,
            content: snapshot.content || '',
            pinned: snapshot.pinned,
            meta: snapshot.meta || {},
            createdByUid: currentUser.uid,
            createdByName: snapshot.createdByName || userProfile?.name || 'Member',
          });
          onNotifySuccess('Notice restored');
        });
      } else if (onNotifySuccess) {
        onNotifySuccess('Notice removed');
      }
    } catch (err: any) {
      console.error(err);
      onNotifyError?.(err?.message || 'Failed to delete notice');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="ios-glass-card p-5 sm:p-7 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/12 text-emerald-500 flex items-center justify-center border border-emerald-500/20 shrink-0">
              <Pin className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-500">
                ROOM NOTICE BOARD & ESSENTIALS
              </span>
              <h2 className={`text-xl sm:text-2xl font-bold tracking-tight mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Notice Board & Landlord Info
              </h2>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Room Wi-Fi, Makan Malik ka contact & UPI, Bijli meter no., aur jaruri guidelines.
              </p>
            </div>
          </div>

          <button
            onClick={handleOpenAdd}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Post Notice / Info</span>
          </button>
        </div>
      </div>

      {/* Notices Grid */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs">Loading notice board...</div>
      ) : notices.length === 0 ? (
        <EmptyState
          variant="notices"
          title="No room notices posted yet"
          description="Pin Wi-Fi credentials, landlord contact & UPI, electricity consumer number, or shared room guidelines here."
          actionLabel="Post Notice / Info"
          onAction={handleOpenAdd}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {notices.map((notice) => {
            const isWifi = notice.category === 'wifi';
            const isLandlord = notice.category === 'landlord';
            const isElectricity = notice.category === 'electricity';
            const isRule = notice.category === 'rule';

            return (
              <div
                key={notice.id}
                className="ios-glass-card p-5 relative flex flex-col justify-between transition-all group"
              >
                <div>
                  {/* Top Bar of card */}
                  <div
                    className={`flex items-center justify-between gap-2 pb-3 border-b mb-3 ${
                      isDark ? 'border-white/[0.08]' : 'border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {isWifi && <Wifi className="w-4 h-4 text-emerald-400" />}
                      {isLandlord && <Phone className="w-4 h-4 text-emerald-400" />}
                      {isElectricity && <Zap className="w-4 h-4 text-amber-400" />}
                      {isRule && <ShieldCheck className="w-4 h-4 text-rose-400" />}
                      {!isWifi && !isLandlord && !isElectricity && !isRule && (
                        <Pin className="w-4 h-4 text-indigo-400" />
                      )}
                      <span className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {notice.category}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => handleOpenEdit(notice)}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                          isDark ? 'text-slate-400 hover:text-white hover:bg-white/10' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                        title="Edit Notice"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(notice.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Delete Notice"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Title & Body */}
                  <h4 className={`text-base font-bold mb-1 ${isDark ? 'text-white' : 'text-slate-900'}`}>{notice.title}</h4>
                  {notice.content && (
                    <p className={`text-xs leading-relaxed whitespace-pre-wrap ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                      {notice.content}
                    </p>
                  )}

                  {/* Special Meta Data Badges */}
                  {/* WiFi Specific Card */}
                  {isWifi && notice.meta && (
                    <div
                      className={`mt-4 p-3.5 rounded-2xl border space-y-2 ${
                        isDark ? 'bg-cyan-950/30 border-cyan-500/20' : 'bg-cyan-50 border-cyan-200'
                      }`}
                    >
                      {notice.meta.wifiSSID && (
                        <div className="flex items-center justify-between text-xs">
                          <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                            Wi-Fi Name (SSID):
                          </span>
                          <span className="font-mono font-bold text-cyan-700 dark:text-cyan-300">
                            {notice.meta.wifiSSID}
                          </span>
                        </div>
                      )}
                      {notice.meta.wifiPassword && (
                        <div className="flex items-center justify-between text-xs pt-1 border-t border-cyan-500/15">
                          <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                            Password:
                          </span>
                          <button
                            onClick={() =>
                              handleCopy(notice.meta!.wifiPassword!, `wifi_${notice.id}`)
                            }
                            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-600/15 hover:bg-cyan-600/25 text-cyan-700 dark:text-cyan-300 font-mono font-bold text-xs border border-cyan-500/30 cursor-pointer transition-colors"
                            title="Click to copy password"
                          >
                            <span>{notice.meta.wifiPassword}</span>
                            {copiedKey === `wifi_${notice.id}` ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Landlord Specific Card */}
                  {isLandlord && notice.meta && (
                    <div
                      className={`mt-4 p-3.5 rounded-2xl border space-y-2.5 ${
                        isDark
                          ? 'bg-emerald-950/30 border-emerald-500/20'
                          : 'bg-emerald-50 border-emerald-200'
                      }`}
                    >
                      {notice.meta.landlordName && (
                        <div className="flex items-center justify-between text-xs">
                          <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                            Landlord:
                          </span>
                          <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {notice.meta.landlordName}
                          </span>
                        </div>
                      )}
                      {notice.meta.landlordPhone && (
                        <div className="flex items-center justify-between text-xs pt-1 border-t border-emerald-500/15">
                          <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                            Phone:
                          </span>
                          <div className="flex items-center gap-2">
                            <a
                              href={`tel:${notice.meta.landlordPhone}`}
                              className="font-mono font-bold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1"
                            >
                              <Phone className="w-3 h-3" />
                              <span>{notice.meta.landlordPhone}</span>
                            </a>
                            <button
                              onClick={() =>
                                handleCopy(notice.meta!.landlordPhone!, `phone_${notice.id}`)
                              }
                              className="text-slate-400 hover:text-teal-500"
                            >
                              {copiedKey === `phone_${notice.id}` ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                      {notice.meta.landlordUPI && (
                        <div className="flex items-center justify-between text-xs pt-1 border-t border-emerald-500/15">
                          <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                            Rent UPI:
                          </span>
                          <button
                            onClick={() =>
                              handleCopy(notice.meta!.landlordUPI!, `upi_${notice.id}`)
                            }
                            className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-bold border border-emerald-500/25 cursor-pointer"
                          >
                            <span>{notice.meta.landlordUPI}</span>
                            {copiedKey === `upi_${notice.id}` ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Electricity Specific Card */}
                  {isElectricity && notice.meta && notice.meta.consumerNumber && (
                    <div
                      className={`mt-4 p-3.5 rounded-2xl border space-y-2 ${
                        isDark
                          ? 'bg-amber-950/30 border-amber-500/20'
                          : 'bg-amber-50 border-amber-200'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                          CA / Consumer No:
                        </span>
                        <button
                          onClick={() =>
                            handleCopy(notice.meta!.consumerNumber!, `ca_${notice.id}`)
                          }
                          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-600/15 hover:bg-amber-600/25 text-amber-700 dark:text-amber-300 font-mono font-bold text-xs border border-amber-500/30 cursor-pointer"
                        >
                          <span>{notice.meta.consumerNumber}</span>
                          {copiedKey === `ca_${notice.id}` ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div
                  className={`mt-4 pt-3 border-t text-[10px] text-slate-500 flex items-center justify-between ${
                    isDark ? 'border-white/[0.08]' : 'border-slate-200/80'
                  }`}
                >
                  <span>Posted by {notice.createdByName}</span>
                  <span>{new Date(notice.updatedAt || notice.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Notice Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div
            className={`border rounded-3xl w-full max-w-md p-5 sm:p-6 shadow-2xl relative my-auto animate-scale-up ${
              isDark ? 'bg-[#121721] border-white/[0.1]' : 'bg-white border-slate-200'
            }`}
          >
            <div
              className={`flex items-center justify-between pb-3 border-b ${
                isDark ? 'border-white/[0.08]' : 'border-slate-200'
              }`}
            >
              <h3 className={`font-bold text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {editingNotice ? 'Edit Room Info / Notice' : 'Post Notice or Room Info'}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className={`p-1.5 rounded-xl ${
                  isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label
                  className={`text-xs font-semibold block mb-1 ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}
                >
                  Category (प्रकार)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['wifi', 'landlord', 'electricity', 'rule', 'general'] as NoticeCategory[]).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`py-1.5 px-2 rounded-xl text-xs font-semibold border transition-all uppercase cursor-pointer ${
                          category === cat
                            ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                            : isDark
                            ? 'bg-[#171E2B] text-slate-400 border-white/[0.08] hover:bg-[#1E2738]'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {cat}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div>
                <label
                  className={`text-xs font-semibold block mb-1 ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}
                >
                  Title (शीर्षक)*
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    category === 'wifi'
                      ? 'Room Wi-Fi Connection'
                      : category === 'landlord'
                      ? 'Landlord / Malik Info'
                      : 'Notice title...'
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={`w-full border rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-emerald-500 ${
                    isDark
                      ? 'bg-[#171E2B] border-white/[0.08] text-white placeholder-slate-500'
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                  }`}
                />
              </div>

              <div>
                <label
                  className={`text-xs font-semibold block mb-1 ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}
                >
                  Description / Note (विवरण)
                </label>
                <textarea
                  rows={2}
                  placeholder="Additional notes, instructions..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className={`w-full border rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-emerald-500 ${
                    isDark
                      ? 'bg-[#171E2B] border-white/[0.08] text-white placeholder-slate-500'
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                  }`}
                />
              </div>

              {/* Conditional inputs based on category */}
              {category === 'wifi' && (
                <div
                  className={`p-3 rounded-2xl border space-y-2.5 ${
                    isDark ? 'bg-cyan-950/20 border-cyan-500/20' : 'bg-cyan-50 border-cyan-200'
                  }`}
                >
                  <div>
                    <label className="text-[11px] font-bold text-cyan-700 dark:text-cyan-300 block mb-1">
                      Wi-Fi Name (SSID)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. JioFiber_Flat302"
                      value={wifiSSID}
                      onChange={(e) => setWifiSSID(e.target.value)}
                      className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-cyan-500 ${
                        isDark
                          ? 'bg-[#0B0E14] border-white/[0.08] text-white'
                          : 'bg-white border-cyan-200 text-slate-900'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-cyan-700 dark:text-cyan-300 block mb-1">
                      Wi-Fi Password
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Password1234"
                      value={wifiPassword}
                      onChange={(e) => setWifiPassword(e.target.value)}
                      className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-cyan-500 ${
                        isDark
                          ? 'bg-[#0B0E14] border-white/[0.08] text-white'
                          : 'bg-white border-cyan-200 text-slate-900'
                      }`}
                    />
                  </div>
                </div>
              )}

              {category === 'landlord' && (
                <div
                  className={`p-3 rounded-2xl border space-y-2.5 ${
                    isDark ? 'bg-emerald-950/20 border-emerald-500/20' : 'bg-emerald-50 border-emerald-200'
                  }`}
                >
                  <div>
                    <label className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 block mb-1">
                      Landlord Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Sharma Uncle"
                      value={landlordName}
                      onChange={(e) => setLandlordName(e.target.value)}
                      className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500 ${
                        isDark
                          ? 'bg-[#0B0E14] border-white/[0.08] text-white'
                          : 'bg-white border-emerald-200 text-slate-900'
                      }`}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 block mb-1">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        placeholder="9876543210"
                        value={landlordPhone}
                        onChange={(e) => setLandlordPhone(e.target.value)}
                        className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500 ${
                          isDark
                            ? 'bg-[#0B0E14] border-white/[0.08] text-white'
                            : 'bg-white border-emerald-200 text-slate-900'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 block mb-1">
                        Rent UPI ID
                      </label>
                      <input
                        type="text"
                        placeholder="malik@upi"
                        value={landlordUPI}
                        onChange={(e) => setLandlordUPI(e.target.value)}
                        className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500 ${
                          isDark
                            ? 'bg-[#0B0E14] border-white/[0.08] text-white'
                            : 'bg-white border-emerald-200 text-slate-900'
                        }`}
                      />
                    </div>
                  </div>
                </div>
              )}

              {category === 'electricity' && (
                <div
                  className={`p-3 rounded-2xl border ${
                    isDark ? 'bg-amber-950/20 border-amber-500/20' : 'bg-amber-50 border-amber-200'
                  }`}
                >
                  <label className="text-[11px] font-bold text-amber-700 dark:text-amber-300 block mb-1">
                    Meter CA / Consumer Number
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. CA-1029384756"
                    value={consumerNumber}
                    onChange={(e) => setConsumerNumber(e.target.value)}
                    className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-amber-500 ${
                      isDark
                        ? 'bg-[#0B0E14] border-white/[0.08] text-white'
                        : 'bg-white border-amber-200 text-slate-900'
                    }`}
                  />
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Card'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
