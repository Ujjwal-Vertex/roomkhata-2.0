import React, { useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';

interface PullToRefreshProps {
  enabled?: boolean;
  onRefresh: () => Promise<void> | void;
  children: React.ReactNode;
}

const TRIGGER_PX = 68;
const MAX_PULL_PX = 96;

export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  enabled = true,
  onRefresh,
  children,
}) => {
  const { isDark } = useTheme();
  const [pullPx, setPullPx] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const stateRef = useRef<{
    tracking: boolean;
    startY: number;
    startX: number;
    locked: 'pull' | 'ignore' | null;
    crossedThreshold: boolean;
  }>({
    tracking: false,
    startY: 0,
    startX: 0,
    locked: null,
    crossedThreshold: false,
  });

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!enabled || isRefreshing) return;
    if (window.scrollY > 2) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[role="dialog"], input, textarea, select, [data-no-ptr="true"]')) {
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    stateRef.current = {
      tracking: true,
      startY: touch.clientY,
      startX: touch.clientX,
      locked: null,
      crossedThreshold: false,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const s = stateRef.current;
    if (!s.tracking || isRefreshing) return;
    const touch = e.touches[0];
    if (!touch) return;

    const dy = touch.clientY - s.startY;
    const dx = touch.clientX - s.startX;

    if (s.locked === null) {
      if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
      if (dy <= 0 || Math.abs(dx) > dy * 0.9 || window.scrollY > 2) {
        s.locked = 'ignore';
        s.tracking = false;
        return;
      }
      s.locked = 'pull';
    }

    if (s.locked !== 'pull') return;

    const damped = Math.min(MAX_PULL_PX, Math.max(0, dy * 0.48));
    setPullPx(damped);

    if (damped >= TRIGGER_PX && !s.crossedThreshold) {
      s.crossedThreshold = true;
      triggerHaptic('selection');
    } else if (damped < TRIGGER_PX - 10 && s.crossedThreshold) {
      s.crossedThreshold = false;
    }
  };

  const handleTouchEnd = async () => {
    const s = stateRef.current;
    if (!s.tracking) return;
    s.tracking = false;
    const shouldRefresh = s.locked === 'pull' && pullPx >= TRIGGER_PX && !isRefreshing;
    s.locked = null;
    s.crossedThreshold = false;

    if (!shouldRefresh) {
      setPullPx(0);
      return;
    }

    setIsRefreshing(true);
    setPullPx(50);
    triggerHaptic('medium');
    try {
      await Promise.resolve(onRefresh());
    } finally {
      window.setTimeout(() => {
        setIsRefreshing(false);
        setPullPx(0);
      }, 420);
    }
  };

  const progress = Math.min(1, pullPx / TRIGGER_PX);
  const showIndicator = pullPx > 8 || isRefreshing;

  if (!enabled) {
    return <>{children}</>;
  }

  return (
    <div
      className="relative"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {/* Floating pull-to-refresh pill */}
      {showIndicator && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed left-1/2 top-[calc(4.4rem+env(safe-area-inset-top))] z-35 flex items-center gap-2 px-3 py-1.5 rounded-full border shadow-lg backdrop-blur-xl text-xs font-bold"
          style={{
            transform: `translate(-50%, ${Math.max(0, pullPx - 36)}px) scale(${0.86 + progress * 0.14})`,
            opacity: Math.min(1, progress * 1.25),
            backgroundColor: isDark ? 'rgba(13, 28, 22, 0.92)' : 'rgba(255, 255, 255, 0.95)',
            borderColor: 'var(--rk-border-hover)',
            color: 'var(--rk-accent)',
          }}
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
            style={{
              transform: isRefreshing ? undefined : `rotate(${progress * 270}deg)`,
            }}
          />
          <span>
            {isRefreshing
              ? 'Syncing...'
              : progress >= 1
              ? 'Release to refresh'
              : 'Pull to refresh'}
          </span>
        </div>
      )}

      <div
        style={{
          transform: pullPx > 0 ? `translate3d(0, ${Math.min(44, pullPx * 0.48)}px, 0)` : undefined,
          transition: stateRef.current.tracking
            ? 'none'
            : 'transform 240ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {children}
      </div>
    </div>
  );
};
