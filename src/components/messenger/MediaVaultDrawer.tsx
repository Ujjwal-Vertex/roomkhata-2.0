import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Mic,
  Sparkles,
  X,
} from 'lucide-react';
import { RoomMessage } from '../../types';
import { formatBytes, formatDuration } from '../../lib/videoStorage';

interface MediaVaultDrawerProps {
  isOpen: boolean;
  isDark: boolean;
  threadTitle: string;
  messages: RoomMessage[];
  downloadingId: string | null;
  onClose: () => void;
  onOpenImage: (msg: RoomMessage) => void;
  onDownloadFile: (msg: RoomMessage) => void;
  onJumpToMessage: (msgId: string) => void;
}

type VaultTab = 'photos' | 'files' | 'voice';

export const MediaVaultDrawer: React.FC<MediaVaultDrawerProps> = ({
  isOpen,
  isDark,
  threadTitle,
  messages,
  downloadingId,
  onClose,
  onOpenImage,
  onDownloadFile,
  onJumpToMessage,
}) => {
  const [tab, setTab] = useState<VaultTab>('photos');

  const photos = useMemo(
    () => messages.filter((m) => m.mediaType === 'image').reverse(),
    [messages]
  );
  const files = useMemo(
    () => messages.filter((m) => m.mediaType === 'file').reverse(),
    [messages]
  );
  const voices = useMemo(
    () => messages.filter((m) => m.mediaType === 'voice').reverse(),
    [messages]
  );

  if (!isOpen) return null;

  const drawerMarkup = (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[200] flex justify-end bg-black/45 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md h-full flex flex-col border-l shadow-2xl ${
          isDark
            ? 'bg-[#0C1D16]/95 border-white/10 text-white'
            : 'bg-white/95 border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#007AFF]/12 text-[#007AFF] flex items-center justify-center shrink-0">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">Shared Media Vault</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {threadTitle} · {photos.length + files.length + voices.length} items
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close media vault"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-slate-500/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="px-4 py-3 shrink-0">
          <div
            className={`grid grid-cols-3 p-1 rounded-2xl text-xs font-bold ${
              isDark ? 'bg-white/[0.06]' : 'bg-slate-100'
            }`}
          >
            <button
              type="button"
              onClick={() => setTab('photos')}
              className={`h-9 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                tab === 'photos'
                  ? isDark
                    ? 'bg-white/15 text-white shadow-sm'
                    : 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Photos ({photos.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('files')}
              className={`h-9 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                tab === 'files'
                  ? isDark
                    ? 'bg-white/15 text-white shadow-sm'
                    : 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Files ({files.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('voice')}
              className={`h-9 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                tab === 'voice'
                  ? isDark
                    ? 'bg-white/15 text-white shadow-sm'
                    : 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Voice ({voices.length})</span>
            </button>
          </div>
        </div>

        {/* Vault Content */}
        <div className="flex-1 overflow-y-auto px-4 pb-6">
          {tab === 'photos' && (
            photos.length === 0 ? (
              <div className="h-60 flex flex-col items-center justify-center text-center text-slate-400 space-y-2">
                <ImageIcon className="w-8 h-8 opacity-40" />
                <p className="text-xs font-medium">No HD photos shared in this chat yet</p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {photos.map((msg) => (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => onOpenImage(msg)}
                    className="group relative aspect-square rounded-2xl overflow-hidden bg-black/15 cursor-pointer"
                  >
                    <img
                      src={msg.thumbnailUrl || msg.mediaUrl}
                      alt={msg.fileName || 'Shared photo'}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/55 text-white text-[9px] font-bold flex items-center gap-0.5">
                      <Sparkles className="w-2.5 h-2.5 text-emerald-400" />
                      HD
                    </span>
                  </button>
                ))}
              </div>
            )
          )}

          {tab === 'files' && (
            files.length === 0 ? (
              <div className="h-60 flex flex-col items-center justify-center text-center text-slate-400 space-y-2">
                <FileText className="w-8 h-8 opacity-40" />
                <p className="text-xs font-medium">No documents or files shared yet</p>
              </div>
            ) : (
              <div className="space-y-2">
                {files.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3 rounded-2xl border flex items-center gap-3 ${
                      isDark
                        ? 'bg-white/[0.04] border-white/10'
                        : 'bg-slate-50 border-slate-200/80'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold truncate">
                        {msg.fileName || 'Attachment'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {msg.senderName} · {formatBytes(msg.fileSize || 0)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDownloadFile(msg)}
                      disabled={downloadingId === msg.id}
                      aria-label="Download file"
                      className="w-9 h-9 rounded-xl bg-[#007AFF]/12 text-[#007AFF] hover:bg-[#007AFF]/20 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      {downloadingId === msg.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )
          )}

          {tab === 'voice' && (
            voices.length === 0 ? (
              <div className="h-60 flex flex-col items-center justify-center text-center text-slate-400 space-y-2">
                <Mic className="w-8 h-8 opacity-40" />
                <p className="text-xs font-medium">No voice notes sent yet</p>
              </div>
            ) : (
              <div className="space-y-2">
                {voices.map((msg) => (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onJumpToMessage(msg.id);
                    }}
                    className={`w-full text-left p-3 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      isDark
                        ? 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08]'
                        : 'bg-slate-50 border-slate-200/80 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                        <Mic className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{msg.senderName}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Voice note · {formatDuration(msg.durationSec || 0)}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-[#007AFF] shrink-0">
                      Jump
                    </span>
                  </button>
                ))}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(drawerMarkup, document.body) : drawerMarkup;
};
