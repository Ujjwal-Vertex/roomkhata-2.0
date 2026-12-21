export interface AppFeatureHighlight {
  id: string;
  title: string;
  description: string;
  tabTarget?: string;
  accent: 'emerald' | 'sky' | 'amber' | 'violet';
}

export const APP_VERSION = '3.2.2';
export const APP_BUILD_ID = '2026.12.16.322';
export const APP_RELEASE_DATE = 'Dec 16, 2026';
export const APP_RELEASE_TITLE = 'ROOMKHATA 3.2.2 — Auto-Sync AI, Google Sign-In & Spotify';

export const LATEST_WHATS_NEW: AppFeatureHighlight[] = [
  {
    id: 'google_signin',
    title: 'Continue with Google (APK & Web)',
    description:
      'Keep Email & Password login first or sign in fast with Continue with Google on both the Android APK and browser.',
    accent: 'sky',
  },
  {
    id: 'spotify_playlist_music',
    title: 'Spotify Playlist Import & Full Songs',
    description:
      'Paste any public Spotify playlist, album, track, or share link (up to 100 tracks) and play full-length songs smoothly.',
    tabTarget: 'music',
    accent: 'emerald',
  },
  {
    id: 'sky_voice_call',
    title: 'Faster Ask Sky AI & Live Voice Calls',
    description:
      'Quicker first-try AI replies, automatic connection recovery, polished voice picker, and 1-tap Open in Chrome support.',
    tabTarget: 'messenger',
    accent: 'amber',
  },
  {
    id: 'private_wallet',
    title: 'Private Personal Wallet Vault',
    description:
      'Track your personal income, EMIs, and savings privately in a dedicated owner-only ledger.',
    tabTarget: 'personal_wallet',
    accent: 'violet',
  },
];
