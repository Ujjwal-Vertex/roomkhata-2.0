import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { triggerHaptic } from '../../lib/haptics';
import {
  MotionRefreshMode,
  getMotionMode,
  subscribeMotionMode,
} from '../../lib/motionSettings';

interface SwipeableViewFrameProps {
  activeTab: string;
  tabOrder: string[];
  tabLabels?: Record<string, string>;
  onSelectTab: (tab: string) => void;
  fullHeight?: boolean;
  children: React.ReactNode;
}

const DIRECTION_LOCK_PX = 12;
const SWIPE_COMMIT_PX = 76;
const FAST_FLICK_VELOCITY = 0.42; // px per ms

export const SwipeableViewFrame: React.FC<SwipeableViewFrameProps> = ({
  activeTab,
  tabOrder,
  tabLabels = {},
  onSelectTab,
  fullHeight = false,
  children,
}) => {
  const [motionMode, setMotionMode] = useState<MotionRefreshMode>(() => getMotionMode());
  const [slideDir, setSlideDir] = useState<'left' | 'right'>('right');
  const [transitionKey, setTransitionKey] = useState(0);
  const [isSlidingAnim, setIsSlidingAnim] = useState(false);
  const [edgeHint, setEdgeHint] = useState<{ side: 'prev' | 'next'; label: string } | null>(
    null
  );

  const prevTabRef = useRef<string>(activeTab);
  const frameRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const animTimerRef = useRef<number | null>(null);
  const currentDxRef = useRef(0);

  const gestureRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    startTime: number;
    locked: 'horizontal' | 'vertical' | null;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    locked: null,
  });

  useEffect(() => {
    return subscribeMotionMode(setMotionMode);
  }, []);

  useEffect(() => {
    const prevTab = prevTabRef.current;
    if (prevTab !== activeTab) {
      const prevIdx = tabOrder.indexOf(prevTab);
      const nextIdx = tabOrder.indexOf(activeTab);
      if (prevIdx !== -1 && nextIdx !== -1) {
        setSlideDir(nextIdx > prevIdx ? 'right' : 'left');
      } else {
        setSlideDir('right');
      }
      prevTabRef.current = activeTab;
      setTransitionKey((k) => k + 1);
      setIsSlidingAnim(motionMode !== 'reduced');
      if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);
      animTimerRef.current = window.setTimeout(() => {
        setIsSlidingAnim(false);
        animTimerRef.current = null;
      }, 320);
    }
  }, [activeTab, tabOrder, motionMode]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
      if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);
    };
  }, []);

  const applyTransform = (dx: number, immediate: boolean) => {
    const el = frameRef.current;
    if (!el) return;
    currentDxRef.current = dx;
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    if (immediate) {
      el.style.transition = 'none';
      el.style.willChange = 'transform, opacity';
      const opacity = Math.max(0.84, 1 - Math.abs(dx) / 560);
      el.style.transform = `translate3d(${dx}px, 0, 0)`;
      el.style.opacity = String(opacity);
    } else {
      const durationMs = motionMode === '144hz' ? 190 : 250;
      el.style.transition = `transform ${durationMs}ms cubic-bezier(0.18, 1, 0.32, 1), opacity ${durationMs}ms ease`;
      el.style.transform = 'translate3d(0, 0, 0)';
      el.style.opacity = '1';
      resetTimerRef.current = window.setTimeout(() => {
        if (frameRef.current) {
          frameRef.current.style.transition = '';
          frameRef.current.style.transform = '';
          frameRef.current.style.opacity = '';
          frameRef.current.style.willChange = '';
        }
        resetTimerRef.current = null;
      }, durationMs + 30);
    }
  };

  const canSwipeContainer = (target: HTMLElement | null): boolean => {
    if (!target) return false;
    // Never hijack swipe inside message bubbles, swipeable list rows, horizontal scrollers, inputs, or modals
    if (
      target.closest(
        '[data-no-tab-swipe="true"], input, textarea, select, [role="dialog"], .overflow-x-auto, .touch-pan-x'
      )
    ) {
      return false;
    }
    return true;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (motionMode === 'reduced') return;
    if (e.pointerType === 'mouse') return; // Touch/stylus drag gesture slide on views
    if (!canSwipeContainer(e.target as HTMLElement | null)) return;

    gestureRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      locked: null,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || g.pointerId !== e.pointerId) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (g.locked === null) {
      if (Math.abs(dx) < DIRECTION_LOCK_PX && Math.abs(dy) < DIRECTION_LOCK_PX) {
        return;
      }
      if (Math.abs(dy) * 1.15 >= Math.abs(dx)) {
        g.locked = 'vertical';
        g.active = false;
        return;
      }

      const currentIdx = tabOrder.indexOf(activeTab);
      if (currentIdx === -1) {
        g.locked = 'vertical';
        g.active = false;
        return;
      }

      const goingPrev = dx > 0;
      const targetTab = goingPrev ? tabOrder[currentIdx - 1] : tabOrder[currentIdx + 1];
      if (!targetTab) {
        // Gentle boundary elasticity not triggered -> allow normal touch
        g.locked = 'vertical';
        g.active = false;
        return;
      }

      g.locked = 'horizontal';
      setEdgeHint({
        side: goingPrev ? 'prev' : 'next',
        label: tabLabels[targetTab] || targetTab,
      });
    }

    if (g.locked !== 'horizontal') return;

    const dampedDx = Math.max(-135, Math.min(135, dx * 0.55));
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      applyTransform(dampedDx, true);
    });
  };

  const finishGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || g.pointerId !== e.pointerId) return;

    g.active = false;
    setEdgeHint(null);

    if (g.locked !== 'horizontal') {
      g.locked = null;
      return;
    }

    g.locked = null;
    const rawDx = e.clientX - g.startX;
    const elapsed = Math.max(16, performance.now() - g.startTime);
    const velocity = Math.abs(rawDx) / elapsed;

    const currentIdx = tabOrder.indexOf(activeTab);
    const shouldSwitch =
      Math.abs(rawDx) >= SWIPE_COMMIT_PX ||
      (velocity >= FAST_FLICK_VELOCITY && Math.abs(rawDx) >= 34);

    applyTransform(0, false);

    if (shouldSwitch && currentIdx !== -1) {
      const nextTab = rawDx > 0 ? tabOrder[currentIdx - 1] : tabOrder[currentIdx + 1];
      if (nextTab) {
        triggerHaptic('selection');
        onSelectTab(nextTab);
      }
    }
  };

  const animClass =
    !isSlidingAnim || motionMode === 'reduced'
      ? ''
      : slideDir === 'right'
      ? 'rk-slide-right-144'
      : 'rk-slide-left-144';

  return (
    <div
      className={fullHeight ? 'relative flex-1 min-h-0 flex flex-col' : 'relative'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishGesture}
      onPointerCancel={finishGesture}
      style={{ touchAction: 'pan-y' }}
    >
      {/* Subtle Edge Direction Indicator During 144Hz Finger Drag */}
      {edgeHint && (
        <div
          className={`fixed top-1/2 -translate-y-1/2 z-30 pointer-events-none px-3 py-2 rounded-2xl ios-glass-panel flex items-center gap-1.5 text-xs font-bold shadow-xl ${
            edgeHint.side === 'prev' ? 'left-3' : 'right-3'
          }`}
        >
          {edgeHint.side === 'prev' && <ChevronLeft className="w-4 h-4 text-[#34C782]" />}
          <span className="capitalize">{edgeHint.label}</span>
          {edgeHint.side === 'next' && <ChevronRight className="w-4 h-4 text-[#34C782]" />}
        </div>
      )}

      <div
        key={transitionKey}
        ref={frameRef}
        onAnimationEnd={() => setIsSlidingAnim(false)}
        className={fullHeight ? `flex-1 min-h-0 flex flex-col ${animClass}` : animClass}
      >
        {children}
      </div>
    </div>
  );
};
