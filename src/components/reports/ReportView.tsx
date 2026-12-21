import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { triggerHaptic } from '../../lib/haptics';
import { formatINR } from '../../lib/currency';
import { copyToClipboard } from '../../lib/clipboard';
import { buildLiveRoomContext, streamAskSky, AskSkyMode } from '../../services/askSkyService';
import {
  exportMonthlyReportToPDF,
  exportExpensesToPDF,
  exportSettlementsToPDF,
  exportAttendanceToPDF,
  exportNetPocketReportToPDF,
} from '../../lib/pdfExport';
import {
  exportExpensesToCSV,
  exportSettlementsToCSV,
  exportRoomLedgerToExcel,
} from '../../lib/export';
import { PersonalStatementModal } from '../statements/PersonalStatementModal';
import { MemberAvatar } from '../common/MemberAvatar';
import { AUTHORIZED_SIGNATURE_PNG } from '../../assets/authorizedSignatureData';
import {
  BarChart3,
  Receipt,
  Briefcase,
  PieChart,
  Users,
  BookOpen,
  Share2,
  User,
  FileDown,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Copy,
  Check,
  Loader2,
  Square,
  Zap,
  Brain,
  Wallet,
  Utensils,
} from 'lucide-react';

interface Props {
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}

interface AiExpenseReportPanelProps {
  roomName: string;
  members: ReturnType<typeof useRoom>['members'];
  expenses: ReturnType<typeof useRoom>['expenses'];
  financialSummary: ReturnType<typeof useRoom>['financialSummary'];
  categoryStats: Array<{ category: string; amountPaise: number; percent: number }>;
  isDark: boolean;
  language: string;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}

const renderFormattedAiText = (text: string, isDark: boolean) => {
  return text.split('\n').map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={idx} className="h-2" />;
    }

    const parts = line.split(/(\*\*[^*]+\*\*)/g).map((seg, sIdx) => {
      if (seg.startsWith('**') && seg.endsWith('**')) {
        return (
          <strong key={sIdx} className={isDark ? 'text-white font-bold' : 'text-slate-950 font-bold'}>
            {seg.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={sIdx}>{seg}</React.Fragment>;
    });

    const isHeading = trimmed.startsWith('###') || trimmed.startsWith('##');
    if (isHeading) {
      const cleanHeading = trimmed.replace(/^#{2,4}\s*/, '').replace(/\*\*/g, '');
      return (
        <h5
          key={idx}
          className={`text-xs sm:text-sm font-extrabold pt-2 pb-0.5 ${
            isDark ? 'text-emerald-300' : 'text-emerald-800'
          }`}
        >
          {cleanHeading}
        </h5>
      );
    }

    return (
      <p
        key={idx}
        className={`text-xs sm:text-[13px] leading-relaxed ${
          isDark ? 'text-slate-200' : 'text-slate-700'
        }`}
      >
        {parts}
      </p>
    );
  });
};

const AiExpenseReportPanel: React.FC<AiExpenseReportPanelProps> = ({
  roomName,
  members,
  expenses,
  financialSummary,
  categoryStats,
  isDark,
  language,
  onNotifySuccess,
  onNotifyError,
}) => {
  const { currentUser, userProfile } = useAuth();

  const [aiMode, setAiMode] = useState<AskSkyMode>('fast');
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiReport, setAiReport] = useState('');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleGenerateReport = async () => {
      if (isGenerating) return;
      if (expenses.length === 0) {
        onNotifyError(
          language === 'hi'
            ? 'AI रिपोर्ट बनाने के लिए पहले कम से कम 1 खर्च जोड़ें।'
            : 'Add at least 1 expense before generating an AI audit report.'
        );
        return;
      }

      triggerHaptic('medium');
      setIsGenerating(true);
      setAiReport('');
      setLatencyMs(null);

      const controller = new AbortController();
      abortRef.current = controller;

      const topCategoriesText = categoryStats
        .slice(0, 6)
        .map((c) => `${c.category}: ${formatINR(c.amountPaise)} (${c.percent}%)`)
        .join(', ');

      const prompt =
        language === 'hi'
          ? `इस रूम ("${roomName}") के सभी खर्चों का स्पष्ट और actionable मासिक AI ऑडिट रिपोर्ट बनाओ। Categories breakdown: ${topCategoriesText || 'N/A'}। बताओ: 1) कुल खर्च व सबसे बड़ी श्रेणी, 2) किसने ज़्यादा खर्च किया और किसका कितना हिसाब बाकी है, 3) अगले महीने बचत के 3 स्मार्ट सुझाव।`
          : `Generate a clear, structured executive AI Expense Audit Report for "${roomName}". Category breakdown: ${topCategoriesText || 'N/A'}. Include: 1) Spending overview & top cost drivers, 2) Member contribution & net settlement summary, 3) 3 practical monthly savings tips.`;

      try {
        const result = await streamAskSky({
          prompt,
          mode: aiMode,
          threadTitle: `${roomName} · Expense Audit`,
          userName: userProfile?.name || currentUser?.displayName || 'Member',
          roomContext: buildLiveRoomContext({
            roomName,
            memberNames: members.map((m) => m.name),
            totalExpensePaise: financialSummary.totalExpensePaise,
            memberBalances: financialSummary.memberBalances,
            debtRelations: financialSummary.debtRelations,
            expenses,
          }),
          onDelta: (accumulated) => {
            setAiReport(accumulated);
          },
          signal: controller.signal,
        });

        setAiReport(result.fullText);
        setLatencyMs(result.latencyMs);
        triggerHaptic('success');
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        triggerHaptic('error');
        onNotifyError(err?.message || 'Failed to generate AI expense report.');
      } finally {
        setIsGenerating(false);
        abortRef.current = null;
      }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsGenerating(false);
  };

  const handleCopyReport = async () => {
    if (!aiReport) return;
    triggerHaptic('light');
    const ok = await copyToClipboard(aiReport);
    if (ok) {
      setCopiedReport(true);
      onNotifySuccess('AI Expense Report copied!');
      setTimeout(() => setCopiedReport(false), 2000);
    }
  };

  return (
    <div
      className={`ios-glass-card p-5 rounded-3xl border space-y-4 ${
        isDark
          ? 'border-amber-400/20 bg-gradient-to-br from-amber-500/[0.05] via-transparent to-emerald-500/[0.04]'
          : 'border-amber-300/60 bg-gradient-to-br from-amber-50/60 via-white to-emerald-50/40'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400/25 to-emerald-500/20 border border-amber-400/30 text-amber-500 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className={`text-sm font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {language === 'hi' ? 'AI स्मार्ट खर्च ऑडिट रिपोर्ट' : 'AI Smart Expense Report'}
              </h3>
            </div>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {language === 'hi'
                ? 'खर्च पैटर्न, बैलेंस सारांश और बचत के सुझाव सेकंडों में पाएं'
                : 'Instant category insights, balance breakdown & saving tips powered by ROOMKHATA AI 2.0'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div
            className={`inline-flex rounded-xl p-1 border ${
              isDark ? 'bg-[#0B0E14]/70 border-white/[0.08]' : 'bg-slate-100 border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => setAiMode('fast')}
              disabled={isGenerating}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${
                aiMode === 'fast'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Zap className="w-3 h-3" />
              <span>Fast</span>
            </button>
            <button
              type="button"
              onClick={() => setAiMode('deep')}
              disabled={isGenerating}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${
                aiMode === 'deep'
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Brain className="w-3 h-3" />
              <span>Deep</span>
            </button>
          </div>

          {isGenerating ? (
            <button
              type="button"
              onClick={handleStop}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleGenerateReport}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:brightness-105 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-all active:scale-95"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {language === 'hi' ? 'AI रिपोर्ट जनरेट करें' : 'Generate AI Expense Report'}
              </span>
            </button>
          )}
        </div>
      </div>

      {(isGenerating || aiReport) && (
        <div
          className={`rounded-2xl p-4 border space-y-2 ${
            isDark ? 'bg-[#0B0E14]/75 border-white/[0.08]' : 'bg-white/90 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-white/[0.07]">
            <span className="text-[11px] font-bold text-emerald-500 inline-flex items-center gap-1.5">
              {isGenerating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Analyzing room ledger...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    Audit Ready{latencyMs ? ` · ${(latencyMs / 1000).toFixed(1)}s` : ''}
                  </span>
                </>
              )}
            </span>
            {aiReport && !isGenerating && (
              <button
                type="button"
                onClick={handleCopyReport}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.1] text-slate-200'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {copiedReport ? (
                  <Check className="w-3 h-3 text-emerald-500" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedReport ? 'Copied' : 'Copy'}</span>
              </button>
            )}
          </div>
          <div className="space-y-1 max-h-96 overflow-y-auto pr-1">
            {renderFormattedAiText(aiReport, isDark)}
          </div>
        </div>
      )}
    </div>
  );
};

export const ReportView: React.FC<Props> = ({ onNotifySuccess, onNotifyError }) => {
  const { currentUser } = useAuth();
  const {
    room,
    roomId,
    expenses,
    settlements,
    members,
    attendanceRecords,
    messAttendanceRecords,
    financialSummary,
  } = useRoom();
  const { isDark } = useTheme();
  const { t, language } = useLanguage();
  const [reportTab, setReportTab] = useState<'khata' | 'job'>('khata');
  const [isExporting, setIsExporting] = useState(false);

  const [pocketMonth, setPocketMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [pocketMemberUid, setPocketMemberUid] = useState<string>(() => currentUser?.uid || '');
  const [messDailyRateINR, setMessDailyRateINR] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('roomkhata_mess_daily_rate_v1'));
      return Number.isFinite(saved) && saved > 0 ? saved : 80;
    } catch {
      return 80;
    }
  });

  useEffect(() => {
    if (!pocketMemberUid && members.length > 0) {
      setPocketMemberUid(currentUser?.uid || members[0].uid);
    }
  }, [currentUser?.uid, members, pocketMemberUid]);

  const handleMessDailyRateChange = (val: string) => {
    const parsed = Math.max(0, Math.min(5000, Number(val) || 0));
    setMessDailyRateINR(parsed);
    try {
      window.localStorage.setItem('roomkhata_mess_daily_rate_v1', String(parsed));
    } catch {
      // Ignore storage error
    }
  };

  const activePocketMember = useMemo(() => {
    return members.find((m) => m.uid === pocketMemberUid) || members[0] || null;
  }, [members, pocketMemberUid]);

  const netPocketSummary = useMemo(() => {
    const uid = activePocketMember?.uid || '';
    const monthlyExpenses = expenses.filter((e) => e.date?.startsWith(pocketMonth));
    let roomExpenseSharePaise = 0;

    monthlyExpenses.forEach((e) => {
      const splitEntry = e.splitDetails?.find((d) => d.uid === uid);
      if (splitEntry) {
        roomExpenseSharePaise += splitEntry.sharePaise || 0;
      } else if (Array.isArray(e.splitBetween) && e.splitBetween.includes(uid) && e.splitBetween.length > 0) {
        roomExpenseSharePaise += Math.round((e.amountPaise || 0) / e.splitBetween.length);
      }
    });

    const monthlyAttendance = attendanceRecords.filter(
      (r) => r.memberUid === uid && r.date?.startsWith(pocketMonth)
    );
    let jobPresentDays = 0;
    let jobWorkingHours = 0;
    let jobOtHours = 0;
    let salaryEarnedPaise = 0;

    monthlyAttendance.forEach((r) => {
      if (r.status === 'P') jobPresentDays++;
      jobWorkingHours += r.workingHours || 0;
      jobOtHours += r.otHours || 0;
      salaryEarnedPaise += r.totalSalaryPaise || 0;
    });

    const monthlyMess = messAttendanceRecords.filter(
      (r) => r.memberUid === uid && r.date?.startsWith(pocketMonth)
    );
    let messPresentDays = 0;
    let messAbsentDays = 0;
    let messFastDays = 0;

    monthlyMess.forEach((r) => {
      if (r.status === 'P') messPresentDays++;
      else if (r.status === 'A') messAbsentDays++;
      else if (r.status === 'FAST') messFastDays++;
    });

    const messCostPaise = Math.round(messPresentDays * messDailyRateINR * 100);
    const netPocketSavingsPaise = salaryEarnedPaise - roomExpenseSharePaise - messCostPaise;

    return {
      monthlyExpenses,
      monthlyAttendance,
      roomExpenseSharePaise,
      jobPresentDays,
      jobWorkingHours,
      jobOtHours,
      salaryEarnedPaise,
      messPresentDays,
      messAbsentDays,
      messFastDays,
      messCostPaise,
      netPocketSavingsPaise,
    };
  }, [
    activePocketMember,
    expenses,
    attendanceRecords,
    messAttendanceRecords,
    pocketMonth,
    messDailyRateINR,
  ]);

  const handleDownloadNetPocketPDF = async () => {
    if (!activePocketMember) return;
    triggerHaptic('medium');
    try {
      await exportNetPocketReportToPDF({
        roomName: room?.name || 'Shared Room',
        roomId: roomId || undefined,
        memberName: activePocketMember.name,
        monthStr: pocketMonth,
        jobPresentDays: netPocketSummary.jobPresentDays,
        jobWorkingHours: netPocketSummary.jobWorkingHours,
        jobOtHours: netPocketSummary.jobOtHours,
        salaryEarnedPaise: netPocketSummary.salaryEarnedPaise,
        roomExpenseSharePaise: netPocketSummary.roomExpenseSharePaise,
        roomExpensesCount: netPocketSummary.monthlyExpenses.length,
        messPresentDays: netPocketSummary.messPresentDays,
        messAbsentDays: netPocketSummary.messAbsentDays,
        messFastDays: netPocketSummary.messFastDays,
        messDailyRateRupees: messDailyRateINR,
        messCostPaise: netPocketSummary.messCostPaise,
        netPocketSavingsPaise: netPocketSummary.netPocketSavingsPaise,
        monthlyExpenses: netPocketSummary.monthlyExpenses,
        monthlyAttendance: netPocketSummary.monthlyAttendance,
      });
      triggerHaptic('success');
      onNotifySuccess(`Net Pocket Report PDF downloaded for ${activePocketMember.name}!`);
    } catch (err) {
      console.error('Net Pocket PDF export error:', err);
      triggerHaptic('error');
      onNotifyError('Failed to export Net Pocket Report PDF.');
    }
  };

  // Category breakdown
  const categoryStats = useMemo(() => {
    const map = new Map<string, number>();
    expenses.forEach((e) => {
      map.set(e.category, (map.get(e.category) || 0) + e.amountPaise);
    });

    const total = financialSummary.totalExpensePaise || 1;
    return Array.from(map.entries())
      .map(([cat, amountPaise]) => ({
        category: cat,
        amountPaise,
        percent: Math.round((amountPaise / total) * 100),
      }))
      .sort((a, b) => b.amountPaise - a.amountPaise);
  }, [expenses, financialSummary.totalExpensePaise]);

  // Job attendance monthly aggregate per member
  const jobMemberAggregates = useMemo(() => {
    return members.map((member) => {
      let present = 0;
      let absent = 0;
      let leave = 0;
      let weeklyOff = 0;
      let hours = 0;
      let otHours = 0;
      let baseSalaryPaise = 0;
      let otSalaryPaise = 0;
      let totalSalaryPaise = 0;

      attendanceRecords.forEach((rec) => {
        if (rec.memberUid === member.uid) {
          if (rec.status === 'P') present++;
          else if (rec.status === 'A') absent++;
          else if (rec.status === 'L') leave++;
          else if (rec.status === 'WO') weeklyOff++;

          hours += rec.workingHours || 0;
          otHours += rec.otHours || 0;
          baseSalaryPaise += rec.baseSalaryPaise || 0;
          otSalaryPaise += rec.otSalaryPaise || 0;
          totalSalaryPaise += rec.totalSalaryPaise || 0;
        }
      });

      return {
        member,
        present,
        absent,
        leave,
        weeklyOff,
        hours,
        otHours,
        baseSalaryPaise,
        otSalaryPaise,
        totalSalaryPaise,
      };
    });
  }, [members, attendanceRecords]);

  const [statementModalUid, setStatementModalUid] = useState<string | null>(null);

  // Aesthetic PDF Export Handlers
  const handleDownloadMonthlyPDF = async () => {
    triggerHaptic('medium');
    setIsExporting(true);
    try {
      const roomName = room?.name || 'Shared Room';
      const cleanRoomId = roomId || 'ROOM-001';

      const balances = financialSummary.memberBalances.map((m) => ({
        name: m.name,
        paidPaise: m.totalPaidPaise,
        sharePaise: m.totalSharePaise,
        netPaise: m.netBalancePaise,
      }));

      await exportMonthlyReportToPDF(
        roomName,
        cleanRoomId,
        financialSummary.totalExpensePaise,
        expenses,
        settlements,
        balances
      );

      triggerHaptic('success');
      onNotifySuccess(
        language === 'hi'
          ? 'मासिक रूम रिपोर्ट (PDF) डाउनलोड हो गई!'
          : 'Aesthetic Monthly Room Report PDF downloaded!'
      );
    } catch (err: any) {
      console.error(err);
      triggerHaptic('error');
      onNotifyError('Failed to generate PDF statement.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadExpensesPDF = async () => {
    triggerHaptic('medium');
    try {
      await exportExpensesToPDF(expenses, room?.name || 'Shared Room', roomId || undefined);
      triggerHaptic('success');
      onNotifySuccess(
        language === 'hi'
          ? 'खर्चा स्टेटमेंट (PDF) डाउनलोड हो गया!'
          : 'Aesthetic Expense Statement PDF downloaded!'
      );
    } catch (err) {
      console.error(err);
      triggerHaptic('error');
      onNotifyError('Failed to export expenses PDF.');
    }
  };

  const handleDownloadSettlementsPDF = async () => {
    triggerHaptic('medium');
    try {
      await exportSettlementsToPDF(settlements, room?.name || 'Shared Room', roomId || undefined);
      triggerHaptic('success');
      onNotifySuccess(
        language === 'hi'
          ? 'हिसाब चुकता लेज़र (PDF) डाउनलोड हो गया!'
          : 'Aesthetic Settlements Ledger PDF downloaded!'
      );
    } catch (err) {
      console.error(err);
      triggerHaptic('error');
      onNotifyError('Failed to export settlements PDF.');
    }
  };

  const handleDownloadJobPDF = async (memberUid?: string) => {
    triggerHaptic('medium');
    try {
      const targetMember = members.find((m) => m.uid === memberUid) || members[0];
      if (!targetMember) return;

      const memberRecs = attendanceRecords.filter((r) => r.memberUid === targetMember.uid);
      const agg = jobMemberAggregates.find((a) => a.member.uid === targetMember.uid);

      const summary = {
        presentCount: agg?.present || 0,
        absentCount: agg?.absent || 0,
        leaveCount: agg?.leave || 0,
        weeklyOffCount: agg?.weeklyOff || 0,
        totalWorkingHours: agg?.hours || 0,
        totalOtHours: agg?.otHours || 0,
        totalBaseSalaryPaise: agg?.baseSalaryPaise || 0,
        totalOtSalaryPaise: agg?.otSalaryPaise || 0,
        totalSalaryPaise: agg?.totalSalaryPaise || 0,
      };

      const now = new Date();
      const monthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

      await exportAttendanceToPDF(
        memberRecs,
        targetMember.name,
        monthStr,
        room?.name || 'Shared Room',
        summary,
        roomId || undefined
      );

      triggerHaptic('success');
      onNotifySuccess(
        language === 'hi'
          ? `${targetMember.name} की सैलरी स्लिप (PDF) डाउनलोड हो गई!`
          : `Salary Slip PDF downloaded for ${targetMember.name}!`
      );
    } catch (err) {
      console.error(err);
      triggerHaptic('error');
      onNotifyError('Failed to export salary slip PDF.');
    }
  };

  const handleDownloadExcelWorkbook = () => {
    triggerHaptic('medium');
    try {
      exportRoomLedgerToExcel({
        roomName: room?.name || 'Shared Room',
        expenses,
        settlements,
        memberBalances: financialSummary.memberBalances.map((m) => ({
          name: m.name,
          paidPaise: m.totalPaidPaise,
          sharePaise: m.totalSharePaise,
          netPaise: m.netBalancePaise,
        })),
      });
      triggerHaptic('success');
      onNotifySuccess('Multi-sheet Excel ledger downloaded!');
    } catch (err) {
      console.error(err);
      triggerHaptic('error');
      onNotifyError('Failed to export Excel workbook.');
    }
  };

  // In-app share room statement summary (WhatsApp / Clipboard)
  const handleShareRoomStatement = async () => {
    triggerHaptic('light');
    const summaryLines = [
      `📊 *ROOM LEDGER - AUDIT STATEMENT*`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `🏠 *Room:* ${room?.name || 'Shared Room'}`,
      `💰 *Total Room Expense:* ${formatINR(financialSummary.totalExpensePaise)}`,
      `👥 *Members:* ${members.length}`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `📋 *MEMBER BALANCES:*`,
      ...financialSummary.memberBalances.map((m) => {
        const netStr =
          m.netBalancePaise > 0
            ? `🟢 Gets back ${formatINR(m.netBalancePaise)}`
            : m.netBalancePaise < 0
            ? `🔴 Owes ${formatINR(Math.abs(m.netBalancePaise))}`
            : `✅ Settled (0)`;
        return `• *${m.name}*: Paid ${formatINR(m.totalPaidPaise)} | Share ${formatINR(
          m.totalSharePaise
        )} ➔ ${netStr}`;
      }),
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `📲 *Check passbook & PDF reports in RoomKhata:*`,
      window.location.origin,
    ];

    const text = summaryLines.join('\n');

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${room?.name || 'RoomKhata'} Statement`,
          text: text,
        });
        onNotifySuccess('Room statement shared successfully!');
        return;
      } catch {
        // Fall back to copy
      }
    }

    const ok = await copyToClipboard(text);
    if (ok) {
      onNotifySuccess('Statement summary copied to clipboard! You can paste in WhatsApp.');
    } else {
      onNotifyError('Could not copy to clipboard.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <h2
            className={`text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2 ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            <BarChart3 className={`w-6 h-6 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
            <span>{language === 'hi' ? 'मासिक रिपोर्ट व पासबुक' : 'Passbook & Monthly Reports'}</span>
          </h2>
          <p className={`text-xs sm:text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            {language === 'hi'
              ? 'अत्याधुनिक PDF डाउनलोड, विस्तृत विश्लेषण व डिजिटल पासबुक'
              : 'Executive aesthetic PDF statements, digital passbooks & room audit'}
          </p>
        </div>

        {/* Top Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleDownloadMonthlyPDF}
            disabled={isExporting}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-all cursor-pointer active:scale-95 text-white bg-emerald-600 hover:bg-emerald-500"
            title="Download Aesthetic Monthly Audit Statement PDF"
          >
            <FileDown className="w-4 h-4" />
            <span>{language === 'hi' ? 'फुल रूम रिपोर्ट PDF' : 'Full Room Report PDF'}</span>
          </button>

          <button
            onClick={() => setStatementModalUid(members[0]?.uid || '')}
            className={`ios-glass-tile flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 ${
              isDark ? 'text-slate-200 hover:bg-white/[0.08]' : 'text-slate-900 hover:bg-white/80'
            }`}
            title="Open Interactive Digital Passbook"
          >
            <BookOpen className="w-4 h-4 text-amber-500" />
            <span>{language === 'hi' ? 'पासबुक खोलें' : 'Open Passbook'}</span>
          </button>

          <button
            onClick={handleShareRoomStatement}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer active:scale-95 ${
              isDark
                ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/25'
                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
            }`}
            title="Share Room Summary via WhatsApp or Copy"
          >
            <Share2 className="w-4 h-4" />
            <span>{language === 'hi' ? 'शेयर' : 'Share'}</span>
          </button>
        </div>
      </div>

      {/* Executive PDF Download Hub Cards */}
      <div className="ios-glass-card p-5 rounded-3xl transition-colors">
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2">
            <div
              className={`p-2 rounded-xl ${
                isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              <FileDown className="w-4 h-4" />
            </div>
            <div>
              <h3 className={`text-sm font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {language === 'hi'
                  ? 'अत्याधुनिक PDF स्टेटमेंट सेंटर'
                  : 'Executive PDF Statement Export Center'}
              </h3>
              <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Official stamp, signature verification, per-head share and ledger tables
              </p>
            </div>
          </div>
          <span
            className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
              isDark
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            <ShieldCheck className="w-3 h-3" />
            <span>Verified Ready</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Card 1: Comprehensive Master Report */}
          <div
            onClick={handleDownloadMonthlyPDF}
            className={`ios-glass-tile p-4 rounded-2xl text-left flex flex-col justify-between transition-all cursor-pointer group active:scale-[0.99] ${
              isDark ? 'hover:border-emerald-500/40' : 'hover:border-emerald-400'
            }`}
          >
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-500 dark:text-indigo-400 font-bold block">
                Official Audit
              </span>
              <h4 className={`text-sm font-extrabold mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {language === 'hi' ? 'मासिक लेज़र व ऑडिट PDF' : 'Monthly Financial Ledger PDF'}
              </h4>
              <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Complete room statement, member balances & category split.
              </p>
            </div>
            <div className={`flex items-center justify-between text-xs font-bold mt-3 pt-2 border-t ${
              isDark ? 'text-indigo-400 border-white/[0.06]' : 'text-indigo-600 border-slate-200'
            }`}>
              <span>Download PDF</span>
              <FileDown className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
            </div>
          </div>

          {/* Card 2: Itemized Expense Statement */}
          <div
            onClick={handleDownloadExpensesPDF}
            className={`ios-glass-tile p-4 rounded-2xl text-left flex flex-col justify-between transition-all cursor-pointer group active:scale-[0.99] ${
              isDark ? 'hover:border-amber-500/40' : 'hover:border-amber-400'
            }`}
          >
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-amber-500 font-bold block">
                Itemized Bills
              </span>
              <h4 className={`text-sm font-extrabold mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {language === 'hi' ? 'खर्चा स्टेटमेंट (Expenses PDF)' : 'Expense Transactions PDF'}
              </h4>
              <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                All {expenses.length} shared room expenses with split details.
              </p>
            </div>
            <div className={`flex items-center justify-between text-xs font-bold text-amber-500 mt-3 pt-2 border-t ${
              isDark ? 'border-white/[0.06]' : 'border-slate-200'
            }`}>
              <span>Download PDF</span>
              <FileDown className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
            </div>
          </div>

          {/* Card 3: Settlements & Payment Ledger */}
          <div
            onClick={handleDownloadSettlementsPDF}
            className={`ios-glass-tile p-4 rounded-2xl text-left flex flex-col justify-between transition-all cursor-pointer group active:scale-[0.99] ${
              isDark ? 'hover:border-emerald-500/40' : 'hover:border-emerald-400'
            }`}
          >
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-500 font-bold block">
                Clearance Ledger
              </span>
              <h4 className={`text-sm font-extrabold mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {language === 'hi' ? 'भुगतान चुकता रिकॉर्ड PDF' : 'Settlements Ledger PDF'}
              </h4>
              <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                All {settlements.length} verified clearances between roommates.
              </p>
            </div>
            <div className={`flex items-center justify-between text-xs font-bold text-emerald-500 mt-3 pt-2 border-t ${
              isDark ? 'border-white/[0.06]' : 'border-slate-200'
            }`}>
              <span>Download PDF</span>
              <FileDown className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
            </div>
          </div>
        </div>

        {/* Spreadsheet Exports Row: Multi-Sheet Excel + CSV */}
        <div
          className={`mt-3 pt-3 border-t flex items-center justify-between gap-2 flex-wrap ${
            isDark ? 'border-white/[0.07]' : 'border-slate-200/80'
          }`}
        >
          <span className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            Spreadsheet Backups (Excel &amp; CSV)
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleDownloadExcelWorkbook}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-white shadow-xs transition-transform active:scale-95 cursor-pointer flex items-center gap-1.5"
              style={{ background: 'var(--rk-gradient)' }}
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Excel Workbook (.xls)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                exportExpensesToCSV(expenses, room?.name || 'Shared Room');
                onNotifySuccess('Expenses CSV downloaded!');
              }}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                isDark
                  ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.1] text-slate-200'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              Expenses CSV
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                exportSettlementsToCSV(settlements, room?.name || 'Shared Room');
                onNotifySuccess('Settlements CSV downloaded!');
              }}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                isDark
                  ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.1] text-slate-200'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              Settlements CSV
            </button>
          </div>
        </div>
      </div>

      {/* Monthly Combined "Net Pocket Report" (Salary - Room Share - Mess Cost) */}
      <div className="ios-glass-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h3 className={`text-sm sm:text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {language === 'hi' ? 'मासिक नेट पॉकेट रिपोर्ट (बचत)' : 'Monthly Net Pocket Report'}
              </h3>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Job &amp; OT Earnings minus Room Khata Share minus Mess Cost = True Monthly Savings
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {members.length > 0 && (
              <select
                value={activePocketMember?.uid || ''}
                onChange={(e) => setPocketMemberUid(e.target.value)}
                aria-label="Select member for net pocket report"
                className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                  isDark
                    ? 'bg-[#171E2B] border-white/[0.1] text-white'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                {members.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}

            <input
              type="month"
              value={pocketMonth}
              onChange={(e) => setPocketMonth(e.target.value)}
              aria-label="Select month for net pocket report"
              className={`px-2.5 py-1.5 rounded-xl text-xs font-mono font-semibold border focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                isDark
                  ? 'bg-[#171E2B] border-white/[0.1] text-white'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            />

            <label
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs border ${
                isDark
                  ? 'bg-[#171E2B] border-white/[0.1] text-slate-300'
                  : 'bg-white border-slate-200 text-slate-700'
              }`}
              title="Mess meal cost per present day"
            >
              <Utensils className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="text-[11px]">₹/day</span>
              <input
                type="number"
                min={0}
                max={5000}
                value={messDailyRateINR}
                onChange={(e) => handleMessDailyRateChange(e.target.value)}
                className="w-12 bg-transparent font-mono font-bold text-xs focus:outline-none text-right"
              />
            </label>

            <button
              type="button"
              onClick={handleDownloadNetPocketPDF}
              disabled={!activePocketMember}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-[#143D2E] hover:bg-[#1B523E] dark:bg-[#278A5B] dark:hover:bg-[#2FA16B] transition-all cursor-pointer active:scale-95 shadow-xs"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Combined PDF</span>
            </button>
          </div>
        </div>

        {/* Hairline 4-Column Financial Equation */}
        <div
          className={`rounded-2xl border overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x ${
            isDark
              ? 'border-white/[0.08] divide-white/[0.08] bg-[#171E2B]/55'
              : 'border-slate-200 divide-slate-200 bg-slate-50/75'
          }`}
        >
          <div className="p-3.5">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 block">
              + Job &amp; OT Salary
            </span>
            <span className="text-lg sm:text-xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5 block">
              {formatINR(netPocketSummary.salaryEarnedPaise)}
            </span>
            <span className="text-[11px] text-slate-500 mt-0.5 block font-mono tabular-nums">
              {netPocketSummary.jobPresentDays}d · {netPocketSummary.jobWorkingHours}h ({netPocketSummary.jobOtHours}h OT)
            </span>
          </div>

          <div className="p-3.5">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 block">
              - Room Khata Share
            </span>
            <span className="text-lg sm:text-xl font-extrabold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-0.5 block">
              {formatINR(netPocketSummary.roomExpenseSharePaise)}
            </span>
            <span className="text-[11px] text-slate-500 mt-0.5 block">
              From {netPocketSummary.monthlyExpenses.length} monthly bills
            </span>
          </div>

          <div className="p-3.5">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 block">
              - Mess Meal Cost
            </span>
            <span className="text-lg sm:text-xl font-extrabold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5 block">
              {formatINR(netPocketSummary.messCostPaise)}
            </span>
            <span className="text-[11px] text-slate-500 mt-0.5 block font-mono tabular-nums">
              {netPocketSummary.messPresentDays}d eaten × ₹{messDailyRateINR}/d
            </span>
          </div>

          <div className="p-3.5">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 block">
              = Net Pocket Savings
            </span>
            <span
              className={`text-lg sm:text-xl font-extrabold font-mono tabular-nums mt-0.5 block ${
                netPocketSummary.netPocketSavingsPaise >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {netPocketSummary.netPocketSavingsPaise >= 0 ? '' : '-'}
              {formatINR(Math.abs(netPocketSummary.netPocketSavingsPaise))}
            </span>
            <span className="text-[11px] text-slate-500 mt-0.5 block">
              {netPocketSummary.netPocketSavingsPaise >= 0 ? 'Take-home surplus' : 'Outflow exceeds earnings'}
            </span>
          </div>
        </div>

        {/* Proportional Allocation Bar */}
        {(() => {
          const totalBase = Math.max(
            1,
            netPocketSummary.salaryEarnedPaise,
            netPocketSummary.roomExpenseSharePaise + netPocketSummary.messCostPaise
          );
          const roomPct = Math.round((netPocketSummary.roomExpenseSharePaise / totalBase) * 100);
          const messPct = Math.round((netPocketSummary.messCostPaise / totalBase) * 100);
          const savePct = Math.max(0, 100 - roomPct - messPct);
          return (
            <div className="space-y-1.5">
              <div className="h-2.5 w-full rounded-full overflow-hidden bg-slate-200 dark:bg-white/10 flex">
                {roomPct > 0 && <div className="bg-rose-500 h-full" style={{ width: `${roomPct}%` }} />}
                {messPct > 0 && <div className="bg-amber-500 h-full" style={{ width: `${messPct}%` }} />}
                {savePct > 0 && netPocketSummary.netPocketSavingsPaise > 0 && (
                  <div className="bg-emerald-500 h-full" style={{ width: `${savePct}%` }} />
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 flex-wrap gap-2 font-mono tabular-nums">
                <span>Room Share {roomPct}%</span>
                <span>Mess Cost {messPct}%</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Net Retained {netPocketSummary.netPocketSavingsPaise > 0 ? savePct : 0}%
                </span>
              </div>
            </div>
          );
        })()}
      </div>

      {/* AI Smart Expense Report Generator */}
      <AiExpenseReportPanel
        roomName={room?.name || 'Shared Room'}
        members={members}
        expenses={expenses}
        financialSummary={financialSummary}
        categoryStats={categoryStats}
        isDark={isDark}
        language={language}
        onNotifySuccess={onNotifySuccess}
        onNotifyError={onNotifyError}
      />

      {/* Member In-App Passbook Quick Launcher */}
      <div className="ios-glass-card rounded-2xl p-3 flex items-center justify-between gap-3 flex-wrap">
        <span
          className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${
            isDark ? 'text-slate-400' : 'text-slate-600'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
          <span>{language === 'hi' ? 'साथियों की पासबुक:' : 'Member In-App Passbooks:'}</span>
        </span>
        <div className="flex items-center gap-2 flex-wrap overflow-x-auto py-0.5">
          {members.map((m) => (
            <button
              key={m.uid}
              onClick={() => {
                triggerHaptic('selection');
                setStatementModalUid(m.uid);
              }}
              className={`ios-glass-tile flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-medium transition-colors cursor-pointer active:scale-95 ${
                isDark ? 'hover:bg-white/[0.08] text-slate-200' : 'hover:bg-white/80 text-slate-900'
              }`}
            >
              <User className="w-3 h-3 text-emerald-500" />
              <span>{m.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Report Switcher Tabs */}
      {room?.enableJobRegular !== false && (
        <div className="ios-glass-card flex rounded-2xl p-1.5 max-w-sm">
          <button
            onClick={() => {
              triggerHaptic('selection');
              setReportTab('khata');
            }}
            className={`flex-1 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              reportTab === 'khata'
                ? 'bg-emerald-600 text-white shadow-sm'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>{t('nav.khata')}</span>
          </button>
          <button
            onClick={() => {
              triggerHaptic('selection');
              setReportTab('job');
            }}
            className={`flex-1 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              reportTab === 'job'
                ? 'bg-emerald-600 text-white shadow-sm'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Briefcase className="w-4 h-4" />
            <span>{t('nav.jobRegular')}</span>
          </button>
        </div>
      )}

      {/* Tab Content */}
      {reportTab === 'khata' ? (
        <div className="space-y-6">
          {/* Top Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="ios-glass-card p-5 rounded-2xl">
              <span className={`text-xs font-medium block ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {language === 'hi' ? 'कुल रूम खर्चा' : 'Total Room Expenses'}
              </span>
              <span
                className={`text-2xl font-extrabold font-mono mt-1 block ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                {formatINR(financialSummary.totalExpensePaise)}
              </span>
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                {expenses.length} {language === 'hi' ? 'कुल खर्च दर्ज हैं' : 'Total items logged'}
              </span>
            </div>

            <div className="ios-glass-card p-5 rounded-2xl">
              <span className={`text-xs font-medium block ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {language === 'hi' ? 'प्रति व्यक्ति बराबर हिस्सा' : 'Equal Share / Head'}
              </span>
              <span
                className={`text-2xl font-extrabold font-mono mt-1 block ${
                  isDark ? 'text-emerald-400' : 'text-emerald-700'
                }`}
              >
                {formatINR(
                  members.length > 0
                    ? Math.round(financialSummary.totalExpensePaise / members.length)
                    : 0
                )}
              </span>
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                {members.length} {language === 'hi' ? 'साथियों के बीच' : 'members'}
              </span>
            </div>

            <div className="ios-glass-card p-5 rounded-2xl">
              <span className={`text-xs font-medium block ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {language === 'hi' ? 'चुकता भुगतान' : 'Settlements Completed'}
              </span>
              <span className="text-2xl font-extrabold text-emerald-500 font-mono mt-1 block">
                {settlements.length}
              </span>
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                {language === 'hi' ? 'कुल चुकता:' : 'Total paid:'}{' '}
                {formatINR(financialSummary.totalSettledPaise)}
              </span>
            </div>
          </div>

          {/* Category Breakdown & Member Contributions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Category Breakdown */}
            <div className="ios-glass-card rounded-3xl p-5 sm:p-6 space-y-4">
              <div
                className={`flex items-center gap-2 pb-2 border-b ${
                  isDark ? 'border-white/[0.08]' : 'border-slate-200/80'
                }`}
              >
                <PieChart className="w-5 h-5 text-emerald-500" />
                <h3 className={`font-bold text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {language === 'hi' ? 'खर्च की श्रेणियां' : 'Expense Categories'}
                </h3>
              </div>

              {categoryStats.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">No expenses categorized yet.</p>
              ) : (
                <div className="space-y-3">
                  {categoryStats.map((item) => (
                    <div key={item.category} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                          {item.category}
                        </span>
                        <span className={`font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {formatINR(item.amountPaise)}{' '}
                          <span className="text-slate-400 text-[10px]">({item.percent}%)</span>
                        </span>
                      </div>
                      <div
                        className={`w-full h-2 rounded-full overflow-hidden ${
                          isDark ? 'bg-[#171E2B]' : 'bg-slate-100'
                        }`}
                      >
                        <div
                          className="h-full bg-emerald-500 rounded-full transition-all"
                          style={{ width: `${Math.min(100, Math.max(2, item.percent))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Member Net Balances */}
            <div className="ios-glass-card rounded-3xl p-5 sm:p-6 space-y-4">
              <div
                className={`flex items-center gap-2 pb-2 border-b ${
                  isDark ? 'border-white/[0.08]' : 'border-slate-200/80'
                }`}
              >
                <Users className="w-5 h-5 text-emerald-500" />
                <h3 className={`font-bold text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {language === 'hi' ? 'साथियों का हिसाब स्टैंडिंग' : 'Member Account Standings'}
                </h3>
              </div>

              <div className="space-y-3">
                {financialSummary.memberBalances.map((m) => {
                  const net = m.netBalancePaise;
                  const isPositive = net > 0;
                  const isZero = net === 0;
                  const memberObj = members.find((mem) => mem.uid === m.uid);

                  return (
                    <div
                      key={m.uid}
                      className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                        isDark
                          ? 'bg-[#171E2B] border-white/[0.06]'
                          : 'bg-slate-50 border-slate-200/80'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <MemberAvatar
                          name={m.name}
                          photoURL={memberObj?.photoURL}
                          size="md"
                          showRoleBadge={memberObj?.role === 'admin'}
                          isAdmin={memberObj?.role === 'admin'}
                        />
                        <div className="min-w-0">
                          <span
                            className={`font-bold text-sm block truncate ${
                              isDark ? 'text-white' : 'text-slate-900'
                            }`}
                          >
                            {m.name}
                          </span>
                          <span className="text-[11px] text-slate-400 font-mono block">
                            Paid: {formatINR(m.totalPaidPaise)} • Share:{' '}
                            {formatINR(m.totalSharePaise)}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span
                          className={`font-mono font-extrabold text-sm block ${
                            isZero
                              ? 'text-slate-400'
                              : isPositive
                              ? 'text-emerald-500'
                              : 'text-rose-500'
                          }`}
                        >
                          {isZero ? 'Settled' : `${isPositive ? '+' : ''}${formatINR(net)}`}
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          {isZero
                            ? '₹0 balance'
                            : isPositive
                            ? language === 'hi'
                              ? 'मिलेगा'
                              : 'Gets back'
                            : language === 'hi'
                            ? 'देना है'
                            : 'Owes room'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Official Verification & Authorized Signature Certificate Section */}
          <div className="ios-glass-card rounded-3xl p-5 sm:p-6">
            <div className={`flex items-center justify-between pb-3 border-b mb-4 flex-wrap gap-2 ${
              isDark ? 'border-white/[0.08]' : 'border-slate-200/80'
            }`}>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-500" />
                <h3 className={`font-bold text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {language === 'hi'
                    ? 'लेज़र प्रमाणीकरण एवं आधिकारिक हस्ताक्षर'
                    : 'Statement Verification & Official Authorization'}
                </h3>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/25">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
                <span>Executive Verified</span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Box 1: Authorized Signatory with Signature Image */}
              <div
                className={`p-4 rounded-2xl border flex flex-col justify-between ${
                  isDark
                    ? 'bg-[#171E2B] border-white/[0.08]'
                    : 'bg-slate-50 border-slate-200/90'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider block text-slate-400">
                        Authorized Signatory
                      </span>
                      <h4 className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        Room Administrator / Head Manager
                      </h4>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-md font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      ✓ AUTHORIZED
                    </span>
                  </div>

                  {/* Signature Display */}
                  <div className={`my-2 p-2 rounded-xl border border-dashed flex items-center justify-center min-h-[60px] ${
                    isDark ? 'bg-white/[0.04] border-white/[0.12]' : 'bg-white border-slate-300'
                  }`}>
                    {AUTHORIZED_SIGNATURE_PNG && (
                      <img
                        src={AUTHORIZED_SIGNATURE_PNG}
                        alt="Authorized Signatory"
                        className="h-12 object-contain"
                        style={{ filter: 'drop-shadow(0 1px 3px rgba(16,185,129,0.3))' }}
                      />
                    )}
                  </div>
                </div>

                <div className={`pt-2 border-t flex items-center justify-between text-[11px] text-slate-400 ${
                  isDark ? 'border-white/[0.06]' : 'border-slate-200'
                }`}>
                  <span className={`font-semibold ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>Ujjawal</span>
                  <span className="font-mono">Executive Seal & Verification</span>
                </div>
              </div>

              {/* Box 2: Mutual Consent & Zero Dispute Ledger */}
              <div
                className={`p-4 rounded-2xl border flex flex-col justify-between ${
                  isDark
                    ? 'bg-[#171E2B] border-white/[0.08]'
                    : 'bg-slate-50 border-slate-200/90'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider block text-slate-400">
                        Mutual Settlement Consent
                      </span>
                      <h4 className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        Room Members Verification
                      </h4>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-md font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      ✓ ZERO DISPUTE
                    </span>
                  </div>

                  <p className={`text-xs mt-2 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    All expenses and clearance payments in this statement are mutually agreed upon
                    by all {members.length} room members with mathematical precision.
                  </p>

                  <div className="flex items-center gap-1.5 mt-3 flex-wrap">
                    {members.slice(0, 6).map((mem) => (
                      <div key={mem.uid} className="flex items-center gap-1">
                        <MemberAvatar name={mem.name} photoURL={mem.photoURL} size="xs" />
                        <span className={`text-[11px] font-medium mr-2 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{mem.name.split(' ')[0]}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className={`pt-2 border-t flex items-center justify-between text-[11px] text-slate-400 ${
                  isDark ? 'border-white/[0.06]' : 'border-slate-200'
                }`}>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">Mutual Agreement Active</span>
                  <span className="font-mono">Real-time Verified</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Job Regular Aggregate Tab */
        <div className="ios-glass-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div
            className={`flex items-center justify-between pb-3 border-b ${
              isDark ? 'border-white/[0.08]' : 'border-slate-200/80'
            }`}
          >
            <div className="flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-amber-500" />
              <h3 className={`font-bold text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {language === 'hi' ? 'जॉब रेगुलर वेतन सारांश' : 'Job Regular Member Summary'}
              </h3>
            </div>
            <span className="text-xs text-emerald-500 font-bold">Thursdays Off (WO)</span>
          </div>

          <div className="overflow-x-auto w-full no-scrollbar">
            <table className="w-full text-left text-xs sm:text-sm min-w-[680px]">
              <thead>
                <tr
                  className={`border-b uppercase text-[10px] font-semibold tracking-wider ${
                    isDark ? 'bg-[#171E2B]/80 border-white/[0.08] text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <th className="py-2.5 px-3">Member</th>
                  <th className="py-2.5 px-3">Present</th>
                  <th className="py-2.5 px-3">Weekly Off</th>
                  <th className="py-2.5 px-3">Absent</th>
                  <th className="py-2.5 px-3">Leave</th>
                  <th className="py-2.5 px-3">Hours</th>
                  <th className="py-2.5 px-3 text-right">Total Salary</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody
                className={`divide-y font-mono ${
                  isDark ? 'divide-white/[0.06]' : 'divide-slate-100'
                }`}
              >
                {jobMemberAggregates.map((agg) => (
                  <tr
                    key={agg.member.uid}
                    className={isDark ? 'hover:bg-[#171E2B]/60' : 'hover:bg-slate-50'}
                  >
                    <td
                      className={`py-3 px-3 font-sans font-bold ${
                        isDark ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <MemberAvatar
                          name={agg.member.name}
                          photoURL={agg.member.photoURL}
                          size="xs"
                        />
                        <span>{agg.member.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-emerald-500 font-bold">{agg.present}d</td>
                    <td className="py-3 px-3 text-sky-500">{agg.weeklyOff}d</td>
                    <td className="py-3 px-3 text-rose-500">{agg.absent}d</td>
                    <td className="py-3 px-3 text-amber-500">{agg.leave}d</td>
                    <td className={`py-3 px-3 ${isDark ? 'text-white' : 'text-slate-800'}`}>
                      {agg.hours}h {agg.otHours > 0 && `(+${agg.otHours}h OT)`}
                    </td>
                    <td className="py-3 px-3 text-right font-extrabold text-emerald-500">
                      {formatINR(agg.totalSalaryPaise)}
                    </td>
                    <td className="py-3 px-3 text-right font-sans">
                      <button
                        onClick={() => handleDownloadJobPDF(agg.member.uid)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold border transition-colors cursor-pointer active:scale-95 ${
                          isDark
                            ? 'bg-[#171E2B] hover:bg-white/[0.08] text-emerald-400 border-white/[0.08]'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
                        }`}
                        title="Download Aesthetic Salary Slip PDF"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* In-App Personal Passbook & Statement Modal */}
      {statementModalUid && (
        <PersonalStatementModal
          isOpen={Boolean(statementModalUid)}
          onClose={() => setStatementModalUid(null)}
          initialMemberUid={statementModalUid}
          onNotifySuccess={onNotifySuccess}
          onNotifyError={onNotifyError}
        />
      )}
    </div>
  );
};
