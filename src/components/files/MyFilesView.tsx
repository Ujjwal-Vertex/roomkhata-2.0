import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { useTheme } from '../../context/ThemeContext';
import { appFilesService } from '../../services/appFilesService';
import {
  clearAllCachedBlobs,
  deleteCachedBlob,
  formatBytes,
  getCachedBlob,
  getCacheStorageStats,
  getInAppOnlyMode,
  getLocalFileMetas,
  removeLocalFileMeta,
  setInAppOnlyMode,
  subscribeInAppFiles,
  triggerExternalDownload,
} from '../../lib/inAppFileVault';
import { triggerHaptic } from '../../lib/haptics';
import type { AppFileFolder, SavedAppFile } from '../../types';
import {
  FolderOpen,
  FileText,
  FileSpreadsheet,
  Receipt,
  HardDrive,
  Trash2,
  Download,
  Eye,
  Plus,
  Search,
  Sparkles,
  X,
  ExternalLink,
  CheckCircle2,
  Briefcase,
  MessageSquare,
  FolderClosed,
} from 'lucide-react';

interface Props {
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (err: string) => void;
}

const FOLDERS: Array<{
  id: 'all' | AppFileFolder;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'all', label: 'All Files', icon: FolderOpen },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'salary', label: 'Salary Slips', icon: Briefcase },
  { id: 'bills', label: 'Bills', icon: Receipt },
  { id: 'docs', label: 'Room Docs', icon: FolderClosed },
  { id: 'chat', label: 'Chat Media', icon: MessageSquare },
];

export const MyFilesView: React.FC<Props> = ({ onNotifySuccess, onNotifyError }) => {
  const { currentUser } = useAuth();
  const { room } = useRoom();
  const { isDark } = useTheme();

  const [cloudFiles, setCloudFiles] = useState<SavedAppFile[]>([]);
  const [localFiles, setLocalFiles] = useState<SavedAppFile[]>(() => getLocalFileMetas());
  const [inAppOnly, setInAppOnlyState] = useState<boolean>(() => getInAppOnlyMode());
  const [cacheStats, setCacheStats] = useState<{ count: number; totalBytes: number }>({
    count: 0,
    totalBytes: 0,
  });

  const [activeFolder, setActiveFolder] = useState<'all' | AppFileFolder>('all');
  const [search, setSearch] = useState('');
  const [showAddDoc, setShowAddDoc] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docFolder, setDocFolder] = useState<AppFileFolder>('docs');
  const [docNote, setDocNote] = useState('');
  const [docUrl, setDocUrl] = useState('');
  const [savingDoc, setSavingDoc] = useState(false);

  // In-app preview state
  const [previewItem, setPreviewItem] = useState<{
    file: SavedAppFile;
    objectUrl?: string;
    textContent?: string;
    kind: 'pdf' | 'image' | 'text' | 'link' | 'missing';
  } | null>(null);

  const refreshLocalState = () => {
    setLocalFiles(getLocalFileMetas());
    setInAppOnlyState(getInAppOnlyMode());
    void getCacheStorageStats().then(setCacheStats);
  };

  useEffect(() => {
    refreshLocalState();
    return subscribeInAppFiles(refreshLocalState);
  }, []);

  useEffect(() => {
    if (!currentUser?.uid) {
      setCloudFiles([]);
      return;
    }
    return appFilesService.subscribeFiles(currentUser.uid, setCloudFiles);
  }, [currentUser?.uid]);

  useEffect(() => {
    return () => {
      if (previewItem?.objectUrl) {
        URL.revokeObjectURL(previewItem.objectUrl);
      }
    };
  }, [previewItem]);

  // Merge cloud + local metadata without duplicates
  const allFiles = useMemo(() => {
    const map = new Map<string, SavedAppFile>();
    localFiles.forEach((f) => map.set(f.id, f));
    cloudFiles.forEach((f) => map.set(f.id, f));
    return Array.from(map.values()).sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
  }, [cloudFiles, localFiles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allFiles.filter((f) => {
      if (activeFolder !== 'all' && f.folder !== activeFolder) return false;
      if (q) {
        const hay = `${f.name} ${f.note || ''} ${f.roomName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allFiles, activeFolder, search]);

  const handleToggleInAppOnly = () => {
    const next = !inAppOnly;
    triggerHaptic('selection');
    setInAppOnlyMode(next);
    setInAppOnlyState(next);
    onNotifySuccess(
      next
        ? 'Downloads will stay inside My Files (saves phone storage).'
        : 'Exports will also download directly to your phone.'
    );
  };

  const handleClearCache = async () => {
    triggerHaptic('medium');
    await clearAllCachedBlobs();
    setCacheStats({ count: 0, totalBytes: 0 });
    onNotifySuccess('App preview cache cleared! Phone storage is clean.');
  };

  const handlePreview = async (file: SavedAppFile) => {
    triggerHaptic('selection');
    if (previewItem?.objectUrl) {
      URL.revokeObjectURL(previewItem.objectUrl);
    }

    const blob = await getCachedBlob(file.id);
    if (blob) {
      if (file.mimeType.includes('pdf') || file.name.toLowerCase().endsWith('.pdf')) {
        const url = URL.createObjectURL(blob);
        setPreviewItem({ file, objectUrl: url, kind: 'pdf' });
        return;
      }
      if (file.mimeType.startsWith('image/')) {
        const url = URL.createObjectURL(blob);
        setPreviewItem({ file, objectUrl: url, kind: 'image' });
        return;
      }
      const txt = await blob.text();
      setPreviewItem({ file, textContent: txt.slice(0, 60000), kind: 'text' });
      return;
    }

    if (file.externalUrl) {
      setPreviewItem({ file, kind: 'link' });
      return;
    }
    if (file.note) {
      setPreviewItem({ file, textContent: file.note, kind: 'text' });
      return;
    }
    setPreviewItem({ file, kind: 'missing' });
  };

  const handleSaveToPhone = async (file: SavedAppFile) => {
    triggerHaptic('medium');
    const blob = await getCachedBlob(file.id);
    if (!blob) {
      if (file.externalUrl) {
        window.open(file.externalUrl, '_blank', 'noopener,noreferrer');
        return;
      }
      onNotifyError('Preview cache was cleared. Re-export this report from Reports tab to save.');
      return;
    }
    triggerExternalDownload(blob, file.name);
    onNotifySuccess(`Saved "${file.name}" to your phone.`);
  };

  const handleDelete = async (file: SavedAppFile) => {
    triggerHaptic('medium');
    await deleteCachedBlob(file.id);
    removeLocalFileMeta(file.id);
    if (currentUser?.uid) {
      try {
        await appFilesService.deleteFileMeta(currentUser.uid, file.id);
      } catch {
        // non-blocking if local-only
      }
    }
    void getCacheStorageStats().then(setCacheStats);
    onNotifySuccess(`Removed "${file.name}" from My Files.`);
  };

  const handleSaveManualDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim()) return;
    setSavingDoc(true);
    triggerHaptic('medium');
    try {
      const id = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const meta: Omit<SavedAppFile, 'uid'> = {
        id,
        name: docTitle.trim(),
        folder: docFolder,
        mimeType: docUrl.trim() ? 'text/uri-list' : 'text/plain',
        sizeBytes: new Blob([docNote.trim()]).size,
        source: 'manual_note',
        note: docNote.trim() || undefined,
        externalUrl: docUrl.trim() && /^https?:\/\//i.test(docUrl.trim()) ? docUrl.trim() : undefined,
        roomName: room?.name,
        createdAt: new Date().toISOString(),
      };
      if (currentUser?.uid) {
        await appFilesService.saveFileMeta(currentUser.uid, meta);
      }
      setDocTitle('');
      setDocNote('');
      setDocUrl('');
      setShowAddDoc(false);
      onNotifySuccess('Saved inside My Files Vault!');
    } catch (err: unknown) {
      onNotifyError(err instanceof Error ? err.message : 'Could not save document.');
    } finally {
      setSavingDoc(false);
    }
  };

  const renderFileIcon = (file: SavedAppFile) => {
    if (file.source === 'csv_export' || file.source === 'excel_export') {
      return <FileSpreadsheet className="w-4 h-4 text-emerald-500" />;
    }
    if (file.folder === 'bills') return <Receipt className="w-4 h-4 text-amber-500" />;
    if (file.folder === 'salary') return <Briefcase className="w-4 h-4 text-sky-500" />;
    return <FileText className="w-4 h-4" style={{ color: 'var(--rk-accent)' }} />;
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header & Zero-Storage Controls */}
      <div
        className={`rounded-[26px] border p-4 sm:p-5 space-y-4 ${
          isDark
            ? 'bg-[var(--rk-surface-panel)] border-[var(--rk-border)] text-white'
            : 'bg-white/92 border-[var(--rk-border)] text-slate-900 shadow-xs'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl text-white flex items-center justify-center shrink-0"
              style={{ background: 'var(--rk-gradient)' }}
            >
              <FolderOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                My Files &amp; Vault
              </h2>
              <p className="text-xs opacity-70">
                Reports, salary slips, bills &amp; room docs — organized inside the app
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              setShowAddDoc((v) => !v);
            }}
            className="min-h-[42px] px-4 rounded-xl text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
            style={{ background: 'var(--rk-gradient)' }}
          >
            <Plus className="w-4 h-4" />
            <span>{showAddDoc ? 'Close' : 'Add Doc / Link'}</span>
          </button>
        </div>

        {/* Storage Meter + In-App Only Toggle */}
        <div
          className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50/85 border-slate-200/80'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <HardDrive className="w-4 h-4 shrink-0" style={{ color: 'var(--rk-accent)' }} />
            <div className="min-w-0">
              <p className="text-xs font-bold tabular-nums">
                App Cache: {formatBytes(cacheStats.totalBytes)} ({cacheStats.count} cached) · Phone Downloads: 0 KB
              </p>
              <p className="text-[11px] opacity-65">
                {inAppOnly
                  ? 'New PDF/CSV/Excel exports stay inside My Files instead of filling phone storage.'
                  : 'Exports are saved both inside My Files and your phone Downloads folder.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handleToggleInAppOnly}
              className="min-h-[36px] px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              style={
                inAppOnly
                  ? {
                      background: 'var(--rk-accent-soft)',
                      color: 'var(--rk-accent)',
                      borderColor: 'var(--rk-border-hover)',
                    }
                  : undefined
              }
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{inAppOnly ? 'In-App Only: ON' : 'In-App Only: OFF'}</span>
            </button>

            {cacheStats.totalBytes > 0 && (
              <button
                type="button"
                onClick={() => void handleClearCache()}
                className="min-h-[36px] px-3 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-rose-500 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Cache</span>
              </button>
            )}
          </div>
        </div>

        {/* Add Manual Doc / Link Form */}
        {showAddDoc && (
          <form
            onSubmit={handleSaveManualDoc}
            className={`rounded-2xl border p-3.5 space-y-2.5 animate-fade-in ${
              isDark ? 'bg-black/25 border-white/12' : 'bg-white border-slate-200'
            }`}
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Doc title (e.g. Rent Agreement, Oct Bill)"
                className={`sm:col-span-2 h-10 px-3 rounded-xl text-xs border focus:outline-none ${
                  isDark
                    ? 'bg-white/[0.04] border-white/15 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-900'
                }`}
              />
              <select
                value={docFolder}
                onChange={(e) => setDocFolder(e.target.value as AppFileFolder)}
                className={`h-10 px-3 rounded-xl text-xs border ${
                  isDark
                    ? 'bg-white/[0.04] border-white/15 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-900'
                }`}
              >
                <option value="docs">Room Docs</option>
                <option value="bills">Bills</option>
                <option value="salary">Salary Slips</option>
                <option value="reports">Reports</option>
                <option value="chat">Chat Media</option>
              </select>
            </div>
            <input
              type="url"
              value={docUrl}
              onChange={(e) => setDocUrl(e.target.value)}
              placeholder="Optional cloud link (Google Drive / PDF URL — uses 0 KB!)"
              className={`w-full h-10 px-3 rounded-xl text-xs border focus:outline-none ${
                isDark
                  ? 'bg-white/[0.04] border-white/15 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
            <textarea
              rows={2}
              value={docNote}
              onChange={(e) => setDocNote(e.target.value)}
              placeholder="Short note, bill number, or details..."
              className={`w-full px-3 py-2 rounded-xl text-xs border focus:outline-none resize-none ${
                isDark
                  ? 'bg-white/[0.04] border-white/15 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingDoc}
                className="min-h-[38px] px-4 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--rk-gradient)' }}
              >
                {savingDoc ? 'Saving...' : 'Save to Vault'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Folder Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {FOLDERS.map((folder) => {
            const Icon = folder.icon;
            const active = activeFolder === folder.id;
            const count =
              folder.id === 'all'
                ? allFiles.length
                : allFiles.filter((f) => f.folder === folder.id).length;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setActiveFolder(folder.id);
                }}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'shadow-xs'
                    : isDark
                    ? 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.09]'
                    : 'bg-white border border-slate-200/80 text-slate-600 hover:bg-slate-50'
                }`}
                style={
                  active
                    ? { background: 'var(--rk-pill-active-bg)', color: 'var(--rk-pill-active-text)' }
                    : undefined
                }
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{folder.label}</span>
                {count > 0 && <span className="opacity-70 tabular-nums">({count})</span>}
              </button>
            );
          })}
        </div>

        <div className="relative sm:w-56 shrink-0">
          <Search className="w-3.5 h-3.5 opacity-50 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search files..."
            className={`w-full h-9 pl-8 pr-3 rounded-xl text-xs border focus:outline-none ${
              isDark
                ? 'bg-white/[0.05] border-white/12 text-white placeholder-slate-400'
                : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
            }`}
          />
        </div>
      </div>

      {/* File List */}
      {filtered.length === 0 ? (
        <div
          className={`rounded-[24px] border p-10 text-center space-y-2 ${
            isDark ? 'bg-white/[0.03] border-white/10' : 'bg-white/80 border-slate-200'
          }`}
        >
          <Sparkles className="w-6 h-6 mx-auto opacity-50" style={{ color: 'var(--rk-accent)' }} />
          <p className="text-sm font-bold">No files in this folder yet</p>
          <p className="text-xs opacity-65 max-w-sm mx-auto">
            Whenever you export a PDF, Salary Slip, CSV, or Excel sheet from Reports, it lands right here automatically without filling your phone&apos;s Downloads folder.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {filtered.map((file) => (
            <div
              key={file.id}
              className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 ${
                isDark ? 'bg-white/[0.04] border-white/10' : 'bg-white/92 border-slate-200'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isDark ? 'bg-white/[0.06]' : 'bg-slate-100'
                  }`}
                >
                  {renderFileIcon(file)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-[13px] font-bold truncate">{file.name}</p>
                  <p className="text-[11px] opacity-65 tabular-nums truncate mt-0.5">
                    {file.folder} · {formatBytes(file.sizeBytes)} ·{' '}
                    {new Date(file.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </p>
                  {file.note && <p className="text-[11px] opacity-75 truncate mt-0.5">{file.note}</p>}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void handlePreview(file)}
                  title="Preview inside app"
                  aria-label="Preview inside app"
                  className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                    isDark ? 'hover:bg-white/10 text-slate-200' : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <Eye className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveToPhone(file)}
                  title="Save copy to phone"
                  aria-label="Save copy to phone"
                  className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                    isDark ? 'hover:bg-white/10 text-emerald-400' : 'hover:bg-emerald-50 text-emerald-600'
                  }`}
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(file)}
                  title="Delete from My Files"
                  aria-label="Delete from My Files"
                  className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                    isDark ? 'hover:bg-rose-500/15 text-slate-400 hover:text-rose-400' : 'hover:bg-rose-50 text-slate-400 hover:text-rose-500'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* In-App Preview Modal */}
      {previewItem &&
        createPortal(
          <div
            className="fixed inset-0 z-[200] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
            onClick={() => setPreviewItem(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-3xl max-h-[88dvh] rounded-3xl border overflow-hidden flex flex-col ${
                isDark ? 'bg-[#0B1410] border-white/15 text-white' : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className="px-4 py-3 border-b border-black/10 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
                <p className="text-xs sm:text-sm font-bold truncate">{previewItem.file.name}</p>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleSaveToPhone(previewItem.file)}
                    className="h-8 px-3 rounded-xl text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    style={{ background: 'var(--rk-gradient)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save to Phone</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    aria-label="Close preview"
                    className="w-8 h-8 rounded-xl bg-black/10 dark:bg-white/10 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-auto p-3">
                {previewItem.kind === 'pdf' && previewItem.objectUrl && (
                  <iframe
                    src={previewItem.objectUrl}
                    title={previewItem.file.name}
                    className="w-full h-[70dvh] rounded-2xl bg-white"
                  />
                )}
                {previewItem.kind === 'image' && previewItem.objectUrl && (
                  <img
                    src={previewItem.objectUrl}
                    alt={previewItem.file.name}
                    className="max-w-full max-h-[70dvh] mx-auto rounded-2xl object-contain"
                  />
                )}
                {previewItem.kind === 'text' && (
                  <pre className="text-xs font-mono whitespace-pre-wrap break-words p-3 rounded-2xl bg-black/5 dark:bg-white/5 overflow-auto">
                    {previewItem.textContent}
                  </pre>
                )}
                {previewItem.kind === 'link' && previewItem.file.externalUrl && (
                  <div className="py-12 text-center space-y-3">
                    <p className="text-xs opacity-75">Stored as a zero-storage cloud link.</p>
                    <a
                      href={previewItem.file.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold"
                      style={{ background: 'var(--rk-gradient)' }}
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Open Document Link</span>
                    </a>
                  </div>
                )}
                {previewItem.kind === 'missing' && (
                  <div className="py-12 text-center space-y-2 text-xs opacity-75">
                    <p className="font-bold">Local preview cache was cleared.</p>
                    <p>Re-generate this report anytime from the Reports tab to preview it here again.</p>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
