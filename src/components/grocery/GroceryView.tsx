import React, { useState, useEffect } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { triggerHaptic } from '../../lib/haptics';
import { groceryService } from '../../services/groceryService';
import { GroceryItem, GroceryCategory } from '../../types';
import { formatINR } from '../../lib/currency';
import {
  ShoppingCart,
  Plus,
  CheckCircle2,
  Circle,
  Edit2,
  Trash2,
  Receipt,
  Sparkles,
  X,
  Package,
  Search,
  Zap,
} from 'lucide-react';
import { SwipeableRow } from '../common/SwipeableRow';

const CATEGORIES: { id: GroceryCategory; labelEn: string; labelHi: string; icon: string }[] = [
  { id: 'Ration', labelEn: 'Ration & Staples', labelHi: 'अनाज व मुख्य राशन', icon: '🍚' },
  { id: 'Vegetables', labelEn: 'Vegetables & Fruits', labelHi: 'सब्जी व फल', icon: '🥦' },
  { id: 'Dairy', labelEn: 'Milk & Dairy', labelHi: 'दूध व डेयरी', icon: '🥛' },
  { id: 'Cleaning', labelEn: 'Cleaning & Wash', labelHi: 'सफाई व सर्फ', icon: '🧼' },
  { id: 'Spices', labelEn: 'Spices & Oil', labelHi: 'मसाले व तेल', icon: '🌶️' },
  { id: 'Other', labelEn: 'Miscellaneous', labelHi: 'अन्य सामान', icon: '📦' },
];

const QUICK_PRESETS = [
  { name: 'Aata (Wheat Flour)', quantity: '10 kg', category: 'Ration' as GroceryCategory, icon: '🌾' },
  { name: 'Mustard Oil (Sarson Tel)', quantity: '2 L', category: 'Ration' as GroceryCategory, icon: '🛢️' },
  { name: 'Basmati Chawal (Rice)', quantity: '5 kg', category: 'Ration' as GroceryCategory, icon: '🍚' },
  { name: 'Milk (Doodh)', quantity: '1 L', category: 'Dairy' as GroceryCategory, icon: '🥛' },
  { name: 'Chai Patti (Tea)', quantity: '250 g', category: 'Ration' as GroceryCategory, icon: '☕' },
  { name: 'Sugar (Cheeni)', quantity: '1 kg', category: 'Ration' as GroceryCategory, icon: '🍬' },
  { name: 'Onion (Pyaz)', quantity: '2 kg', category: 'Vegetables' as GroceryCategory, icon: '🧅' },
  { name: 'Potato (Aaloo)', quantity: '2 kg', category: 'Vegetables' as GroceryCategory, icon: '🥔' },
  { name: 'Toor / Moong Dal', quantity: '1 kg', category: 'Ration' as GroceryCategory, icon: '🥣' },
  { name: 'Dishwash Gel / Vim Bar', quantity: '1 pc', category: 'Cleaning' as GroceryCategory, icon: '🧼' },
  { name: 'Washing Powder (Surf)', quantity: '1 kg', category: 'Cleaning' as GroceryCategory, icon: '🫧' },
  { name: 'Namak & Masale Pack', quantity: '1 Pack', category: 'Spices' as GroceryCategory, icon: '🧂' },
];

const STARTER_PACKS = [
  {
    id: 'kitchen_staples',
    titleEn: 'Kitchen Staples Kit',
    titleHi: 'किचन स्टेपल्स किट',
    subtitleEn: 'Aata 10kg, Oil 2L, Rice 5kg, Dal 1kg',
    subtitleHi: 'आटा 10kg, तेल 2L, चावल 5kg, दाल 1kg',
    icon: '🍚',
    items: [
      { name: 'Aata (Flour)', quantity: '10 kg', category: 'Ration' as GroceryCategory },
      { name: 'Cooking Oil (Mustard/Refined)', quantity: '2 L', category: 'Ration' as GroceryCategory },
      { name: 'Rice / Chawal', quantity: '5 kg', category: 'Ration' as GroceryCategory },
      { name: 'Dal (Moong/Arhar)', quantity: '1 kg', category: 'Ration' as GroceryCategory },
    ],
  },
  {
    id: 'daily_breakfast',
    titleEn: 'Daily Tea & Breakfast',
    titleHi: 'रोजाना चाय-नाश्ता किट',
    subtitleEn: 'Chai Patti, Cheeni, Milk, Biscuits',
    subtitleHi: 'चाय पत्ती, चीनी, दूध, बिस्कुट',
    icon: '☕',
    items: [
      { name: 'Chai Patti (Tea)', quantity: '500 g', category: 'Ration' as GroceryCategory },
      { name: 'Sugar / Cheeni', quantity: '1 kg', category: 'Ration' as GroceryCategory },
      { name: 'Milk / Doodh', quantity: '1 L', category: 'Dairy' as GroceryCategory },
      { name: 'Toast / Biscuits Pack', quantity: '2 Pack', category: 'Ration' as GroceryCategory },
    ],
  },
  {
    id: 'veggies_spices',
    titleEn: 'Sabzi & Masala Kit',
    titleHi: 'सब्जी व मसाले किट',
    subtitleEn: 'Aaloo, Pyaz, Tamatar, Masale',
    subtitleHi: 'आलू, प्याज, टमाटर, मसाले पैक',
    icon: '🥦',
    items: [
      { name: 'Potato (Aaloo)', quantity: '2 kg', category: 'Vegetables' as GroceryCategory },
      { name: 'Onion (Pyaz)', quantity: '2 kg', category: 'Vegetables' as GroceryCategory },
      { name: 'Tomato (Tamatar)', quantity: '1 kg', category: 'Vegetables' as GroceryCategory },
      { name: 'Masale & Namak Pack', quantity: '1 Pack', category: 'Spices' as GroceryCategory },
    ],
  },
  {
    id: 'room_cleaning',
    titleEn: 'Room Cleaning & Hygiene',
    titleHi: 'कमरे की सफाई व स्वच्छता',
    subtitleEn: 'Vim Bar, Surf, Cleaner',
    subtitleHi: 'विम बार, सर्फ, टॉयलेट क्लीनर',
    icon: '🧼',
    items: [
      { name: 'Dishwash Soap / Vim Gel', quantity: '1 pc', category: 'Cleaning' as GroceryCategory },
      { name: 'Surf / Detergent Powder', quantity: '1 kg', category: 'Cleaning' as GroceryCategory },
      { name: 'Toilet / Floor Cleaner', quantity: '1 pc', category: 'Cleaning' as GroceryCategory },
      { name: 'Odonil / Room Freshner', quantity: '1 pc', category: 'Cleaning' as GroceryCategory },
    ],
  },
];

interface Props {
  onNotifySuccess?: (msg: string) => void;
  onNotifyError?: (msg: string) => void;
  onNotifyUndo?: (msg: string, onUndo: () => void) => void;
  quickActionNonce?: number;
}

export const GroceryView: React.FC<Props> = ({
  onNotifySuccess,
  onNotifyError,
  onNotifyUndo,
  quickActionNonce,
}) => {
  const { roomId, members } = useRoom();
  const { currentUser, userProfile } = useAuth();
  const { isDark } = useTheme();
  const { t, language } = useLanguage();

  const [items, setItems] = useState<GroceryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'bought'>('pending');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSeedingKit, setIsSeedingKit] = useState(false);

  // Add / Edit Item Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItem, setEditingItem] = useState<GroceryItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemQuantity, setItemQuantity] = useState('');
  const [itemCategory, setItemCategory] = useState<GroceryCategory>('Ration');
  const [submitting, setSubmitting] = useState(false);

  // Convert to expense modal
  const [convertingItem, setConvertingItem] = useState<GroceryItem | null>(null);
  const [expenseAmount, setExpenseAmount] = useState('');
  const [paidByUid, setPaidByUid] = useState(currentUser?.uid || '');
  const [convertingLoading, setConvertingLoading] = useState(false);

  useEffect(() => {
    if (quickActionNonce) {
      setEditingItem(null);
      setItemName('');
      setItemQuantity('');
      setItemCategory('Ration');
      setShowAddModal(true);
    }
  }, [quickActionNonce]);

  // Real-time subscription to groceries
  useEffect(() => {
    if (!roomId) return;
    setLoading(true);
    const unsubscribe = groceryService.subscribeGroceries(
      roomId,
      (fetched) => {
        setItems(fetched);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsubscribe();
  }, [roomId]);

  const handleOpenAddModal = () => {
    triggerHaptic('medium');
    setEditingItem(null);
    setItemName('');
    setItemQuantity('');
    setItemCategory('Ration');
    setShowAddModal(true);
  };

  const handleOpenEditModal = (item: GroceryItem) => {
    triggerHaptic('medium');
    setEditingItem(item);
    setItemName(item.name);
    setItemQuantity(item.quantity || '');
    setItemCategory(item.category || 'Ration');
    setShowAddModal(true);
  };

  const handleCloseItemModal = () => {
    setShowAddModal(false);
    setEditingItem(null);
  };

  // Handle Add or Edit Item
  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId || !currentUser || !itemName.trim()) return;

    triggerHaptic('medium');
    setSubmitting(true);
    try {
      if (editingItem) {
        await groceryService.updateGroceryItem(roomId, editingItem.id, {
          name: itemName,
          quantity: itemQuantity,
          category: itemCategory,
        });
        triggerHaptic('success');
        if (onNotifySuccess) {
          onNotifySuccess(
            language === 'hi'
              ? `"${itemName.trim()}" अपडेट हो गया!`
              : `Updated "${itemName.trim()}"!`
          );
        }
      } else {
        const myName = userProfile?.name || currentUser.displayName || 'Member';
        await groceryService.addGroceryItem(roomId, {
          name: itemName,
          quantity: itemQuantity,
          category: itemCategory,
          addedByUid: currentUser.uid,
          addedByName: myName,
        });
        triggerHaptic('success');
        if (onNotifySuccess) {
          onNotifySuccess(
            language === 'hi'
              ? `राशन सूची में "${itemName.trim()}" जुड़ गया!`
              : `Added "${itemName.trim()}" to Grocery Checklist!`
          );
        }
      }

      setItemName('');
      setItemQuantity('');
      setEditingItem(null);
      setShowAddModal(false);
    } catch (err: any) {
      console.error('Failed to save grocery item:', err);
      triggerHaptic('error');
      if (onNotifyError) {
        onNotifyError(editingItem ? 'Failed to update item.' : 'Failed to add item.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Quick Preset Add
  const handleAddPreset = async (preset: (typeof QUICK_PRESETS)[0]) => {
    if (!roomId || !currentUser) return;
    triggerHaptic('light');
    const myName = userProfile?.name || currentUser.displayName || 'Member';
    try {
      await groceryService.addGroceryItem(roomId, {
        name: preset.name,
        quantity: preset.quantity,
        category: preset.category,
        addedByUid: currentUser.uid,
        addedByName: myName,
      });
      triggerHaptic('success');
      if (onNotifySuccess) {
        onNotifySuccess(
          language === 'hi'
            ? `"${preset.name}" राशन में जुड़ गया!`
            : `Added "${preset.name}" to Grocery list!`
        );
      }
    } catch (err) {
      console.error(err);
      triggerHaptic('error');
      if (onNotifyError) onNotifyError('Failed to add preset.');
    }
  };

  // Batch Load Starter Pack
  const handleLoadStarterPack = async (packItems: Array<{ name: string; quantity: string; category: GroceryCategory }>) => {
    if (!roomId || !currentUser) return;
    triggerHaptic('medium');
    setIsSeedingKit(true);
    try {
      const myName = userProfile?.name || currentUser.displayName || 'Member';
      const payload = packItems.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        category: item.category,
        addedByUid: currentUser.uid,
        addedByName: myName,
      }));

      await groceryService.addMultipleGroceryItems(roomId, payload);
      triggerHaptic('success');
      if (onNotifySuccess) {
        onNotifySuccess(
          language === 'hi'
            ? `${packItems.length} जरूरी राशन सामान सूची में जुड़ गए!`
            : `Added ${packItems.length} starter essentials to Grocery list!`
        );
      }
    } catch (err) {
      console.error('Failed to load starter pack:', err);
      triggerHaptic('error');
      if (onNotifyError) onNotifyError('Failed to load starter pack.');
    } finally {
      setIsSeedingKit(false);
    }
  };

  const handleLoadFullStarterKit = async () => {
    const fullKit = QUICK_PRESETS.slice(0, 10);
    await handleLoadStarterPack(fullKit);
  };

  // Quick toggle status
  const handleToggle = async (item: GroceryItem) => {
    if (!roomId || !currentUser) return;
    const newStatus = item.status === 'pending' ? 'bought' : 'pending';

    if (newStatus === 'bought') {
      triggerHaptic('selection');
      setConvertingItem(item);
      setPaidByUid(currentUser.uid);
      setExpenseAmount('');
    } else {
      triggerHaptic('light');
      await groceryService.toggleGroceryStatus(roomId, item.id, 'pending');
    }
  };

  // Convert to Khata Expense
  const handleConvertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId || !convertingItem) return;

    const amountNum = parseFloat(expenseAmount);
    if (isNaN(amountNum) || amountNum <= 0) return;

    triggerHaptic('medium');
    setConvertingLoading(true);
    try {
      const amountPaise = Math.round(amountNum * 100);
      const payer = members.find((m) => m.uid === paidByUid);
      const payerName = payer ? payer.name : 'Member';

      const activeMembers = members.filter((m) => m.role !== undefined);
      const splitBetween = activeMembers.map((m) => m.uid);
      const count = splitBetween.length;
      const baseShare = Math.floor(amountPaise / count);
      const remainder = amountPaise % count;

      const splitDetails = activeMembers.map((m, idx) => ({
        uid: m.uid,
        name: m.name,
        sharePaise: baseShare + (idx < remainder ? 1 : 0),
      }));

      await groceryService.convertGroceryToExpense(
        roomId,
        convertingItem,
        amountPaise,
        paidByUid,
        payerName,
        splitBetween,
        splitDetails
      );

      triggerHaptic('success');
      setConvertingItem(null);
      setExpenseAmount('');
      if (onNotifySuccess) {
        onNotifySuccess(
          language === 'hi'
            ? `"${convertingItem.name}" का बिल ${formatINR(amountPaise)} रूम खाते में जुड़ गया!`
            : `Added ${formatINR(amountPaise)} for "${convertingItem.name}" to Room Expenses!`
        );
      }
    } catch (err) {
      console.error('Convert to expense error:', err);
      triggerHaptic('error');
      if (onNotifyError) onNotifyError('Failed to convert to expense.');
    } finally {
      setConvertingLoading(false);
    }
  };

  // Delete Item with optional Undo restore
  const handleDelete = async (itemId: string, name: string) => {
    if (!roomId) return;
    const deletedItem = items.find((i) => i.id === itemId);
    triggerHaptic('heavy');
    try {
      await groceryService.deleteGroceryItem(roomId, itemId);
      const label = language === 'hi' ? `"${name}" हटा दिया गया` : `Removed "${name}"`;
      if (onNotifyUndo && deletedItem) {
        onNotifyUndo(label, () => {
          groceryService
            .addGroceryItem(roomId, {
              name: deletedItem.name,
              quantity: deletedItem.quantity,
              category: deletedItem.category,
              addedByUid: deletedItem.addedByUid || currentUser?.uid || '',
              addedByName: deletedItem.addedByName || userProfile?.name || 'Member',
            })
            .then(() => {
              triggerHaptic('success');
              onNotifySuccess?.(
                language === 'hi' ? `"${deletedItem.name}" वापस जुड़ गया` : `Restored "${deletedItem.name}"`
              );
            })
            .catch(() => {
              onNotifyError?.('Could not restore item.');
            });
        });
      } else if (onNotifySuccess) {
        onNotifySuccess(label);
      }
    } catch (err) {
      console.error(err);
      triggerHaptic('error');
      if (onNotifyError) onNotifyError('Failed to delete item.');
    }
  };

  const filteredItems = items.filter((item) => {
    if (filterStatus !== 'all' && item.status !== filterStatus) return false;
    if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        (item.quantity && item.quantity.toLowerCase().includes(q)) ||
        item.category.toLowerCase().includes(q) ||
        item.addedByName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const pendingCount = items.filter((i) => i.status === 'pending').length;
  const boughtCount = items.filter((i) => i.status === 'bought').length;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="ios-glass-card relative p-5 sm:p-6 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-emerald-600 text-white shadow-sm">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`text-[10px] sm:text-[11px] font-bold uppercase tracking-wider ${
                    isDark ? 'text-emerald-400' : 'text-emerald-700'
                  }`}
                >
                  {language === 'hi' ? 'राशन चेकलिस्ट' : 'RATION CHECKLIST'}
                </span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-mono font-semibold border ${
                    isDark
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {pendingCount} {t('grocery.pending')}
                </span>
              </div>
              <h2
                className={`text-xl sm:text-2xl font-black tracking-tight mt-0.5 ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                {t('grocery.title')}
              </h2>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {t('grocery.subtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleOpenAddModal}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-all active:scale-95 cursor-pointer shrink-0 text-white bg-[#143D2E] hover:bg-[#1B523E] dark:bg-[#278A5B] dark:hover:bg-[#2FA16B]"
            >
              <Plus className="w-4 h-4" />
              <span>{t('grocery.addItem')}</span>
            </button>
          </div>
        </div>

        {/* Quick Add Presets Bar (Always Accessible at top) */}
        <div
          className={`mt-5 pt-4 border-t ${
            isDark ? 'border-white/[0.06]' : 'border-slate-200/70'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span
              className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${
                isDark ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>{language === 'hi' ? '1-टैप तुरंत जोड़ें (अक्सर उपयोग होने वाला राशन):' : '1-Tap Quick Add (Bachelor Staples):'}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset.name}
                onClick={() => handleAddPreset(preset)}
                className={`whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 ${
                  isDark
                    ? 'bg-[#171E2B] hover:bg-white/[0.08] text-slate-200 border-white/[0.08]'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                }`}
              >
                <span>{preset.icon}</span>
                <span>{preset.name}</span>
                <span
                  className={`text-[10px] font-mono ${
                    isDark ? 'text-emerald-400' : 'text-emerald-700 font-bold'
                  }`}
                >
                  ({preset.quantity})
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Starter Kits Hub (When List is Empty) */}
      {items.length === 0 && !loading && (
        <div className="ios-glass-card p-6 sm:p-8 text-center relative transition-colors">
          <div className="max-w-xl mx-auto space-y-3">
            <div
              className={`w-14 h-14 rounded-2xl border flex items-center justify-center mx-auto ${
                isDark
                  ? 'bg-[#171E2B] border-white/[0.08] text-amber-400'
                  : 'bg-amber-50 border-amber-200 text-amber-600'
              }`}
            >
              <Package className="w-7 h-7" />
            </div>

            <h3
              className={`text-xl font-black tracking-tight ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              {t('grocery.emptyTitle')}
            </h3>
            <p className={`text-xs sm:text-sm leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {t('grocery.emptySubtitle')}
            </p>

            <div className="pt-2">
              <button
                onClick={handleLoadFullStarterKit}
                disabled={isSeedingKit}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <Zap className="w-4 h-4 text-amber-200" />
                <span>
                  {isSeedingKit
                    ? language === 'hi' ? 'राशन लोड हो रहा है...' : 'Loading Essentials...'
                    : t('grocery.load10Kit')}
                </span>
              </button>
            </div>
          </div>

          {/* 4 Categorized Starter Packs */}
          <div
            className={`mt-8 pt-6 border-t ${
              isDark ? 'border-white/[0.06]' : 'border-slate-200/70'
            }`}
          >
            <p
              className={`text-xs font-bold uppercase tracking-wider mb-4 ${
                isDark ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              {language === 'hi' ? 'या श्रेणी अनुसार स्टार्टर पैक चुनें:' : 'Or Choose a Specific Category Starter Pack:'}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {STARTER_PACKS.map((pack) => (
                <div
                  key={pack.id}
                  className={`p-4 rounded-2xl border text-left flex flex-col justify-between transition-all ${
                    isDark
                      ? 'bg-[#171E2B] border-white/[0.08] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-2xl">{pack.icon}</span>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                          isDark
                            ? 'bg-[#121721] border-white/[0.08] text-slate-300'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {pack.items.length} Items
                      </span>
                    </div>
                    <h4 className="text-sm font-bold">
                      {language === 'hi' ? pack.titleHi : pack.titleEn}
                    </h4>
                    <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {language === 'hi' ? pack.subtitleHi : pack.subtitleEn}
                    </p>
                  </div>

                  <button
                    onClick={() => handleLoadStarterPack(pack.items)}
                    disabled={isSeedingKit}
                    className={`mt-4 w-full py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-50 active:scale-95 ${
                      isDark
                        ? 'bg-[#121721] hover:bg-white/[0.06] border-white/[0.08] text-white'
                        : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                    }`}
                  >
                    + {language === 'hi' ? 'यह पैक जोड़ें' : 'Add This Pack'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Filter and Search Controls */}
      {items.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sticky top-18 z-20 py-1">
          {/* Status Tabs Segmented Control */}
          <div className="ios-glass-tile flex items-center p-1 rounded-xl">
            <button
              onClick={() => {
                triggerHaptic('selection');
                setFilterStatus('pending');
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filterStatus === 'pending'
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('grocery.pending')} ({pendingCount})
            </button>
            <button
              onClick={() => {
                triggerHaptic('selection');
                setFilterStatus('bought');
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filterStatus === 'bought'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('grocery.bought')} ({boughtCount})
            </button>
            <button
              onClick={() => {
                triggerHaptic('selection');
                setFilterStatus('all');
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filterStatus === 'all'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('grocery.all')} ({items.length})
            </button>
          </div>

          {/* Search & Category Filter */}
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={t('grocery.searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`border rounded-xl pl-8 pr-3 py-1.5 text-xs focus:outline-none w-36 sm:w-48 transition-all ${
                  isDark
                    ? 'bg-[#121721] border-white/[0.08] text-white focus:border-emerald-500'
                    : 'bg-white border-slate-200 text-slate-900 focus:border-emerald-500 shadow-xs'
                }`}
              />
            </div>

            <select
              value={selectedCategory}
              onChange={(e) => {
                triggerHaptic('light');
                setSelectedCategory(e.target.value);
              }}
              className={`border rounded-xl px-3 py-1.5 text-xs font-semibold focus:outline-none cursor-pointer ${
                isDark
                  ? 'bg-[#121721] border-white/[0.08] text-slate-200 focus:border-emerald-500'
                  : 'bg-white border-slate-200 text-slate-800 focus:border-emerald-500 shadow-xs'
              }`}
            >
              <option value="all">{language === 'hi' ? 'सभी श्रेणियां' : 'All Categories'}</option>
              {CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.icon} {language === 'hi' ? cat.labelHi : cat.labelEn}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Items List */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs">
          <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          {t('common.loading')}
        </div>
      ) : items.length > 0 && filteredItems.length === 0 ? (
        <div className="ios-glass-card p-10 text-center">
          <Package className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <h4 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {language === 'hi' ? 'कोई सामान नहीं मिला' : 'No items found for this filter'}
          </h4>
          <p className="text-xs text-slate-400 mt-1">
            {language === 'hi' ? 'फ़िल्टर या खोज शब्द बदलकर देखें' : 'Try switching filters or search query.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          <p className="text-[11px] font-medium text-slate-400 px-1">
            {language === 'hi'
              ? 'हो गया / बाकी करने के लिए दाएं स्वाइप · हटाने के लिए बाएं स्वाइप करें'
              : 'Swipe right to mark bought · Swipe left to delete'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredItems.map((item) => {
              const isBought = item.status === 'bought';

              return (
                <SwipeableRow
                  key={item.id}
                  canEdit={true}
                  canDelete={true}
                  onEdit={() => handleToggle(item)}
                  onDelete={() => handleDelete(item.id, item.name)}
                  editTone="emerald"
                  editIcon={isBought ? <Circle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
                  editLabel={
                    isBought
                      ? language === 'hi'
                        ? 'बाकी'
                        : 'Pending'
                      : language === 'hi'
                      ? 'हो गया'
                      : 'Bought'
                  }
                  deleteLabel={language === 'hi' ? 'हटाएं' : 'Delete'}
                >
                  <div
                    className={`ios-glass-card group relative p-4 transition-all duration-200 flex items-center justify-between gap-3 ${
                      isBought ? 'opacity-70' : ''
                    }`}
                  >
                {/* Left Toggle and Details */}
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    onClick={() => handleToggle(item)}
                    className="mt-0.5 text-slate-400 hover:text-emerald-500 transition-transform active:scale-90 cursor-pointer shrink-0"
                    title={isBought ? 'Mark as pending' : 'Mark as bought'}
                  >
                    {isBought ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 fill-emerald-500/20" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-400 group-hover:text-emerald-500" />
                    )}
                  </button>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-sm font-bold truncate ${
                          isBought
                            ? 'line-through text-slate-400'
                            : isDark
                            ? 'text-white'
                            : 'text-slate-900'
                        }`}
                      >
                        {item.name}
                      </span>
                      {item.quantity && (
                        <span
                          className={`text-[11px] font-mono px-2 py-0.2 rounded-lg font-semibold border ${
                            isDark
                              ? 'bg-slate-800/80 text-indigo-300 border-white/5'
                              : 'bg-blue-50 text-blue-800 border-blue-200'
                          }`}
                        >
                          {item.quantity}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1 flex-wrap">
                      <span
                        className={`px-1.5 py-0.2 rounded-md text-[10px] ${
                          isDark ? 'bg-slate-800/60 text-slate-300' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.category}
                      </span>
                      <span>By {item.addedByName}</span>
                      {isBought && item.boughtByName && (
                        <span className="text-emerald-500 font-semibold">
                          • Bought by {item.boughtByName}
                          {item.boughtCostPaise ? ` (${formatINR(item.boughtCostPaise)})` : ''}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Actions */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {isBought && !item.convertedToExpenseId && (
                    <button
                      onClick={() => {
                        triggerHaptic('medium');
                        setConvertingItem(item);
                        setPaidByUid(item.boughtByUid || currentUser?.uid || '');
                        setExpenseAmount(
                          item.boughtCostPaise ? (item.boughtCostPaise / 100).toString() : ''
                        );
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-500 text-[11px] font-bold border border-emerald-500/30 flex items-center gap-1 cursor-pointer transition-all active:scale-95"
                      title={t('grocery.addToKhata')}
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t('grocery.addToKhata')}</span>
                    </button>
                  )}

                  {isBought && item.convertedToExpenseId && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 text-[10px] font-bold border border-emerald-500/30">
                      {t('grocery.inKhata')}
                    </span>
                  )}

                  <button
                    onClick={() => handleOpenEditModal(item)}
                    className={`p-2 rounded-xl transition-colors cursor-pointer ${
                      isDark
                        ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                        : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                    title={language === 'hi' ? 'संपादित करें' : 'Edit Item'}
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => handleDelete(item.id, item.name)}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    title={t('common.delete')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                  </div>
                </SwipeableRow>
              );
            })}
          </div>
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
          onClick={handleCloseItemModal}
        >
          <div
            className={`border rounded-2xl w-full max-w-md p-5 sm:p-6 shadow-2xl relative animate-scale-up ${
              isDark
                ? 'bg-[#121721] border-white/[0.1] text-white'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`flex items-center justify-between pb-3 border-b ${
                isDark ? 'border-white/[0.08]' : 'border-slate-200'
              }`}
            >
              <h3 className="font-bold text-base flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-emerald-500" />
                <span>
                  {editingItem
                    ? language === 'hi'
                      ? 'सामान संपादित करें'
                      : 'Edit Item'
                    : t('grocery.addItem')}
                </span>
              </h3>
              <button
                onClick={handleCloseItemModal}
                className="p-1.5 rounded-xl text-slate-400 hover:text-rose-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="space-y-4 mt-4">
              <div>
                <label className="text-xs font-bold block mb-1">
                  {t('grocery.itemName')} *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Aata, Maggi, Cooking Oil, Surf"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className={`w-full border rounded-xl px-3.5 py-2.5 text-sm focus:outline-none ${
                    isDark
                      ? 'bg-[#171E2B] border-white/[0.08] text-white focus:border-emerald-500'
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-emerald-500'
                  }`}
                />
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">
                  {t('grocery.quantity')}
                </label>
                <input
                  type="text"
                  placeholder="e.g. 5 kg, 2 L, 4 pack, 1 pc"
                  value={itemQuantity}
                  onChange={(e) => setItemQuantity(e.target.value)}
                  className={`w-full border rounded-xl px-3.5 py-2.5 text-sm focus:outline-none ${
                    isDark
                      ? 'bg-[#171E2B] border-white/[0.08] text-white focus:border-emerald-500'
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-emerald-500'
                  }`}
                />
                <div className="flex items-center gap-1.5 mt-2 overflow-x-auto no-scrollbar">
                  {['1 kg', '2 kg', '5 kg', '10 kg', '1 L', '2 L', '1 pc', '4 pack'].map((q) => (
                    <button
                      type="button"
                      key={q}
                      onClick={() => {
                        triggerHaptic('light');
                        setItemQuantity(q);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer transition-all active:scale-95 ${
                        isDark ? 'bg-[#171E2B] text-slate-300 hover:bg-white/[0.08]' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">
                  {t('grocery.category')}
                </label>
                <select
                  value={itemCategory}
                  onChange={(e) => setItemCategory(e.target.value as GroceryCategory)}
                  className={`w-full border rounded-xl px-3.5 py-2.5 text-sm focus:outline-none ${
                    isDark
                      ? 'bg-[#171E2B] border-white/[0.08] text-white focus:border-emerald-500'
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-emerald-500'
                  }`}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.icon} {language === 'hi' ? c.labelHi : c.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCloseItemModal}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    isDark ? 'bg-[#171E2B] text-slate-300 hover:bg-white/[0.08]' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting || !itemName.trim()}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm disabled:opacity-50 active:scale-95 cursor-pointer"
                >
                  {submitting ? t('common.loading') : t('common.save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Convert to Room Khata Expense Modal */}
      {convertingItem && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
          onClick={() => setConvertingItem(null)}
        >
          <div
            className={`border rounded-2xl w-full max-w-md p-5 sm:p-6 shadow-2xl relative animate-scale-up ${
              isDark
                ? 'bg-[#121721] border-white/[0.1] text-white'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`flex items-center justify-between pb-3 border-b ${
                isDark ? 'border-white/[0.08]' : 'border-slate-200'
              }`}
            >
              <h3 className="font-bold text-base flex items-center gap-2">
                <Receipt className="w-5 h-5 text-emerald-500" />
                <span>{t('grocery.addToKhata')}</span>
              </h3>
              <button
                onClick={() => setConvertingItem(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-rose-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConvertSubmit} className="space-y-4 mt-4">
              <div
                className={`p-3 rounded-xl border ${
                  isDark ? 'bg-[#171E2B] border-white/[0.08]' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-bold">
                  {language === 'hi' ? 'खरीदा गया सामान' : 'Bought Item'}
                </span>
                <span className="font-bold text-sm">
                  {convertingItem.name}{' '}
                  {convertingItem.quantity && (
                    <span className="text-emerald-500 font-mono">({convertingItem.quantity})</span>
                  )}
                </span>
                <p className="text-[11px] text-slate-400 mt-1">
                  {language === 'hi'
                    ? 'यह बिल रूम के सभी साथियों के बीच बराबर बांटा जाएगा।'
                    : 'This bill will be split equally among all roommates.'}
                </p>
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">
                  {t('common.amount')} (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="e.g. 450"
                  value={expenseAmount}
                  onChange={(e) => setExpenseAmount(e.target.value)}
                  className={`w-full border rounded-xl px-3.5 py-2.5 text-base font-mono font-bold text-emerald-500 focus:outline-none ${
                    isDark
                      ? 'bg-[#171E2B] border-white/[0.08] focus:border-emerald-500'
                      : 'bg-slate-50 border-slate-200 focus:border-emerald-500'
                  }`}
                  autoFocus
                />
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">
                  {language === 'hi' ? 'किसने भुगतान किया' : 'Paid By'}
                </label>
                <select
                  value={paidByUid}
                  onChange={(e) => setPaidByUid(e.target.value)}
                  className={`w-full border rounded-xl px-3.5 py-2.5 text-sm focus:outline-none ${
                    isDark
                      ? 'bg-[#171E2B] border-white/[0.08] text-white focus:border-emerald-500'
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-emerald-500'
                  }`}
                >
                  {members.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.name} {m.uid === currentUser?.uid ? '(You)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConvertingItem(null)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    isDark ? 'bg-[#171E2B] text-slate-300' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={convertingLoading || !expenseAmount}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm disabled:opacity-50 active:scale-95 cursor-pointer"
                >
                  {convertingLoading ? t('common.loading') : t('common.confirm')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
