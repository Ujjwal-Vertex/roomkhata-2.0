import React from 'react';
import { motion } from 'motion/react';
import { Home, Briefcase } from 'lucide-react';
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

  return (
    <section
      aria-label="Workspace Switcher"
      className={compact ? 'mb-2' : 'mb-3.5 sm:mb-4'}
    >
      <div
        role="tablist"
        aria-label="Choose Workspace"
        className={`relative grid grid-cols-2 p-1 rounded-2xl transition-colors ${
          isDark
            ? 'bg-white/[0.045] border border-white/[0.08]'
            : 'bg-slate-900/[0.045] border border-slate-900/[0.06]'
        }`}
      >
        {/* Room Space Tab */}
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
          className={`relative z-10 min-h-[40px] ${
            compact ? 'sm:min-h-[40px]' : 'sm:min-h-[44px]'
          } px-3 rounded-xl flex items-center justify-center gap-2 text-xs sm:text-[13px] font-bold tracking-tight transition-colors duration-150 cursor-pointer whitespace-nowrap select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
            isRoomActive
              ? 'text-white'
              : isDark
              ? 'text-slate-300 hover:text-white'
              : 'text-slate-600 hover:text-slate-950'
          }`}
        >
          {isRoomActive && (
            <motion.span
              layoutId="workspaceActiveCapsule"
              transition={{ type: 'spring', stiffness: 460, damping: 34 }}
              aria-hidden="true"
              className="absolute inset-0 rounded-xl shadow-[0_6px_16px_-6px_rgba(6,78,59,0.55)]"
              style={{ background: 'var(--rk-gradient)' }}
            />
          )}
          <Home className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 relative z-10" />
          <span className="relative z-10">
            {language === 'hi' ? 'रूम स्पेस' : 'Room Space'}
          </span>
          {!compact && (
            <span
              className={`hidden md:inline relative z-10 text-[11px] font-medium ${
                isRoomActive ? 'text-white/75' : 'opacity-55'
              }`}
            >
              · {language === 'hi' ? 'खर्चा और हिसाब' : 'Expenses'}
            </span>
          )}
        </button>

        {/* Work & Mess Tab */}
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
          className={`relative z-10 min-h-[40px] ${
            compact ? 'sm:min-h-[40px]' : 'sm:min-h-[44px]'
          } px-3 rounded-xl flex items-center justify-center gap-2 text-xs sm:text-[13px] font-bold tracking-tight transition-colors duration-150 cursor-pointer whitespace-nowrap select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
            isWorkActive
              ? 'text-white'
              : isDark
              ? 'text-slate-300 hover:text-white'
              : 'text-slate-600 hover:text-slate-950'
          }`}
        >
          {isWorkActive && (
            <motion.span
              layoutId="workspaceActiveCapsule"
              transition={{ type: 'spring', stiffness: 460, damping: 34 }}
              aria-hidden="true"
              className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] shadow-[0_6px_16px_-6px_rgba(37,99,235,0.55)]"
            />
          )}
          <Briefcase className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 relative z-10" />
          <span className="relative z-10">
            {language === 'hi' ? 'जॉब और मेस' : 'Work & Mess'}
          </span>
          {!compact && (
            <span
              className={`hidden md:inline relative z-10 text-[11px] font-medium ${
                isWorkActive ? 'text-blue-100/85' : 'opacity-55'
              }`}
            >
              · {language === 'hi' ? 'शिफ्ट और चैट' : 'Shifts & Chat'}
            </span>
          )}
        </button>
      </div>
    </section>
  );
};
