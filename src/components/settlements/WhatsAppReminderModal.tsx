import React, { useState } from 'react';
import { formatINR } from '../../lib/currency';
import { copyToClipboard } from '../../lib/clipboard';
import {
  generateWhatsAppReminderMessage,
  sendWhatsAppReminder,
  ReminderTone,
} from '../../utils/whatsappReminder';
import {
  MessageCircle,
  X,
  Copy,
  Check,
  Send,
  Sparkles,
  Smile,
  ShieldAlert,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  debtorName: string;
  creditorName: string;
  amountPaise: number;
  creditorUpiId?: string;
  roomName: string;
}

export const WhatsAppReminderModal: React.FC<Props> = ({
  isOpen,
  onClose,
  debtorName,
  creditorName,
  amountPaise,
  creditorUpiId,
  roomName,
}) => {
  const [tone, setTone] = useState<ReminderTone>('friendly');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const currentMessage = generateWhatsAppReminderMessage({
    debtorName,
    creditorName,
    amountPaise,
    creditorUpiId,
    roomName,
    tone,
  });

  const handleCopy = async () => {
    const ok = await copyToClipboard(currentMessage);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSendWhatsApp = () => {
    sendWhatsAppReminder({
      debtorName,
      creditorName,
      amountPaise,
      creditorUpiId,
      roomName,
      tone,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-5 sm:p-6 shadow-2xl relative my-auto animate-scale-up">
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center border border-emerald-500/20 shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-white text-base">WhatsApp Reminder</h3>
              <p className="text-xs text-slate-400">
                Send friendly payment reminder to <strong className="text-white">{debtorName}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Due Info Card */}
        <div className="mt-4 p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-500/20 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-emerald-400/80 font-bold uppercase tracking-wider block">
              Pending Settlement
            </span>
            <span className="text-xl font-mono font-black text-emerald-400">
              {formatINR(amountPaise)}
            </span>
          </div>
          {creditorUpiId && (
            <div className="text-right">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Your UPI</span>
              <span className="text-xs font-mono font-bold text-white bg-slate-950 px-2 py-0.5 rounded-md border border-slate-800">
                {creditorUpiId}
              </span>
            </div>
          )}
        </div>

        {/* Tone Selector */}
        <div className="mt-4">
          <label className="text-xs font-bold text-slate-300 block mb-1.5">
            Reminder Tone (बात करने का अंदाज):
          </label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setTone('friendly')}
              className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                tone === 'friendly'
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/30'
                  : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
            >
              😊 Friendly
            </button>
            <button
              type="button"
              onClick={() => setTone('humorous')}
              className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                tone === 'humorous'
                  ? 'bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-600/30'
                  : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
            >
              😂 Masti / Salary
            </button>
            <button
              type="button"
              onClick={() => setTone('polite')}
              className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                tone === 'polite'
                  ? 'bg-amber-600 text-white border-amber-500 shadow-md shadow-amber-600/30'
                  : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
            >
              🙏 Polite
            </button>
          </div>
        </div>

        {/* Message Preview */}
        <div className="mt-4">
          <label className="text-xs font-bold text-slate-300 block mb-1.5 flex items-center justify-between">
            <span>Message Preview:</span>
            <button
              type="button"
              onClick={handleCopy}
              className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-semibold cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Text'}</span>
            </button>
          </label>
          <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 text-xs text-slate-200 font-sans whitespace-pre-wrap leading-relaxed">
            {currentMessage}
          </div>
        </div>

        {/* Actions */}
        <div className="mt-5 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSendWhatsApp}
            className="flex-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 transition-all cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 fill-white" />
            <span>Open in WhatsApp</span>
          </button>
        </div>
      </div>
    </div>
  );
};
