export interface AppFeatureHighlight {
  id: string;
  title: string;
  description: string;
  tabTarget?: string;
  accent: 'emerald' | 'sky' | 'amber' | 'violet';
}

export const APP_VERSION = '3.4.0';
export const APP_BUILD_ID = '2026.12.22.340';
export const APP_RELEASE_DATE = 'Dec 22, 2026';
export const APP_RELEASE_TITLE = 'RoomKhata 3.4.0 — Album Art Color Sync & Sleep Timer';

export const LATEST_WHATS_NEW: AppFeatureHighlight[] = [
  {
    id: 'album_color_sync',
    title: 'Album Art Color Sync & Sleep Timer',
    description:
      'Music glow, equalizer, dock, and player automatically match your current song cover colors, with a smooth 15–60 min sleep timer fade-out.',
    tabTarget: 'music',
    accent: 'violet',
  },
  {
    id: 'dashboard_services_dock',
    title: 'Zero-Scroll Dashboard Cockpit & Privacy Mode',
    description:
      'Compact tabbed cockpit (Overview, Charts, Insights, Quick Apps), 1-tap Privacy Hide ₹ toggle, Roommate Balance Radar, and live music controls.',
    tabTarget: 'dashboard',
    accent: 'emerald',
  },
  {
    id: 'smart_keyboard',
    title: 'Smart Keyboard Auto-Correct & Suggestions',
    description:
      'Natural-language typing across chat, search, and notes enables auto-correct and suggestions while keeping emails, IDs, and OTPs exact.',
    tabTarget: 'messenger',
    accent: 'sky',
  },
  {
    id: 'live_ai_voice_calls',
    title: 'Direct Ask Sky AI, Calls & Spotify Music',
    description:
      'Pre-connected to your live server for instant AI replies, voice calls, Google Sign-In, and full Spotify playlist imports inside the APK.',
    tabTarget: 'music',
    accent: 'amber',
  },
];
