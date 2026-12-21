import React, { useState, useEffect } from 'react';
import { buildUPIPaymentUrl, buildVendorUPIUrl, generateUPIQRCode } from '../../lib/upi';
import { formatINR } from '../../lib/currency';
import { copyToClipboard } from '../../lib/clipboard';
import { triggerHaptic } from '../../lib/haptics';
import { useTheme } from '../../context/ThemeContext';
import {
  QrCode,
  X,
  Copy,
  Check,
  ExternalLink,
  Smartphone,
  MessageCircle,
  Loader2,
  CheckCircle2,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  payeeName: string;
  payeeUpiId?: string;
  amountPaise: number;
  onRecordSettlement?: () => void;
  onMarkPaidAndNotify?: () => Promise<void> | void;
}

export const UPIQRCodeModal: React.FC<Props> = ({
  isOpen,
  onClose,
  payeeName,
  payeeUpiId,
  amountPaise,
  onRecordSettlement,
  onMarkPaidAndNotify,
}) => {
  const { isDark } = useTheme();
  const [customUpi, setCustomUpi] = useState(payeeUpiId || '');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isRecordingAndNotifying, setIsRecordingAndNotifying] = useState(false);

  const amountRupees = amountPaise / 100;
  const activeUpi = (payeeUpiId || customUpi).trim();

  useEffect(() => {
    if (payeeUpiId) {
      setCustomUpi(payeeUpiId);
    }
  }, [payeeUpiId, isOpen]);

  useEffect(() => {
    if (!isOpen || !activeUpi || amountRupees <= 0) {
      setQrDataUrl(null);
      return;
    }

    let isMounted = true;
    setLoading(true);

    const upiUrl = buildUPIPaymentUrl({
      upiId: activeUpi,
      payeeName,
      amountRupees,
      note: `RoomKhata pay to ${payeeName}`,
    });

    generateUPIQRCode(upiUrl)
      .then((url) => {
        if (isMounted) {
          setQrDataUrl(url);
          setLoading(false);
        }
      })
      .catch(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, activeUpi, payeeName, amountRupees]);

  if (!isOpen) return null;

  const upiDetails = activeUpi
    ? {
        upiId: activeUpi,
        payeeName,
        amountRupees,
        note: `RoomKhata pay to ${payeeName}`,
      }
    : null;

  const upiDeepLink = upiDetails ? buildUPIPaymentUrl(upiDetails) : '';
  const gpayLink = upiDetails ? buildVendorUPIUrl('gpay', upiDetails) : '';
  const phonepeLink = upiDetails ? buildVendorUPIUrl('phonepe', upiDetails) : '';
  const paytmLink = upiDetails ? buildVendorUPIUrl('paytm', upiDetails) : '';

  const handleCopyUpi = async () => {
    if (!activeUpi) return;
    triggerHaptic('light');
    const ok = await copyToClipboard(activeUpi);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleMarkPaidNotify = async () => {
    if (!onMarkPaidAndNotify || isRecordingAndNotifying) return;
    triggerHaptic('medium');
    setIsRecordingAndNotifying(true);
    try {
      await onMarkPaidAndNotify();
      onClose();
    } finally {
      setIsRecordingAndNotifying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`border rounded-3xl w-full max-w-sm p-5 sm:p-6 shadow-2xl relative my-auto animate-scale-up text-center ${
          isDark
            ? 'bg-[#091812] border-[#3CD088]/25 text-white'
            : 'bg-white border-[#143D2E]/15 text-[#0F241B]'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between pb-3 border-b ${
            isDark ? 'border-white/10' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2 text-left">
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-500">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className={`font-bold text-sm sm:text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Smart UPI Pay &amp; Settle
              </h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Pre-filled GPay · PhonePe · Paytm
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close UPI modal"
            className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
              isDark ? 'text-slate-400 hover:text-white hover:bg-white/10' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Amount to Pay */}
        <div
          className={`my-3.5 p-3 rounded-2xl border ${
            isDark ? 'bg-white/[0.04] border-white/10' : 'bg-[#F1FAF5] border-emerald-200/70'
          }`}
        >
          <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            Paying to <strong className={isDark ? 'text-white' : 'text-slate-900'}>{payeeName}</strong>
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
            {formatINR(amountPaise)}
          </p>
        </div>

        {/* UPI ID input if not saved */}
        {!payeeUpiId ? (
          <div className="mb-3.5 text-left">
            <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              Enter {payeeName}&apos;s UPI ID:
            </label>
            <input
              type="text"
              value={customUpi}
              onChange={(e) => setCustomUpi(e.target.value)}
              placeholder="e.g. 9876543210@paytm / name@okaxis"
              className={`w-full px-3 py-2 border rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                isDark
                  ? 'bg-white/[0.05] border-white/15 text-white placeholder:text-slate-500'
                  : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
              }`}
            />
            <p className="text-[10.5px] text-slate-500 mt-1">
              Tip: Ask {payeeName} to save their UPI ID in Members.
            </p>
          </div>
        ) : (
          <div
            className={`mb-3 flex items-center justify-between p-2.5 rounded-xl border text-xs ${
              isDark ? 'bg-white/[0.04] border-white/10' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="text-left font-mono truncate mr-2">
              <span className="text-slate-400 block text-[10px]">UPI ID</span>
              <span className={`font-semibold ${isDark ? 'text-slate-200' : 'text-slate-900'}`}>{activeUpi}</span>
            </div>
            <button
              type="button"
              onClick={handleCopyUpi}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                isDark
                  ? 'bg-white/10 hover:bg-white/15 text-slate-200'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        )}

        {/* QR Code Container */}
        <div className="bg-white p-3 rounded-2xl inline-block shadow-inner border border-slate-200 mb-3.5">
          {loading ? (
            <div className="w-44 h-44 sm:w-48 sm:h-48 flex flex-col items-center justify-center text-slate-500">
              <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mb-2" />
              <span className="text-xs">Generating QR...</span>
            </div>
          ) : qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="UPI QR Code"
              className="w-44 h-44 sm:w-48 sm:h-48 object-contain rounded-lg"
            />
          ) : (
            <div className="w-44 h-44 sm:w-48 sm:h-48 flex items-center justify-center text-slate-500 text-xs p-4 text-center">
              Enter a valid UPI ID above to generate the instant QR &amp; payment links.
            </div>
          )}
        </div>

        {/* One-Tap Pre-Filled Vendor Payment Buttons + Universal UPI */}
        {activeUpi && (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-1.5">
              <a
                href={gpayLink}
                className={`py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition-all active:scale-95 ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-white'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-900'
                }`}
              >
                <span>GPay</span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </a>
              <a
                href={phonepeLink}
                className={`py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition-all active:scale-95 ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-white'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-900'
                }`}
              >
                <span>PhonePe</span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </a>
              <a
                href={paytmLink}
                className={`py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition-all active:scale-95 ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-white'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-900'
                }`}
              >
                <span>Paytm</span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </a>
            </div>

            <a
              href={upiDeepLink}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm shadow-md transition-all active:scale-[0.98]"
            >
              <Smartphone className="w-4 h-4" />
              <span>Pay {formatINR(amountPaise)} via Any UPI App</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-75" />
            </a>
          </div>
        )}

        {/* Instant "Mark Paid + Notify in Chat" Action */}
        <div className="space-y-2 mt-2.5">
          {onMarkPaidAndNotify && (
            <button
              type="button"
              onClick={handleMarkPaidNotify}
              disabled={isRecordingAndNotifying}
              className="w-full py-2.5 px-3 rounded-xl bg-[#143D2E] hover:bg-[#1B523E] dark:bg-[#278A5B] dark:hover:bg-[#2FA16B] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-60 active:scale-[0.98]"
            >
              {isRecordingAndNotifying ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <MessageCircle className="w-3.5 h-3.5" />
                </>
              )}
              <span>
                {isRecordingAndNotifying ? 'Recording & Notifying...' : 'Mark Paid + Notify in Chat'}
              </span>
            </button>
          )}

          {onRecordSettlement && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRecordSettlement();
              }}
              className={`w-full py-2 px-3 rounded-xl font-semibold text-xs transition-colors border cursor-pointer ${
                isDark
                  ? 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 border-white/10'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              Open Full Settlement Form
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
