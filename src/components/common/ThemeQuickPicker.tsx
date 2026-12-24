import React from 'react';
import { Check, Moon, Sun, Monitor } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { THEME_PALETTES, ThemeModePreference } from '../../lib/themeEngine';
import { triggerHaptic } from '../../lib/haptics';

interface ThemeQuickPickerProps {
  compact?: boolean;
  onSelect?: () => void;
}

const MODE_OPTIONS: Array<{
  id: ThemeModePreference;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'light', label: 'Day', icon: Sun },
  { id: 'dark', label: 'Night', icon: Moon },
  { id: 'system', label: 'Auto', icon: Monitor },
];

export const ThemeQuickPicker: React.FC<ThemeQuickPickerProps> = ({
  compact = false,
  onSelect,
}) => {
  const {
    paletteTheme,
    setPaletteTheme,
    themeMode,
    setThemeMode,
    isDark,
    oledBlack,
    setOledBlack,
  } = useTheme();

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-[10.5px] font-bold uppercase tracking-wider ${
            isDark ? 'text-slate-400' : 'text-slate-500'
          }`}
        >
          App Color Theme
        </span>
        <span
          className={`text-[10.5px] font-semibold truncate ${
            isDark ? 'text-slate-300' : 'text-slate-700'
          }`}
        >
          {THEME_PALETTES.find((p) => p.id === paletteTheme)?.name}
        </span>
      </div>

      {/* 5 Color Palette Swatches */}
      <div className="grid grid-cols-5 gap-2">
        {THEME_PALETTES.map((palette) => {
          const isActive = palette.id === paletteTheme;
          return (
            <button
              key={palette.id}
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setPaletteTheme(palette.id);
                onSelect?.();
              }}
              title={`${palette.name} — ${palette.subtitle}`}
              aria-label={`Select ${palette.name} theme`}
              aria-pressed={isActive}
              className={`relative h-9 rounded-xl border transition-all cursor-pointer active:scale-90 flex items-center justify-center ${
                isActive
                  ? isDark
                    ? 'border-white ring-2 ring-white/30 scale-105 shadow-md'
                    : 'border-slate-900 ring-2 ring-slate-900/20 scale-105 shadow-md'
                  : isDark
                  ? 'border-white/15 hover:border-white/40'
                  : 'border-slate-300/80 hover:border-slate-500'
              }`}
              style={{ background: palette.previewGradient }}
            >
              {isActive && <Check className="w-4 h-4 text-white drop-shadow-sm" strokeWidth={3} />}
            </button>
          );
        })}
      </div>

      {/* Day / Night / System Mode Switcher */}
      <div
        className={`grid grid-cols-3 gap-1 p-1 rounded-xl border ${
          isDark ? 'bg-black/30 border-white/[0.07]' : 'bg-slate-100/90 border-slate-200/80'
        }`}
      >
        {MODE_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = themeMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setThemeMode(opt.id);
              }}
              className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                active
                  ? 'text-white shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              style={active ? { background: 'var(--rk-pill-active-bg)', color: 'var(--rk-pill-active-text)' } : undefined}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {isDark && (
        <button
          type="button"
          onClick={() => {
            triggerHaptic('selection');
            setOledBlack(!oledBlack);
          }}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
            oledBlack
              ? 'bg-black border-white/25 text-white'
              : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:bg-white/[0.08]'
          }`}
        >
          <span>OLED Pure Black</span>
          <span
            className={`inline-flex w-8 h-4.5 rounded-full p-0.5 transition-colors ${
              oledBlack ? '' : 'bg-white/15'
            }`}
            style={oledBlack ? { background: 'var(--rk-accent)' } : undefined}
          >
            <span
              className={`w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${
                oledBlack ? 'translate-x-3.5' : 'translate-x-0'
              }`}
            />
          </span>
        </button>
      )}
    </div>
  );
};
