import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useMusic } from '../../context/MusicContext';
import { useTheme } from '../../context/ThemeContext';
import { AMBIENT_PRESETS } from '../../services/musicService';
import { triggerHaptic } from '../../lib/haptics';
import { Play, Pause, SkipForward, Disc3, X } from 'lucide-react';

interface Props {
  activeTab: string;
  onOpenStudio: () => void;
  hideOnMessengerKeyboard?: boolean;
}

export const FloatingMusicPlayer: React.FC<Props> = ({
  activeTab,
  onOpenStudio,
  hideOnMessengerKeyboard = false,
}) => {
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    currentTimeSec,
    durationSec,
    isMiniDismissed,
    setMiniDismissed,
    togglePlayPause,
    playNext,
    stopPlayback,
  } = useMusic();
  const { isDark } = useTheme();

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
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 18, scale: 0.95 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="fixed z-35 left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] bottom-[calc(4.85rem+env(safe-area-inset-bottom))] md:left-auto md:right-6 md:bottom-6 md:w-[330px]"
        >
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
            className={`relative overflow-hidden rounded-[22px] border px-2.5 py-2 backdrop-blur-2xl flex items-center gap-2.5 cursor-pointer select-none transition-shadow ${
              isDark
                ? 'bg-[#0C1914]/82 border-white/15 text-white shadow-[0_14px_36px_-10px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.16)]'
                : 'bg-white/84 border-emerald-900/12 text-slate-900 shadow-[0_14px_34px_-10px_rgba(15,36,27,0.22),inset_0_1px_0_rgba(255,255,255,0.95)]'
            }`}
          >
            {/* Subtle Liquid Glass top progress hairline */}
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-white/10">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${progressPct}%`,
                  background: 'linear-gradient(90deg, #34C782, #38BDF8)',
                }}
              />
            </div>

            {/* Artwork or Ambient Gradient Disc */}
            <div className="relative w-10 h-10 rounded-xl overflow-hidden shrink-0 shadow-xs">
              {currentTrack.artworkUrl ? (
                <img
                  src={currentTrack.artworkUrl}
                  alt={currentTrack.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  className="w-full h-full flex items-center justify-center text-white"
                  style={{
                    background:
                      ambientSpec?.gradient ||
                      'linear-gradient(135deg, #10b981, #0ea5e9)',
                  }}
                >
                  <Disc3 className={`w-5 h-5 ${isPlaying ? 'animate-spin' : ''}`} />
                </div>
              )}
            </div>

            {/* Single-line Title & Artist */}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold truncate leading-tight">
                {currentTrack.title}
              </p>
              <p
                className={`text-[10.5px] truncate mt-0.5 ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                {isBuffering ? 'Buffering...' : currentTrack.artist}
              </p>
            </div>

            {/* Touch Controls */}
            <div
              className="flex items-center gap-1 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  togglePlayPause();
                }}
                aria-label={isPlaying ? 'Pause music' : 'Play music'}
                className="w-9 h-9 rounded-full flex items-center justify-center text-white transition-transform active:scale-90 cursor-pointer"
                style={{ background: 'var(--rk-gradient)' }}
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current translate-x-[1px]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  playNext();
                }}
                aria-label="Next track"
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isDark ? 'hover:bg-white/10 text-slate-200' : 'hover:bg-slate-200/70 text-slate-700'
                }`}
              >
                <SkipForward className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  stopPlayback();
                  setMiniDismissed(true);
                }}
                aria-label="Stop music"
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isDark ? 'hover:bg-white/10 text-slate-400' : 'hover:bg-slate-200/70 text-slate-500'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
