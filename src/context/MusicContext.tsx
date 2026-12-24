import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { useRoom } from './RoomContext';
import {
  AmbientSynthEngine,
  BUILTIN_AMBIENT_TRACKS,
  musicService,
  type SpotifyCollection,
  toSpotifyEmbedUrl,
} from '../services/musicService';
import { MusicTrack } from '../types';
import {
  DEFAULT_ALBUM_PALETTE,
  extractAlbumPalette,
  getInstantTrackPalette,
  getSavedAlbumColorSync,
  saveAlbumColorSync,
  type AlbumPalette,
} from '../lib/albumArtColors';

interface MusicContextValue {
  currentTrack: MusicTrack | null;
  queue: MusicTrack[];
  roomQueue: MusicTrack[];
  isPlaying: boolean;
  isBuffering: boolean;
  currentTimeSec: number;
  durationSec: number;
  volume: number;
  isRepeatOne: boolean;
  isShuffle: boolean;
  isMiniDismissed: boolean;
  isDuckedForCall: boolean;
  spotifyEmbedUrl: string | null;
  spotifyCollection: SpotifyCollection | null;
  albumPalette: AlbumPalette;
  albumColorSyncEnabled: boolean;
  sleepTimerMinutes: number | null;
  sleepTimerRemainingSec: number;
  playTrack: (track: MusicTrack, customQueue?: MusicTrack[]) => void;
  togglePlayPause: () => void;
  playNext: () => void;
  playPrev: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleRepeatOne: () => void;
  toggleShuffle: () => void;
  setMiniDismissed: (dismissed: boolean) => void;
  stopPlayback: () => void;
  setCallDucking: (active: boolean) => void;
  setSpotifyUrl: (url: string | null) => boolean;
  setSpotifyCollection: (collection: SpotifyCollection | null) => void;
  setAlbumColorSyncEnabled: (enabled: boolean) => void;
  setSleepTimer: (minutes: number | null) => void;
}

const MusicContext = createContext<MusicContextValue | null>(null);

export const MusicProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const { roomId } = useRoom();

  const [roomQueue, setRoomQueue] = useState<MusicTrack[]>([]);
  const [queue, setQueue] = useState<MusicTrack[]>(BUILTIN_AMBIENT_TRACKS);
  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(30);
  const [volume, setVolumeState] = useState(0.75);
  const [isRepeatOne, setIsRepeatOne] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [isMiniDismissed, setIsMiniDismissed] = useState(false);
  const [isDuckedForCall, setIsDuckedForCall] = useState(false);
  const [spotifyEmbedUrl, setSpotifyEmbedUrl] = useState<string | null>(null);
  const [spotifyCollection, setSpotifyCollectionState] = useState<SpotifyCollection | null>(null);
  const [albumPalette, setAlbumPalette] = useState<AlbumPalette>(DEFAULT_ALBUM_PALETTE);
  const [albumColorSyncEnabled, setAlbumColorSyncEnabledState] = useState<boolean>(() =>
    getSavedAlbumColorSync()
  );
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(null);
  const [sleepTimerRemainingSec, setSleepTimerRemainingSec] = useState<number>(0);

  const sleepFadeBaseVolRef = useRef<number | null>(null);
  const sleepEndAtRef = useRef<number | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ambientEngineRef = useRef<AmbientSynthEngine | null>(null);
  const ambientTimerRef = useRef<number | null>(null);
  const errorSkipCountRef = useRef(0);
  const isStoppingRef = useRef(false);
  const playRequestIdRef = useRef(0);
  const resolvedSpotifyCacheRef = useRef<Map<string, MusicTrack>>(new Map());

  const currentTrackRef = useRef(currentTrack);
  const queueRef = useRef(queue);
  const isPlayingRef = useRef(isPlaying);
  const isRepeatOneRef = useRef(isRepeatOne);
  const isShuffleRef = useRef(isShuffle);
  const volumeRef = useRef(volume);
  const duckedRef = useRef(isDuckedForCall);
  const spotifyCollectionRef = useRef(spotifyCollection);

  currentTrackRef.current = currentTrack;
  queueRef.current = queue;
  isPlayingRef.current = isPlaying;
  isRepeatOneRef.current = isRepeatOne;
  isShuffleRef.current = isShuffle;
  volumeRef.current = volume;
  duckedRef.current = isDuckedForCall;
  spotifyCollectionRef.current = spotifyCollection;

  // Sync room shared queue seamlessly
  useEffect(() => {
    if (!currentUser || !roomId) {
      setRoomQueue([]);
      return;
    }
    const unsub = musicService.subscribeRoomQueue(roomId, (tracks) => {
      setRoomQueue(tracks);
    });
    return () => unsub();
  }, [currentUser, roomId]);

  const stopAmbientTimer = useCallback(() => {
    if (ambientTimerRef.current) {
      window.clearInterval(ambientTimerRef.current);
      ambientTimerRef.current = null;
    }
  }, []);

  const stopAllAudioHardware = useCallback(() => {
    isStoppingRef.current = true;
    playRequestIdRef.current += 1;
    stopAmbientTimer();
    ambientEngineRef.current?.stop();
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
      } catch {
        // ignore
      }
    }
  }, [stopAmbientTimer]);

  useEffect(() => {
    ambientEngineRef.current = new AmbientSynthEngine();
    return () => {
      stopAllAudioHardware();
      ambientEngineRef.current = null;
    };
  }, [stopAllAudioHardware]);

  const effectiveVolume = useCallback(() => {
    return duckedRef.current ? Math.min(0.08, volumeRef.current * 0.12) : volumeRef.current;
  }, []);

  const startTrackInternal = useCallback(
    (track: MusicTrack) => {
      const reqId = ++playRequestIdRef.current;
      isStoppingRef.current = false;
      stopAmbientTimer();
      ambientEngineRef.current?.stop();
      setIsMiniDismissed(false);
      setCurrentTrack(track);
      currentTrackRef.current = track;
      setCurrentTimeSec(0);
      setDurationSec(track.durationSec || 210);

      if (track.source === 'ambient') {
        setIsBuffering(false);
        if (audioRef.current) {
          audioRef.current.pause();
        }
        ambientEngineRef.current?.start(
          track.ambientPresetId || 'rain_lofi',
          effectiveVolume()
        );
        setIsPlaying(true);
        ambientTimerRef.current = window.setInterval(() => {
          setCurrentTimeSec((prev) => {
            const maxDur = track.durationSec || 1800;
            return prev + 1 >= maxDur ? 0 : prev + 1;
          });
        }, 1000);
        return;
      }

      const launchAudioUrl = (streamUrl: string) => {
        const el = audioRef.current;
        if (!el || playRequestIdRef.current !== reqId || isStoppingRef.current) return;
        setIsBuffering(true);
        el.volume = effectiveVolume();
        el.loop = isRepeatOneRef.current;
        el.src = streamUrl;

        const playPromise = el.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (playRequestIdRef.current !== reqId) return;
              errorSkipCountRef.current = 0;
              setIsPlaying(true);
              setIsBuffering(false);
            })
            .catch((err: unknown) => {
              if (playRequestIdRef.current !== reqId) return;
              if (err instanceof Error && err.name === 'AbortError') return;
              setIsBuffering(false);
              setIsPlaying(false);
            });
        }
      };

      // Lazy-resolve imported Spotify tracks to full-length streams so Play All / auto-next stays seamless
      if (track.source === 'spotify' && !track.previewUrl) {
        const cached = resolvedSpotifyCacheRef.current.get(track.id);
        if (cached && cached.previewUrl) {
          setCurrentTrack(cached);
          currentTrackRef.current = cached;
          setDurationSec(cached.durationSec || track.durationSec || 210);
          launchAudioUrl(cached.previewUrl);
          return;
        }
        if (audioRef.current) {
          try {
            audioRef.current.pause();
          } catch {
            // ignore
          }
        }
        setIsPlaying(false);
        setIsBuffering(true);
        const rawId = track.id.replace(/^sp_/, '');
        const fallbackPreview = spotifyCollectionRef.current?.tracks.find(
          (t) => t.id === rawId
        )?.previewUrl;
        void musicService
          .matchSpotifyTrackToFullSong(
            {
              id: rawId,
              spotifyUri: track.spotifyUriOrUrl || `spotify:track:${rawId}`,
              title: track.title,
              artist: track.artist,
              durationSec: track.durationSec || 210,
              previewUrl: fallbackPreview,
              artworkUrl: track.artworkUrl,
            },
            track.artworkUrl || spotifyCollectionRef.current?.artworkUrl
          )
          .then((resolved) => {
            if (playRequestIdRef.current !== reqId || isStoppingRef.current) return;
            resolvedSpotifyCacheRef.current.set(track.id, resolved);
            setCurrentTrack(resolved);
            currentTrackRef.current = resolved;
            setDurationSec(resolved.durationSec || track.durationSec || 210);
            if (resolved.previewUrl) {
              launchAudioUrl(resolved.previewUrl);
            } else {
              setIsBuffering(false);
              setIsPlaying(false);
            }
          })
          .catch(() => {
            if (playRequestIdRef.current !== reqId || isStoppingRef.current) return;
            setIsBuffering(false);
            setIsPlaying(false);
            if (queueRef.current.length > 1 && errorSkipCountRef.current < 2) {
              errorSkipCountRef.current += 1;
              const list = queueRef.current;
              const idx = list.findIndex((t) => t.id === track.id);
              const next = list[(idx + 1) % list.length];
              if (next && next.id !== track.id) {
                startTrackInternal(next);
              }
            }
          });
        return;
      }

      if (!track.previewUrl || !audioRef.current) {
        setIsPlaying(false);
        setIsBuffering(false);
        return;
      }

      launchAudioUrl(track.previewUrl);
    },
    [effectiveVolume, stopAmbientTimer]
  );

  const playNext = useCallback(() => {
    const list = queueRef.current.length > 0 ? queueRef.current : BUILTIN_AMBIENT_TRACKS;
    const curr = currentTrackRef.current;
    if (!curr) {
      startTrackInternal(list[0]);
      return;
    }

    if (isRepeatOneRef.current) {
      startTrackInternal(curr);
      return;
    }

    let nextIdx = 0;
    if (isShuffleRef.current && list.length > 1) {
      const candidates = list.filter((t) => t.id !== curr.id);
      const picked = candidates[Math.floor(Math.random() * candidates.length)];
      if (picked) {
        startTrackInternal(picked);
        return;
      }
    } else {
      const currIdx = list.findIndex((t) => t.id === curr.id);
      nextIdx = currIdx >= 0 ? (currIdx + 1) % list.length : 0;
    }
    startTrackInternal(list[nextIdx]);
  }, [startTrackInternal]);

  const playPrev = useCallback(() => {
    const list = queueRef.current.length > 0 ? queueRef.current : BUILTIN_AMBIENT_TRACKS;
    const curr = currentTrackRef.current;
    if (!curr) {
      startTrackInternal(list[0]);
      return;
    }
    if (audioRef.current && audioRef.current.currentTime > 4) {
      audioRef.current.currentTime = 0;
      return;
    }
    const currIdx = list.findIndex((t) => t.id === curr.id);
    const prevIdx = currIdx > 0 ? currIdx - 1 : list.length - 1;
    startTrackInternal(list[prevIdx]);
  }, [startTrackInternal]);

  const playTrack = useCallback(
    (track: MusicTrack, customQueue?: MusicTrack[]) => {
      if (customQueue && customQueue.length > 0) {
        const merged = customQueue.some((t) => t.id === track.id)
          ? customQueue
          : [track, ...customQueue];
        setQueue(merged);
      } else if (!queueRef.current.some((t) => t.id === track.id)) {
        setQueue((prev) => [track, ...prev]);
      }
      errorSkipCountRef.current = 0;
      startTrackInternal(track);
    },
    [startTrackInternal]
  );

  const togglePlayPause = useCallback(() => {
    const curr = currentTrackRef.current;
    if (!curr) {
      const initial = queueRef.current[0] || BUILTIN_AMBIENT_TRACKS[0];
      playTrack(initial);
      return;
    }

    if (curr.source === 'ambient') {
      if (isPlayingRef.current) {
        stopAmbientTimer();
        ambientEngineRef.current?.stop();
        setIsPlaying(false);
      } else {
        ambientEngineRef.current?.start(
          curr.ambientPresetId || 'rain_lofi',
          effectiveVolume()
        );
        setIsPlaying(true);
        ambientTimerRef.current = window.setInterval(() => {
          setCurrentTimeSec((prev) => (prev + 1 >= (curr.durationSec || 1800) ? 0 : prev + 1));
        }, 1000);
      }
      return;
    }

    const el = audioRef.current;
    if (!el) return;
    if (isPlayingRef.current) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.volume = effectiveVolume();
      void el
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  }, [effectiveVolume, playTrack, stopAmbientTimer]);

  const seekTo = useCallback((seconds: number) => {
    const clamped = Math.max(0, seconds);
    const curr = currentTrackRef.current;
    if (!curr) return;
    if (curr.source === 'ambient') {
      setCurrentTimeSec(clamped);
      return;
    }
    if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
      audioRef.current.currentTime = Math.min(clamped, audioRef.current.duration);
      setCurrentTimeSec(audioRef.current.currentTime);
    }
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    volumeRef.current = clamped;
    const eff = duckedRef.current ? Math.min(0.08, clamped * 0.12) : clamped;
    if (audioRef.current) {
      audioRef.current.volume = eff;
    }
    ambientEngineRef.current?.setVolume(eff);
  }, []);

  const toggleRepeatOne = useCallback(() => {
    setIsRepeatOne((prev) => {
      const next = !prev;
      if (audioRef.current) {
        audioRef.current.loop = next;
      }
      return next;
    });
  }, []);

  const toggleShuffle = useCallback(() => {
    setIsShuffle((prev) => !prev);
  }, []);

  const stopPlayback = useCallback(() => {
    currentTrackRef.current = null;
    stopAllAudioHardware();
    setIsPlaying(false);
    setIsBuffering(false);
    setCurrentTrack(null);
    setCurrentTimeSec(0);
    try {
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'none';
      }
    } catch {
      // ignore
    }
  }, [stopAllAudioHardware]);

  const setCallDucking = useCallback((active: boolean) => {
    setIsDuckedForCall(active);
    duckedRef.current = active;
    const eff = active ? Math.min(0.06, volumeRef.current * 0.08) : volumeRef.current;
    if (audioRef.current) {
      audioRef.current.volume = eff;
    }
    ambientEngineRef.current?.setVolume(eff);
  }, []);

  const setSpotifyUrl = useCallback((url: string | null): boolean => {
    if (!url || !url.trim()) {
      setSpotifyEmbedUrl(null);
      setSpotifyCollectionState(null);
      return true;
    }
    const embed = toSpotifyEmbedUrl(url);
    if (!embed) return false;
    // Pause local audio cleanly when user explicitly plays a Spotify embed card
    stopAllAudioHardware();
    setIsPlaying(false);
    setSpotifyEmbedUrl(embed);
    return true;
  }, [stopAllAudioHardware]);

  const setSpotifyCollection = useCallback((collection: SpotifyCollection | null) => {
    setSpotifyCollectionState(collection);
    if (!collection) {
      setSpotifyEmbedUrl(null);
    } else if (collection.embedUrl) {
      setSpotifyEmbedUrl(collection.embedUrl);
    }
  }, []);

  const setAlbumColorSyncEnabled = useCallback((enabled: boolean) => {
    setAlbumColorSyncEnabledState(enabled);
    saveAlbumColorSync(enabled);
  }, []);

  const applyHardwareVolume = useCallback((vol: number) => {
    const eff = duckedRef.current ? Math.min(0.08, vol * 0.12) : vol;
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, eff));
    }
    ambientEngineRef.current?.setVolume(Math.max(0, Math.min(1, eff)));
  }, []);

  const setSleepTimer = useCallback(
    (minutes: number | null) => {
      if (sleepFadeBaseVolRef.current !== null) {
        applyHardwareVolume(sleepFadeBaseVolRef.current);
        sleepFadeBaseVolRef.current = null;
      }
      if (!minutes || minutes <= 0) {
        sleepEndAtRef.current = null;
        setSleepTimerMinutes(null);
        setSleepTimerRemainingSec(0);
        return;
      }
      const totalSec = Math.round(minutes * 60);
      sleepEndAtRef.current = Date.now() + totalSec * 1000;
      setSleepTimerMinutes(minutes);
      setSleepTimerRemainingSec(totalSec);
    },
    [applyHardwareVolume]
  );

  // Sync dynamic album palette whenever the active track or artwork changes
  useEffect(() => {
    let cancelled = false;
    if (!currentTrack) {
      setAlbumPalette(DEFAULT_ALBUM_PALETTE);
      return;
    }
    setAlbumPalette(getInstantTrackPalette(currentTrack));
    void extractAlbumPalette(currentTrack).then((nextPalette) => {
      if (!cancelled) {
        setAlbumPalette(nextPalette);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, currentTrack?.artworkUrl]);

  // Sleep timer countdown with smooth 10-second volume fade-out before pausing
  useEffect(() => {
    if (!sleepTimerMinutes || !sleepEndAtRef.current) return;
    const tick = () => {
      const endAt = sleepEndAtRef.current;
      if (!endAt) return;
      const remSec = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setSleepTimerRemainingSec(remSec);

      if (remSec <= 10 && remSec > 0) {
        if (sleepFadeBaseVolRef.current === null) {
          sleepFadeBaseVolRef.current = volumeRef.current;
        }
        const ratio = remSec / 10;
        applyHardwareVolume(sleepFadeBaseVolRef.current * ratio);
      }

      if (remSec <= 0) {
        const restoreVol = sleepFadeBaseVolRef.current ?? volumeRef.current;
        sleepEndAtRef.current = null;
        sleepFadeBaseVolRef.current = null;
        setSleepTimerMinutes(null);
        setSleepTimerRemainingSec(0);

        const curr = currentTrackRef.current;
        if (curr?.source === 'ambient') {
          stopAmbientTimer();
          ambientEngineRef.current?.stop();
        } else if (audioRef.current) {
          try {
            audioRef.current.pause();
          } catch {
            // ignore
          }
        }
        setIsPlaying(false);
        applyHardwareVolume(restoreVol);
      }
    };

    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerMinutes, applyHardwareVolume, stopAmbientTimer]);

  // OS MediaSession hardware lock-screen / headset controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentTrack) {
      return;
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album || 'RoomKhata Glass Music',
        artwork: currentTrack.artworkUrl
          ? [{ src: currentTrack.artworkUrl, sizes: '600x600', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.setActionHandler('play', () => togglePlayPause());
      navigator.mediaSession.setActionHandler('pause', () => togglePlayPause());
      navigator.mediaSession.setActionHandler('nexttrack', () => playNext());
      navigator.mediaSession.setActionHandler('previoustrack', () => playPrev());
    } catch {
      // ignore unsupported MediaSession handlers on older WebViews
    }
  }, [currentTrack, playNext, playPrev, togglePlayPause]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = !currentTrack
        ? 'none'
        : isPlaying
        ? 'playing'
        : 'paused';
    } catch {
      // ignore
    }
  }, [currentTrack, isPlaying]);

  const value = useMemo<MusicContextValue>(
    () => ({
      currentTrack,
      queue,
      roomQueue,
      isPlaying,
      isBuffering,
      currentTimeSec,
      durationSec,
      volume,
      isRepeatOne,
      isShuffle,
      isMiniDismissed,
      isDuckedForCall,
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
      setMiniDismissed: setIsMiniDismissed,
      stopPlayback,
      setCallDucking,
      setSpotifyUrl,
      setSpotifyCollection,
      setAlbumColorSyncEnabled,
      setSleepTimer,
    }),
    [
      currentTrack,
      queue,
      roomQueue,
      isPlaying,
      isBuffering,
      currentTimeSec,
      durationSec,
      volume,
      isRepeatOne,
      isShuffle,
      isMiniDismissed,
      isDuckedForCall,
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
      stopPlayback,
      setCallDucking,
      setSpotifyUrl,
      setSpotifyCollection,
      setAlbumColorSyncEnabled,
      setSleepTimer,
    ]
  );

  return (
    <MusicContext.Provider value={value}>
      {children}
      {/* Persistent hidden audio element mounted at App root so tab switching never stops music */}
      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        onTimeUpdate={() => {
          if (audioRef.current) {
            setCurrentTimeSec(audioRef.current.currentTime || 0);
          }
        }}
        onLoadedMetadata={() => {
          if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
            setDurationSec(audioRef.current.duration);
          }
        }}
        onPlaying={() => {
          setIsPlaying(true);
          setIsBuffering(false);
        }}
        onWaiting={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onEnded={() => {
          if (!isRepeatOneRef.current) {
            playNext();
          }
        }}
        onError={() => {
          setIsBuffering(false);
          const activeSrc = audioRef.current?.getAttribute('src');
          const curr = currentTrackRef.current;
          // Ignore empty-src error events emitted when explicitly stopping or switching to ambient/Spotify
          if (isStoppingRef.current || !activeSrc || !curr || curr.source === 'ambient') {
            return;
          }
          // Uninterrupted seamless fallback: skip to next playable track or offline ambient pad
          errorSkipCountRef.current += 1;
          if (errorSkipCountRef.current <= 2) {
            playNext();
          } else {
            errorSkipCountRef.current = 0;
            startTrackInternal(BUILTIN_AMBIENT_TRACKS[0]);
          }
        }}
        className="hidden"
      />
    </MusicContext.Provider>
  );
};

export function useMusic(): MusicContextValue {
  const ctx = useContext(MusicContext);
  if (!ctx) {
    throw new Error('useMusic must be used inside MusicProvider');
  }
  return ctx;
}
