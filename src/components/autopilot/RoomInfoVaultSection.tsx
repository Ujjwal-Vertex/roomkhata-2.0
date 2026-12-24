import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { useTheme } from '../../context/ThemeContext';
import { roomInfoService } from '../../services/roomInfoService';
import { copyToClipboard } from '../../lib/clipboard';
import { triggerHaptic } from '../../lib/haptics';
import type { RoomInfoCard, RoomInfoCategory } from '../../types';
import {
  Wifi,
  PhoneCall,
  Zap,
  Flame,
  ShieldAlert,
  Info,
  Plus,
  Trash2,
  Copy,
  Check,
  Eye,
  EyeOff,
} from 'lucide-react';

interface Props {
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (err: string) => void;
}

const INFO_META: Record<
  RoomInfoCategory,
  { label: string; icon: React.ComponentType<{ className?: string }>; tone: string; placeholder: string }
> = {
  wifi: {
    label: 'Wi-Fi',
    icon: Wifi,
    tone: 'bg-sky-500/15 text-sky-500',
    placeholder: 'Wi-Fi Password',
  },
  landlord: {
    label: 'Landlord',
    icon: PhoneCall,
    tone: 'bg-emerald-500/15 text-emerald-500',
    placeholder: 'Phone Number (e.g. +91 98765...)',
  },
  electricity: {
    label: 'Electricity',
    icon: Zap,
    tone: 'bg-amber-500/15 text-amber-500',
    placeholder: 'Meter / Consumer ID',
  },
  gas: {
    label: 'LPG Gas',
    icon: Flame,
    tone: 'bg-orange-500/15 text-orange-500',
    placeholder: 'Booking ID / Agency Phone',
  },
  emergency: {
    label: 'Emergency',
    icon: ShieldAlert,
    tone: 'bg-rose-500/15 text-rose-500',
    placeholder: 'Contact Number',
  },
  other: {
    label: 'Info',
    icon: Info,
    tone: 'bg-violet-500/15 text-violet-500',
    placeholder: 'Details / Code',
  },
};

const QUICK_PRESETS: Array<{ category: RoomInfoCategory; label: string; isSecret?: boolean }> = [
  { category: 'wifi', label: 'Room Wi-Fi Password', isSecret: true },
  { category: 'landlord', label: 'Landlord Phone' },
  { category: 'electricity', label: 'Electricity Meter ID' },
  { category: 'gas', label: 'LPG Gas Booking ID' },
];

export const RoomInfoVaultSection: React.FC<Props> = ({ onNotifySuccess, onNotifyError }) => {
  const { currentUser } = useAuth();
  const { roomId } = useRoom();
  const { isDark } = useTheme();

  const [cards, setCards] = useState<RoomInfoCard[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [category, setCategory] = useState<RoomInfoCategory>('wifi');
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const [secondaryValue, setSecondaryValue] = useState('');
  const [isSecret, setIsSecret] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser?.uid || !roomId) {
      setCards([]);
      return;
    }
    return roomInfoService.subscribeCards(roomId, setCards);
  }, [currentUser?.uid, roomId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId || !currentUser || !label.trim() || !value.trim()) return;
    triggerHaptic('medium');
    try {
      await roomInfoService.addCard(
        roomId,
        {
          category,
          label,
          value,
          secondaryValue,
          isSecret,
        },
        currentUser.uid
      );
      setLabel('');
      setValue('');
      setSecondaryValue('');
      setIsSecret(false);
      setShowAdd(false);
      onNotifySuccess('Saved to Room Info Vault!');
    } catch (err: unknown) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to save info card.');
    }
  };

  const handleCopy = async (card: RoomInfoCard) => {
    triggerHaptic('light');
    const ok = await copyToClipboard(card.value);
    if (ok) {
      setCopiedId(card.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === card.id ? null : prev)), 1800);
      onNotifySuccess(`Copied "${card.label}"!`);
    }
  };

  const isPhoneLike = (val: string) => /^[+\d][\d\s-]{6,}$/.test(val.trim());

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold">Room Info Quick Cards</h3>
          <p className="text-[11px] opacity-65">
            Shared with all roommates — Wi-Fi, landlord, meter &amp; gas IDs
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((p) => !p)}
          className="min-h-[38px] px-3.5 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          style={{ background: 'var(--rk-gradient)' }}
        >
          <Plus className="w-4 h-4" />
          <span>{showAdd ? 'Close' : 'Add Card'}</span>
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleSave}
          className={`rounded-[24px] border p-4 space-y-3 animate-fade-in ${
            isDark ? 'bg-white/[0.04] border-white/12' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setCategory(p.category);
                  setLabel(p.label);
                  setIsSecret(Boolean(p.isSecret));
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  label === p.label
                    ? 'text-white border-transparent'
                    : isDark
                    ? 'bg-white/5 border-white/10 text-slate-300'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
                style={label === p.label ? { background: 'var(--rk-gradient)' } : undefined}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as RoomInfoCategory)}
              className={`h-10 px-3 rounded-xl text-xs border ${
                isDark
                  ? 'bg-black/30 border-white/15 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            >
              {(Object.keys(INFO_META) as RoomInfoCategory[]).map((k) => (
                <option key={k} value={k}>
                  {INFO_META[k].label}
                </option>
              ))}
            </select>

            <input
              type="text"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Title (e.g. Room Wi-Fi, Landlord Uncle)"
              className={`h-10 px-3 rounded-xl text-xs border focus:outline-none ${
                isDark
                  ? 'bg-black/30 border-white/15 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />

            <input
              type="text"
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={INFO_META[category].placeholder}
              className={`h-10 px-3 rounded-xl text-xs font-mono border focus:outline-none ${
                isDark
                  ? 'bg-black/30 border-white/15 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />

            <input
              type="text"
              value={secondaryValue}
              onChange={(e) => setSecondaryValue(e.target.value)}
              placeholder="Optional note / Wi-Fi name / name"
              className={`h-10 px-3 rounded-xl text-xs border focus:outline-none ${
                isDark
                  ? 'bg-black/30 border-white/15 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isSecret}
                onChange={(e) => setIsSecret(e.target.checked)}
                className="w-4 h-4 rounded"
                style={{ accentColor: 'var(--rk-accent)' }}
              />
              <span>Hide value by default (like Wi-Fi password)</span>
            </label>

            <button
              type="submit"
              className="min-h-[38px] px-4 rounded-xl text-white text-xs font-bold cursor-pointer"
              style={{ background: 'var(--rk-gradient)' }}
            >
              Save Card
            </button>
          </div>
        </form>
      )}

      {cards.length === 0 ? (
        <div
          className={`rounded-[24px] border p-8 text-center text-xs opacity-75 ${
            isDark ? 'bg-white/[0.03] border-white/10' : 'bg-white/75 border-slate-200'
          }`}
        >
          No quick cards yet. Add your Wi-Fi password, landlord phone, electricity meter ID, or LPG booking number!
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {cards.map((card) => {
            const meta = INFO_META[card.category] || INFO_META.other;
            const Icon = meta.icon;
            const revealed = !card.isSecret || Boolean(revealedIds[card.id]);
            const canCall = isPhoneLike(card.value);

            return (
              <div
                key={card.id}
                className={`rounded-[22px] border p-4 flex flex-col justify-between gap-3 ${
                  isDark ? 'bg-white/[0.04] border-white/12' : 'bg-white/90 border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${meta.tone}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold opacity-60">{meta.label}</p>
                      <h4 className="text-xs sm:text-sm font-extrabold truncate">{card.label}</h4>
                      <p className="text-xs font-mono font-bold mt-1 break-all select-all">
                        {revealed ? card.value : '••••••••••'}
                      </p>
                      {card.secondaryValue && (
                        <p className="text-[11px] opacity-70 mt-0.5 truncate">{card.secondaryValue}</p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (roomId) void roomInfoService.deleteCard(roomId, card.id);
                    }}
                    aria-label="Delete info card"
                    className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-black/5 dark:border-white/10">
                  {card.isSecret && (
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedIds((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                      }
                      className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                        isDark ? 'bg-white/8 hover:bg-white/14' : 'bg-slate-100 hover:bg-slate-200'
                      }`}
                    >
                      {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{revealed ? 'Hide' : 'Show'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopy(card)}
                    className="min-h-[34px] px-3 rounded-xl text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    style={{ background: 'var(--rk-gradient)' }}
                  >
                    {copiedId === card.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === card.id ? 'Copied' : 'Copy'}</span>
                  </button>

                  {canCall && (
                    <a
                      href={`tel:${card.value.replace(/\s+/g, '')}`}
                      className="min-h-[34px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Call</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
