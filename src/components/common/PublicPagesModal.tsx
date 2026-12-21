import React, { useEffect, useState } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import { copyToClipboard } from '../../lib/clipboard';
import { APP_RELEASE_DATE, APP_VERSION } from '../../lib/appVersion';
import { RoomKhataLogo } from './RoomKhataLogo';
import {
  X,
  Info,
  ShieldCheck,
  FileText,
  LifeBuoy,
  Mail,
  Copy,
  Check,
  Sparkles,
  Lock,
  Layers,
} from 'lucide-react';

export type PublicPageId = 'about' | 'privacy' | 'terms' | 'support';

interface PublicPagesModalProps {
  isOpen: boolean;
  initialPage?: PublicPageId;
  onClose: () => void;
}

const SUPPORT_EMAIL = 'ujjwalkumartripathi@gmail.com';

const TABS: Array<{ id: PublicPageId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'about', label: 'About', icon: Info },
  { id: 'privacy', label: 'Privacy Policy', icon: ShieldCheck },
  { id: 'terms', label: 'Terms', icon: FileText },
  { id: 'support', label: 'Support', icon: LifeBuoy },
];

export const PublicPagesModal: React.FC<PublicPagesModalProps> = ({
  isOpen,
  initialPage = 'about',
  onClose,
}) => {
  const { isDark, paletteTheme } = useTheme();
  const [activePage, setActivePage] = useState<PublicPageId>(initialPage);
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActivePage(initialPage);
    }
  }, [isOpen, initialPage]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopySupportEmail = async () => {
    triggerHaptic('selection');
    const ok = await copyToClipboard(SUPPORT_EMAIL);
    if (ok) {
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-5 bg-black/65 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="ROOMKHATA 2.0 Legal & Support Information"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`ios-glass-panel w-full max-w-2xl max-h-[88dvh] rounded-3xl flex flex-col overflow-hidden animate-scale-up ${
          isDark ? 'text-slate-100' : 'text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0 ${
            isDark ? 'border-white/[0.08]' : 'border-slate-900/[0.08]'
          }`}
        >
          <RoomKhataLogo variant="full" size="sm" paletteId={paletteTheme} />
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onClose();
            }}
            aria-label="Close modal"
            className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
              isDark
                ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.1] text-slate-300'
                : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          className={`px-4 sm:px-5 py-2.5 border-b flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 ${
            isDark ? 'border-white/[0.06] bg-white/[0.02]' : 'border-slate-900/[0.05] bg-white/40'
          }`}
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activePage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setActivePage(tab.id);
                }}
                style={
                  active
                    ? {
                        background: 'var(--rk-pill-active-bg)',
                        color: 'var(--rk-pill-active-text)',
                      }
                    : undefined
                }
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'shadow-xs'
                    : isDark
                    ? 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-xs sm:text-sm leading-relaxed">
          {activePage === 'about' && (
            <div className="space-y-4">
              <div>
                <p
                  className="text-[11px] font-bold uppercase tracking-[0.14em]"
                  style={{ color: 'var(--rk-accent)' }}
                >
                  ROOMKHATA 2.0 · RELEASE v{APP_VERSION}
                </p>
                <h3 className="text-lg sm:text-xl font-extrabold tracking-tight mt-0.5">
                  Smart Living. Smarter Management.
                </h3>
                <p className={`mt-2 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  One Room. One Platform. Everything Organized. ROOMKHATA 2.0 unifies shared expense splits, bilateral settlements, private 1-on-1 IOUs, ration checklists, notice boards, work shift &amp; overtime calculation, mess meal attendance, real-time room chat, and executive PDF/Excel statements into a single cloud-synced workspace.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="ios-glass-tile p-3.5 rounded-2xl space-y-1">
                  <Layers className="w-4 h-4" style={{ color: 'var(--rk-accent)' }} />
                  <p className="font-bold text-xs">Dual-Workspace Design</p>
                  <p className={`text-[11.5px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Clean separation between Room Space finances and Work &amp; Mess daily logs.
                  </p>
                </div>
                <div className="ios-glass-tile p-3.5 rounded-2xl space-y-1">
                  <Sparkles className="w-4 h-4" style={{ color: 'var(--rk-accent)' }} />
                  <p className="font-bold text-xs">ROOMKHATA AI 2.0</p>
                  <p className={`text-[11.5px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Low-latency smart assistant for instant room answers, spend breakdowns, and meal math.
                  </p>
                </div>
                <div className="ios-glass-tile p-3.5 rounded-2xl space-y-1">
                  <Lock className="w-4 h-4" style={{ color: 'var(--rk-accent)' }} />
                  <p className="font-bold text-xs">Built-In Privacy</p>
                  <p className={`text-[11.5px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Membership-scoped Firestore access rules and optional biometric startup lock.
                  </p>
                </div>
              </div>

              <div
                className={`p-3.5 rounded-2xl border text-xs ${
                  isDark ? 'border-white/[0.08] bg-white/[0.03]' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <p className="font-semibold">
                  Engineered by Ujjawal Tripathi · Updated {APP_RELEASE_DATE}
                </p>
                <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Built for flatmates, hostel rooms, and working teams managing everyday life together.
                </p>
              </div>
            </div>
          )}

          {activePage === 'privacy' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-extrabold tracking-tight">Privacy Policy</h3>
                <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Effective Date: {APP_RELEASE_DATE}
                </p>
              </div>

              <div className="space-y-3">
                <section>
                  <h4 className="font-bold text-sm">1. Data We Store</h4>
                  <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                    RoomKhata stores your authentication profile (display name, email, optional avatar &amp; UPI ID) and the room records you create—such as shared expenses, settlements, private 1-on-1 loans, grocery items, notices, job shifts, mess logs, and room chat messages.
                  </p>
                </section>

                <section>
                  <h4 className="font-bold text-sm">2. Access Isolation &amp; Room Security</h4>
                  <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                    Room data is isolated per Room ID in Cloud Firestore and protected by membership verification rules. Only authenticated members of a room can view or update that room&apos;s ledger, and private 1-on-1 direct message threads remain scoped to participants.
                  </p>
                </section>

                <section>
                  <h4 className="font-bold text-sm">3. AI Requests &amp; Server Protection</h4>
                  <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                    ROOMKHATA AI 2.0 requests require a verified user token and are processed through our backend API gateway. API credentials are never exposed in the browser bundle. Theme choices, density settings, notification preferences, and read states are saved locally on your device.
                  </p>
                </section>

                <section>
                  <h4 className="font-bold text-sm">4. Data Removal</h4>
                  <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                    Room admins can permanently remove a closed room or individual records at any time. For account-level deletion requests, contact {SUPPORT_EMAIL}.
                  </p>
                </section>
              </div>
            </div>
          )}

          {activePage === 'terms' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-extrabold tracking-tight">Terms of Service</h3>
                <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Version {APP_VERSION} · RoomKhata Platform
                </p>
              </div>

              <div className="space-y-3">
                <section>
                  <h4 className="font-bold text-sm">1. Ledger Accuracy &amp; Member Responsibility</h4>
                  <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                    RoomKhata calculates splits, debt simplification, salary sheets, and mess totals mathematically from entries recorded by room members. Members are responsible for verifying bills, UPI IDs, and attendance entries before confirming external payments.
                  </p>
                </section>

                <section>
                  <h4 className="font-bold text-sm">2. Acceptable Use</h4>
                  <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                    You agree not to upload harmful media, attempt unauthorized access to other rooms or admin APIs, or automate abusive requests against the backend or AI endpoints.
                  </p>
                </section>
              </div>
            </div>
          )}

          {activePage === 'support' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-extrabold tracking-tight">Support &amp; Help Desk</h3>
                <p className={`mt-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  Need help with room access, settlement calculations, UPI QR issues, or Android APK updates? Reach out directly to our engineering desk.
                </p>
              </div>

              <div className="ios-glass-tile p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ background: 'var(--rk-gradient)' }}
                  >
                    <Mail className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
                      Direct Support Email
                    </p>
                    <p className="font-mono font-bold text-xs sm:text-sm truncate">{SUPPORT_EMAIL}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopySupportEmail}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      isDark
                        ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.1]'
                        : 'bg-white hover:bg-slate-50 border-slate-200'
                    }`}
                  >
                    {copiedEmail ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <a
                    href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('ROOMKHATA 2.0 Support Request')}`}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold text-white shadow-xs"
                    style={{ background: 'var(--rk-gradient)' }}
                  >
                    Email Support
                  </a>
                </div>
              </div>

              <div
                className={`p-4 rounded-2xl border space-y-2 ${
                  isDark ? 'border-white/[0.08] bg-white/[0.02]' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <p className="font-bold text-xs uppercase tracking-wider text-slate-400">
                  Quick Troubleshooting Tips
                </p>
                <ul className={`space-y-1.5 text-xs list-disc pl-4 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  <li>Include your 6-character Room ID (never your password) when reporting a sync issue.</li>
                  <li>If Google sign-in is blocked inside an embedded browser, open the app URL in Chrome/Safari or use Email Sign-In.</li>
                  <li>Use Settings → Check App Updates to pull the latest release manifest without clearing room data.</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
