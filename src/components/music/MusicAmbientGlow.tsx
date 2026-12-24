import React from 'react';
import { useMusic } from '../../context/MusicContext';
import { useTheme } from '../../context/ThemeContext';

/**
 * Reusable compact colorful 4-bar animated equalizer synced with live playback
 * and optional album-art palette colors.
 */
export const MusicEqualizerBars: React.FC<{
  active?: boolean;
  className?: string;
  barClassName?: string;
  colorful?: boolean;
  paletteColors?: [string, string, string];
}> = ({
  active = true,
  className = 'h-3.5 gap-[2px]',
  barClassName = 'w-[2.5px]',
  colorful = true,
  paletteColors,
}) => {
  const defaultClasses = colorful
    ? ['bg-emerald-400', 'bg-cyan-400', 'bg-fuchsia-400', 'bg-amber-400']
    : ['bg-current', 'bg-current', 'bg-current', 'bg-current'];

  const customColors = paletteColors
    ? [paletteColors[0], paletteColors[1], paletteColors[2], paletteColors[0]]
    : null;

  const anims = ['rk-eq-bar-1', 'rk-eq-bar-2', 'rk-eq-bar-3', 'rk-eq-bar-4'];
  const idleScales = [0.35, 0.58, 0.42, 0.3];

  return (
    <span
      className={`inline-flex items-end shrink-0 ${className}`}
      aria-hidden="true"
    >
      {[0, 1, 2, 3].map((idx) => (
        <span
          key={idx}
          className={`${barClassName} h-full ${customColors ? '' : defaultClasses[idx]} rounded-full transition-colors duration-700 ${
            active ? `rk-eq-bar ${anims[idx]}` : ''
          }`}
          style={{
            ...(customColors ? { backgroundColor: customColors[idx] } : undefined),
            ...(!active ? { transform: `scaleY(${idleScales[idx]})` } : undefined),
          }}
        />
      ))}
    </span>
  );
};

/**
 * Non-blocking colorful ambient aurora & top spectrum bar that activates
 * across the entire app whenever music is playing and morphs smoothly to
 * match the playing song's cover art when Album Art Color Sync is on.
 */
export const MusicAmbientGlow: React.FC = () => {
  const { isPlaying, currentTrack, albumPalette, albumColorSyncEnabled } = useMusic();
  const { isDark } = useTheme();
  const isLive = Boolean(isPlaying && currentTrack);
  const useSync = albumColorSyncEnabled && !albumPalette.isDefault;

  const c1 = useSync ? albumPalette.primary : '#10B981';
  const c2 = useSync ? albumPalette.secondary : '#06B6D4';
  const c3 = useSync ? albumPalette.accent : '#EC4899';
  const rgb1 = useSync ? albumPalette.rgb1 : '16, 185, 129';
  const rgb2 = useSync ? albumPalette.rgb2 : '6, 182, 212';
  const rgb3 = useSync ? albumPalette.rgb3 : '236, 72, 153';

  return (
    <>
      {/* Flowing multi-color spectrum hairline along the very top edge */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed top-0 inset-x-0 h-[3px] z-[60] overflow-hidden transition-opacity duration-500 ${
          isLive ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          className={`h-full w-[200%] transition-all duration-700 ${isLive ? 'rk-music-spectrum' : ''}`}
          style={{
            backgroundImage: useSync
              ? `linear-gradient(90deg, ${c1}, ${c2}, ${c3}, ${c1}, ${c2}, ${c3}, ${c1})`
              : 'linear-gradient(90deg, #10B981, #06B6D4, #6366F1, #EC4899, #F59E0B, #10B981, #06B6D4, #6366F1, #EC4899, #F59E0B, #10B981)',
          }}
        />
      </div>

      {/* Soft non-blocking multi-color corner/edge glow aura behind UI cards */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 overflow-hidden transition-opacity duration-700 ${
          isLive ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {/* Top-left Primary Orb */}
        <div
          className={`absolute -top-28 -left-24 w-[320px] h-[320px] sm:w-[460px] sm:h-[460px] rounded-full blur-[90px] sm:blur-[115px] transition-all duration-1000 ${
            isLive ? 'rk-music-orb-1' : ''
          }`}
          style={{
            background: isDark
              ? `radial-gradient(circle, rgba(${rgb1},0.30) 0%, rgba(${rgb2},0.16) 45%, transparent 72%)`
              : `radial-gradient(circle, rgba(${rgb1},0.20) 0%, rgba(${rgb2},0.12) 45%, transparent 72%)`,
          }}
        />

        {/* Top-right Secondary Orb */}
        <div
          className={`absolute -top-20 -right-24 w-[300px] h-[300px] sm:w-[440px] sm:h-[440px] rounded-full blur-[95px] sm:blur-[120px] transition-all duration-1000 ${
            isLive ? 'rk-music-orb-2' : ''
          }`}
          style={{
            background: isDark
              ? `radial-gradient(circle, rgba(${rgb3},0.26) 0%, rgba(${rgb2},0.18) 45%, transparent 72%)`
              : `radial-gradient(circle, rgba(${rgb3},0.17) 0%, rgba(${rgb2},0.12) 45%, transparent 72%)`,
          }}
        />

        {/* Bottom-center Accent Glow */}
        <div
          className={`absolute -bottom-32 left-1/4 w-[340px] h-[280px] sm:w-[520px] sm:h-[360px] rounded-full blur-[95px] sm:blur-[120px] transition-all duration-1000 ${
            isLive ? 'rk-music-orb-3' : ''
          }`}
          style={{
            background: isDark
              ? `radial-gradient(circle, rgba(${rgb2},0.20) 0%, rgba(${rgb1},0.18) 50%, transparent 75%)`
              : `radial-gradient(circle, rgba(${rgb2},0.14) 0%, rgba(${rgb1},0.12) 50%, transparent 75%)`,
          }}
        />
      </div>
    </>
  );
};
