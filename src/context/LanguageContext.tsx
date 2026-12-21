import React, { createContext, useContext, useState, useEffect } from 'react';
import { triggerHaptic } from '../lib/haptics';

export type Language = 'en' | 'hi';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: (key: string, fallback?: string) => string;
}

const translations: Record<Language, Record<string, string>> = {
  en: {
    // Nav & Tabs
    'nav.dashboard': 'Dashboard',
    'nav.messenger': 'Messenger',
    'nav.khata': 'Room Expenses',
    'nav.settlements': 'Settlements',
    'nav.personalDues': '1-on-1 Dues',
    'nav.grocery': 'Groceries',
    'nav.notices': 'Notice Board',
    'nav.jobRegular': 'Job & Shifts',
    'nav.members': 'Members',
    'nav.reports': 'Statements',
    'nav.more': 'Room Hub',
    'nav.install': 'Install App',
    'nav.switchRoom': 'Switch Room',
    'nav.logout': 'Sign Out',
    'nav.search': 'Quick Search / Spotlight',

    // Theme & Lang
    'theme.day': 'Day Mode (Light)',
    'theme.night': 'Night Mode (Dark Glass)',
    'theme.toggle': 'Toggle Theme',
    'lang.toggle': 'Switch Language',
    'lang.current': 'English',

    // Common Actions
    'common.search': 'Search...',
    'common.addExpense': '+ Add Expense',
    'common.settlePayment': 'Record Payment',
    'common.exportPdf': 'PDF Statement',
    'common.exportCsv': 'Export CSV',
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.close': 'Close',
    'common.edit': 'Edit',
    'common.delete': 'Delete',
    'common.notes': 'Notes / Description',
    'common.amount': 'Amount',
    'common.date': 'Date',
    'common.status': 'Status',
    'common.view': 'View',
    'common.total': 'Total',
    'common.admin': 'Admin',
    'common.member': 'Member',
    'common.loading': 'Loading...',
    'common.backToTop': 'Back to Top',
    'common.copy': 'Copy',
    'common.copied': 'Copied!',
    'common.confirm': 'Confirm',
    'common.pending': 'Pending',
    'common.paid': 'Paid',
    'common.settled': 'Settled',

    // Dashboard Cards
    'dash.welcome': 'Room Dashboard',
    'dash.myBalance': 'My Net Balance',
    'dash.roomOwesMe': 'Roommates Owe You',
    'dash.iOweRoom': 'You Owe Roommates',
    'dash.allSettled': 'All Settled Up',
    'dash.totalExpense': 'Total Room Expenses',
    'dash.sharedLedger': 'Shared Ledger',
    'dash.settledPayments': 'Settled Payments',
    'dash.pendingDues': 'Pending Dues',
    'dash.personalUdhar': 'Private Dues (1-on-1)',
    'dash.zeroUdhar': 'Zero Private Dues',
    'dash.activeUdhar': 'Active Dues',
    'dash.whoOwesWhom': 'Direct Settlement Ledger',
    'dash.noDebts': 'No pending balances. All debts are cleared!',
    'dash.payViaUpi': 'Pay via UPI / QR Code',
    'dash.recentExpenses': 'Recent Expenses',
    'dash.quickActions': 'Quick Actions',
    'dash.starterKit': '1-Click Starter Kit',

    // Grocery / Ration
    'grocery.title': 'Room Groceries & Supplies',
    'grocery.subtitle': 'Track shared supplies needed for the room. Convert to shared expense in 1 tap.',
    'grocery.addItem': '+ Add Supply Item',
    'grocery.itemName': 'Item Name',
    'grocery.quantity': 'Quantity / Unit',
    'grocery.category': 'Category',
    'grocery.emptyTitle': 'Grocery List is Empty',
    'grocery.emptySubtitle': 'Add supplies or load essential room staples below.',
    'grocery.load10Kit': '✨ Load 10 Room Essentials Starter Kit',
    'grocery.addToKhata': 'Add to Shared Expenses',
    'grocery.inKhata': 'Added to Expenses ✓',
    'grocery.bought': 'Purchased',
    'grocery.pending': 'To Buy',
    'grocery.all': 'All Items',
    'grocery.searchPlaceholder': 'Search grocery items...',

    // Spotlight Search
    'spotlight.title': 'Spotlight & Quick Search',
    'spotlight.placeholder': 'Type to find any expense, supply item, member, or notice...',
    'spotlight.quickNavigation': 'Navigation Shortcuts',
    'spotlight.recentKhata': 'Shared Expenses',
    'spotlight.rationItems': 'Groceries & Supplies',
    'spotlight.roommates': 'Roommates',
    'spotlight.notices': 'Notices',
    'spotlight.dues': 'Personal 1-on-1 Dues',
    'spotlight.noResults': 'No matching results found.',
    'spotlight.pressEsc': 'Press ESC to close',

    // Job Regular
    'job.title': 'Job Regular & Shifts',
    'job.thursdayOff': 'Thursday Weekly Off',
    'job.present': 'Present (8 hrs)',
    'job.absent': 'Absent',
    'job.leave': 'Leave',
    'job.off': 'Weekly Off',
    'job.autoFill': 'Auto-fill Month',
    'job.priceList': 'Shift Price List',
    'job.totalMonthlySalary': 'Total Monthly Salary',
    'job.workingHours': 'Working Hours',
    'job.overtime': 'Overtime (OT)',

    // Notice Board
    'notice.title': 'Room Notice Board',
    'notice.create': '+ Post New Notice',
    'notice.urgent': 'Urgent Announcement',
    'notice.general': 'General Notice',
  },
  hi: {
    // Nav & Tabs
    'nav.dashboard': 'डैशबोर्ड',
    'nav.messenger': 'मैसेंजर',
    'nav.khata': 'रूम खाता',
    'nav.settlements': 'हिसाब चुकता',
    'nav.personalDues': '1-on-1 निजी उधार',
    'nav.grocery': 'राशन सूची',
    'nav.notices': 'सूचना पट्ट',
    'nav.jobRegular': 'हाजिरी व वेतन',
    'nav.members': 'कमरे के साथी',
    'nav.reports': 'मासिक रिपोर्ट',
    'nav.more': 'रूम हब व टूल्स',
    'nav.install': 'ऐप इंस्टॉल करें',
    'nav.switchRoom': 'कमरा बदलें',
    'nav.logout': 'लॉग आउट',
    'nav.search': 'त्वरित खोज (Spotlight)',

    // Theme & Lang
    'theme.day': 'दिन मोड (नीला और सफेद)',
    'theme.night': 'रात मोड (डार्क ग्लास)',
    'theme.toggle': 'थीम बदलें',
    'lang.toggle': 'भाषा बदलें (Language)',
    'lang.current': 'हिंदी',

    // Common Actions
    'common.search': 'खोजें...',
    'common.addExpense': '+ खर्चा जोड़ें',
    'common.settlePayment': 'हिसाब चुकता करें',
    'common.exportPdf': 'PDF डाउनलोड',
    'common.exportCsv': 'CSV फाइल',
    'common.save': 'सुरक्षित करें',
    'common.cancel': 'रद्द करें',
    'common.close': 'बंद करें',
    'common.edit': 'संशोधित करें',
    'common.delete': 'हटाएं',
    'common.notes': 'विवरण / नोट्स',
    'common.amount': 'रुपये (राशि)',
    'common.date': 'तारीख',
    'common.status': 'स्थिति',
    'common.view': 'देखें',
    'common.total': 'कुल योग',
    'common.admin': 'एडमिन',
    'common.member': 'साथी',
    'common.loading': 'लोड हो रहा है...',
    'common.backToTop': 'शीर्ष पर जाएं',
    'common.copy': 'कॉपी करें',
    'common.copied': 'कॉपी हो गया!',
    'common.confirm': 'पुष्टि करें',
    'common.pending': 'बाकी',
    'common.paid': 'भुगतान किया',
    'common.settled': 'चुकता',

    // Dashboard Cards
    'dash.welcome': 'रूम खाता में स्वागत है',
    'dash.myBalance': 'मेरा कुल बैलेंस',
    'dash.roomOwesMe': 'कमरे से मिलना है',
    'dash.iOweRoom': 'कमरे को देना है',
    'dash.allSettled': 'सब हिसाब बराबर',
    'dash.totalExpense': 'रूम का कुल खर्च',
    'dash.sharedLedger': 'साझा खाता',
    'dash.settledPayments': 'चुकता भुगतान',
    'dash.pendingDues': 'बाकी हिसाब',
    'dash.personalUdhar': '1-on-1 निजी उधार',
    'dash.zeroUdhar': 'शून्य उधार (सब क्लियर)',
    'dash.activeUdhar': 'सक्रिय उधार',
    'dash.whoOwesWhom': 'किसका कितना बाकी है (स्मार्ट हिसाब)',
    'dash.noDebts': 'कोई बकाया नहीं है, सब चुकता है!',
    'dash.payViaUpi': 'UPI / QR से भुगतान करें',
    'dash.recentExpenses': 'हालिया खर्चे',
    'dash.quickActions': 'त्वरित कार्य',
    'dash.starterKit': '1-क्लिक स्टार्टर किट',

    // Grocery / Ration
    'grocery.title': 'कमरे का राशन व सामान सूची',
    'grocery.subtitle': 'समान खत्म होने पर जोड़ें। खरीदने के बाद 1-क्लिक में रूम खाते में जोड़ें!',
    'grocery.addItem': '+ सामान जोड़ें',
    'grocery.itemName': 'सामान का नाम',
    'grocery.quantity': 'मात्रा / वजन',
    'grocery.category': 'श्रेणी',
    'grocery.emptyTitle': 'राशन सूची अभी खाली है!',
    'grocery.emptySubtitle': 'आवश्यक घरेलू राशन को 1-क्लिक में लोड करने के लिए नीचे टैप करें।',
    'grocery.load10Kit': '✨ 10 आवश्यक घरेलू राशन लोड करें (1-Click)',
    'grocery.addToKhata': 'खाते में जोड़ें',
    'grocery.inKhata': 'खाते में दर्ज ✓',
    'grocery.bought': 'खरीदा गया',
    'grocery.pending': 'खरीदना बाकी',
    'grocery.all': 'सभी सामान',
    'grocery.searchPlaceholder': 'सामान खोजें...',

    // Spotlight Search
    'spotlight.title': 'त्वरित खोज व स्पॉटलाइट',
    'spotlight.placeholder': 'कोई भी खर्चा, राशन, साथी या नोटिस खोजें...',
    'spotlight.quickNavigation': 'सीधे सेक्शन पर जाएं',
    'spotlight.recentKhata': 'खर्चे / रूम खाता',
    'spotlight.rationItems': 'राशन का सामान',
    'spotlight.roommates': 'कमरे के साथी',
    'spotlight.notices': 'सूचनाएं / नोटिस',
    'spotlight.dues': '1-on-1 निजी उधार',
    'spotlight.noResults': 'कोई परिणाम नहीं मिला।',
    'spotlight.pressEsc': 'बंद करने के लिए ESC दबाएं',

    // Job Regular
    'job.title': 'हाजिरी व शिफ्ट वेतन',
    'job.thursdayOff': 'गुरुवार साप्ताहिक अवकाश',
    'job.present': 'उपस्थित (8 घंटे)',
    'job.absent': 'अनुपस्थित',
    'job.leave': 'छुट्टी',
    'job.off': 'साप्ताहिक अवकाश',
    'job.autoFill': 'महीना स्वतः भरें',
    'job.priceList': 'शिफ्ट रेट सूची',
    'job.totalMonthlySalary': 'माह का कुल वेतन',
    'job.workingHours': 'काम के कुल घंटे',
    'job.overtime': 'ओवरटाइम (OT)',

    // Notice Board
    'notice.title': 'रूम नोटिस बोर्ड',
    'notice.create': '+ नई सूचना लिखें',
    'notice.urgent': 'अति आवश्यक घोषणा',
    'notice.general': 'सामान्य सूचना',
  },
};

const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  setLanguage: () => {},
  toggleLanguage: () => {},
  t: (key: string, fallback?: string) => fallback || key,
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('roomkhata_lang') as Language;
      if (saved === 'en' || saved === 'hi') {
        return saved;
      }
    }
    return 'en'; // Default to clean English
  });

  const setLanguage = (lang: Language) => {
    triggerHaptic('light');
    setLanguageState(lang);
    if (typeof window !== 'undefined') {
      localStorage.setItem('roomkhata_lang', lang);
    }
  };

  const toggleLanguage = () => {
    triggerHaptic('medium');
    setLanguageState((prev) => {
      const next: Language = prev === 'hi' ? 'en' : 'hi';
      if (typeof window !== 'undefined') {
        localStorage.setItem('roomkhata_lang', next);
      }
      return next;
    });
  };

  const t = (key: string, fallback?: string): string => {
    return translations[language]?.[key] || translations['en']?.[key] || fallback || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, toggleLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
