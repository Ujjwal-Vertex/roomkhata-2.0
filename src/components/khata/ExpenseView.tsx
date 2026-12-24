import React, { useState, useMemo, useEffect } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { triggerHaptic } from '../../lib/haptics';
import { Expense, ExpenseCategory, CategoryBudgetLimit } from '../../types';
import { formatINR, paiseToRupees } from '../../lib/currency';
import { copyToClipboard } from '../../lib/clipboard';
import { exportExpensesToPDF } from '../../lib/pdfExport';
import { expenseService } from '../../services/expenseService';
import { budgetService } from '../../services/budgetService';
import { ExpenseModal } from './ExpenseModal';
import { ReceiptModal } from './ReceiptModal';
import { ConfirmModal } from '../common/ConfirmModal';
import { PersonalStatementModal } from '../statements/PersonalStatementModal';
import { ExpenseListSkeleton } from '../common/Skeletons';
import { MemberAvatar } from '../common/MemberAvatar';
import { SwipeableRow } from '../common/SwipeableRow';
import { EmptyState } from '../common/EmptyState';
import {
  Plus,
  Search,
  Calendar,
  User,
  Edit2,
  Trash2,
  Receipt,
  Image as ImageIcon,
  BookOpen,
  Share2,
  FileDown,
  AlertTriangle,
} from 'lucide-react';

interface Props {
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
  onNotifyUndo?: (msg: string, onUndo: () => void) => void;
  quickActionNonce?: number;
}

export const ExpenseView: React.FC<Props> = ({
  onNotifySuccess,
  onNotifyError,
  onNotifyUndo,
  quickActionNonce,
}) => {
  const { room, roomId, expenses, members, isAdmin, loading } = useRoom();
  const { currentUser } = useAuth();
  const { isDark } = useTheme();
  const { t, language } = useLanguage();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedPayer, setSelectedPayer] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [filterScope, setFilterScope] = useState<'all' | 'my'>('all');

  const myName = currentUser?.displayName || members.find((m) => m.uid === currentUser?.uid)?.name || 'Roommate';

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null);
  const [viewingReceiptExpense, setViewingReceiptExpense] = useState<Expense | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isPassbookOpen, setIsPassbookOpen] = useState(false);
  const [budgets, setBudgets] = useState<CategoryBudgetLimit[]>([]);

  useEffect(() => {
    if (!currentUser?.uid || !roomId) {
      setBudgets([]);
      return;
    }
    return budgetService.subscribeBudgets(roomId, setBudgets, () => setBudgets([]));
  }, [currentUser?.uid, roomId]);

  const budgetAlerts = useMemo(() => {
    if (budgets.length === 0) return [];
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const spendByCat: Record<string, number> = {};
    for (const e of expenses) {
      if (e.date?.startsWith(monthPrefix)) {
        spendByCat[e.category] = (spendByCat[e.category] || 0) + e.amountPaise;
      }
    }
    return budgets
      .map((b) => {
        const spent = spendByCat[b.category] || 0;
        const pct = b.monthlyLimitPaise > 0 ? Math.round((spent / b.monthlyLimitPaise) * 100) : 0;
        return { ...b, spent, pct };
      })
      .filter((b) => b.pct >= 80)
      .sort((a, b) => b.pct - a.pct);
  }, [budgets, expenses]);

  useEffect(() => {
    if (quickActionNonce && room?.status !== 'closed') {
      setEditingExpense(null);
      setIsModalOpen(true);
    }
  }, [quickActionNonce, room?.status]);

  // Available months from actual expense dates
  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    expenses.forEach((e) => {
      if (e.date) months.add(e.date.slice(0, 7)); // YYYY-MM
    });
    return Array.from(months).sort().reverse();
  }, [expenses]);

  // Filtered expenses
  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (filterScope === 'my') {
        const isMyPaid = e.paidByUid === currentUser?.uid;
        const isMySplit = e.splitDetails?.some((d) => d.uid === currentUser?.uid) ||
          (Array.isArray(e.splitBetween) && e.splitBetween.includes(currentUser?.uid || ''));
        if (!isMyPaid && !isMySplit) return false;
      }
      if (search.trim()) {
        const query = search.toLowerCase();
        const matchesTitle = e.title.toLowerCase().includes(query);
        const matchesPayer = e.paidByName.toLowerCase().includes(query);
        const matchesNotes = (e.notes || '').toLowerCase().includes(query);
        if (!matchesTitle && !matchesPayer && !matchesNotes) return false;
      }
      if (selectedCategory !== 'all' && e.category !== selectedCategory) return false;
      if (selectedPayer !== 'all' && e.paidByUid !== selectedPayer) return false;
      if (selectedMonth !== 'all' && !e.date.startsWith(selectedMonth)) return false;
      return true;
    });
  }, [expenses, search, selectedCategory, selectedPayer, selectedMonth, filterScope, currentUser?.uid]);

  const handleOpenAdd = () => {
    triggerHaptic('medium');
    setEditingExpense(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (expense: Expense) => {
    triggerHaptic('light');
    setEditingExpense(expense);
    setIsModalOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!roomId || !deletingExpense) return;
    const deletedSnapshot = deletingExpense;
    const ownerUid = deletedSnapshot.createdByUid || currentUser?.uid || '';
    triggerHaptic('heavy');
    setIsDeleting(true);
    try {
      await expenseService.deleteExpense(roomId, deletedSnapshot.id, deletedSnapshot.title);
      triggerHaptic('success');
      if (onNotifyUndo && ownerUid) {
        const { id: _id, createdAt: _createdAt, createdByUid: _createdByUid, ...rest } = deletedSnapshot;
        onNotifyUndo(`Deleted "${deletedSnapshot.title}"`, () => {
          expenseService
            .addExpense(roomId, rest, ownerUid)
            .then(() => {
              triggerHaptic('success');
              onNotifySuccess(`Restored "${deletedSnapshot.title}"`);
            })
            .catch(() => {
              onNotifyError('Could not restore expense.');
            });
        });
      } else {
        onNotifySuccess(`Deleted "${deletedSnapshot.title}"`);
      }
      setDeletingExpense(null);
    } catch (err: any) {
      console.error('Delete expense error:', err);
      triggerHaptic('error');
      onNotifyError(err.message || 'Failed to delete expense');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportPDF = async () => {
    triggerHaptic('medium');
    try {
      await exportExpensesToPDF(filteredExpenses, room?.name || 'Shared Room', roomId || undefined);
      triggerHaptic('success');
      onNotifySuccess(
        language === 'hi'
          ? 'खर्चा स्टेटमेंट PDF डाउनलोड हो गया!'
          : 'Aesthetic Expense Statement PDF downloaded!'
      );
    } catch (err) {
      console.error(err);
      triggerHaptic('error');
      onNotifyError('Failed to generate PDF.');
    }
  };

  const handleShareKhata = async () => {
    triggerHaptic('light');
    if (expenses.length === 0) {
      onNotifyError('No expenses recorded yet to share.');
      return;
    }

    const totalPaise = expenses.reduce((acc, curr) => acc + curr.amountPaise, 0);
    const lines = [
      `🧾 *ROOM LEDGER - EXPENSE SUMMARY*`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `🏠 *Room:* ${room?.name || 'Shared Room'}`,
      `💰 *Total Expenses:* ${formatINR(totalPaise)} (${expenses.length} bills)`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `📋 *RECENT EXPENSES:*`,
      ...expenses.slice(0, 8).map(
        (e) => `• ${e.date}: *${e.title}* - ${formatINR(e.amountPaise)} (Paid by ${e.paidByName})`
      ),
      expenses.length > 8 ? `...and ${expenses.length - 8} more expenses` : '',
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `📲 *View live itemized ledger:*`,
      window.location.origin,
    ].filter(Boolean);

    const text = lines.join('\n');

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${room?.name || 'Room'} Expenses`,
          text: text,
        });
        onNotifySuccess('Expense summary shared successfully!');
        return;
      } catch {
        // Fallback to copy
      }
    }

    const ok = await copyToClipboard(text);
    if (ok) {
      onNotifySuccess('Expense summary copied to clipboard! You can paste in WhatsApp.');
    } else {
      onNotifyError('Could not copy to clipboard.');
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
        <div>
          <h2
            className={`text-xl sm:text-2xl font-black tracking-tight ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            {t('nav.khata')}
          </h2>
          <p className={`text-xs sm:text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            {language === 'hi'
              ? 'कमरे का साझा खर्च दर्ज करें, बराबर बांटें व PDF डाउनलोड करें'
              : 'Track and split shared room expenses in real time with PDF statement'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Aesthetic PDF Statement Export Button */}
          <button
            onClick={handleExportPDF}
            title="Download Aesthetic PDF Statement"
            className={`ios-glass-tile flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
              isDark ? 'hover:bg-white/[0.08] text-emerald-400' : 'hover:bg-white/85 text-emerald-700'
            }`}
          >
            <FileDown className="w-4 h-4 text-emerald-500" />
            <span>PDF Export</span>
          </button>

          <button
            onClick={() => {
              triggerHaptic('medium');
              setIsPassbookOpen(true);
            }}
            title="View In-App Digital Passbook"
            className={`ios-glass-tile flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer active:scale-95 ${
              isDark ? 'hover:bg-white/[0.08] text-slate-200' : 'hover:bg-white/85 text-slate-800'
            }`}
          >
            <BookOpen className="w-4 h-4 text-amber-500" />
            <span>{language === 'hi' ? 'पासबुक' : 'Passbook'}</span>
          </button>

          <button
            onClick={handleShareKhata}
            title="Share Expense Summary via WhatsApp or Copy"
            className={`ios-glass-tile flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer active:scale-95 ${
              isDark ? 'hover:bg-white/[0.08] text-emerald-400' : 'hover:bg-white/85 text-emerald-700'
            }`}
          >
            <Share2 className="w-4 h-4 text-emerald-500" />
            <span className="hidden sm:inline">{language === 'hi' ? 'शेयर' : 'Share'}</span>
          </button>

          {room?.status !== 'closed' && (
            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-white bg-[#143D2E] hover:bg-[#1B523E] dark:bg-[#278A5B] dark:hover:bg-[#2FA16B] shadow-sm transition-all cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>{t('common.addExpense')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact Monthly Budget Guard Alert Strip */}
      {budgetAlerts.length > 0 && (
        <div
          role="status"
          className={`rounded-2xl border px-3.5 py-2.5 flex items-start sm:items-center gap-2.5 text-xs ${
            budgetAlerts[0].pct >= 100
              ? isDark
                ? 'bg-rose-500/12 border-rose-500/35 text-rose-200'
                : 'bg-rose-50 border-rose-200 text-rose-800'
              : isDark
              ? 'bg-amber-500/12 border-amber-500/35 text-amber-200'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
          <div className="min-w-0 flex-1 leading-relaxed">
            <strong className="font-bold mr-1">
              {budgetAlerts[0].pct >= 100 ? 'Over Budget:' : 'Budget Warning:'}
            </strong>
            <span className="tabular-nums">
              {budgetAlerts
                .slice(0, 3)
                .map((a) => `${a.category} ${a.pct}% (${formatINR(a.spent)} / ${formatINR(a.monthlyLimitPaise)})`)
                .join(' · ')}
            </span>
          </div>
        </div>
      )}

      {/* Filter and Search Controls */}
      <div className="rk-card p-4 space-y-3 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, payer, or notes..."
              className={`w-full pl-10 pr-4 py-2 border rounded-xl text-xs sm:text-sm focus:outline-none transition-colors ${
                isDark
                  ? 'bg-[#171E2B] border-white/[0.08] text-white placeholder-slate-500 focus:border-emerald-500'
                  : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-emerald-500'
              }`}
            />
          </div>

          {/* Scope Segmented Pill: All vs My Expenses */}
          <div
            className={`flex items-center p-1 rounded-xl border text-xs font-semibold shrink-0 ${
              isDark ? 'bg-[#171E2B] border-white/[0.08]' : 'bg-slate-100 border-slate-200/80'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setFilterScope('all');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                filterScope === 'all'
                  ? isDark
                    ? 'bg-[#121721] text-white shadow-xs'
                    : 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All Room Bills
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setFilterScope('my');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                filterScope === 'my'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>My Bills</span>
              <span className="text-[10px] opacity-80">({myName})</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {/* Category Filter */}
          <div>
            <select
              value={selectedCategory}
              onChange={(e) => {
                triggerHaptic('light');
                setSelectedCategory(e.target.value);
              }}
              className={`w-full px-3 py-1.5 border rounded-xl text-xs focus:outline-none font-medium cursor-pointer ${
                isDark
                  ? 'bg-[#171E2B] border-white/[0.08] text-slate-300 focus:border-emerald-500'
                  : 'bg-white border-slate-200 text-slate-800 focus:border-emerald-500'
              }`}
            >
              <option value="all">All Categories</option>
              <option value="Gas">Gas / Cylinder</option>
              <option value="Milk">Milk & Dairy</option>
              <option value="Food">Food & Meals</option>
              <option value="Electricity">Electricity</option>
              <option value="Water">Water</option>
              <option value="Rent">Rent</option>
              <option value="Internet">Internet / Wi-Fi</option>
              <option value="Groceries">Groceries & Supplies</option>
              <option value="Other">Other Expenses</option>
            </select>
          </div>

          {/* Paid By Filter */}
          <div>
            <select
              value={selectedPayer}
              onChange={(e) => {
                triggerHaptic('light');
                setSelectedPayer(e.target.value);
              }}
              className={`w-full px-3 py-1.5 border rounded-xl text-xs focus:outline-none font-medium cursor-pointer ${
                isDark
                  ? 'bg-[#171E2B] border-white/[0.08] text-slate-300 focus:border-emerald-500'
                  : 'bg-white border-slate-200 text-slate-800 focus:border-emerald-500'
              }`}
            >
              <option value="all">All Payers</option>
              {members.map((m) => (
                <option key={m.uid} value={m.uid}>
                  Paid by: {m.name} {m.uid === currentUser?.uid ? '(You)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Month Filter */}
          <div>
            <select
              value={selectedMonth}
              onChange={(e) => {
                triggerHaptic('light');
                setSelectedMonth(e.target.value);
              }}
              className={`w-full px-3 py-1.5 border rounded-xl text-xs focus:outline-none font-medium cursor-pointer ${
                isDark
                  ? 'bg-[#171E2B] border-white/[0.08] text-slate-300 focus:border-emerald-500'
                  : 'bg-white border-slate-200 text-slate-800 focus:border-emerald-500'
              }`}
            >
              <option value="all">All Months</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {new Date(`${m}-01`).toLocaleString('default', {
                    month: 'long',
                    year: 'numeric',
                  })}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Shimmering Skeleton or Expense History List */}
      {loading ? (
        <ExpenseListSkeleton count={4} />
      ) : (
        <div className="space-y-3">
          {filteredExpenses.length === 0 ? (
            <EmptyState
              variant="expenses"
              title={language === 'hi' ? 'कोई खर्चा नहीं मिला' : 'No expenses found'}
              description={
                expenses.length === 0
                  ? language === 'hi'
                    ? 'कमरे का पहला खर्चा दर्ज करें — राशन, सब्जी, दूध या बिजली का बिल!'
                    : 'Record your first shared room expense — groceries, food, Wi-Fi, or utility bills.'
                  : 'Try adjusting your search keywords, payer, or month filter.'
              }
              actionLabel={
                room?.status !== 'closed'
                  ? language === 'hi'
                    ? 'पहला खर्चा जोड़ें'
                    : 'Add First Expense'
                  : undefined
              }
              onAction={room?.status !== 'closed' ? handleOpenAdd : undefined}
            />
          ) : (
            <>
              {room?.status !== 'closed' && (
                <p className="text-[11px] font-medium text-slate-400 px-1">
                  {language === 'hi'
                    ? 'एडिट करने के लिए दाएं स्वाइप करें · डिलीट करने के लिए बाएं स्वाइप करें'
                    : 'Swipe right to edit · Swipe left to delete'}
                </p>
              )}
              {filteredExpenses.map((expense, index) => {
                const canManage =
                  (isAdmin || expense.createdByUid === currentUser?.uid) &&
                  room?.status !== 'closed';

                return (
                  <SwipeableRow
                    key={expense.id}
                    canEdit={canManage}
                    canDelete={canManage}
                    onEdit={() => handleOpenEdit(expense)}
                    onDelete={() => setDeletingExpense(expense)}
                    editLabel={language === 'hi' ? 'एडिट' : 'Edit'}
                    deleteLabel={language === 'hi' ? 'हटाएं' : 'Delete'}
                    style={{
                      animationDelay: `${Math.min(index * 30, 240)}ms`,
                    }}
                    className="animate-expense-entry"
                  >
                    <div className="ios-glass-card p-4 sm:p-5 transition-all">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    {/* Left: Category icon & Details */}
                    <div className="flex items-start gap-3.5">
                      <div
                        className={`p-3 rounded-xl shrink-0 mt-0.5 border ${
                          isDark
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        <Receipt className="w-5 h-5" />
                      </div>

                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4
                            className={`text-base font-bold capitalize ${
                              isDark ? 'text-white' : 'text-slate-900'
                            }`}
                          >
                            {expense.title}
                          </h4>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              isDark
                                ? 'bg-[#171E2B] text-emerald-300 border-white/[0.08]'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {expense.category}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 text-xs text-slate-400 mt-1 flex-wrap">
                          {(() => {
                            const payerMember = members.find((m) => m.uid === expense.paidByUid);
                            return (
                              <span
                                className={`flex items-center gap-1.5 font-medium ${
                                  isDark ? 'text-slate-300' : 'text-slate-700'
                                }`}
                              >
                                <MemberAvatar
                                  name={expense.paidByName}
                                  photoURL={payerMember?.photoURL}
                                  size="xs"
                                />
                                <span>Paid by <strong className="ml-0.5">{expense.paidByName}</strong></span>
                              </span>
                            );
                          })()}
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            {new Date(expense.date).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>

                        {expense.notes && (
                          <p
                            className={`text-xs italic mt-1.5 px-2 py-1 rounded-lg inline-block mr-2 border ${
                              isDark
                                ? 'bg-slate-800/40 text-slate-400 border-slate-800'
                                : 'bg-slate-50 text-slate-600 border-slate-200'
                            }`}
                          >
                            "{expense.notes}"
                          </p>
                        )}

                        {expense.receiptUrl && (
                          <button
                            onClick={() => {
                              triggerHaptic('light');
                              setViewingReceiptExpense(expense);
                            }}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors mt-1.5 cursor-pointer ${
                              isDark
                                ? 'bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border-indigo-500/30'
                                : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200'
                            }`}
                            title="View Bill Receipt Photo"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>View Receipt</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Right: Amount & Admin Actions */}
                    <div className="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-800">
                      <div className="text-left sm:text-right">
                        <span
                          className={`text-xl sm:text-2xl font-black font-mono block ${
                            isDark ? 'text-white' : 'text-slate-900'
                          }`}
                        >
                          {formatINR(expense.amountPaise)}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Split with {expense.splitDetails.length} members
                        </span>
                      </div>

                      {(isAdmin || expense.createdByUid === currentUser?.uid) &&
                        room?.status !== 'closed' && (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleOpenEdit(expense)}
                              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                                isDark
                                  ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                              title="Edit Expense"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                triggerHaptic('medium');
                                setDeletingExpense(expense);
                              }}
                              className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                              title="Delete Expense"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                    </div>
                  </div>

                  {/* Split Details Breakdown Strip */}
                  <div
                    className={`mt-3.5 pt-3 border-t ${
                      isDark ? 'border-slate-800/80' : 'border-slate-100'
                    }`}
                  >
                    {/* Plain Personal Impact Banner */}
                    {(() => {
                      const isMePayer = expense.paidByUid === currentUser?.uid;
                      const mySplit = expense.splitDetails.find((d) => d.uid === currentUser?.uid);
                      const myShare = mySplit ? mySplit.sharePaise : 0;
                      const othersShareTotal = expense.amountPaise - (isMePayer ? myShare : 0);

                      if (isMePayer) {
                        return (
                          <div
                            className={`mb-2.5 px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 flex-wrap ${
                              isDark
                                ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              <span>🟢</span>
                              <span>
                                <strong>You paid full bill ({formatINR(expense.amountPaise)}):</strong>{' '}
                                Receivable from roommates: <strong>{formatINR(othersShareTotal)}</strong>
                              </span>
                            </span>
                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              +{formatINR(othersShareTotal)}
                            </span>
                          </div>
                        );
                      } else if (mySplit) {
                        return (
                          <div
                            className={`mb-2.5 px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 flex-wrap ${
                              isDark
                                ? 'bg-rose-950/40 border-rose-500/30 text-rose-300'
                                : 'bg-rose-50 border-rose-200 text-rose-800'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              <span>🔴</span>
                              <span>
                                <strong>Paid by {expense.paidByName}:</strong> Your fair share is{' '}
                                <strong>{formatINR(myShare)}</strong> · You owe directly to{' '}
                                <strong>{expense.paidByName}</strong>
                              </span>
                            </span>
                            <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                              -{formatINR(myShare)}
                            </span>
                          </div>
                        );
                      } else {
                        return (
                          <div
                            className={`mb-2.5 px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 ${
                              isDark
                                ? 'bg-slate-800/40 border-slate-700/60 text-slate-400'
                                : 'bg-slate-50 border-slate-200 text-slate-600'
                            }`}
                          >
                            <span>⚪</span>
                            <span>You were not part of this split (₹0 liability)</span>
                          </div>
                        );
                      }
                    })()}

                    <div className="text-[11px] text-slate-400 font-medium mb-1.5 flex items-center justify-between">
                      <span className="font-bold">Member Share Breakdown:</span>
                      <span className="font-mono text-[10px] text-slate-400">
                        Total = {formatINR(expense.amountPaise)} ({expense.splitDetails.length} members)
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {expense.splitDetails.map((detail) => {
                        const isPayer = detail.uid === expense.paidByUid;
                        const isMe = detail.uid === currentUser?.uid;

                        return (
                          <div
                            key={detail.uid}
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-mono transition-colors ${
                              isPayer
                                ? isDark
                                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                                  : 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold'
                                : isMe
                                ? isDark
                                  ? 'bg-rose-950/50 border-rose-500/40 text-rose-300'
                                  : 'bg-rose-50 border-rose-200 text-rose-800'
                                : isDark
                                ? 'bg-[#171E2B] border-white/[0.08] text-slate-300'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            <span className="font-sans text-[11px]">
                              {isPayer ? '👑 ' : ''}
                              {detail.name}
                              {isMe ? ' (You)' : ''}:
                            </span>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                              {formatINR(detail.sharePaise)}
                            </span>
                            {!isPayer && (
                              <span className="text-[10px] font-sans text-slate-400">
                                ➔ owes {expense.paidByName}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
                  </SwipeableRow>
                );
              })}
            </>
          )}
        </div>
      )}

      {/* Expense Add / Edit Modal */}
      <ExpenseModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        editingExpense={editingExpense}
        onSuccess={(msg) => onNotifySuccess(msg)}
        onError={(err) => onNotifyError(err)}
      />

      {/* Delete Confirmation */}
      <ConfirmModal
        isOpen={Boolean(deletingExpense)}
        title="Delete Expense"
        message={`Are you sure you want to permanently delete "${deletingExpense?.title}"? All room member balances will be recalculated automatically.`}
        confirmText="Delete Expense"
        isLoading={isDeleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeletingExpense(null)}
      />

      {/* Receipt Photo Modal */}
      {viewingReceiptExpense && viewingReceiptExpense.receiptUrl && (
        <ReceiptModal
          isOpen={Boolean(viewingReceiptExpense)}
          onClose={() => setViewingReceiptExpense(null)}
          imageUrl={viewingReceiptExpense.receiptUrl}
          title={viewingReceiptExpense.title}
          amountPaise={viewingReceiptExpense.amountPaise}
        />
      )}

      {/* In-App Personal Passbook & Statement Modal */}
      {isPassbookOpen && (
        <PersonalStatementModal
          isOpen={isPassbookOpen}
          onClose={() => setIsPassbookOpen(false)}
          onNotifySuccess={onNotifySuccess}
          onNotifyError={onNotifyError}
        />
      )}
    </div>
  );
};
