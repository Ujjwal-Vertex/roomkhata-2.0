import React, { useState, useEffect } from 'react';
import { ArrowUp } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';

export const BackToTopButton: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const { t } = useLanguage();
  const { isDark } = useTheme();

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 240) {
        setVisible(true);
      } else {
        setVisible(false);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  if (!visible) return null;

  const scrollToTop = () => {
    triggerHaptic('light');
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  return (
    <button
      onClick={scrollToTop}
      aria-label="Scroll to top"
      className={`fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] md:bottom-6 right-[max(1rem,env(safe-area-inset-right))] sm:right-6 z-30 flex items-center gap-1.5 px-3.5 py-2 rounded-2xl shadow-xl transition-all duration-200 active:scale-90 cursor-pointer animate-fade-in border ${
        isDark
          ? 'bg-[#12261E]/92 text-[#4EE29A] border-[#3CD088]/25 backdrop-blur-xl hover:bg-[#193529]'
          : 'bg-white/95 text-[#143D2E] border-[#143D2E]/15 backdrop-blur-xl hover:bg-[#E7F5EE] shadow-[0_8px_25px_rgba(20,61,46,0.16)]'
      }`}
    >
      <ArrowUp className="w-4 h-4" />
      <span className="text-xs font-bold">{t('common.backToTop')}</span>
    </button>
  );
};
