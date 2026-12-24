import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { triggerHaptic } from '../lib/haptics';
import {
  applyThemeEngineToDom,
  DashboardWidgetPrefs,
  FontScale,
  getThemePalette,
  loadSavedPreferences,
  NotificationPrefs,
  PaletteThemeId,
  resolveEffectiveMode,
  RoomKhataPreferences,
  savePreferences,
  ThemeModePreference,
  ThemePaletteDefinition,
  UiDensity,
} from '../lib/themeEngine';

export type Theme = 'dark' | 'light';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  isDark: boolean;
  paletteTheme: PaletteThemeId;
  activePalette: ThemePaletteDefinition;
  setPaletteTheme: (palette: PaletteThemeId) => void;
  themeMode: ThemeModePreference;
  setThemeMode: (mode: ThemeModePreference) => void;
  density: UiDensity;
  setDensity: (density: UiDensity) => void;
  fontScale: FontScale;
  setFontScale: (scale: FontScale) => void;
  oledBlack: boolean;
  setOledBlack: (enabled: boolean) => void;
  accentOverride: string | null;
  setAccentOverride: (hex: string | null) => void;
  dashboardPrefs: DashboardWidgetPrefs;
  setDashboardPrefs: (partial: Partial<DashboardWidgetPrefs>) => void;
  notificationPrefs: NotificationPrefs;
  setNotificationPrefs: (partial: Partial<NotificationPrefs>) => void;
}

const initialPrefs = loadSavedPreferences();
const initialEffective = resolveEffectiveMode(initialPrefs.themeMode);

const ThemeContext = createContext<ThemeContextType>({
  theme: initialEffective,
  toggleTheme: () => {},
  setTheme: () => {},
  isDark: initialEffective === 'dark',
  paletteTheme: initialPrefs.paletteTheme,
  activePalette: getThemePalette(initialPrefs.paletteTheme),
  setPaletteTheme: () => {},
  themeMode: initialPrefs.themeMode,
  setThemeMode: () => {},
  density: initialPrefs.density,
  setDensity: () => {},
  fontScale: initialPrefs.fontScale,
  setFontScale: () => {},
  oledBlack: Boolean(initialPrefs.oledBlack),
  setOledBlack: () => {},
  accentOverride: initialPrefs.accentOverride ?? null,
  setAccentOverride: () => {},
  dashboardPrefs: initialPrefs.dashboardPrefs,
  setDashboardPrefs: () => {},
  notificationPrefs: initialPrefs.notificationPrefs,
  setNotificationPrefs: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<RoomKhataPreferences>(() => loadSavedPreferences());
  const [effectiveTheme, setEffectiveTheme] = useState<Theme>(() =>
    resolveEffectiveMode(loadSavedPreferences().themeMode)
  );

  useEffect(() => {
    savePreferences(prefs);
    const resolved = applyThemeEngineToDom(prefs);
    setEffectiveTheme(resolved);
  }, [prefs]);

  useEffect(() => {
    if (prefs.themeMode !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      const resolved = applyThemeEngineToDom(prefs);
      setEffectiveTheme(resolved);
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [prefs]);

  const setTheme = useCallback((newTheme: Theme) => {
    triggerHaptic('medium');
    setPrefs((prev) => ({ ...prev, themeMode: newTheme }));
  }, []);

  const toggleTheme = useCallback(() => {
    triggerHaptic('medium');
    setPrefs((prev) => {
      const curr = resolveEffectiveMode(prev.themeMode);
      return { ...prev, themeMode: curr === 'dark' ? 'light' : 'dark' };
    });
  }, []);

  const setPaletteTheme = useCallback((paletteTheme: PaletteThemeId) => {
    triggerHaptic('selection');
    setPrefs((prev) => ({ ...prev, paletteTheme }));
  }, []);

  const setThemeMode = useCallback((themeMode: ThemeModePreference) => {
    triggerHaptic('selection');
    setPrefs((prev) => ({ ...prev, themeMode }));
  }, []);

  const setDensity = useCallback((density: UiDensity) => {
    triggerHaptic('selection');
    setPrefs((prev) => ({ ...prev, density }));
  }, []);

  const setFontScale = useCallback((fontScale: FontScale) => {
    triggerHaptic('selection');
    setPrefs((prev) => ({ ...prev, fontScale }));
  }, []);

  const setOledBlack = useCallback((oledBlack: boolean) => {
    triggerHaptic('selection');
    setPrefs((prev) => ({ ...prev, oledBlack }));
  }, []);

  const setAccentOverride = useCallback((accentOverride: string | null) => {
    triggerHaptic('selection');
    setPrefs((prev) => ({ ...prev, accentOverride }));
  }, []);

  const setDashboardPrefs = useCallback((partial: Partial<DashboardWidgetPrefs>) => {
    triggerHaptic('selection');
    setPrefs((prev) => ({
      ...prev,
      dashboardPrefs: { ...prev.dashboardPrefs, ...partial },
    }));
  }, []);

  const setNotificationPrefs = useCallback((partial: Partial<NotificationPrefs>) => {
    triggerHaptic('selection');
    setPrefs((prev) => ({
      ...prev,
      notificationPrefs: { ...prev.notificationPrefs, ...partial },
    }));
  }, []);

  const activePalette = getThemePalette(prefs.paletteTheme);

  return (
    <ThemeContext.Provider
      value={{
        theme: effectiveTheme,
        toggleTheme,
        setTheme,
        isDark: effectiveTheme === 'dark',
        paletteTheme: prefs.paletteTheme,
        activePalette,
        setPaletteTheme,
        themeMode: prefs.themeMode,
        setThemeMode,
        density: prefs.density,
        setDensity,
        fontScale: prefs.fontScale,
        setFontScale,
        oledBlack: Boolean(prefs.oledBlack),
        setOledBlack,
        accentOverride: prefs.accentOverride ?? null,
        setAccentOverride,
        dashboardPrefs: prefs.dashboardPrefs,
        setDashboardPrefs,
        notificationPrefs: prefs.notificationPrefs,
        setNotificationPrefs,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
