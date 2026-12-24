import { syncNativeSystemBars } from './appPermissions';

export type PaletteThemeId =
  | 'emerald-elite'
  | 'midnight-aurora'
  | 'royal-luxe'
  | 'arctic-glass'
  | 'sunset-flame';

export type ThemeModePreference = 'light' | 'dark' | 'system';
export type UiDensity = 'comfortable' | 'compact';
export type FontScale = 'normal' | 'large';

export interface DashboardWidgetPrefs {
  showInsights: boolean;
  showAnalytics: boolean;
  showTimeline: boolean;
  showQuickShortcuts: boolean;
}

export interface NotificationPrefs {
  chatAlerts: boolean;
  dueAlerts: boolean;
  budgetAlerts: boolean;
  shiftMessReminders: boolean;
}

export interface RoomKhataPreferences {
  paletteTheme: PaletteThemeId;
  themeMode: ThemeModePreference;
  density: UiDensity;
  fontScale: FontScale;
  oledBlack?: boolean;
  accentOverride?: string | null;
  dashboardPrefs: DashboardWidgetPrefs;
  notificationPrefs: NotificationPrefs;
}

export interface AccentPreset {
  id: string;
  name: string;
  hex: string;
  strong: string;
  soft: string;
  gradient: string;
  fabGradient: string;
  pillBg: string;
  pillText: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    id: 'emerald',
    name: 'Emerald',
    hex: '#10B981',
    strong: '#059669',
    soft: 'rgba(16, 185, 129, 0.14)',
    gradient: 'linear-gradient(135deg, #065F46 0%, #059669 52%, #10B981 100%)',
    fabGradient: 'linear-gradient(145deg, #34D399 0%, #10B981 55%, #059669 100%)',
    pillBg: '#065F46',
    pillText: '#A7F3D0',
  },
  {
    id: 'ocean',
    name: 'Ocean',
    hex: '#0EA5E9',
    strong: '#0284C7',
    soft: 'rgba(14, 165, 233, 0.14)',
    gradient: 'linear-gradient(135deg, #0C4A6E 0%, #0284C7 52%, #38BDF8 100%)',
    fabGradient: 'linear-gradient(145deg, #38BDF8 0%, #0EA5E9 55%, #0284C7 100%)',
    pillBg: '#075985',
    pillText: '#BAE6FD',
  },
  {
    id: 'violet',
    name: 'Violet',
    hex: '#8B5CF6',
    strong: '#6D28D9',
    soft: 'rgba(139, 92, 246, 0.15)',
    gradient: 'linear-gradient(135deg, #4C1D95 0%, #6D28D9 52%, #8B5CF6 100%)',
    fabGradient: 'linear-gradient(145deg, #A78BFA 0%, #8B5CF6 55%, #6D28D9 100%)',
    pillBg: '#4C1D95',
    pillText: '#DDD6FE',
  },
  {
    id: 'rose',
    name: 'Rose',
    hex: '#F43F5E',
    strong: '#E11D48',
    soft: 'rgba(244, 63, 94, 0.14)',
    gradient: 'linear-gradient(135deg, #881337 0%, #E11D48 52%, #FB7185 100%)',
    fabGradient: 'linear-gradient(145deg, #FB7185 0%, #F43F5E 55%, #E11D48 100%)',
    pillBg: '#9F1239',
    pillText: '#FECDD3',
  },
  {
    id: 'amber',
    name: 'Amber',
    hex: '#F59E0B',
    strong: '#D97706',
    soft: 'rgba(245, 158, 11, 0.15)',
    gradient: 'linear-gradient(135deg, #78350F 0%, #D97706 52%, #F59E0B 100%)',
    fabGradient: 'linear-gradient(145deg, #FBBF24 0%, #F59E0B 55%, #D97706 100%)',
    pillBg: '#92400E',
    pillText: '#FDE68A',
  },
  {
    id: 'indigo',
    name: 'Indigo',
    hex: '#6366F1',
    strong: '#4F46E5',
    soft: 'rgba(99, 102, 241, 0.15)',
    gradient: 'linear-gradient(135deg, #1E1B4B 0%, #4338CA 52%, #6366F1 100%)',
    fabGradient: 'linear-gradient(145deg, #818CF8 0%, #6366F1 55%, #4F46E5 100%)',
    pillBg: '#3730A3',
    pillText: '#C7D2FE',
  },
];

export interface ThemePaletteDefinition {
  id: PaletteThemeId;
  code: string;
  name: string;
  subtitle: string;
  previewGradient: string;
  swatches: [string, string, string];
  light: {
    bg: string;
    fg: string;
    muted: string;
    accent: string;
    accentStrong: string;
    accentSoft: string;
    gradient: string;
    heroGradient: string;
    surface: string;
    surfacePanel: string;
    surfaceBar: string;
    surfaceTile: string;
    border: string;
    borderHover: string;
    orb1: string;
    orb2: string;
    orb3: string;
    dockBg: string;
    dockDrawer: string;
    fabGradient: string;
    fabShadow: string;
    veilBg: string;
    activePillBg: string;
    activePillText: string;
    metaThemeColor: string;
  };
  dark: {
    bg: string;
    fg: string;
    muted: string;
    accent: string;
    accentStrong: string;
    accentSoft: string;
    gradient: string;
    heroGradient: string;
    surface: string;
    surfacePanel: string;
    surfaceBar: string;
    surfaceTile: string;
    border: string;
    borderHover: string;
    orb1: string;
    orb2: string;
    orb3: string;
    dockBg: string;
    dockDrawer: string;
    fabGradient: string;
    fabShadow: string;
    veilBg: string;
    activePillBg: string;
    activePillText: string;
    metaThemeColor: string;
  };
}

export const THEME_PALETTES: ThemePaletteDefinition[] = [
  {
    id: 'emerald-elite',
    code: '01',
    name: 'Emerald Elite',
    subtitle: 'Signature Deep Emerald, Forest Pine & Mint Fintech',
    previewGradient: 'linear-gradient(135deg, #064E3B 0%, #143D2E 48%, #34C782 100%)',
    swatches: ['#064E3B', '#143D2E', '#34C782'],
    light: {
      bg: '#F3F8F5',
      fg: '#0B1D15',
      muted: '#526A5F',
      accent: '#143D2E',
      accentStrong: '#064E3B',
      accentSoft: 'rgba(16, 185, 129, 0.12)',
      gradient: 'linear-gradient(135deg, #064E3B 0%, #143D2E 52%, #10B981 100%)',
      heroGradient: 'linear-gradient(135deg, #07291E 0%, #143D2E 58%, #1E6B4D 100%)',
      surface: 'rgba(255, 255, 255, 0.98)',
      surfacePanel: '#FFFFFF',
      surfaceBar: 'rgba(255, 255, 255, 0.92)',
      surfaceTile: '#ECF6F0',
      border: 'rgba(15, 36, 27, 0.08)',
      borderHover: 'rgba(16, 185, 129, 0.34)',
      orb1: 'rgba(138, 231, 188, 0.14)',
      orb2: 'rgba(52, 199, 130, 0.08)',
      orb3: 'rgba(168, 237, 208, 0.12)',
      dockBg: 'linear-gradient(180deg, rgba(22, 46, 36, 0.96) 0%, rgba(16, 33, 27, 0.99) 100%)',
      dockDrawer: 'linear-gradient(180deg, rgba(21, 44, 35, 0.97) 0%, rgba(14, 30, 24, 0.99) 100%)',
      fabGradient: 'linear-gradient(145deg, #34D399 0%, #10B981 55%, #059669 100%)',
      fabShadow: 'rgba(16, 185, 129, 0.38)',
      veilBg: 'rgba(243, 248, 245, 0.92)',
      activePillBg: '#143D2E',
      activePillText: '#FFFFFF',
      metaThemeColor: '#F3F8F5',
    },
    dark: {
      bg: '#070F0C',
      fg: '#F2FAF6',
      muted: '#8CAE9E',
      accent: '#34D399',
      accentStrong: '#10B981',
      accentSoft: 'rgba(52, 211, 153, 0.14)',
      gradient: 'linear-gradient(135deg, #064E3B 0%, #143D2E 45%, #10B981 100%)',
      heroGradient: 'linear-gradient(135deg, #0A241A 0%, #123B2B 52%, #1C5D43 100%)',
      surface: 'rgba(15, 29, 23, 0.94)',
      surfacePanel: '#0F1D17',
      surfaceBar: 'rgba(10, 20, 16, 0.92)',
      surfaceTile: 'rgba(255, 255, 255, 0.05)',
      border: 'rgba(148, 163, 184, 0.14)',
      borderHover: 'rgba(52, 211, 153, 0.36)',
      orb1: 'rgba(52, 199, 130, 0.08)',
      orb2: 'rgba(20, 61, 46, 0.18)',
      orb3: 'rgba(26, 84, 62, 0.12)',
      dockBg: 'linear-gradient(180deg, rgba(16, 33, 27, 0.96) 0%, rgba(11, 22, 18, 0.99) 100%)',
      dockDrawer: 'linear-gradient(180deg, rgba(16, 33, 27, 0.97) 0%, rgba(11, 22, 18, 0.99) 100%)',
      fabGradient: 'linear-gradient(145deg, #34D399 0%, #10B981 55%, #059669 100%)',
      fabShadow: 'rgba(16, 185, 129, 0.4)',
      veilBg: 'rgba(7, 15, 12, 0.9)',
      activePillBg: '#19543E',
      activePillText: '#4EE29A',
      metaThemeColor: '#070F0C',
    },
  },
  {
    id: 'midnight-aurora',
    code: '02',
    name: 'Midnight Aurora',
    subtitle: 'Midnight Navy, Royal Violet & Electric Cyan Flow',
    previewGradient: 'linear-gradient(135deg, #0F172A 0%, #4F46E5 50%, #22D3EE 100%)',
    swatches: ['#0F172A', '#6D28D9', '#22D3EE'],
    light: {
      bg: '#F4F7FB',
      fg: '#0F172A',
      muted: '#475569',
      accent: '#2563EB',
      accentStrong: '#1D4ED8',
      accentSoft: 'rgba(37, 99, 235, 0.11)',
      gradient: 'linear-gradient(135deg, #0F172A 0%, #2563EB 55%, #06B6D4 100%)',
      heroGradient: 'linear-gradient(135deg, #0F172A 0%, #1E3A8A 56%, #0284C7 100%)',
      surface: 'rgba(255, 255, 255, 0.98)',
      surfacePanel: '#FFFFFF',
      surfaceBar: 'rgba(255, 255, 255, 0.92)',
      surfaceTile: '#EEF4FF',
      border: 'rgba(15, 23, 42, 0.08)',
      borderHover: 'rgba(37, 99, 235, 0.34)',
      orb1: 'rgba(56, 189, 248, 0.12)',
      orb2: 'rgba(99, 102, 241, 0.08)',
      orb3: 'rgba(34, 211, 238, 0.1)',
      dockBg: 'linear-gradient(180deg, rgba(15, 23, 42, 0.96) 0%, rgba(17, 24, 58, 0.99) 100%)',
      dockDrawer: 'linear-gradient(180deg, rgba(15, 23, 42, 0.97) 0%, rgba(24, 24, 66, 0.99) 100%)',
      fabGradient: 'linear-gradient(145deg, #38BDF8 0%, #2563EB 58%, #1D4ED8 100%)',
      fabShadow: 'rgba(37, 99, 235, 0.42)',
      veilBg: 'rgba(244, 247, 251, 0.92)',
      activePillBg: '#1D4ED8',
      activePillText: '#FFFFFF',
      metaThemeColor: '#F4F7FB',
    },
    dark: {
      bg: '#070D17',
      fg: '#F1F5F9',
      muted: '#94A3B8',
      accent: '#38BDF8',
      accentStrong: '#60A5FA',
      accentSoft: 'rgba(56, 189, 248, 0.14)',
      gradient: 'linear-gradient(135deg, #0F172A 0%, #2563EB 52%, #22D3EE 100%)',
      heroGradient: 'linear-gradient(135deg, #0B1120 0%, #1E3A8A 55%, #0369A1 100%)',
      surface: 'rgba(16, 25, 40, 0.94)',
      surfacePanel: '#101928',
      surfaceBar: 'rgba(10, 17, 30, 0.92)',
      surfaceTile: 'rgba(30, 41, 59, 0.56)',
      border: 'rgba(148, 163, 184, 0.14)',
      borderHover: 'rgba(56, 189, 248, 0.36)',
      orb1: 'rgba(37, 99, 235, 0.1)',
      orb2: 'rgba(124, 58, 237, 0.1)',
      orb3: 'rgba(34, 211, 238, 0.08)',
      dockBg: 'linear-gradient(180deg, rgba(15, 23, 42, 0.96) 0%, rgba(17, 24, 58, 0.99) 100%)',
      dockDrawer: 'linear-gradient(180deg, rgba(15, 23, 42, 0.97) 0%, rgba(24, 24, 66, 0.99) 100%)',
      fabGradient: 'linear-gradient(145deg, #38BDF8 0%, #2563EB 58%, #1D4ED8 100%)',
      fabShadow: 'rgba(56, 189, 248, 0.42)',
      veilBg: 'rgba(7, 13, 23, 0.9)',
      activePillBg: 'rgba(37, 99, 235, 0.32)',
      activePillText: '#7DD3FC',
      metaThemeColor: '#070D17',
    },
  },
  {
    id: 'royal-luxe',
    code: '03',
    name: 'Royal Luxe',
    subtitle: 'Obsidian Black, Royal Amethyst & Champagne Gold',
    previewGradient: 'linear-gradient(135deg, #1E1035 0%, #6D28D9 52%, #F59E0B 100%)',
    swatches: ['#181024', '#6D28D9', '#F59E0B'],
    light: {
      bg: '#FAF7F4',
      fg: '#1D1426',
      muted: '#645873',
      accent: '#7C3AED',
      accentStrong: '#D97706',
      accentSoft: 'rgba(124, 58, 237, 0.11)',
      gradient: 'linear-gradient(135deg, #3B0764 0%, #6D28D9 52%, #D97706 100%)',
      heroGradient: 'linear-gradient(135deg, #1E1030 0%, #4C1D95 58%, #92400E 100%)',
      surface: 'rgba(255, 255, 255, 0.98)',
      surfacePanel: '#FFFFFF',
      surfaceBar: 'rgba(255, 255, 255, 0.92)',
      surfaceTile: '#F5EEFF',
      border: 'rgba(15, 23, 42, 0.08)',
      borderHover: 'rgba(124, 58, 237, 0.32)',
      orb1: 'rgba(167, 139, 250, 0.12)',
      orb2: 'rgba(251, 191, 36, 0.08)',
      orb3: 'rgba(216, 180, 254, 0.1)',
      dockBg: 'linear-gradient(180deg, rgba(32, 18, 48, 0.96) 0%, rgba(16, 10, 26, 0.99) 100%)',
      dockDrawer: 'linear-gradient(180deg, rgba(35, 19, 53, 0.97) 0%, rgba(18, 10, 29, 0.99) 100%)',
      fabGradient: 'linear-gradient(145deg, #FBBF24 0%, #D97706 54%, #6D28D9 100%)',
      fabShadow: 'rgba(245, 158, 11, 0.4)',
      veilBg: 'rgba(250, 247, 244, 0.92)',
      activePillBg: '#4C1D95',
      activePillText: '#FEF3C7',
      metaThemeColor: '#FAF7F4',
    },
    dark: {
      bg: '#09070E',
      fg: '#FFFBEB',
      muted: '#B6A8C9',
      accent: '#FBBF24',
      accentStrong: '#A78BFA',
      accentSoft: 'rgba(251, 191, 36, 0.14)',
      gradient: 'linear-gradient(135deg, #2E1065 0%, #6D28D9 52%, #F59E0B 100%)',
      heroGradient: 'linear-gradient(135deg, #120B1F 0%, #4C1D95 55%, #78350F 100%)',
      surface: 'rgba(22, 16, 34, 0.94)',
      surfacePanel: '#161022',
      surfaceBar: 'rgba(12, 9, 19, 0.92)',
      surfaceTile: 'rgba(255, 255, 255, 0.055)',
      border: 'rgba(167, 139, 250, 0.16)',
      borderHover: 'rgba(251, 191, 36, 0.4)',
      orb1: 'rgba(124, 58, 237, 0.1)',
      orb2: 'rgba(245, 158, 11, 0.08)',
      orb3: 'rgba(88, 28, 135, 0.14)',
      dockBg: 'linear-gradient(180deg, rgba(27, 18, 43, 0.96) 0%, rgba(14, 9, 23, 0.99) 100%)',
      dockDrawer: 'linear-gradient(180deg, rgba(29, 19, 46, 0.97) 0%, rgba(15, 10, 24, 0.99) 100%)',
      fabGradient: 'linear-gradient(145deg, #FDE68A 0%, #F59E0B 55%, #7C3AED 100%)',
      fabShadow: 'rgba(245, 158, 11, 0.42)',
      veilBg: 'rgba(9, 7, 14, 0.9)',
      activePillBg: 'rgba(124, 58, 237, 0.34)',
      activePillText: '#FDE68A',
      metaThemeColor: '#09070E',
    },
  },
  {
    id: 'arctic-glass',
    code: '04',
    name: 'Arctic Glass',
    subtitle: 'Crisp Ice Blue, Frost Silver & Pearl Slate',
    previewGradient: 'linear-gradient(135deg, #0369A1 0%, #38BDF8 54%, #CBD5E1 100%)',
    swatches: ['#0284C7', '#38BDF8', '#94A3B8'],
    light: {
      bg: '#F3F7FB',
      fg: '#0C1F33',
      muted: '#526B82',
      accent: '#0284C7',
      accentStrong: '#0369A1',
      accentSoft: 'rgba(2, 132, 199, 0.11)',
      gradient: 'linear-gradient(135deg, #0369A1 0%, #0EA5E9 55%, #38BDF8 100%)',
      heroGradient: 'linear-gradient(135deg, #0C4A6E 0%, #0284C7 58%, #0EA5E9 100%)',
      surface: 'rgba(255, 255, 255, 0.98)',
      surfacePanel: '#FFFFFF',
      surfaceBar: 'rgba(255, 255, 255, 0.92)',
      surfaceTile: '#E8F4FE',
      border: 'rgba(15, 23, 42, 0.08)',
      borderHover: 'rgba(14, 165, 233, 0.36)',
      orb1: 'rgba(125, 211, 252, 0.14)',
      orb2: 'rgba(186, 230, 253, 0.16)',
      orb3: 'rgba(148, 163, 184, 0.1)',
      dockBg: 'linear-gradient(180deg, rgba(14, 34, 56, 0.96) 0%, rgba(10, 24, 41, 0.99) 100%)',
      dockDrawer: 'linear-gradient(180deg, rgba(16, 39, 64, 0.97) 0%, rgba(10, 24, 41, 0.99) 100%)',
      fabGradient: 'linear-gradient(145deg, #38BDF8 0%, #0EA5E9 55%, #0369A1 100%)',
      fabShadow: 'rgba(14, 165, 233, 0.42)',
      veilBg: 'rgba(243, 247, 251, 0.92)',
      activePillBg: '#0369A1',
      activePillText: '#FFFFFF',
      metaThemeColor: '#F3F7FB',
    },
    dark: {
      bg: '#071019',
      fg: '#F0F7FF',
      muted: '#8DA9C4',
      accent: '#38BDF8',
      accentStrong: '#7DD3FC',
      accentSoft: 'rgba(56, 189, 248, 0.14)',
      gradient: 'linear-gradient(135deg, #0C4A6E 0%, #0284C7 54%, #38BDF8 100%)',
      heroGradient: 'linear-gradient(135deg, #082F49 0%, #0369A1 58%, #0EA5E9 100%)',
      surface: 'rgba(13, 26, 40, 0.94)',
      surfacePanel: '#0D1A28',
      surfaceBar: 'rgba(8, 17, 26, 0.92)',
      surfaceTile: 'rgba(255, 255, 255, 0.055)',
      border: 'rgba(148, 163, 184, 0.14)',
      borderHover: 'rgba(56, 189, 248, 0.38)',
      orb1: 'rgba(56, 189, 248, 0.08)',
      orb2: 'rgba(2, 132, 199, 0.12)',
      orb3: 'rgba(148, 163, 184, 0.08)',
      dockBg: 'linear-gradient(180deg, rgba(14, 30, 48, 0.96) 0%, rgba(9, 20, 33, 0.99) 100%)',
      dockDrawer: 'linear-gradient(180deg, rgba(15, 34, 54, 0.97) 0%, rgba(9, 20, 33, 0.99) 100%)',
      fabGradient: 'linear-gradient(145deg, #7DD3FC 0%, #38BDF8 55%, #0284C7 100%)',
      fabShadow: 'rgba(56, 189, 248, 0.42)',
      veilBg: 'rgba(7, 16, 25, 0.9)',
      activePillBg: 'rgba(2, 132, 199, 0.34)',
      activePillText: '#BAE6FD',
      metaThemeColor: '#071019',
    },
  },
  {
    id: 'sunset-flame',
    code: '05',
    name: 'Sunset Flame',
    subtitle: 'Vibrant Sunset Orange, Coral & Crimson Gold',
    previewGradient: 'linear-gradient(135deg, #EA580C 0%, #F43F5E 55%, #FBBF24 100%)',
    swatches: ['#EA580C', '#F43F5E', '#FBBF24'],
    light: {
      bg: '#FCF7F4',
      fg: '#26110D',
      muted: '#78554E',
      accent: '#EA580C',
      accentStrong: '#E11D48',
      accentSoft: 'rgba(234, 88, 12, 0.11)',
      gradient: 'linear-gradient(135deg, #C2410C 0%, #EA580C 48%, #E11D48 100%)',
      heroGradient: 'linear-gradient(135deg, #7C2D12 0%, #EA580C 54%, #BE123C 100%)',
      surface: 'rgba(255, 255, 255, 0.98)',
      surfacePanel: '#FFFFFF',
      surfaceBar: 'rgba(255, 255, 255, 0.92)',
      surfaceTile: '#FFF1EA',
      border: 'rgba(15, 23, 42, 0.08)',
      borderHover: 'rgba(234, 88, 12, 0.34)',
      orb1: 'rgba(251, 146, 60, 0.12)',
      orb2: 'rgba(251, 113, 133, 0.08)',
      orb3: 'rgba(251, 191, 36, 0.1)',
      dockBg: 'linear-gradient(180deg, rgba(43, 18, 16, 0.96) 0%, rgba(24, 10, 10, 0.99) 100%)',
      dockDrawer: 'linear-gradient(180deg, rgba(48, 20, 18, 0.97) 0%, rgba(24, 10, 10, 0.99) 100%)',
      fabGradient: 'linear-gradient(145deg, #FB923C 0%, #EA580C 52%, #E11D48 100%)',
      fabShadow: 'rgba(234, 88, 12, 0.42)',
      veilBg: 'rgba(252, 247, 244, 0.92)',
      activePillBg: '#C2410C',
      activePillText: '#FFFFFF',
      metaThemeColor: '#FCF7F4',
    },
    dark: {
      bg: '#120908',
      fg: '#FFF5F2',
      muted: '#C8A29A',
      accent: '#FB923C',
      accentStrong: '#FB7185',
      accentSoft: 'rgba(251, 146, 60, 0.14)',
      gradient: 'linear-gradient(135deg, #9A3412 0%, #EA580C 48%, #E11D48 100%)',
      heroGradient: 'linear-gradient(135deg, #431407 0%, #C2410C 52%, #9F1239 100%)',
      surface: 'rgba(28, 14, 13, 0.94)',
      surfacePanel: '#1C0E0D',
      surfaceBar: 'rgba(18, 9, 8, 0.92)',
      surfaceTile: 'rgba(255, 255, 255, 0.055)',
      border: 'rgba(251, 146, 60, 0.16)',
      borderHover: 'rgba(251, 113, 133, 0.4)',
      orb1: 'rgba(234, 88, 12, 0.1)',
      orb2: 'rgba(225, 29, 72, 0.1)',
      orb3: 'rgba(245, 158, 11, 0.08)',
      dockBg: 'linear-gradient(180deg, rgba(38, 17, 15, 0.96) 0%, rgba(20, 9, 8, 0.99) 100%)',
      dockDrawer: 'linear-gradient(180deg, rgba(42, 18, 16, 0.97) 0%, rgba(20, 9, 8, 0.99) 100%)',
      fabGradient: 'linear-gradient(145deg, #FBBF24 0%, #FB923C 52%, #F43F5E 100%)',
      fabShadow: 'rgba(251, 146, 60, 0.42)',
      veilBg: 'rgba(18, 9, 8, 0.9)',
      activePillBg: 'rgba(234, 88, 12, 0.36)',
      activePillText: '#FED7AA',
      metaThemeColor: '#120908',
    },
  },
];

export const PREFERENCES_STORAGE_KEY = 'roomkhata_preferences_v2';

export const DEFAULT_PREFERENCES: RoomKhataPreferences = {
  paletteTheme: 'emerald-elite',
  themeMode: 'light',
  density: 'comfortable',
  fontScale: 'normal',
  oledBlack: false,
  accentOverride: null,
  dashboardPrefs: {
    showInsights: true,
    showAnalytics: true,
    showTimeline: true,
    showQuickShortcuts: true,
  },
  notificationPrefs: {
    chatAlerts: true,
    dueAlerts: true,
    budgetAlerts: true,
    shiftMessReminders: true,
  },
};

export function loadSavedPreferences(): RoomKhataPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  try {
    const raw = localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RoomKhataPreferences>;
      const validPalette = THEME_PALETTES.some((t) => t.id === parsed.paletteTheme)
        ? (parsed.paletteTheme as PaletteThemeId)
        : DEFAULT_PREFERENCES.paletteTheme;
      const validMode =
        parsed.themeMode === 'light' || parsed.themeMode === 'dark' || parsed.themeMode === 'system'
          ? parsed.themeMode
          : DEFAULT_PREFERENCES.themeMode;
      const validAccent =
        typeof parsed.accentOverride === 'string' &&
        ACCENT_PRESETS.some((p) => p.hex.toLowerCase() === parsed.accentOverride?.toLowerCase())
          ? parsed.accentOverride
          : null;
      return {
        paletteTheme: validPalette,
        themeMode: validMode,
        density: parsed.density === 'compact' ? 'compact' : 'comfortable',
        fontScale: parsed.fontScale === 'large' ? 'large' : 'normal',
        oledBlack: Boolean(parsed.oledBlack),
        accentOverride: validAccent,
        dashboardPrefs: {
          ...DEFAULT_PREFERENCES.dashboardPrefs,
          ...(parsed.dashboardPrefs || {}),
        },
        notificationPrefs: {
          ...DEFAULT_PREFERENCES.notificationPrefs,
          ...(parsed.notificationPrefs || {}),
        },
      };
    }

    // Backwards-compatibility with legacy theme key
    const legacy = localStorage.getItem('roomkhata_theme_v2');
    if (legacy === 'dark' || legacy === 'light') {
      return { ...DEFAULT_PREFERENCES, themeMode: legacy };
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_PREFERENCES;
}

export function savePreferences(prefs: RoomKhataPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
    localStorage.setItem('roomkhata_theme_v2', resolveEffectiveMode(prefs.themeMode));
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveEffectiveMode(mode: ThemeModePreference): 'light' | 'dark' {
  if (mode === 'system') {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  }
  return mode;
}

export function getThemePalette(id: PaletteThemeId): ThemePaletteDefinition {
  return THEME_PALETTES.find((t) => t.id === id) || THEME_PALETTES[0];
}

export function applyThemeEngineToDom(prefs: RoomKhataPreferences): 'light' | 'dark' {
  const effective = resolveEffectiveMode(prefs.themeMode);
  if (typeof document === 'undefined') return effective;

  const palette = getThemePalette(prefs.paletteTheme);
  const tokens = effective === 'dark' ? palette.dark : palette.light;
  const root = document.documentElement;

  if (effective === 'light') {
    root.classList.add('theme-light');
    root.classList.remove('theme-dark', 'dark');
    root.style.colorScheme = 'light';
  } else {
    root.classList.add('theme-dark', 'dark');
    root.classList.remove('theme-light');
    root.style.colorScheme = 'dark';
  }

  const isOled = effective === 'dark' && Boolean(prefs.oledBlack);
  const accentPreset = prefs.accentOverride
    ? ACCENT_PRESETS.find((p) => p.hex.toLowerCase() === prefs.accentOverride?.toLowerCase()) || null
    : null;

  root.setAttribute('data-rk-theme', palette.id);
  root.setAttribute('data-density', prefs.density);
  root.setAttribute('data-font-scale', prefs.fontScale);
  if (isOled) {
    root.setAttribute('data-oled', 'true');
  } else {
    root.removeAttribute('data-oled');
  }

  const effectiveBg = isOled ? '#000000' : tokens.bg;
  const effectiveSurface = isOled ? 'rgba(11, 11, 14, 0.94)' : tokens.surface;
  const effectiveSurfacePanel = isOled ? '#0B0B0E' : tokens.surfacePanel;
  const effectiveSurfaceBar = isOled ? 'rgba(0, 0, 0, 0.9)' : tokens.surfaceBar;
  const effectiveSurfaceTile = isOled ? 'rgba(255, 255, 255, 0.055)' : tokens.surfaceTile;
  const effectiveBorder = isOled ? 'rgba(255, 255, 255, 0.11)' : tokens.border;
  const effectiveVeil = isOled ? 'rgba(0, 0, 0, 0.92)' : tokens.veilBg;

  const effectiveAccent = accentPreset
    ? effective === 'dark'
      ? accentPreset.hex
      : accentPreset.strong
    : tokens.accent;
  const effectiveAccentStrong = accentPreset ? accentPreset.strong : tokens.accentStrong;
  const effectiveAccentSoft = accentPreset ? accentPreset.soft : tokens.accentSoft;
  const effectiveGradient = accentPreset ? accentPreset.gradient : tokens.gradient;
  const effectiveFabGradient = accentPreset ? accentPreset.fabGradient : tokens.fabGradient;
  const effectivePillBg = accentPreset ? accentPreset.pillBg : tokens.activePillBg;
  const effectivePillText = accentPreset
    ? effective === 'dark'
      ? accentPreset.pillText
      : '#FFFFFF'
    : tokens.activePillText;
  const effectiveBorderHover = accentPreset ? `${accentPreset.hex}66` : tokens.borderHover;
  const effectiveFabShadow = accentPreset ? `${accentPreset.hex}66` : tokens.fabShadow;

  const vars: Record<string, string> = {
    '--rk-bg': effectiveBg,
    '--rk-fg': tokens.fg,
    '--rk-muted': tokens.muted,
    '--rk-pine': effectiveAccentStrong,
    '--rk-mint': effectiveAccent,
    '--rk-accent': effectiveAccent,
    '--rk-accent-strong': effectiveAccentStrong,
    '--rk-accent-soft': effectiveAccentSoft,
    '--rk-gradient': effectiveGradient,
    '--rk-hero-gradient': accentPreset ? accentPreset.gradient : tokens.heroGradient,
    '--rk-surface': effectiveSurface,
    '--rk-surface-panel': effectiveSurfacePanel,
    '--rk-surface-bar': effectiveSurfaceBar,
    '--rk-surface-tile': effectiveSurfaceTile,
    '--rk-border': effectiveBorder,
    '--rk-border-hover': effectiveBorderHover,
    '--rk-orb-1': isOled ? 'rgba(255, 255, 255, 0.025)' : tokens.orb1,
    '--rk-orb-2': isOled ? 'rgba(0, 0, 0, 0)' : tokens.orb2,
    '--rk-orb-3': isOled ? 'rgba(0, 0, 0, 0)' : tokens.orb3,
    '--rk-dock': isOled
      ? 'linear-gradient(180deg, rgba(14, 14, 18, 0.97) 0%, rgba(0, 0, 0, 0.99) 100%)'
      : tokens.dockBg,
    '--rk-dock-drawer': isOled
      ? 'linear-gradient(180deg, rgba(16, 16, 20, 0.98) 0%, rgba(0, 0, 0, 0.99) 100%)'
      : tokens.dockDrawer,
    '--rk-fab-gradient': effectiveFabGradient,
    '--rk-fab-shadow': effectiveFabShadow,
    '--rk-veil-bg': effectiveVeil,
    '--rk-pill-active-bg': effectivePillBg,
    '--rk-pill-active-text': effectivePillText,
  };

  Object.entries(vars).forEach(([key, val]) => {
    root.style.setProperty(key, val);
  });

  syncNativeSystemBars(effective === 'dark', effectiveBg);

  return effective;
}
