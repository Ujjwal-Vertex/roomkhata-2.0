import React, { useState, useMemo } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { formatINR } from '../../lib/currency';
import { triggerHaptic } from '../../lib/haptics';
import {
  Activity,
  Receipt,
  ArrowLeftRight,
  UserPlus,
  Lock,
  Briefcase,
  Clock,
} from 'lucide-react';

interface FeedItem {
  id: string;
  type: 'expense' | 'settlement' | 'member_joined' | 'personal_due' | 'job_shift';
  timestamp: string;
  title: string;
  subtitle?: string;
  amountPaise?: number;
  actorName: string;
  icon: any;
  color: string;
  tag: string;
}

export const RoomMiniFeed: React.FC = () => {
  const { room, members, expenses, settlements, personalDues, attendanceRecords } = useRoom();
  const { language } = useLanguage();

  const [filterType, setFilterType] = useState<string>('all');
  const [displayCount, setDisplayCount] = useState(8);

  // Helper for relative time formatting
  const getRelativeTime = (isoString: string): string => {
    if (!isoString) return '';
    try {
      const date = new Date(isoString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffSec = Math.floor(diffMs / 1000);
      const diffMin = Math.floor(diffSec / 60);
      const diffHrs = Math.floor(diffMin / 60);
      const diffDays = Math.floor(diffHrs / 24);

      if (diffSec < 45) return language === 'hi' ? 'अभी-अभी' : 'Just now';
      if (diffMin < 60) return language === 'hi' ? `${diffMin} मिनट पहले` : `${diffMin}m ago`;
      if (diffHrs < 24) return language === 'hi' ? `${diffHrs} घंटे पहले` : `${diffHrs}h ago`;
      if (diffDays === 1) return language === 'hi' ? 'कल' : 'Yesterday';
      if (diffDays < 7) return language === 'hi' ? `${diffDays} दिन पहले` : `${diffDays}d ago`;

      return date.toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-IN', {
        day: 'numeric',
        month: 'short',
      });
    } catch {
      return '';
    }
  };

  // Compile all activities into one unified feed
  const allFeedItems = useMemo<FeedItem[]>(() => {
    const items: FeedItem[] = [];

    // 1. Members Joined
    members.forEach((m) => {
      items.push({
        id: `member_${m.uid}`,
        type: 'member_joined',
        timestamp: m.joinedAt || room?.createdAt || new Date().toISOString(),
        title: language === 'hi' ? `${m.name} कमरे से जुड़े` : `${m.name} joined the room`,
        subtitle: m.role === 'admin' ? 'Admin / Room Creator' : 'Roommate',
        actorName: m.name,
        icon: UserPlus,
        color: 'text-indigo-400 bg-indigo-500/15 border-indigo-500/30',
        tag: 'Member',
      });
    });

    // 2. Expenses Added
    expenses.forEach((e) => {
      items.push({
        id: `expense_${e.id}`,
        type: 'expense',
        timestamp: e.createdAt || e.date,
        title: language === 'hi' ? `${e.paidByName} ने खर्चा जोड़ा: "${e.title}"` : `${e.paidByName} added expense: "${e.title}"`,
        subtitle: `${e.splitDetails?.length || e.splitBetween?.length || 0} roommates split`,
        amountPaise: e.amountPaise,
        actorName: e.paidByName,
        icon: Receipt,
        color: 'text-blue-400 bg-blue-500/15 border-blue-500/30',
        tag: 'Expense',
      });
    });

    // 3. Settlements Recorded
    settlements.forEach((s) => {
      items.push({
        id: `settle_${s.id}`,
        type: 'settlement',
        timestamp: s.createdAt || s.date,
        title: language === 'hi' ? `${s.fromName} ने ${s.toName} को हिसाब चुकाया` : `${s.fromName} paid ${s.toName}`,
        subtitle: s.note || 'Settlement completed',
        amountPaise: s.amountPaise,
        actorName: s.fromName,
        icon: ArrowLeftRight,
        color: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30',
        tag: 'Settlement',
      });
    });

    // 4. Personal Dues
    personalDues.forEach((p) => {
      items.push({
        id: `due_${p.id}`,
        type: 'personal_due',
        timestamp: p.createdAt || p.date,
        title: language === 'hi' ? `${p.lenderName} ने ${p.borrowerName} को उधार दिया` : `${p.lenderName} lent to ${p.borrowerName}`,
        subtitle: p.reason || 'Personal 1-on-1 due',
        amountPaise: p.amountPaise,
        actorName: p.lenderName,
        icon: Lock,
        color: 'text-amber-400 bg-amber-500/15 border-amber-500/30',
        tag: 'Personal',
      });
    });

    // 5. Job Attendance Shifts
    attendanceRecords.forEach((a) => {
      if (a.status === 'P' && a.workingHours > 0) {
        items.push({
          id: `duty_${a.id}`,
          type: 'job_shift',
          timestamp: a.updatedAt || a.date,
          title: language === 'hi'
            ? `${a.memberName} ने ${a.workingHours} घंटे ड्यूटी दर्ज की`
            : `${a.memberName} marked ${a.workingHours}h shift`,
          subtitle: a.otHours > 0 ? `${a.otHours}h Overtime @ ₹79/hr` : 'Standard Shift',
          amountPaise: a.totalSalaryPaise,
          actorName: a.memberName,
          icon: Briefcase,
          color: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30',
          tag: 'Shift',
        });
      }
    });

    // Sort descending by timestamp
    return items.sort((a, b) => {
      const timeA = new Date(a.timestamp).getTime();
      const timeB = new Date(b.timestamp).getTime();
      return timeB - timeA;
    });
  }, [members, expenses, settlements, personalDues, attendanceRecords, language, room]);

  // Filtered Items
  const filteredItems = useMemo(() => {
    if (filterType === 'all') return allFeedItems;
    return allFeedItems.filter((item) => item.type === filterType);
  }, [allFeedItems, filterType]);

  const displayedItems = filteredItems.slice(0, displayCount);

  return (
    <div className="ios-glass-card p-4 sm:p-6 rounded-3xl border border-white/10 shadow-xl space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <span>{language === 'hi' ? 'कमरे की हालिया गतिविधियाँ' : 'Live Room Mini-Feed'}</span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            </h3>
            <p className="text-xs text-slate-400">
              {language === 'hi'
                ? 'कमरे में किसने क्या किया — 100% पारदर्शिता व रीयल-टाइम अपडेट'
                : 'Live activity timeline for complete roommate transparency'}
            </p>
          </div>
        </div>

        {/* Total Activity Count Pill */}
        <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
          {allFeedItems.length} {language === 'hi' ? 'गतिविधियाँ' : 'events'}
        </span>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs font-bold">
        {[
          { id: 'all', label: language === 'hi' ? 'सभी (All)' : 'All' },
          { id: 'expense', label: language === 'hi' ? 'खर्चे (Expenses)' : 'Expenses' },
          { id: 'settlement', label: language === 'hi' ? 'सेटलमेंट (Settle)' : 'Settlements' },
          { id: 'member_joined', label: language === 'hi' ? 'सदस्य (Members)' : 'Members' },
          { id: 'job_shift', label: language === 'hi' ? 'ड्यूटी (Duty / OT)' : 'Shifts' },
          { id: 'personal_due', label: language === 'hi' ? 'पर्सनल उधार' : 'Dues' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              setFilterType(f.id);
            }}
            className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all cursor-pointer ${
              filterType === f.id
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'bg-slate-800/80 text-slate-400 hover:text-white hover:bg-slate-700'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Activities Timeline */}
      {displayedItems.length === 0 ? (
        <div className="py-8 text-center text-slate-400 text-xs">
          <Activity className="w-8 h-8 mx-auto text-slate-600 mb-2 opacity-50" />
          <span>{language === 'hi' ? 'कोई हालिया गतिविधि नहीं मिली।' : 'No recent activities found.'}</span>
        </div>
      ) : (
        <div className="space-y-2.5">
          {displayedItems.map((item, index) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className="animate-feed-slide-in p-3 sm:p-3.5 rounded-2xl bg-slate-900/70 border border-white/5 hover:border-white/15 transition-all flex items-center justify-between gap-3 group will-change-transform"
                style={{
                  animationDelay: `${Math.min(index * 45, 280)}ms`,
                  animationFillMode: 'backwards',
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${item.color}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-white truncate group-hover:text-indigo-300 transition-colors">
                      {item.title}
                    </p>
                    <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                      <span className="flex items-center gap-1 text-slate-500">
                        <Clock className="w-2.5 h-2.5" />
                        {getRelativeTime(item.timestamp)}
                      </span>
                      {item.subtitle && (
                        <>
                          <span>•</span>
                          <span className="truncate max-w-[140px] sm:max-w-xs">{item.subtitle}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Amount or Tag */}
                <div className="shrink-0 text-right">
                  {item.amountPaise !== undefined && item.amountPaise > 0 ? (
                    <span className="text-xs sm:text-sm font-extrabold font-mono text-emerald-400">
                      {formatINR(item.amountPaise)}
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-800 text-slate-400 border border-slate-700">
                      {item.tag}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Show More Button */}
      {filteredItems.length > displayCount && (
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light');
            setDisplayCount((prev) => prev + 8);
          }}
          className="w-full py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all text-center cursor-pointer border border-white/5"
        >
          {language === 'hi'
            ? `और ${filteredItems.length - displayCount} गतिविधियाँ देखें`
            : `Show ${filteredItems.length - displayCount} more activities`}
        </button>
      )}
    </div>
  );
};
