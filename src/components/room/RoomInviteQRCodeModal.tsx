import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { useRoom } from '../../context/RoomContext';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import { copyToClipboard } from '../../lib/clipboard';
import {
  QrCode,
  X,
  Copy,
  Check,
  Share2,
  Download,
  Users,
  DoorOpen,
  Sparkles,
  ExternalLink,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onNotifySuccess?: (msg: string) => void;
  onNotifyError?: (msg: string) => void;
}

export const RoomInviteQRCodeModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onNotifySuccess,
  onNotifyError,
}) => {
  const { room, roomId, members } = useRoom();
  const { isDark } = useTheme();

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const inviteUrl = typeof window !== 'undefined' && roomId
    ? `${window.location.origin}?join=${encodeURIComponent(roomId)}`
    : '';

  useEffect(() => {
    if (!isOpen || !roomId) {
      setQrDataUrl(null);
      return;
    }

    let isMounted = true;
    setLoading(true);

    QRCode.toDataURL(inviteUrl, {
      width: 400,
      margin: 1.8,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'H',
    })
      .then((url) => {
        if (isMounted) {
          setQrDataUrl(url);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error('QR code generation error:', err);
        if (isMounted) {
          setLoading(false);
          if (onNotifyError) onNotifyError('Failed to generate invite QR code.');
        }
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, roomId, inviteUrl]);

  if (!isOpen) return null;

  const maxMembers = room?.maxMembers || 4;
  const remainingSpots = Math.max(0, maxMembers - members.length);

  const handleCopyLink = async () => {
    triggerHaptic('medium');
    const ok = await copyToClipboard(inviteUrl);
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
      if (onNotifySuccess) onNotifySuccess('Invite link copied to clipboard! 🔗');
    }
  };

  const handleCopyCode = async () => {
    if (!roomId) return;
    triggerHaptic('medium');
    const ok = await copyToClipboard(roomId);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
      if (onNotifySuccess) onNotifySuccess('Room ID copied! 📋');
    }
  };

  const handleShareWhatsApp = () => {
    if (!roomId) return;
    triggerHaptic('medium');
    const text = [
      `🏠 *[ROOM KHATA INVITE]* 🏠`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `Aapko *${room?.name || 'Shared Living'}* room me invite kiya gaya hai!`,
      ``,
      `🔑 *Room Code:* *${roomId}*`,
      `👥 *Members:* ${members.length}/${maxMembers}`,
      ``,
      `📲 *Instant Join Link:*`,
      inviteUrl,
      `━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `👉 Click the link or scan the QR Code on Room Khata to join our shared ledger!`,
    ].join('\n');

    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
    if (onNotifySuccess) onNotifySuccess('Opened WhatsApp to share room invite! 🚀');
  };

  const handleDownloadQR = () => {
    if (!qrDataUrl) return;
    triggerHaptic('light');
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `room-invite-${room?.name || 'room'}-${roomId?.slice(0, 6)}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (onNotifySuccess) onNotifySuccess('QR Code downloaded! 📥');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in select-none">
      <div
        className={`relative w-full max-w-sm rounded-[32px] border p-5 sm:p-6 shadow-2xl transition-all overflow-hidden ${
          isDark
            ? 'bg-slate-900 border-indigo-500/30 text-white'
            : 'bg-white border-blue-200 text-slate-900'
        }`}
      >
        {/* Ambient Top Glow */}
        <div className="absolute -top-20 -right-20 w-44 h-44 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-cyan-400 flex items-center justify-center text-white shadow-md shadow-indigo-500/25">
              <QrCode className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <h3 className="font-extrabold text-base tracking-tight leading-tight">
                Room Invite QR Code
              </h3>
              <p className="text-[11px] text-slate-400 font-medium">
                Scan or share code to join room
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-white flex items-center justify-center transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Room Info Tag */}
        <div className="my-3.5 p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-between text-xs">
          <div className="min-w-0 pr-2">
            <span className="text-[10px] text-indigo-400 font-bold uppercase tracking-wider block">
              Active Room
            </span>
            <span className="font-extrabold text-sm truncate block text-indigo-600 dark:text-indigo-300">
              {room?.name || 'Shared Living'}
            </span>
          </div>
          <div className="shrink-0 text-right">
            <span className="text-[10px] text-slate-400 block font-semibold">Capacity</span>
            <span className="font-bold text-slate-700 dark:text-slate-300">
              {members.length} / {maxMembers} ({remainingSpots} left)
            </span>
          </div>
        </div>

        {/* QR Code Canvas Card */}
        <div className="flex flex-col items-center justify-center p-4 rounded-3xl bg-slate-950/5 dark:bg-black/40 border border-slate-200 dark:border-slate-800">
          {loading ? (
            <div className="w-56 h-56 flex flex-col items-center justify-center gap-2">
              <div className="w-8 h-8 border-3 border-indigo-500 border-t-transparent rounded-full animate-spin" />
              <span className="text-xs text-slate-400 font-semibold">Generating QR Code...</span>
            </div>
          ) : qrDataUrl ? (
            <div className="relative p-3 bg-white rounded-2xl shadow-lg border border-slate-200">
              <img
                src={qrDataUrl}
                alt="Room Invite QR Code"
                className="w-56 h-56 object-contain rounded-xl block"
              />
              {/* Center Logo Badge */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 border-2 border-white shadow-md flex items-center justify-center text-white font-black text-xs">
                  RK
                </div>
              </div>
            </div>
          ) : (
            <div className="w-56 h-56 flex items-center justify-center text-xs text-slate-400">
              Failed to load QR code
            </div>
          )}

          <p className="mt-3 text-[11px] text-center text-slate-500 dark:text-slate-400 font-medium">
            Scan with phone camera or Google Lens to join instantly!
          </p>
        </div>

        {/* Room Code Display with Copy Button */}
        <div className="mt-3.5 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Room ID / Invite Code
            </span>
            <span className="font-mono font-black text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate block">
              {roomId}
            </span>
          </div>

          <button
            type="button"
            onClick={handleCopyCode}
            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shrink-0"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedCode ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        {/* Action Controls */}
        <div className="mt-4 space-y-2">
          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-green-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
          >
            <Share2 className="w-4 h-4" />
            <span>Share Invite on WhatsApp 📲</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className={`flex-1 py-2.5 px-3 rounded-2xl border font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <ExternalLink className="w-3.5 h-3.5 text-indigo-500" />}
              <span>{copiedLink ? 'Link Copied!' : 'Copy Direct Link'}</span>
            </button>

            {qrDataUrl && (
              <button
                type="button"
                onClick={handleDownloadQR}
                className={`py-2.5 px-3 rounded-2xl border font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                }`}
                title="Download QR code image"
              >
                <Download className="w-3.5 h-3.5 text-indigo-500" />
                <span>Save</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
