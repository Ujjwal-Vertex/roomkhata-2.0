import React from 'react';
import { Home, Briefcase, CheckCircle2 } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { triggerHaptic } from '../../lib/haptics';
import { WorkspaceWorld } from '../../lib/workspaceMode';

interface WorkspaceSwitcherProps {
  activeWorld: WorkspaceWorld;
  onSelectWorld: (world: WorkspaceWorld) => void;
  showWorkWorld: boolean;
  compact?: boolean;
}

export const WorkspaceSwitcher: React.FC<WorkspaceSwitcherProps> = ({
  activeWorld,
  onSelectWorld,
  showWorkWorld,
  compact = false,
}) => {
  const { isDark } = useTheme();
  const { language } = useLanguage();

  if (!showWorkWorld) return null;

  const isRoomActive = activeWorld === 'room';
  const isWorkActive = activeWorld === 'work';

  if (compact) {
    return (
      <div
        role="tablist"
        aria-label="Workspace Sections"
        className={`grid grid-cols-2 gap-1.5 p-1 rounded-2xl border mb-2.5 ${
          isDark
            ? 'bg-[#0C1422] border-white/[0.08]'
            : 'bg-white border-slate-200/90 shadow-2xs'
        }`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={isRoomActive}
          onClick={() => {
            if (!isRoomActive) {
              triggerHaptic('selection');
              onSelectWorld('room');
            }
          }}
          className={`min-h-[42px] px-3 py-1.5 rounded-xl flex items-center justify-center gap-2 text-xs sm:text-[13px] font-bold transition-all cursor-pointer whitespace-nowrap ${
            isRoomActive
              ? 'bg-[#143D2E] text-white shadow-xs dark:bg-[#278A5B]'
              : isDark
              ? 'text-slate-300 hover:bg-white/[0.05]'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Home className="w-4 h-4 shrink-0" />
          <span>{language === 'hi' ? 'रूम स्पेस' : 'Room Space'}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={isWorkActive}
          onClick={() => {
            if (!isWorkActive) {
              triggerHaptic('selection');
              onSelectWorld('work');
            }
          }}
          className={`min-h-[42px] px-3 py-1.5 rounded-xl flex items-center justify-center gap-2 text-xs sm:text-[13px] font-bold transition-all cursor-pointer whitespace-nowrap ${
            isWorkActive
              ? 'bg-[#2563EB] text-white shadow-xs'
              : isDark
              ? 'text-sky-300 hover:bg-blue-500/10'
              : 'text-blue-700 hover:bg-blue-50'
          }`}
        >
          <Briefcase className="w-4 h-4 shrink-0" />
          <span>{language === 'hi' ? 'जॉब और मेस' : 'Work & Mess'}</span>
        </button>
      </div>
    );
  }

  return (
    <section aria-label="Workspace Switcher" className="mb-5">
      <div
        role="tablist"
        aria-label="Choose Workspace"
        className={`grid grid-cols-2 gap-2 p-1.5 rounded-2xl border ${
          isDark
            ? 'bg-[#0B1612]/90 border-white/[0.08]'
            : 'bg-white/95 border-slate-200/80 shadow-2xs'
        }`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={isRoomActive}
          onClick={() => {
            if (!isRoomActive) {
              triggerHaptic('medium');
              onSelectWorld('room');
            }
          }}
          style={
            isRoomActive
              ? { background: 'var(--rk-gradient)' }
              : undefined
          }
          className={`group text-left rounded-xl px-3.5 py-2.5 sm:px-4 sm:py-3 min-h-[56px] transition-all duration-150 cursor-pointer flex items-center justify-between gap-2.5 active:scale-[0.99] ${
            isRoomActive
              ? 'text-white shadow-sm'
              : isDark
              ? 'text-slate-200 hover:bg-white/[0.04]'
              : 'text-slate-800 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                isRoomActive
                  ? 'bg-white/20 text-white'
                  : isDark
                  ? 'bg-emerald-500/12 text-emerald-400'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              <Home className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>

            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-bold tracking-tight block truncate">
                {language === 'hi' ? 'रूम स्पेस' : 'Room Space'}
              </span>
              <span
                className={`text-[11px] sm:text-xs block truncate ${
                  isRoomActive
                    ? 'text-white/85'
                    : isDark
                    ? 'text-slate-400'
                    : 'text-slate-500'
                }`}
              >
                {language === 'hi' ? 'खर्चा · हिसाब · राशन' : 'Expenses · Splits · Ration'}
              </span>
            </div>
          </div>

          {isRoomActive && (
            <CheckCircle2 className="w-4 h-4 text-white/90 shrink-0 hidden sm:block" />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={isWorkActive}
          onClick={() => {
            if (!isWorkActive) {
              triggerHaptic('medium');
              onSelectWorld('work');
            }
          }}
          className={`group text-left rounded-xl px-3.5 py-2.5 sm:px-4 sm:py-3 min-h-[56px] transition-all duration-150 cursor-pointer flex items-center justify-between gap-2.5 active:scale-[0.99] ${
            isWorkActive
              ? 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] text-white shadow-sm'
              : isDark
              ? 'text-slate-200 hover:bg-blue-500/[0.08]'
              : 'text-slate-800 hover:bg-blue-50/70'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                isWorkActive
                  ? 'bg-white/20 text-white'
                  : isDark
                  ? 'bg-blue-500/15 text-sky-400'
                  : 'bg-blue-50 text-blue-600'
              }`}
            >
              <Briefcase className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>

            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-bold tracking-tight block truncate">
                {language === 'hi' ? 'जॉब और मेस' : 'Work & Mess'}
              </span>
              <span
                className={`text-[11px] sm:text-xs block truncate ${
                  isWorkActive
                    ? 'text-blue-100'
                    : isDark
                    ? 'text-slate-400'
                    : 'text-slate-500'
                }`}
              >
                {language === 'hi' ? 'शिफ्ट · खाना · चैट' : 'Shifts · Meals · Chat'}
              </span>
            </div>
          </div>

          {isWorkActive && (
            <CheckCircle2 className="w-4 h-4 text-white/90 shrink-0 hidden sm:block" />
          )}
        </button>
      </div>
    </section>
  );
};
