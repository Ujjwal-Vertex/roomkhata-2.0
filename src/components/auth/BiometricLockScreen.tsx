import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ScanFace,
  Fingerprint,
  Lock,
  ShieldCheck,
  KeyRound,
  Delete,
  LogOut,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { BrandLogo } from '../common/BrandLogo';
import { triggerHaptic } from '../../lib/haptics';
import {
  BiometricCapability,
  BiometricLockSettings,
  authenticateWithBiometrics,
  verifyBackupPin,
} from '../../lib/biometricAuth';

interface Props {
  userName: string;
  userEmail?: string;
  capability: BiometricCapability;
  settings: BiometricLockSettings;
  onUnlock: () => void;
  onSignOut: () => void;
}

export const BiometricLockScreen: React.FC<Props> = ({
  userName,
  userEmail,
  capability,
  settings,
  onUnlock,
  onSignOut,
}) => {
  const { isDark } = useTheme();
  const hasPin = Boolean(settings.pinHash);
  const canUseBiometricPrompt = capability.hardwareAvailable;

  const [mode, setMode] = useState<'biometric' | 'pin'>(
    canUseBiometricPrompt ? 'biometric' : 'pin'
  );
  const [status, setStatus] = useState<'idle' | 'verifying' | 'unlocked' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  const hasAutoPromptedRef = useRef(false);
  const isVerifyingRef = useRef(false);

  const triggerBiometricPrompt = useCallback(async () => {
    if (isVerifyingRef.current || !canUseBiometricPrompt) return;
    isVerifyingRef.current = true;
    setStatus('verifying');
    setErrorMsg(null);
    triggerHaptic('light');

    const res = await authenticateWithBiometrics({
      userLabel: userEmail || userName,
      reason: `Unlock Room Khata with ${capability.label}`,
    });

    isVerifyingRef.current = false;

    if (res.success) {
      setStatus('unlocked');
      triggerHaptic('success');
      setTimeout(() => {
        onUnlock();
      }, 220);
      return;
    }

    if (res.fallbackRequested && hasPin) {
      setStatus('idle');
      setMode('pin');
      setErrorMsg(null);
      return;
    }

    setStatus('error');
    setErrorMsg(res.errorMessage || 'Authentication did not complete.');
    triggerHaptic('error');
  }, [canUseBiometricPrompt, capability.label, hasPin, onUnlock, userEmail, userName]);

  useEffect(() => {
    if (!hasAutoPromptedRef.current && canUseBiometricPrompt && mode === 'biometric') {
      hasAutoPromptedRef.current = true;
      const timer = setTimeout(() => {
        triggerBiometricPrompt();
      }, 180);
      return () => clearTimeout(timer);
    }
  }, [canUseBiometricPrompt, mode, triggerBiometricPrompt]);

  const handleDigit = async (digit: string) => {
    if (pinInput.length >= 4 || status === 'unlocked') return;
    triggerHaptic('selection');
    setPinError(false);
    setErrorMsg(null);

    const next = pinInput + digit;
    setPinInput(next);

    if (next.length === 4) {
      const ok = await verifyBackupPin(next);
      if (ok) {
        setStatus('unlocked');
        triggerHaptic('success');
        setTimeout(() => {
          onUnlock();
        }, 200);
      } else {
        setPinError(true);
        setErrorMsg('Incorrect PIN. Please try again.');
        triggerHaptic('error');
        setTimeout(() => {
          setPinInput('');
        }, 380);
      }
    }
  };

  const handleBackspace = () => {
    if (pinInput.length === 0) return;
    triggerHaptic('light');
    setPinError(false);
    setPinInput((prev) => prev.slice(0, -1));
  };

  const firstName = userName.trim().split(' ')[0] || 'Member';
  const isFace = capability.methodKind === 'face';
  const BiometricIcon = isFace ? ScanFace : capability.methodKind === 'none' ? Lock : Fingerprint;

  return (
    <div
      className={`min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden transition-colors ${
        isDark ? 'bg-[#090D14] text-slate-100' : 'bg-[#EEF2F7] text-slate-900'
      }`}
    >
      {/* iPhone Atmospheric Depth Backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
        <div
          className={`absolute -top-36 -left-24 w-[28rem] h-[28rem] rounded-full blur-[125px] ${
            isDark ? 'bg-emerald-500/[0.15]' : 'bg-emerald-400/[0.24]'
          }`}
        />
        <div
          className={`absolute top-1/3 -right-24 w-[26rem] h-[26rem] rounded-full blur-[125px] ${
            isDark ? 'bg-sky-500/[0.12]' : 'bg-sky-400/[0.22]'
          }`}
        />
        <div
          className={`absolute -bottom-32 left-1/3 w-[24rem] h-[24rem] rounded-full blur-[120px] ${
            isDark ? 'bg-teal-500/[0.1]' : 'bg-indigo-300/[0.18]'
          }`}
        />
      </div>

      <div className="relative z-10 w-full max-w-sm">
        <div className="ios-glass-card rounded-[28px] p-6 sm:p-7 text-center space-y-6 animate-scale-up">
          {/* Header Lockup */}
          <div className="flex flex-col items-center space-y-2.5">
            <BrandLogo size="md" />
            <div>
              <h1
                className={`text-xl font-bold tracking-tight ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                Room Khata Locked
              </h1>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Welcome back, <span className="font-semibold text-emerald-500">{firstName}</span>
              </p>
            </div>
          </div>

          {mode === 'biometric' ? (
            <div className="space-y-5">
              {/* Frosted Glass Biometric Emblem */}
              <div className="flex justify-center py-2">
                <button
                  type="button"
                  onClick={triggerBiometricPrompt}
                  disabled={status === 'verifying' || status === 'unlocked'}
                  aria-label={`Verify with ${capability.label}`}
                  className={`relative w-24 h-24 rounded-[28px] flex items-center justify-center transition-transform duration-200 active:scale-95 cursor-pointer border ${
                    status === 'unlocked'
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-400 scale-105'
                      : status === 'error'
                      ? 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                      : isDark
                      ? 'bg-white/[0.06] border-white/[0.16] text-emerald-400 hover:bg-white/[0.1]'
                      : 'bg-white/75 border-white text-emerald-600 shadow-lg shadow-slate-900/5 hover:bg-white'
                  }`}
                  style={{
                    backdropFilter: 'blur(20px)',
                    WebkitBackdropFilter: 'blur(20px)',
                  }}
                >
                  {status === 'verifying' ? (
                    <Loader2 className="w-10 h-10 animate-spin text-emerald-500" />
                  ) : status === 'unlocked' ? (
                    <ShieldCheck className="w-11 h-11 text-emerald-400" />
                  ) : (
                    <BiometricIcon className="w-11 h-11 stroke-[1.6]" />
                  )}
                </button>
              </div>

              <div className="space-y-1.5 min-h-[44px]">
                <p
                  className={`text-sm font-semibold ${
                    status === 'unlocked'
                      ? 'text-emerald-500'
                      : isDark
                      ? 'text-slate-200'
                      : 'text-slate-800'
                  }`}
                >
                  {status === 'unlocked'
                    ? 'Identity Verified'
                    : status === 'verifying'
                    ? `Checking ${capability.label}...`
                    : `Tap to unlock with ${capability.label}`}
                </p>

                {errorMsg && (
                  <p className="text-xs text-rose-500 dark:text-rose-400 flex items-center justify-center gap-1.5 leading-snug">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{errorMsg}</span>
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                {canUseBiometricPrompt && (
                  <button
                    type="button"
                    onClick={triggerBiometricPrompt}
                    disabled={status === 'verifying' || status === 'unlocked'}
                    className="w-full min-h-[48px] px-4 py-3 rounded-2xl btn-emerald-infinity text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <BiometricIcon className="w-4 h-4" />
                    <span>
                      {status === 'error'
                        ? `Retry ${capability.label}`
                        : `Unlock with ${capability.label}`}
                    </span>
                  </button>
                )}

                {hasPin && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setErrorMsg(null);
                      setMode('pin');
                    }}
                    className={`ios-glass-tile w-full min-h-[44px] px-4 py-2.5 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      isDark
                        ? 'text-slate-200 hover:bg-white/[0.1]'
                        : 'text-slate-700 hover:bg-white/90'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Use 4-Digit Backup PIN</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* 4-Digit PIN Keypad Mode */
            <div className="space-y-5">
              <div className="space-y-2">
                <p className={`text-xs font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  Enter your 4-digit security PIN
                </p>

                {/* PIN Indicator Dots */}
                <div
                  className={`flex items-center justify-center gap-3.5 py-2 ${
                    pinError ? 'animate-pulse' : ''
                  }`}
                >
                  {[0, 1, 2, 3].map((idx) => {
                    const filled = idx < pinInput.length;
                    return (
                      <div
                        key={idx}
                        className={`w-3.5 h-3.5 rounded-full transition-all duration-150 border ${
                          pinError
                            ? 'bg-rose-500 border-rose-400 scale-110'
                            : filled
                            ? 'bg-emerald-500 border-emerald-400 scale-110'
                            : isDark
                            ? 'bg-white/[0.06] border-white/[0.22]'
                            : 'bg-slate-900/[0.06] border-slate-900/20'
                        }`}
                      />
                    );
                  })}
                </div>

                {errorMsg && (
                  <p className="text-xs text-rose-500 dark:text-rose-400">{errorMsg}</p>
                )}
              </div>

              {/* Tactile Glass Keypad */}
              <div className="grid grid-cols-3 gap-2.5 max-w-[240px] mx-auto">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => handleDigit(digit)}
                    className={`ios-glass-tile h-13 rounded-2xl text-lg font-bold transition-transform active:scale-92 cursor-pointer flex items-center justify-center ${
                      isDark
                        ? 'text-white hover:bg-white/[0.12]'
                        : 'text-slate-900 hover:bg-white/90'
                    }`}
                  >
                    {digit}
                  </button>
                ))}
                <div />
                <button
                  type="button"
                  onClick={() => handleDigit('0')}
                  className={`ios-glass-tile h-13 rounded-2xl text-lg font-bold transition-transform active:scale-92 cursor-pointer flex items-center justify-center ${
                    isDark
                      ? 'text-white hover:bg-white/[0.12]'
                      : 'text-slate-900 hover:bg-white/90'
                  }`}
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={handleBackspace}
                  aria-label="Delete digit"
                  className={`ios-glass-tile h-13 rounded-2xl transition-transform active:scale-92 cursor-pointer flex items-center justify-center ${
                    isDark
                      ? 'text-slate-300 hover:bg-white/[0.12]'
                      : 'text-slate-700 hover:bg-white/90'
                  }`}
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>

              {canUseBiometricPrompt && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setPinInput('');
                    setErrorMsg(null);
                    setMode('biometric');
                  }}
                  className={`text-xs font-semibold flex items-center justify-center gap-1.5 mx-auto px-3 py-2 rounded-xl transition-colors cursor-pointer ${
                    isDark
                      ? 'text-emerald-400 hover:bg-white/[0.06]'
                      : 'text-emerald-700 hover:bg-slate-900/[0.05]'
                  }`}
                >
                  <BiometricIcon className="w-4 h-4" />
                  <span>Use {capability.label} instead</span>
                </button>
              )}
            </div>
          )}

          {/* Escape Hatch: Sign Out */}
          <div
            className={`pt-4 border-t flex items-center justify-center ${
              isDark ? 'border-white/[0.08]' : 'border-slate-900/[0.08]'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                triggerHaptic('medium');
                onSignOut();
              }}
              className={`text-xs font-medium flex items-center gap-1.5 px-3 py-2 rounded-xl transition-colors cursor-pointer ${
                isDark
                  ? 'text-slate-400 hover:text-rose-400 hover:bg-rose-500/10'
                  : 'text-slate-500 hover:text-rose-600 hover:bg-rose-50'
              }`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out & switch account</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
