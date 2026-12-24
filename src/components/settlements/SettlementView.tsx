import React, { useState, useEffect } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { triggerHaptic } from '../../lib/haptics';
import { Settlement } from '../../types';
import { formatINR } from '../../lib/currency';
import { copyToClipboard } from '../../lib/clipboard';
import { shareOrDownloadHisabCard } from '../../lib/hisabCardGenerator';
import { settlementService } from '../../services/settlementService';
import { messengerService, ROOM_THREAD_ID } from '../../services/messengerService';
import { SettlementModal } from './SettlementModal';
import { ConfirmModal } from '../common/ConfirmModal';
import { PersonalStatementModal } from '../statements/PersonalStatementModal';
import { ClearHisabBoard } from '../dashboard/ClearHisabBoard';
import { SmartSettleCard } from './SmartSettleCard';
import { UPIQRCodeModal } from './UPIQRCodeModal';
import { WhatsAppReminderModal } from './WhatsAppReminderModal';
import { MemberAvatar } from '../common/MemberAvatar';
import { EmptyState } from '../common/EmptyState';
import { AllSettledCelebration } from '../common/AllSettledCelebration';
import { DebtRelation } from '../../types';
import {
  ArrowLeftRight,
  Plus,
  Calendar,
  CheckCircle,
  Edit2,
  Trash2,
  ArrowRight,
  BookOpen,
  Share2,
  ImageDown,
} from 'lucide-react';

interface Props {
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
  onNotifyUndo?: (msg: string, onUndo: () => Promise<void> | void) => void;
  onOpenFeedback?: () => void;
  quickActionNonce?: number;
}

export const SettlementView: React.FC<Props> = ({
  onNotifySuccess,
  onNotifyError,
  onNotifyUndo,
  onOpenFeedback,
  quickActionNonce,
}) => {
  const { room, roomId, settlements, members, financialSummary, isAdmin } = useRoom();
  const { currentUser, userProfile } = useAuth();
  const { isDark } = useTheme();
  const { language } = useLanguage();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSettlement, setEditingSettlement] = useState<Settlement | null>(null);
  const [deletingSettlement, setDeletingSettlement] = useState<Settlement | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [upiModalDebt, setUpiModalDebt] = useState<DebtRelation | null>(null);
  const [whatsappReminderDebt, setWhatsappReminderDebt] = useState<DebtRelation | null>(null);
  const [prefilledDebt, setPrefilledDebt] = useState<DebtRelation | null>(null);
  const [isPassbookOpen, setIsPassbookOpen] = useState(false);
  const [showSmartSettle, setShowSmartSettle] = useState(false);
  const [isSharingCard, setIsSharingCard] = useState(false);

  const handleOpenAdd = () => {
    triggerHaptic('medium');
    setEditingSettlement(null);
    setPrefilledDebt(null);
    setIsModalOpen(true);
  };

  useEffect(() => {
    if (quickActionNonce && room?.status !== 'closed') {
      handleOpenAdd();
    }
  }, [quickActionNonce, room?.status]);

  const handleQuickSettle = (debt: { fromUid: string; toUid: string; amountPaise: number }) => {
    triggerHaptic('medium');
    setPrefilledDebt({
      fromUid: debt.fromUid,
      fromName: members.find((m) => m.uid === debt.fromUid)?.name || 'Payer',
      toUid: debt.toUid,
      toName: members.find((m) => m.uid === debt.toUid)?.name || 'Receiver',
      amountPaise: debt.amountPaise,
    });
    setEditingSettlement(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (settlement: Settlement) => {
    triggerHaptic('light');
    setEditingSettlement(settlement);
    setIsModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!roomId || !deletingSettlement) return;
    if (!isAdmin) {
      onNotifyError('Only the Room Admin has permission to clear or delete settlements.');
      return;
    }
    triggerHaptic('heavy');
    setIsDeleting(true);
    const snapshot = { ...deletingSettlement };
    try {
      await settlementService.deleteSettlement(roomId, deletingSettlement.id);
      triggerHaptic('success');
      if (onNotifyUndo && currentUser) {
        onNotifyUndo('Settlement record removed', async () => {
          await settlementService.addSettlement(
            roomId,
            {
              fromUid: snapshot.fromUid,
              fromName: snapshot.fromName,
              toUid: snapshot.toUid,
              toName: snapshot.toName,
              amountPaise: snapshot.amountPaise,
              date: snapshot.date,
              note: snapshot.note,
            },
            currentUser.uid
          );
          onNotifySuccess('Settlement restored');
        });
      } else {
        onNotifySuccess('Settlement record cleared successfully');
      }
      setDeletingSettlement(null);
    } catch (err: any) {
      console.error('Delete settlement error:', err);
      triggerHaptic('error');
      onNotifyError(err.message || 'Failed to delete settlement');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleShareSettlements = async () => {
    triggerHaptic('light');
    if (settlements.length === 0) {
      onNotifyError('No settlements recorded yet to share');
      return;
    }

    const totalPaise = settlements.reduce((acc, curr) => acc + curr.amountPaise, 0);
    const lines = [
      `🔄 *ROOM SETTLEMENTS & CLEARANCES HISTORY*`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `🏠 *Room:* ${room?.name || 'Shared Living'}`,
      `💰 *Total Cleared Transfers:* ${formatINR(totalPaise)} (${settlements.length} payments)`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `📋 *RECENT PAYMENTS:*`,
      ...settlements.slice(0, 8).map(
        (s) => `• ${s.date}: *${s.fromName}* paid *${s.toName}* ${formatINR(s.amountPaise)}`
      ),
      settlements.length > 8 ? `...and ${settlements.length - 8} more payments` : '',
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `📲 *View live settlement passbook:*`,
      window.location.origin,
    ].filter(Boolean);

    const text = lines.join('\n');

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${room?.name || 'Room'} Settlements`,
          text: text,
        });
        triggerHaptic('success');
        onNotifySuccess('Settlements summary shared successfully!');
        return;
      } catch {
        // Fallback to copy
      }
    }

    const ok = await copyToClipboard(text);
    if (ok) {
      triggerHaptic('success');
      onNotifySuccess('Settlements summary copied to clipboard! You can paste in WhatsApp.');
    } else {
      onNotifyError('Could not copy to clipboard.');
    }
  };

  const handleShareHisabCard = async () => {
    if (isSharingCard) return;
    triggerHaptic('medium');
    setIsSharingCard(true);
    try {
      const monthLabel = new Date().toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric',
      });
      const result = await shareOrDownloadHisabCard({
        roomName: room?.name || 'Room Khata',
        monthLabel,
        totalExpensePaise: financialSummary.totalExpensePaise,
        totalSettledPaise: financialSummary.totalSettledPaise,
        totalPendingPaise: financialSummary.totalPendingPaise,
        memberBalances: financialSummary.memberBalances,
        debtRelations: financialSummary.debtRelations,
      });
      triggerHaptic('success');
      onNotifySuccess(
        result === 'shared'
          ? 'Monthly Hisab Card shared!'
          : 'Monthly Hisab Card image downloaded!'
      );
    } catch (err: any) {
      onNotifyError(err?.message || 'Could not generate Hisab card image.');
    } finally {
      setIsSharingCard(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-1">
        <div>
          <h2
            className={`text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2 ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            <span>{language === 'hi' ? 'सेटलमेंट व हिसाब' : 'Settlement History'}</span>
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full font-mono border ${
                isDark
                  ? 'bg-[#171E2B] text-emerald-400 border-white/[0.08]'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {settlements.length} {language === 'hi' ? 'ट्रांसफर' : 'Transfers'}
            </span>
          </h2>
          <p className={`text-xs sm:text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            {language === 'hi'
              ? 'साथियों के बीच न्यूनतम ट्रांसफर से हिसाब चुकता करें और UPI से भुगतान करें'
              : 'Recorded balance payments, smart settlement engine & direct UPI transfers'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => {
              triggerHaptic('light');
              setIsPassbookOpen(true);
            }}
            title="View In-App Digital Passbook"
            className={`ios-glass-tile flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
              isDark ? 'hover:bg-white/[0.08] text-slate-200' : 'hover:bg-white/85 text-slate-800'
            }`}
          >
            <BookOpen className="w-4 h-4 text-amber-500" />
            <span>{language === 'hi' ? 'पासबुक' : 'Passbook'}</span>
          </button>

          <button
            onClick={handleShareSettlements}
            title="Share Settlements Summary via WhatsApp or Copy"
            className={`ios-glass-tile flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
              isDark ? 'hover:bg-white/[0.08] text-emerald-400' : 'hover:bg-white/85 text-emerald-700'
            }`}
          >
            <Share2 className="w-4 h-4 text-emerald-500" />
            <span className="hidden sm:inline">{language === 'hi' ? 'शेयर' : 'Share'}</span>
          </button>

          <button
            type="button"
            onClick={handleShareHisabCard}
            disabled={isSharingCard}
            title="Download or Share Monthly Hisab PNG Card"
            className={`ios-glass-tile flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer active:scale-95 disabled:opacity-60 ${
              isDark ? 'hover:bg-white/[0.08] text-sky-300' : 'hover:bg-white/85 text-sky-700'
            }`}
          >
            <ImageDown className="w-4 h-4 text-sky-500" />
            <span>{isSharingCard ? 'Rendering...' : language === 'hi' ? 'हिसाब कार्ड' : 'Hisab Card'}</span>
          </button>

          {room?.status !== 'closed' && (
            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-white shadow-sm transition-all cursor-pointer active:scale-95 hover:brightness-110"
              style={{ background: 'var(--rk-gradient)' }}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>{language === 'hi' ? 'पेमेंट दर्ज करें' : 'Record Payment'}</span>
            </button>
          )}
        </div>
      </div>

      {/* All Clear Celebration when zero pending debts remain */}
      {members.length >= 2 &&
        financialSummary.totalExpensePaise > 0 &&
        financialSummary.debtRelations.length === 0 && (
          <AllSettledCelebration
            totalExpensePaise={financialSummary.totalExpensePaise}
            totalSettledPaise={financialSummary.totalSettledPaise}
            settlementCount={settlements.length}
            onShareCard={handleShareHisabCard}
            onOpenFeedback={onOpenFeedback}
          />
        )}

      {/* 1. Direct 1-on-1 Bilateral Hisab Board */}
      <ClearHisabBoard
        onQuickSettle={handleQuickSettle}
        onPayUPI={(debt) => setUpiModalDebt(debt)}
        onRemindWhatsApp={(debt) => setWhatsappReminderDebt(debt)}
      />

      {/* 2. Optional: Group Multi-Party Settlement Engine (Hidden by default to prevent confusion) */}
      <div className="ios-glass-card p-4 transition-all">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <p className={`text-xs sm:text-sm font-bold flex items-center gap-1.5 ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}>
              <span>💡 Optional: Smart Multi-Party Settlement Engine (Minimize Transfers)</span>
            </p>
            <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Calculates the optimal minimum number of cash transfers to settle all roommate accounts
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setShowSmartSettle((prev) => !prev);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              showSmartSettle
                ? 'bg-emerald-600 text-white border-emerald-500'
                : isDark
                ? 'bg-[#171E2B] text-slate-300 border-white/[0.08] hover:text-white'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            {showSmartSettle ? 'Hide Smart Plan ✕' : 'View Smart Plan ➔'}
          </button>
        </div>

        {showSmartSettle && (
          <div className="mt-4 pt-4 border-t border-inherit/20 animate-fade-in">
            <SmartSettleCard
              onQuickSettle={handleQuickSettle}
              onPayUPI={(tx) => {
                setUpiModalDebt({
                  fromUid: tx.fromUid,
                  fromName: tx.fromUid === currentUser?.uid ? 'You' : members.find((m) => m.uid === tx.fromUid)?.name || 'Roommate',
                  toUid: tx.toUid,
                  toName: tx.toName,
                  amountPaise: tx.amountPaise,
                });
              }}
              onNotifySuccess={onNotifySuccess}
              onNotifyError={onNotifyError}
            />
          </div>
        )}
      </div>

      {/* 3. Completed Settlement History Header */}
      <div className="pt-2">
        <h3
          className={`text-base sm:text-lg font-black tracking-tight flex items-center gap-2 ${
            isDark ? 'text-white' : 'text-slate-900'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4 text-emerald-500" />
          <span>{language === 'hi' ? 'पूर्ण हुए भुगतानों का इतिहास' : 'Completed Payments History'}</span>
        </h3>
      </div>

      {/* Settlement List */}
      <div className="space-y-3">
        {settlements.length === 0 ? (
          <EmptyState
            variant="settlements"
            title={language === 'hi' ? 'अभी तक कोई सेटलमेंट दर्ज नहीं है' : 'No settlements recorded yet'}
            description={
              language === 'hi'
                ? 'जब भी कोई साथी किसी अन्य साथी को बकाया पैसे चुकाए, ऊपर दिए गए बटन या स्मार्ट सेटल से 1-क्लिक में दर्ज करें।'
                : 'When a member pays their share to another roommate, record the transfer or use Smart Settle above.'
            }
            actionLabel={
              room?.status !== 'closed'
                ? language === 'hi'
                  ? 'भुगतान दर्ज करें'
                  : 'Record Settlement'
                : undefined
            }
            onAction={
              room?.status !== 'closed'
                ? () => {
                    triggerHaptic('medium');
                    setPrefilledDebt(null);
                    setIsModalOpen(true);
                  }
                : undefined
            }
          />
        ) : (
          settlements.map((settlement) => {
            const canEdit =
              (isAdmin || settlement.createdByUid === currentUser?.uid) && room?.status !== 'closed';
            const canDelete = isAdmin && room?.status !== 'closed';

            return (
              <div
                key={settlement.id}
                className="ios-glass-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all"
              >
                {/* Left: Transfer info */}
                <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                  <div
                    className={`p-3 rounded-2xl shrink-0 mt-0.5 sm:mt-0 border ${
                      isDark
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    <CheckCircle className="w-5 h-5" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap text-sm sm:text-base">
                      {(() => {
                        const fromMember = members.find((m) => m.uid === settlement.fromUid);
                        const toMember = members.find((m) => m.uid === settlement.toUid);
                        return (
                          <>
                            <div className="flex items-center gap-1.5">
                              <MemberAvatar
                                name={settlement.fromName}
                                photoURL={fromMember?.photoURL}
                                size="xs"
                              />
                              <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                {settlement.fromName}
                              </span>
                            </div>

                            <span className="text-slate-400 flex items-center">
                              <ArrowRight className="w-4 h-4 text-emerald-500" />
                            </span>

                            <div className="flex items-center gap-1.5">
                              <MemberAvatar
                                name={settlement.toName}
                                photoURL={toMember?.photoURL}
                                size="xs"
                              />
                              <span className="font-bold text-emerald-500">{settlement.toName}</span>
                            </div>
                          </>
                        );
                      })()}
                      {(() => {
                        const isFromMe = settlement.fromUid === currentUser?.uid;
                        const isToMe = settlement.toUid === currentUser?.uid;
                        if (isFromMe) {
                          return (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              आपने चुकाए (बकाया कम हुआ)
                            </span>
                          );
                        } else if (isToMe) {
                          return (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                              आपको मिले (बकाया कम हुआ)
                            </span>
                          );
                        }
                        return null;
                      })()}
                    </div>

                    <div className="flex items-center gap-3 mt-1 text-xs text-slate-400 flex-wrap">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(settlement.date).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                      {settlement.note && (
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] truncate max-w-[200px] ${
                            isDark
                              ? 'bg-slate-800 text-slate-300 border-slate-700'
                              : 'bg-blue-50 text-blue-800 border-blue-200'
                          }`}
                        >
                          {settlement.note}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Amount & Controls */}
                <div className="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-t-0 pt-3 sm:pt-0 border-inherit/10 shrink-0">
                  <span className="text-xl sm:text-2xl font-black text-emerald-500 font-mono">
                    {formatINR(settlement.amountPaise)}
                  </span>

                  <div className="flex items-center gap-1">
                    {canEdit && (
                      <button
                        onClick={() => handleOpenEdit(settlement)}
                        className={`p-2 rounded-xl transition-colors cursor-pointer ${
                          isDark
                            ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                            : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                        title="Edit Settlement"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        onClick={() => {
                          triggerHaptic('medium');
                          setDeletingSettlement(settlement);
                        }}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Admin: Clear Settlement Record"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Settlement Modal */}
      <SettlementModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setPrefilledDebt(null);
        }}
        prefill={prefilledDebt}
        editingSettlement={editingSettlement}
        onSuccess={(msg) => onNotifySuccess(msg)}
        onError={(err) => onNotifyError(err)}
      />

      {/* Delete Confirmation Modal (Admin only) */}
      <ConfirmModal
        isOpen={Boolean(deletingSettlement)}
        title={language === 'hi' ? 'पेमेंट रिकॉर्ड मिटाएं?' : 'Admin: Clear Settlement Record?'}
        message={`Are you sure you want to clear this recorded payment of ₹${
          deletingSettlement ? (deletingSettlement.amountPaise / 100).toFixed(2) : 0
        } from ${deletingSettlement?.fromName} to ${deletingSettlement?.toName}? This action is restricted to the Room Admin.`}
        confirmText="Clear Payment Record"
        isDestructive={true}
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingSettlement(null)}
      />

      {/* Dynamic UPI Payment Modal */}
      {upiModalDebt && (
        <UPIQRCodeModal
          isOpen={Boolean(upiModalDebt)}
          onClose={() => setUpiModalDebt(null)}
          payeeName={upiModalDebt.toName}
          payeeUpiId={members.find((m) => m.uid === upiModalDebt.toUid)?.upiId}
          amountPaise={upiModalDebt.amountPaise}
          onRecordSettlement={() => {
            handleQuickSettle(upiModalDebt);
            setUpiModalDebt(null);
          }}
          onMarkPaidAndNotify={async () => {
            if (!roomId || !currentUser || !upiModalDebt) return;
            try {
              const now = new Date();
              const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
                2,
                '0'
              )}-${String(now.getDate()).padStart(2, '0')}`;
              await settlementService.addSettlement(
                roomId,
                {
                  fromUid: upiModalDebt.fromUid,
                  fromName: upiModalDebt.fromName,
                  toUid: upiModalDebt.toUid,
                  toName: upiModalDebt.toName,
                  amountPaise: upiModalDebt.amountPaise,
                  date: today,
                  note: 'Paid via Smart UPI',
                },
                currentUser.uid
              );
              await messengerService.sendTextMessage(roomId, {
                threadId: ROOM_THREAD_ID,
                senderUid: currentUser.uid,
                senderName: userProfile?.name || currentUser.displayName || 'Roommate',
                senderPhotoURL: userProfile?.photoURL || currentUser.photoURL || undefined,
                text: `✅ ${upiModalDebt.fromName} paid ${formatINR(upiModalDebt.amountPaise)} to ${upiModalDebt.toName} via UPI — recorded & notified!`,
              });
              triggerHaptic('success');
              onNotifySuccess('Payment recorded & notified in Room Chat!');
            } catch (err: any) {
              console.error('Mark paid & notify error:', err);
              onNotifyError(err?.message || 'Failed to record payment');
            }
          }}
        />
      )}

      {/* WhatsApp Payment Reminder Modal */}
      {whatsappReminderDebt && (
        <WhatsAppReminderModal
          isOpen={Boolean(whatsappReminderDebt)}
          onClose={() => setWhatsappReminderDebt(null)}
          debtorName={whatsappReminderDebt.fromName}
          creditorName={whatsappReminderDebt.toName}
          amountPaise={whatsappReminderDebt.amountPaise}
          creditorUpiId={members.find((m) => m.uid === whatsappReminderDebt.toUid)?.upiId}
          roomName={room?.name || 'Shared Room'}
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
