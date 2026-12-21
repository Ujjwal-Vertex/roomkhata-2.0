import React, { useState, useEffect } from 'react';
import {
  X,
  ScanFace,
  Fingerprint,
  ShieldCheck,
  KeyRound,
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import {
  BiometricCapability,
  BiometricLockSettings,
  authenticateWithBiometrics,
  checkBiometricCapability,
  getBiometricSettings,
  hashPin,
  saveBiometricSettings,
  shouldLockOnStartup,
} from '../../lib/biometricAuth';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  userName: string;
  userEmail?: string;
  onLockNow: () => void;
  onSettingsUpdated: (next: BiometricLockSettings) => void;
}

export const BiometricSettingsModal: React.FC<Props> = ({
  isOpen,
  onClose,
  userName,
  userEmail,
  onLockNow,
  onSettingsUpdated,
}) => {
  const { isDark } = useTheme();
  const [capability, setCapability] = useState<BiometricCapability | null>(null);
  const [settings, setSettings] = useState<BiometricLockSettings>(() => getBiometricSettings());
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [isSettingPin, setIsSettingPin] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    setIsSettingPin(false);
    setNewPin('');
    setConfirmPin('');
    setSettings(getBiometricSettings());
    checkBiometricCapability().then(setCapability);
  }, [isOpen]);

  if (!isOpen) return null;

  const isStartupLockActive = capability ? shouldLockOnStartup(capability, settings) : false;

  const updateSettings = (patch: Partial<BiometricLockSettings>) => {
    const next = saveBiometricSettings(patch);
    setSettings(next);
    onSettingsUpdated(next);
    return next;
  };

  const handleToggleStartupLock = async () => {
    if (!capability || busy) return;
    triggerHaptic('selection');
    setFeedback(null);

    if (isStartupLockActive) {
      // Turning OFF
      updateSettings({ mode: 'disabled' });
      setFeedback({
        type: 'success',
        text: 'Startup biometric lock disabled on this device.',
      });
      return;
    }

    // Turning ON: Verify biometric first if hardware is available, or prompt PIN setup if neither hardware nor PIN exists
    if (capability.hardwareAvailable) {
      setBusy(true);
      const res = await authenticateWithBiometrics({
        userLabel: userEmail || userName,
        reason: `Verify ${capability.label} to enable startup lock`,
      });
      setBusy(false);

      if (res.success) {
        updateSettings({ mode: 'enabled' });
        triggerHaptic('success');
        setFeedback({
          type: 'success',
          text: `${capability.label} startup lock enabled.`,
        });
      } else if (settings.pinHash) {
        // Fallback: allow enabling if a backup PIN is already set even when browser blocks WebAuthn in preview
        updateSettings({ mode: 'enabled' });
        setFeedback({
          type: 'success',
          text: 'Startup lock enabled using your 4-digit backup PIN.',
        });
      } else {
        setFeedback({
          type: 'error',
          text:
            res.errorMessage ||
            'Could not verify biometrics right now. Set a 4-digit backup PIN below to enable App Lock.',
        });
      }
      return;
    }

    if (settings.pinHash) {
      updateSettings({ mode: 'enabled' });
      setFeedback({
        type: 'success',
        text: 'Startup PIN lock enabled on this browser.',
      });
    } else {
      setIsSettingPin(true);
      setFeedback({
        type: 'error',
        text: 'Create a 4-digit PIN below first to activate App Lock on this browser.',
      });
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(newPin)) {
      setFeedback({ type: 'error', text: 'PIN must be exactly 4 digits (0–9).' });
      return;
    }
    if (newPin !== confirmPin) {
      setFeedback({ type: 'error', text: 'PINs do not match.' });
      return;
    }

    const digest = await hashPin(newPin);
    const shouldAutoEnable = !capability?.hardwareAvailable;
    updateSettings({
      pinHash: digest,
      ...(shouldAutoEnable ? { mode: 'enabled' } : {}),
    });
    triggerHaptic('success');
    setIsSettingPin(false);
    setNewPin('');
    setConfirmPin('');
    setFeedback({
      type: 'success',
      text: shouldAutoEnable
        ? 'Backup PIN saved and Startup App Lock enabled.'
        : '4-digit backup PIN saved.',
    });
  };

  const handleRemovePin = () => {
    triggerHaptic('medium');
    const nextMode =
      !capability?.hardwareAvailable && settings.mode === 'enabled' ? 'disabled' : settings.mode;
    updateSettings({ pinHash: null, mode: nextMode });
    setFeedback({ type: 'success', text: 'Backup PIN removed.' });
  };

  const handleTestPrompt = async () => {
    if (!capability?.hardwareAvailable || busy) return;
    setBusy(true);
    setFeedback(null);
    const res = await authenticateWithBiometrics({
      userLabel: userEmail || userName,
      reason: `Verify ${capability.label} for Room Khata`,
    });
    setBusy(false);

    if (res.success) {
      triggerHaptic('success');
      setFeedback({ type: 'success', text: `${capability.label} verified successfully.` });
    } else {
      triggerHaptic('error');
      setFeedback({
        type: 'error',
        text: res.errorMessage || 'Verification cancelled or failed.',
      });
    }
  };

  const Icon =
    capability?.methodKind === 'face'
      ? ScanFace
      : capability?.methodKind === 'none'
      ? Lock
      : Fingerprint;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/55 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Face ID and Fingerprint App Lock Settings"
        className={`ios-glass-panel w-full max-w-md rounded-3xl p-5 sm:p-6 space-y-5 animate-scale-up ${
          isDark ? 'text-slate-100' : 'text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold leading-tight">Biometric & App Lock</h2>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Protect Room Khata on every startup
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-400' : 'hover:bg-slate-900/5 text-slate-600'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Detected Sensor Status */}
        <div className="ios-glass-tile rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold">
              {capability ? capability.label : 'Checking sensor...'}
            </p>
            <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {capability?.isNative
                ? capability.hardwareAvailable
                  ? 'Native Capacitor Biometrics Ready'
                  : 'Enroll Face ID / Fingerprint in OS Settings'
                : capability?.webAuthnAvailable
                ? 'Browser Biometrics + PIN supported'
                : 'Use 4-Digit PIN on web or Biometrics on mobile app'}
            </p>
          </div>
          <span
            className={`text-[11px] font-semibold shrink-0 ${
              capability?.hardwareAvailable ? 'text-emerald-500' : 'text-amber-500'
            }`}
          >
            {capability?.hardwareAvailable ? 'Ready' : 'PIN Mode'}
          </span>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`p-3 rounded-2xl border text-xs flex items-start gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Startup Lock Switch */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleToggleStartupLock}
            disabled={busy || !capability}
            className={`ios-glass-tile w-full p-3.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
              isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-white/80'
            }`}
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold">Require Unlock on Startup</p>
              <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Prompts Face ID / Fingerprint when launching Room Khata
              </p>
            </div>
            <div
              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                isStartupLockActive
                  ? 'bg-emerald-500 justify-end'
                  : isDark
                  ? 'bg-white/15 justify-start'
                  : 'bg-slate-300 justify-start'
              }`}
            >
              <div className="w-5 h-5 rounded-full bg-white shadow-sm flex items-center justify-center">
                {busy && <Loader2 className="w-3 h-3 animate-spin text-emerald-600" />}
              </div>
            </div>
          </button>

          {/* Re-lock on background toggle */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              updateSettings({ relockOnBackground: !settings.relockOnBackground });
            }}
            className={`ios-glass-tile w-full p-3.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
              isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-white/80'
            }`}
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold">Auto-Lock After Background</p>
              <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Re-verify when returning after 30+ seconds away
              </p>
            </div>
            <div
              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                settings.relockOnBackground
                  ? 'bg-emerald-500 justify-end'
                  : isDark
                  ? 'bg-white/15 justify-start'
                  : 'bg-slate-300 justify-start'
              }`}
            >
              <div className="w-5 h-5 rounded-full bg-white shadow-sm" />
            </div>
          </button>
        </div>

        {/* 4-Digit Backup PIN Setup */}
        <div
          className={`pt-3 border-t space-y-3 ${
            isDark ? 'border-white/[0.08]' : 'border-slate-900/[0.08]'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-emerald-500" />
              <span className="text-xs font-semibold">4-Digit Backup PIN</span>
            </div>
            <div className="flex items-center gap-2">
              {settings.pinHash && !isSettingPin && (
                <button
                  type="button"
                  onClick={handleRemovePin}
                  className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setIsSettingPin((prev) => !prev);
                }}
                className="text-xs font-semibold text-emerald-500 hover:underline cursor-pointer"
              >
                {isSettingPin ? 'Cancel' : settings.pinHash ? 'Change PIN' : 'Set PIN'}
              </button>
            </div>
          </div>

          {isSettingPin && (
            <form onSubmit={handleSavePin} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="4-digit PIN"
                  className={`ios-glass-tile px-3 py-2 rounded-xl text-sm font-mono tracking-widest text-center focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                    isDark ? 'text-white placeholder:text-slate-500' : 'text-slate-900 placeholder:text-slate-400'
                  }`}
                />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="Confirm PIN"
                  className={`ios-glass-tile px-3 py-2 rounded-xl text-sm font-mono tracking-widest text-center focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                    isDark ? 'text-white placeholder:text-slate-500' : 'text-slate-900 placeholder:text-slate-400'
                  }`}
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                Save Backup PIN
              </button>
            </form>
          )}
        </div>

        {/* Action Footer: Test & Lock Now */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          {capability?.hardwareAvailable && (
            <button
              type="button"
              onClick={handleTestPrompt}
              disabled={busy}
              className={`ios-glass-tile min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                isDark ? 'text-slate-200 hover:bg-white/[0.1]' : 'text-slate-800 hover:bg-white/90'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-500 ${busy ? 'animate-spin' : ''}`} />
              <span>Test Biometrics</span>
            </button>
          )}

          {(isStartupLockActive || capability?.hardwareAvailable || settings.pinHash) && (
            <button
              type="button"
              onClick={() => {
                if (!settings.pinHash && !capability?.hardwareAvailable) {
                  setIsSettingPin(true);
                  return;
                }
                triggerHaptic('medium');
                onClose();
                onLockNow();
              }}
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer bg-emerald-600 hover:bg-emerald-500 text-white transition-colors ${
                !capability?.hardwareAvailable ? 'col-span-2' : ''
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Lock App Now</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
