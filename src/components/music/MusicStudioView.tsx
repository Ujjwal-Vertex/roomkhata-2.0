import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { useTheme } from '../../context/ThemeContext';
import { useMusic } from '../../context/MusicContext';
import {
  AMBIENT_PRESETS,
  BUILTIN_AMBIENT_TRACKS,
  looksLikeSpotifyInput,
  musicService,
  type SpotifyCollection,
  type SpotifyImportedTrack,
} from '../../services/musicService';
import { triggerHaptic } from '../../lib/haptics';
import { MusicTrack } from '../../types';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Shuffle,
  Volume2,
  Search,
  Music2,
  Disc3,
  Plus,
  Trash2,
  Upload,
  Link2,
  Radio,
  ListMusic,
  Loader2,
  Sparkles,
  X,
  Palette,
  Moon,
} from 'lucide-react';

interface Props {
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (err: string) => void;
}

const MOOD_CHIPS = [
  'Arijit Singh',
  'Hindi Lo-Fi',
  'Punjabi Hits',
  'Bollywood Romantic',
  '90s Hindi Hits',
  'English Chill',
];

function formatTimeSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const MusicStudioView: React.FC<Props> = ({
  onNotifySuccess,
  onNotifyError,
}) => {
  const { currentUser, userProfile } = useAuth();
  const { roomId } = useRoom();
  const { isDark } = useTheme();
  const {
    currentTrack,
    roomQueue,
    isPlaying,
    isBuffering,
    currentTimeSec,
    durationSec,
    volume,
    isRepeatOne,
    isShuffle,
    spotifyEmbedUrl,
    spotifyCollection,
    albumPalette,
    albumColorSyncEnabled,
    sleepTimerMinutes,
    sleepTimerRemainingSec,
    playTrack,
    togglePlayPause,
    playNext,
    playPrev,
    seekTo,
    setVolume,
    toggleRepeatOne,
    toggleShuffle,
    setSpotifyCollection,
    setAlbumColorSyncEnabled,
    setSleepTimer,
  } = useMusic();

  const useSyncPalette = albumColorSyncEnabled && !albumPalette.isDefault;
  const heroPrimary = useSyncPalette ? albumPalette.primary : '#10B981';
  const heroSecondary = useSyncPalette ? albumPalette.secondary : '#06B6D4';
  const heroAccent = useSyncPalette ? albumPalette.accent : '#EC4899';
  const sleepOptions: Array<number | null> = [null, 15, 30, 45, 60];

  const [queryText, setQueryText] = useState('');
  const [searchResults, setSearchResults] = useState<MusicTrack[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeDeck, setActiveDeck] = useState<'discover' | 'ambient' | 'queue' | 'spotify'>(
    'discover'
  );
  const [spotifyInput, setSpotifyInput] = useState('');
  const [loadingSpotify, setLoadingSpotify] = useState(false);
  const [matchingSpotifyTrackId, setMatchingSpotifyTrackId] = useState<string | null>(null);
  const [showSpotifyEmbed, setShowSpotifyEmbed] = useState(false);
  const [customStreamInput, setCustomStreamInput] = useState('');
  const [customStreamTitle, setCustomStreamTitle] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const didAutoLoadRef = useRef(false);
  const resolvedSpotifyMapRef = useRef<Map<string, MusicTrack>>(new Map());

  const userName = userProfile?.name || currentUser?.displayName || 'Roommate';

  const loadSpotifyFromInput = async (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) return;
    setLoadingSpotify(true);
    setActiveDeck('spotify');
    triggerHaptic('selection');
    try {
      const col: SpotifyCollection = await musicService.resolveSpotify(cleaned);
      setSpotifyCollection(col);
      setShowSpotifyEmbed(col.tracks.length === 0);
      if (col.tracks.length > 0) {
        onNotifySuccess(
          `Loaded "${col.title}" (${col.tracks.length} song${col.tracks.length === 1 ? '' : 's'}). Tap any song to play full length!`
        );
      } else {
        onNotifySuccess(`Loaded "${col.title}" in Spotify player.`);
      }
    } catch (err) {
      onNotifyError(
        err instanceof Error
          ? err.message
          : 'Could not load that Spotify link. Paste a public playlist, album, or track URL.'
      );
    } finally {
      setLoadingSpotify(false);
    }
  };

  const buildSpotifyQueue = (col: SpotifyCollection): MusicTrack[] => {
    return col.tracks.map((t) => {
      const cached = resolvedSpotifyMapRef.current.get(t.id);
      if (cached) return cached;
      return {
        id: `sp_${t.id}`,
        title: t.title,
        artist: t.artist || col.subtitle || 'Spotify',
        album: col.title,
        artworkUrl: t.artworkUrl || col.artworkUrl,
        previewUrl: '',
        spotifyUriOrUrl: t.spotifyUri || `spotify:track:${t.id}`,
        durationSec: t.durationSec || 210,
        source: 'spotify',
      };
    });
  };

  const handlePlaySpotifyTrack = async (track: SpotifyImportedTrack, col: SpotifyCollection) => {
    const trackKey = `sp_${track.id}`;
    if (currentTrack?.id === trackKey) {
      togglePlayPause();
      return;
    }
    triggerHaptic('medium');
    const cached = resolvedSpotifyMapRef.current.get(track.id);
    if (cached) {
      playTrack(cached, buildSpotifyQueue(col));
      return;
    }
    setMatchingSpotifyTrackId(track.id);
    try {
      const matched = await musicService.matchSpotifyTrackToFullSong(track, col.artworkUrl);
      resolvedSpotifyMapRef.current.set(track.id, matched);
      playTrack(matched, buildSpotifyQueue(col));
    } catch (err) {
      onNotifyError(
        err instanceof Error ? err.message : `Could not play "${track.title}".`
      );
    } finally {
      setMatchingSpotifyTrackId((curr) => (curr === track.id ? null : curr));
    }
  };

  const handleAddSpotifyTrackToQueue = async (
    track: SpotifyImportedTrack,
    col: SpotifyCollection
  ) => {
    setMatchingSpotifyTrackId(track.id);
    try {
      let matched = resolvedSpotifyMapRef.current.get(track.id);
      if (!matched) {
        matched = await musicService.matchSpotifyTrackToFullSong(track, col.artworkUrl);
        resolvedSpotifyMapRef.current.set(track.id, matched);
      }
      await handleAddToRoomQueue(matched);
    } catch {
      onNotifyError(`Could not queue "${track.title}".`);
    } finally {
      setMatchingSpotifyTrackId((curr) => (curr === track.id ? null : curr));
    }
  };

  const handleSearch = async (term: string, silent = false) => {
    const q = term.trim();
    if (!q) return;
    if (!silent && looksLikeSpotifyInput(q)) {
      setSpotifyInput(q);
      setQueryText('');
      await loadSpotifyFromInput(q);
      return;
    }
    if (!silent) setQueryText(q);
    setSearching(true);
    if (!silent) triggerHaptic('selection');
    try {
      const tracks = await musicService.searchSongs(q);
      setSearchResults(tracks);
      if (tracks.length === 0 && !silent) {
        onNotifyError('No matching full songs found for that search. Try another artist or song!');
      }
    } catch {
      if (!silent) {
        onNotifyError('Could not load song search right now — Offline Ambient tracks are ready!');
      }
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (didAutoLoadRef.current || !currentUser) return;
    didAutoLoadRef.current = true;
    void handleSearch('Arijit Singh', true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid]);

  const handleUploadLocalAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isAudioMime = file.type.startsWith('audio/');
    const isAudioExt = /\.(mp3|m4a|aac|wav|ogg|flac|opus|webm)$/i.test(file.name || '');
    if (!isAudioMime && !isAudioExt) {
      onNotifyError('Please select a valid MP3, M4A, or WAV audio file.');
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const localTrack: MusicTrack = {
      id: `local_${Date.now()}`,
      title: file.name.replace(/\.[^/.]+$/, ''),
      artist: 'My Device Audio',
      album: 'Local File · Zero Internet Needed',
      previewUrl: objectUrl,
      durationSec: 180,
      source: 'url',
    };
    playTrack(localTrack);
    onNotifySuccess('Playing local audio smoothly across the app!');
  };

  const handlePlayCustomStream = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = customStreamInput.trim();
    if (!raw.startsWith('https://') && !raw.startsWith('http://')) {
      onNotifyError('Please enter a valid audio URL (https://...)');
      return;
    }
    const track: MusicTrack = {
      id: `stream_${Date.now()}`,
      title: customStreamTitle.trim() || 'Custom Audio Stream',
      artist: 'Direct Stream',
      previewUrl: raw,
      durationSec: 240,
      source: 'url',
    };
    playTrack(track);
    setCustomStreamInput('');
    setCustomStreamTitle('');
  };

  const handleLoadSpotify = (e: React.FormEvent) => {
    e.preventDefault();
    void loadSpotifyFromInput(spotifyInput);
  };

  const handleAddToRoomQueue = async (track: MusicTrack) => {
    if (!roomId || !currentUser) return;
    triggerHaptic('selection');
    try {
      await musicService.addToRoomQueue(roomId, track, {
        uid: currentUser.uid,
        name: userName,
      });
      onNotifySuccess(`Added "${track.title}" to Room Queue`);
    } catch {
      onNotifyError('Could not add song to room queue.');
    }
  };

  const heroTrack = currentTrack || BUILTIN_AMBIENT_TRACKS[0];
  const heroAmbient =
    heroTrack.source === 'ambient'
      ? AMBIENT_PRESETS[heroTrack.ambientPresetId || 'rain_lofi']
      : undefined;

  const combinedPlayableQueue = useMemo(() => {
    return [...roomQueue, ...searchResults, ...BUILTIN_AMBIENT_TRACKS];
  }, [roomQueue, searchResults]);

  const progressPct =
    durationSec > 0 ? Math.min(100, Math.round((currentTimeSec / durationSec) * 100)) : 0;

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Apple Liquid Glass Now Playing Stage */}
      <div
        className={`relative overflow-hidden rounded-[30px] border p-5 sm:p-6 backdrop-blur-2xl ${
          isDark
            ? 'bg-white/[0.045] border-white/15 text-white shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.18)]'
            : 'bg-white/72 border-white/80 text-slate-900 shadow-[0_24px_54px_-18px_rgba(20,61,46,0.18),inset_0_1px_0_rgba(255,255,255,0.95)]'
        }`}
      >
        {/* Ambient blurred backdrop glow synced to album cover */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full blur-3xl opacity-45 transition-all duration-1000"
          style={{
            background: useSyncPalette
              ? `radial-gradient(circle, rgba(${albumPalette.rgb1},0.7), rgba(${albumPalette.rgb2},0.45), transparent 72%)`
              : heroAmbient?.gradient ||
                'radial-gradient(circle, rgba(52,199,130,0.6), rgba(56,189,248,0.4))',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full blur-3xl opacity-30 transition-all duration-1000"
          style={{
            background: useSyncPalette
              ? `radial-gradient(circle, rgba(${albumPalette.rgb3},0.65), transparent 70%)`
              : 'radial-gradient(circle, rgba(99,102,241,0.45), transparent 70%)',
          }}
        />

        <div className="relative z-10 flex flex-col md:flex-row items-center gap-5">
          {/* Frosted Glass Album Art */}
          <div
            className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-[24px] overflow-hidden shrink-0 border-2 transition-all duration-700"
            style={{
              borderColor: useSyncPalette ? `${heroPrimary}99` : 'rgba(255,255,255,0.25)',
              boxShadow: isPlaying
                ? `0 20px 44px -10px rgba(${useSyncPalette ? albumPalette.rgb1 : '16, 185, 129'}, 0.52)`
                : '0 16px 32px -12px rgba(0,0,0,0.35)',
            }}
          >
            {heroTrack.artworkUrl ? (
              <img
                src={heroTrack.artworkUrl}
                alt={heroTrack.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div
                className="w-full h-full flex items-center justify-center text-white"
                style={{
                  background:
                    heroAmbient?.gradient ||
                    'linear-gradient(135deg, #10b981, #0ea5e9)',
                }}
              >
                <Disc3 className={`w-14 h-14 ${isPlaying ? 'animate-spin' : ''}`} />
              </div>
            )}
          </div>

          {/* Info + Seek + Controls */}
          <div className="flex-1 w-full min-w-0">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold transition-colors duration-700"
                style={{
                  backgroundColor: useSyncPalette ? `rgba(${albumPalette.rgb1}, 0.16)` : 'rgba(16,185,129,0.15)',
                  color: useSyncPalette ? heroPrimary : '#10B981',
                }}
              >
                <Radio className="w-3 h-3" />
                <span>
                  {heroTrack.source === 'ambient'
                    ? 'Zero-Buffer Offline Studio'
                    : isBuffering
                    ? 'Buffering...'
                    : heroTrack.source === 'itunes'
                    ? 'Preview Track (30s)'
                    : 'Full Song · Uninterrupted'}
                </span>
              </span>

              {/* Live Animated Sound Equalizer */}
              <div className="flex items-end gap-0.5 h-4">
                {[0.5, 0.9, 0.65, 1, 0.45].map((h, idx) => (
                  <motion.span
                    key={idx}
                    animate={{
                      height: isPlaying ? ['25%', `${Math.round(h * 100)}%`, '30%'] : '25%',
                    }}
                    transition={{
                      repeat: isPlaying ? Infinity : 0,
                      duration: 0.55 + idx * 0.11,
                      ease: 'easeInOut',
                    }}
                    className="w-1 rounded-full transition-colors duration-700"
                    style={{
                      backgroundColor: [heroPrimary, heroSecondary, heroAccent, heroPrimary, heroSecondary][idx],
                    }}
                  />
                ))}
              </div>
            </div>

            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight truncate">
              {heroTrack.title}
            </h2>
            <p className="text-xs opacity-75 truncate">{heroTrack.artist}</p>

            {/* Seek Slider */}
            <div className="mt-3 space-y-1">
              <input
                type="range"
                min={0}
                max={Math.max(1, Math.floor(durationSec))}
                value={Math.min(Math.floor(currentTimeSec), Math.floor(durationSec))}
                onChange={(e) => seekTo(Number(e.target.value))}
                aria-label="Track progress"
                className="w-full accent-emerald-500 h-1.5 rounded-full cursor-pointer"
              />
              <div className="flex items-center justify-between text-[10.5px] font-mono opacity-65 tabular-nums">
                <span>{formatTimeSec(currentTimeSec)}</span>
                <span>{progressPct}% · {formatTimeSec(durationSec)}</span>
              </div>
            </div>

            {/* Playback Buttons + Volume */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    toggleShuffle();
                  }}
                  aria-label="Toggle shuffle"
                  className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                    isShuffle
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'hover:bg-white/10 opacity-70'
                  }`}
                >
                  <Shuffle className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    playPrev();
                  }}
                  aria-label="Previous track"
                  className="w-10 h-10 rounded-xl hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <SkipBack className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('medium');
                    if (!currentTrack) {
                      playTrack(BUILTIN_AMBIENT_TRACKS[0], combinedPlayableQueue);
                    } else {
                      togglePlayPause();
                    }
                  }}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shadow-lg transition-transform active:scale-92 cursor-pointer"
                  style={{
                    background: useSyncPalette
                      ? `linear-gradient(135deg, ${heroPrimary}, ${heroSecondary}, ${heroAccent})`
                      : 'var(--rk-gradient)',
                  }}
                >
                  {isPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current translate-x-[1px]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    playNext();
                  }}
                  aria-label="Next track"
                  className="w-10 h-10 rounded-xl hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <SkipForward className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    toggleRepeatOne();
                  }}
                  aria-label="Toggle repeat one"
                  className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                    isRepeatOne
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'hover:bg-white/10 opacity-70'
                  }`}
                >
                  <Repeat className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2 min-w-[125px]">
                <Volume2 className="w-4 h-4 opacity-70 shrink-0" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  aria-label="Music volume"
                  className="w-24 accent-emerald-500 h-1.5 cursor-pointer"
                />
              </div>
            </div>

            {/* Album Art Color Sync Toggle & Sleep Timer Bar */}
            <div className="mt-3.5 pt-3 border-t border-current/10 flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setAlbumColorSyncEnabled(!albumColorSyncEnabled);
                  onNotifySuccess(
                    !albumColorSyncEnabled
                      ? 'Album Art Color Sync ON — app glow matches song cover!'
                      : 'Album Art Color Sync OFF — using classic rainbow glow.'
                  );
                }}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                  albumColorSyncEnabled
                    ? isDark
                      ? 'bg-white/10 border-white/20 text-white'
                      : 'bg-slate-900/5 border-slate-900/15 text-slate-900'
                    : isDark
                    ? 'bg-white/[0.03] border-white/10 text-slate-400'
                    : 'bg-white/50 border-slate-200 text-slate-500'
                }`}
              >
                <Palette className="w-3.5 h-3.5 shrink-0" style={{ color: heroPrimary }} />
                <span>Color Sync: {albumColorSyncEnabled ? 'ON' : 'OFF'}</span>
                <span className="inline-flex items-center gap-1 ml-0.5" aria-hidden="true">
                  {[heroPrimary, heroSecondary, heroAccent].map((col, idx) => (
                    <span
                      key={idx}
                      className="w-2.5 h-2.5 rounded-full ring-1 ring-white/30 transition-colors duration-700"
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </span>
              </button>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold opacity-75 mr-0.5">
                  <Moon className="w-3.5 h-3.5 text-amber-400" />
                  <span>
                    {sleepTimerRemainingSec > 0
                      ? `Sleep ${formatTimeSec(sleepTimerRemainingSec)}`
                      : 'Sleep'}
                  </span>
                </span>
                {sleepOptions.map((mins) => {
                  const selected = mins === null ? sleepTimerMinutes === null : sleepTimerMinutes === mins;
                  return (
                    <button
                      key={mins === null ? 'off' : String(mins)}
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setSleepTimer(mins);
                        if (mins) {
                          onNotifySuccess(`Sleep timer set for ${mins} min (smooth fade-out).`);
                        } else {
                          onNotifySuccess('Sleep timer turned off.');
                        }
                      }}
                      className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition-all cursor-pointer tabular-nums ${
                        selected
                          ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-xs'
                          : isDark
                          ? 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                          : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white'
                      }`}
                    >
                      {mins === null ? 'Off' : `${mins}m`}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Section Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {[
          { id: 'discover', label: 'Search Songs', icon: Search },
          { id: 'ambient', label: 'Offline Chill & Rain', icon: Sparkles },
          { id: 'queue', label: `Room Queue (${roomQueue.length})`, icon: ListMusic },
          { id: 'spotify', label: 'Spotify & Own Audio', icon: Music2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeDeck === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setActiveDeck(tab.id as typeof activeDeck);
              }}
              className={`min-h-[40px] px-3.5 py-2 rounded-2xl text-xs font-bold flex items-center gap-1.5 border whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                active
                  ? 'text-white border-transparent shadow-sm'
                  : isDark
                  ? 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.08]'
                  : 'bg-white/80 border-slate-200 text-slate-700 hover:bg-white'
              }`}
              style={active ? { background: 'var(--rk-gradient)' } : undefined}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Deck 1: Search Real Songs */}
      {activeDeck === 'discover' && (
        <div
          className={`rounded-[26px] border p-4 sm:p-5 backdrop-blur-xl space-y-4 ${
            isDark
              ? 'bg-white/[0.04] border-white/12'
              : 'bg-white/82 border-slate-200/80 shadow-xs'
          }`}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSearch(queryText || 'hindi lofi chill');
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search Hindi, Punjabi, English songs or paste Spotify link..."
              className={`flex-1 px-4 py-2.5 rounded-2xl text-xs sm:text-sm border focus:outline-none ${
                isDark
                  ? 'bg-black/35 border-white/15 text-white placeholder-slate-400'
                  : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
              }`}
            />
            <button
              type="submit"
              disabled={searching}
              className="min-h-[42px] px-4 rounded-2xl text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              style={{ background: 'var(--rk-gradient)' }}
            >
              {searching ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              <span>Search</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {MOOD_CHIPS.map((mood) => (
              <button
                key={mood}
                type="button"
                onClick={() => void handleSearch(mood)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
                    : 'bg-emerald-50/70 hover:bg-emerald-100 border-emerald-200 text-emerald-900'
                }`}
              >
                {mood}
              </button>
            ))}
          </div>

          {searchResults.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {searchResults.map((track) => {
                const isCurr = currentTrack?.id === track.id;
                return (
                  <div
                    key={track.id}
                    className={`p-2.5 rounded-2xl border flex items-center gap-3 transition-all ${
                      isCurr
                        ? 'border-emerald-400 bg-emerald-500/12'
                        : isDark
                        ? 'bg-white/[0.03] border-white/10 hover:bg-white/[0.06]'
                        : 'bg-white border-slate-200 hover:border-emerald-300'
                    }`}
                  >
                    <img
                      src={track.artworkUrl || ''}
                      alt={track.title}
                      className="w-12 h-12 rounded-xl object-cover shrink-0 bg-slate-800"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold truncate">{track.title}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <p className="text-[11px] opacity-70 truncate">{track.artist}</p>
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-md bg-emerald-500/15 text-emerald-500 font-bold shrink-0">
                          {track.source === 'itunes' ? '30s' : `Full · ${formatTimeSec(track.durationSec || 210)}`}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => (isCurr ? togglePlayPause() : playTrack(track, searchResults))}
                        aria-label={isCurr && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                        className="w-9 h-9 rounded-xl text-white flex items-center justify-center cursor-pointer"
                        style={{ background: 'var(--rk-gradient)' }}
                      >
                        {isCurr && isPlaying ? (
                          <Pause className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4 translate-x-[1px]" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleAddToRoomQueue(track)}
                        title="Add to Shared Room Queue"
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer ${
                          isDark
                            ? 'bg-white/5 border-white/15 hover:bg-white/10'
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-6 text-xs opacity-70">
              {searching
                ? 'Loading full-length trending tracks...'
                : 'Tap any mood pill above or search any song/artist to stream full tracks continuously!'}
            </div>
          )}
        </div>
      )}

      {/* Deck 2: Zero-Buffer Offline Ambient Mixes */}
      {activeDeck === 'ambient' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {BUILTIN_AMBIENT_TRACKS.map((track) => {
            const spec = AMBIENT_PRESETS[track.ambientPresetId || 'rain_lofi'];
            const isCurr = currentTrack?.id === track.id;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => {
                  triggerHaptic('medium');
                  playTrack(track, BUILTIN_AMBIENT_TRACKS);
                }}
                className={`p-4 rounded-[24px] border text-left flex items-center gap-3.5 transition-all cursor-pointer ${
                  isCurr
                    ? 'border-emerald-400 bg-emerald-500/12 shadow-md'
                    : isDark
                    ? 'bg-white/[0.04] border-white/12 hover:bg-white/[0.08]'
                    : 'bg-white/85 border-slate-200 hover:border-emerald-300'
                }`}
              >
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-md"
                  style={{ background: spec?.gradient }}
                >
                  <Disc3 className={`w-7 h-7 ${isCurr && isPlaying ? 'animate-spin' : ''}`} />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                    Offline · Zero Glitch
                  </span>
                  <p className="text-sm font-extrabold truncate">{track.title}</p>
                  <p className="text-[11px] opacity-70 truncate">{track.album}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Deck 3: Shared Room Queue */}
      {activeDeck === 'queue' && (
        <div
          className={`rounded-[26px] border p-4 sm:p-5 backdrop-blur-xl space-y-3 ${
            isDark
              ? 'bg-white/[0.04] border-white/12'
              : 'bg-white/82 border-slate-200/80 shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold">Shared Room Music Queue</h3>
              <p className="text-[11px] opacity-70">
                Roommates can add songs here — tap Play for non-stop auto-next
              </p>
            </div>
            {roomQueue.length > 0 && (
              <button
                type="button"
                onClick={() => playTrack(roomQueue[0], roomQueue)}
                className="px-3.5 py-2 rounded-xl text-white text-xs font-bold cursor-pointer"
                style={{ background: 'var(--rk-gradient)' }}
              >
                Play All ({roomQueue.length})
              </button>
            )}
          </div>

          {roomQueue.length === 0 ? (
            <p className="text-xs opacity-70 py-6 text-center">
              Room queue is empty. Search songs and tap + to queue tracks for your room.
            </p>
          ) : (
            <div className="space-y-2">
              {roomQueue.map((item) => (
                <div
                  key={item.id}
                  className={`p-2.5 rounded-2xl border flex items-center gap-3 ${
                    currentTrack?.id === item.id
                      ? 'border-emerald-400 bg-emerald-500/12'
                      : isDark
                      ? 'bg-white/[0.03] border-white/10'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => playTrack(item, roomQueue)}
                    className="w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 cursor-pointer"
                    style={{ background: 'var(--rk-gradient)' }}
                  >
                    <Play className="w-4 h-4 translate-x-[1px]" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate">{item.title}</p>
                    <p className="text-[11px] opacity-70 truncate">
                      {item.artist} · Added by {item.addedByName || 'Member'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (roomId) void musicService.removeFromRoomQueue(roomId, item.id);
                    }}
                    aria-label="Remove from queue"
                    className="p-2 text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Deck 4: Spotify Link & Local Audio File / Direct Stream */}
      {activeDeck === 'spotify' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div
            className={`rounded-[26px] border p-4 sm:p-5 backdrop-blur-xl space-y-3 ${
              isDark
                ? 'bg-white/[0.04] border-white/12'
                : 'bg-white/82 border-slate-200/80 shadow-xs'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold flex items-center gap-2">
                <Music2 className="w-4 h-4 text-emerald-500" />
                <span>Spotify Playlist / Track Import</span>
              </h3>
              {(spotifyCollection || spotifyEmbedUrl) && (
                <button
                  type="button"
                  onClick={() => {
                    setSpotifyCollection(null);
                    setSpotifyInput('');
                    setShowSpotifyEmbed(false);
                  }}
                  aria-label="Clear Spotify playlist"
                  className="p-1.5 rounded-lg opacity-65 hover:opacity-100 hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <form onSubmit={handleLoadSpotify} className="flex items-center gap-2">
              <input
                type="text"
                value={spotifyInput}
                onChange={(e) => setSpotifyInput(e.target.value)}
                placeholder="Paste any Spotify playlist/song link or share text..."
                className={`flex-1 min-w-0 px-3 py-2.5 rounded-xl text-xs border focus:outline-none ${
                  isDark
                    ? 'bg-black/35 border-white/15 text-white placeholder-slate-400'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                }`}
              />
              <button
                type="submit"
                disabled={loadingSpotify || !spotifyInput.trim()}
                className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {loadingSpotify ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>{loadingSpotify ? 'Loading' : 'Load'}</span>
              </button>
            </form>

            {spotifyCollection && (
              <div className="space-y-3 pt-1">
                {/* Collection Header */}
                <div
                  className={`p-3 rounded-2xl border flex items-center gap-3 ${
                    isDark ? 'bg-black/25 border-white/10' : 'bg-emerald-50/60 border-emerald-200/80'
                  }`}
                >
                  {spotifyCollection.artworkUrl ? (
                    <img
                      src={spotifyCollection.artworkUrl}
                      alt={spotifyCollection.title}
                      className="w-14 h-14 rounded-xl object-cover shrink-0 shadow-sm bg-slate-800"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-emerald-600/20 text-emerald-400 flex items-center justify-center shrink-0">
                      <ListMusic className="w-6 h-6" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-extrabold truncate">
                      {spotifyCollection.title}
                    </p>
                    <p className="text-[11px] opacity-75 truncate">
                      {spotifyCollection.tracks.length > 0
                        ? `${spotifyCollection.tracks.length} song${spotifyCollection.tracks.length === 1 ? '' : 's'} ready · Full-song playback`
                        : spotifyCollection.subtitle || 'Spotify'}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {spotifyCollection.tracks.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            void handlePlaySpotifyTrack(
                              spotifyCollection.tracks[0],
                              spotifyCollection
                            )
                          }
                          disabled={matchingSpotifyTrackId !== null}
                          className="px-3 py-1.5 rounded-lg text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                          style={{ background: 'var(--rk-gradient)' }}
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Play All</span>
                        </button>
                      )}
                      {spotifyEmbedUrl && (
                        <button
                          type="button"
                          onClick={() => setShowSpotifyEmbed((v) => !v)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            isDark
                              ? 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {showSpotifyEmbed ? 'Hide Embed' : 'Spotify Embed'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {spotifyCollection.note && (
                  <p className="text-[11px] opacity-75 leading-relaxed px-1">
                    {spotifyCollection.note}
                  </p>
                )}

                {/* Imported Track List */}
                {spotifyCollection.tracks.length > 0 && (
                  <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                    {spotifyCollection.tracks.map((track, idx) => {
                      const rowKey = `sp_${track.id}`;
                      const isCurr = currentTrack?.id === rowKey;
                      const isMatching = matchingSpotifyTrackId === track.id || (isCurr && isBuffering);
                      return (
                        <div
                          key={track.id}
                          className={`p-2 rounded-xl border flex items-center gap-2.5 transition-colors ${
                            isCurr
                              ? 'border-emerald-400 bg-emerald-500/12'
                              : isDark
                              ? 'bg-white/[0.03] border-white/8 hover:bg-white/[0.06]'
                              : 'bg-white border-slate-200 hover:border-emerald-300'
                          }`}
                        >
                          <span className="w-5 text-center text-[10px] font-mono opacity-55 shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold truncate">{track.title}</p>
                            <p className="text-[10.5px] opacity-70 truncate">
                              {track.artist} · {formatTimeSec(track.durationSec)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handlePlaySpotifyTrack(track, spotifyCollection)}
                              aria-label={isCurr && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                              className="w-8 h-8 rounded-lg text-white flex items-center justify-center cursor-pointer"
                              style={{ background: 'var(--rk-gradient)' }}
                            >
                              {isMatching ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : isCurr && isPlaying ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5 translate-x-[1px]" />
                              )}
                            </button>
                            {roomId && (
                              <button
                                type="button"
                                onClick={() => void handleAddSpotifyTrackToQueue(track, spotifyCollection)}
                                title="Add to Room Queue"
                                className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                                  isDark
                                    ? 'bg-white/5 border-white/15 hover:bg-white/10'
                                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {spotifyEmbedUrl && (showSpotifyEmbed || !spotifyCollection) && (
              <div className="rounded-2xl overflow-hidden border border-white/15">
                <iframe
                  title="Spotify Glass Player"
                  src={spotifyEmbedUrl}
                  width="100%"
                  height={
                    spotifyEmbedUrl.includes('/track/') || spotifyEmbedUrl.includes('/episode/')
                      ? '152'
                      : '352'
                  }
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                  className="border-0"
                />
              </div>
            )}

            {!spotifyCollection && !spotifyEmbedUrl && !loadingSpotify && (
              <p className="text-[11px] opacity-70 leading-relaxed">
                Paste any public Spotify playlist, album, song link, short link (spotify.link), or WhatsApp share text to import its songs and play them full-length.
              </p>
            )}
          </div>

          <div
            className={`rounded-[26px] border p-4 sm:p-5 backdrop-blur-xl space-y-3 ${
              isDark
                ? 'bg-white/[0.04] border-white/12'
                : 'bg-white/82 border-slate-200/80 shadow-xs'
            }`}
          >
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <Upload className="w-4 h-4 text-sky-400" />
              <span>Play Phone MP3 or Stream URL (No Interruptions)</span>
            </h3>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleUploadLocalAudio}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`w-full py-3 px-4 rounded-2xl border border-dashed text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                isDark
                  ? 'border-white/25 hover:border-emerald-400 bg-white/5'
                  : 'border-emerald-400 hover:bg-emerald-50 bg-emerald-50/40'
              }`}
            >
              <Upload className="w-4 h-4 text-emerald-500" />
              <span>Choose Local Audio File (MP3 / M4A / WAV)</span>
            </button>

            <form onSubmit={handlePlayCustomStream} className="space-y-2 pt-1">
              <input
                type="text"
                value={customStreamTitle}
                onChange={(e) => setCustomStreamTitle(e.target.value)}
                placeholder="Track title (optional)"
                className={`w-full px-3 py-2 rounded-xl text-xs border focus:outline-none ${
                  isDark
                    ? 'bg-black/35 border-white/15 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-900'
                }`}
              />
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={customStreamInput}
                  onChange={(e) => setCustomStreamInput(e.target.value)}
                  placeholder="https://... direct MP3 / stream URL"
                  className={`flex-1 px-3 py-2 rounded-xl text-xs border focus:outline-none ${
                    isDark
                      ? 'bg-black/35 border-white/15 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Play</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
