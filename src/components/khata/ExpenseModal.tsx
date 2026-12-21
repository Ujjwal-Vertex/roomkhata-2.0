import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { triggerHaptic } from '../../lib/haptics';
import { expenseService } from '../../services/expenseService';
import { scanReceiptWithSky } from '../../services/askSkyService';
import { Expense, ExpenseCategory } from '../../types';
import { rupeesToPaise, formatINR, splitPaiseEqually } from '../../lib/currency';
import { parseVoiceExpense } from '../../lib/voiceParser';
import { compressImageFile } from '../../lib/imageCompressor';
import {
  X,
  Receipt,
  Check,
  Camera,
  Image as ImageIcon,
  Mic,
  MicOff,
  Sparkles,
  ScanLine,
  Loader2,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  editingExpense?: Expense | null;
  onSuccess: (msg: string) => void;
  onError: (err: string) => void;
}

const CATEGORIES: ExpenseCategory[] = [
  'Food',
  'Groceries',
  'Milk',
  'Gas',
  'Electricity',
  'Water',
  'Rent',
  'Internet',
  'Other',
];

export const ExpenseModal: React.FC<Props> = ({
  isOpen,
  onClose,
  editingExpense,
  onSuccess,
  onError,
}) => {
  const { roomId, members } = useRoom();
  const { currentUser } = useAuth();
  const { isDark } = useTheme();
  const { t, language } = useLanguage();

  const [title, setTitle] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Food');
  const [paidByUid, setPaidByUid] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [splitMode, setSplitMode] = useState<'all' | 'custom' | 'exact' | 'percent'>('all');
  const [selectedMemberUids, setSelectedMemberUids] = useState<string[]>([]);
  const [exactRupeesMap, setExactRupeesMap] = useState<Record<string, string>>({});
  const [percentMap, setPercentMap] = useState<Record<string, string>>({});
  const [isMultiPayer, setIsMultiPayer] = useState(false);
  const [multiPayerRupeesMap, setMultiPayerRupeesMap] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Voice recording state
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const aiScanInputRef = useRef<HTMLInputElement | null>(null);

  // Lock background scroll when modal is open to eliminate mobile page shifting
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      document.body.classList.add('modal-open');
    } else {
      document.body.style.overflow = '';
      document.body.classList.remove('modal-open');
      setVoiceNotice(null);
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
    }
    return () => {
      document.body.style.overflow = '';
      document.body.classList.remove('modal-open');
    };
  }, [isOpen]);

  useEffect(() => {
    if (editingExpense) {
      setTitle(editingExpense.title);
      setAmountRupees((editingExpense.amountPaise / 100).toString());
      setCategory(editingExpense.category);
      setPaidByUid(editingExpense.paidByUid);
      setDate(editingExpense.date);
      setNotes(editingExpense.notes || '');
      setReceiptUrl(editingExpense.receiptUrl || null);

      const hasMultiPayer = Array.isArray(editingExpense.payers) && editingExpense.payers.length > 1;
      setIsMultiPayer(hasMultiPayer);
      const payerMap: Record<string, string> = {};
      if (hasMultiPayer && editingExpense.payers) {
        editingExpense.payers.forEach((p) => {
          payerMap[p.uid] = (p.paidPaise / 100).toString();
        });
      }
      setMultiPayerRupeesMap(payerMap);

      const details = editingExpense.splitDetails || [];
      const firstShare = details[0]?.sharePaise;
      const allUnequal = details.some((d) => Math.abs(d.sharePaise - (firstShare || 0)) > 2);
      const isAll = editingExpense.splitBetween.length === members.length;

      if (allUnequal) {
        setSplitMode('exact');
        const exMap: Record<string, string> = {};
        details.forEach((d) => {
          exMap[d.uid] = (d.sharePaise / 100).toString();
        });
        setExactRupeesMap(exMap);
      } else {
        setSplitMode(isAll ? 'all' : 'custom');
        setExactRupeesMap({});
      }
      setPercentMap({});
      setSelectedMemberUids(editingExpense.splitBetween);
    } else {
      setTitle('');
      setAmountRupees('');
      setCategory('Food');
      setPaidByUid(currentUser?.uid || (members[0]?.uid ?? ''));
      setDate(new Date().toISOString().slice(0, 10));
      setSplitMode('all');
      setSelectedMemberUids(members.map((m) => m.uid));
      setExactRupeesMap({});
      setPercentMap({});
      setIsMultiPayer(false);
      setMultiPayerRupeesMap({});
      setNotes('');
      setReceiptUrl(null);
    }
  }, [editingExpense, members, currentUser?.uid, isOpen]);

  // Voice Recognition Handler (Feature 4: Bolkar Kharcha Likhein)
  const toggleVoiceRecording = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      onError(
        language === 'hi'
          ? 'Aapke browser me voice recognition support nahi hai.'
          : 'Voice recognition not supported in this browser. Please use Chrome/Safari.'
      );
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    try {
      triggerHaptic('medium');
      const recognition = new SpeechRecognition();
      recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceNotice(
          language === 'hi'
            ? '🎙️ Sun raha hoon... Boliye: "Raju ne 450 ka aaloo pyaz liya"'
            : '🎙️ Listening... Say: "450 vegetables paid by Raju"'
        );
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        triggerHaptic('success');
        const parsed = parseVoiceExpense(transcript, members);

        if (parsed.title) setTitle(parsed.title);
        if (parsed.amountRupees) setAmountRupees(parsed.amountRupees);
        if (parsed.category) setCategory(parsed.category);
        if (parsed.payerUid) setPaidByUid(parsed.payerUid);

        setVoiceNotice(
          language === 'hi'
            ? `✓ Pahchan liya: "${transcript}"`
            : `✓ Detected: "${transcript}"`
        );
        setIsListening(false);
      };

      recognition.onerror = (event: any) => {
        console.error('Speech error:', event);
        setIsListening(false);
        setVoiceNotice(null);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error(err);
      setIsListening(false);
    }
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      onError('Selected file is too large. Please select an image under 10MB.');
      return;
    }

    setCompressing(true);
    try {
      const compressedDataUrl = await compressImageFile(file, 1000, 1000, 0.7);
      setReceiptUrl(compressedDataUrl);
      triggerHaptic('success');
    } catch (err: any) {
      console.error('Image compression error:', err);
      onError('Failed to process image receipt. Please try another image.');
    } finally {
      setCompressing(false);
    }
  };

  const handleAiScanReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      onError('Selected image is too large. Please select an image under 15MB.');
      return;
    }

    triggerHaptic('medium');
    setScanningReceipt(true);
    setVoiceNotice(
      language === 'hi'
        ? 'बिल / UPI स्क्रीनशॉट स्कैन हो रहा है...'
        : 'Scanning bill or UPI screenshot with AI...'
    );

    try {
      const compressedDataUrl = await compressImageFile(file, 1280, 1280, 0.8);
      setReceiptUrl(compressedDataUrl);

      const { receipt } = await scanReceiptWithSky({
        imageDataUrl: compressedDataUrl,
        todayDate: date,
      });

      if (receipt.title) setTitle(receipt.title);
      if (receipt.amountRupees > 0) setAmountRupees(String(receipt.amountRupees));
      if (receipt.category) setCategory(receipt.category);
      if (receipt.date) setDate(receipt.date);
      const extraNote = [receipt.itemsSummary, receipt.upiRef ? `UTR: ${receipt.upiRef}` : '']
        .filter(Boolean)
        .join(' · ');
      if (extraNote) setNotes(extraNote);

      triggerHaptic('success');
      setVoiceNotice(
        receipt.amountRupees > 0
          ? `✓ Scanned: ${receipt.title} · ₹${receipt.amountRupees} (${receipt.category})`
          : `✓ Receipt attached — please verify total ₹ amount.`
      );
    } catch (err: any) {
      triggerHaptic('error');
      setVoiceNotice(null);
      onError(err?.message || 'Could not scan receipt automatically. You can enter details manually.');
    } finally {
      setScanningReceipt(false);
    }
  };

  // Handle participant list based on mode
  const activeParticipants = useMemo(() => {
    if (splitMode === 'all') {
      return members.map((m) => ({ uid: m.uid, name: m.name }));
    }
    if (splitMode === 'exact') {
      return members
        .filter((m) => rupeesToPaise(exactRupeesMap[m.uid] || '0') > 0)
        .map((m) => ({ uid: m.uid, name: m.name }));
    }
    if (splitMode === 'percent') {
      return members
        .filter((m) => Number(percentMap[m.uid] || '0') > 0)
        .map((m) => ({ uid: m.uid, name: m.name }));
    }
    return members
      .filter((m) => selectedMemberUids.includes(m.uid))
      .map((m) => ({ uid: m.uid, name: m.name }));
  }, [members, splitMode, selectedMemberUids, exactRupeesMap, percentMap]);

  // Live split calculation across Equal / Custom / Exact ₹ / Percentage %
  const calculatedSplits = useMemo(() => {
    const totalPaise = rupeesToPaise(amountRupees);
    if (totalPaise <= 0 || activeParticipants.length === 0) return [];

    if (splitMode === 'exact') {
      return activeParticipants.map((p) => ({
        uid: p.uid,
        name: p.name,
        sharePaise: rupeesToPaise(exactRupeesMap[p.uid] || '0'),
      }));
    }

    if (splitMode === 'percent') {
      const totalPct = activeParticipants.reduce(
        (s, p) => s + (Number(percentMap[p.uid] || '0') || 0),
        0
      );
      if (totalPct <= 0) return [];
      const rawShares = activeParticipants.map((p) => {
        const pct = Number(percentMap[p.uid] || '0') || 0;
        return {
          uid: p.uid,
          name: p.name,
          sharePaise: Math.floor((totalPaise * pct) / 100),
        };
      });
      const assignedSum = rawShares.reduce((s, r) => s + r.sharePaise, 0);
      if (Math.abs(totalPct - 100) < 0.01 && totalPaise - assignedSum > 0 && rawShares.length > 0) {
        rawShares[0].sharePaise += totalPaise - assignedSum;
      }
      return rawShares;
    }

    return splitPaiseEqually(totalPaise, activeParticipants);
  }, [amountRupees, activeParticipants, splitMode, exactRupeesMap, percentMap]);

  const multiPayersList = useMemo(() => {
    if (!isMultiPayer) return [];
    return members
      .map((m) => ({
        uid: m.uid,
        name: m.name,
        paidPaise: rupeesToPaise(multiPayerRupeesMap[m.uid] || '0'),
      }))
      .filter((p) => p.paidPaise > 0);
  }, [isMultiPayer, members, multiPayerRupeesMap]);

  const multiPayerSumPaise = useMemo(
    () => multiPayersList.reduce((s, p) => s + p.paidPaise, 0),
    [multiPayersList]
  );

  if (!isOpen) return null;

  const toggleMemberSelection = (uid: string) => {
    triggerHaptic('selection');
    if (selectedMemberUids.includes(uid)) {
      if (selectedMemberUids.length === 1) return; // Must have at least 1 participant
      setSelectedMemberUids(selectedMemberUids.filter((id) => id !== uid));
    } else {
      setSelectedMemberUids([...selectedMemberUids, uid]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId || !currentUser) return;

    const totalPaise = rupeesToPaise(amountRupees);
    if (totalPaise <= 0) {
      onError('Please enter a valid amount greater than ₹0');
      return;
    }

    if (activeParticipants.length === 0) {
      onError('Please select at least one person to split the expense with');
      return;
    }

    if (splitMode === 'exact') {
      const exactSum = calculatedSplits.reduce((s, x) => s + x.sharePaise, 0);
      if (Math.abs(exactSum - totalPaise) > 5) {
        onError(
          `Exact split sum (${formatINR(exactSum)}) must equal Total (${formatINR(totalPaise)}).`
        );
        return;
      }
    }

    if (splitMode === 'percent') {
      const pctSum = activeParticipants.reduce(
        (s, p) => s + (Number(percentMap[p.uid] || '0') || 0),
        0
      );
      if (Math.abs(pctSum - 100) > 0.2) {
        onError(`Percentages sum to ${pctSum.toFixed(1)}% — must equal 100%.`);
        return;
      }
    }

    let primaryPayer = members.find((m) => m.uid === paidByUid);
    let payersPayload: Array<{ uid: string; name: string; paidPaise: number }> | undefined;

    if (isMultiPayer) {
      if (multiPayersList.length === 0) {
        onError('Enter how much each payer paid.');
        return;
      }
      if (Math.abs(multiPayerSumPaise - totalPaise) > 5) {
        onError(
          `Multi-payer amounts (${formatINR(multiPayerSumPaise)}) must equal Total (${formatINR(totalPaise)}).`
        );
        return;
      }
      const sortedPayers = [...multiPayersList].sort((a, b) => b.paidPaise - a.paidPaise);
      const topMember = members.find((m) => m.uid === sortedPayers[0].uid) || members[0];
      primaryPayer = topMember;
      payersPayload = multiPayersList;
    }

    if (!primaryPayer) {
      onError('Please select who paid this expense');
      return;
    }

    triggerHaptic('medium');
    setSubmitting(true);

    try {
      const splitDetails = calculatedSplits;

      const expensePayload = {
        title: title.trim(),
        amountPaise: totalPaise,
        category,
        paidByUid: primaryPayer.uid,
        paidByName:
          payersPayload && payersPayload.length > 1
            ? `${primaryPayer.name} (+${payersPayload.length - 1})`
            : primaryPayer.name,
        ...(payersPayload ? { payers: payersPayload } : {}),
        date,
        splitBetween: activeParticipants.map((p) => p.uid),
        splitDetails,
        notes: notes.trim() || '',
        receiptUrl: receiptUrl || '',
      };

      if (editingExpense) {
        await expenseService.updateExpense(
          roomId,
          editingExpense.id,
          expensePayload,
          currentUser.uid
        );
        onSuccess(language === 'hi' ? 'खर्चा अपडेट हो गया!' : 'Expense updated successfully');
      } else {
        await expenseService.addExpense(roomId, expensePayload, currentUser.uid);
        onSuccess(language === 'hi' ? 'खर्चा खाते में जुड़ गया!' : 'Expense added successfully');
      }

      triggerHaptic('success');
      onClose();
    } catch (err: any) {
      console.error('Save expense error:', err);
      triggerHaptic('error');
      onError(err.message || 'Failed to save expense');
    } finally {
      setSubmitting(false);
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 h-[100dvh] w-full z-[200] flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-md overflow-hidden overscroll-contain animate-fade-in"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-lg max-h-[90dvh] sm:max-h-[88dvh] flex flex-col rounded-[28px] border shadow-2xl relative overflow-hidden animate-scale-up ${
          isDark
            ? 'bg-slate-900/95 border-white/15 text-white shadow-[0_25px_60px_rgba(0,0,0,0.9)]'
            : 'bg-white/95 border-blue-200 text-slate-900 shadow-[0_25px_60px_rgba(37,99,235,0.2)]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Modal Header (Never overlaps with content) */}
        <div
          className={`shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b ${
            isDark ? 'border-white/10 bg-slate-950/60' : 'border-blue-100 bg-blue-50/50'
          }`}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div
              className={`p-2 sm:p-2.5 rounded-2xl shrink-0 ${
                isDark
                  ? 'bg-gradient-to-tr from-indigo-600 to-emerald-500 text-white shadow-indigo-600/30'
                  : 'bg-blue-100 text-blue-700'
              }`}
            >
              <Receipt className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base md:text-lg font-black tracking-tight truncate">
                {editingExpense
                  ? language === 'hi' ? 'खर्चा संशोधित करें' : 'Edit Expense'
                  : language === 'hi' ? '+ नया खर्चा जोड़ें' : '+ Add Room Expense'}
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                {language === 'hi' ? 'बोलकर या लिखकर दर्ज करें' : 'Voice or manual input'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Voice Input Mic Button */}
            <button
              type="button"
              onClick={toggleVoiceRecording}
              className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                isListening
                  ? 'bg-rose-500 text-white border-rose-400 animate-pulse'
                  : isDark
                  ? 'bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border-indigo-500/30'
                  : 'bg-blue-100 hover:bg-blue-200 text-blue-800 border-blue-200'
              }`}
              title="Speak to record expense automatically"
            >
              {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span className="hidden xs:inline">{isListening ? 'Listening...' : 'Voice (बोलें)'}</span>
            </button>

            <button
              onClick={onClose}
              disabled={submitting}
              className={`p-1.5 sm:p-2 rounded-xl transition-colors cursor-pointer ${
                isDark
                  ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Live Voice Feedback Pill */}
        {voiceNotice && (
          <div
            className={`px-5 py-2 text-xs font-semibold flex items-center gap-2 shrink-0 border-b ${
              isListening
                ? 'bg-rose-500/10 text-rose-300 border-rose-500/20'
                : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{voiceNotice}</span>
          </div>
        )}

        {/* Scrollable Form Body (Fixed: No Overlap, Smooth Touch Scrolling) */}
        <form id="expenseForm" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {/* AI Bill & UPI Screenshot Auto-Scanner */}
          {!editingExpense && (
            <div
              className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                isDark
                  ? 'bg-gradient-to-r from-[#0A84FF]/15 via-slate-900/60 to-emerald-500/15 border-[#0A84FF]/30'
                  : 'bg-gradient-to-r from-sky-50 via-white to-emerald-50 border-sky-200'
              }`}
            >
              <input
                ref={aiScanInputRef}
                type="file"
                accept="image/*"
                onChange={handleAiScanReceipt}
                className="hidden"
              />
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#0A84FF]/15 text-[#0A84FF] flex items-center justify-center shrink-0">
                  {scanningReceipt ? (
                    <Loader2 className="w-4.5 h-4.5 animate-spin" />
                  ) : (
                    <ScanLine className="w-4.5 h-4.5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className={`text-xs font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {language === 'hi' ? 'AI बिल / UPI स्कैनर' : 'AI Bill & UPI Auto-Fill'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {language === 'hi'
                      ? 'रसीद या GPay/PhonePe स्क्रीनशॉट से ऑटो-भरें'
                      : 'Snap a receipt or GPay/PhonePe screenshot'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={scanningReceipt}
                onClick={() => aiScanInputRef.current?.click()}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0A84FF] hover:bg-[#0070F3] disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{scanningReceipt ? 'Scanning...' : 'Scan Bill'}</span>
              </button>
            </div>
          )}

          {/* Title & Amount (2 columns on tablet/desktop, stacked on mobile) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">
                {language === 'hi' ? 'खर्चे का नाम (Title) *' : 'Expense Title *'}
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Gas Cylinder, Milk, Aaloo"
                className={`w-full px-3.5 py-2.5 rounded-2xl text-sm border focus:outline-none transition-colors ${
                  isDark
                    ? 'bg-slate-950/80 border-white/10 text-white placeholder-slate-500 focus:border-indigo-500'
                    : 'bg-blue-50/50 border-blue-200 text-slate-900 placeholder-slate-400 focus:border-blue-500'
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                {language === 'hi' ? 'राशि (Amount ₹) *' : 'Amount (₹) *'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                placeholder="0.00"
                className={`w-full px-3.5 py-2.5 rounded-2xl font-mono text-sm font-bold border focus:outline-none transition-colors ${
                  isDark
                    ? 'bg-slate-950/80 border-white/10 text-emerald-400 placeholder-slate-500 focus:border-emerald-500'
                    : 'bg-blue-50/50 border-blue-200 text-emerald-600 placeholder-slate-400 focus:border-emerald-500'
                }`}
              />
            </div>
          </div>

          {/* Category Chips Selection */}
          <div>
            <label className="block text-xs font-bold mb-1.5">
              {language === 'hi' ? 'श्रेणी (Category)' : 'Category'}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    setCategory(cat);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    category === cat
                      ? isDark
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-blue-600 text-white shadow-sm'
                      : isDark
                      ? 'bg-slate-800/80 text-slate-400 hover:text-white border border-white/5'
                      : 'bg-blue-50 text-slate-600 hover:text-blue-900 border border-blue-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Paid By (Single or Multi-Payer) & Date */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold">
                    {language === 'hi' ? 'किसने भुगतान किया (Paid By)' : 'Paid By'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setIsMultiPayer((p) => !p);
                    }}
                    className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold border cursor-pointer transition-colors ${
                      isMultiPayer
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-400'
                        : isDark
                        ? 'bg-white/5 border-white/15 text-slate-300'
                        : 'bg-blue-50 border-blue-200 text-blue-700'
                    }`}
                  >
                    {isMultiPayer ? '✓ Multi-Payer On' : '+ Multi-Payer'}
                  </button>
                </div>

                {!isMultiPayer ? (
                  <select
                    value={paidByUid}
                    onChange={(e) => {
                      triggerHaptic('light');
                      setPaidByUid(e.target.value);
                    }}
                    required
                    className={`w-full px-3.5 py-2.5 rounded-2xl text-sm border focus:outline-none font-medium cursor-pointer ${
                      isDark
                        ? 'bg-slate-950/80 border-white/10 text-white focus:border-indigo-500'
                        : 'bg-blue-50/50 border-blue-200 text-slate-900 focus:border-blue-500'
                    }`}
                  >
                    {members.map((m) => (
                      <option key={m.uid} value={m.uid}>
                        {m.name} {m.uid === currentUser?.uid ? '(You)' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div
                    className={`px-3 py-2.5 rounded-2xl border text-xs font-semibold ${
                      Math.abs(multiPayerSumPaise - rupeesToPaise(amountRupees)) <= 5
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                        : 'border-amber-400/40 bg-amber-500/10 text-amber-300'
                    }`}
                  >
                    Entered: {formatINR(multiPayerSumPaise)} / {formatINR(rupeesToPaise(amountRupees))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  {language === 'hi' ? 'तारीख (Date)' : 'Date'}
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-sm border focus:outline-none ${
                    isDark
                      ? 'bg-slate-950/80 border-white/10 text-white focus:border-indigo-500'
                      : 'bg-blue-50/50 border-blue-200 text-slate-900 focus:border-blue-500'
                  }`}
                />
              </div>
            </div>

            {isMultiPayer && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {members.map((m) => (
                  <div
                    key={m.uid}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                      isDark ? 'bg-slate-950/60 border-white/10' : 'bg-blue-50/50 border-blue-200'
                    }`}
                  >
                    <span className="text-xs font-semibold truncate">{m.name}</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={multiPayerRupeesMap[m.uid] || ''}
                      onChange={(e) =>
                        setMultiPayerRupeesMap((prev) => ({
                          ...prev,
                          [m.uid]: e.target.value,
                        }))
                      }
                      placeholder="₹0"
                      className={`w-24 px-2.5 py-1 rounded-lg text-xs font-mono font-bold text-right border focus:outline-none ${
                        isDark
                          ? 'bg-black/40 border-white/15 text-emerald-400'
                          : 'bg-white border-blue-200 text-emerald-700'
                      }`}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Split Mode Options: All / Select / Exact ₹ / % */}
          <div>
            <label className="block text-xs font-bold mb-1.5">
              {language === 'hi' ? 'हिस्सेदारी विकल्प (Split Mode)' : 'Split Option'}
            </label>
            <div
              className={`grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-2xl border ${
                isDark ? 'bg-slate-950/80 border-white/10' : 'bg-blue-50/80 border-blue-200'
              }`}
            >
              {(
                [
                  { id: 'all', label: `ALL (${members.length})` },
                  { id: 'custom', label: 'MEMBERS' },
                  { id: 'exact', label: 'EXACT ₹' },
                  { id: 'percent', label: 'PERCENT %' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setSplitMode(opt.id);
                    if (opt.id === 'all') {
                      setSelectedMemberUids(members.map((m) => m.uid));
                    }
                  }}
                  className={`py-2 px-2 text-[11px] font-bold rounded-xl transition-all cursor-pointer truncate ${
                    splitMode === opt.id
                      ? isDark
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {splitMode === 'custom' && (
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {members.map((m) => {
                  const isChecked = selectedMemberUids.includes(m.uid);
                  return (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() => toggleMemberSelection(m.uid)}
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-xs font-bold border text-left transition-all cursor-pointer ${
                        isChecked
                          ? isDark
                            ? 'bg-indigo-950/60 border-indigo-500/40 text-indigo-200'
                            : 'bg-blue-100 border-blue-400 text-blue-900'
                          : isDark
                          ? 'bg-slate-950/50 border-white/5 text-slate-400'
                          : 'bg-slate-50 border-slate-200 text-slate-500'
                      }`}
                    >
                      <div
                        className={`w-4 h-4 rounded-md flex items-center justify-center border shrink-0 text-white ${
                          isChecked
                            ? 'bg-blue-600 border-blue-600'
                            : 'border-slate-500 bg-transparent'
                        }`}
                      >
                        {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <span className="truncate">{m.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {splitMode === 'exact' && (
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {members.map((m) => (
                  <div
                    key={m.uid}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                      isDark ? 'bg-slate-950/60 border-white/10' : 'bg-blue-50/40 border-blue-200'
                    }`}
                  >
                    <span className="text-xs font-semibold truncate">{m.name}</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={exactRupeesMap[m.uid] || ''}
                      onChange={(e) =>
                        setExactRupeesMap((prev) => ({
                          ...prev,
                          [m.uid]: e.target.value,
                        }))
                      }
                      placeholder="₹0"
                      className={`w-24 px-2.5 py-1 rounded-lg text-xs font-mono font-bold text-right border focus:outline-none ${
                        isDark
                          ? 'bg-black/40 border-white/15 text-emerald-400'
                          : 'bg-white border-blue-200 text-emerald-700'
                      }`}
                    />
                  </div>
                ))}
              </div>
            )}

            {splitMode === 'percent' && (
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {members.map((m) => (
                  <div
                    key={m.uid}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                      isDark ? 'bg-slate-950/60 border-white/10' : 'bg-blue-50/40 border-blue-200'
                    }`}
                  >
                    <span className="text-xs font-semibold truncate">{m.name}</span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={percentMap[m.uid] || ''}
                      onChange={(e) =>
                        setPercentMap((prev) => ({
                          ...prev,
                          [m.uid]: e.target.value,
                        }))
                      }
                      placeholder="%"
                      className={`w-20 px-2.5 py-1 rounded-lg text-xs font-mono font-bold text-right border focus:outline-none ${
                        isDark
                          ? 'bg-black/40 border-white/15 text-sky-400'
                          : 'bg-white border-blue-200 text-blue-700'
                      }`}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Real-time Exact Split Preview (Non-overlapping layout) */}
          {calculatedSplits.length > 0 && (
            <div
              className={`p-3.5 rounded-2xl border ${
                isDark ? 'bg-slate-950/60 border-white/5' : 'bg-blue-50/60 border-blue-200'
              }`}
            >
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                {language === 'hi' ? 'प्रति व्यक्ति सटीक हिस्सा:' : 'Exact Share Breakdown:'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {calculatedSplits.map((item) => (
                  <div
                    key={item.uid}
                    className={`flex items-center justify-between text-xs px-3 py-2 rounded-xl border ${
                      isDark
                        ? 'bg-slate-900/80 border-white/5'
                        : 'bg-white border-blue-100 shadow-sm'
                    }`}
                  >
                    <span className="truncate text-slate-400 mr-2 min-w-0">{item.name}</span>
                    <span className="font-mono font-bold text-emerald-400 shrink-0">
                      {formatINR(item.sharePaise)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bill Photo & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">
                {language === 'hi' ? 'बिल की रसीद / फोटो (Receipt)' : 'Bill Receipt'}
              </label>
              <div className="flex items-center gap-2">
                <label
                  className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 border border-dashed rounded-2xl text-xs font-semibold cursor-pointer transition-colors ${
                    isDark
                      ? 'border-white/20 hover:border-indigo-400 text-slate-300'
                      : 'border-blue-300 hover:border-blue-500 text-blue-700 bg-blue-50/30'
                  }`}
                >
                  <Camera className="w-4 h-4" />
                  <span>{receiptUrl ? 'Change Receipt' : 'Upload Receipt'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleReceiptUpload}
                    className="hidden"
                  />
                </label>
                {receiptUrl && (
                  <button
                    type="button"
                    onClick={() => setReceiptUrl(null)}
                    className="p-2 text-rose-400 hover:bg-rose-500/10 rounded-xl"
                    title="Remove Receipt"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                {language === 'hi' ? 'विवरण / नोट्स (Optional)' : 'Notes / Remarks'}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Online order from Blinkit"
                className={`w-full px-3.5 py-2.5 rounded-2xl text-sm border focus:outline-none ${
                  isDark
                    ? 'bg-slate-950/80 border-white/10 text-white placeholder-slate-500 focus:border-indigo-500'
                    : 'bg-blue-50/50 border-blue-200 text-slate-900 placeholder-slate-400 focus:border-blue-500'
                }`}
              />
            </div>
          </div>
        </form>

        {/* Pinned Modal Footer (Never Overlaps Form Inputs) */}
        <div
          className={`shrink-0 px-4 sm:px-6 py-3.5 sm:py-4 border-t flex items-center justify-end gap-3 backdrop-blur-2xl sticky bottom-0 z-20 pb-[max(0.875rem,env(safe-area-inset-bottom))] ${
            isDark ? 'border-white/10 bg-slate-950/95' : 'border-blue-100 bg-white/95'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className={`px-4 py-2.5 sm:py-3 rounded-2xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              isDark
                ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {t('common.cancel')}
          </button>

          <button
            type="submit"
            form="expenseForm"
            disabled={submitting || compressing || !title.trim() || !amountRupees}
            className="bg-emerald-600 hover:bg-emerald-500 px-6 py-2.5 sm:py-3 rounded-2xl text-white text-xs sm:text-sm font-black shadow-sm transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {submitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>{t('common.loading')}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 animate-pulse" />
                <span>
                  {editingExpense
                    ? t('common.save')
                    : language === 'hi'
                    ? 'खर्चा खाते में जोड़ें'
                    : t('common.addExpense')}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};
