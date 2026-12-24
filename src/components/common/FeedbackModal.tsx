import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Send,
  CheckCircle2,
  Bug,
  Palette,
  Lightbulb,
  Heart,
  Loader2,
  MessageSquareHeart,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import {
  feedbackService,
  FeedbackCategory,
} from '../../services/feedbackService';
import { triggerHaptic } from '../../lib/haptics';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab?: string;
  onSuccess?: (msg: string) => void;
  onError?: (msg: string) => void;
}

const RATINGS = [
  { value: 1, emoji: '😡', label: 'Poor' },
  { value: 2, emoji: '😕', label: 'Okay' },
  { value: 3, emoji: '🙂', label: 'Good' },
  { value: 4, emoji: '😍', label: 'Great' },
  { value: 5, emoji: '🔥', label: 'Loved it' },
];

const CATEGORIES: Array<{
  id: FeedbackCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'design', label: 'UI & Theme', icon: Palette },
  { id: 'feature', label: 'Idea', icon: Lightbulb },
  { id: 'bug', label: 'Bug Report', icon: Bug },
  { id: 'love', label: 'Appreciation', icon: Heart },
];

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  isOpen,
  onClose,
  activeTab,
  onSuccess,
  onError,
}) => {
  const { isDark, paletteTheme, oledBlack } = useTheme();
  const { currentUser } = useAuth();

  const [rating, setRating] = useState<number>(5);
  const [category, setCategory] = useState<FeedbackCategory>('design');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  if (!isOpen) return null;

  const handleClose = () => {
    setSubmitted(false);
    setMessage('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onError?.('Please sign in first to submit feedback.');
      return;
    }
    if (message.trim().length < 3) {
      onError?.('Please write a short message before sending.');
      return;
    }
    setSubmitting(true);
    try {
      await feedbackService.submitFeedback({
        uid: currentUser.uid,
        userName: currentUser.displayName || currentUser.email?.split('@')[0] || 'Roommate',
        userEmail: currentUser.email || undefined,
        category,
        rating,
        message: message.trim(),
        appVersion: 'v2.4',
        theme: `${paletteTheme}${oledBlack && isDark ? '+oled' : ''}`,
        activeTab,
      });
      triggerHaptic('success');
      setSubmitted(true);
      onSuccess?.('Thank you! Your feedback reached the developer.');
      window.setTimeout(() => {
        handleClose();
      }, 1500);
    } catch (err: any) {
      onError?.(err?.message || 'Could not send feedback. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Send Feedback"
      className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 rk-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        className={`w-full sm:max-w-md rk-modal-sheet border shadow-2xl overflow-hidden rk-sheet-enter ${
          isDark
            ? 'bg-[var(--rk-surface-panel)] border-white/12 text-white'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <span className={`w-10 h-1 rounded-full ${isDark ? 'bg-white/20' : 'bg-slate-300'}`} />
        </div>

        <div className="flex items-center justify-between gap-2 px-5 pt-3 pb-3 border-b border-slate-200/70 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-sm"
              style={{ background: 'var(--rk-gradient)' }}
            >
              <MessageSquareHeart className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold">Send Feedback</h3>
              <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Bug report, theme idea, ya rating bhejo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close feedback modal"
            className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-600'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="px-6 py-10 text-center space-y-2.5">
            <div className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center text-white shadow-lg" style={{ background: 'var(--rk-gradient)' }}>
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h4 className="text-base font-extrabold">Shukriya! Feedback Received</h4>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Aapke suggestions se RoomKhata aur behtar banega.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
            {/* Emoji Rating Row */}
            <div>
              <p className={`text-[11px] font-bold uppercase tracking-wider mb-2 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                How&apos;s your experience?
              </p>
              <div className="grid grid-cols-5 gap-1.5">
                {RATINGS.map((r) => {
                  const active = rating === r.value;
                  return (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setRating(r.value);
                      }}
                      className={`py-2 rounded-2xl border flex flex-col items-center gap-0.5 transition-all cursor-pointer active:scale-90 ${
                        active
                          ? 'scale-105 shadow-md border-transparent text-white'
                          : isDark
                          ? 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:bg-white/[0.08]'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                      style={active ? { background: 'var(--rk-gradient)' } : undefined}
                    >
                      <span className="text-lg leading-none">{r.emoji}</span>
                      <span className="text-[9.5px] font-bold">{r.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category Selector */}
            <div>
              <p className={`text-[11px] font-bold uppercase tracking-wider mb-2 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Category
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {CATEGORIES.map((c) => {
                  const Icon = c.icon;
                  const active = category === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setCategory(c.id);
                      }}
                      className={`py-2 px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        active
                          ? 'border-transparent text-white shadow-xs'
                          : isDark
                          ? 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:bg-white/[0.08]'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                      style={active ? { background: 'var(--rk-pill-active-bg)', color: 'var(--rk-pill-active-text)' } : undefined}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{c.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Message Input */}
            <div>
              <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Message
              </label>
              <textarea
                rows={4}
                maxLength={1000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what you loved, what looks off, or what feature you want next..."
                className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm resize-none focus:outline-none transition-colors ${
                  isDark
                    ? 'bg-black/30 border-white/12 text-white placeholder-slate-500 focus:border-[var(--rk-accent)]'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-[var(--rk-accent)]'
                }`}
              />
              <div className="flex justify-between text-[10px] mt-1 opacity-60">
                <span>Theme &amp; tab info attached automatically</span>
                <span>{message.length}/1000</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || message.trim().length < 3}
              className="w-full h-11 rounded-2xl text-xs font-extrabold text-white flex items-center justify-center gap-2 shadow-lg disabled:opacity-45 cursor-pointer transition-transform active:scale-[0.98]"
              style={{ background: 'var(--rk-gradient)' }}
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>{submitting ? 'Sending...' : 'Send Feedback'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
