import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useMusic } from '../../context/MusicContext';
import { useTheme } from '../../context/ThemeContext';
import { AMBIENT_PRESETS } from '../../services/musicService';
import { triggerHaptic } from '../../lib/haptics';
import { MusicEqualizerBars } from './MusicAmbientGlow';
import { Play, Pause, SkipForward, Disc3, X, Moon } from 'lucide-react';

interface Props {
  activeTab: string;
  onOpenStudio: () => void;
  hideOnMessengerKeyboard?: boolean;
  shiftForImmersiveChat?: boolean;
}

export const FloatingMusicPlayer: React.FC<Props> = ({
  activeTab,
  onOpenStudio,
  hideOnMessengerKeyboard = false,
  shiftForImmersiveChat = false,
}) => {
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    currentTimeSec,
    durationSec,
    isMiniDismissed,
    albumPalette,
    albumColorSyncEnabled,
    sleepTimerRemainingSec,
    setMiniDismissed,
    togglePlayPause,
    playNext,
    stopPlayback,
  } = useMusic();
  const { isDark } = useTheme();
  const syncColors: [string, string, string] | undefined =
    albumColorSyncEnabled && !albumPalette.isDefault
      ? [albumPalette.primary, albumPalette.secondary, albumPalette.accent]
      : undefined;

  const formatSleepShort = (sec: number) => {
    if (sec < 60) return `${sec}s`;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const shouldShow =
    Boolean(currentTrack) &&
    activeTab !== 'music' &&
    !isMiniDismissed &&
    !hideOnMessengerKeyboard;

  const progressPct =
    durationSec > 0 ? Math.min(100, Math.round((currentTimeSec / durationSec) * 100)) : 0;

  const ambientSpec =
    currentTrack?.source === 'ambient'
      ? AMBIENT_PRESETS[currentTrack.ambientPresetId || 'rain_lofi']
      : undefined;

  return (
    <AnimatePresence>
      {shouldShow && currentTrack && (
        <motion.div
          initial={{ opacity: 0, y: -18, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -16, scale: 0.94 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className={`fixed z-[65] left-1/2 -translate-x-1/2 w-[min(calc(100vw-1.5rem),318px)] md:left-auto md:translate-x-0 md:right-6 md:top-[calc(env(safe-area-inset-top)+4.45rem)] md:w-[300px] ${
            shiftForImmersiveChat
              ? 'top-[calc(env(safe-area-inset-top)+4.25rem)]'
              : 'top-[calc(env(safe-area-inset-top)+0.6rem)]'
          }`}
        >
          {/* Compact Dynamic-Island-Style Top Floating Popup */}
          <div className="relative rounded-full p-[1.25px] overflow-hidden shadow-[0_12px_28px_-8px_rgba(0,0,0,0.42)]">
            <div
              aria-hidden="true"
              className={`absolute -inset-[60%] transition-opacity duration-500 ${
                isPlaying ? 'opacity-85 rk-music-prism-border' : 'opacity-20'
              }`}
              style={{
                background: syncColors
                  ? `conic-gradient(from 0deg, ${syncColors[0]}, ${syncColors[1]}, ${syncColors[2]}, ${syncColors[0]})`
                  : 'conic-gradient(from 0deg, #10B981, #06B6D4, #6366F1, #EC4899, #F59E0B, #10B981)',
              }}
            />

            <div
              onClick={() => {
                triggerHaptic('selection');
                onOpenStudio();
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenStudio();
                }
              }}
              className={`relative overflow-hidden rounded-full pl-1.5 pr-1.5 py-1.5 backdrop-blur-2xl flex items-center gap-2 cursor-pointer select-none transition-colors ${
                isDark
                  ? 'bg-[#091511]/92 text-white'
                  : 'bg-white/94 text-slate-900'
              }`}
            >
              {/* Thin Progress Hairline Along Bottom Edge */}
              <div className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-slate-500/15 overflow-hidden">
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${progressPct}%`,
                    background: syncColors
                      ? `linear-gradient(90deg, ${syncColors[0]}, ${syncColors[1]}, ${syncColors[2]})`
                      : 'linear-gradient(90deg, #10B981, #06B6D4, #8B5CF6, #EC4899)',
                  }}
                />
              </div>

              {/* Mini 32px Artwork Disc */}
              <div className="relative w-8 h-8 rounded-full overflow-hidden shrink-0 ring-1 ring-white/20">
                {currentTrack.artworkUrl ? (
                  <img
                    src={currentTrack.artworkUrl}
                    alt={currentTrack.title}
                    className={`w-full h-full object-cover transition-transform duration-500 ${
                      isPlaying ? 'scale-105' : 'scale-100'
                    }`}
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center text-white"
                    style={{
                      background:
                        ambientSpec?.gradient ||
                        'linear-gradient(135deg, #10b981, #06b6d4, #8b5cf6)',
                    }}
                  >
                    <Disc3 className={`w-4 h-4 ${isPlaying ? 'animate-spin' : ''}`} />
                  </div>
                )}
              </div>

              {/* Compact Title & Mini Equalizer */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 min-w-0">
                  <p className="text-[11.5px] font-bold truncate leading-tight">
                    {currentTrack.title}
                  </p>
                  {isPlaying && (
                    <MusicEqualizerBars
                      active
                      paletteColors={syncColors}
                      className="h-2.5 gap-[1.5px] shrink-0"
                      barClassName="w-[1.8px]"
                    />
                  )}
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <p
                    className={`text-[10px] truncate leading-tight ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {isBuffering ? 'Buffering...' : currentTrack.artist}
                  </p>
                  {sleepTimerRemainingSec > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[9.5px] font-mono font-bold text-amber-400 shrink-0 tabular-nums">
                      <Moon className="w-2.5 h-2.5" />
                      {formatSleepShort(sleepTimerRemainingSec)}
                    </span>
                  )}
                </div>
              </div>

              {/* Compact Pill Controls */}
              <div
                className="flex items-center gap-0.5 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    togglePlayPause();
                  }}
                  aria-label={isPlaying ? 'Pause music' : 'Play music'}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-white transition-transform active:scale-90 cursor-pointer shadow-xs"
                  style={{
                    background: isPlaying
                      ? syncColors
                        ? `linear-gradient(135deg, ${syncColors[0]}, ${syncColors[1]}, ${syncColors[2]})`
                        : 'linear-gradient(135deg, #10B981, #06B6D4, #6366F1)'
                      : 'var(--rk-gradient)',
                  }}
                >
                  {isPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    playNext();
                  }}
                  aria-label="Next track"
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    isDark
                      ? 'hover:bg-white/10 text-slate-200'
                      : 'hover:bg-slate-200/70 text-slate-700'
                  }`}
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    stopPlayback();
                    setMiniDismissed(true);
                  }}
                  aria-label="Stop music"
                  className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    isDark
                      ? 'hover:bg-white/10 text-slate-400'
                      : 'hover:bg-slate-200/70 text-slate-500'
                  }`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
