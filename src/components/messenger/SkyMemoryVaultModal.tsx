import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { skyMemoryService } from '../../services/skyMemoryService';
import { triggerHaptic } from '../../lib/haptics';
import { AiMemoryCategory, AiMemoryItem } from '../../types';
import {
  Brain,
  Plus,
  Trash2,
  X,
  Star,
  Heart,
  User,
  Sparkles,
  Home,
  Target,
  ShieldCheck,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  memories: AiMemoryItem[];
  onNotifySuccess?: (msg: string) => void;
  onNotifyError?: (err: string) => void;
}

const CATEGORY_META: Array<{
  id: AiMemoryCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'personal', label: 'Personal', icon: User },
  { id: 'relationship', label: 'Relationships', icon: Heart },
  { id: 'preference', label: 'Preferences', icon: Sparkles },
  { id: 'goal', label: 'Goals', icon: Target },
  { id: 'room', label: 'Room Habits', icon: Home },
  { id: 'other', label: 'Other', icon: Brain },
];

export const SkyMemoryVaultModal: React.FC<Props> = ({
  isOpen,
  onClose,
  memories,
  onNotifySuccess,
  onNotifyError,
}) => {
  const { currentUser } = useAuth();
  const { isDark } = useTheme();

  const [filterCat, setFilterCat] = useState<'all' | AiMemoryCategory>('all');
  const [newFact, setNewFact] = useState('');
  const [newCat, setNewCat] = useState<AiMemoryCategory>('personal');
  const [newImportance, setNewImportance] = useState<'high' | 'normal'>('normal');
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const filtered =
    filterCat === 'all'
      ? memories
      : memories.filter((m) => m.category === filterCat);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !newFact.trim()) return;
    setSaving(true);
    triggerHaptic('medium');
    try {
      await skyMemoryService.addMemory(currentUser.uid, {
        category: newCat,
        fact: newFact.trim(),
        importance: newImportance,
        source: 'manual',
      });
      setNewFact('');
      triggerHaptic('success');
      onNotifySuccess?.('Memory saved for Sky!');
    } catch (err: unknown) {
      onNotifyError?.(err instanceof Error ? err.message : 'Could not save memory');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!currentUser) return;
    triggerHaptic('light');
    try {
      await skyMemoryService.deleteMemory(currentUser.uid, id);
    } catch (err: unknown) {
      onNotifyError?.(err instanceof Error ? err.message : 'Could not delete memory');
    }
  };

  const handleToggleImportance = async (item: AiMemoryItem) => {
    if (!currentUser) return;
    triggerHaptic('selection');
    try {
      await skyMemoryService.updateMemory(currentUser.uid, item.id, {
        importance: item.importance === 'high' ? 'normal' : 'high',
      });
    } catch {
      // ignore
    }
  };

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[240] bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg max-h-[88dvh] flex flex-col rounded-[28px] border overflow-hidden shadow-2xl ${
          isDark
            ? 'bg-[#0C1814]/95 border-white/15 text-white'
            : 'bg-white/95 border-emerald-900/15 text-slate-900'
        }`}
      >
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
            isDark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-emerald-50/40'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-emerald-500 to-sky-500 text-white flex items-center justify-center shrink-0">
              <Brain className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold truncate">
                Sky Private Memory Vault
              </h3>
              <p className="text-[11px] opacity-70 truncate flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
                <span>Only you can view or edit · Auto-used in calls & chats</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Memory Vault"
            className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Add Memory Form */}
        <form
          onSubmit={handleAdd}
          className={`p-4 border-b space-y-2.5 ${
            isDark ? 'border-white/10 bg-black/20' : 'border-slate-200 bg-slate-50/70'
          }`}
        >
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {CATEGORY_META.map((cat) => {
              const Icon = cat.icon;
              const active = newCat === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setNewCat(cat.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : isDark
                      ? 'bg-white/5 text-slate-300 border-white/10'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newFact}
              onChange={(e) => setNewFact(e.target.value)}
              maxLength={360}
              placeholder="Teach Sky something to remember (e.g., My birthday is Oct 12, prefer late-night chai chats)..."
              className={`flex-1 px-3 py-2.5 rounded-xl text-xs border focus:outline-none ${
                isDark
                  ? 'bg-black/40 border-white/15 text-white placeholder-slate-500'
                  : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
              }`}
            />
            <button
              type="button"
              onClick={() => setNewImportance((p) => (p === 'high' ? 'normal' : 'high'))}
              title="Mark High Priority"
              className={`h-10 w-10 rounded-xl border flex items-center justify-center cursor-pointer shrink-0 ${
                newImportance === 'high'
                  ? 'bg-amber-500/20 border-amber-400 text-amber-400'
                  : isDark
                  ? 'bg-white/5 border-white/10 text-slate-400'
                  : 'bg-white border-slate-200 text-slate-400'
              }`}
            >
              <Star className={`w-4 h-4 ${newImportance === 'high' ? 'fill-current' : ''}`} />
            </button>
            <button
              type="submit"
              disabled={saving || !newFact.trim()}
              className="h-10 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Save</span>
            </button>
          </div>
        </form>

        {/* Category Filter Tabs */}
        <div className="px-4 pt-3 pb-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => setFilterCat('all')}
            className={`px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer shrink-0 ${
              filterCat === 'all'
                ? 'bg-sky-500 text-white'
                : isDark
                ? 'bg-white/5 text-slate-300'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            All ({memories.length})
          </button>
          {CATEGORY_META.map((cat) => {
            const count = memories.filter((m) => m.category === cat.id).length;
            if (count === 0) return null;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setFilterCat(cat.id)}
                className={`px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer shrink-0 ${
                  filterCat === cat.id
                    ? 'bg-sky-500 text-white'
                    : isDark
                    ? 'bg-white/5 text-slate-300'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        {/* Memory List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs opacity-70 space-y-1.5">
              <Brain className="w-8 h-8 mx-auto opacity-40" />
              <p className="font-semibold">No memories saved yet.</p>
              <p>Chat or call Sky — meaningful details are remembered automatically, or add one above.</p>
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className={`p-3 rounded-2xl border flex items-start justify-between gap-2.5 ${
                  isDark
                    ? 'bg-white/[0.04] border-white/10'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide bg-emerald-500/15 text-emerald-500">
                      {item.category}
                    </span>
                    {item.importance === 'high' && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-400">
                        Priority
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed break-words">{item.fact}</p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleImportance(item)}
                    title="Toggle priority"
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      item.importance === 'high'
                        ? 'text-amber-400'
                        : 'text-slate-400 hover:text-amber-400'
                    }`}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        item.importance === 'high' ? 'fill-current' : ''
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    title="Forget memory"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
