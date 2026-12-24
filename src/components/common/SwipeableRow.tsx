import React, { useEffect, useRef, useState } from 'react';
import { Edit2, Trash2 } from 'lucide-react';
import { triggerHaptic } from '../../lib/haptics';

interface SwipeableRowProps {
  children: React.ReactNode;
  onEdit?: () => void;
  onDelete?: () => void;
  canEdit?: boolean;
  canDelete?: boolean;
  editLabel?: string;
  deleteLabel?: string;
  editIcon?: React.ReactNode;
  editTone?: 'sky' | 'emerald';
  className?: string;
  style?: React.CSSProperties;
}

const ACTION_SNAP_WIDTH = 88;
const AUTO_TRIGGER_THRESHOLD = 148;
const MAX_DRAG_DISTANCE = 186;
const DIRECTION_LOCK_PX = 8;

export const SwipeableRow: React.FC<SwipeableRowProps> = ({
  children,
  onEdit,
  onDelete,
  canEdit = Boolean(onEdit),
  canDelete = Boolean(onDelete),
  editLabel = 'Edit',
  deleteLabel = 'Delete',
  editIcon,
  editTone = 'sky',
  className = '',
  style,
}) => {
  const allowEdit = Boolean(canEdit && onEdit);
  const allowDelete = Boolean(canDelete && onDelete);
  const isSwipeEnabled = allowEdit || allowDelete;

  const containerRef = useRef<HTMLDivElement>(null);
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [willAutoTrigger, setWillAutoTrigger] = useState<'edit' | 'delete' | null>(null);

  const dragState = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    baseOffset: number;
    locked: 'horizontal' | 'vertical' | null;
    didSwipe: boolean;
    crossedReveal: boolean;
    crossedAuto: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    baseOffset: 0,
    locked: null,
    didSwipe: false,
    crossedReveal: false,
    crossedAuto: false,
  });

  const offsetRef = useRef(0);
  offsetRef.current = offsetX;

  // Close row if user taps outside while snapped open
  useEffect(() => {
    if (offsetX === 0 || isDragging) return;

    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOffsetX(0);
        setWillAutoTrigger(null);
      }
    };

    document.addEventListener('pointerdown', handleOutsidePointerDown, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown);
    };
  }, [offsetX, isDragging]);

  const clampOffset = (raw: number): number => {
    const min = allowDelete ? -MAX_DRAG_DISTANCE : 0;
    const max = allowEdit ? MAX_DRAG_DISTANCE : 0;

    if (raw > max) {
      return max + (raw - max) * 0.2;
    }
    if (raw < min) {
      return min + (raw - min) * 0.2;
    }
    return raw;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isSwipeEnabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [data-no-swipe="true"]')) {
      return;
    }

    dragState.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseOffset: offsetRef.current,
      locked: null,
      didSwipe: false,
      crossedReveal: Math.abs(offsetRef.current) >= ACTION_SNAP_WIDTH,
      crossedAuto: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragState.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (state.locked === null) {
      if (Math.abs(dx) < DIRECTION_LOCK_PX && Math.abs(dy) < DIRECTION_LOCK_PX) {
        return;
      }
      if (Math.abs(dy) > Math.abs(dx)) {
        // Vertical scroll wins — release immediately
        state.locked = 'vertical';
        state.active = false;
        return;
      }

      // Check if swipe direction is enabled when starting from closed position
      const proposed = state.baseOffset + dx;
      if (state.baseOffset === 0 && ((proposed > 0 && !allowEdit) || (proposed < 0 && !allowDelete))) {
        state.locked = 'vertical';
        state.active = false;
        return;
      }

      state.locked = 'horizontal';
      state.didSwipe = true;
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
    }

    if (state.locked !== 'horizontal') return;

    const nextOffset = clampOffset(state.baseOffset + dx);
    setOffsetX(nextOffset);

    const absOffset = Math.abs(nextOffset);

    if (absOffset >= ACTION_SNAP_WIDTH && !state.crossedReveal) {
      state.crossedReveal = true;
      triggerHaptic('selection');
    } else if (absOffset < ACTION_SNAP_WIDTH - 12 && state.crossedReveal) {
      state.crossedReveal = false;
    }

    if (absOffset >= AUTO_TRIGGER_THRESHOLD) {
      if (!state.crossedAuto) {
        state.crossedAuto = true;
        triggerHaptic(nextOffset < 0 ? 'warning' : 'medium');
      }
      setWillAutoTrigger(nextOffset > 0 ? 'edit' : 'delete');
    } else {
      if (state.crossedAuto) {
        state.crossedAuto = false;
      }
      setWillAutoTrigger(null);
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragState.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    state.active = false;
    setIsDragging(false);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (state.locked !== 'horizontal') {
      state.locked = null;
      return;
    }

    const finalOffset = offsetRef.current;
    state.locked = null;
    setWillAutoTrigger(null);

    if (finalOffset >= AUTO_TRIGGER_THRESHOLD && allowEdit && onEdit) {
      setOffsetX(0);
      triggerHaptic('medium');
      onEdit();
      return;
    }

    if (finalOffset <= -AUTO_TRIGGER_THRESHOLD && allowDelete && onDelete) {
      setOffsetX(0);
      triggerHaptic('heavy');
      onDelete();
      return;
    }

    if (finalOffset >= ACTION_SNAP_WIDTH * 0.55 && allowEdit) {
      setOffsetX(ACTION_SNAP_WIDTH);
    } else if (finalOffset <= -ACTION_SNAP_WIDTH * 0.55 && allowDelete) {
      setOffsetX(-ACTION_SNAP_WIDTH);
    } else {
      setOffsetX(0);
    }

    // Clear didSwipe flag right after click phase settles
    window.setTimeout(() => {
      dragState.current.didSwipe = false;
    }, 60);
  };

  const handleForegroundClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    // Suppress accidental inner clicks immediately after a swipe
    if (dragState.current.didSwipe) {
      e.stopPropagation();
      e.preventDefault();
      dragState.current.didSwipe = false;
      return;
    }

    // If row is currently snapped open, tapping the card closes it cleanly
    if (Math.abs(offsetX) > 4) {
      e.stopPropagation();
      e.preventDefault();
      setOffsetX(0);
      setWillAutoTrigger(null);
    }
  };

  const showEditTray = allowEdit && offsetX > 1;
  const showDeleteTray = allowDelete && offsetX < -1;
  const trayOpacity = Math.min(1, Math.abs(offsetX) / 28);

  return (
    <div
      ref={containerRef}
      style={style}
      className={`relative overflow-hidden rounded-[22px] select-none ${className}`}
    >
      {/* Left Revealed Tray (Swipe Right -> Edit) */}
      {showEditTray && (
        <div
          style={{ opacity: trayOpacity }}
          className={`absolute inset-y-0 left-0 right-0 flex items-center justify-start px-3 rounded-[22px] transition-colors duration-150 ${
            editTone === 'emerald'
              ? willAutoTrigger === 'edit'
                ? 'bg-emerald-500 text-white'
                : 'bg-emerald-600/95 text-white'
              : willAutoTrigger === 'edit'
              ? 'bg-sky-500 text-white'
              : 'bg-sky-600/95 text-white'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic('medium');
              setOffsetX(0);
              onEdit?.();
            }}
            className="min-w-[64px] min-h-[48px] px-3 py-2 rounded-2xl flex flex-col items-center justify-center gap-1 text-white active:scale-90 transition-transform cursor-pointer"
            aria-label={editLabel}
          >
            <span
              className={`inline-flex transition-transform duration-150 ${
                willAutoTrigger === 'edit' ? 'scale-125' : 'scale-100'
              }`}
            >
              {editIcon || <Edit2 className="w-5 h-5" />}
            </span>
            <span className="text-[11px] font-bold tracking-tight">
              {editLabel}
            </span>
          </button>
        </div>
      )}

      {/* Right Revealed Tray (Swipe Left -> Delete) */}
      {showDeleteTray && (
        <div
          style={{ opacity: trayOpacity }}
          className={`absolute inset-y-0 left-0 right-0 flex items-center justify-end px-3 rounded-[22px] transition-colors duration-150 ${
            willAutoTrigger === 'delete'
              ? 'bg-rose-500 text-white'
              : 'bg-rose-600/95 text-white'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic('heavy');
              setOffsetX(0);
              onDelete?.();
            }}
            className="min-w-[64px] min-h-[48px] px-3 py-2 rounded-2xl flex flex-col items-center justify-center gap-1 text-white active:scale-90 transition-transform cursor-pointer"
            aria-label={deleteLabel}
          >
            <Trash2
              className={`w-5 h-5 transition-transform duration-150 ${
                willAutoTrigger === 'delete' ? 'scale-125' : 'scale-100'
              }`}
            />
            <span className="text-[11px] font-bold tracking-tight">
              {deleteLabel}
            </span>
          </button>
        </div>
      )}

      {/* Foreground Draggable Content */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClickCapture={handleForegroundClickCapture}
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: isDragging
            ? 'none'
            : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
          touchAction: 'pan-y',
        }}
        className="relative z-10 will-change-transform rounded-[22px]"
      >
        {children}
      </div>
    </div>
  );
};
