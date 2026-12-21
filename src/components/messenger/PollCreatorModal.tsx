import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { BarChart3, Plus, Trash2, X } from 'lucide-react';
import { triggerHaptic } from '../../lib/haptics';

interface PollCreatorModalProps {
  isOpen: boolean;
  isDark: boolean;
  threadTitle: string;
  onClose: () => void;
  onSubmit: (data: {
    question: string;
    options: string[];
    allowMultiple: boolean;
  }) => Promise<void>;
}

export const PollCreatorModal: React.FC<PollCreatorModalProps> = ({
  isOpen,
  isDark,
  threadTitle,
  onClose,
  onSubmit,
}) => {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const validOptions = options.map((o) => o.trim()).filter(Boolean);
  const canSubmit = question.trim().length > 0 && validOptions.length >= 2 && !submitting;

  const handleAddOption = () => {
    if (options.length >= 6) return;
    triggerHaptic('light');
    setOptions((prev) => [...prev, '']);
  };

  const handleRemoveOption = (idx: number) => {
    if (options.length <= 2) return;
    triggerHaptic('light');
    setOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await onSubmit({
        question: question.trim(),
        options: validOptions,
        allowMultiple,
      });
      setQuestion('');
      setOptions(['', '']);
      setAllowMultiple(false);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const modalMarkup = (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl p-5 sm:p-6 shadow-2xl border animate-scale-up ${
          isDark
            ? 'bg-[#0F221B]/95 border-white/12 text-white'
            : 'bg-white/95 border-white text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold truncate">Create Live Poll</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Posting in {threadTitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close poll modal"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-slate-500/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Question
            </label>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g., Aaj dinner me kya banega?"
              autoFocus
              maxLength={140}
              className={`w-full px-3.5 py-2.5 rounded-2xl border text-sm font-medium focus:outline-none ${
                isDark
                  ? 'bg-white/[0.06] border-white/12 text-white placeholder:text-slate-500 focus:border-[#34C782]'
                  : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-[#007AFF]'
              }`}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Options ({options.length}/6)
              </label>
              {options.length < 6 && (
                <button
                  type="button"
                  onClick={handleAddOption}
                  className="text-xs font-bold text-[#007AFF] hover:opacity-80 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add option</span>
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) =>
                      setOptions((prev) =>
                        prev.map((item, i) => (i === idx ? e.target.value : item))
                      )
                    }
                    placeholder={`Option ${idx + 1}`}
                    maxLength={80}
                    className={`flex-1 px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none ${
                      isDark
                        ? 'bg-white/[0.05] border-white/10 text-white placeholder:text-slate-500 focus:border-[#34C782]'
                        : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-[#007AFF]'
                    }`}
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(idx)}
                      aria-label={`Remove option ${idx + 1}`}
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border cursor-pointer border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03]">
            <div>
              <p className="text-xs font-bold">Allow multiple choices</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Roommates can vote for more than one option
              </p>
            </div>
            <input
              type="checkbox"
              checked={allowMultiple}
              onChange={(e) => setAllowMultiple(e.target.checked)}
              className="w-4 h-4 accent-[#007AFF] rounded cursor-pointer"
            />
          </label>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className={`flex-1 h-11 rounded-2xl text-xs font-bold cursor-pointer transition-colors ${
                isDark
                  ? 'bg-white/[0.08] hover:bg-white/[0.12] text-slate-200'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="flex-1 h-11 rounded-2xl bg-gradient-to-b from-[#1692FF] to-[#0070F3] hover:brightness-105 disabled:opacity-45 text-white text-xs font-bold cursor-pointer shadow-[0_8px_20px_-6px_rgba(0,112,243,0.5)] transition-all"
            >
              {submitting ? 'Sending...' : 'Launch Poll'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalMarkup, document.body) : modalMarkup;
};
