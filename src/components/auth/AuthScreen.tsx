import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Capacitor } from '@capacitor/core';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';
import { useTheme } from '../../context/ThemeContext';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { RoomKhataLogo } from '../common/RoomKhataLogo';
import type { PublicPageId } from '../common/PublicPagesModal';
import firebaseConfigJson from '../../../firebase-applet-config.json';
import {
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  CheckCircle2,
  ShieldCheck,
  Receipt,
  ArrowLeftRight,
  Briefcase,
  Utensils,
  MessageCircle,
  BarChart3,
  AlertCircle,
} from 'lucide-react';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface AuthScreenProps {
  onOpenPublicPage?: (page: PublicPageId) => void;
  onOpenPermissions?: () => void;
}

const REAL_CAPABILITIES = [
  {
    icon: Receipt,
    title: 'Shared Khata Splits',
    desc: 'Split rent, ration, milk & electricity fairly in seconds.',
  },
  {
    icon: ArrowLeftRight,
    title: 'Smart Settle & UPI QR',
    desc: 'Minimum-transfer settlements with 1-tap UPI QR pay.',
  },
  {
    icon: Briefcase,
    title: 'Job Shifts & OT Pay',
    desc: 'Track regular shifts, overtime & Thursday weekly off.',
  },
  {
    icon: Utensils,
    title: 'Mess Meal Attendance',
    desc: 'Mark Khana Khaya, Band, or Fast with monthly math.',
  },
  {
    icon: MessageCircle,
    title: 'Messenger + AI',
    desc: 'Room chat, HD media, voice notes & RoomKhata AI.',
  },
  {
    icon: BarChart3,
    title: 'PDF & Excel Statements',
    desc: 'Executive monthly audits, salary slips & .xls backups.',
  },
];

const HOW_IT_WORKS = [
  { step: '01', title: 'Sign In In-App', desc: 'Log in with Email & Password right inside the app.' },
  { step: '02', title: 'Create or Join Room', desc: 'Share your 6-char Room ID with roommates.' },
  { step: '03', title: 'Track & Settle Live', desc: 'Bills, dues, shifts & mess stay synced.' },
];

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onOpenPublicPage,
  onOpenPermissions,
}) => {
  const {
    loginWithEmail,
    registerWithEmail,
    loginWithGoogle,
    resetPassword,
    googleAuthPending,
    nativeAuthError,
    clearNativeAuthError,
    cancelGoogleAuthPending,
  } = useAuth();
  const { openAdminPanel, appConfig } = useAdmin();
  const { isDark, paletteTheme } = useTheme();
  const isNativeApk = Capacitor.isNativePlatform();
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (nativeAuthError) {
      setError(nativeAuthError);
      setErrorCode('NATIVE_GOOGLE');
    }
  }, [nativeAuthError]);

  const switchMode = (nextMode: 'login' | 'register' | 'forgot') => {
    setMode(nextMode);
    setError(null);
    setErrorCode(null);
    setSuccessMessage(null);
    clearNativeAuthError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorCode(null);
    setSuccessMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    if (mode === 'register' && !cleanName) {
      setError('Please enter your full name.');
      return;
    }
    if (!cleanEmail || !EMAIL_PATTERN.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      emailInputRef.current?.focus();
      return;
    }
    if (mode === 'login' && !password) {
      setError('Please enter your password.');
      return;
    }
    if (mode === 'register' && password.length < 6) {
      setError('Password should be at least 6 characters.');
      return;
    }

    setLoading(true);

    try {
      if (mode === 'login') {
        await loginWithEmail(cleanEmail, password);
      } else if (mode === 'register') {
        await registerWithEmail(cleanName, cleanEmail, password);
      } else {
        await resetPassword(cleanEmail);
        setSuccessMessage(
          'Password reset link email par bhej diya gaya hai. Inbox ya Spam check karke password set karein, fir yahin login karein.'
        );
      }
    } catch (err: any) {
      console.error('Auth error:', err);
      const code = String(err?.code || '');
      const rawMsg = String(err?.message || '');
      let msg = 'Authentication failed. Please try again.';
      let mappedCode: string | null = code || null;

      if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/admin-restricted-operation' ||
        rawMsg.includes('PASSWORD_LOGIN_DISABLED') ||
        rawMsg.includes('OPERATION_NOT_ALLOWED') ||
        rawMsg.includes('ADMIN_ONLY_OPERATION')
      ) {
        mappedCode = 'OPERATION_NOT_ALLOWED';
        msg = `Firebase project (${firebaseConfigJson.projectId}) me Email/Password sign-in abhi OFF hai. Firebase Console → Authentication → Sign-in method me Email/Password ON karein.`;
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/user-not-found' ||
        code === 'auth/wrong-password'
      ) {
        mappedCode = 'INVALID_CREDENTIAL';
        msg =
          'Email ya password galat hai. Agar account pehle Google se bana tha ya password set nahi hai, to niche "Set / Reset Password" tap karein ya Register me naya account banayein.';
      } else if (code === 'auth/email-already-in-use') {
        mappedCode = 'EMAIL_IN_USE';
        msg = 'Yeh email pehle se registered hai. Login tab me sign in karein ya password reset karein.';
      } else if (code === 'auth/weak-password') {
        msg = 'Password should be at least 6 characters.';
      } else if (code === 'auth/invalid-email') {
        msg = 'Please enter a valid email address.';
      } else if (code === 'auth/too-many-requests') {
        msg = 'Too many attempts. Please wait a minute and try again.';
      } else if (code === 'auth/network-request-failed') {
        msg = 'Internet connection check karein aur dobara try karein.';
      } else if (code === 'auth/user-disabled') {
        msg = 'This account has been disabled. Please contact support.';
      } else if (rawMsg) {
        msg = rawMsg;
      }

      setErrorCode(mappedCode);
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setErrorCode(null);
    setSuccessMessage(null);
    clearNativeAuthError();
    setLoading(true);
    try {
      await loginWithGoogle();
      if (isNativeApk) {
        setSuccessMessage(
          'Chrome me apna Google account select karein — sign-in ke baad aap wapas Room Khata app me aa jayenge.'
        );
      }
    } catch (err: any) {
      console.error('Google sign-in error:', err);
      const code = String(err?.code || '');
      let msg = 'Google sign-in could not complete here. Please use Email & Password above.';
      if (code === 'auth/network-request-failed') {
        msg = 'Internet connection check karein aur dobara try karein.';
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        msg = 'Google sign-in popup band ho gaya. Aap upar Email & Password se seedha login kar sakte hain.';
      } else if (code === 'auth/unauthorized-domain') {
        msg = 'Is web link par Google sign-in abhi active nahi hai. Upar Email & Password se seedha login karein (ya Room Khata APK use karein).';
        emailInputRef.current?.focus();
      } else if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        msg = 'Is browser me popup blocked hai. Bina redirect ke upar Email & Password se seedha login karein.';
        emailInputRef.current?.focus();
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{ backgroundColor: 'var(--rk-bg)', color: 'var(--rk-fg)' }}
      className="min-h-[100dvh] flex flex-col justify-between pt-[max(0.85rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:py-10 sm:px-6 lg:px-10 relative overflow-x-hidden transition-colors"
    >

      {/* Top Floating Bar */}
      <div className="relative z-20 max-w-6xl w-full mx-auto flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={openAdminPanel}
          title="RoomKhata Admin Gateway"
          className="cursor-pointer active:scale-95 transition-transform focus:outline-none"
        >
          <RoomKhataLogo variant="full" size="sm" paletteId={paletteTheme} />
        </button>

        <div className="flex items-center gap-2">
          {onOpenPermissions && (
            <button
              type="button"
              onClick={onOpenPermissions}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                isDark
                  ? 'border-white/[0.12] text-emerald-300 hover:bg-white/[0.06]'
                  : 'border-slate-900/[0.12] text-emerald-700 hover:bg-white/70'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Permissions</span>
            </button>
          )}
          {onOpenPublicPage && (
            <button
              type="button"
              onClick={() => onOpenPublicPage('about')}
              className={`hidden sm:inline-flex px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                isDark
                  ? 'border-white/[0.1] text-slate-300 hover:bg-white/[0.06]'
                  : 'border-slate-900/[0.1] text-slate-700 hover:bg-white/70'
              }`}
            >
              About
            </button>
          )}
          <PWAInstallButton />
        </div>
      </div>

      {/* Responsive Split Grid: Auth Card first on mobile, Showcase Left / Auth Right on lg */}
      <div className="relative z-10 max-w-6xl w-full mx-auto my-auto py-2.5 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-10 items-center">
        {/* Left Showcase Column (below auth card on mobile so email login opens immediately) */}
        <div className="order-2 lg:order-1 lg:col-span-7 space-y-6">
          <div className="flex flex-col items-center lg:items-start text-center lg:text-left space-y-2.5 sm:space-y-3">

            <p
              className="text-xs font-extrabold uppercase tracking-[0.16em]"
              style={{ color: 'var(--rk-accent)' }}
            >
              ROOMKHATA v3.4.0 · SHARED LIVING MADE SIMPLE
            </p>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight max-w-xl">
              Smart Living. Smarter Management.
            </h1>
            <p className="text-xs sm:text-sm opacity-80 max-w-xl leading-relaxed">
              One Room. One Platform. Everything Organized. Built for roommates, hostel rooms, and
              families to split daily bills, track work shifts &amp; mess meals, and export clear statements cleanly.
            </p>
          </div>

          {/* 6 Real Capability Cards (desktop & tablet showcase) */}
          <div className="hidden sm:grid grid-cols-2 lg:grid-cols-3 gap-3">
            {REAL_CAPABILITIES.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: idx * 0.045, ease: [0.16, 1, 0.3, 1] }}
                  whileHover={{ y: -3 }}
                  className="rk-card p-4 space-y-2 transition-shadow"
                >
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--rk-accent-soft)',
                      color: 'var(--rk-accent)',
                    }}
                  >
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  <p className="text-[13px] font-bold tracking-tight">{item.title}</p>
                  <p className="text-xs opacity-75 leading-relaxed">{item.desc}</p>
                </motion.div>
              );
            })}
          </div>

          {/* 3-Step How It Works Strip */}
          <div className="hidden lg:grid grid-cols-3 gap-4 pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
            {HOW_IT_WORKS.map((item, idx) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: 0.2 + idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                className="pt-2"
              >
                <span
                  className="font-mono text-xs font-extrabold block"
                  style={{ color: 'var(--rk-accent)' }}
                >
                  STEP {item.step}
                </span>
                <p className="text-[13px] font-bold mt-0.5">{item.title}</p>
                <p className="text-xs opacity-75 mt-0.5 leading-relaxed">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Right Auth Card Column (first on mobile so Email login is visible immediately) */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="order-1 lg:order-2 lg:col-span-5 w-full sm:max-w-md mx-auto"
        >
          <div className="rk-card rounded-3xl py-5 sm:py-7 px-4 sm:px-7 transition-colors">
            <div className="mb-4 text-center sm:text-left">
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
                {mode === 'login'
                  ? 'Sign in to Room Khata'
                  : mode === 'register'
                  ? 'Create your account'
                  : 'Reset password'}
              </h2>
              <p className="text-xs opacity-75 mt-1">
                {mode === 'forgot'
                  ? 'Enter your email to receive a password reset link'
                  : 'Sign in directly with your Email & Password'}
              </p>
            </div>

            {/* Animated Mode Switcher */}
            <div
              className={`flex rounded-xl p-1 mb-4 border ${
                isDark ? 'bg-white/[0.04] border-white/[0.08]' : 'bg-slate-100 border-slate-200/80'
              }`}
            >
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`relative flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                  mode === 'login'
                    ? 'shadow-xs'
                    : isDark
                    ? 'text-slate-400 hover:text-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === 'login' && (
                  <motion.span
                    layoutId="authModePill"
                    transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                    style={{ background: 'var(--rk-pill-active-bg)' }}
                    className="absolute inset-0 rounded-lg"
                  />
                )}
                <LogIn
                  className="w-3.5 h-3.5 relative z-10"
                  style={mode === 'login' ? { color: 'var(--rk-pill-active-text)' } : undefined}
                />
                <span
                  className="relative z-10"
                  style={mode === 'login' ? { color: 'var(--rk-pill-active-text)' } : undefined}
                >
                  Login
                </span>
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`relative flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                  mode === 'register'
                    ? 'shadow-xs'
                    : isDark
                    ? 'text-slate-400 hover:text-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === 'register' && (
                  <motion.span
                    layoutId="authModePill"
                    transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                    style={{ background: 'var(--rk-pill-active-bg)' }}
                    className="absolute inset-0 rounded-lg"
                  />
                )}
                <UserPlus
                  className="w-3.5 h-3.5 relative z-10"
                  style={mode === 'register' ? { color: 'var(--rk-pill-active-text)' } : undefined}
                />
                <span
                  className="relative z-10"
                  style={mode === 'register' ? { color: 'var(--rk-pill-active-text)' } : undefined}
                >
                  Register
                </span>
              </button>
            </div>

            {/* Inline Feedback Messages (stays strictly inside the app) */}
            {error && (
              <div
                role="alert"
                className={`mb-4 p-3.5 rounded-2xl border text-xs leading-relaxed space-y-2 ${
                  errorCode === 'OPERATION_NOT_ALLOWED'
                    ? 'bg-amber-500/10 border-amber-500/35 text-amber-700 dark:text-amber-200'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300'
                }`}
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
                {errorCode === 'INVALID_CREDENTIAL' && mode === 'login' && (
                  <div className="flex flex-wrap items-center gap-2 pl-6 pt-0.5">
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-[11px] font-bold underline cursor-pointer"
                    >
                      Set / Reset Password
                    </button>
                    <span className="opacity-50">·</span>
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="text-[11px] font-bold underline cursor-pointer"
                    >
                      Create New Account
                    </button>
                  </div>
                )}
                {errorCode === 'EMAIL_IN_USE' && mode === 'register' && (
                  <div className="flex flex-wrap items-center gap-2 pl-6 pt-0.5">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="text-[11px] font-bold underline cursor-pointer"
                    >
                      Switch to Login
                    </button>
                    <span className="opacity-50">·</span>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-[11px] font-bold underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                )}
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="mb-4 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2 leading-relaxed"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Primary In-App Email & Password Form */}
            <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="rk-auth-name"
                    className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                      <User className="w-4 h-4" />
                    </div>
                    <input
                      id="rk-auth-name"
                      name="name"
                      type="text"
                      required
                      autoComplete="name"
                      autoCapitalize="words"
                      autoCorrect="on"
                      spellCheck={true}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Ujjwal Kumar"
                      className={`w-full pl-10 pr-4 py-2.5 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all ${
                        isDark
                          ? 'bg-[#171E2B] border-white/[0.08] text-white placeholder-slate-500'
                          : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                      }`}
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="rk-auth-email"
                  className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
                >
                  Email Address
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    ref={emailInputRef}
                    id="rk-auth-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    required
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className={`w-full pl-10 pr-4 py-2.5 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all ${
                      isDark
                        ? 'bg-[#171E2B] border-white/[0.08] text-white placeholder-slate-500'
                        : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                    }`}
                  />
                </div>
              </div>

              {mode !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="rk-auth-password"
                      className={`block text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
                    >
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-xs font-medium cursor-pointer hover:underline"
                        style={{ color: 'var(--rk-accent)' }}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="rk-auth-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className={`w-full pl-10 pr-10 py-2.5 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all ${
                        isDark
                          ? 'bg-[#171E2B] border-white/[0.08] text-white placeholder-slate-500'
                          : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                      }`}
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-500 hover:text-slate-300 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <motion.button
                type="submit"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.985 }}
                disabled={loading}
                style={{ background: 'var(--rk-gradient)' }}
                className="w-full mt-2 py-3 px-4 rounded-2xl border border-transparent text-white font-semibold text-sm transition-all shadow-sm hover:brightness-105 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading && (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                {mode === 'login' && 'Sign In with Email'}
                {mode === 'register' && 'Create Account'}
                {mode === 'forgot' && 'Send Password Reset Link'}
              </motion.button>
            </form>

            {mode === 'forgot' && (
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-xs font-medium cursor-pointer hover:underline"
                  style={{ color: 'var(--rk-accent)' }}
                >
                  Back to Login
                </button>
              </div>
            )}

            {/* Continue with Google (in-app popup on Web/PWA, verified Chrome handoff on Android APK) */}
            {mode !== 'forgot' && (
              <>
                <div className="flex items-center gap-3 my-4">
                  <div className={`flex-1 h-px ${isDark ? 'bg-white/[0.1]' : 'bg-slate-900/[0.09]'}`} />
                  <span className="text-[11px] uppercase font-medium text-slate-500 tracking-wide">
                    Or
                  </span>
                  <div className={`flex-1 h-px ${isDark ? 'bg-white/[0.1]' : 'bg-slate-900/[0.09]'}`} />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading || googleAuthPending}
                  className={`w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                    isDark
                      ? 'bg-[#171E2B] hover:bg-[#1E2738] border-white/[0.09] text-slate-100'
                      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  {googleAuthPending ? (
                    <span className="w-4 h-4 border-2 border-emerald-400/35 border-t-emerald-400 rounded-full animate-spin shrink-0" />
                  ) : (
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.65v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.14z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.26v3.15C3.27 21.36 7.34 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.26C.46 8.17 0 9.99 0 12s.46 3.83 1.26 5.42l4.02-3.15z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.27 2.64 1.26 6.58l4.02 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                      />
                    </svg>
                  )}
                  <span>
                    {googleAuthPending ? 'Waiting for Google sign-in...' : 'Continue with Google'}
                  </span>
                </button>

                {isNativeApk && googleAuthPending && (
                  <button
                    type="button"
                    onClick={() => {
                      cancelGoogleAuthPending();
                      setSuccessMessage(null);
                    }}
                    className="w-full mt-2 text-[11px] font-semibold text-slate-400 hover:text-slate-200 underline cursor-pointer"
                  >
                    Cancel &amp; use Email instead
                  </button>
                )}
              </>
            )}

            <div className="mt-5">
              <PWAInstallButton variant="card" />
            </div>

            <div
              className={`mt-5 pt-4 border-t flex items-center justify-center gap-2 text-slate-500 text-xs ${
                isDark ? 'border-white/[0.08]' : 'border-slate-200'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--rk-accent)' }} />
              <span>Secure Role-Based Cloud Ledger</span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Footer with Public Info & Legal Links */}
      <footer
        className={`relative z-10 max-w-6xl w-full mx-auto pt-4 border-t flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] ${
          isDark ? 'border-white/[0.08] text-slate-400' : 'border-slate-900/[0.08] text-slate-600'
        }`}
      >
        <span>
          © {new Date().getFullYear()} {appConfig.appName} · Engineered by{' '}
          <strong style={{ color: 'var(--rk-accent)' }}>{appConfig.developerCredit}</strong>
        </span>

        {onOpenPublicPage && (
          <nav aria-label="Legal and support links" className="flex items-center gap-3 flex-wrap">
            {(['about', 'privacy', 'terms', 'support'] as PublicPageId[]).map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => onOpenPublicPage(page)}
                className="hover:underline capitalize cursor-pointer font-medium"
              >
                {page === 'privacy' ? 'Privacy Policy' : page}
              </button>
            ))}
          </nav>
        )}
      </footer>
    </div>
  );
};
