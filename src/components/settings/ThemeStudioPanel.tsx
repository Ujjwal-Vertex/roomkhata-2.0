import React from 'react';
import { useTheme } from '../../context/ThemeContext';
import { THEME_PALETTES, ACCENT_PRESETS, ThemeModePreference } from '../../lib/themeEngine';
import { Palette, Sun, Moon, Monitor, Check, Sliders, Type, LayoutDashboard, Bell, Sparkles } from 'lucide-react';

export const ThemeStudioPanel: React.FC = () => {
  const {
    isDark,
    paletteTheme,
    setPaletteTheme,
    themeMode,
    setThemeMode,
    density,
    setDensity,
    fontScale,
    setFontScale,
    oledBlack,
    setOledBlack,
    accentOverride,
    setAccentOverride,
    dashboardPrefs,
    setDashboardPrefs,
    notificationPrefs,
    setNotificationPrefs,
  } = useTheme();

  return (
    <div className="ios-glass-card p-4 sm:p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/75 dark:border-white/[0.08]">
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-sm shrink-0"
            style={{ background: 'var(--rk-gradient)' }}
          >
            <Palette className="w-4 h-4" />
          </div>
          <div>
            <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-[#0F241B]'}`}>
              Theme Studio (5 Gradient Themes)
            </h3>
            <p className="text-[11.5px] text-[#506D60] dark:text-[#8FB3A2]">
              Instant visual theme switching, Light/Dark/System mode &amp; layout preferences
            </p>
          </div>
        </div>
      </div>

      {/* 5 Gradient Theme Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {THEME_PALETTES.map((item) => {
          const isSelected = paletteTheme === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setPaletteTheme(item.id)}
              aria-pressed={isSelected}
              className={`group text-left rounded-2xl p-2.5 border transition-all cursor-pointer relative overflow-hidden ${
                isSelected
                  ? isDark
                    ? 'border-white/60 bg-white/[0.09] shadow-lg'
                    : 'border-slate-900/40 bg-white shadow-md'
                  : isDark
                  ? 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06]'
                  : 'border-slate-200/80 bg-white/60 hover:bg-white'
              }`}
            >
              {/* Gradient Preview Strip */}
              <div
                className="h-14 w-full rounded-xl relative overflow-hidden mb-2.5 shadow-inner"
                style={{ background: item.previewGradient }}
              >
                <div className="absolute top-2 left-2 flex items-center gap-1">
                  {item.swatches.map((hex) => (
                    <span
                      key={hex}
                      className="w-3 h-3 rounded-full ring-1 ring-white/50 shadow-xs"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <span className="absolute bottom-1.5 left-2 font-mono text-[10px] font-bold text-white/90 tracking-wider">
                  #{item.code}
                </span>
                {isSelected && (
                  <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-white text-slate-900 flex items-center justify-center shadow-sm">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </div>

              <div className="px-0.5">
                <p
                  className={`text-xs font-extrabold truncate ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {item.name}
                </p>
                <p
                  className={`text-[10.5px] leading-snug line-clamp-2 mt-0.5 ${
                    isDark ? 'text-slate-300/80' : 'text-slate-600'
                  }`}
                >
                  {item.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Mode + Density + Font Scale Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
        {/* Color Mode */}
        <div
          className={`p-3 rounded-2xl border ${
            isDark ? 'bg-white/[0.03] border-white/[0.07]' : 'bg-white/60 border-slate-200/80'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider mb-2 opacity-75">
            Color Mode
          </p>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'system', label: 'Auto', icon: Monitor },
              ] as Array<{ id: ThemeModePreference; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map((opt) => {
              const Icon = opt.icon;
              const active = themeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setThemeMode(opt.id)}
                  className={`h-9 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                    active
                      ? 'text-white shadow-xs'
                      : isDark
                      ? 'text-slate-300 hover:bg-white/[0.06]'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                  style={active ? { background: 'var(--rk-gradient)' } : undefined}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Layout Density */}
        <div
          className={`p-3 rounded-2xl border ${
            isDark ? 'bg-white/[0.03] border-white/[0.07]' : 'bg-white/60 border-slate-200/80'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider mb-2 opacity-75 flex items-center gap-1.5">
            <Sliders className="w-3 h-3" />
            <span>Interface Density</span>
          </p>
          <div className="grid grid-cols-2 gap-1">
            {(['comfortable', 'compact'] as const).map((d) => {
              const active = density === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDensity(d)}
                  className={`h-9 rounded-xl text-[11px] font-bold capitalize transition-all cursor-pointer ${
                    active
                      ? 'text-white shadow-xs'
                      : isDark
                      ? 'text-slate-300 hover:bg-white/[0.06]'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                  style={active ? { background: 'var(--rk-gradient)' } : undefined}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>

        {/* Font Scale */}
        <div
          className={`p-3 rounded-2xl border ${
            isDark ? 'bg-white/[0.03] border-white/[0.07]' : 'bg-white/60 border-slate-200/80'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider mb-2 opacity-75 flex items-center gap-1.5">
            <Type className="w-3 h-3" />
            <span>Typography Size</span>
          </p>
          <div className="grid grid-cols-2 gap-1">
            {(['normal', 'large'] as const).map((scale) => {
              const active = fontScale === scale;
              return (
                <button
                  key={scale}
                  type="button"
                  onClick={() => setFontScale(scale)}
                  className={`h-9 rounded-xl text-[11px] font-bold capitalize transition-all cursor-pointer ${
                    active
                      ? 'text-white shadow-xs'
                      : isDark
                      ? 'text-slate-300 hover:bg-white/[0.06]'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                  style={active ? { background: 'var(--rk-gradient)' } : undefined}
                >
                  {scale === 'normal' ? 'Standard' : 'Large +6%'}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Custom Accent + OLED Pure Black Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div
          className={`md:col-span-2 p-3 rounded-2xl border flex flex-col justify-center gap-2 ${
            isDark ? 'bg-white/[0.03] border-white/[0.07]' : 'bg-white/60 border-slate-200/80'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider opacity-75 flex items-center gap-1.5">
              <Sparkles className="w-3 h-3" style={{ color: 'var(--rk-accent)' }} />
              <span>Custom Accent Color</span>
            </p>
            <span className={`text-[10.5px] font-semibold ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {accentOverride
                ? ACCENT_PRESETS.find((a) => a.hex.toLowerCase() === accentOverride.toLowerCase())?.name || 'Custom'
                : 'Theme Default'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAccentOverride(null)}
              className={`h-8 px-3 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                !accentOverride
                  ? isDark
                    ? 'bg-white/15 border-white/40 text-white'
                    : 'bg-slate-900 border-slate-900 text-white'
                  : isDark
                  ? 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:bg-white/[0.08]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Default
            </button>
            {ACCENT_PRESETS.map((preset) => {
              const selected = accentOverride?.toLowerCase() === preset.hex.toLowerCase();
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.name}
                  aria-label={`Use ${preset.name} accent color`}
                  aria-pressed={selected}
                  onClick={() => setAccentOverride(preset.hex)}
                  className={`w-8 h-8 rounded-xl border-2 flex items-center justify-center transition-all cursor-pointer active:scale-90 ${
                    selected
                      ? isDark
                        ? 'border-white scale-110 shadow-md'
                        : 'border-slate-900 scale-110 shadow-md'
                      : 'border-transparent hover:scale-105'
                  }`}
                  style={{ background: preset.gradient }}
                >
                  {selected && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isDark) setThemeMode('dark');
            setOledBlack(!oledBlack);
          }}
          className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
            isDark && oledBlack
              ? 'bg-black border-white/30 text-white shadow-inner'
              : isDark
              ? 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.06] text-slate-200'
              : 'bg-white/60 border-slate-200/80 hover:bg-white text-slate-800'
          }`}
        >
          <div>
            <p className="text-xs font-extrabold">OLED Pure Black</p>
            <p className={`text-[10.5px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              True #000 dark mode for battery &amp; contrast
            </p>
          </div>
          <span
            className={`inline-flex shrink-0 w-10 h-6 rounded-full p-0.5 transition-colors ${
              isDark && oledBlack ? '' : isDark ? 'bg-white/15' : 'bg-slate-300'
            }`}
            style={isDark && oledBlack ? { background: 'var(--rk-accent)' } : undefined}
          >
            <span
              className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                isDark && oledBlack ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </span>
        </button>
      </div>

      {/* Dashboard Widget & Notification Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        <div
          className={`p-3.5 rounded-2xl border space-y-2 ${
            isDark ? 'bg-white/[0.03] border-white/[0.07]' : 'bg-white/60 border-slate-200/80'
          }`}
        >
          <p className="text-xs font-bold flex items-center gap-1.5">
            <LayoutDashboard className="w-3.5 h-3.5" style={{ color: 'var(--rk-accent)' }} />
            <span>Dashboard Widgets</span>
          </p>
          <div className="grid grid-cols-2 gap-2 text-[11.5px]">
            {(
              [
                { key: 'showQuickShortcuts', label: 'Quick Actions Bar' },
                { key: 'showInsights', label: 'Room Insights Card' },
                { key: 'showAnalytics', label: 'Category Charts' },
                { key: 'showTimeline', label: 'Activity Timeline' },
              ] as const
            ).map((w) => (
              <label key={w.key} className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={dashboardPrefs[w.key]}
                  onChange={(e) => setDashboardPrefs({ [w.key]: e.target.checked })}
                  className="rounded w-3.5 h-3.5"
                  style={{ accentColor: 'var(--rk-accent)' }}
                />
                <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{w.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div
          className={`p-3.5 rounded-2xl border space-y-2 ${
            isDark ? 'bg-white/[0.03] border-white/[0.07]' : 'bg-white/60 border-slate-200/80'
          }`}
        >
          <p className="text-xs font-bold flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5" style={{ color: 'var(--rk-accent)' }} />
            <span>Smart Alert Categories</span>
          </p>
          <div className="grid grid-cols-2 gap-2 text-[11.5px]">
            {(
              [
                { key: 'chatAlerts', label: 'Unread Chat / @' },
                { key: 'dueAlerts', label: '1-on-1 Due Reminders' },
                { key: 'budgetAlerts', label: 'Budget Limit Alerts' },
                { key: 'shiftMessReminders', label: 'Shift & Mess Logs' },
              ] as const
            ).map((n) => (
              <label key={n.key} className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={notificationPrefs[n.key]}
                  onChange={(e) => setNotificationPrefs({ [n.key]: e.target.checked })}
                  className="rounded w-3.5 h-3.5"
                  style={{ accentColor: 'var(--rk-accent)' }}
                />
                <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{n.label}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
