import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import { formatINR } from '../../lib/currency';
import { noticeService } from '../../services/noticeService';
import { groceryService } from '../../services/groceryService';
import { GroceryItem, RoomNotice } from '../../types';
import {
  Search,
  X,
  ArrowRight,
  Receipt,
  ShoppingCart,
  Users,
  Bell,
  Wallet,
  Calendar,
  FileText,
  Sun,
  Moon,
  Languages,
  CheckCircle2,
  Clock,
  Utensils,
  MessageCircle,
  Pin,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToTab: (tab: string) => void;
}

type SearchScope = 'all' | 'expenses' | 'members' | 'dues' | 'notices' | 'groceries' | 'actions';

const RECENT_SEARCHES_KEY = 'rk_recent_searches_v2';

const SCOPE_TABS: Array<{ id: SearchScope; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'notices', label: 'Notices' },
  { id: 'groceries', label: 'Groceries' },
  { id: 'dues', label: 'Dues' },
  { id: 'members', label: 'Members' },
  { id: 'actions', label: 'Shortcuts' },
];

export const SpotlightSearchModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onNavigateToTab,
}) => {
  const { expenses, personalDues, members, room, roomId } = useRoom();
  const { currentUser } = useAuth();
  const { t, language, toggleLanguage } = useLanguage();
  const { isDark, toggleTheme } = useTheme();

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [notices, setNotices] = useState<RoomNotice[]>([]);
  const [groceries, setGroceries] = useState<GroceryItem[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    } else {
      document.body.style.overflow = '';
      setQuery('');
      setScope('all');
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !currentUser?.uid || !roomId) {
      setNotices([]);
      setGroceries([]);
      return;
    }
    const unsubNotices = noticeService.subscribeNotices(roomId, setNotices, () => {});
    const unsubGroceries = groceryService.subscribeGroceries(roomId, setGroceries, () => {});
    return () => {
      unsubNotices();
      unsubGroceries();
    };
  }, [isOpen, currentUser?.uid, roomId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const recordSearchTerm = (term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const q = query.trim().toLowerCase();

  const navShortcuts = useMemo(() => {
    if (scope !== 'all' && scope !== 'actions') return [];
    return [
      {
        key: 'messenger',
        id: 'messenger',
        label: language === 'hi' ? 'मैसेंजर (AI व चैट)' : 'Messenger & RoomKhata AI',
        icon: MessageCircle,
      },
      {
        key: 'smart_settle',
        id: 'settlements',
        label: language === 'hi' ? 'स्मार्ट सेटलमेंट (UPI QR)' : 'Smart Settle & UPI QR',
        icon: CheckCircle2,
      },
      { key: 'dashboard', id: 'dashboard', label: t('nav.dashboard'), icon: Wallet },
      { key: 'khata', id: 'khata', label: t('nav.khata'), icon: Receipt },
      { key: 'settlements', id: 'settlements', label: t('nav.settlements'), icon: CheckCircle2 },
      { key: 'personal_dues', id: 'personal_dues', label: t('nav.personalDues'), icon: Wallet },
      { key: 'grocery', id: 'grocery', label: t('nav.grocery'), icon: ShoppingCart },
      { key: 'notices', id: 'notices', label: t('nav.notices'), icon: Bell },
      { key: 'job', id: 'job', label: language === 'hi' ? 'जॉब व शिफ्ट' : 'Job & Shifts', icon: Calendar },
      ...(room?.enableMess !== false
        ? [{ key: 'mess', id: 'mess', label: language === 'hi' ? 'मेस मील्स' : 'Mess Meals', icon: Utensils }]
        : []),
      { key: 'members', id: 'members', label: t('nav.members'), icon: Users },
      { key: 'reports', id: 'reports', label: t('nav.reports'), icon: FileText },
    ].filter(
      (item) =>
        !q ||
        item.label.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (q.includes('ai') && item.id === 'messenger') ||
        (q.includes('settle') && item.id === 'settlements')
    );
  }, [scope, language, t, room?.enableMess, q]);

  const matchedExpenses = useMemo(() => {
    if (scope !== 'all' && scope !== 'expenses') return [];
    return expenses
      .filter((e) => {
        if (!q) return scope === 'expenses';
        return (
          e.title.toLowerCase().includes(q) ||
          e.paidByName.toLowerCase().includes(q) ||
          (e.category && e.category.toLowerCase().includes(q)) ||
          (e.notes && e.notes.toLowerCase().includes(q)) ||
          (e.amountPaise / 100).toString().includes(q)
        );
      })
      .slice(0, scope === 'expenses' ? 10 : 6);
  }, [scope, expenses, q]);

  const matchedNotices = useMemo(() => {
    if (scope !== 'all' && scope !== 'notices') return [];
    return notices
      .filter((n) => {
        if (!q) return scope === 'notices';
        return (
          n.title.toLowerCase().includes(q) ||
          (n.content && n.content.toLowerCase().includes(q)) ||
          n.category.toLowerCase().includes(q) ||
          (n.meta?.wifiSSID && String(n.meta.wifiSSID).toLowerCase().includes(q)) ||
          (n.meta?.landlordName && String(n.meta.landlordName).toLowerCase().includes(q))
        );
      })
      .slice(0, scope === 'notices' ? 8 : 4);
  }, [scope, notices, q]);

  const matchedGroceries = useMemo(() => {
    if (scope !== 'all' && scope !== 'groceries') return [];
    return groceries
      .filter((g) => {
        if (!q) return scope === 'groceries';
        return (
          g.name.toLowerCase().includes(q) ||
          g.category.toLowerCase().includes(q) ||
          g.addedByName.toLowerCase().includes(q)
        );
      })
      .slice(0, scope === 'groceries' ? 10 : 4);
  }, [scope, groceries, q]);

  const matchedMembers = useMemo(() => {
    if (scope !== 'all' && scope !== 'members') return [];
    return members
      .filter((m) => {
        if (!q) return scope === 'members';
        return (
          m.name.toLowerCase().includes(q) ||
          (m.email && m.email.toLowerCase().includes(q)) ||
          (m.upiId && m.upiId.toLowerCase().includes(q))
        );
      })
      .slice(0, scope === 'members' ? 8 : 4);
  }, [scope, members, q]);

  const matchedPersonalDues = useMemo(() => {
    if (scope !== 'all' && scope !== 'dues') return [];
    return personalDues
      .filter((d) => {
        if (!q) return scope === 'dues';
        return (
          d.lenderName.toLowerCase().includes(q) ||
          d.borrowerName.toLowerCase().includes(q) ||
          (d.reason && d.reason.toLowerCase().includes(q))
        );
      })
      .slice(0, scope === 'dues' ? 8 : 4);
  }, [scope, personalDues, q]);

  if (!isOpen) return null;

  const handleSelectNav = (tabId: string) => {
    if (query.trim()) recordSearchTerm(query);
    triggerHaptic('medium');
    onNavigateToTab(tabId);
    onClose();
  };

  const hasAnyResults =
    matchedExpenses.length > 0 ||
    matchedNotices.length > 0 ||
    matchedGroceries.length > 0 ||
    matchedMembers.length > 0 ||
    matchedPersonalDues.length > 0 ||
    navShortcuts.length > 0;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center pt-12 sm:pt-16 px-3 sm:px-4 bg-black/55 backdrop-blur-lg animate-fade-in"
      onClick={onClose}
    >
      <div
        className={`ios-glass-panel w-full max-w-2xl rounded-3xl overflow-hidden animate-scale-up transition-all ${
          isDark ? 'text-slate-100' : 'text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Search Input Bar */}
        <div
          className={`flex items-center gap-3 px-5 py-3.5 border-b ${
            isDark ? 'border-white/[0.09] bg-white/[0.03]' : 'border-slate-900/[0.07] bg-white/40'
          }`}
        >
          <Search className="w-5 h-5 shrink-0" style={{ color: 'var(--rk-accent)' }} />
          <input
            ref={inputRef}
            type="text"
            autoCorrect="on"
            autoCapitalize="sentences"
            spellCheck={true}
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('spotlight.placeholder')}
            className={`w-full bg-transparent text-sm sm:text-base font-semibold focus:outline-none placeholder:text-slate-400 ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setQuery('');
              }}
              aria-label="Clear search query"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <span
            className={`ios-glass-tile hidden sm:inline px-2 py-0.5 rounded-lg text-[10px] font-mono ${
              isDark ? 'text-slate-400' : 'text-slate-600'
            }`}
          >
            ESC
          </span>
        </div>

        {/* Scope Filter Bar */}
        <div
          className={`px-4 py-2 border-b flex items-center gap-1.5 overflow-x-auto no-scrollbar ${
            isDark ? 'border-white/[0.07] bg-white/[0.02]' : 'border-slate-900/[0.05] bg-white/30'
          }`}
        >
          {SCOPE_TABS.map((tab) => {
            const active = scope === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setScope(tab.id);
                }}
                style={
                  active
                    ? {
                        background: 'var(--rk-pill-active-bg)',
                        color: 'var(--rk-pill-active-text)',
                      }
                    : undefined
                }
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'shadow-2xs'
                    : isDark
                    ? 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Quick-Action Toggles + Room Pill */}
        <div
          className={`px-5 py-2 flex items-center justify-between text-xs border-b gap-2 ${
            isDark ? 'border-white/[0.07] bg-white/[0.02]' : 'border-slate-900/[0.05] bg-white/25'
          }`}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className={`ios-glass-tile flex items-center gap-1.5 px-2.5 py-1 rounded-xl font-semibold transition-all text-[11px] cursor-pointer active:scale-95 ${
                isDark ? 'text-amber-400 hover:bg-white/[0.1]' : 'text-slate-800 hover:bg-white/80'
              }`}
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{isDark ? 'Day UI' : 'Night UI'}</span>
            </button>

            <button
              type="button"
              onClick={toggleLanguage}
              className="ios-glass-tile flex items-center gap-1.5 px-2.5 py-1 rounded-xl font-semibold transition-all text-[11px] cursor-pointer active:scale-95"
              style={{ color: 'var(--rk-accent)' }}
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{language === 'hi' ? 'English' : 'हिंदी'}</span>
            </button>
          </div>

          <span className="text-[11px] text-slate-400 hidden sm:inline">
            Room: <strong className={isDark ? 'text-white' : 'text-slate-900'}>{room?.name}</strong>
          </span>
        </div>

        {/* Results Container */}
        <div className="max-h-[58vh] overflow-y-auto p-4 space-y-4 no-scrollbar">
          {/* Recent Searches Strip (when query is empty) */}
          {!q && recentSearches.length > 0 && (
            <div>
              <div className="flex items-center justify-between px-1 mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>Recent Searches</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRecentSearches([]);
                    try {
                      localStorage.removeItem(RECENT_SEARCHES_KEY);
                    } catch {
                      // ignore
                    }
                  }}
                  className="text-[11px] font-semibold text-slate-400 hover:text-rose-500 cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className={`px-2.5 py-1 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                      isDark
                        ? 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:bg-white/[0.09]'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Matched Expenses */}
          {matchedExpenses.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider mb-2 px-1 text-slate-400">
                {t('spotlight.recentKhata')} ({matchedExpenses.length})
              </p>
              <div className="space-y-1.5">
                {matchedExpenses.map((exp) => (
                  <button
                    type="button"
                    key={exp.id}
                    onClick={() => handleSelectNav('khata')}
                    className={`w-full p-3 rounded-2xl border flex items-center justify-between text-left transition-all cursor-pointer group active:scale-[0.99] ${
                      isDark
                        ? 'bg-[#171E2B]/60 border-white/[0.06] hover:bg-[#171E2B]'
                        : 'bg-white border-slate-200 hover:bg-slate-50 shadow-xs'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: 'var(--rk-accent-soft)', color: 'var(--rk-accent)' }}
                      >
                        <Receipt className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold truncate">{exp.title}</p>
                        <p className="text-[10px] text-slate-400">
                          Paid by {exp.paidByName} · {exp.date}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0 ml-2">
                      <span className="font-mono font-bold tabular-nums text-xs sm:text-sm" style={{ color: 'var(--rk-accent)' }}>
                        {formatINR(exp.amountPaise)}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 ml-auto mt-0.5 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Matched Notices */}
          {matchedNotices.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider mb-2 px-1 text-slate-400">
                Notice Board ({matchedNotices.length})
              </p>
              <div className="space-y-1.5">
                {matchedNotices.map((notice) => (
                  <button
                    type="button"
                    key={notice.id}
                    onClick={() => handleSelectNav('notices')}
                    className={`w-full p-3 rounded-2xl border flex items-center justify-between text-left transition-all cursor-pointer ${
                      isDark
                        ? 'bg-[#171E2B]/60 border-white/[0.06] hover:bg-[#171E2B]'
                        : 'bg-white border-slate-200 hover:bg-slate-50 shadow-xs'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                        <Pin className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold truncate">{notice.title}</p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {notice.category.toUpperCase()} · {notice.content || notice.meta?.wifiSSID || notice.meta?.landlordPhone || 'Pinned info'}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Matched Groceries */}
          {matchedGroceries.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider mb-2 px-1 text-slate-400">
                Groceries &amp; Ration ({matchedGroceries.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {matchedGroceries.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => handleSelectNav('grocery')}
                    className={`p-2.5 rounded-2xl border flex items-center justify-between text-left transition-all cursor-pointer ${
                      isDark
                        ? 'bg-[#171E2B]/60 border-white/[0.06] hover:bg-[#171E2B]'
                        : 'bg-white border-slate-200 hover:bg-slate-50 shadow-xs'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{item.name}</p>
                      <p className="text-[10px] text-slate-400 truncate">
                        {item.category} · {item.quantity || '1 unit'}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-bold uppercase shrink-0 ml-2 ${
                        item.status === 'bought' ? 'text-emerald-500' : 'text-amber-500'
                      }`}
                    >
                      {item.status}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Matched Members */}
          {matchedMembers.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider mb-2 px-1 text-slate-400">
                {t('spotlight.roommates')} ({matchedMembers.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchedMembers.map((m) => (
                  <button
                    type="button"
                    key={m.uid}
                    onClick={() => handleSelectNav('members')}
                    className={`p-2.5 rounded-2xl border flex items-center justify-between text-left transition-all cursor-pointer ${
                      isDark ? 'bg-[#171E2B]/60 border-white/[0.06]' : 'bg-white border-slate-200 shadow-xs'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                          isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {m.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{m.name}</p>
                        <p className="text-[10px] text-slate-400 font-mono truncate">
                          {m.upiId || 'No UPI set'}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400 capitalize shrink-0">
                      {m.role || 'Member'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Matched Personal Dues */}
          {matchedPersonalDues.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider mb-2 px-1 text-slate-400">
                {t('spotlight.dues')} ({matchedPersonalDues.length})
              </p>
              <div className="space-y-1.5">
                {matchedPersonalDues.map((due) => (
                  <button
                    type="button"
                    key={due.id}
                    onClick={() => handleSelectNav('personal_dues')}
                    className={`w-full p-3 rounded-2xl border flex items-center justify-between text-left transition-all cursor-pointer ${
                      isDark ? 'bg-[#171E2B]/60 border-white/[0.06]' : 'bg-white border-slate-200 shadow-xs'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">
                        {due.borrowerName} owes {due.lenderName}
                      </p>
                      {due.reason && <p className="text-[10px] text-slate-400 truncate">{due.reason}</p>}
                    </div>
                    <span className="font-mono font-bold tabular-nums text-amber-500 dark:text-amber-400 text-xs sm:text-sm shrink-0 ml-2">
                      {formatINR(due.remainingPaise)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Direct Navigation Shortcuts */}
          {navShortcuts.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider mb-2 px-1 text-slate-400">
                {t('spotlight.quickNavigation')}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {navShortcuts.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      type="button"
                      key={item.key}
                      onClick={() => handleSelectNav(item.id)}
                      className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition-all cursor-pointer group active:scale-95 ${
                        isDark
                          ? 'bg-[#171E2B]/60 border-white/[0.06] hover:bg-[#171E2B] text-slate-200'
                          : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800 shadow-xs'
                      }`}
                    >
                      <Icon
                        className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110"
                        style={{ color: 'var(--rk-accent)' }}
                      />
                      <span className="text-xs font-semibold truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!hasAnyResults && (
            <div className="py-8 text-center text-slate-400">
              <Search className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-xs font-bold">{t('spotlight.noResults')}</p>
              <p className="text-[11px] text-slate-500 mt-1">
                Try another keyword or switch search scope above.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
